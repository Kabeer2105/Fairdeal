import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { AlertTriangle, Wrench, Droplets, MapPin, ChevronRight } from 'lucide-react'
import type { Complaint } from '@/types'

// ─── Complaint queue card ─────────────────────────────────────────────────────

interface ComplaintQueueCardProps {
  complaint: Complaint
  isAssigned: boolean
  overdueScheduledDate?: string  // set when previously assigned to a past date (needs rescheduling)
  onPriorityToggle: (id: string, priority: boolean) => void
  isAdmin: boolean
}

export const ComplaintQueueCard = ({ complaint, isAssigned, overdueScheduledDate, onPriorityToggle, isAdmin }: ComplaintQueueCardProps) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `queue-complaint-${complaint.id}`,
    data: { type: 'complaint', complaintId: complaint.id, customerId: complaint.customer_id },
    disabled: isAssigned,
  })

  const style = { transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.5 : 1 }

  const typeIcon = complaint.type === 'Leakage'
    ? <Droplets size={12} className="text-blue-500" />
    : complaint.type === 'Machine Not Working'
    ? <Wrench size={12} className="text-red-500" />
    : <AlertTriangle size={12} className="text-amber-500" />

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`relative rounded-xl border p-3 bg-white touch-none select-none cursor-grab active:cursor-grabbing transition-shadow ${
        isAssigned ? 'opacity-50 border-slate-200' : complaint.priority ? 'border-red-300 shadow-sm' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      {complaint.priority && (
        <div className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-red-500" />
      )}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 mb-0.5">
            {typeIcon}
            <span className="text-xs font-medium text-slate-700 truncate">{complaint.type}</span>
          </div>
          <p className="text-sm font-semibold text-slate-900 truncate">{complaint.customer?.name}</p>
          <div className="flex items-center gap-1 mt-0.5">
            <MapPin size={10} className="text-slate-400 flex-shrink-0" />
            <span className="text-xs text-slate-500 truncate">{complaint.customer?.area}</span>
          </div>
          {complaint.description && (
            <p className="text-xs text-slate-400 mt-1 line-clamp-2">{complaint.description}</p>
          )}
        </div>
        <ChevronRight size={14} className="text-slate-300 mt-1 flex-shrink-0" />
      </div>
      {isAdmin && (
        <button
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onPriorityToggle(complaint.id, !complaint.priority) }}
          className={`mt-2 text-xs px-2 py-0.5 rounded-full border transition-colors ${
            complaint.priority
              ? 'bg-red-50 border-red-200 text-red-600'
              : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-500'
          }`}
        >
          {complaint.priority ? 'Priority' : 'Mark priority'}
        </button>
      )}
      {isAssigned && (
        <div className="mt-1 text-xs text-teal-600 font-medium">Assigned</div>
      )}
      {overdueScheduledDate && (
        <div className="mt-1.5 flex items-center gap-1 text-xs text-orange-600 font-medium">
          <AlertTriangle size={10} />
          Was scheduled {new Date(overdueScheduledDate + 'T00:00:00').toLocaleDateString('en', { day: 'numeric', month: 'short' })} — needs rescheduling
        </div>
      )}
    </div>
  )
}

// ─── Candle filter queue card ─────────────────────────────────────────────────

interface CandelFilterQueueCardProps {
  service: {
    id: string
    customer_id: string
    overdueDays: number
    dueDate: string
    customer?: { id: string; name: string; area?: string; phone: string; deleted_at?: string }
    installation?: { id: string; ro_serial_number?: string; address?: string; area?: string; filter_interval_days?: number }
  }
}

export const CandelFilterQueueCard = ({ service }: CandelFilterQueueCardProps) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `queue-candle-${service.id}`,
    data: { type: 'candle', serviceId: service.id, customerId: service.customer_id },
  })

  const style = { transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.5 : 1 }

  const isOverdue = service.overdueDays > 0
  const dueDateLabel = new Date(service.dueDate).toLocaleDateString('en', { day: 'numeric', month: 'short' })

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`rounded-xl border p-3 bg-white touch-none select-none cursor-grab active:cursor-grabbing transition-shadow ${
        isOverdue ? 'border-red-300' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">{service.customer?.name}</p>
          <p className="text-xs text-slate-500 truncate">{service.installation?.ro_serial_number ?? '—'}</p>
          <div className="flex items-center gap-1 mt-0.5">
            <MapPin size={10} className="text-slate-400 flex-shrink-0" />
            <span className="text-xs text-slate-500 truncate">
              {service.installation?.area ?? service.customer?.area ?? '—'}
            </span>
          </div>
        </div>
        <div className="flex-shrink-0 text-right">
          {isOverdue ? (
            <span className="text-xs font-bold text-red-600">−{service.overdueDays}d</span>
          ) : (
            <span className="text-xs text-slate-400">Due {dueDateLabel}</span>
          )}
          <div className="text-xs text-slate-400 mt-0.5">{service.installation?.filter_interval_days}d cycle</div>
        </div>
      </div>
    </div>
  )
}
