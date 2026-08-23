// ─── Enums ────────────────────────────────────────────────────────────────────

export type Area =
  | 'Kariakoo'
  | 'Upanga'
  | 'Town'
  | 'Kisutu'
  | 'Ilala'
  | 'Kinondoni'
  | 'Temeke'
  | 'Mikocheni'
  | 'Msasani'
  | 'Oysterbay'
  | 'Masaki'
  | 'Magomeni'
  | 'Jangwani'
  | 'Mbagala'
  | 'Kipawa'
  | 'Kawe'
  | 'Mbezi'
  | 'Kunduchi'
  | 'Vingunguti'
  | 'Yombo'
  | 'Buza'
  | 'Tandika'

export type CustomerStatus = 'Active' | 'Inactive' | 'Complimentary'
export type PaymentMethod = 'Cash' | 'Mobile Money'
export type PaymentStatus = 'Paid' | 'Unpaid' | 'Partial'
export type ServiceType =
  | 'Filter Replacement'
  | 'Full RO Service'
  | 'Maintenance'
  | 'Repair'
  | 'Installation'
  | 'AMC Service'
export type ServiceStatus = 'Pending' | 'Completed'
export type ServiceCategory = 'troubleshooting' | 'installation' | 'candle_filter'
export type TechnicianServiceType = 'complaints' | 'candle_filter' | 'both'
export type ComplaintType =
  | 'Low Water Pressure'
  | 'Leakage'
  | 'Machine Not Working'
  | 'Bad Taste'
  | 'Other'
export type ComplaintStatus = 'Open' | 'Resolved'
export type UserRole = 'admin' | 'technician'

// ─── Models ───────────────────────────────────────────────────────────────────

export interface Profile {
  id: string
  full_name?: string
  role: UserRole
  phone?: string
  created_at: string
}

export interface Customer {
  id: string
  name: string
  phone: string
  whatsapp_number?: string
  additional_phones?: string[]
  // Computed from customer_installations in all queries
  area: string
  address?: string
  monthly_rent?: number
  installation_date?: string
  ro_serial_number?: string
  ro_model?: string
  latitude?: number
  longitude?: number
  // Identity
  nida_number?: string
  passport_number?: string
  permit_number?: string
  driving_license_number?: string
  voter_id_number?: string
  tin_number?: string
  nida_card_url?: string
  passport_copy_url?: string
  status: CustomerStatus
  created_at: string
  deleted_at?: string
}

export interface RoModel {
  id: string
  name: string
  created_at: string
}

export interface CustomerInstallation {
  id: string
  customer_id: string
  address?: string
  area?: string
  ro_model_id?: string
  ro_serial_number?: string
  monthly_rent: number
  installation_date?: string
  end_date?: string
  status: 'Active' | 'Inactive'
  filter_interval_days?: 30 | 60 | 90
  notes?: string
  created_at: string
  // joined
  ro_model?: Pick<RoModel, 'id' | 'name'>
  customer?: Pick<Customer, 'id' | 'name' | 'phone' | 'deleted_at'>
}

export type PaymentSource = 'manual' | 'azampay'

export interface Payment {
  id: string
  customer_id: string
  amount: number
  payment_method: PaymentMethod
  payment_date: string
  month_year: string // 'YYYY-MM'
  status: PaymentStatus
  recorded_by?: string
  created_at: string
  // AzamPay fields (null/undefined for manual payments)
  installation_id?: string
  machine_reference?: string        // FGS number used, e.g. "FGS-2401"
  azampay_transaction_id?: string
  payment_source?: PaymentSource
  thanks_sent_at?: string
  reminder_sent_at?: string
  // joined
  customer?: Pick<Customer, 'id' | 'name' | 'phone' | 'whatsapp_number' | 'monthly_rent' | 'deleted_at' | 'installation_date'>
}

export interface Technician {
  id: string
  profile_id: string
  name: string
  phone?: string
  email: string
  primary_areas: string[]
  service_types: string[]   // 'complaints' | 'candle_filter' | 'both' — stored as text[]
  created_at: string
}

export interface ServicePart {
  inventory_id: string
  name: string
  quantity: number
}

export interface Service {
  id: string
  customer_id: string
  technician_id?: string
  service_type: ServiceType
  service_category?: ServiceCategory
  installation_id?: string
  complaint_id?: string
  tasks: string[]
  scheduled_date: string
  scheduled_time?: number        // hour 8–17
  completed_date?: string
  status: ServiceStatus
  locked: boolean
  started_at?: string
  completed_at?: string
  parts_used: ServicePart[]
  notes?: string
  tds_before?: number
  tds_after?: number
  machine_photo_url?: string
  batch_id?: string
  stop_order?: number
  created_by?: string
  created_at: string
  // joined
  customer?: Pick<Customer, 'id' | 'name' | 'area' | 'phone' | 'address' | 'deleted_at'>
  technician?: Pick<Technician, 'id' | 'name'>
  installation?: Pick<CustomerInstallation, 'id' | 'ro_serial_number' | 'address' | 'area' | 'filter_interval_days'>
}

export type MachineStatus = 'In Stock' | 'Rented' | 'Maintenance' | 'Retired'

export interface Machine {
  id: string
  ro_serial_number: string
  status: MachineStatus
  notes?: string
  created_at: string
  updated_at: string
}

export interface ServiceRound {
  id: string
  round_date: string
  status: 'Active' | 'Completed'
  generated_at: string
  created_by?: string
}

export interface Complaint {
  id: string
  customer_id: string
  technician_id?: string
  type: ComplaintType
  description?: string
  status: ComplaintStatus
  priority: boolean
  resolved_at?: string
  created_by?: string
  created_at: string
  // joined
  customer?: Pick<Customer, 'id' | 'name' | 'area' | 'phone' | 'address'>
  technician?: Pick<Technician, 'id' | 'name'>
}

export interface InventoryItem {
  id: string
  name: string
  quantity: number
  minimum_stock: number
  created_at: string
}

export interface Sale {
  id: string
  buyer_name: string
  buyer_phone?: string
  buyer_whatsapp?: string
  machine_model?: string
  sale_price?: number
  sale_date: string
  notes?: string
  created_by?: string
  created_at: string
}

export interface QuickNote {
  id: string
  profile_id: string
  content: string
  updated_at: string
}

// ─── Form types ───────────────────────────────────────────────────────────────

export interface CustomerFormData {
  name: string
  phone: string
  whatsapp_number?: string
  nida_number?: string
  passport_number?: string
  permit_number?: string
  driving_license_number?: string
  voter_id_number?: string
  tin_number?: string
  nida_card_url?: string
  passport_copy_url?: string
  status: CustomerStatus
}

export interface PaymentFormData {
  customer_id: string
  amount: number
  payment_method: PaymentMethod
  payment_date: string
  month_year: string
}

export interface SaleFormData {
  buyer_name: string
  buyer_phone?: string
  buyer_whatsapp?: string
  machine_model?: string
  sale_price?: number
  sale_date: string
  notes?: string
}

export interface ServiceFormData {
  customer_id: string
  technician_id?: string
  service_type: ServiceType
  tasks: string[]
  scheduled_date: string
  notes?: string
}

export interface ComplaintFormData {
  customer_id: string
  technician_id?: string
  type: ComplaintType
  description?: string
}
