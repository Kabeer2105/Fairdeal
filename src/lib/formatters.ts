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
