import { useRef, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Lock, Unlock, X, Play, CheckCircle2, Package, Camera, Droplets } from 'lucide-react'
import { useCompleteJob, useStartWork, useToggleLock, useUnassignBlock } from '@/hooks/useServiceSchedule'
import { useInventory } from '@/hooks/useInventory'
import { uploadToCloudinary } from '@/lib/cloudinary'
import type { Service, ServicePart } from '@/types'

interface ScheduleCardProps {
  service: Service
  isAdmin: boolean
  isTech: boolean
  technicianId?: string
  date?: string
}

export const ScheduleCard = ({ service, isAdmin, isTech, technicianId, date }: ScheduleCardProps) => {
  const [expanded, setExpanded] = useState(false)
  const [notes, setNotes] = useState('')
  const [parts, setParts] = useState<ServicePart[]>([])
  const [tdsB, setTdsB] = useState('')
  const [tdsA, setTdsA] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoUrl, setPhotoUrl] = useState<string | undefined>()
  const photoRef = useRef<HTMLInputElement>(null)

  const canDrag = isAdmin || (!service.locked && isTech && service.technician_id === technicianId)

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `block-${service.id}`,
    data: {
      type: 'block',
      serviceId: service.id,
      isComplaintBased: !!service.complaint_id,
      technicianId: service.technician_id,
      hour: service.scheduled_time,
    },
    disabled: !canDrag || service.status === 'Completed',
  })

  const toggleLock = useToggleLock()
  const unassign = useUnassignBlock()
  const startWork = useStartWork()
  const completeJob = useCompleteJob()
  const { data: inventory = [] } = useInventory()

  const style = { transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.4 : 1 }

  const isCompleted = service.status === 'Completed'
  const isStarted = !!service.started_at && !isCompleted

  const bgColor = isCompleted
    ? 'bg-green-50 border-green-400'
    : isStarted
    ? 'bg-amber-50 border-amber-300'
    : service.locked
    ? 'bg-slate-50 border-slate-300'
    : 'bg-white border-slate-200'

  const tdsValid = tdsB.trim() !== '' && tdsA.trim() !== ''

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoUploading(true)
    try {
      const url = await uploadToCloudinary(file, 'service-reports')
      setPhotoUrl(url)
    } catch {
      /* photo is optional */
    } finally {
      setPhotoUploading(false)
    }
  }

  const handleComplete = async () => {
    await completeJob.mutateAsync({
      serviceId: service.id,
      complaintId: service.complaint_id,
      parts,
      notes,
      installationId: service.installation_id,
      tds_before: tdsB ? Number(tdsB) : undefined,
      tds_after: tdsA ? Number(tdsA) : undefined,
      machine_photo_url: photoUrl,
    })
  }

  const addPart = (inventoryId: string) => {
    const item = inventory.find(i => i.id === inventoryId)
    if (!item) return
    setParts(prev => {
      const existing = prev.find(p => p.inventory_id === inventoryId)
      if (existing) return prev.map(p => p.inventory_id === inventoryId ? { ...p, quantity: p.quantity + 1 } : p)
      return [...prev, { inventory_id: inventoryId, name: item.name, quantity: 1 }]
    })
  }

  const removePart = (inventoryId: string) => {
    setParts(prev => prev.filter(p => p.inventory_id !== inventoryId))
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border text-xs ${bgColor} ${canDrag && !isCompleted ? 'cursor-grab active:cursor-grabbing' : ''} transition-shadow`}
      {...(canDrag && !isCompleted ? { ...listeners, ...attributes } : {})}
    >
      {/* Header — click anywhere (except action buttons) to expand */}
      <div
        className="p-2.5 flex items-center gap-1.5 cursor-pointer select-none"
        onClick={() => setExpanded(v => !v)}
      >
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-900 truncate">{service.customer?.name}</p>
          <p className="text-slate-500 truncate">
            {service.installation?.ro_serial_number ?? service.customer?.area}
          </p>
        </div>

        {/* Action buttons — stop click from bubbling to the expand toggle */}
        <div
          className="flex items-center gap-1 flex-shrink-0"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
        >
          {isCompleted && <CheckCircle2 size={12} className="text-teal-600" />}
          {isStarted && <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
          {service.locked && !isAdmin && <Lock size={10} className="text-slate-400" />}

          {isAdmin && !isCompleted && (
            <>
              <button
                onClick={() => toggleLock.mutate({ serviceId: service.id, locked: !service.locked })}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700"
              >
                {service.locked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
              <button
                onClick={() => unassign.mutate({ serviceId: service.id, isComplaintBased: !!service.complaint_id, complaintId: service.complaint_id ?? undefined, date })}
                className="p-0.5 rounded text-slate-400 hover:text-red-500"
              >
                <X size={11} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expanded details + actions */}
      {expanded && (
        <div className="px-2.5 pb-3 space-y-2 border-t border-current border-opacity-10" onPointerDown={e => e.stopPropagation()}>
          {service.notes && <p className="text-slate-500 mt-1.5">{service.notes}</p>}
          {(service.customer?.address || service.customer?.phone) && (
            <div className="mt-1.5 space-y-0.5">
              {service.customer?.address && <p className="text-slate-400">{service.customer.address}</p>}
              {service.customer?.phone && (
                <a href={`tel:${service.customer.phone}`} className="text-teal-600 font-medium" onPointerDown={e => e.stopPropagation()}>
                  {service.customer.phone}
                </a>
              )}
            </div>
          )}

          {/* Completed TDS report (read-only) */}
          {isCompleted && (service.tds_before != null || service.tds_after != null || service.machine_photo_url) && (
            <div className="bg-teal-50 rounded-lg p-2 space-y-1 mt-1">
              {(service.tds_before != null || service.tds_after != null) && (
                <div className="flex items-center gap-1.5">
                  <Droplets size={10} className="text-teal-600 shrink-0" />
                  <span className="text-teal-700 font-medium">
                    TDS: {service.tds_before ?? '–'} → {service.tds_after ?? '–'} ppm
                  </span>
                </div>
              )}
              {service.machine_photo_url && (
                <a href={service.machine_photo_url} target="_blank" rel="noopener noreferrer">
                  <img
                    src={service.machine_photo_url}
                    alt="Machine"
                    className="w-full max-h-28 object-cover rounded-md mt-1"
                  />
                </a>
              )}
            </div>
          )}

          {/* Parts used (read-only when completed) */}
          {isCompleted && service.parts_used?.length > 0 && (
            <div className="text-slate-500">
              <span className="font-medium">Parts: </span>
              {service.parts_used.map(p => `${p.name} ×${p.quantity}`).join(', ')}
            </div>
          )}

          {/* Technician actions */}
          {isTech && service.technician_id === technicianId && !isCompleted && (
            <div className="mt-1 space-y-2">
              {/* Start button — only before work begins */}
              {!isStarted && (
                <button
                  onClick={() => startWork.mutate(service.id)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 text-amber-700 font-medium"
                >
                  <Play size={10} /> Start
                </button>
              )}

              {/* Data entry form — visible as soon as service is started */}
              {isStarted && (
                <div className="space-y-2">
                  {/* TDS readings — mandatory before completing */}
                  <div className="bg-blue-50 rounded-lg p-2">
                    <p className="text-slate-600 font-medium mb-1.5 flex items-center gap-1">
                      <Droplets size={10} className="text-blue-500" />
                      TDS Readings (required)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-500 mb-0.5">Before (ppm)</label>
                        <input
                          type="number"
                          min="0"
                          value={tdsB}
                          onChange={e => setTdsB(e.target.value)}
                          placeholder="e.g. 320"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 mb-0.5">After (ppm)</label>
                        <input
                          type="number"
                          min="0"
                          value={tdsA}
                          onChange={e => setTdsA(e.target.value)}
                          placeholder="e.g. 12"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Notes */}
                  <textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    rows={2}
                    className="w-full text-xs border border-slate-200 rounded-lg p-1.5 resize-none"
                  />

                  {/* Machine photo */}
                  <div>
                    <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoChange} />
                    <button
                      type="button"
                      onClick={() => photoRef.current?.click()}
                      disabled={photoUploading}
                      className="flex items-center gap-1 text-slate-500 border border-slate-200 rounded-lg px-2 py-1 w-full justify-center"
                    >
                      <Camera size={10} />
                      {photoUploading ? 'Uploading…' : photoUrl ? 'Photo added ✓' : 'Add machine photo (optional)'}
                    </button>
                    {photoUrl && (
                      <img src={photoUrl} alt="Preview" className="w-full max-h-24 object-cover rounded-lg mt-1" />
                    )}
                  </div>

                  {/* Parts picker */}
                  <div>
                    <div className="flex items-center gap-1 text-slate-500 mb-1">
                      <Package size={10} />
                      <span>Parts used</span>
                    </div>
                    <select
                      onChange={e => { if (e.target.value) { addPart(e.target.value); e.target.value = '' } }}
                      className="w-full text-xs border border-slate-200 rounded-lg p-1 mb-1"
                      defaultValue=""
                    >
                      <option value="">+ Add part</option>
                      {inventory.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.quantity} in stock)
                        </option>
                      ))}
                    </select>
                    {parts.map(part => (
                      <div key={part.inventory_id} className="flex items-center justify-between mb-0.5">
                        <span className="text-slate-700">{part.name} ×{part.quantity}</span>
                        <div className="flex gap-1">
                          <button onClick={() => setParts(prev => prev.map(p => p.inventory_id === part.inventory_id ? { ...p, quantity: Math.max(1, p.quantity - 1) } : p))} className="px-1 text-slate-500">−</button>
                          <button onClick={() => addPart(part.inventory_id)} className="px-1 text-slate-500">+</button>
                          <button onClick={() => removePart(part.inventory_id)} className="px-1 text-red-400">×</button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Mark Done — requires TDS */}
                  <button
                    onClick={handleComplete}
                    disabled={completeJob.isPending || !tdsValid || photoUploading}
                    title={!tdsValid ? 'Enter TDS before and after readings to continue' : undefined}
                    className="w-full py-1.5 rounded-lg bg-teal-600 text-white font-medium disabled:opacity-50"
                  >
                    {completeJob.isPending ? '…' : 'Mark Done'}
                  </button>
                  {!tdsValid && (
                    <p className="text-xs text-amber-600 text-center">Enter both TDS readings to mark done</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
