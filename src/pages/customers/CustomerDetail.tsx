import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Phone, MapPin, Calendar, Cpu, Shield, MessageCircle, Pencil, Trash2, Plus, Wrench, AlertCircle, X, MapPinned, FileText } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useCustomer, useUpdateCustomer, useSoftDeleteCustomer, useUpdateCustomerLocation } from '@/hooks/useCustomers'
import { LocationPickerModal } from '@/components/shared/LocationPickerModal'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatTSh, formatDate, formatMonthYear } from '@/lib/formatters'
import { sendPaymentReminder } from '@/lib/whatsapp'
import { useLocations } from '@/hooks/useLocations'
import { useCustomerPayments } from '@/hooks/usePayments'
import { useCustomerServices } from '@/hooks/useServices'
import { useCustomerComplaints } from '@/hooks/useComplaints'
import { useRoModels } from '@/hooks/useRoModels'
import { useInstallations, useAddInstallation, useUpdateInstallation, useDeleteInstallation, useEndInstallation } from '@/hooks/useInstallations'
import DocUpload from '@/components/shared/DocUpload'
import type { CustomerFormData, CustomerInstallation } from '@/types'

type Tab = 'payments' | 'services' | 'complaints' | 'machines' | 'docs'

const CustomerDetail = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: customer, isLoading } = useCustomer(id!)
  const updateCustomer = useUpdateCustomer()
  const updateLocation = useUpdateCustomerLocation()
  const softDelete = useSoftDeleteCustomer()
  const { data: locations = [] } = useLocations()
  const { data: roModels = [] } = useRoModels()
  const { data: customerPayments = [] } = useCustomerPayments(id!)
  const { data: customerServices = [] } = useCustomerServices(id!)
  const { data: customerComplaints = [] } = useCustomerComplaints(id!)
  const { data: installations = [] } = useInstallations(id!)
  const addInstallation = useAddInstallation()
  const updateInstallation = useUpdateInstallation()
  const deleteInstallation = useDeleteInstallation()
  const endInstallation = useEndInstallation()

  const [activeTab, setActiveTab] = useState<Tab>('payments')
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)

  // Installation state
  const [addMachineOpen, setAddMachineOpen] = useState(false)
  const [editMachine, setEditMachine] = useState<CustomerInstallation | null>(null)
  const [deleteMachineId, setDeleteMachineId] = useState<string | null>(null)
  const [returnMachineInst, setReturnMachineInst] = useState<CustomerInstallation | null>(null)
  const [machineForm, setMachineForm] = useState({
    address: '', area: '', ro_model_id: '', ro_serial_number: '',
    monthly_rent: '', installation_date: '', status: 'Active' as 'Active' | 'Inactive', notes: '',
  })

  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Partial<CustomerFormData>>()

  const onSaveEdit = async (data: Partial<CustomerFormData>) => {
    await updateCustomer.mutateAsync({ id: id!, data })
    setEditOpen(false)
  }

  const onDelete = async () => {
    await softDelete.mutateAsync(id!)
    navigate('/customers')
  }

  const openAddMachine = () => {
    setMachineForm({ address: '', area: '', ro_model_id: '', ro_serial_number: '', monthly_rent: '', installation_date: new Date().toISOString().split('T')[0], status: 'Active', notes: '' })
    setAddMachineOpen(true)
  }

  const openEditMachine = (inst: CustomerInstallation) => {
    setMachineForm({
      address: inst.address ?? '',
      area: inst.area ?? '',
      ro_model_id: inst.ro_model_id ?? '',
      ro_serial_number: inst.ro_serial_number ?? '',
      monthly_rent: inst.monthly_rent?.toString() ?? '',
      installation_date: inst.installation_date ?? '',
      status: inst.status,
      notes: inst.notes ?? '',
    })
    setEditMachine(inst)
  }

  const handleAddMachine = async () => {
    await addInstallation.mutateAsync({
      customer_id: id!,
      address: machineForm.address || undefined,
      area: machineForm.area || undefined,
      ro_model_id: machineForm.ro_model_id || undefined,
      ro_serial_number: machineForm.ro_serial_number || undefined,
      monthly_rent: Number(machineForm.monthly_rent) || 0,
      installation_date: machineForm.installation_date || undefined,
      status: machineForm.status,
      notes: machineForm.notes || undefined,
    })
    setAddMachineOpen(false)
  }

  const handleUpdateMachine = async () => {
    if (!editMachine) return
    await updateInstallation.mutateAsync({
      id: editMachine.id,
      customer_id: id!,
      data: {
        address: machineForm.address || undefined,
        area: machineForm.area || undefined,
        ro_model_id: machineForm.ro_model_id || undefined,
        ro_serial_number: machineForm.ro_serial_number || undefined,
        monthly_rent: Number(machineForm.monthly_rent) || 0,
        installation_date: machineForm.installation_date || undefined,
        status: machineForm.status,
        notes: machineForm.notes || undefined,
      },
    })
    setEditMachine(null)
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

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  const idFields = [
    { label: 'NIDA', value: customer.nida_number },
    { label: 'Passport', value: customer.passport_number },
    { label: 'Permit', value: customer.permit_number },
    { label: 'Driving License', value: customer.driving_license_number },
    { label: 'Voter ID', value: customer.voter_id_number },
    { label: 'TIN', value: customer.tin_number },
  ].filter(f => f.value)

  const MachineFormFields = () => (
    <div className="space-y-3">
      <div>
        <label className={labelClass}>RO Model</label>
        <select value={machineForm.ro_model_id} onChange={e => setMachineForm(f => ({ ...f, ro_model_id: e.target.value }))} className={inputClass}>
          <option value="">Select model...</option>
          {roModels.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass}>Serial Number</label>
        <input value={machineForm.ro_serial_number} onChange={e => setMachineForm(f => ({ ...f, ro_serial_number: e.target.value }))} placeholder="e.g. KGP-2024-001" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Address</label>
        <input value={machineForm.address} onChange={e => setMachineForm(f => ({ ...f, address: e.target.value }))} placeholder="Street, building" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Area</label>
        <select value={machineForm.area} onChange={e => setMachineForm(f => ({ ...f, area: e.target.value }))} className={inputClass}>
          <option value="">Select area...</option>
          {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass}>Monthly Rent (TSh)</label>
        <input type="number" value={machineForm.monthly_rent} onChange={e => setMachineForm(f => ({ ...f, monthly_rent: e.target.value }))} placeholder="e.g. 15000" className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Installation Date</label>
        <input type="date" value={machineForm.installation_date} onChange={e => setMachineForm(f => ({ ...f, installation_date: e.target.value }))} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Status</label>
        <select value={machineForm.status} onChange={e => setMachineForm(f => ({ ...f, status: e.target.value as 'Active' | 'Inactive' }))} className={inputClass}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>
      <div>
        <label className={labelClass}>Notes</label>
        <textarea value={machineForm.notes} onChange={e => setMachineForm(f => ({ ...f, notes: e.target.value }))} rows={2} className={inputClass + ' resize-none'} />
      </div>
    </div>
  )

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
                <p className="text-xs text-slate-400">{installations.filter(i => i.status === 'Active').length} machine{installations.length !== 1 ? 's' : ''}</p>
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
            {customer.next_service_date && (
              <div className="flex items-center gap-2 text-sm">
                <Wrench size={14} className="text-teal-500 shrink-0" />
                <span className="text-teal-600 font-medium">Next service: {formatDate(customer.next_service_date)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setEditOpen(true)}
            className="col-span-2 flex items-center justify-center gap-2 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil size={15} /> Edit Customer
          </button>

          <button
            onClick={() => navigate(`/payments?customer=${id}`)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Record Payment
          </button>

          <button
            onClick={() => navigate(`/services/add?customer=${id}`)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Schedule Service
          </button>

          <button
            onClick={() => navigate(`/complaints/add?customer=${id}`)}
            className="flex items-center justify-center gap-1.5 bg-white border border-slate-200 rounded-xl py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Add Complaint
          </button>

          <button
            onClick={() => sendPaymentReminder(customer.whatsapp_number || customer.phone, customer.name, totalRent, customer.ro_serial_number)}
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
            {(['payments', 'services', 'complaints', 'machines', 'docs'] as Tab[]).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-shrink-0 px-3 py-3 text-xs font-medium capitalize transition-colors ${
                  activeTab === tab
                    ? 'text-teal-600 border-b-2 border-teal-600'
                    : 'text-slate-400'
                }`}
              >
                {tab === 'machines' ? `Machines${installations.length > 0 ? ` (${installations.length})` : ''}` : tab}
              </button>
            ))}
          </div>

          <div className="p-4">
            {activeTab === 'payments' && (
              customerPayments.length === 0 ? (
                <EmptyState icon={Plus} title="No payments recorded" description="Payment history will appear here" />
              ) : (
                <div className="space-y-2">
                  {customerPayments.map(p => (
                    <div key={p.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                      <div>
                        <p className="text-sm font-medium text-slate-800">{formatMonthYear(p.month_year)}</p>
                        <p className="text-xs text-slate-400">{p.payment_date} · {p.payment_method}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-teal-600">{formatTSh(p.amount)}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${p.status === 'Paid' ? 'bg-teal-100 text-teal-700' : p.status === 'Partial' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-600'}`}>
                          {p.status}
                        </span>
                      </div>
                    </div>
                  ))}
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
            {activeTab === 'machines' && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs text-slate-500">
                    {installations.length === 0 ? 'No machines added yet' : `${installations.filter(i => !i.end_date).length} active`}
                  </p>
                  <button onClick={openAddMachine} className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700">
                    <Plus size={14} /> Add Machine
                  </button>
                </div>
                {installations.length === 0 ? (
                  <EmptyState icon={Cpu} title="No machines" description="Add each machine this customer has rented" />
                ) : (
                  <div className="space-y-3">
                    {/* Active installations */}
                    {installations.filter(i => !i.end_date).map(inst => (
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
                            <button onClick={() => openEditMachine(inst)} className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50">
                              <Pencil size={13} />
                            </button>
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
                    {/* Returned / historical installations */}
                    {installations.filter(i => !!i.end_date).length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs text-slate-400 font-medium mb-2">Previously returned</p>
                        {installations.filter(i => !!i.end_date).map(inst => (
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
                        <p className="text-sm font-bold text-teal-600">{formatTSh(installations.filter(i => i.status === 'Active').reduce((s, i) => s + i.monthly_rent, 0))}/mo</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {activeTab === 'docs' && (
              <div className="space-y-4">
                <p className="text-xs text-slate-400">Files are stored securely. Tap to view or replace a document.</p>
                <DocUpload
                  label="NIDA Card"
                  value={customer.nida_card_url}
                  onChange={url => updateCustomer.mutate({ id: id!, data: { nida_card_url: url ?? '' } })}
                  folder="fairdeal/nida"
                />
                <DocUpload
                  label="Passport Copy"
                  value={customer.passport_copy_url}
                  onChange={url => updateCustomer.mutate({ id: id!, data: { passport_copy_url: url ?? '' } })}
                  folder="fairdeal/passport"
                />
                {!customer.nida_card_url && !customer.passport_copy_url && (
                  <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
                    <FileText size={13} />
                    <span>No documents uploaded yet</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      <Modal isOpen={editOpen} title="Edit Customer" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleSubmit(onSaveEdit)} className="space-y-3">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Basic Info</p>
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
            <label className={labelClass}>Area</label>
            <select {...register('area')} defaultValue={customer.area} className={inputClass}>
              {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Address</label>
            <input {...register('address')} defaultValue={customer.address ?? ''} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Monthly Rent (TSh) <span className="text-slate-400 font-normal">(single machine)</span></label>
            <input {...register('monthly_rent')} type="number" defaultValue={customer.monthly_rent ?? ''} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>RO Model</label>
            <select {...register('ro_model')} defaultValue={customer.ro_model ?? ''} className={inputClass}>
              <option value="">Select model...</option>
              {roModels.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Serial Number</label>
            <input {...register('ro_serial_number')} defaultValue={customer.ro_serial_number ?? ''} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select {...register('status')} defaultValue={customer.status} className={inputClass}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide pt-2">Identity Documents</p>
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

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {isSubmitting ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </Modal>

      {/* Add Machine Modal */}
      <Modal isOpen={addMachineOpen} title="Add Machine" onClose={() => setAddMachineOpen(false)}>
        <div className="space-y-3">
          <MachineFormFields />
          <button
            onClick={handleAddMachine}
            disabled={addInstallation.isPending}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {addInstallation.isPending ? 'Adding...' : 'Add Machine'}
          </button>
        </div>
      </Modal>

      {/* Edit Machine Modal */}
      <Modal isOpen={!!editMachine} title="Edit Machine" onClose={() => setEditMachine(null)}>
        <div className="space-y-3">
          <MachineFormFields />
          <button
            onClick={handleUpdateMachine}
            disabled={updateInstallation.isPending}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {updateInstallation.isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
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
    </AppShell>
  )
}

export default CustomerDetail
