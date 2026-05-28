import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Plus, Wrench, CheckCircle2, Clock, MapPin, RefreshCw, BarChart2, ChevronLeft, ChevronRight, Search, X, Trash2 } from 'lucide-react'
import { useCompleteService, useDeleteService, useTodaySchedule, useServicesByMonth, useServicesByMonthForTech } from '@/hooks/useServices'
import { useCurrentRound, useGenerateRound, useForceRegenerate, useCarryOver, useRoundStats } from '@/hooks/useServiceRounds'
import { useAuth } from '@/context/AuthContext'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useCustomers } from '@/hooks/useCustomers'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import type { Service } from '@/types'

const today = new Date().toISOString().split('T')[0]

function techCurrentMonthYear() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function techFormatMonthYear(my: string) {
  const [y, m] = my.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' })
}

// Get all Mon–Sun weeks that overlap a given month
function getWeeksInMonth(monthYear: string): { start: string; end: string; label: string }[] {
  const [year, month] = monthYear.split('-').map(Number)
  const firstDay = new Date(year, month - 1, 1)
  const lastDay  = new Date(year, month, 0)

  // Start from Monday of the week containing the 1st
  const start = new Date(firstDay)
  const dow = start.getDay() // 0=Sun
  start.setDate(start.getDate() - (dow === 0 ? 6 : dow - 1))

  const weeks: { start: string; end: string; label: string }[] = []
  let weekNum = 1
  const cur = new Date(start)
  while (cur <= lastDay) {
    const wStart = new Date(cur)
    const wEnd   = new Date(cur); wEnd.setDate(wEnd.getDate() + 6)
    const fmt = (d: Date) => d.toISOString().split('T')[0]
    weeks.push({
      start: fmt(wStart),
      end:   fmt(wEnd),
      label: `Week ${weekNum} · ${wStart.getDate()} ${wStart.toLocaleString('en',{month:'short'})}–${wEnd.getDate()} ${wEnd.toLocaleString('en',{month:'short'})}`,
    })
    cur.setDate(cur.getDate() + 7)
    weekNum++
  }
  return weeks
}

// ─── Technician View ──────────────────────────────────────────────────────────

const TechServiceView = ({ techId }: { techId: string }) => {
  const [monthYear, setMonthYear] = useState(techCurrentMonthYear())
  const [selectedWeek, setSelectedWeek] = useState<number>(0) // index into weeks array
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const { data: monthServices = [], isLoading } = useServicesByMonthForTech(monthYear, techId)
  const { data: todayStops = [] } = useTodaySchedule(techId)
  const completeService = useCompleteService()
  const carryOver = useCarryOver()

  // Run carry-over once on mount
  useEffect(() => {
    carryOver.mutate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const weeks = getWeeksInMonth(monthYear)

  // Auto-select the current week on month change
  useEffect(() => {
    const idx = weeks.findIndex(w => w.start <= today && today <= w.end)
    setSelectedWeek(idx >= 0 ? idx : 0)
  }, [monthYear]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeMonth = (dir: 1 | -1) => {
    const [y, m] = monthYear.split('-').map(Number)
    const d = new Date(y, m - 1 + dir)
    setMonthYear(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  // Services for selected week
  const week = weeks[selectedWeek]
  const weekServices = week
    ? monthServices.filter(s => s.scheduled_date >= week.start && s.scheduled_date <= week.end)
    : []

  // Today's pending count (for badge on today indicator)
  const todayPending = todayStops.filter(s => s.status === 'Pending').length
  const todayDone    = todayStops.filter(s => s.status === 'Completed').length

  // Monthly stats
  const monthDone    = monthServices.filter(s => s.status === 'Completed').length
  const monthPending = monthServices.filter(s => s.status === 'Pending').length

  // Week chart — one cell per day Mon–Sun showing done/pending/none
  const weekDays = week ? Array.from({ length: 7 }, (_, i) => {
    const d = new Date(week.start); d.setDate(d.getDate() + i)
    const dateStr = d.toISOString().split('T')[0]
    const dayServices = weekServices.filter(s => s.scheduled_date === dateStr)
    const done    = dayServices.filter(s => s.status === 'Completed').length
    const pending = dayServices.filter(s => s.status === 'Pending').length
    const isToday = dateStr === today
    return { dateStr, dayLabel: d.toLocaleString('en', { weekday: 'short' }), dayNum: d.getDate(), done, pending, total: dayServices.length, isToday }
  }) : []

  // Group week services by date
  const byDate = new Map<string, Service[]>()
  for (const s of weekServices) {
    if (!byDate.has(s.scheduled_date)) byDate.set(s.scheduled_date, [])
    byDate.get(s.scheduled_date)!.push(s)
  }
  const sortedDates = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b))

  if (isLoading) {
    return (
      <div className="space-y-2 animate-pulse px-4 pt-4">
        {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-24" />)}
      </div>
    )
  }

  return (
    <div className="px-4 pt-3 pb-8 space-y-4">

      {/* Month navigator */}
      <div className="flex items-center justify-between bg-white rounded-2xl px-4 py-3">
        <button onClick={() => changeMonth(-1)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-slate-800">{techFormatMonthYear(monthYear)}</p>
          <p className="text-xs text-slate-400">{monthPending} pending · {monthDone} done</p>
        </div>
        <button onClick={() => changeMonth(1)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Today's progress — only on current month */}
      {monthYear === techCurrentMonthYear() && todayStops.length > 0 && (
        <div className="bg-white rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold text-slate-700">Today's Progress</p>
            <p className="text-sm font-bold text-teal-600">{todayDone}/{todayStops.length}</p>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-500 rounded-full transition-all"
              style={{ width: `${(todayDone / todayStops.length) * 100}%` }}
            />
          </div>
          {todayPending === 0 && (
            <p className="text-xs text-teal-600 font-medium mt-2">All done for today!</p>
          )}
        </div>
      )}

      {/* Week selector tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {weeks.map((w, idx) => {
          const wServices = monthServices.filter(s => s.scheduled_date >= w.start && s.scheduled_date <= w.end)
          const wDone    = wServices.filter(s => s.status === 'Completed').length
          const wTotal   = wServices.length
          const isCurrentWeek = w.start <= today && today <= w.end
          return (
            <button
              key={idx}
              onClick={() => setSelectedWeek(idx)}
              className={`shrink-0 flex flex-col items-center px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                selectedWeek === idx
                  ? 'bg-teal-600 text-white border-teal-600'
                  : isCurrentWeek
                    ? 'bg-teal-50 text-teal-700 border-teal-200'
                    : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              <span>Week {idx + 1}</span>
              {wTotal > 0 && (
                <span className={`text-[10px] mt-0.5 ${selectedWeek === idx ? 'opacity-80' : 'text-slate-400'}`}>
                  {wDone}/{wTotal}
                </span>
              )}
              {isCurrentWeek && selectedWeek !== idx && (
                <span className="w-1 h-1 rounded-full bg-teal-500 mt-0.5" />
              )}
            </button>
          )
        })}
      </div>

      {/* Week chart — 7 day cells */}
      {week && (
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">{week.label}</p>
          <div className="grid grid-cols-7 gap-1">
            {weekDays.map(day => (
              <div
                key={day.dateStr}
                className={`flex flex-col items-center rounded-xl py-2 px-0.5 ${
                  day.isToday ? 'bg-teal-600 text-white' :
                  day.total > 0 ? 'bg-slate-50' : 'bg-transparent'
                }`}
              >
                <span className={`text-[10px] font-medium ${day.isToday ? 'text-white/80' : 'text-slate-400'}`}>
                  {day.dayLabel}
                </span>
                <span className={`text-sm font-bold mt-0.5 ${day.isToday ? 'text-white' : 'text-slate-700'}`}>
                  {day.dayNum}
                </span>
                {day.total > 0 ? (
                  <div className="mt-1.5 flex flex-col items-center gap-0.5">
                    {day.done > 0 && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        day.isToday ? 'bg-white/30 text-white' : 'bg-teal-100 text-teal-700'
                      }`}>{day.done}✓</span>
                    )}
                    {day.pending > 0 && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        day.isToday ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'
                      }`}>{day.pending}</span>
                    )}
                  </div>
                ) : (
                  <span className="mt-1.5 text-[10px] text-slate-200">—</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Service list for selected week, grouped by day */}
      {weekServices.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="No services this week" description="Nothing scheduled for this period" />
      ) : (
        <div className="space-y-4">
          {sortedDates.map(([dateStr, dayServices]) => {
            const isToday = dateStr === today
            const d = new Date(dateStr + 'T00:00:00')
            const label = isToday
              ? 'Today'
              : d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' })
            const dayDone    = dayServices.filter(s => s.status === 'Completed').length
            const dayPending = dayServices.filter(s => s.status === 'Pending').length
            return (
              <div key={dateStr}>
                <div className="flex items-center justify-between mb-2 px-1">
                  <p className={`text-xs font-semibold uppercase tracking-wide ${isToday ? 'text-teal-600' : 'text-slate-500'}`}>
                    {label}
                  </p>
                  <p className="text-xs text-slate-400">{dayDone} done · {dayPending} pending</p>
                </div>
                {/* Day progress bar */}
                {dayServices.length > 0 && (
                  <div className="h-1 bg-slate-100 rounded-full overflow-hidden mb-2">
                    <div
                      className="h-full bg-teal-500 rounded-full transition-all"
                      style={{ width: `${(dayDone / dayServices.length) * 100}%` }}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  {dayServices.map((service, idx) => (
                    <ServiceStopCard
                      key={service.id}
                      service={service}
                      stopNumber={service.stop_order != null ? (service.stop_order > 0 ? service.stop_order : undefined) : idx + 1}
                      onDone={() => setConfirmId(service.id)}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Mark as Done"
        message="Mark this service as completed?"
        confirmLabel="Done"
        onConfirm={() => {
          if (confirmId) completeService.mutate({ id: confirmId })
          setConfirmId(null)
        }}
        onCancel={() => setConfirmId(null)}
      />
    </div>
  )
}

// ─── Stop card (shared) ───────────────────────────────────────────────────────

const ServiceStopCard = ({
  service,
  stopNumber,
  onDone,
}: {
  service: Service
  stopNumber?: number
  onDone: () => void
}) => (
  <div className={`bg-white rounded-xl p-4 border ${service.status === 'Completed' ? 'border-teal-100 opacity-70' : 'border-slate-100'}`}>
    <div className="flex items-start gap-3">
      {stopNumber != null && (
        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
          service.status === 'Completed' ? 'bg-teal-100 text-teal-600' : 'bg-slate-100 text-slate-600'
        }`}>
          {service.status === 'Completed' ? '✓' : stopNumber}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <Link to={`/customers/${service.customer_id}`} className="font-semibold text-slate-900 text-sm hover:text-teal-600">
          {service.customer?.name ?? 'Unknown'}
        </Link>
        {service.customer?.address && (
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
            <MapPin size={10} className="shrink-0" />{service.customer.address}
          </p>
        )}
        <p className="text-xs text-slate-400 mt-0.5">{service.customer?.area} · {service.service_type}</p>
        {service.customer?.phone && (
          <p className="text-xs text-slate-400 mt-0.5">{service.customer.phone}</p>
        )}
      </div>
      {service.status === 'Completed' ? (
        <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-medium shrink-0">Done</span>
      ) : (
        <button
          onClick={onDone}
          className="shrink-0 px-3 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-xl hover:bg-teal-700"
        >
          Done
        </button>
      )}
    </div>
  </div>
)

// ─── Admin View ───────────────────────────────────────────────────────────────

function currentMonthYear() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthYear(my: string) {
  const [y, m] = my.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' })
}

const AdminServiceView = () => {
  const [monthYear, setMonthYear] = useState(currentMonthYear())
  const [locationFilter, setLocationFilter] = useState('All')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const { data: services = [], isLoading } = useServicesByMonth(monthYear)
  const { data: customers = [] } = useCustomers()
  const { data: technicians = [] } = useTechnicians()
  const { data: currentRound } = useCurrentRound()
  const generateRound = useGenerateRound()
  const forceRegenerate = useForceRegenerate()
  const carryOver = useCarryOver()
  const { data: roundStats } = useRoundStats(currentRound?.id)
  const completeService = useCompleteService()
  const deleteService = useDeleteService()

  // Auto-generate round if none exists for this quarter
  useEffect(() => {
    if (currentRound === null && customers.length > 0 && technicians.length > 0 && !generating) {
      setGenerating(true)
      generateRound.mutate(
        { customers, technicians },
        { onSettled: () => setGenerating(false) }
      )
    }
  }, [currentRound, customers.length, technicians.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Run carry-over once on mount
  useEffect(() => {
    carryOver.mutate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const changeMonth = (dir: 1 | -1) => {
    const [y, m] = monthYear.split('-').map(Number)
    const d = new Date(y, m - 1 + dir)
    setMonthYear(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    setLocationFilter('All')
  }

  const pending   = services.filter(s => s.status === 'Pending')
  const completed = services.filter(s => s.status === 'Completed')

  const uniqueAreas = ['All', ...Array.from(new Set(services.map(s => s.customer?.area).filter(Boolean) as string[]))]
  const filteredServices = locationFilter === 'All' ? services : services.filter(s => s.customer?.area === locationFilter)

  const isCurrentMonth = monthYear === currentMonthYear()

  return (
    <div className="px-4 md:px-6 pt-3 space-y-3 pb-8">

      {/* Month navigator */}
      <div className="flex items-center justify-between bg-white rounded-2xl px-4 py-3">
        <button onClick={() => changeMonth(-1)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-slate-800">{formatMonthYear(monthYear)}</p>
          <p className="text-xs text-slate-400">{pending.length} pending · {completed.length} done</p>
        </div>
        <button onClick={() => changeMonth(1)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Round status banner */}
      {generating && (
        <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3">
          <RefreshCw size={15} className="text-teal-600 animate-spin" />
          <p className="text-sm text-teal-700">Generating service round...</p>
        </div>
      )}

      {/* Round progress — only show on current quarter month */}
      {isCurrentMonth && (
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <BarChart2 size={15} className="text-teal-600" />
              <p className="text-sm font-semibold text-slate-700">Quarter Round</p>
            </div>
            <button
              onClick={() => forceRegenerate.mutate({ customers, technicians })}
              disabled={forceRegenerate.isPending || generating}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-teal-600 disabled:opacity-40 px-2 py-1 rounded-lg hover:bg-slate-50"
            >
              <RefreshCw size={12} className={forceRegenerate.isPending ? 'animate-spin' : ''} />
              Regenerate
            </button>
          </div>
          {currentRound && roundStats && roundStats.total > 0 ? (
            <>
              <div className="flex gap-4 mb-3">
                <div><p className="text-xl font-bold text-teal-600">{roundStats.done}</p><p className="text-xs text-slate-400">Done</p></div>
                <div><p className="text-xl font-bold text-slate-700">{roundStats.pending}</p><p className="text-xs text-slate-400">Pending</p></div>
                <div><p className="text-xl font-bold text-slate-500">{roundStats.total}</p><p className="text-xs text-slate-400">Total</p></div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full transition-all"
                  style={{ width: `${(roundStats.done / roundStats.total) * 100}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-400">
              {generating ? 'Generating...' : 'No services scheduled yet. Make sure customers have an installation date older than 30 days, then tap Regenerate.'}
            </p>
          )}
        </div>
      )}

      {/* Area filter chips */}
      {uniqueAreas.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {uniqueAreas.map(area => (
            <button
              key={area}
              onClick={() => setLocationFilter(area)}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                locationFilter === area ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {area}
            </button>
          ))}
        </div>
      )}

      <AdminServiceCards
        services={filteredServices}
        isLoading={isLoading}
        onComplete={id => setConfirmId(id)}
        onDelete={id => setDeleteId(id)}
      />

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Mark Service Completed"
        message="This will mark the service as done and schedule the next service in 3 months."
        confirmLabel="Mark Completed"
        onConfirm={() => {
          if (confirmId) completeService.mutate({ id: confirmId })
          setConfirmId(null)
        }}
        onCancel={() => setConfirmId(null)}
      />

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete Service"
        message="Permanently delete this scheduled service? This cannot be undone."
        destructive
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteId) deleteService.mutate(deleteId)
          setDeleteId(null)
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}

type StatusTab = 'pending' | 'done'

const AdminServiceCards = ({
  services,
  isLoading,
  onComplete,
  onDelete,
}: {
  services: Service[]
  isLoading: boolean
  onComplete: (id: string) => void
  onDelete: (id: string) => void
}) => {
  const [statusTab, setStatusTab] = useState<StatusTab>('pending')
  const [search, setSearch] = useState('')

  const q = search.trim().toLowerCase()
  const allPending   = services.filter(s => s.status === 'Pending')
  const allCompleted = services.filter(s => s.status === 'Completed')

  const searchResults = q
    ? services.filter(s => (s.customer?.name ?? '').toLowerCase().includes(q))
    : []
  const tabItems = statusTab === 'pending' ? allPending : allCompleted

  const groupByDateAndBuilding = (list: Service[]) => {
    const dateMap = new Map<string, Map<string, Service[]>>()
    for (const s of list) {
      if (!dateMap.has(s.scheduled_date)) dateMap.set(s.scheduled_date, new Map())
      const bmap = dateMap.get(s.scheduled_date)!
      const key = s.customer?.address?.trim() || `__solo__${s.id}`
      if (!bmap.has(key)) bmap.set(key, [])
      bmap.get(key)!.push(s)
    }
    return Array.from(dateMap.entries()).sort(([a], [b]) => a.localeCompare(b))
  }

  const ServiceCard = ({ service }: { service: Service }) => (
    <div className="bg-white rounded-xl p-4 border border-slate-100">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {service.stop_order != null && (
              <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
                #{service.stop_order > 0 ? service.stop_order : 'C'}
              </span>
            )}
            <Link to={`/customers/${service.customer_id}`} className="font-semibold text-slate-900 text-sm truncate hover:text-teal-600">
              {service.customer?.name ?? 'Unknown'}
            </Link>
          </div>
          {service.customer?.address && (
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <MapPin size={10} className="shrink-0" />{service.customer.address}
            </p>
          )}
          <p className="text-xs text-slate-400 mt-0.5">{service.customer?.area}</p>
          {service.technician && (
            <p className="text-xs text-slate-400 mt-0.5">Tech: {service.technician.name}</p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Badge variant={service.status === 'Completed' ? 'completed' : 'pending'}>
            {service.status}
          </Badge>
          <button
            onClick={() => onDelete(service.id)}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-red-50 hover:text-red-400"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      {service.status === 'Pending' && (
        <button
          onClick={() => onComplete(service.id)}
          className="w-full mt-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold hover:bg-teal-100"
        >
          ✓ Mark as Completed
        </button>
      )}
    </div>
  )

  return (
    <>
      {/* Search — above tabs */}
      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search customer name across all statuses..."
          className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2 animate-pulse">
          {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-24" />)}
        </div>
      ) : q ? (
        /* ── Unified search results ── */
        <>
          <p className="text-xs text-slate-400 px-1">{searchResults.length} result{searchResults.length !== 1 ? 's' : ''} across all statuses</p>
          {searchResults.length === 0 ? (
            <EmptyState icon={Search} title="No services found" description={`No customer matches "${search}"`} />
          ) : (
            <div className="space-y-2">
              {searchResults.map(service => <ServiceCard key={service.id} service={service} />)}
            </div>
          )}
        </>
      ) : (
        /* ── Normal tab view ── */
        <>
          <div className="grid grid-cols-2 bg-white rounded-2xl p-1 gap-1">
            {([
              { key: 'pending' as StatusTab, label: 'Pending', count: allPending.length, icon: Clock },
              { key: 'done'    as StatusTab, label: 'Done',    count: allCompleted.length, icon: CheckCircle2 },
            ]).map(({ key, label, count, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setStatusTab(key)}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  statusTab === key ? 'bg-teal-600 text-white' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon size={13} />
                {label}
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${statusTab === key ? 'bg-teal-500' : 'bg-slate-100 text-slate-500'}`}>
                  {count}
                </span>
              </button>
            ))}
          </div>

          {tabItems.length === 0 ? (
            <EmptyState
              icon={statusTab === 'done' ? CheckCircle2 : Wrench}
              title={statusTab === 'pending' ? 'No pending services this month' : 'No completed services this month'}
            />
          ) : (
            <div className="space-y-4">
              {groupByDateAndBuilding(tabItems).map(([date, buildingMap]) => (
                <div key={date}>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 px-1">
                    {new Date(date + 'T00:00:00').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })}
                    <span className="ml-2 font-normal normal-case">· {Array.from(buildingMap.values()).flat().length} stops</span>
                  </p>
                  <div className="space-y-3">
                    {Array.from(buildingMap.entries()).map(([buildingKey, stops]) => {
                      const isBuilding = stops.length > 1 && !buildingKey.startsWith('__solo__')
                      return (
                        <div key={buildingKey}>
                          {isBuilding && (
                            <div className="flex items-center gap-1.5 mb-1.5 px-1">
                              <MapPin size={11} className="text-teal-500" />
                              <p className="text-xs font-semibold text-teal-700">
                                {stops[0].customer?.address} · {stops.length} machines
                              </p>
                            </div>
                          )}
                          <div className="space-y-2">
                            {stops
                              .sort((a, b) => (a.stop_order ?? 0) - (b.stop_order ?? 0))
                              .map(service => <ServiceCard key={service.id} service={service} />)}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

// ─── Root ─────────────────────────────────────────────────────────────────────

const ServiceList = () => {
  const navigate = useNavigate()
  const { isAdmin, profile } = useAuth()
  const { data: technicians = [] } = useTechnicians()
  const myTechRecord = technicians.find(t => t.profile_id === profile?.id)

  return (
    <AppShell>
      <PageHeader
        title="Services"
        right={
          isAdmin ? (
            <button
              onClick={() => navigate('/services/add')}
              className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
            >
              <Plus size={16} /> Schedule
            </button>
          ) : undefined
        }
      />
      {isAdmin
        ? <AdminServiceView />
        : myTechRecord
          ? <TechServiceView techId={myTechRecord.id} />
          : <EmptyState icon={Wrench} title="Not linked to a technician" description="Ask your admin to set up your technician profile" />
      }
    </AppShell>
  )
}

export default ServiceList
