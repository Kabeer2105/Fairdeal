import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, ChevronRight, ChevronDown, Droplets, Package } from 'lucide-react'
import { useMachines, useAddMachine, useUpdateMachine, useDeleteMachine, useMachineServiceHistory, useMachineCustomerHistory } from '@/hooks/useMachines'
import { useAllInstallations } from '@/hooks/useInstallations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Badge } from '@/components/ui/Badge'
import { validateSerial, normaliseSerial, formatDate } from '@/lib/formatters'
import type { Machine, MachineStatus } from '@/types'

type Filter = 'All' | MachineStatus

const STATUS_OPTIONS: MachineStatus[] = ['In Stock', 'Rented', 'Maintenance', 'Retired']

// ─── Serial input with auto-normalise on blur ─────────────────────────────────

const SerialInput = ({
  value,
  onChange,
  placeholder = 'e.g. FGS 0027',
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) => {
  const err = validateSerial(value)
  const handleBlur = () => { if (value) onChange(normaliseSerial(value)) }
  return (
    <div>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${
          err && value ? 'border-red-300 bg-red-50' : 'border-slate-200'
        } ${className}`}
      />
      {err && value && (
        <p className="text-xs text-red-500 mt-1">{err}</p>
      )}
    </div>
  )
}

// ─── Machine history panel ────────────────────────────────────────────────────

const MachineHistory = ({ serialNumber }: { serialNumber: string }) => {
  const navigate = useNavigate()
  const { data: customers = [], isLoading: custLoading } = useMachineCustomerHistory(serialNumber)
  const { data: services = [], isLoading: svcLoading } = useMachineServiceHistory(serialNumber)

  const isLoading = custLoading || svcLoading

  if (isLoading) {
    return <div className="space-y-2 animate-pulse">{[1, 2, 3].map(i => <div key={i} className="h-14 bg-slate-100 rounded-lg" />)}</div>
  }

  if (!customers.length && !services.length) {
    return <p className="text-xs text-slate-400 text-center py-4">No history for this machine yet.</p>
  }

  return (
    <div className="space-y-3">

      {/* ── Customer timeline ── */}
      {customers.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Customer History</p>
          <div className="space-y-2">
            {[...customers].reverse().map((inst: any) => {
              const isCurrent = !inst.end_date
              return (
                <button
                  key={inst.id}
                  onClick={() => inst.customer?.id && navigate(`/customers/${inst.customer.id}`)}
                  disabled={!inst.customer?.id}
                  className="w-full text-left rounded-lg border p-3 text-xs transition-colors hover:bg-white disabled:cursor-default"
                  style={{ background: isCurrent ? '#f0fdf4' : '#fff', borderColor: isCurrent ? '#86efac' : '#e2e8f0' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900 truncate">
                      {inst.customer?.name ?? 'Unknown customer'}
                    </p>
                    {isCurrent ? (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-teal-100 text-teal-700 font-medium">Current</span>
                    ) : (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500">Returned</span>
                    )}
                  </div>
                  <p className="text-slate-500 mt-0.5">
                    {inst.installation_date ? formatDate(inst.installation_date) : 'Unknown start'}
                    {' → '}
                    {isCurrent ? 'Ongoing' : (inst.end_date ? formatDate(inst.end_date) : '?')}
                  </p>
                  {inst.customer?.id && (
                    <p className="text-teal-600 mt-0.5">Tap to open profile →</p>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Service history ── */}
      {services.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Services</p>
          <div className="space-y-2">
            {services.map((s: any) => (
              <div key={s.id} className={`rounded-lg p-3 border text-xs ${s.status === 'Completed' ? 'bg-green-50 border-green-200' : 'bg-white border-slate-200'}`}>
                <div className="flex items-center justify-between mb-1">
                  <p className="font-semibold text-slate-800">{s.customer?.name ?? 'Unknown customer'}</p>
                  <span className={`px-1.5 py-0.5 rounded-full ${s.status === 'Completed' ? 'bg-teal-100 text-teal-700' : 'bg-amber-100 text-amber-700'}`}>
                    {s.status}
                  </span>
                </div>
                <p className="text-slate-500">
                  {s.service_type}
                  {s.technician?.name && ` · ${s.technician.name}`}
                </p>
                <p className="text-slate-400 mt-0.5">
                  {formatDate(s.scheduled_date)}
                  {s.completed_date && ` → Done ${formatDate(s.completed_date)}`}
                </p>
                {s.status === 'Completed' && (s.tds_before != null || s.tds_after != null) && (
                  <p className="text-teal-600 mt-0.5 flex items-center gap-1">
                    <Droplets size={10} />
                    TDS: {s.tds_before ?? '–'} → {s.tds_after ?? '–'} ppm
                  </p>
                )}
                {s.status === 'Completed' && s.parts_used?.length > 0 && (
                  <p className="text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                    <Package size={10} />
                    {(s.parts_used as any[]).map((p: any) => `${p.name} ×${p.quantity}`).join(', ')}
                  </p>
                )}
                {s.notes && (
                  <p className="text-slate-400 mt-0.5 line-clamp-2">{s.notes}</p>
                )}
                {s.machine_photo_url && (
                  <a href={s.machine_photo_url} target="_blank" rel="noopener noreferrer" className="block mt-1">
                    <img src={s.machine_photo_url} alt="Machine" className="w-full max-h-24 object-cover rounded-lg" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {services.length === 0 && customers.length > 0 && (
        <p className="text-xs text-slate-400 text-center py-2">No services recorded for this machine yet.</p>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const Machines = () => {
  const navigate = useNavigate()
  const { data: machines = [], isLoading } = useMachines()
  const { data: installations = [] } = useAllInstallations()
  const addMachine = useAddMachine()
  const updateMachine = useUpdateMachine()
  const deleteMachine = useDeleteMachine()

  const [filter, setFilter] = useState<Filter>('All')
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [expandedSerial, setExpandedSerial] = useState<string | null>(null)

  // Map FGS serial → installation (customer name + id) via customer_installations
  const installByFgs = useMemo(() => {
    const m = new Map<string, { name: string; customerId: string }>()
    for (const i of installations) {
      if (i.ro_serial_number)
        m.set(i.ro_serial_number, { name: i.customer.name, customerId: i.customer.id })
    }
    return m
  }, [installations])

  const counts = useMemo(() => {
    const c: Record<MachineStatus | 'All', number> = {
      'All': machines.length,
      'In Stock': 0, 'Rented': 0, 'Maintenance': 0, 'Retired': 0,
    }
    for (const m of machines) c[m.status] = (c[m.status] ?? 0) + 1
    return c
  }, [machines])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return machines.filter(m => {
      if (filter !== 'All' && m.status !== filter) return false
      if (q && !m.ro_serial_number.toLowerCase().includes(q)) return false
      return true
    })
  }, [machines, filter, search])

  const tabs: Filter[] = ['All', 'In Stock', 'Rented', 'Maintenance', 'Retired']

  const badgeVariant = (s: MachineStatus): 'active' | 'pending' | 'completed' | 'inactive' => {
    if (s === 'Rented')      return 'active'
    if (s === 'In Stock')    return 'pending'
    if (s === 'Maintenance') return 'completed'
    return 'inactive'
  }

  return (
    <AppShell>
      <PageHeader
        title="Machines"
        subtitle={`${counts.All} total · ${counts.Rented} rented · ${counts['In Stock']} in stock`}
        backTo="/more"
        right={
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-3">
        {/* Search */}
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by serial number..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
          />
        </div>

        {/* Filter chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {tabs.map(t => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium ${
                filter === t ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {t} ({counts[t]})
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-xl h-14" />)}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-10">No machines match.</p>
        ) : (
          <div className="space-y-2">
            {filtered.map(m => {
              const install = installByFgs.get(m.ro_serial_number)
              const expanded = expandedSerial === m.ro_serial_number
              return (
                <div key={m.id} className="bg-white rounded-xl border border-slate-100 overflow-hidden">
                  <button
                    onClick={() => setExpandedSerial(expanded ? null : m.ro_serial_number)}
                    className="w-full p-3.5 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 text-sm">{m.ro_serial_number}</p>
                      {install ? (
                        <p className="text-xs text-teal-600 mt-0.5 truncate">{install.name}</p>
                      ) : (
                        m.notes && <p className="text-xs text-slate-400 mt-0.5 truncate">{m.notes}</p>
                      )}
                    </div>
                    <Badge variant={badgeVariant(m.status)}>{m.status}</Badge>
                    <div className="flex gap-1 items-center" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => install && navigate(`/customers/${install.customerId}`)}
                        disabled={!install}
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-600 disabled:opacity-0"
                        title="Go to customer"
                      >
                        <ChevronRight size={14} className="text-teal-500" />
                      </button>
                      <button
                        onClick={() => setEditing(m)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-600"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setDeletingId(m.id)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <ChevronDown size={16} className={`text-slate-300 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Service history panel */}
                  {expanded && (
                    <div className="border-t border-slate-100 px-3.5 py-3 bg-slate-50">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Service History</p>
                      <MachineHistory serialNumber={m.ro_serial_number} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <AddMachineModal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        onAdd={async (serial, status, notes) => {
          await addMachine.mutateAsync({ ro_serial_number: serial, status, notes })
          setAddOpen(false)
        }}
      />

      <EditMachineModal
        machine={editing}
        onClose={() => setEditing(null)}
        onSave={async (status, notes) => {
          if (!editing) return
          await updateMachine.mutateAsync({ id: editing.id, status, notes })
          setEditing(null)
        }}
      />

      <ConfirmDialog
        isOpen={!!deletingId}
        title="Remove machine"
        message="Remove this machine from inventory? This cannot be undone."
        destructive
        confirmLabel="Remove"
        onConfirm={() => {
          if (deletingId) deleteMachine.mutate(deletingId)
          setDeletingId(null)
        }}
        onCancel={() => setDeletingId(null)}
      />
    </AppShell>
  )
}

// ─── Add modal ──────────────────────────────────────────────────────────────

const AddMachineModal = ({ isOpen, onClose, onAdd }: {
  isOpen: boolean
  onClose: () => void
  onAdd: (serial: string, status: MachineStatus, notes: string) => Promise<void>
}) => {
  const [serial, setSerial] = useState('')
  const [status, setStatus] = useState<MachineStatus>('In Stock')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSave = async () => {
    setError('')
    const normed = normaliseSerial(serial)
    const err = validateSerial(normed)
    if (err) { setError(err); return }
    if (!normed) { setError('Serial number required'); return }
    setBusy(true)
    try {
      await onAdd(normed, status, notes.trim())
      setSerial(''); setStatus('In Stock'); setNotes('')
    } catch (e: any) {
      setError(e.message ?? 'Failed to add')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={isOpen} title="Add Machine" onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Serial Number *</label>
          <SerialInput value={serial} onChange={setSerial} />
          <p className="text-xs text-slate-400 mt-1">Format: FGS 0027 — uppercase, one space, 4 digits</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Status</label>
          <select
            value={status}
            onChange={e => setStatus(e.target.value as MachineStatus)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
          >
            {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Notes</label>
          <input
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Optional"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
        {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
        <button
          onClick={handleSave}
          disabled={busy}
          className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
        >
          {busy ? 'Adding...' : 'Add Machine'}
        </button>
      </div>
    </Modal>
  )
}

// ─── Edit modal ─────────────────────────────────────────────────────────────

const EditMachineModal = ({ machine, onClose, onSave }: {
  machine: Machine | null
  onClose: () => void
  onSave: (status: MachineStatus, notes: string) => Promise<void>
}) => {
  const [busy, setBusy] = useState(false)

  return (
    <Modal isOpen={!!machine} title={machine ? `Edit ${machine.ro_serial_number}` : ''} onClose={onClose}>
      {machine && (
        <EditForm
          key={machine.id}
          initialStatus={machine.status}
          initialNotes={machine.notes ?? ''}
          onSave={async (s, n) => { setBusy(true); try { await onSave(s, n) } finally { setBusy(false) } }}
          busy={busy}
        />
      )}
    </Modal>
  )
}

const EditForm = ({ initialStatus, initialNotes, onSave, busy }: {
  initialStatus: MachineStatus
  initialNotes: string
  onSave: (status: MachineStatus, notes: string) => Promise<void>
  busy: boolean
}) => {
  const [status, setStatus] = useState<MachineStatus>(initialStatus)
  const [notes, setNotes] = useState(initialNotes)

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1">Status</label>
        <select
          value={status}
          onChange={e => setStatus(e.target.value as MachineStatus)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
        >
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-500 mb-1">Notes</label>
        <input
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder="Optional"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>
      <button
        onClick={() => onSave(status, notes)}
        disabled={busy}
        className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
      >
        {busy ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  )
}

export default Machines
