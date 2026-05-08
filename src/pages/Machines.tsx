import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2 } from 'lucide-react'
import { useMachines, useAddMachine, useUpdateMachine, useDeleteMachine } from '@/hooks/useMachines'
import { useCustomers } from '@/hooks/useCustomers'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Badge } from '@/components/ui/Badge'
import type { Machine, MachineStatus } from '@/types'

type Filter = 'All' | MachineStatus

const STATUS_OPTIONS: MachineStatus[] = ['In Stock', 'Rented', 'Maintenance', 'Retired']

const Machines = () => {
  const navigate = useNavigate()
  const { data: machines = [], isLoading } = useMachines()
  const { data: customers = [] } = useCustomers()
  const addMachine = useAddMachine()
  const updateMachine = useUpdateMachine()
  const deleteMachine = useDeleteMachine()

  const [filter, setFilter] = useState<Filter>('All')
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Map FGS → customer for the Rented status display
  const customerByFgs = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of customers) {
      if (c.ro_serial_number) m.set(c.ro_serial_number, c.name)
    }
    return m
  }, [customers])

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
              const customerName = customerByFgs.get(m.ro_serial_number)
              return (
                <div key={m.id} className="bg-white rounded-xl p-3.5 border border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 text-sm">{m.ro_serial_number}</p>
                      {customerName ? (
                        <button
                          onClick={() => {
                            const c = customers.find(c => c.ro_serial_number === m.ro_serial_number)
                            if (c) navigate(`/customers/${c.id}`)
                          }}
                          className="text-xs text-teal-600 hover:text-teal-700 mt-0.5 truncate block max-w-full"
                        >
                          {customerName} →
                        </button>
                      ) : (
                        m.notes && <p className="text-xs text-slate-400 mt-0.5 truncate">{m.notes}</p>
                      )}
                    </div>
                    <Badge variant={badgeVariant(m.status)}>{m.status}</Badge>
                    <div className="flex gap-1">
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
                  </div>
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
    if (!serial.trim()) { setError('Serial number required'); return }
    setBusy(true)
    try {
      await onAdd(serial.trim(), status, notes.trim())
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
          <input
            value={serial}
            onChange={e => setSerial(e.target.value)}
            placeholder="e.g. FGS 0571"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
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
