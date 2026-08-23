import { useState, useRef, useEffect } from 'react'
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { ChevronLeft, ChevronRight, Plus, Calendar, ArrowRight, Wrench } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useCustomers } from '@/hooks/useCustomers'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAllInstallations } from '@/hooks/useInstallations'
import {
  useScheduledServices,
  useTechnicianSchedule,
  usePrefetchSchedule,
  useAssignComplaint,
  useAssignCandelFilter,
  useMoveBlock,
  useCarryForward,
  useTechnicianDayAreas,
} from '@/hooks/useServiceSchedule'
import {
  useComplaintsQueue,
  useComplaintAssignedMap,
  useCandelFilterQueue,
} from '@/hooks/useCandelFilter'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { BlockSchedule } from '@/components/services/BlockSchedule'
import { ScheduleCard } from '@/components/services/ScheduleCard'
import { TroubleshootingQueue, CandelFilterQueue } from '@/components/services/ServiceQueue'
import { AddServiceSheet } from '@/components/services/AddServiceSheet'
import { EmptyState } from '@/components/ui/EmptyState'
import type { ServiceCategory } from '@/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayStr() {
  return new Date().toISOString().split('T')[0]
}

function offsetDate(base: string, days: number) {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function formatDate(dateStr: string) {
  const d = new Date(dateStr)
  const today = todayStr()
  const tomorrow = offsetDate(today, 1)
  const yesterday = offsetDate(today, -1)
  if (dateStr === today) return 'Today'
  if (dateStr === tomorrow) return 'Tomorrow'
  if (dateStr === yesterday) return 'Yesterday'
  return d.toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })
}

// ─── Main page ────────────────────────────────────────────────────────────────

type Tab = 'troubleshooting' | 'candle_filter'

export default function ServiceList() {
  const { profile } = useAuth()

  const isAdmin = profile?.role === 'admin'
  const isTech = profile?.role === 'technician'
  const { user } = useAuth()

  const [date, setDate] = useState(todayStr())
  const [tab, setTab] = useState<Tab>('troubleshooting')
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [addSheetOpen, setAddSheetOpen] = useState(false)
  const dateInputRef = useRef<HTMLInputElement>(null)
  const [selectedTechId, setSelectedTechId] = useState<string | null>(null)
  const { data: techDayAreas = {}, setTechArea } = useTechnicianDayAreas(date)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 15 } }),
  )

  // ─── Data queries ──────────────────────────────────────────────────────────

  const prefetchSchedule = usePrefetchSchedule()
  const { data: allTechnicians = [] } = useTechnicians()
  const { data: customers = [] } = useCustomers()
  const { data: allInstallations = [] } = useAllInstallations()

  // Build serial-by-customer map for search
  const serialsByCustomer: Record<string, string[]> = {}
  for (const inst of allInstallations) {
    if (!inst.ro_serial_number) continue
    if (!serialsByCustomer[inst.customer_id]) serialsByCustomer[inst.customer_id] = []
    if (!serialsByCustomer[inst.customer_id].includes(inst.ro_serial_number))
      serialsByCustomer[inst.customer_id].push(inst.ro_serial_number)
  }
  const category: ServiceCategory = tab === 'troubleshooting' ? 'troubleshooting' : 'candle_filter'
  // For technician role: find their own record by profile_id
  const currentTech = isTech ? allTechnicians.find(t => t.profile_id === user?.id) : undefined

  // Prefetch prev/next day and the other category so navigation is instant
  useEffect(() => {
    prefetchSchedule(offsetDate(date, 1), category)
    prefetchSchedule(offsetDate(date, -1), category)
    const otherCat: ServiceCategory = category === 'troubleshooting' ? 'candle_filter' : 'troubleshooting'
    prefetchSchedule(date, otherCat)
  }, [date, category]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: scheduledServices = [], isLoading: schedLoading, isFetching: schedFetching } = useScheduledServices(date, category)

  // Troubleshooting tab data
  const today = todayStr()
  const { data: complaintsQueue = [], isLoading: cqLoading } = useComplaintsQueue()
  const { data: assignedComplaintData = {} } = useComplaintAssignedMap()
  // Complaints assigned to today or future → hide from queue (already scheduled)
  const hiddenComplaintIds = new Set(
    Object.entries(assignedComplaintData).filter(([, d]) => d >= today).map(([id]) => id)
  )
  // Complaints assigned to a past date but not yet completed → show with overdue badge
  const overdueAssigned: Record<string, string> = Object.fromEntries(
    Object.entries(assignedComplaintData).filter(([, d]) => d < today)
  )

  // Candle filter tab data — only fetched when on that tab (3 sequential DB queries, keep lazy)
  const { data: candelFilterQueue = [], isLoading: cfqLoading } = useCandelFilterQueue(tab === 'candle_filter')
  const assignedServiceIds = new Set(scheduledServices.map(s => s.id))
  // Also exclude services already assigned to any technician on any date (not just today)
  const unassignedCFQueue = candelFilterQueue.filter(s => !assignedServiceIds.has(s.id) && !s.technician_id)

  // Area-based queue filtering: when a technician is selected and has an area assigned,
  // narrow both queues to customers in that area
  const activeTechArea = selectedTechId ? (techDayAreas[selectedTechId] ?? null) : null
  const filteredCFQueue = activeTechArea
    ? unassignedCFQueue.filter((s: any) => s.customer?.area === activeTechArea)
    : unassignedCFQueue
  const filteredComplaintsQueue = activeTechArea
    ? complaintsQueue.filter(c => (c as any).customer?.area === activeTechArea)
    : complaintsQueue

  // ─── Filter technicians by tab ─────────────────────────────────────────────
  const technicians = allTechnicians.filter(tech => {
    if (!tech.service_types || tech.service_types.length === 0) return true
    if (tab === 'troubleshooting') return tech.service_types.includes('complaints') || tech.service_types.includes('both')
    return tech.service_types.includes('candle_filter') || tech.service_types.includes('both')
  })

  // ─── Mutations ─────────────────────────────────────────────────────────────

  const assignComplaint = useAssignComplaint()
  const assignCandelFilter = useAssignCandelFilter()
  const moveBlock = useMoveBlock()
  const carryForward = useCarryForward()

  const pastPending = date < todayStr()
    ? scheduledServices.filter(s => s.status === 'Pending' && !s.started_at)
    : []

  // ─── DnD handlers ─────────────────────────────────────────────────────────

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null)
    const { active, over } = event
    if (!over) return

    const src = active.data.current as Record<string, unknown>
    const dst = over.data.current as { technicianId: string; hour: number }
    if (!dst?.technicianId || dst.hour == null) return

    if (src.type === 'complaint') {
      assignComplaint.mutate({
        complaintId: src.complaintId as string,
        customerId: src.customerId as string,
        technicianId: dst.technicianId,
        date,
        hour: dst.hour,
      })
    } else if (src.type === 'candle') {
      assignCandelFilter.mutate({
        serviceId: src.serviceId as string,
        technicianId: dst.technicianId,
        date,
        hour: dst.hour,
      })
    } else if (src.type === 'block') {
      const srcTech = src.technicianId as string
      const srcHour = src.hour as number
      if (srcTech === dst.technicianId && srcHour === dst.hour) return
      moveBlock.mutate({
        serviceId: src.serviceId as string,
        technicianId: dst.technicianId,
        hour: dst.hour,
        date,
      })
    }
  }

  // ─── Technician schedule data ──────────────────────────────────────────────
  const { data: techServices = [], isLoading: techLoading } = useTechnicianSchedule(
    currentTech?.id ?? '',
    date,
    category,
  )

  // ─── Technician view ──────────────────────────────────────────────────────
  if (isTech) {
    const pending = techServices.filter(s => s.status === 'Pending')
    const done = techServices.filter(s => s.status === 'Completed')

    return (
      <AppShell fullHeight>
        <PageHeader title="My Schedule" />

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-4 bg-white">
          <button
            onClick={() => setTab('troubleshooting')}
            className={`py-2.5 px-1 mr-5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === 'troubleshooting'
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Troubleshooting
          </button>
          <button
            onClick={() => setTab('candle_filter')}
            className={`py-2.5 px-1 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === 'candle_filter'
                ? 'border-teal-600 text-teal-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Candle Filter
          </button>
        </div>

        {/* Date nav */}
        <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-slate-100">
          <button onClick={() => setDate(d => offsetDate(d, -1))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-semibold text-slate-800">{formatDate(date)}</span>
          <button onClick={() => setDate(d => offsetDate(d, 1))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Summary chips */}
        {!techLoading && techServices.length > 0 && (
          <div className="flex gap-2 px-4 py-2 bg-slate-50 border-b border-slate-100">
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">{pending.length} pending</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-700">{done.length} done</span>
          </div>
        )}

        {/* Service list */}
        <div className="flex-1 overflow-y-auto pb-20 px-3 py-2 space-y-2">
          {techLoading ? (
            <div className="space-y-2 animate-pulse pt-2">
              {[1, 2, 3].map(i => <div key={i} className="bg-white rounded-lg h-14 border border-slate-100" />)}
            </div>
          ) : techServices.length === 0 ? (
            <EmptyState icon={Wrench} title="Nothing scheduled" description={`No ${tab === 'troubleshooting' ? 'troubleshooting' : 'candle filter'} jobs for ${formatDate(date)}`} />
          ) : (
            techServices.map(s => (
              <ScheduleCard
                key={s.id}
                service={s}
                isAdmin={false}
                isTech={true}
                technicianId={currentTech?.id}
              />
            ))
          )}
        </div>
      </AppShell>
    )
  }

  // ─── Admin view ────────────────────────────────────────────────────────────

  return (
    <AppShell fullHeight>
      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="flex flex-col h-full">
          {/* Page header */}
          <PageHeader
            title="Services"
            right={
              <button
                onClick={() => setAddSheetOpen(true)}
                className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3 py-1.5 rounded-full"
              >
                <Plus size={15} />
                Add
              </button>
            }
          />

          {/* Tabs */}
          <div className="flex border-b border-slate-200 px-4 bg-white">
            <button
              onClick={() => setTab('troubleshooting')}
              className={`py-2.5 px-1 mr-5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === 'troubleshooting'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Troubleshooting & Install
            </button>
            <button
              onClick={() => setTab('candle_filter')}
              className={`py-2.5 px-1 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === 'candle_filter'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              Candle Filter
            </button>
          </div>

          {/* Day navigator */}
          <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-slate-100">
            <button
              onClick={() => setDate(d => offsetDate(d, -1))}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="flex items-center gap-2 relative">
              <button
                onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <Calendar size={14} className="text-slate-400" />
              </button>
              <input
                ref={dateInputRef}
                type="date"
                value={date}
                onChange={e => e.target.value && setDate(e.target.value)}
                className="absolute opacity-0 w-0 h-0 pointer-events-none"
                tabIndex={-1}
              />
              <span className="text-sm font-semibold text-slate-800">{formatDate(date)}</span>
              <span className="text-xs text-slate-400">{new Date(date).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
            <button
              onClick={() => setDate(d => offsetDate(d, 1))}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Carry-forward banner — shown when viewing a past date with unstarted pending services */}
          {pastPending.length > 0 && (
            <div className="flex items-center justify-between px-3 py-2 bg-amber-50 border-b border-amber-200">
              <p className="text-xs text-amber-800">
                {pastPending.length} unstarted service{pastPending.length > 1 ? 's' : ''} not completed on {formatDate(date)}
              </p>
              <button
                onClick={() => carryForward.mutate({ fromDate: date, toDate: todayStr(), category })}
                disabled={carryForward.isPending}
                className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded-lg shrink-0 ml-2"
              >
                <ArrowRight size={11} />
                Move to Today
              </button>
            </div>
          )}

          {/* Main content: Queue + Schedule */}
          <div className="flex flex-1 min-h-0 overflow-hidden">

            {/* Queue panel — narrower on mobile so schedule has room */}
            <div className="w-36 md:w-52 flex-shrink-0 border-r border-slate-200 overflow-y-auto bg-slate-50 pb-16 md:pb-0">
              <div className="p-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 px-1">Queue</p>
                {tab === 'troubleshooting' ? (
                  <TroubleshootingQueue
                    complaints={filteredComplaintsQueue}
                    hiddenComplaintIds={hiddenComplaintIds}
                    overdueAssigned={overdueAssigned}
                    isLoading={cqLoading}
                    isAdmin={isAdmin}
                  />
                ) : (
                  <CandelFilterQueue
                    queue={filteredCFQueue as any}
                    isLoading={cfqLoading}
                  />
                )}
              </div>
            </div>

            {/* Block schedule — always render, show skeleton only on true first load */}
            <div className="flex-1 flex flex-col overflow-hidden relative">
              {schedFetching && !schedLoading && (
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-teal-400 animate-pulse z-10" />
              )}
              {schedLoading ? (
                <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                  Loading schedule…
                </div>
              ) : (
                <BlockSchedule
                  services={scheduledServices}
                  technicians={technicians}
                  isAdmin={isAdmin}
                  isTech={isTech}
                  technicianId={currentTech?.id}
                  date={date}
                  selectedTechId={selectedTechId}
                  onSelectTech={(id) => setSelectedTechId(prev => prev === id ? null : id)}
                  techDayAreas={techDayAreas}
                  onSetTechArea={(techId, area) => {
                    setTechArea(techId, area)
                    if (area) setSelectedTechId(techId)
                    else if (selectedTechId === techId) setSelectedTechId(null)
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* DragOverlay: tiny label while dragging */}
        <DragOverlay>
          {activeDragId && (
            <div className="bg-white border-2 border-teal-400 rounded-xl px-3 py-2 text-sm font-medium text-teal-700 shadow-lg opacity-90">
              Moving…
            </div>
          )}
        </DragOverlay>

        {/* Add service bottom sheet */}
        <AddServiceSheet
          open={addSheetOpen}
          onClose={() => setAddSheetOpen(false)}
          defaultDate={date}
          defaultCategory={tab === 'troubleshooting' ? 'troubleshooting' : 'candle_filter'}
          technicians={technicians}
          customers={customers}
          serialsByCustomer={serialsByCustomer}
        />
      </DndContext>
    </AppShell>
  )
}
