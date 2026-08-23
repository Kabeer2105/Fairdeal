import { useState } from 'react'
import { Plus, Pencil, Trash2, X, Droplets } from 'lucide-react'
import {
  useCustomerCandleServices,
  useAddCandleService,
  useUpdateCandleService,
  useDeleteCandleService,
} from '@/hooks/useServices'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/formatters'
import type { CustomerInstallation, Technician } from '@/types'

interface Props {
  customerId: string
  installations: CustomerInstallation[]
  technicians: Technician[]
}

interface FormState {
  installation_id: string
  completed_date: string
  technician_id: string
  parts_used: string[]
  notes: string
  partInput: string
}

function addDaysToDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function daysBetween(a: string, b: string): number {
  const ms = new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()
  return Math.round(ms / 86400000)
}

function normaliseParts(raw: any[]): string[] {
  return raw.map((p: any) => (typeof p === 'string' ? p : (p?.name ?? ''))).filter(Boolean)
}

export const CandleFilterSection = ({ customerId, installations, technicians }: Props) => {
  const today = new Date().toISOString().split('T')[0]

  const { data: services = [] } = useCustomerCandleServices(customerId)
  const addSvc = useAddCandleService()
  const updateSvc = useUpdateCandleService()
  const deleteSvc = useDeleteCandleService()

  const activeInsts = installations.filter(i => !i.end_date)

  const emptyForm = (): FormState => ({
    installation_id: activeInsts.length === 1 ? activeInsts[0].id : '',
    completed_date: today,
    technician_id: '',
    parts_used: [],
    notes: '',
    partInput: '',
  })

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)

  // Countdown per active installation
  const countdowns = activeInsts.map(inst => {
    if (!inst.filter_interval_days) return { inst, nextDue: null as string | null, daysLeft: null as number | null, lastDate: null as string | null }
    const lastSvc = services.find(s => s.installation_id === inst.id)
    const lastDate = lastSvc?.completed_date ?? inst.installation_date ?? null
    if (!lastDate) return { inst, nextDue: null, daysLeft: null, lastDate: null }
    const nextDue = addDaysToDate(lastDate, inst.filter_interval_days)
    const daysLeft = daysBetween(today, nextDue)
    return { inst, nextDue, daysLeft, lastDate }
  })

  const openAdd = () => {
    setForm(emptyForm())
    setEditingId(null)
    setSheetOpen(true)
  }

  const openEdit = (svc: any) => {
    setForm({
      installation_id: svc.installation_id ?? '',
      completed_date: svc.completed_date ?? today,
      technician_id: svc.technician_id ?? '',
      parts_used: normaliseParts(svc.parts_used ?? []),
      notes: svc.notes ?? '',
      partInput: '',
    })
    setEditingId(svc.id)
    setSheetOpen(true)
  }

  const handleSave = async () => {
    if (!form.installation_id || !form.completed_date) return
    setSaving(true)
    try {
      const payload = {
        customer_id: customerId,
        installation_id: form.installation_id,
        completed_date: form.completed_date,
        technician_id: form.technician_id || null,
        parts_used: form.parts_used,
        notes: form.notes || null,
      }
      if (editingId) {
        await updateSvc.mutateAsync({ id: editingId, customer_id: customerId, data: payload })
      } else {
        await addSvc.mutateAsync(payload)
      }
      setSheetOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const addPart = () => {
    const p = form.partInput.trim()
    if (!p) return
    setForm(f => ({ ...f, parts_used: [...f.parts_used, p], partInput: '' }))
  }

  const instLabel = (id: string) => {
    const inst = installations.find(i => i.id === id)
    return inst?.ro_serial_number ?? id.slice(0, 8)
  }

  const countdownBg = (daysLeft: number | null) => {
    if (daysLeft === null) return 'bg-slate-50 border-slate-100'
    if (daysLeft < 0) return 'bg-red-50 border-red-200'
    if (daysLeft <= 7) return 'bg-orange-50 border-orange-200'
    if (daysLeft <= 14) return 'bg-amber-50 border-amber-200'
    return 'bg-teal-50 border-teal-100'
  }

  const countdownText = (daysLeft: number | null) => {
    if (daysLeft === null) return 'text-slate-400'
    if (daysLeft < 0) return 'text-red-600'
    if (daysLeft <= 7) return 'text-orange-600'
    if (daysLeft <= 14) return 'text-amber-600'
    return 'text-teal-600'
  }

  const countdownLabel = (daysLeft: number | null, interval: number | null) => {
    if (daysLeft === null || interval === null) return 'No filter cycle set'
    if (daysLeft < 0) return `${Math.abs(daysLeft)} days overdue`
    if (daysLeft === 0) return 'Due today'
    return `${daysLeft} days to go`
  }

  const inputClass = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500'
  const labelClass = 'block text-xs font-medium text-slate-500 mb-1'

  return (
    <div className="space-y-4">

      {/* Countdown cards */}
      {countdowns.length > 0 && (
        <div className="space-y-2">
          {countdowns.map(({ inst, daysLeft, nextDue, lastDate }) => (
            <div key={inst.id} className={`border rounded-xl px-3.5 py-3 ${countdownBg(daysLeft)}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Droplets size={15} className={countdownText(daysLeft)} />
                  <span className="text-sm font-semibold text-slate-700 truncate">
                    {inst.ro_serial_number ?? 'Machine'}
                  </span>
                  {inst.filter_interval_days && (
                    <span className="text-xs text-slate-400 shrink-0">({inst.filter_interval_days}d)</span>
                  )}
                </div>
                <span className={`text-sm font-bold shrink-0 ${countdownText(daysLeft)}`}>
                  {countdownLabel(daysLeft, inst.filter_interval_days ?? null)}
                </span>
              </div>
              {nextDue ? (
                <p className="text-xs text-slate-400 mt-0.5 ml-6">
                  Next: {formatDate(nextDue)}
                  {lastDate && ` · Last: ${formatDate(lastDate)}`}
                </p>
              ) : !inst.filter_interval_days ? (
                <p className="text-xs text-slate-400 mt-0.5 ml-6">Set filter cycle in machine settings (Edit Customer)</p>
              ) : null}
            </div>
          ))}
          {activeInsts.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-2">No active machines</p>
          )}
        </div>
      )}

      {/* History header */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Filter History {services.length > 0 && `(${services.length})`}
        </p>
        <button onClick={openAdd} className="flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700">
          <Plus size={14} /> Add
        </button>
      </div>

      {/* History list */}
      {services.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-4">No candle filter services recorded yet</p>
      ) : (
        <div className="space-y-0">
          {services.map(svc => {
            const parts = normaliseParts(svc.parts_used ?? [])
            return (
              <div key={svc.id} className="flex items-start gap-2 py-2.5 border-b border-slate-50 last:border-0">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-slate-800">{formatDate(svc.completed_date)}</span>
                    {svc.installation_id && (
                      <span className="text-xs text-slate-400">{instLabel(svc.installation_id)}</span>
                    )}
                    {svc.technician && (
                      <span className="text-xs text-slate-400">{svc.technician.name}</span>
                    )}
                  </div>
                  {parts.length > 0 && (
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{parts.join(', ')}</p>
                  )}
                  {svc.notes && (
                    <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{svc.notes}</p>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => openEdit(svc)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    onClick={() => setDeleteId(svc.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit sheet */}
      {sheetOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setSheetOpen(false)} />
          <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-100 flex items-center justify-between px-4 pt-4 pb-3">
              <div className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-slate-300" />
              <p className="font-semibold text-slate-900 text-base">
                {editingId ? 'Edit' : 'Add'} Candle Filter Service
              </p>
              <button onClick={() => setSheetOpen(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
                <X size={18} />
              </button>
            </div>
            <div className="px-4 pb-10 pt-4 space-y-4">

              {/* Date */}
              <div>
                <label className={labelClass}>Date *</label>
                <input
                  type="date"
                  value={form.completed_date}
                  onChange={e => setForm(f => ({ ...f, completed_date: e.target.value }))}
                  className={inputClass}
                />
              </div>

              {/* Machine */}
              <div>
                <label className={labelClass}>Machine *</label>
                {activeInsts.length === 1 ? (
                  <div className="px-3.5 py-2.5 rounded-xl border border-teal-200 bg-teal-50 text-sm text-teal-800 font-medium">
                    {activeInsts[0].ro_serial_number ?? 'Machine'}
                  </div>
                ) : (
                  <select
                    value={form.installation_id}
                    onChange={e => setForm(f => ({ ...f, installation_id: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="">Select machine...</option>
                    {activeInsts.map(i => (
                      <option key={i.id} value={i.id}>{i.ro_serial_number ?? i.id.slice(0, 8)}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Technician */}
              <div>
                <label className={labelClass}>Technician (optional)</label>
                <select
                  value={form.technician_id}
                  onChange={e => setForm(f => ({ ...f, technician_id: e.target.value }))}
                  className={inputClass}
                >
                  <option value="">No technician</option>
                  {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              {/* Parts */}
              <div>
                <label className={labelClass}>Parts Used</label>
                {form.parts_used.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {form.parts_used.map((p, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 bg-teal-50 text-teal-700 text-xs px-2.5 py-1 rounded-full border border-teal-100"
                      >
                        {p}
                        <button
                          type="button"
                          onClick={() => setForm(f => ({ ...f, parts_used: f.parts_used.filter((_, j) => j !== i) }))}
                          className="text-teal-500 hover:text-teal-700"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.partInput}
                    onChange={e => setForm(f => ({ ...f, partInput: e.target.value }))}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPart() } }}
                    placeholder="e.g. membrane, carbon filter..."
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={addPart}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200 shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className={labelClass}>Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  placeholder="Any observations..."
                  className={inputClass + ' resize-none'}
                />
              </div>

              <button
                onClick={handleSave}
                disabled={saving || !form.installation_id || !form.completed_date}
                className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Service'}
              </button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete Service"
        message="Remove this candle filter service record? This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteId) deleteSvc.mutate({ id: deleteId, customer_id: customerId })
          setDeleteId(null)
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}
