// Parse customers_raw.txt and emit Supabase-ready SQL.
// Usage: node scripts/import_customers.mjs > scripts/import_customers.sql

import { readFileSync, writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const RAW_PATH = join(__dirname, 'customers_raw.txt')
const SQL_PATH = join(__dirname, 'import_customers.sql')
const REPORT_PATH = join(__dirname, 'import_report.txt')

const raw = readFileSync(RAW_PATH, 'utf8')
const lines = raw.split(/\r?\n/).filter(l => l.trim().length > 0)

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sqlString(s) {
  if (s === null || s === undefined || s === '') return 'NULL'
  return "'" + String(s).replace(/'/g, "''") + "'"
}

function sqlArray(arr) {
  if (!arr || arr.length === 0) return "'{}'"
  return "ARRAY[" + arr.map(sqlString).join(', ') + "]::text[]"
}

// Normalize a single phone fragment. Returns +255XXXXXXXXX or original if international.
function normalizePhone(raw) {
  let s = raw.trim()
  if (!s) return null
  // International (+)
  if (s.startsWith('+')) {
    return '+' + s.slice(1).replace(/\D/g, '')
  }
  // Strip dots, spaces, dashes
  let digits = s.replace(/[^\d]/g, '')
  if (!digits) return null
  // If starts with 255, prefix +
  if (digits.startsWith('255')) return '+' + digits
  // If starts with 0, replace with +255
  if (digits.startsWith('0')) return '+255' + digits.slice(1)
  // 9 digits (missing leading 0): prefix 0 then +255
  if (digits.length === 9) return '+255' + digits
  // 10 digits not starting with 0: assume needs leading 0 → +255
  if (digits.length === 10) return '+255' + digits.slice(0)
  // For broken row 493 case ("326.1156359") we add a leading 0 → 0326...
  // After stripping non-digits, we get '3261156359' (10 digits not starting with 0)
  // The user said: add 0 at start, remove the "."
  return '+255' + digits
}

function parsePhones(field) {
  if (!field) return []
  const parts = field.split('/').map(s => s.trim()).filter(Boolean)
  const phones = []
  for (const p of parts) {
    const n = normalizePhone(p)
    if (n) phones.push(n)
  }
  return phones
}

// Normalize date → ISO YYYY-MM-DD or null. Interpret slash dates as D/M/Y.
function parseDate(raw) {
  const s = (raw || '').trim()
  if (!s) return null
  // Try DD-MM-YYYY or D-M-YYYY or D-M-YY
  let m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{2,4})$/)
  if (m) {
    let [, d, mo, y] = m
    if (y.length === 2) y = '20' + y
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  // D/M/YY or D/M/YYYY
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (m) {
    let [, d, mo, y] = m
    if (y.length === 2) y = '20' + y
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return null
}

// Infer area from location free text
function inferArea(location) {
  if (!location) return 'Kariakoo'
  const u = location.toUpperCase()

  const explicit = [
    ['MASAKI', 'Masaki'],
    ['OYSTERBAY', 'Oysterbay'], ['OYSTER BAY', 'Oysterbay'], ['OYSTERLAY', 'Oysterbay'],
    ['UPANGA', 'Upanga'],
    ['KISUTU', 'Kisutu'],
    ['KARIAKOO', 'Kariakoo'], ['KKOO', 'Kariakoo'], ['KKO ', 'Kariakoo'], ['KKKO', 'Kariakoo'],
    ['ILALA', 'Ilala'],
    ['MIKOCHENI', 'Mikocheni'], ['MICOCHENI', 'Mikocheni'],
    ['MSASANI', 'Msasani'],
    ['KINONDONI', 'Kinondoni'],
    ['TEMEKE', 'Temeke'],
    ['MAGOMENI', 'Magomeni'], ['MWINYIMKUU', 'Magomeni'],
    ['JANGWANI', 'Jangwani'],
    ['MBAGALA', 'Mbagala'], ['CHAMAZI', 'Mbagala'], ['VIKIUTA', 'Mbagala'], ['RANGI TATU', 'Mbagala'],
    ['KIPAWA', 'Kipawa'], ['AIRPORT', 'Kipawa'],
    ['KAWE', 'Kawe'], ['BOMA HOUSE', 'Kawe'],
    ['MBEZI', 'Mbezi'], ['VICTORIA', 'Mbezi'], ['JOGOO', 'Mbezi'],
    ['KUNDUCHI', 'Kunduchi'],
    ['VINGUNGUTI', 'Vingunguti'],
    ['YOMBO', 'Yombo'], ['VITUKA', 'Yombo'],
    ['BUZA', 'Buza'],
    ['TANDIKA', 'Tandika'],
  ]
  for (const [k, v] of explicit) if (u.includes(k)) return v

  const streets = [
    // Mikocheni
    ['VH APPT', 'Mikocheni'], ['VH APP', 'Mikocheni'], ['ROSE GARDEN', 'Mikocheni'],
    ['BIMA RD', 'Mikocheni'], ['COCOA', 'Mikocheni'], ['LIGHT INDUSTRIAL', 'Mikocheni'],
    ['LIGHT INDUSTRUAL', 'Mikocheni'],
    // Masaki / Oysterbay
    ['TOURE DRIVE', 'Masaki'], ['HAILE', 'Masaki'], ['SEA CLIFF', 'Masaki'], ['MHANDO', 'Masaki'],
    ['COCO BEACH', 'Oysterbay'], ['CORAL BEACH', 'Oysterbay'], ['YACHT', 'Oysterbay'],
    ['MKADANI', 'Oysterbay'],
    // Msasani
    ['BBQ VILLAGE', 'Msasani'], ['ABUBAKAR MOSQUE', 'Msasani'],
    // Temeke / Tandika area streets
    ['MANDERA', 'Temeke'], ['MBARUKU', 'Temeke'], ['MWEMBE YANGA', 'Temeke'],
    ['MFUGALE', 'Temeke'], ['KURASINI', 'Temeke'], ['MIGOMBANI', 'Temeke'], ['PUGU', 'Temeke'],
    // Ilala
    ['BUNGONI', 'Ilala'], ['KASONGO', 'Ilala'],
    // Kinondoni
    ['MAFINGA', 'Kinondoni'],
    // Jangwani
    ['SEA BREEZE', 'Jangwani'], ['HARMONY APT', 'Jangwani'], ['HARMONY AGRO', 'Jangwani'],
    ['HARMONY APPT', 'Jangwani'],
    // Upanga streets
    ['MFAUME', 'Upanga'], ['KIBASILA', 'Upanga'], ['MAZENGO', 'Upanga'],
    ['ALYKHAN', 'Upanga'], ['ALY KHAN', 'Upanga'], ['ALI KHAN', 'Upanga'],
    ['ALIKHAN', 'Upanga'], ['ALYHASSAN', 'Upanga'], ['ALI HASSAN MWINYI', 'Upanga'],
    ['ALI HASAN', 'Upanga'], ['KITONGA', 'Upanga'], ['MATAKA', 'Upanga'],
    ['MINDU', 'Upanga'], ['MVUMI', 'Upanga'], ['OLYMPIO', 'Upanga'], ['OLIMPIO', 'Upanga'],
    ['OLYMIPIO', 'Upanga'], ['MUNTAZIR', 'Upanga'], ['KILOMBERO', 'Upanga'],
    ['SENEGAL', 'Upanga'], ['LUGALO', 'Upanga'], ['UNDALI', 'Upanga'],
    ['MAWENI', 'Upanga'], ['UN ROAD', 'Upanga'], ['UN RD', 'Upanga'],
    ['ZAHRA ARCADE', 'Upanga'], ['RICHMOND', 'Upanga'], ['CANAL RESIDENCY', 'Upanga'],
    ['CANAL COMPLEX', 'Upanga'], ['MAGORE', 'Upanga'], ['NEELKANT', 'Upanga'],
    ['KALENGA', 'Upanga'], ['SKYLIGHT TOWER', 'Upanga'], ['ELITE RESIDENCY', 'Upanga'],
    ['ELITE TOWER', 'Upanga'], ['PEARL HOME', 'Upanga'], ['PEARLS HOME', 'Upanga'],
    ['TANGA BORA', 'Upanga'], ['UNDOWE', 'Upanga'], ['MATHURADAS', 'Upanga'],
    ['MATHURADAI', 'Upanga'], ['LONGIDO', 'Upanga'], ['NYANGORO', 'Upanga'],
    ['MALIK RD', 'Upanga'], ['MALIK ST', 'Upanga'], ['MAHMUR', 'Upanga'],
    ['KIMWERI', 'Upanga'], ['SHABAN ROBERT', 'Upanga'], ['DAWASA', 'Upanga'],
    ['KIPAPALA', 'Upanga'], ['CRYSTAL TOWER', 'Upanga'], ['CRYSTAL RESIDENCY', 'Upanga'],
    ['CITY FLATS', 'Upanga'], ['CITYFLATS', 'Upanga'], ['PEARL HOMES', 'Upanga'],
    ['SKY LIGHT', 'Upanga'], ['MAZENGO', 'Upanga'],
    // Kisutu / Town
    ['INDIA STR', 'Kisutu'], ['INDIA ST', 'Kisutu'], ['INDIA &', 'Kisutu'],
    ['INDIA ROAD', 'Kisutu'], ['ZANAKI', 'Kisutu'], ['MTENDENI', 'Kisutu'],
    ['MAKAMBA', 'Kisutu'], ['MALI STREET', 'Kisutu'], ['MALI ST', 'Kisutu'],
    ['MOROGOR', 'Kisutu'], ['BIBI TITI', 'Kisutu'], ['BBTITI', 'Kisutu'],
    ['BIBITITI', 'Kisutu'], ['NKURUMAH', 'Kisutu'], ['NKRUMAH', 'Kisutu'],
    ['NKURUMA ', 'Kisutu'], ['MAKTABA', 'Kisutu'], ['BAND STREET', 'Kisutu'],
    ['SAMORA', 'Kisutu'], ['JAMHURI', 'Kisutu'], ['SEWA', 'Kisutu'],
    ['HINDU MANDAL', 'Kisutu'], ['HINDUMANDAL', 'Kisutu'],
    ['MWISHO', 'Kisutu'], ['PRAMUKH SWAMI', 'Kisutu'], ['HAADI', 'Kisutu'],
    ['CHUSI', 'Kisutu'], ['WAKATIBADO', 'Kisutu'], ['MTU MWISHO', 'Kisutu'],
    ['MT MWISHO', 'Kisutu'], ['BAKRESA', 'Kisutu'], ['KAGERA', 'Kisutu'],
    ['CLOCK TOWER', 'Kisutu'], ['DTV', 'Kisutu'], ['NIZARI', 'Kisutu'],
    ['SHRIJEE TOWER', 'Kisutu'], ['SHRIJEE APPT', 'Kisutu'], ['SHRIJEE SUPER', 'Kisutu'],
    ['MRIMA', 'Kisutu'], ['CHOWPATI', 'Kisutu'], ['SAFARI INN', 'Kisutu'],
    ['JAMAAT', 'Kisutu'], ['SAIFEE MASJID', 'Kisutu'], ['CITI MALL', 'Kisutu'],
    ['CITY MALL', 'Kisutu'], ['CITYMALL', 'Kisutu'], ['MNAZI MMOJA', 'Kariakoo'],
    ['MNAZI MOJA', 'Kariakoo'], ['MNAZI 1', 'Kariakoo'],
    // Town
    ['INDIRA GANDHI', 'Town'], ['AZIKIWE', 'Town'], ['POSTA', 'Town'],
    ['OCEAN RD', 'Town'], ['MAKTABA SQUARE', 'Town'],
    // Kariakoo streets
    ['LIVINGSTONE', 'Kariakoo'], ['LIVING STONE', 'Kariakoo'], ['LIVING ST0NE', 'Kariakoo'],
    ['LIVINSTONE', 'Kariakoo'], ['LIVINDTONR', 'Kariakoo'], ['NYARUNGOMBE', 'Kariakoo'],
    ['NYARUNG\'OMBE', 'Kariakoo'], ['NARUNGOMBE', 'Kariakoo'], ['NNARUNGOMBE', 'Kariakoo'],
    ['NWAMWEZI', 'Kariakoo'], ['NYAMWEZI', 'Kariakoo'], ['LUMUMBA', 'Kariakoo'],
    ['MKUNGUNI', 'Kariakoo'], ['MKUGUNI', 'Kariakoo'], ['MCHIKICHI', 'Kariakoo'],
    ['MCHIKICHINI', 'Kariakoo'], ['SIKUKUU', 'Kariakoo'], ['SIKUKU', 'Kariakoo'],
    ['UHURU', 'Kariakoo'], ['MSIMBAZI', 'Kariakoo'], ['SWAHILI', 'Kariakoo'],
    ['RUFIJI', 'Kariakoo'], ['AGGREY', 'Kariakoo'], ['AGREY', 'Kariakoo'],
    ['TANDAMTI', 'Kariakoo'], ['LINDI', 'Kariakoo'], ['PEMBA', 'Kariakoo'],
    ['MPEMBA', 'Kariakoo'], ['AMANI', 'Kariakoo'], ['KIPATA', 'Kariakoo'],
    ['MUHEZA', 'Kariakoo'], ['MBUNI', 'Kariakoo'], ['CHUI', 'Kariakoo'],
    ['MVITA', 'Kariakoo'], ['NDOVU', 'Kariakoo'], ['CONGO', 'Kariakoo'],
    ['TWIGA', 'Kariakoo'], ['MAFIA', 'Kariakoo'], ['MBWIMBWI', 'Kariakoo'],
    ['MBIMBWI', 'Kariakoo'], ['MBIWMBWI', 'Kariakoo'], ['UDOWE', 'Kariakoo'],
    ['UNGONI', 'Kariakoo'], ['MATUMBI', 'Kariakoo'], ['ZARAMO', 'Kariakoo'],
    ['MAHIWA', 'Kariakoo'], ['SOMALI', 'Kariakoo'], ['KIUNGANI', 'Kariakoo'],
    ['KIUNANI', 'Kariakoo'], ['MANYEMA', 'Kariakoo'], ['NASRA TOWER', 'Kariakoo'],
    ['GEREZANI', 'Kariakoo'], ['KIPANDE', 'Kariakoo'], ['KFC KARIAKOO', 'Kariakoo'],
    ['KFC', 'Kariakoo'], ['SOFIA KAWAWA', 'Kariakoo'], ['SOPHIA KAWAWA', 'Kariakoo'],
    ['MITUMBA SAFI', 'Kariakoo'], ['UHURU HEIGHTS', 'Kariakoo'], ['BINSLUM', 'Kariakoo'],
    ['SHRIJI', 'Kariakoo'], ['LIBYA', 'Kisutu'], // most Libya entries are Kisutu/Town
  ]
  for (const [k, v] of streets) if (u.includes(k)) return v

  return 'Kariakoo' // default fallback
}

// ─── Parse rows ───────────────────────────────────────────────────────────────

const rows = []
for (const line of lines) {
  const parts = line.split('|')
  if (parts.length < 6) continue
  const [num, dateStr, fgsRaw, name, phone, location] = parts
  rows.push({
    num: parseInt(num, 10),
    dateStr: (dateStr || '').trim(),
    fgsRaw: (fgsRaw || '').trim(),
    name: (name || '').trim(),
    phone: (phone || '').trim(),
    location: (location || '').trim(),
  })
}

// ─── Detect duplicates ────────────────────────────────────────────────────────

// FGS numbers ending in "B" are explicitly marked as duplicates in the raw file.
// Treat the non-B occurrence as canonical, the B occurrence as a duplicate to skip.
const duplicates = []
const incomplete = []

const cleaned = []
for (const r of rows) {
  // Empty / incomplete
  if (!r.name || !r.phone) {
    incomplete.push(r)
    continue
  }
  // Marked duplicate
  if (/B$/i.test(r.fgsRaw)) {
    duplicates.push(r)
    continue
  }
  cleaned.push(r)
}

// ─── Detect multi-machine groups by (name, primary phone) match ──────────────

const groups = new Map()
for (const r of cleaned) {
  const phones = parsePhones(r.phone)
  r.phones = phones
  r.primaryPhone = phones[0] || null
  // Group key = lowercased name + first phone
  const key = `${r.name.toLowerCase()}|${r.primaryPhone || ''}`
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(r)
}

// Each group: first row = customer record. Additional rows = installations.
const customers = []
const extraInstallations = []

for (const [, group] of groups) {
  const primary = group[0]
  customers.push(primary)
  for (let i = 1; i < group.length; i++) {
    extraInstallations.push({ customerOf: primary, ...group[i] })
  }
}

// ─── Build SQL ───────────────────────────────────────────────────────────────

const flagged = [] // phones that look broken — flagged for manual review

let sql = ''
sql += '-- ====================================================================\n'
sql += '-- Customer + installation import generated by scripts/import_customers.mjs\n'
sql += '-- Run migrations/2026-04-30_phones_areas.sql FIRST.\n'
sql += '-- Wrapped in a transaction; aborts on any error.\n'
sql += '-- ====================================================================\n\n'

sql += 'BEGIN;\n\n'

// Stash a temp table: ro_serial -> customer_id mapping for installation join
sql += '-- Staging: collect new customer ids by ro_serial_number for the installations step.\n'
sql += '-- (We just rely on customers.ro_serial_number being unique-ish here.)\n\n'

for (const c of customers) {
  const isoDate = parseDate(c.dateStr)
  const fgs = c.fgsRaw === 'NOFGS' ? null : c.fgsRaw
  const phones = c.phones
  const primary = phones[0] || null
  const additional = phones.slice(1)
  const area = inferArea(c.location)

  // Flag suspicious phones
  for (const p of phones) {
    const digits = p.replace(/\D/g, '')
    if (digits.length < 11 || digits.length > 13) {
      flagged.push({ fgs, name: c.name, phone: p, reason: `length ${digits.length}` })
    }
  }

  sql += `INSERT INTO public.customers (name, phone, additional_phones, area, address, ro_serial_number, installation_date, status)\n`
  sql += `  VALUES (${sqlString(c.name)}, ${sqlString(primary)}, ${sqlArray(additional)}, ${sqlString(area)}, ${sqlString(c.location)}, ${sqlString(fgs)}, ${isoDate ? sqlString(isoDate) : 'NULL'}, 'Active');\n`
}

if (extraInstallations.length > 0) {
  sql += '\n\n-- ─── Additional installations (multi-machine customers) ───────────────\n'
  for (const e of extraInstallations) {
    const primaryFgs = e.customerOf.fgsRaw
    const isoDate = parseDate(e.dateStr)
    const fgs = e.fgsRaw
    sql += `INSERT INTO public.customer_installations (customer_id, ro_serial_number, address, monthly_rent, installation_date, status)\n`
    sql += `  SELECT id, ${sqlString(fgs)}, ${sqlString(e.location)}, 0, ${isoDate ? sqlString(isoDate) : 'NULL'}, 'Active'\n`
    sql += `    FROM public.customers WHERE ro_serial_number = ${sqlString(primaryFgs)} LIMIT 1;\n`
  }
}

sql += '\nCOMMIT;\n'

writeFileSync(SQL_PATH, sql)

// ─── Report ──────────────────────────────────────────────────────────────────

let report = ''
report += `Total raw rows:           ${rows.length}\n`
report += `Customers imported:       ${customers.length}\n`
report += `Extra installations:      ${extraInstallations.length}\n`
report += `Skipped duplicates:       ${duplicates.length}\n`
report += `Skipped incomplete rows:  ${incomplete.length}\n`
report += `Flagged phone numbers:    ${flagged.length}\n\n`

report += '── DUPLICATE FGS (skipped) ─────────────────────────────────────────\n'
for (const d of duplicates) {
  report += `Row ${d.num}  ${d.fgsRaw}  ${d.name}  ${d.phone}\n`
}

report += '\n── INCOMPLETE (skipped) ────────────────────────────────────────────\n'
for (const i of incomplete) {
  report += `Row ${i.num}  fgs=${i.fgsRaw || '(none)'}  name=${i.name || '(none)'}  date=${i.dateStr || '(none)'}\n`
}

report += '\n── MULTI-MACHINE CUSTOMERS (consolidated) ──────────────────────────\n'
for (const [, group] of groups) {
  if (group.length > 1) {
    const fgsList = group.map(g => g.fgsRaw).join(', ')
    report += `${group[0].name}  →  ${fgsList}\n`
  }
}

report += '\n── FLAGGED PHONES (manual review) ──────────────────────────────────\n'
for (const f of flagged) {
  report += `FGS ${f.fgs || '?'}  ${f.name}  ${f.phone}  (${f.reason})\n`
}

writeFileSync(REPORT_PATH, report)
console.log(report)
console.log(`\nSQL written to: ${SQL_PATH}`)
console.log(`Report written to: ${REPORT_PATH}`)
