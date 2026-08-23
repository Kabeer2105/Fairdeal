import type { Area, ServiceType, ComplaintType, PaymentMethod } from '@/types'

export const AREAS: Area[] = [
  'Kariakoo', 'Upanga', 'Town', 'Kisutu', 'Ilala',
  'Kinondoni', 'Temeke', 'Mikocheni', 'Msasani', 'Oysterbay',
  'Masaki', 'Magomeni', 'Jangwani', 'Mbagala', 'Kipawa', 'Kawe',
  'Mbezi', 'Kunduchi', 'Vingunguti', 'Yombo', 'Buza', 'Tandika',
]

// Approximate center coordinates for each Dar es-Salaam area (for map markers)
export const AREA_COORDINATES: Record<Area, [number, number]> = {
  Kariakoo:   [-6.8160,  39.2803],
  Upanga:     [-6.8100,  39.2900],
  Town:       [-6.8147,  39.2858],
  Kisutu:     [-6.8133,  39.2844],
  Ilala:      [-6.8235,  39.2610],
  Kinondoni:  [-6.7924,  39.2533],
  Temeke:     [-6.8840,  39.2890],
  Mikocheni:  [-6.7653,  39.2432],
  Msasani:    [-6.7700,  39.2803],
  Oysterbay:  [-6.7904,  39.2914],
  Masaki:     [-6.7460,  39.2735],
  Magomeni:   [-6.7990,  39.2487],
  Jangwani:   [-6.8141,  39.2724],
  Mbagala:    [-6.9302,  39.2570],
  Kipawa:     [-6.8742,  39.2070],
  Kawe:       [-6.7393,  39.2271],
  Mbezi:      [-6.7167,  39.1633],
  Kunduchi:   [-6.7050,  39.2087],
  Vingunguti: [-6.8369,  39.2362],
  Yombo:      [-6.9079,  39.2344],
  Buza:       [-6.9100,  39.2200],
  Tandika:    [-6.8758,  39.2566],
}

export const SERVICE_TYPES: ServiceType[] = [
  'Filter Replacement',
  'Full RO Service',
  'Maintenance',
  'Repair',
  'Installation',
  'AMC Service',
]

export const FILTER_TASKS = [
  'Sediment Filter (PP)',
  'Pre-Carbon Filter',
  'Post-Carbon Filter',
  'RO Membrane',
  'UF Filter',
  'Mineral Cartridge',
  'Alkaline Filter',
]

export const COMPLAINT_TYPES: ComplaintType[] = [
  'Low Water Pressure',
  'Leakage',
  'Machine Not Working',
  'Bad Taste',
  'Other',
]

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Mobile Money']

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export const PHONE_PREFIX = '+255'

const LIPA_NAMBA_BLOCK = `\n\n💳 For mobile money payment details, please refer to our WhatsApp profile picture. For any assistance, feel free to contact us.`

// WhatsApp message templates
export const WA_PAYMENT_REMINDER = (name: string, amount: number, serialNumber?: string) =>
  `Hello ${name}, your RO rental payment of TSh ${amount.toLocaleString()} is due for this month. Please make payment between 1st and 5th.${serialNumber ? `\n\n*Reference Number: ${serialNumber}*\nPlease use this reference number when making payment (e.g. via Wakala) so we can identify your payment.` : ''}${LIPA_NAMBA_BLOCK}\n\nThank you - FairDeal RO Service.`

// Multi-month reminder — lists every unpaid month and total owed
export const WA_PAYMENT_REMINDER_MULTI = (
  name: string,
  unpaidMonths: string[],  // ['2026-02','2026-03',...]
  total: number,
  serialNumber?: string,
) => {
  const FULL_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
  const list = unpaidMonths
    .map(m => { const [y, mo] = m.split('-').map(Number); return `• ${FULL_MONTHS[mo-1]} ${y}` })
    .join('\n')
  return `Hello ${name}, this is a reminder that your FairDeal RO rental payment is overdue for the following month${unpaidMonths.length > 1 ? 's' : ''}:\n\n${list}\n\n*Total outstanding: TSh ${total.toLocaleString()}*${serialNumber ? `\nReference: ${serialNumber}` : ''}${LIPA_NAMBA_BLOCK}\n\nPlease make payment at your earliest convenience. Thank you – FairDeal RO Service.`
}

export const WA_PAYMENT_THANKS = (name: string, amount: number, month: string, date?: string) =>
  `Hello ${name}, thank you for your RO rental payment of TSh ${amount.toLocaleString()} for ${month}${date ? `, received on ${date}` : ''}. We appreciate your continued support. - FairDeal RO Service.`

// Sent from customer profile when all months up to today are paid
export const WA_ALL_PAID_THANKS = (name: string) =>
  `Hello ${name}, your FairDeal RO rental payments are all up to date — thank you! We appreciate your continued support. - FairDeal RO Service.`
