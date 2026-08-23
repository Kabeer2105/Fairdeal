import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { useAddScheduledService } from '@/hooks/useServiceSchedule'
import CustomerSearch from '@/components/shared/CustomerSearch'
import { SERVICE_TYPES, COMPLAINT_TYPES } from '@/lib/constants'
import type { ServiceCategory, Technician } from '@/types'
import type { useCustomers } from '@/hooks/useCustomers'

interface AddServiceSheetProps {
  open: boolean
  onClose: () => void
  defaultDate: string
  /** If omitted, a category picker is shown inside the sheet */
  defaultCategory?: ServiceCategory
  technicians: Technician[]
  customers: ReturnType<typeof useCustomers>['data']
  serialsByCustomer: Record<string, string[]>
  /** When set, customer field is locked and pre-filled */
  lockedCustomerId?: string
  lockedCustomerName?: string
}

const HOURS = Array.from({ length: 10 }, (_, i) => i + 8)
const hourLabel = (h: number) => {
  const suffix = h < 12 ? 'am' : 'pm'
  const display = h <= 12 ? h : h - 12
  return `${display}:00 ${suffix}`
}

export const AddServiceSheet = ({
  open, onClose, defaultDate, defaultCategory, technicians,
  customers = [], serialsByCustomer,
  lockedCustomerId, lockedCustomerName,
}: AddServiceSheetProps) => {
  const addService = useAddScheduledService()

  const [customerId, setCustomerId] = useState(lockedCustomerId ?? '')
  const [category, setCategory] = useState<ServiceCategory>(defaultCategory ?? 'troubleshooting')
  const [serviceType, setServiceType] = useState('Maintenance')
  const [date, setDate] = useState(defaultDate)
  const [hour, setHour] = useState(9)
  const [techId, setTechId] = useState('')
  const [notes, setNotes] = useState('')
  const [complaintType, setComplaintType] = useState('')
  const [complaintDesc, setComplaintDesc] = useState('')
  const [error, setError] = useState('')

  const resolvedCategory = defaultCategory ?? category
  const isTroubleshooting = resolvedCategory === 'troubleshooting'

  useEffect(() => { setDate(defaultDate) }, [defaultDate])
  useEffect(() => { if (defaultCategory) setCategory(defaultCategory) }, [defaultCategory])

  const reset = () => {
    if (!lockedCustomerId) setCustomerId('')
    setCategory(defaultCategory ?? 'troubleshooting')
    setServiceType('Maintenance')
    setDate(defaultDate)
    setHour(9); setTechId(''); setNotes('')
    setComplaintType(''); setComplaintDesc(''); setError('')
  }

  const handleClose = () => { reset(); onClose() }

  const handleSubmit = async () => {
    if (!customerId) { setError('Please select a customer'); return }
    setError('')
    try {
      await addService.mutateAsync({
        customer_id: customerId,
        service_type: serviceType,
        service_category: resolvedCategory,
        scheduled_date: date,
        scheduled_time: hour,
        technician_id: techId || undefined,
        notes: notes || undefined,
        complaint_type: (isTroubleshooting && complaintType) ? complaintType : undefined,
        complaint_description: (isTroubleshooting && complaintDesc) ? complaintDesc : undefined,
      })
      handleClose()
    } catch {
      setError('Failed to add service. Please try again.')
    }
  }

  if (!open) return null

  const inputCls = 'w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white'
  const labelCls = 'block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5'

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={handleClose} />
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-slate-300" />
          <p className="font-semibold text-slate-900 text-base">Add Service</p>
          <button onClick={handleClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
            <X size={18} />
          </button>
        </div>

        <div className="px-4 pb-8 space-y-4 pt-2">

          {/* Customer — locked or searchable */}
          {lockedCustomerId ? (
            <div>
              <label className={labelCls}>Customer</label>
              <div className="w-full px-3 py-2.5 rounded-xl border border-teal-200 bg-teal-50 text-sm text-teal-800 font-medium">
                {lockedCustomerName}
              </div>
            </div>
          ) : (
            <div>
              <label className={labelCls}>Customer *</label>
              <CustomerSearch
                customers={customers}
                value={customerId}
                onChange={setCustomerId}
                placeholder="Name, area or serial..."
                serialsByCustomer={serialsByCustomer}
              />
            </div>
          )}

          {/* Category picker — only when not locked by parent */}
          {!defaultCategory && (
            <div>
              <label className={labelCls}>Category</label>
              <div className="flex gap-2">
                {(['troubleshooting', 'candle_filter'] as ServiceCategory[]).map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium border-2 transition-colors ${
                      category === c
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {c === 'troubleshooting' ? 'Troubleshooting' : 'Candle Filter'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Complaint fields (troubleshooting only) */}
          {isTroubleshooting && (
            <>
              <div>
                <label className={labelCls}>Complaint Type</label>
                <select value={complaintType} onChange={e => setComplaintType(e.target.value)} className={inputCls}>
                  <option value="">— None / General —</option>
                  {COMPLAINT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              {complaintType && (
                <div>
                  <label className={labelCls}>Complaint Description</label>
                  <textarea
                    value={complaintDesc}
                    onChange={e => setComplaintDesc(e.target.value)}
                    rows={2}
                    placeholder="What's the issue?"
                    className={inputCls + ' resize-none'}
                  />
                </div>
              )}
            </>
          )}

          {/* Service type */}
          <div>
            <label className={labelCls}>Service Type</label>
            <select value={serviceType} onChange={e => setServiceType(e.target.value)} className={inputCls}>
              {SERVICE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {/* Date + Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Date</label>
              <input
                type="date"
                value={date}
                onChange={e => e.target.value && setDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Time Slot</label>
              <select value={hour} onChange={e => setHour(Number(e.target.value))} className={inputCls}>
                {HOURS.map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </div>
          </div>

          {/* Technician */}
          <div>
            <label className={labelCls}>Assign Technician</label>
            <select value={techId} onChange={e => setTechId(e.target.value)} className={inputCls}>
              <option value="">Unassigned</option>
              {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className={labelCls}>Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              placeholder="Any extra details..."
              className={inputCls + ' resize-none'}
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>
          )}

          <button
            onClick={handleSubmit}
            disabled={addService.isPending}
            className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
          >
            {addService.isPending ? 'Adding...' : 'Add to Schedule'}
          </button>
        </div>
      </div>
    </>
  )
}
