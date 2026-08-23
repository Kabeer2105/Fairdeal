import { useState, useRef, forwardRef, useImperativeHandle } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Phone, MapPin, Calendar, Cpu, Shield, MessageCircle, Pencil, Trash2, Plus, Wrench, AlertCircle, X, MapPinned, FileText, ExternalLink, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useCustomer, useUpdateCustomer, useSoftDeleteCustomer, useUpdateCustomerLocation } from '@/hooks/useCustomers'
import { useCustomers } from '@/hooks/useCustomers'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAllInstallations } from '@/hooks/useInstallations'
import { LocationPickerModal } from '@/components/shared/LocationPickerModal'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { AddServiceSheet } from '@/components/services/AddServiceSheet'
import { CandleFilterSection } from '@/components/services/CandleFilterSection'
import { formatTSh, formatDate, formatMonthYear, validateSerial, normaliseSerial } from '@/lib/formatters'
import { openWhatsApp, buildPaymentReminderMessage } from '@/lib/whatsapp'
import { useLocations } from '@/hooks/useLocations'
import { useCustomerPayments, useMarkPaid, useMarkUnpaid } from '@/hooks/usePayments'
import { useCustomerServices } from '@/hooks/useServices'
import { useCustomerComplaints, useAddComplaint } from '@/hooks/useComplaints'
import { useRoModels } from '@/hooks/useRoModels'
import { useInstallations, useAddInstallation, useUpdateInstallation, useDeleteInstallation, useEndInstallation } from '@/hooks/useInstallations'
import DocUpload from '@/components/shared/DocUpload'
import { useCustomerDocuments, useAddCustomerDocument, useDeleteCustomerDocument, DOC_TYPES } from '@/hooks/useCustomerDocuments'
import { COMPLAINT_TYPES } from '@/lib/constants'
import type { CustomerFormData, CustomerInstallation } from '@/types'

type Tab = 'payments' | 'services' | 'complaints' | 'machines' | 'docs' | 'candle'

const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
const labelClass = "block text-xs font-medium text-slate-500 mb-1"

// ─── Machine accordion item (module-level — must NOT be inside CustomerDetail) ─
// Defining inside the parent causes React to see a new component type on every
// parent render, which unmounts+remounts the input and loses keyboard focus.

export interface MachineAccordionHandle {
  getData: () => { id: string; data: Record<string, unknown> }
}

interface MachineAccordionProps {
  inst: CustomerInstallation
  roModels: { id: string; name: string }[]
  locations: { id: string; name: string }[]
  onReturn: (inst: CustomerInstallation) => void
  onDelete: (id: string) => void
}

const MachineAccordionItem = forwardRef<MachineAccordionHandle, MachineAccordionProps>(
({ inst, roModels, locations, onReturn, onDelete }, ref) => {
  const [isOpen, setIsOpen] = useState(false)
  const [form, setForm] = useState({
    address: inst.address ?? '',
    area: inst.area ?? '',
    ro_model_id: inst.ro_model_id ?? '',
    ro_serial_number: inst.ro_serial_number ?? '',
    monthly_rent: inst.monthly_rent?.toString() ?? '',
    installation_date: inst.installation_date ?? '',
    status: inst.status ?? 'Active' as 'Active' | 'Inactive',
    notes: inst.notes ?? '',
    filter_interval_days: inst.filter_interval_days?.toString() ?? '',
  })

  useImperativeHandle(ref, () => ({
    getData: () => ({
      id: inst.id,
      data: { ...form, monthly_rent: Number(form.monthly_rent) || 0 },
    }),
  }), [form, inst.id])

  return (
    <div className="border border-slate-100 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(o => !o)}
        className="w-full flex items-center justify-between px-3.5 py-3 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
      >
        <div>
          <p className="text-sm font-semibold text-slate-800">{inst.ro_serial_number ?? 'Machine'}</p>
          <p className="text-xs text-slate-400">
            {inst.monthly_rent ? formatTSh(inst.monthly_rent) + '/mo' : 'No rent set'}
            {inst.area ? ` · ${inst.area}` : ''}
          </p>
        </div>
        <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="px-3.5 pt-3 pb-3.5 space-y-3 border-t border-slate-100">
          <div>
            <label className={labelClass}>RO Model</label>
            <select value={form.ro_model_id} onChange={e => setForm(f => ({ ...f, ro_model_id: e.target.value }))} className={inputClass}>
              <option value="">Select model...</option>
              {roModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Serial Number</label>
            <input
              value={form.ro_serial_number}
              onChange={e => setForm(f => ({ ...f, ro_serial_number: e.target.value }))}
              onBlur={e => setForm(f => ({ ...f, ro_serial_number: normaliseSerial(e.target.value) }))}
              placeholder="e.g. FGS 0027"
              className={`${inputClass} ${validateSerial(form.ro_serial_number) && form.ro_serial_number ? 'border-red-300 bg-red-50' : ''}`}
            />
            {validateSerial(form.ro_serial_number) && form.ro_serial_number
              ? <p className="text-xs text-red-500 mt-1">{validateSerial(form.ro_serial_number)}</p>
              : <p className="text-xs text-slate-400 mt-1">Format: FGS 0027 — uppercase, one space, 4 digits</p>
            }
          </div>
          <div>
            <label className={labelClass}>Address</label>
            <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Street, building" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Area</label>
            <select value={form.area} onChange={e => setForm(f => ({ ...f, area: e.target.value }))} className={inputClass}>
              <option value="">Select area...</option>
              {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Monthly Rent (TSh)</label>
            <input
              type="text"
              inputMode="numeric"
              value={form.monthly_rent}
              onChange={e => setForm(f => ({ ...f, monthly_rent: e.target.value }))}
              placeholder="e.g. 15000"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Installation Date</label>
            <input type="date" value={form.installation_date} onChange={e => setForm(f => ({ ...f, installation_date: e.target.value }))} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Candle Filter Cycle</label>
            <select value={form.filter_interval_days} onChange={e => setForm(f => ({ ...f, filter_interval_days: e.target.value }))} className={inputClass}>
              <option value="">No cycle set</option>
              <option value="30">Every 30 days</option>
              <option value="60">Every 60 days</option>
              <option value="90">Every 90 days</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as 'Active' | 'Inactive' }))} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className={inputClass + ' resize-none'} />
          </div>
          <div className="flex gap-2 border-t border-slate-100 mt-3 pt-2">
            <button
              type="button"
              onClick={() => onReturn(inst)}
              className="flex-1 px-3 py-2 rounded-xl border border-amber-200 text-amber-700 text-xs font-semibold hover:bg-amber-50"
            >
              Return Machine
            </button>
            <button
              type="button"
              onClick={() => onDelete(inst.id)}
              className="flex-1 px-3 py-2 rounded-xl border border-red-100 text-red-500 text-xs font-semibold hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  )
})

// ─── New machine inline form (module-level for same reason) ───────────────────

interface NewMachineFormProps {
  roModels: { id: string; name: string }[]
  locations: { id: string; name: string }[]
  onAdd: (data: any) => Promise<void>
  onCancel: () => void
  isAdding: boolean
}

const NewMachineForm = ({ roModels, locations, onAdd, onCancel, isAdding }: NewMachineFormProps) => {
  const [form, setForm] = useState({
    address: '', area: '', ro_model_id: '', ro_serial_number: '',
    monthly_rent: '', installation_date: new Date().toISOString().split('T')[0],
    status: 'Active' as 'Active' | 'Inactive', notes: '',
  })
  const [serialErr, setSerialErr] = useState<string | null>(null)

  const handleAdd = () => {
    const normed = normaliseSerial(form.ro_serial_number)
    const err = form.ro_serial_number ? validateSerial(normed) : null
    if (err) { setSerialErr(err); return }
    setSerialErr(null)
    onAdd({ ...form, ro_serial_number: normed || undefined, monthly_rent: Number(form.monthly_rent) || 0 })
  }

  return (
    <div className="border border-teal-200 rounded-xl px-3.5 pt-3 pb-3.5 space-y-3 bg-teal-50/40">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-teal-700 uppercase tracking-wide">New Machine</p>
        <button type="button" onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X size={14} /></button>
      </div>
      <div>
        <label className={labelClass}>RO Model</label>
        <select value={form.ro_model_id} onChange={e => setForm(f => ({ ...f, ro_model_id: e.target.value }))} className={inputClass}>
          <option value="">Select model...</option>
          {roModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass}>Serial Number</label>
        <input
          value={form.ro_serial_number}
          onChange={e => { setForm(f => ({ ...f, ro_serial_number: e.target.value })); setSerialErr(null) }}
          onBlur={e => setForm(f => ({ ...f, ro_serial_number: normaliseSerial(e.target.value) }))}
          placeholder="e.g. FGS 0027"
          className={`${inputClass} ${serialErr ? 'border-red-300 bg-red-50' : ''}`}
        />
        {serialErr
          ? <p className="text-xs text-red-500 mt-1">{serialErr}</p>
          : <p className="text-xs text-slate-400 mt-1">Format: FGS 0027 — uppercase, one space, 4 digits</p>
        }
      </div>
      <div>
        <label className={labelClass}>Address</label>
        <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} placeholder="Street, building" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Area</label>
        <select value={form.area} onChange={e => setForm(f => ({ ...f, area: e.target.value }))} className={inputClass}>
          <option value="">Select area...</option>
          {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass}>Monthly Rent (TSh)</label>
        <input type="text" inputMode="numeric" value={form.monthly_rent} onChange={e => setForm(f => ({ ...f, monthly_rent: e.target.value }))} placeholder="e.g. 15000" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Installation Date</label>
        <input type="date" value={form.installation_date} onChange={e => setForm(f => ({ ...f, installation_date: e.target.value }))} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Status</label>
        <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as 'Active' | 'Inactive' }))} className={inputClass}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>
      <div>
        <label className={labelClass}>Notes</label>
        <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className={inputClass + ' resize-none'} />
      </div>
      <button
        type="button"
        onClick={handleAdd}
        disabled={isAdding}
        className="w-full bg-teal-600 text-white text-xs font-semibold py-2.5 rounded-xl disabled:opacity-60"
      >
        {isAdding ? 'Adding...' : 'Add Machine'}
      </button>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

const CustomerDetail = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: customer, isLoading } = useCustomer(id!)
  const updateCustomer = useUpdateCustomer()
  const updateLocation = useUpdateCustomerLocation()
  const softDelete = useSoftDeleteCustomer()
  const { data: locations = [] } = useLocations()
  const { data: roModels = [] } = useRoModels()
  const { data: customerPayments = [], isLoading: loadingPayments } = useCustomerPayments(id!)
  const { data: customerServices = [] } = useCustomerServices(id!)
  const { data: customerComplaints = [] } = useCustomerComplaints(id!)
  const { data: installations = [] } = useInstallations(id!)
  const addInstallation = useAddInstallation()
  const updateInstallation = useUpdateInstallation()
  const deleteInstallation = useDeleteInstallation()
  const endInstallation = useEndInstallation()
  const { data: customerDocs = [] } = useCustomerDocuments(id!)
  const addDoc = useAddCustomerDocument()
  const deleteDoc = useDeleteCustomerDocument()
  const { data: allCustomers = [] } = useCustomers()
  const { data: allTechnicians = [] } = useTechnicians()
  const { data: allInstallations = [] } = useAllInstallations()
  const addComplaint = useAddComplaint()

  const markPaidHook = useMarkPaid()
  const markUnpaidHook = useMarkUnpaid()
  const [showIdDocs, setShowIdDocs] = useState(false)

  const [addDocType, setAddDocType] = useState(DOC_TYPES[0])
  const [addDocCustomType, setAddDocCustomType] = useState('')
  const [showAddDoc, setShowAddDoc] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>('payments')
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [showNewMachineForm, setShowNewMachineForm] = useState(false)
  const [returnMachineInst, setReturnMachineInst] = useState<CustomerInstallation | null>(null)
  const [deleteMachineId, setDeleteMachineId] = useState<string | null>(null)
  const [addServiceOpen, setAddServiceOpen] = useState(false)
  const [addComplaintOpen, setAddComplaintOpen] = useState(false)
  const [complaintType, setComplaintType] = useState<typeof COMPLAINT_TYPES[number]>(COMPLAINT_TYPES[0])
  const [complaintDesc, setComplaintDesc] = useState('')
  const [complaintPriority, setComplaintPriority] = useState(false)
  const [complaintError, setComplaintError] = useState('')
  const [complaintSuccess, setComplaintSuccess] = useState(false)

  const serialsByCustomer: Record<string, string[]> = {}
  for (const inst of allInstallations) {
    if (!inst.ro_serial_number) continue
    if (!serialsByCustomer[inst.customer_id]) serialsByCustomer[inst.customer_id] = []
    if (!serialsByCustomer[inst.customer_id].includes(inst.ro_serial_number))
      serialsByCustomer[inst.customer_id].push(inst.ro_serial_number)
  }

  const handleAddComplaint = async () => {
    setComplaintError('')
    try {
      await addComplaint.mutateAsync({
        customer_id: id!,
        type: complaintType as any,
        description: complaintDesc || undefined,
        priority: complaintPriority,
      } as any)
      setComplaintSuccess(true)
      setTimeout(() => {
        setAddComplaintOpen(false)
        setComplaintSuccess(false)
        setComplaintType(COMPLAINT_TYPES[0])
        setComplaintDesc('')
        setComplaintPriority(false)
      }, 1200)
    } catch {
      setComplaintError('Failed to add complaint. Please try again.')
    }
  }

  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Partial<CustomerFormData>>()
  const machineRefs = useRef<Map<string, MachineAccordionHandle>>(new Map())

  const onSaveAll = async (data: Partial<CustomerFormData>) => {
    // 1. Save customer row (name, phone, status, ID docs, etc.)
    await updateCustomer.mutateAsync({ id: id!, data })

    // 2. Save every machine installation row in parallel.
    //    Convert empty strings to undefined so Postgres doesn't reject
    //    a blank string where it expects a UUID or date.
    await Promise.all(
      [...machineRefs.current.values()].map(handle => {
        const { id: instId, data: raw } = handle.getData()
        return updateInstallation.mutateAsync({
          id: instId,
          customer_id: id!,
          data: {
            address:               (raw.address           as string) || undefined,
            area:                  (raw.area              as string) || undefined,
            ro_model_id:           (raw.ro_model_id       as string) || undefined,
            ro_serial_number:      raw.ro_serial_number ? normaliseSerial(raw.ro_serial_number as string) || undefined : undefined,
            monthly_rent:          Number(raw.monthly_rent) || 0,
            installation_date:     (raw.installation_date as string) || undefined,
            status:                raw.status as 'Active' | 'Inactive',
            notes:                 (raw.notes             as string) || undefined,
            filter_interval_days:  raw.filter_interval_days ? (Number(raw.filter_interval_days) as 30 | 60 | 90) : undefined,
          },
        })
      })
    )

    // Closing the modal is the success signal
    setEditOpen(false)
    setShowNewMachineForm(false)
    setShowIdDocs(false)
  }

  const onDelete = async () => {
    await softDelete.mutateAsync(id!)
    navigate('/customers')
  }

  const handleAddMachine = async (data: any) => {
    await addInstallation.mutateAsync({
      customer_id: id!,
      address: data.address || undefined,
      area: data.area || undefined,
      ro_model_id: data.ro_model_id || undefined,
      ro_serial_number: data.ro_serial_number ? normaliseSerial(data.ro_serial_number) || undefined : undefined,
      monthly_rent: data.monthly_rent,
      installation_date: data.installation_date || undefined,
      status: data.status,
      notes: data.notes || undefined,
    })
    setShowNewMachineForm(false)
  }

  if (isLoading) {
    return (
      <AppShell>
        <PageHeader title="Customer" backTo="/customers" />
        <div className="px-4 pt-4 space-y-3 animate-pulse">
          <div className="bg-white rounded-2xl h-40" />
          <div className="bg-white rounded-2xl h-24" />
        </div>
      </AppShell>
    )
  }

  if (!customer) {
    return (
      <AppShell>
        <PageHeader title="Customer" backTo="/customers" />
        <EmptyState icon={AlertCircle} title="Customer not found" />
      </AppShell>
    )
  }

  const totalRent = installations.length > 0
    ? installations.filter(i => i.status === 'Active').reduce((sum, i) => sum + i.monthly_rent, 0)
    : customer.monthly_rent ?? 0

  const earliestInstallDate = installations.length > 0
    ? installations.reduce<string | null>((earliest, i) => {
        if (!i.installation_date) return earliest
        if (!earliest) return i.installation_date
        return i.installation_date < earliest ? i.installation_date : earliest
      }, null) ?? customer.installation_date
    : customer.installation_date

  const paymentByMonth = new Map(customerPayments.map(p => [p.month_year, p]))

  // Synchronous — message pre-computed from local cache, no async needed (iOS safe)
  const handleWhatsAppReminder = () => {
    const today = new Date()
    const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
    const paidMonths = new Set(
      [...paymentByMonth.entries()]
        .filter(([, p]) => p.status === 'Paid' || p.status === 'Partial')
        .map(([m]) => m)
    )
    openWhatsApp(
      customer.whatsapp_number || customer.phone,
      buildPaymentReminderMessage({
        name: customer.name,
        installationDate: earliestInstallDate,
        monthlyRent: totalRent,
        paidMonths,
        upToMonth: currentMonth,
        serialNumber: activeInstallations[0]?.ro_serial_number,
      })
    )
  }

  const paymentMonths: string[] = (() => {
    const currentYear = new Date().getFullYear()
    const yearStart = `${currentYear}-01`
    const yearEnd   = `${currentYear}-12`
    // Start from whichever is later: installation month or Jan of current year
    const installMonth = earliestInstallDate?.slice(0, 7) ?? yearStart
    const startMonth = installMonth > yearStart ? installMonth : yearStart
    // End at Dec of current year, or later if there are advance payments
    const latestPayment = customerPayments.reduce(
      (max, p) => (p.month_year > max ? p.month_year : max), yearEnd
    )
    const months: string[] = []
    let m = startMonth
    while (m <= latestPayment) {
      months.push(m)
      const [y, mo] = m.split('-').map(Number)
      const next = new Date(y, mo)
      m = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
    }
    return months.reverse()
  })()

  const idFields = [
    { label: 'NIDA', value: customer.nida_number },
    { label: 'Passport', value: customer.passport_number },
    { label: 'Permit', value: customer.permit_number },
    { label: 'Driving License', value: customer.driving_license_number },
    { label: 'Voter ID', value: customer.voter_id_number },
    { label: 'TIN', value: customer.tin_number },
  ].filter(f => f.value)

  const activeInstallations = installations.filter(i => !i.end_date)
  const returnedInstallations = installations.filter(i => !!i.end_date)

  return (
    <AppShell>
      <PageHeader
        title={customer.name}
        backTo="/customers"
        right={
          <Badge variant={customer.status === 'Active' ? 'active' : customer.status === 'Complimentary' ? 'complimentary' : 'inactive'}>
            {customer.status}
          </Badge>
        }
      />

      <div className="px-4 pt-3 pb-8 space-y-3">

        {/* Info Card */}
        <div className="bg-white rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
              <span className="text-teal-700 font-bold text-lg">{customer.name.charAt(0)}</span>
            </div>
            <div className="text-right">
              {totalRent > 0 && (
                <p className="text-lg font-bold text-teal-600">
                  {formatTSh(totalRent)}<span className="text-xs font-normal text-slate-400">/mo</span>
                </p>
              )}
              {installations.length > 0 && (
                <p className="text-xs text-slate-400">{activeInstallations.length} machine{activeInstallations.length !== 1 ? 's' : ''}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Phone size={14} className="text-slate-400 shrink-0" />
              <span>{customer.phone}</span>
            </div>
            {customer.whatsapp_number && customer.whatsapp_number !== customer.phone && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <MessageCircle size={14} className="text-green-500 shrink-0" />
                <span>WhatsApp: {customer.whatsapp_number}</span>
              </div>
            )}
            {customer.address && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <MapPin size={14} className="text-slate-400 shrink-0" />
                <span className="flex-1">{customer.address}, {customer.area}</span>
              </div>
            )}
            {!customer.address && customer.area && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <MapPin size={14} className="text-slate-400 shrink-0" />
                <span className="flex-1">{customer.area}</span>
              </div>
            )}
            <button
              onClick={() => setPinOpen(true)}
              className="flex items-center gap-1.5 text-xs font-medium text-teal-600 hover:text-teal-700 mt-0.5"
            >
              <MapPinned size={12} />
              {customer.latitude != null && customer.longitude != null
                ? `Pin set (${customer.latitude.toFixed(4)}, ${customer.longitude.toFixed(4)}) — Edit`
                : 'Set location on map'}
            </button>
            {customer.installation_date && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Calendar size={14} className="text-slate-400 shrink-0" />
                <span>Installed: {formatDate(customer.installation_date)}</span>
              </div>
            )}
            {activeInstallations.length > 0 && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Cpu size={14} className="text-slate-400 shrink-0" />
                <span>{activeInstallations.map(i => i.ro_serial_number).filter(Boolean).join(' · ')}</span>
              </div>
            )}
            {customer.ro_model && installations.length === 0 && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Cpu size={14} className="text-slate-400 shrink-0" />
                <span>{customer.ro_model}{customer.ro_serial_number && ` · ${customer.ro_serial_number}`}</span>
              </div>
            )}
            {idFields.length > 0 && (
              <div className="flex items-start gap-2 text-sm text-slate-600">
                <Shield size={14} className="text-slate-400 shrink-0 mt-0.5" />
                <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                  {idFields.map(f => (
                    <span key={f.label} className="text-xs text-slate-500">{f.label}: {f.value}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => { setEditOpen(true); setShowNewMachineForm(false) }}
            className="col-span-2 flex items-center justify-center gap-2 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil size={15} /> Edit Customer
          </button>

          <button
            onClick={() => navigate(`/payments/add?customer=${id}`)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Record Payment
          </button>

          <button
            onClick={() => setAddServiceOpen(true)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Schedule Service
          </button>

          <button
            onClick={() => setAddComplaintOpen(true)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Add Complaint
          </button>

          <button
            onClick={handleWhatsAppReminder}
            className="flex items-center justify-center gap-1.5 bg-green-50 border border-green-200 rounded-xl py-2.5 text-sm font-medium text-green-700 hover:bg-green-100"
          >
            <MessageCircle size={15} /> WhatsApp
          </button>

          <button
            onClick={() => setDeleteOpen(true)}
            className="col-span-2 flex items-center justify-center gap-2 bg-red-50 border border-red-100 rounded-xl py-2.5 text-sm font-medium text-red-600 hover:bg-red-100"
          >
            <Trash2 size={15} /> Delete Customer
          </button>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-2xl overflow-hidden">
          <div className="flex border-b border-slate-100 overflow-x-auto">
            {(['payments', 'services', 'candle', 'complaints', 'machines', 'docs'] as Tab[]).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-shrink-0 px-3 py-3 text-xs font-medium capitalize transition-colors ${
                  activeTab === tab
                    ? 'text-teal-600 border-b-2 border-teal-600'
                    : 'text-slate-400'
                }`}
              >
                {tab === 'machines' ? `Machines${installations.length > 0 ? ` (${installations.length})` : ''}` : tab === 'candle' ? 'Candle' : tab}
              </button>
            ))}
          </div>

          <div className="p-4">
            {activeTab === 'payments' && (
              loadingPayments ? (
                <div className="space-y-2 animate-pulse">
                  {[1,2,3,4,5].map(i => <div key={i} className="h-10 bg-slate-100 rounded-xl" />)}
                </div>
              ) : paymentMonths.length === 0 ? (
                <EmptyState icon={Plus} title="No payments recorded" description="Payment history will appear here" />
              ) : (
                <div className="space-y-0">
                  {paymentMonths.map(month => {
                    const p = paymentByMonth.get(month)
                    const isPaid = p?.status === 'Paid' || p?.status === 'Partial'
                    return (
                      <div key={month} className="flex items-center justify-between py-2.5 border-b border-slate-50 last:border-0">
                        <div>
                          <p className="text-sm font-medium text-slate-800">{formatMonthYear(month)}</p>
                          {p && p.payment_date && (
                            <p className="text-xs text-slate-400">{p.payment_date}{p.payment_method ? ` · ${p.payment_method}` : ''}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {p && p.status !== 'Unpaid' && (
                            <p className="text-sm font-bold text-teal-600">{formatTSh(p.amount)}</p>
                          )}
                          {isPaid ? (
                            <button
                              onClick={() => markUnpaidHook.mutate({ customerId: id!, monthYear: month })}
                              className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 active:bg-teal-200"
                            >
                              {p?.status ?? 'Paid'}
                            </button>
                          ) : (
                            <button
                              onClick={() => markPaidHook.mutate({ customerId: id!, monthYear: month, amount: totalRent, paymentMethod: 'Cash' })}
                              className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 active:bg-teal-100 active:text-teal-700"
                            >
                              Unpaid
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            )}
            {activeTab === 'services' && (
              customerServices.length === 0 ? (
                <EmptyState icon={Wrench} title="No services yet" description="Service history will appear here" />
              ) : (
                <div className="space-y-2">
                  {customerServices.map(s => (
                    <div key={s.id} className="py-2 border-b border-slate-50 last:border-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-slate-800">{s.service_type}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${s.status === 'Completed' ? 'bg-teal-100 text-teal-700' : 'bg-amber-100 text-amber-700'}`}>
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatDate(s.scheduled_date)}
                        {s.completed_date && ` · Done ${formatDate(s.completed_date)}`}
                        {s.technician && ` · ${s.technician.name}`}
                      </p>
                      {s.tasks.length > 0 && (
                        <p className="text-xs text-slate-400 mt-0.5 truncate">Tasks: {s.tasks.join(', ')}</p>
                      )}
                      {s.status === 'Completed' && (s.tds_before != null || s.tds_after != null) && (
                        <p className="text-xs text-teal-600 mt-0.5">
                          TDS: {s.tds_before ?? '–'} → {s.tds_after ?? '–'} ppm
                        </p>
                      )}
                      {s.status === 'Completed' && s.parts_used?.length > 0 && (
                        <p className="text-xs text-slate-400 mt-0.5 truncate">
                          Parts: {s.parts_used.map(p => `${p.name} ×${p.quantity}`).join(', ')}
                        </p>
                      )}
                      {s.notes && (
                        <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{s.notes}</p>
                      )}
                      {s.machine_photo_url && (
                        <a href={s.machine_photo_url} target="_blank" rel="noopener noreferrer">
                          <img src={s.machine_photo_url} alt="Machine" className="mt-1 w-full max-h-32 object-cover rounded-lg" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
            {activeTab === 'complaints' && (
              customerComplaints.length === 0 ? (
                <EmptyState icon={AlertCircle} title="No complaints" description="Complaints will appear here" />
              ) : (
                <div className="space-y-2">
                  {customerComplaints.map(c => (
                    <div key={c.id} className="py-2 border-b border-slate-50 last:border-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-slate-800">{c.type}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${c.status === 'Resolved' ? 'bg-teal-100 text-teal-700' : 'bg-red-100 text-red-600'}`}>
                          {c.status}
                        </span>
                      </div>
                      {c.description && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{c.description}</p>
                      )}
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatDate(c.created_at.split('T')[0])}
                        {c.technician && ` · ${c.technician.name}`}
                      </p>
                    </div>
                  ))}
                </div>
              )
            )}
            {activeTab === 'candle' && (
              <CandleFilterSection
                customerId={id!}
                installations={installations}
                technicians={allTechnicians}
              />
            )}
            {activeTab === 'machines' && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs text-slate-500">
                    {installations.length === 0 ? 'No machines added yet' : `${activeInstallations.length} active`}
                  </p>
                  <button
                    onClick={() => { setEditOpen(true); setShowNewMachineForm(true) }}
                    className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
                  >
                    <Plus size={14} /> Add Machine
                  </button>
                </div>
                {installations.length === 0 ? (
                  <EmptyState icon={Cpu} title="No machines" description="Add each machine this customer has rented" />
                ) : (
                  <div className="space-y-3">
                    {activeInstallations.map(inst => (
                      <div key={inst.id} className="border border-slate-100 rounded-xl p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-800">
                                {inst.ro_model?.name ?? inst.ro_serial_number ?? 'Machine'}
                              </span>
                            </div>
                            {inst.ro_serial_number && (
                              <p className="text-xs text-slate-400 mt-0.5">S/N: {inst.ro_serial_number}</p>
                            )}
                            {inst.address && (
                              <p className="text-xs text-slate-500 mt-0.5">
                                <MapPin size={10} className="inline mr-0.5" />{inst.address}{inst.area && `, ${inst.area}`}
                              </p>
                            )}
                            {inst.installation_date && (
                              <p className="text-xs text-slate-400 mt-0.5">Installed: {formatDate(inst.installation_date)}</p>
                            )}
                            <p className="text-sm font-bold text-teal-600 mt-1">{formatTSh(inst.monthly_rent)}/mo</p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <button
                              onClick={() => setReturnMachineInst(inst)}
                              title="Return machine"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                            >
                              <X size={13} />
                            </button>
                            <button onClick={() => setDeleteMachineId(inst.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50">
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        {inst.notes && (
                          <p className="text-xs text-slate-400 mt-2 pt-2 border-t border-slate-50">{inst.notes}</p>
                        )}
                      </div>
                    ))}
                    {returnedInstallations.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs text-slate-400 font-medium mb-2">Previously returned</p>
                        {returnedInstallations.map(inst => (
                          <div key={inst.id} className="border border-slate-100 rounded-xl p-3 opacity-50 mb-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-slate-600">{inst.ro_serial_number ?? 'Machine'}</p>
                                {inst.installation_date && (
                                  <p className="text-xs text-slate-400">{formatDate(inst.installation_date)} → {formatDate(inst.end_date!)}</p>
                                )}
                              </div>
                              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Returned</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {installations.length > 0 && (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <p className="text-xs text-slate-500">Total active rent</p>
                        <p className="text-sm font-bold text-teal-600">{formatTSh(activeInstallations.filter(i => i.status === 'Active').reduce((s, i) => s + i.monthly_rent, 0))}/mo</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {activeTab === 'docs' && (
              <div className="space-y-3">
                {customerDocs.length === 0 && !showAddDoc && (
                  <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
                    <FileText size={13} />
                    <span>No documents uploaded yet</span>
                  </div>
                )}
                {customerDocs.map(doc => (
                  <div key={doc.id} className="flex items-center gap-3 bg-teal-50 border border-teal-100 rounded-xl px-3.5 py-2.5">
                    <FileText size={15} className="text-teal-600 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-teal-700">{doc.doc_type}</p>
                      <a href={doc.url} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-teal-600 hover:underline flex items-center gap-1">
                        View document <ExternalLink size={10} />
                      </a>
                    </div>
                    <button
                      onClick={() => deleteDoc.mutate({ id: doc.id, customer_id: id! })}
                      className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {showAddDoc ? (
                  <div className="border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex gap-2">
                      <select
                        value={addDocType}
                        onChange={e => setAddDocType(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      >
                        {DOC_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <button onClick={() => setShowAddDoc(false)} className="p-2 text-slate-400 hover:text-slate-600">
                        <X size={16} />
                      </button>
                    </div>
                    {addDocType === 'Other' && (
                      <input
                        value={addDocCustomType}
                        onChange={e => setAddDocCustomType(e.target.value)}
                        placeholder="Document type name..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    )}
                    <DocUpload
                      label=""
                      onChange={url => {
                        if (!url) return
                        const type = addDocType === 'Other' ? (addDocCustomType.trim() || 'Other') : addDocType
                        addDoc.mutate({ customer_id: id!, doc_type: type, url })
                        setShowAddDoc(false)
                        setAddDocCustomType('')
                        setAddDocType(DOC_TYPES[0])
                      }}
                      folder="fairdeal/docs"
                    />
                  </div>
                ) : (
                  <button
                    onClick={() => setShowAddDoc(true)}
                    className="flex items-center gap-1.5 text-xs font-medium text-teal-600 hover:text-teal-700 pt-1"
                  >
                    <Plus size={14} /> Add Document
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Master Edit Modal (customer info + machines) ── */}
      <Modal isOpen={editOpen} title="Edit Customer" onClose={() => { setEditOpen(false); setShowNewMachineForm(false); setShowIdDocs(false) }}>
        <form onSubmit={handleSubmit(onSaveAll)} className="space-y-3">

          {/* Customer Info */}
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Customer Info</p>
          <div>
            <label className={labelClass}>Full Name</label>
            <input {...register('name')} defaultValue={customer.name} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Phone</label>
            <input {...register('phone')} defaultValue={customer.phone} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>WhatsApp <span className="text-slate-400 font-normal">(if different)</span></label>
            <input {...register('whatsapp_number')} defaultValue={customer.whatsapp_number ?? ''} placeholder="e.g. +255712345678" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select {...register('status')} defaultValue={customer.status} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Complimentary">Complimentary</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowIdDocs(v => !v)}
            className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2 w-full text-left"
          >
            {showIdDocs ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Identity Documents
            {idFields.length > 0 && (
              <span className="ml-1 text-teal-600 normal-case font-normal tracking-normal">({idFields.length} saved)</span>
            )}
          </button>
          {showIdDocs && (
            <>
              <div>
                <label className={labelClass}>NIDA Number</label>
                <input {...register('nida_number')} defaultValue={customer.nida_number ?? ''} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Passport Number</label>
                <input {...register('passport_number')} defaultValue={customer.passport_number ?? ''} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Residence Permit</label>
                <input {...register('permit_number')} defaultValue={customer.permit_number ?? ''} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Driving License</label>
                <input {...register('driving_license_number')} defaultValue={customer.driving_license_number ?? ''} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Voter ID (Kadi ya Kura)</label>
                <input {...register('voter_id_number')} defaultValue={customer.voter_id_number ?? ''} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>TIN Number</label>
                <input {...register('tin_number')} defaultValue={customer.tin_number ?? ''} className={inputClass} />
              </div>
            </>
          )}

          {/* Machines Section */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Machines {activeInstallations.length > 0 && `(${activeInstallations.length})`}
              </p>
              {!showNewMachineForm && (
                <button
                  type="button"
                  onClick={() => setShowNewMachineForm(true)}
                  className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
                >
                  <Plus size={14} /> Add Machine
                </button>
              )}
            </div>

            {activeInstallations.length === 0 && !showNewMachineForm && (
              <p className="text-xs text-slate-400 text-center py-2">No active machines — add one below</p>
            )}

            <div className="space-y-2">
              {activeInstallations.map(inst => (
                <MachineAccordionItem
                  key={inst.id}
                  ref={el => {
                    if (el) machineRefs.current.set(inst.id, el)
                    else machineRefs.current.delete(inst.id)
                  }}
                  inst={inst}
                  roModels={roModels}
                  locations={locations}
                  onReturn={i => { setReturnMachineInst(i); setEditOpen(false) }}
                  onDelete={instId => { setDeleteMachineId(instId); setEditOpen(false) }}
                />
              ))}
            </div>

            {showNewMachineForm && (
              <NewMachineForm
                roModels={roModels}
                locations={locations}
                onAdd={handleAddMachine}
                onCancel={() => setShowNewMachineForm(false)}
                isAdding={addInstallation.isPending}
              />
            )}
          </div>

          {/* Single save button for everything */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60 mt-2"
          >
            {isSubmitting ? 'Saving...' : 'Save All Changes'}
          </button>
        </form>
      </Modal>

      {/* Return Machine Confirm */}
      <ConfirmDialog
        isOpen={!!returnMachineInst}
        title="Return Machine"
        message={`Mark ${returnMachineInst?.ro_serial_number ?? 'this machine'} as returned? It will go back to In Stock and show as returned history on this profile.`}
        confirmLabel="Return Machine"
        onConfirm={() => {
          if (returnMachineInst)
            endInstallation.mutate({ id: returnMachineInst.id, customer_id: id!, ro_serial_number: returnMachineInst.ro_serial_number! })
          setReturnMachineInst(null)
        }}
        onCancel={() => setReturnMachineInst(null)}
      />

      {/* Delete Machine Confirm */}
      <ConfirmDialog
        isOpen={!!deleteMachineId}
        title="Remove Machine"
        message="This will permanently remove this machine record from the customer."
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (deleteMachineId) deleteInstallation.mutate({ id: deleteMachineId, customer_id: id! })
          setDeleteMachineId(null)
        }}
        onCancel={() => setDeleteMachineId(null)}
      />

      {/* Delete Customer Confirm */}
      <ConfirmDialog
        isOpen={deleteOpen}
        title="Delete Customer"
        message={`Move ${customer.name} to trash? You can restore them later.`}
        confirmLabel="Move to Trash"
        destructive
        onConfirm={onDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <LocationPickerModal
        isOpen={pinOpen}
        onClose={() => setPinOpen(false)}
        onSave={async (lat, lng) => {
          await updateLocation.mutateAsync({ id: customer.id, lat, lng })
          setPinOpen(false)
        }}
        area={customer.area}
        initialLat={customer.latitude}
        initialLng={customer.longitude}
        title="Customer location"
        description="Tap the map to drop or move the pin. This is what the technician routing uses for distance calculations."
      />

      {/* Add Service Sheet */}
      <AddServiceSheet
        open={addServiceOpen}
        onClose={() => setAddServiceOpen(false)}
        defaultDate={new Date().toISOString().split('T')[0]}
        technicians={allTechnicians}
        customers={allCustomers}
        serialsByCustomer={serialsByCustomer}
        lockedCustomerId={id}
        lockedCustomerName={customer.name}
      />

      {/* Add Complaint Sheet */}
      {addComplaintOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setAddComplaintOpen(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <div className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-slate-300" />
              <p className="font-semibold text-slate-900 text-base">Add Complaint</p>
              <button onClick={() => setAddComplaintOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
                <X size={18} />
              </button>
            </div>
            <div className="px-4 pb-8 space-y-4 pt-2">
              {/* Customer locked */}
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Customer</p>
                <div className="px-3 py-2.5 rounded-xl border border-teal-200 bg-teal-50 text-sm text-teal-800 font-medium">
                  {customer.name}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Complaint Type *</p>
                <select
                  value={complaintType}
                  onChange={e => setComplaintType(e.target.value as typeof COMPLAINT_TYPES[number])}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {COMPLAINT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Description</p>
                <textarea
                  value={complaintDesc}
                  onChange={e => setComplaintDesc(e.target.value)}
                  rows={3}
                  placeholder="Describe the issue..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setComplaintPriority(v => !v)}
                className={`flex items-center gap-2 w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                  complaintPriority
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <AlertTriangle size={15} className={complaintPriority ? 'text-red-500' : 'text-slate-400'} />
                {complaintPriority ? 'Priority complaint' : 'Mark as priority'}
              </button>
              {complaintError && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{complaintError}</p>
              )}
              {complaintSuccess ? (
                <div className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm text-center">
                  Complaint added ✓
                </div>
              ) : (
                <button
                  onClick={handleAddComplaint}
                  disabled={addComplaint.isPending}
                  className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
                >
                  {addComplaint.isPending ? 'Adding...' : 'Add Complaint'}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </AppShell>
  )
}

export default CustomerDetail
