import { phoneForWhatsApp } from './formatters'
import { WA_PAYMENT_REMINDER, WA_PAYMENT_THANKS } from './constants'

/** Open WhatsApp with a pre-filled message */
export const openWhatsApp = (phone: string, message: string): void => {
  const number = phoneForWhatsApp(phone)
  const encoded = encodeURIComponent(message)
  const url = `https://wa.me/${number}?text=${encoded}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export const sendPaymentReminder = (phone: string, name: string, amount: number, serialNumber?: string): void => {
  openWhatsApp(phone, WA_PAYMENT_REMINDER(name, amount, serialNumber))
}

export const sendPaymentThanks = (phone: string, name: string, amount: number, month: string): void => {
  openWhatsApp(phone, WA_PAYMENT_THANKS(name, amount, month))
}

/** Build SMS URI (opens default SMS app on mobile) */
export const buildSmsUri = (phones: string[], message: string): string => {
  const numbers = phones.map(phoneForWhatsApp).join(',')
  return `sms:${numbers}?body=${encodeURIComponent(message)}`
}
