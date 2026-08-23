import { phoneForWhatsApp } from './formatters'
import { WA_PAYMENT_REMINDER } from './constants'
import { type MessageTemplates, DEFAULT_TEMPLATES, applyTemplate } from '@/hooks/useMessageTemplates'

/** Open WhatsApp with a pre-filled message */
export const openWhatsApp = (phone: string, message: string): void => {
  const number = phoneForWhatsApp(phone)
  const encoded = encodeURIComponent(message)
  const url = `https://wa.me/${number}?text=${encoded}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export const sendPaymentThanks = (
  phone: string,
  name: string,
  amount: number,
  month: string,
  date?: string,
  templates?: MessageTemplates,
): void => {
  const template = templates?.thanks ?? DEFAULT_TEMPLATES.thanks
  const message = applyTemplate(template, {
    name,
    amount: amount.toLocaleString(),
    month,
    date_part: date ? `, received on ${date}` : '',
  })
  openWhatsApp(phone, message)
}

/** Enumerate every YYYY-MM from start to end inclusive */
export function monthRange(start: string, end: string): string[] {
  const months: string[] = []
  let m = start
  while (m <= end) {
    months.push(m)
    const [y, mo] = m.split('-').map(Number)
    const next = new Date(y, mo)
    m = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
  }
  return months
}

const FULL_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

function formatMonthList(unpaidMonths: string[]): string {
  return unpaidMonths
    .map(m => { const [y, mo] = m.split('-').map(Number); return `• ${FULL_MONTHS[mo-1]} ${y}` })
    .join('\n')
}

/**
 * Build the right payment WhatsApp message for a customer.
 * - If any months from install date to `upToMonth` are unpaid → reminder
 * - If all paid → thank-you message
 *
 * `paidMonths` is a Set of 'YYYY-MM' strings that are Paid or Partial.
 */
export function buildPaymentReminderMessage({
  name, installationDate, monthlyRent, paidMonths, upToMonth, serialNumber, templates,
}: {
  name: string
  installationDate: string | undefined
  monthlyRent: number
  paidMonths: Set<string>
  upToMonth: string
  serialNumber?: string
  templates?: MessageTemplates
}): string {
  const yearStart = `${upToMonth.slice(0, 4)}-01`
  const installMonth = installationDate?.slice(0, 7) ?? yearStart
  const startMonth = installMonth > yearStart ? installMonth : yearStart
  const unpaid = monthRange(startMonth, upToMonth).filter(m => !paidMonths.has(m))

  if (unpaid.length === 0) {
    const tmpl = templates?.all_paid ?? DEFAULT_TEMPLATES.all_paid
    return applyTemplate(tmpl, { name })
  }

  const tmpl = templates?.reminder ?? DEFAULT_TEMPLATES.reminder
  return applyTemplate(tmpl, {
    name,
    month_list: formatMonthList(unpaid),
    total: (unpaid.length * monthlyRent).toLocaleString(),
    serial_note: serialNumber ? `\nReference: ${serialNumber}` : '',
  })
}

/** Build SMS URI (opens default SMS app on mobile) */
export const buildSmsUri = (phones: string[], message: string): string => {
  const numbers = phones.map(phoneForWhatsApp).join(',')
  return `sms:${numbers}?body=${encodeURIComponent(message)}`
}

// Keep for any external callers
export const sendPaymentReminder = (phone: string, name: string, amount: number, serialNumber?: string): void => {
  openWhatsApp(phone, WA_PAYMENT_REMINDER(name, amount, serialNumber))
}
