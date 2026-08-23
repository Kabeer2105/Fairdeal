import { useDroppable } from '@dnd-kit/core'
import { ScheduleCard } from './ScheduleCard'
import { AREAS } from '@/lib/constants'
import type { Service, Technician } from '@/types'

const HOURS = Array.from({ length: 10 }, (_, i) => i + 8) // 8–17

interface BlockScheduleProps {
  services: Service[]
  technicians: Technician[]
  isAdmin: boolean
  isTech: boolean
  technicianId?: string
  date?: string
  selectedTechId?: string | null
  onSelectTech?: (techId: string | null) => void
  techDayAreas?: Record<string, string>
  onSetTechArea?: (techId: string, area: string) => void
}

// ─── Droppable cell ───────────────────────────────────────────────────────────

const DroppableCell = ({
  technicianId,
  hour,
  children,
}: {
  technicianId: string
  hour: number
  children?: React.ReactNode
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `cell-${technicianId}-${hour}`,
    data: { technicianId, hour },
  })

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[80px] p-1 border-b border-r border-slate-100 transition-colors ${
        isOver ? 'bg-teal-50 ring-1 ring-teal-400 ring-inset' : 'bg-white'
      }`}
    >
      {children}
    </div>
  )
}

// ─── BlockSchedule ────────────────────────────────────────────────────────────

export const BlockSchedule = ({
  services,
  technicians,
  isAdmin,
  isTech,
  technicianId,
  date,
  selectedTechId,
  onSelectTech,
  techDayAreas = {},
  onSetTechArea,
}: BlockScheduleProps) => {
  if (technicians.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-slate-400 text-sm">
        No technicians available
      </div>
    )
  }

  // Build lookup: technicianId → hour → services[]
  const grid = new Map<string, Map<number, Service[]>>()
  for (const tech of technicians) {
    const hourMap = new Map<number, Service[]>()
    for (const h of HOURS) hourMap.set(h, [])
    grid.set(tech.id, hourMap)
  }
  for (const svc of services) {
    if (!svc.technician_id || svc.scheduled_time == null) continue
    const techMap = grid.get(svc.technician_id)
    if (!techMap) continue
    const hour = svc.scheduled_time
    if (!techMap.has(hour)) techMap.set(hour, [])
    techMap.get(hour)!.push(svc)
  }

  const hourLabel = (h: number) => {
    const period = h < 12 ? 'am' : 'pm'
    const display = h <= 12 ? h : h - 12
    return `${display}${period}`
  }

  const colWidth = `${Math.max(160, Math.floor(300 / technicians.length))}px`

  return (
    <div className="overflow-auto flex-1 pb-16 md:pb-0">
      <div
        className="grid min-w-max"
        style={{
          gridTemplateColumns: `52px repeat(${technicians.length}, ${colWidth})`,
        }}
      >
        {/* Header row */}
        <div className="sticky top-0 left-0 z-20 bg-slate-50 border-b border-r border-slate-200 p-1 flex items-end">
          <span className="text-xs text-slate-400 font-medium">Time</span>
        </div>

        {technicians.map(tech => {
          const isSelected = selectedTechId === tech.id
          const assignedArea = techDayAreas[tech.id] ?? ''

          return (
            <div
              key={tech.id}
              className={`sticky top-0 z-10 border-b border-r px-2 py-2 text-center transition-colors ${
                isSelected
                  ? 'bg-teal-50 border-teal-400 ring-2 ring-teal-400 ring-inset'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              {/* Click name to toggle selection */}
              <button
                className={`block w-full text-xs font-semibold truncate transition-colors ${
                  isSelected ? 'text-teal-700' : 'text-slate-800 hover:text-teal-600'
                }`}
                onClick={() => onSelectTech?.(isSelected ? null : tech.id)}
              >
                {tech.name}
                {isSelected && <span className="ml-1 text-teal-400">●</span>}
              </button>

              {/* Area selector for today */}
              <select
                value={assignedArea}
                onChange={e => onSetTechArea?.(tech.id, e.target.value)}
                onClick={e => e.stopPropagation()}
                className={`mt-1 w-full text-[10px] border rounded px-1 py-0.5 truncate transition-colors ${
                  assignedArea
                    ? 'border-teal-300 bg-teal-50 text-teal-700 font-medium'
                    : 'border-slate-200 bg-white text-slate-400'
                }`}
              >
                <option value="">— area —</option>
                {AREAS.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
          )
        })}

        {/* Hour rows */}
        {HOURS.map(hour => (
          <>
            {/* Time label */}
            <div
              key={`time-${hour}`}
              className="sticky left-0 z-10 bg-slate-50 border-b border-r border-slate-200 px-1 py-1 flex items-start"
            >
              <span className="text-xs text-slate-400 font-medium">{hourLabel(hour)}</span>
            </div>

            {/* Cells for each technician */}
            {technicians.map(tech => (
              <DroppableCell key={`${tech.id}-${hour}`} technicianId={tech.id} hour={hour}>
                <div className="space-y-1">
                  {(grid.get(tech.id)?.get(hour) ?? []).map(svc => (
                    <ScheduleCard
                      key={svc.id}
                      service={svc}
                      isAdmin={isAdmin}
                      isTech={isTech}
                      technicianId={technicianId}
                      date={date}
                    />
                  ))}
                </div>
              </DroppableCell>
            ))}
          </>
        ))}
      </div>
    </div>
  )
}
