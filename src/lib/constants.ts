import type { Area, ServiceType, ComplaintType, PaymentMethod } from '@/types'

export const AREAS: Area[] = [
  'Kariakoo', 'Upanga', 'Town', 'Kisutu', 'Ilala',
  'Kinondoni', 'Temeke', 'Mikocheni', 'Msasani', 'Oysterbay',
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

// WhatsApp message templates
export const WA_PAYMENT_REMINDER = (name: string, amount: number) =>
  `Hello ${name}, your RO rental payment of TSh ${amount.toLocaleString()} is due for this month. Please make payment between 1st and 5th. Thank you - FairDeal RO Service.`

export const WA_PAYMENT_THANKS = (name: string, amount: number, month: string) =>
  `Hello ${name}, thank you for your RO rental payment of TSh ${amount.toLocaleString()} for ${month}. We appreciate your continued support. - FairDeal RO Service.`
