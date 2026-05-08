// Reads "Kabir File (3).xlsx" and emits Supabase-ready SQL covering:
//   - public.customers       (consolidated, with monthly_rent + ID fields)
//   - public.customer_installations  (extra machines for multi-machine customers)
//   - public.machines        (every FGS, Rented or In Stock)
//   - public.payments        (May 2026 paid + advance months paid + outstanding unpaid)
//
// Usage:
//   node scripts/import_kabir.mjs
//   ↳ writes scripts/import_kabir.sql + scripts/import_kabir_report.txt
//
// Prerequisites in Supabase (run in order):
//   1. migrations/2026-05-05_reset_customer_data.sql
//   2. migrations/2026-05-05_machines.sql
//   3. scripts/import_kabir.sql

import XLSX from 'xlsx'
import { writeFileSync } from 'fs'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const SOURCE = join(ROOT, 'Kabir File (3).xlsx')
const OUT_SQL = join(__dirname, 'import_kabir.sql')
const OUT_REPORT = join(__dirname, 'import_kabir_report.txt')

// ─── Helpers ─────────────────────────────────────────────────────────────────

const sqlString = (s) => (s == null || s === '') ? 'NULL' : "'" + String(s).replace(/'/g, "''") + "'"
const sqlArray  = (arr) => (!arr || arr.length === 0) ? "'{}'" : "ARRAY[" + arr.map(sqlString).join(', ') + "]::text[]"
const sqlNum    = (n) => (n == null || isNaN(n)) ? 'NULL' : String(n)

function parseAmount(raw) {
  if (raw == null) return null
  const cleaned = String(raw).replace(/[^0-9.-]/g, '')
  if (!cleaned) return null
  const n = parseFloat(cleaned)
  return Number.isFinite(n) ? Math.round(n) : null
}

function normalizePhone(raw) {
  let s = String(raw ?? '').trim()
  if (!s) return null
  if (s.startsWith('+')) return '+' + s.slice(1).replace(/\D/g, '')
  let digits = s.replace(/[^\d]/g, '')
  if (!digits) return null
  if (digits.startsWith('255')) return '+' + digits
  if (digits.startsWith('0')) return '+255' + digits.slice(1)
  if (digits.length === 9) return '+255' + digits
  return '+255' + digits
}

function parsePhones(field) {
  if (!field) return []
  return String(field).split('/').map(s => s.trim()).filter(Boolean)
    .map(normalizePhone).filter(Boolean)
}

function parseDate(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  let m = s.match(/^(\d{1,2})[\-\/](\d{1,2})[\-\/](\d{2,4})$/)
  if (m) {
    let [, d, mo, y] = m
    if (y.length === 2) y = '20' + y
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return null
}

const FGS_RE = /^FGS\s*0*(\d+)$/i
function normalizeFgs(raw) {
  if (!raw) return null
  const s = String(raw).trim()
  const m = s.match(FGS_RE)
  if (m) return `FGS ${m[1].padStart(4, '0')}`
  if (/^TRIAL$/i.test(s)) return 'TRIAL'
  // Anything else (e.g. "50LH", "50LTRS/HR") — uppercase, collapse spaces
  return s.toUpperCase().replace(/\s+/g, ' ')
}

// Rename a serial when it collides with another customer's serial. User wants
// duplicates imported with a "TZ" prefix so they can edit later. Falls back
// to a numeric suffix if even the TZ form is taken.
function makeUniqueSerial(serial, taken) {
  if (!taken.has(serial)) return serial
  const fgsMatch = serial.match(/^FGS\s+(\d+)$/)
  const candidate = fgsMatch ? `TZ ${fgsMatch[1]}` : `TZ ${serial}`
  if (!taken.has(candidate)) return candidate
  let n = 2
  while (taken.has(`${candidate}-${n}`)) n++
  return `${candidate}-${n}`
}

// Map free-form ID TYPE labels to one of our customer columns.
function idTypeColumn(rawType) {
  const t = String(rawType ?? '').trim().toUpperCase()
  if (!t) return null
  if (/^NID/.test(t) || t === 'NITA')               return 'nida_number'
  if (/^PASS|PASP|PASSP/.test(t))                   return 'passport_number'
  if (/^PERMI/.test(t))                             return 'permit_number'
  if (/^TIN/.test(t))                               return 'tin_number'
  if (t === 'KURA')                                 return 'voter_id_number'
  if (/LICEN|^D[\.\- ]?L|^DLICENSE/.test(t))        return 'driving_license_number'
  return null
}

// ─── Area inference (same heuristic as the previous import) ─────────────────

function inferArea(location) {
  if (!location) return 'Kariakoo'
  const u = String(location).toUpperCase()
  const explicit = [
    ['MASAKI','Masaki'],['OYSTERBAY','Oysterbay'],['OYSTER BAY','Oysterbay'],['OYSTERLAY','Oysterbay'],
    ['UPANGA','Upanga'],['KISUTU','Kisutu'],['KARIAKOO','Kariakoo'],['KKOO','Kariakoo'],['KKO ','Kariakoo'],['KKKO','Kariakoo'],
    ['ILALA','Ilala'],['MIKOCHENI','Mikocheni'],['MICOCHENI','Mikocheni'],['MSASANI','Msasani'],
    ['KINONDONI','Kinondoni'],['TEMEKE','Temeke'],['MAGOMENI','Magomeni'],['MWINYIMKUU','Magomeni'],
    ['JANGWANI','Jangwani'],['MBAGALA','Mbagala'],['CHAMAZI','Mbagala'],['VIKIUTA','Mbagala'],['RANGI TATU','Mbagala'],
    ['KIPAWA','Kipawa'],['AIRPORT','Kipawa'],['KAWE','Kawe'],['BOMA HOUSE','Kawe'],
    ['MBEZI','Mbezi'],['VICTORIA','Mbezi'],['JOGOO','Mbezi'],['KUNDUCHI','Kunduchi'],
    ['VINGUNGUTI','Vingunguti'],['YOMBO','Yombo'],['VITUKA','Yombo'],['BUZA','Buza'],['TANDIKA','Tandika'],
  ]
  for (const [k, v] of explicit) if (u.includes(k)) return v

  const streets = [
    ['VH APPT','Mikocheni'],['VH APP','Mikocheni'],['ROSE GARDEN','Mikocheni'],['BIMA RD','Mikocheni'],['COCOA','Mikocheni'],
    ['LIGHT INDUSTR','Mikocheni'],['TOURE DRIVE','Masaki'],['HAILE','Masaki'],['SEA CLIFF','Masaki'],['MHANDO','Masaki'],
    ['COCO BEACH','Oysterbay'],['CORAL BEACH','Oysterbay'],['YACHT','Oysterbay'],['MKADANI','Oysterbay'],
    ['BBQ VILLAGE','Msasani'],['ABUBAKAR MOSQUE','Msasani'],['MANDERA','Temeke'],['MBARUKU','Temeke'],
    ['MWEMBE YANGA','Temeke'],['MFUGALE','Temeke'],['KURASINI','Temeke'],['MIGOMBANI','Temeke'],['PUGU','Temeke'],
    ['BUNGONI','Ilala'],['KASONGO','Ilala'],['MAFINGA','Kinondoni'],['SEA BREEZE','Jangwani'],
    ['HARMONY APT','Jangwani'],['HARMONY AGRO','Jangwani'],['HARMONY APPT','Jangwani'],
    ['MFAUME','Upanga'],['KIBASILA','Upanga'],['MAZENGO','Upanga'],['ALYKHAN','Upanga'],['ALY KHAN','Upanga'],
    ['ALI KHAN','Upanga'],['ALIKHAN','Upanga'],['ALYHASSAN','Upanga'],['ALI HASSAN MWINYI','Upanga'],['ALI HASAN','Upanga'],
    ['KITONGA','Upanga'],['MATAKA','Upanga'],['MINDU','Upanga'],['MVUMI','Upanga'],['OLYMPIO','Upanga'],['OLIMPIO','Upanga'],
    ['OLYMIPIO','Upanga'],['MUNTAZIR','Upanga'],['KILOMBERO','Upanga'],['SENEGAL','Upanga'],['LUGALO','Upanga'],
    ['UNDALI','Upanga'],['MAWENI','Upanga'],['UN ROAD','Upanga'],['UN RD','Upanga'],['ZAHRA ARCADE','Upanga'],
    ['RICHMOND','Upanga'],['CANAL RESIDENCY','Upanga'],['CANAL COMPLEX','Upanga'],['MAGORE','Upanga'],
    ['NEELKANT','Upanga'],['KALENGA','Upanga'],['SKYLIGHT TOWER','Upanga'],['ELITE RESIDENCY','Upanga'],
    ['ELITE TOWER','Upanga'],['PEARL HOME','Upanga'],['PEARLS HOME','Upanga'],['TANGA BORA','Upanga'],
    ['MATHURADAS','Upanga'],['MATHURADAI','Upanga'],['LONGIDO','Upanga'],['NYANGORO','Upanga'],
    ['MALIK RD','Upanga'],['MALIK ST','Upanga'],['MAHMUR','Upanga'],['KIMWERI','Upanga'],['SHABAN ROBERT','Upanga'],
    ['DAWASA','Upanga'],['KIPAPALA','Upanga'],['CRYSTAL TOWER','Upanga'],['CRYSTAL RESIDENCY','Upanga'],
    ['CITY FLATS','Upanga'],['CITYFLATS','Upanga'],['SKY LIGHT','Upanga'],
    ['INDIA STR','Kisutu'],['INDIA ST','Kisutu'],['INDIA &','Kisutu'],['INDIA ROAD','Kisutu'],['ZANAKI','Kisutu'],
    ['MTENDENI','Kisutu'],['MAKAMBA','Kisutu'],['MALI STREET','Kisutu'],['MALI ST','Kisutu'],['MOROGOR','Kisutu'],
    ['BIBI TITI','Kisutu'],['BBTITI','Kisutu'],['BIBITITI','Kisutu'],['NKURUMAH','Kisutu'],['NKRUMAH','Kisutu'],
    ['NKURUMA ','Kisutu'],['MAKTABA','Kisutu'],['BAND STREET','Kisutu'],['SAMORA','Kisutu'],['JAMHURI','Kisutu'],
    ['SEWA','Kisutu'],['HINDU MANDAL','Kisutu'],['HINDUMANDAL','Kisutu'],['MWISHO','Kisutu'],['PRAMUKH SWAMI','Kisutu'],
    ['HAADI','Kisutu'],['CHUSI','Kisutu'],['WAKATIBADO','Kisutu'],['MTU MWISHO','Kisutu'],['MT MWISHO','Kisutu'],
    ['BAKRESA','Kisutu'],['KAGERA','Kisutu'],['CLOCK TOWER','Kisutu'],['DTV','Kisutu'],['NIZARI','Kisutu'],
    ['SHRIJEE TOWER','Kisutu'],['SHRIJEE APPT','Kisutu'],['SHRIJEE SUPER','Kisutu'],['MRIMA','Kisutu'],
    ['CHOWPATI','Kisutu'],['SAFARI INN','Kisutu'],['JAMAAT','Kisutu'],['SAIFEE MASJID','Kisutu'],
    ['CITI MALL','Kisutu'],['CITY MALL','Kisutu'],['CITYMALL','Kisutu'],['MNAZI MMOJA','Kariakoo'],
    ['MNAZI MOJA','Kariakoo'],['MNAZI 1','Kariakoo'],
    ['INDIRA GANDHI','Town'],['AZIKIWE','Town'],['POSTA','Town'],['OCEAN RD','Town'],['MAKTABA SQUARE','Town'],
    ['LIVINGSTONE','Kariakoo'],['LIVING STONE','Kariakoo'],['LIVING ST0NE','Kariakoo'],['LIVINSTONE','Kariakoo'],
    ['LIVINDTONR','Kariakoo'],['NYARUNGOMBE','Kariakoo'],["NYARUNG'OMBE",'Kariakoo'],['NARUNGOMBE','Kariakoo'],
    ['NNARUNGOMBE','Kariakoo'],['NWAMWEZI','Kariakoo'],['NYAMWEZI','Kariakoo'],['LUMUMBA','Kariakoo'],
    ['MKUNGUNI','Kariakoo'],['MKUGUNI','Kariakoo'],['MCHIKICHI','Kariakoo'],['MCHIKICHINI','Kariakoo'],
    ['SIKUKUU','Kariakoo'],['SIKUKU','Kariakoo'],['UHURU','Kariakoo'],['MSIMBAZI','Kariakoo'],['SWAHILI','Kariakoo'],
    ['SWHLI','Kariakoo'],['RUFIJI','Kariakoo'],['AGGREY','Kariakoo'],['AGREY','Kariakoo'],['TANDAMTI','Kariakoo'],
    ['LINDI','Kariakoo'],['PEMBA','Kariakoo'],['MPEMBA','Kariakoo'],['AMANI','Kariakoo'],['KIPATA','Kariakoo'],
    ['MUHEZA','Kariakoo'],['MBUNI','Kariakoo'],['CHUI','Kariakoo'],['MVITA','Kariakoo'],['NDOVU','Kariakoo'],
    ['CONGO','Kariakoo'],['TWIGA','Kariakoo'],['MAFIA','Kariakoo'],['MBWIMBWI','Kariakoo'],['MBIMBWI','Kariakoo'],
    ['MBIWMBWI','Kariakoo'],['UDOWE','Kariakoo'],['UNGONI','Kariakoo'],['MATUMBI','Kariakoo'],['ZARAMO','Kariakoo'],
    ['MAHIWA','Kariakoo'],['SOMALI','Kariakoo'],['KIUNGANI','Kariakoo'],['KIUNANI','Kariakoo'],['MANYEMA','Kariakoo'],
    ['NASRA TOWER','Kariakoo'],['GEREZANI','Kariakoo'],['KIPANDE','Kariakoo'],['KFC','Kariakoo'],
    ['SOFIA KAWAWA','Kariakoo'],['SOPHIA KAWAWA','Kariakoo'],['MITUMBA SAFI','Kariakoo'],['UHURU HEIGHTS','Kariakoo'],
    ['BINSLUM','Kariakoo'],['SHRIJI','Kariakoo'],['LIBYA','Kisutu'],
  ]
  for (const [k, v] of streets) if (u.includes(k)) return v
  return 'Kariakoo'
}

// ─── Advance Payment parser ───────────────────────────────────────────────────
// Returns the last month (1-12) the customer is paid through within 2026, or
// null if the text doesn't mean "paid through X". Always within 2026.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
}

function parsePaidThroughMonth(advanceText) {
  if (!advanceText) return null
  const t = String(advanceText).toLowerCase()
  // "Jan- Dec 2026" or "paid 2026 year" → full year
  if (/jan\s*[-–]\s*dec/i.test(t) || /paid\s*2026/i.test(t) || /2026\s*year/i.test(t)) {
    return 12
  }
  // Find any month name in the text; pick the LAST one mentioned.
  let lastMonth = null
  const matches = t.match(/jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t)?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?/gi)
  if (matches) {
    for (const m of matches) {
      const num = MONTHS[m.toLowerCase()]
      if (num) lastMonth = num
    }
  }
  return lastMonth
}

// ─── Main ────────────────────────────────────────────────────────────────────

const wb = XLSX.readFile(SOURCE)
const detailsRows = XLSX.utils.sheet_to_json(wb.Sheets['full details'], { header: 1, raw: false, defval: '' })
const paymentRows = XLSX.utils.sheet_to_json(wb.Sheets['Payment'],      { header: 1, raw: false, defval: '' })
const outstandingRows = XLSX.utils.sheet_to_json(wb.Sheets['Outstanding '], { header: 1, raw: false, defval: '' })

// ─── Process sheet 1 ────────────────────────────────────────────────────────

const renamedDuplicates = []  // { row, original, renamed, name }
const skippedNoFgs = []
const inStockFgs = []
const customerByFgs = new Map() // FGS → customer record (canonical)
const customerByName = new Map() // lowercase name → customer (Sheet 2 name fallback)
const customerByPhone = new Map() // primary phone → customer (Sheet 2 phone fallback)
const usedSerials = new Set()   // every serial we've assigned to anything
const consolidationMap = new Map() // primary phone → canonical customer
// User wants multi-machine consolidation by phone. If two Sheet-1 rows share a
// primary phone they are the same household — merge the second as an extra
// installation under the first. Catches cases like the three "MUHAMAD WAHEED
// MUSHTAQ" rows where the names differ ("(SADIA)", "(MUNIR AHMED)", bare).
const consolidationKey = (phones) => phones[0] ?? ''

for (let i = 1; i < detailsRows.length; i++) {
  const r = detailsRows[i]
  const fgsRaw = r[2]
  const name = String(r[3] ?? '').trim()
  const phoneField = r[4]
  const rawFgs = normalizeFgs(fgsRaw)

  if (!rawFgs) { skippedNoFgs.push(i); continue }

  // Empty rows = machine in stock (no customer to consolidate against)
  if (!name || !phoneField) {
    const finalFgs = makeUniqueSerial(rawFgs, usedSerials)
    if (finalFgs !== rawFgs) renamedDuplicates.push({ row: i, original: rawFgs, renamed: finalFgs, name: '(in stock)' })
    usedSerials.add(finalFgs)
    inStockFgs.push(finalFgs)
    continue
  }

  const phones = parsePhones(phoneField)
  if (phones.length === 0) {
    const finalFgs = makeUniqueSerial(rawFgs, usedSerials)
    if (finalFgs !== rawFgs) renamedDuplicates.push({ row: i, original: rawFgs, renamed: finalFgs, name: '(no phone)' })
    usedSerials.add(finalFgs)
    inStockFgs.push(finalFgs)
    continue
  }

  const dateStr = r[1]
  const location = String(r[5] ?? '').trim()
  const idType = r[6]
  const idNo = String(r[7] ?? '').trim()

  const installation_date = parseDate(dateStr)
  const area = inferArea(location)
  const idCol = idTypeColumn(idType)

  const key = consolidationKey(phones)
  const existing = consolidationMap.get(key)

  if (existing) {
    // Multi-machine: same person, additional installation
    const finalFgs = makeUniqueSerial(rawFgs, usedSerials)
    if (finalFgs !== rawFgs) renamedDuplicates.push({ row: i, original: rawFgs, renamed: finalFgs, name })
    usedSerials.add(finalFgs)
    existing.installations.push({
      ro_serial_number: finalFgs,
      address: location,
      installation_date,
    })
    customerByFgs.set(finalFgs, existing)
  } else {
    const finalFgs = makeUniqueSerial(rawFgs, usedSerials)
    if (finalFgs !== rawFgs) renamedDuplicates.push({ row: i, original: rawFgs, renamed: finalFgs, name })
    usedSerials.add(finalFgs)

    const idFields = {
      nida_number: null, passport_number: null, permit_number: null,
      driving_license_number: null, voter_id_number: null, tin_number: null,
    }
    if (idCol && idNo) idFields[idCol] = idNo

    const entry = {
      primaryFgs: finalFgs,
      name,
      phones,
      area,
      address: location,
      installation_date,
      ...idFields,
      monthly_rent: null,        // filled from Payment sheet later
      installations: [],         // additional machines beyond the primary
    }
    consolidationMap.set(key, entry)
    customerByFgs.set(finalFgs, entry)
    customerByName.set(name.toLowerCase(), entry)
    for (const p of phones) if (!customerByPhone.has(p)) customerByPhone.set(p, entry)
  }
}

// ─── Special case: CHEMI COTEX (only in Sheet 2/3, not Sheet 1) ─────────────
// User asked us to import them with serial "FGS 50LTS" so we don't lose data.
// Their address/installation date are unknown — admin can fill those in later.
{
  const chemiPaymentRow = paymentRows.find(r => /CHEMI\s*COTEX/i.test(String(r[2] ?? '')))
  if (chemiPaymentRow) {
    const phones = parsePhones(chemiPaymentRow[3])
    const finalFgs = makeUniqueSerial('FGS 50LTS', usedSerials)
    usedSerials.add(finalFgs)
    const entry = {
      primaryFgs: finalFgs,
      name: String(chemiPaymentRow[2]).trim(),
      phones,
      area: 'Kariakoo', // unknown — admin will set
      address: '',
      installation_date: parseDate(chemiPaymentRow[0]) ?? null,
      nida_number: null, passport_number: null, permit_number: null,
      driving_license_number: null, voter_id_number: null, tin_number: null,
      monthly_rent: null,
      installations: [],
    }
    consolidationMap.set(`__chemi_cotex__`, entry)
    customerByFgs.set(finalFgs, entry)
    customerByName.set(entry.name.toLowerCase(), entry)
    for (const p of phones) if (!customerByPhone.has(p)) customerByPhone.set(p, entry)
  }
}

// ─── Process sheet 2: monthly_rent + Paid records ────────────────────────────

const paidRecords = []          // { fgs, monthYear, amount, method, date }
const monthlyRentByFgs = new Map() // FGS → number
const paymentNotFound = []

for (let i = 1; i < paymentRows.length; i++) {
  const r = paymentRows[i]
  const rawName = String(r[2] ?? '').trim()
  const fgs = normalizeFgs(r[1])
  const phones = parsePhones(r[3])
  // Skip blank summary/total rows (no FGS, no name, no phone)
  if (!fgs && !rawName && phones.length === 0) continue
  let customer = fgs ? customerByFgs.get(fgs) : null
  // Fallback 1: name-based lookup (NASRA WATSON HAONGA — blank FGS)
  if (!customer && rawName) customer = customerByName.get(rawName.toLowerCase()) ?? null
  // Fallback 2: phone-based lookup (LAILA shares phone with ABBAS, same household)
  if (!customer && phones.length > 0) customer = customerByPhone.get(phones[0]) ?? null
  if (!customer) {
    if (parseAmount(r[4])) paymentNotFound.push({ row: i, fgs: fgs ?? '(blank)', name: rawName })
    continue
  }

  const amount = parseAmount(r[4])
  if (amount != null) {
    monthlyRentByFgs.set(customer.primaryFgs, amount)
    if (customer.monthly_rent == null) customer.monthly_rent = amount
  }

  const lipa = parseAmount(r[5])
  const cash = parseAmount(r[6])
  const payDate = parseDate(r[7]) ?? '2026-05-15'
  const advance = String(r[8] ?? '').trim()

  // What did the customer pay this round?
  const paidAmount = (lipa ?? 0) + (cash ?? 0)
  const method = lipa && !cash ? 'Mobile Money'
              : !lipa && cash ? 'Cash'
              : lipa && cash  ? 'Mobile Money'  // both → call it mobile money, we lose nothing in reporting
              : null

  // Treat any of these as evidence of a May payment
  const paidMay = paidAmount > 0 || /^paid|paid|^pai\s/i.test(advance)
  if (paidMay) {
    paidRecords.push({
      fgs: customer.primaryFgs,
      monthYear: '2026-05',
      amount: paidAmount > 0 ? paidAmount : (amount ?? 0),
      method: method ?? 'Cash',
      date: payDate,
    })
  }

  // Advance: paid through some month >= June
  const paidThrough = parsePaidThroughMonth(advance)
  if (paidThrough) {
    const startMonth = paidThrough >= 5 ? 6 : 1   // "Jan-Dec" or "year" → 1
    const useFullYear = paidThrough === 12 && /jan|year/i.test(advance)
    const fromMonth = useFullYear ? 1 : (paidThrough <= 5 ? null : 6)
    if (fromMonth) {
      for (let m = fromMonth; m <= paidThrough; m++) {
        if (m === 5) continue   // already handled
        const my = `2026-${String(m).padStart(2, '0')}`
        paidRecords.push({
          fgs: customer.primaryFgs,
          monthYear: my,
          amount: amount ?? 0,
          method: method ?? 'Cash',
          date: payDate,
        })
      }
    }
  }
}

// ─── Process sheet 3: Unpaid records for past months Jan–Apr 2026 ────────────

const unpaidRecords = []      // { fgs, monthYear, amount }
const outstandingNotFound = []
const monthCols = { 4: 1, 5: 2, 6: 3, 7: 4, 8: 5 } // col index → month number

for (let i = 1; i < outstandingRows.length; i++) {
  const r = outstandingRows[i]
  const rawName = String(r[2] ?? '').trim()
  const fgs = normalizeFgs(r[1])
  const phones = parsePhones(r[3])
  if (!fgs && !rawName && phones.length === 0) continue
  let customer = fgs ? customerByFgs.get(fgs) : null
  if (!customer && rawName) customer = customerByName.get(rawName.toLowerCase()) ?? null
  if (!customer && phones.length > 0) customer = customerByPhone.get(phones[0]) ?? null
  if (!customer) {
    outstandingNotFound.push({ row: i, fgs: fgs ?? '(blank)', name: rawName })
    continue
  }

  for (const [col, month] of Object.entries(monthCols)) {
    const amount = parseAmount(r[col])
    if (amount && amount > 0) {
      // If we don't yet know this customer's monthly rent (Sheet 2 had no
      // entry for them), the Outstanding amount IS the rent.
      if (customer.monthly_rent == null) customer.monthly_rent = amount
      unpaidRecords.push({
        fgs: customer.primaryFgs,
        monthYear: `2026-${String(month).padStart(2, '0')}`,
        amount,
      })
    }
  }
}

// ─── Final monthly_rent fallback: default to 35,400 (current rate) ───────────
// Customers with no Sheet-2 AMOUNT and no Outstanding entries still need rent
// so payment records can be generated. Admin can correct outliers later.
const DEFAULT_RENT = 35400
const allCustomersForRent = Array.from(consolidationMap.values())
for (const c of allCustomersForRent) {
  if (c.monthly_rent == null) c.monthly_rent = DEFAULT_RENT
}

// ─── Generate past-month Paid records (Jan–Apr 2026) ─────────────────────────
// Per the user's data model: a customer NOT listed in Outstanding for month X
// has paid for X (assuming they were already installed). For each customer, for
// each month from their installation through April 2026, if there's no Unpaid
// record and no Paid record yet, mark it Paid with their monthly_rent.

const PAST_MONTHS = [1, 2, 3, 4]   // 2026 months we have history for
const unpaidKey = (r) => `${r.fgs}|${r.monthYear}`
const unpaidSet = new Set(unpaidRecords.map(unpaidKey))
const paidSet   = new Set(paidRecords.map(p => `${p.fgs}|${p.monthYear}`))

for (const c of allCustomersForRent) {
  if (!c.installation_date || !c.monthly_rent) continue
  const installed = new Date(c.installation_date)
  for (const m of PAST_MONTHS) {
    // Customer must have been installed by the START of this month
    const monthStart = new Date(2026, m - 1, 1)
    if (installed > monthStart) continue
    const monthYear = `2026-${String(m).padStart(2, '0')}`
    const k = `${c.primaryFgs}|${monthYear}`
    if (unpaidSet.has(k) || paidSet.has(k)) continue
    paidRecords.push({
      fgs: c.primaryFgs,
      monthYear,
      amount: c.monthly_rent,
      method: 'Cash',
      // Use mid-month as a placeholder payment date since we don't have the real one
      date: `2026-${String(m).padStart(2, '0')}-15`,
    })
    paidSet.add(k)
  }
}

// Don't double up: if a (fgs, month) is in paidRecords AND unpaidRecords,
// keep the paid one and drop the unpaid one (paid trumps).
const paidKeys = new Set(paidRecords.map(p => `${p.fgs}|${p.monthYear}`))
const cleanUnpaid = unpaidRecords.filter(u => !paidKeys.has(`${u.fgs}|${u.monthYear}`))

// ─── Build SQL ───────────────────────────────────────────────────────────────

const customers = Array.from(consolidationMap.values())

let sql = ''
sql += '-- Generated by scripts/import_kabir.mjs from "Kabir File (3).xlsx".\n'
sql += '-- Run AFTER reset and machines migrations. Wrapped in a transaction.\n\n'
sql += 'BEGIN;\n\n'

// 1. Customers
sql += '-- ─── Customers ─────────────────────────────────────────────────────────\n'
for (const c of customers) {
  const primary = c.phones[0]
  const rest = c.phones.slice(1)
  sql += `INSERT INTO public.customers (name, phone, additional_phones, area, address, ro_serial_number, installation_date, monthly_rent, nida_number, passport_number, permit_number, driving_license_number, voter_id_number, tin_number, status)\n`
  sql += `  VALUES (${sqlString(c.name)}, ${sqlString(primary)}, ${sqlArray(rest)}, ${sqlString(c.area)}, ${sqlString(c.address)}, ${sqlString(c.primaryFgs)}, ${c.installation_date ? sqlString(c.installation_date) : 'NULL'}, ${sqlNum(c.monthly_rent)}, ${sqlString(c.nida_number)}, ${sqlString(c.passport_number)}, ${sqlString(c.permit_number)}, ${sqlString(c.driving_license_number)}, ${sqlString(c.voter_id_number)}, ${sqlString(c.tin_number)}, 'Active');\n`
}

// 2. customer_installations (additional machines for multi-machine customers)
const extraInstallations = customers.flatMap(c => c.installations.map(inst => ({ primaryFgs: c.primaryFgs, ...inst })))
if (extraInstallations.length > 0) {
  sql += '\n-- ─── Additional installations (multi-machine customers) ─────────────────\n'
  for (const e of extraInstallations) {
    sql += `INSERT INTO public.customer_installations (customer_id, ro_serial_number, address, monthly_rent, installation_date, status)\n`
    sql += `  SELECT id, ${sqlString(e.ro_serial_number)}, ${sqlString(e.address)}, 0, ${e.installation_date ? sqlString(e.installation_date) : 'NULL'}, 'Active'\n`
    sql += `    FROM public.customers WHERE ro_serial_number = ${sqlString(e.primaryFgs)} LIMIT 1;\n`
  }
}

// 3. Machines — every FGS, status depends on whether it's tied to a customer
sql += '\n-- ─── Machines (master inventory) ─────────────────────────────────────\n'
const rentedFgs = new Set()
for (const c of customers) {
  rentedFgs.add(c.primaryFgs)
  for (const inst of c.installations) rentedFgs.add(inst.ro_serial_number)
}
const allFgs = new Set([...rentedFgs, ...inStockFgs])
for (const fgs of allFgs) {
  const status = rentedFgs.has(fgs) ? 'Rented' : 'In Stock'
  sql += `INSERT INTO public.machines (ro_serial_number, status) VALUES (${sqlString(fgs)}, ${sqlString(status)}) ON CONFLICT (ro_serial_number) DO NOTHING;\n`
}

// 4. Payments — Paid first, then Unpaid
sql += '\n-- ─── Paid records (May 2026 + advance months) ───────────────────────\n'
for (const p of paidRecords) {
  sql += `INSERT INTO public.payments (customer_id, amount, payment_method, payment_date, month_year, status)\n`
  sql += `  SELECT id, ${sqlNum(p.amount)}, ${sqlString(p.method)}, ${sqlString(p.date)}, ${sqlString(p.monthYear)}, 'Paid'\n`
  sql += `    FROM public.customers WHERE ro_serial_number = ${sqlString(p.fgs)} LIMIT 1\n`
  sql += `  ON CONFLICT (customer_id, month_year) DO UPDATE SET status='Paid', amount=EXCLUDED.amount, payment_method=EXCLUDED.payment_method, payment_date=EXCLUDED.payment_date;\n`
}

sql += '\n-- ─── Unpaid records (past months from Outstanding sheet) ─────────────\n'
for (const u of cleanUnpaid) {
  sql += `INSERT INTO public.payments (customer_id, amount, payment_method, payment_date, month_year, status)\n`
  sql += `  SELECT id, ${sqlNum(u.amount)}, 'Cash', '2026-05-31', ${sqlString(u.monthYear)}, 'Unpaid'\n`
  sql += `    FROM public.customers WHERE ro_serial_number = ${sqlString(u.fgs)} LIMIT 1\n`
  sql += `  ON CONFLICT (customer_id, month_year) DO NOTHING;\n`
}

sql += '\nCOMMIT;\n'
writeFileSync(OUT_SQL, sql)

// ─── Report ──────────────────────────────────────────────────────────────────

let report = ''
report += `Customers (consolidated):       ${customers.length}\n`
report += `Extra installations:            ${extraInstallations.length}\n`
report += `Machines total:                 ${allFgs.size}\n`
report += `  Rented:                       ${rentedFgs.size}\n`
report += `  In Stock:                     ${inStockFgs.length}\n`
report += `Paid records (May + advance):   ${paidRecords.length}\n`
report += `Unpaid records (past months):   ${cleanUnpaid.length}\n`
report += `Renamed duplicate serials:      ${renamedDuplicates.length}\n`
report += `Skipped rows w/o FGS:           ${skippedNoFgs.length}\n`
report += `Payment-sheet rows w/ no matching customer: ${paymentNotFound.length}\n`
report += `Outstanding-sheet rows w/ no matching customer: ${outstandingNotFound.length}\n\n`

report += '── RENAMED DUPLICATE SERIALS (TZ-prefixed) ─────────────────────────\n'
for (const d of renamedDuplicates) {
  report += `Row ${d.row}  ${d.original}  →  ${d.renamed}  (${d.name})\n`
}

if (paymentNotFound.length > 0) {
  report += '\n── PAYMENT ROWS WITH NO MATCHING CUSTOMER ──────────────────────────\n'
  for (const p of paymentNotFound) report += `Row ${p.row}  ${p.fgs}  ${p.name}\n`
}
if (outstandingNotFound.length > 0) {
  report += '\n── OUTSTANDING ROWS WITH NO MATCHING CUSTOMER ──────────────────────\n'
  for (const o of outstandingNotFound) report += `Row ${o.row}  ${o.fgs}  ${o.name}\n`
}

report += '\n── MULTI-MACHINE CUSTOMERS (consolidated) ──────────────────────────\n'
for (const c of customers) {
  if (c.installations.length > 0) {
    const allFgs = [c.primaryFgs, ...c.installations.map(i => i.ro_serial_number)]
    report += `${c.name}  →  ${allFgs.join(', ')}\n`
  }
}

writeFileSync(OUT_REPORT, report)
console.log(report)
console.log(`SQL written to: ${OUT_SQL}`)
console.log(`Report written to: ${OUT_REPORT}`)
