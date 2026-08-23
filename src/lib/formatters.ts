import { MONTH_NAMES } from './constants'

/** Format number as Tanzanian Shilling: TSh 15,000 */
export const formatTSh = (amount: number): string =>
  `TSh ${amount.toLocaleString('en-US')}`

/** Display phone without +255 prefix: +255 712 345 678 */
export const formatPhone = (phone: string): string => {
  const digits = phone.replace(/^\+255/, '').replace(/\D/g, '')
  if (digits.length === 9) {
    return `+255 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }
  return phone
}

/** Strip + for WhatsApp links: 255712345678 */
export const phoneForWhatsApp = (phone: string): string =>
  phone.replace('+', '')

/**
 * Slugify a technician name into a deterministic auth identifier used as the
 * "email" for Supabase Auth. Technicians sign in with their name only — they
 * never see or use a real email address.
 *   "Kulwa Hassan" → "tech_kulwa-hassan@fairdeal.local"
 */
export const nameToAuthEmail = (name: string): string => {
  const slug = name
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `tech_${slug}@fairdeal.local`
}

/** Format ISO date to readable: 26 Mar 2026 */
export const formatDate = (date: string): string => {
  const d = new Date(date)
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

/** Format YYYY-MM to: March 2026 */
export const formatMonthYear = (monthYear: string): string => {
  const [year, month] = monthYear.split('-')
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ]
  return `${months[parseInt(month, 10) - 1]} ${year}`
}

/** Current month as YYYY-MM */
export const currentMonthYear = (): string => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

// ─── Serial number utilities ──────────────────────────────────────────────────

// FGS/TZ: "FGS 0001" or "TZ 0086"  (space + 4 digits)
// xLTRS:  "50LTRS-001" or "100LTRS-001"  (any number + LTRS- + 3 digits)
const SERIAL_RE = /^(FGS|TZ) \d{4}$|^\d+LTRS-\d{3}$/

/**
 * Validate an RO serial number. Returns an error string if invalid, null if valid.
 * An empty string is treated as "not provided" (valid — serial is optional).
 */
export function validateSerial(s: string): string | null {
  if (!s.trim()) return null
  if (SERIAL_RE.test(s.trim())) return null
  return 'Format must be FGS 0027, TZ 0086, or 50LTRS-001 / 100LTRS-001'
}

/**
 * Try to auto-correct common serial typos on blur:
 *  "fgs27"      → "FGS 0027"
 *  "FGS-27"     → "FGS 0027"
 *  "50ltrs-1"   → "50LTRS-001"
 *  "100ltrs1"   → "100LTRS-001"
 * Returns the original string unchanged if it can't be normalised.
 */
export function normaliseSerial(s: string): string {
  const upper = s.trim().toUpperCase()
  if (!upper) return ''
  // FGS / TZ  →  PREFIX DDDD
  const m = upper.match(/^(FGS|TZ)[\s\-]?(\d{1,4})$/)
  if (m) return `${m[1]} ${m[2].padStart(4, '0')}`
  // xLTRS  →  <N>LTRS-DDD
  const m2 = upper.match(/^(\d+)LTRS[\s\-]?(\d{1,3})$/)
  if (m2) return `${m2[1]}LTRS-${m2[2].padStart(3, '0')}`
  return upper
}
