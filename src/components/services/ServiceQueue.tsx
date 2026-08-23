import { AlertTriangle, Droplets } from 'lucide-react'
import { ComplaintQueueCard, CandelFilterQueueCard } from './QueueCard'
import { useToggleComplaintPriority } from '@/hooks/useServiceSchedule'
import type { Complaint, Service } from '@/types'

// ─── Troubleshooting queue ────────────────────────────────────────────────────

interface TroubleshootingQueueProps {
  complaints: Complaint[]
  hiddenComplaintIds: Set<string>
  overdueAssigned: Record<string, string>  // complaintId → scheduled_date (past)
  isLoading: boolean
  isAdmin: boolean
}

export const TroubleshootingQueue = ({ complaints, hiddenComplaintIds, overdueAssigned, isLoading, isAdmin }: TroubleshootingQueueProps) => {
  const togglePriority = useToggleComplaintPriority()

  // Hide complaints assigned to today/future — they're already in the block schedule
  // Overdue-assigned ones (past date, still pending) stay visible with a badge
  const visible = complaints.filter(c => !hiddenComplaintIds.has(c.id))

  if (isLoading) {
    return (
      <div className="space-y-2 animate-pulse">
        {[1, 2, 3].map(i => <div key={i} className="h-20 rounded-xl bg-slate-100" />)}
      </div>
    )
  }

  if (visible.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-slate-400">
        <AlertTriangle size={28} className="mb-2 opacity-40" />
        <p className="text-sm text-center">
          {complaints.length > 0 ? 'All assigned' : 'No open complaints'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-slate-500 px-1">
        Unassigned · {visible.length}
      </p>
      {visible.map(c => (
        <ComplaintQueueCard
          key={c.id}
          complaint={c}
          isAssigned={false}
          overdueScheduledDate={overdueAssigned[c.id]}
          onPriorityToggle={(id, priority) => togglePriority.mutate({ complaintId: id, priority })}
          isAdmin={isAdmin}
        />
      ))}
    </div>
  )
}

// ─── Candle filter queue ──────────────────────────────────────────────────────

type CandelFilterService = Service & { overdueDays: number; dueDate: string }

interface CandelFilterQueueProps {
  queue: CandelFilterService[]
  isLoading: boolean
}

export const CandelFilterQueue = ({ queue, isLoading }: CandelFilterQueueProps) => {
  if (isLoading) {
    return (
      <div className="space-y-2 animate-pulse">
        {[1, 2, 3].map(i => <div key={i} className="h-16 rounded-xl bg-slate-100" />)}
      </div>
    )
  }

  if (queue.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-slate-400">
        <Droplets size={28} className="mb-2 opacity-40" />
        <p className="text-sm">No pending filter services</p>
      </div>
    )
  }

  const overdue = queue.filter(s => s.overdueDays > 0)
  const upcoming = queue.filter(s => s.overdueDays === 0)

  return (
    <div className="space-y-1.5">
      {overdue.length > 0 && (
        <p className="text-xs font-medium text-red-500 px-1">Overdue · {overdue.length}</p>
      )}
      {overdue.map(s => (
        <CandelFilterQueueCard key={s.id} service={s} />
      ))}
      {upcoming.length > 0 && (
        <>
          <p className="text-xs font-medium text-slate-500 px-1 mt-2">Due this month · {upcoming.length}</p>
          {upcoming.map(s => (
            <CandelFilterQueueCard key={s.id} service={s} />
          ))}
        </>
      )}
    </div>
  )
}
