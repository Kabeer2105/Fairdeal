import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Wrench, CheckCircle2, Clock, AlertTriangle, MapPin, RefreshCw, BarChart2 } from 'lucide-react'
import { useServices, useCompleteService, useTodaySchedule } from '@/hooks/useServices'
import { useCurrentRound, useGenerateRound, useCarryOver, useRoundStats } from '@/hooks/useServiceRounds'
import { useAuth } from '@/context/AuthContext'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useCustomers } from '@/hooks/useCustomers'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/formatters'
import type { Service } from '@/types'

type Tab = 'today' | 'week' | 'overdue' | 'done'

const today = new Date().toISOString().split('T')[0]
const weekEnd = (() => {
  const d = new Date(); d.setDate(d.getDate() + 7)
  return d.toISOString().split('T')[0]
})()

// ─── Technician View ──────────────────────────────────────────────────────────

const TechServiceView = ({ techId }: { techId: string }) => {
  const { data: todayStops = [], isLoading } = useTodaySchedule(techId)
  const { data: allServices = [] } = useServices(techId)
  const completeService = useCompleteService()
  const carryOver = useCarryOver()
  const [confirmId, setConfirmId] = useState<string | null>(null)

  // Run carry-over once on mount
  useEffect(() => {
    carryOver.mutate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const done = todayStops.filter(s => s.status === 'Completed')
  const pending = todayStops.filter(s => s.status === 'Pending')

  // Other pending (not today, not batch-generated)
  const otherPending = allServices.filter(
    s => s.status === 'Pending' && s.scheduled_date !== today && !s.batch_id
  )

  if (isLoading) {
    return (
      <div className="space-y-2 animate-pulse px-4 pt-4">
        {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-24" />)}
      </div>
    )
  }

  return (
    <div className="px-4 pt-3 pb-8 space-y-4">
      {/* Progress bar */}
      {todayStops.length > 0 && (
        <div className="bg-white rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-semibold text-slate-700">Today's Progress</p>
            <p className="text-sm font-bold text-teal-600">{done.length}/{todayStops.length}</p>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-500 rounded-full transition-all"
              style={{ width: `${todayStops.length > 0 ? (done.length / todayStops.length) * 100 : 0}%` }}
            />
          </div>
          {pending.length === 0 && done.length > 0 && (
            <p className="text-xs text-teal-600 font-medium mt-2">All done for today!</p>
          )}
        </div>
      )}

      {/* Today's stops in order */}
      {todayStops.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="No services scheduled today" description="Check back on your next service day" />
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Today · {todayStops[0]?.customer?.area}
          </p>
          {todayStops.map((service, idx) => (
            <ServiceStopCard
              key={service.id}
              service={service}
              stopNumber={idx + 1}
              onDone={() => setConfirmId(service.id)}
            />
          ))}
        </div>
      )}

      {/* Manual/other pending services */}
      {otherPending.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Other Pending</p>
          {otherPending.map(service => (
            <ServiceStopCard
              key={service.id}
              service={service}
              onDone={() => setConfirmId(service.id)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Mark as Done"
        message="Mark this service as completed? Next service date will be scheduled 3 months from today."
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
        <p className="font-semibold text-slate-900 text-sm">{service.customer?.name ?? 'Unknown'}</p>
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

const AdminServiceView = () => {
  const { data: services = [], isLoading } = useServices()
  const { data: customers = [] } = useCustomers()
  const { data: technicians = [] } = useTechnicians()
  const { data: currentRound } = useCurrentRound()
  const generateRound = useGenerateRound()
  const carryOver = useCarryOver()
  const { data: roundStats } = useRoundStats(currentRound?.id)
  const completeService = useCompleteService()

  const [activeTab, setActiveTab] = useState<Tab>('today')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [locationFilter, setLocationFilter] = useState('All')
  const [generating, setGenerating] = useState(false)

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

  const pending = services.filter(s => s.status === 'Pending')
  const uniqueAreas = ['All', ...Array.from(new Set(services.map(s => s.customer?.area).filter(Boolean) as string[]))]
  const filtered = locationFilter === 'All' ? pending : pending.filter(s => s.customer?.area === locationFilter)

  const todayServices   = filtered.filter(s => s.scheduled_date === today)
  const weekServices    = filtered.filter(s => s.scheduled_date > today && s.scheduled_date <= weekEnd)
  const overdueServices = filtered.filter(s => s.scheduled_date < today)
  const doneServices    = (locationFilter === 'All' ? services : services.filter(s => s.customer?.area === locationFilter))
    .filter(s => s.status === 'Completed')

  const tabData: Record<Tab, Service[]> = {
    today: todayServices, week: weekServices, overdue: overdueServices, done: doneServices,
  }

  const tabConfig = [
    { key: 'today'   as Tab, label: 'Today',    icon: Clock,         count: todayServices.length   },
    { key: 'week'    as Tab, label: 'This Week', icon: Wrench,        count: weekServices.length    },
    { key: 'overdue' as Tab, label: 'Overdue',   icon: AlertTriangle, count: overdueServices.length },
    { key: 'done'    as Tab, label: 'Done',      icon: CheckCircle2,  count: doneServices.length    },
  ]

  // Group services by address for the list
  const groupByBuilding = (items: Service[]) => {
    const map = new Map<string, Service[]>()
    for (const s of items) {
      const key = s.customer?.address?.trim() || `__solo__${s.id}`
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(s)
    }
    return Array.from(map.entries())
  }

  return (
    <div className="px-4 md:px-6 pt-3 space-y-3 pb-8">

      {/* Round status banner */}
      {generating && (
        <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3">
          <RefreshCw size={15} className="text-teal-600 animate-spin" />
          <p className="text-sm text-teal-700">Generating service round...</p>
        </div>
      )}
      {currentRound && roundStats && (
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <BarChart2 size={15} className="text-teal-600" />
              <p className="text-sm font-semibold text-slate-700">
                {new Date(currentRound.round_date).toLocaleString('en', { month: 'long', year: 'numeric' })} Round
              </p>
            </div>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
              currentRound.status === 'Active' ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-500'
            }`}>{currentRound.status}</span>
          </div>
          <div className="flex gap-4">
            <div>
              <p className="text-xl font-bold text-teal-600">{roundStats.done}</p>
              <p className="text-xs text-slate-400">Completed</p>
            </div>
            <div>
              <p className="text-xl font-bold text-slate-700">{roundStats.pending}</p>
              <p className="text-xs text-slate-400">Pending</p>
            </div>
            <div>
              <p className="text-xl font-bold text-slate-500">{roundStats.total}</p>
              <p className="text-xs text-slate-400">Total</p>
            </div>
          </div>
          {roundStats.total > 0 && (
            <div className="mt-3 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-500 rounded-full transition-all"
                style={{ width: `${(roundStats.done / roundStats.total) * 100}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Location filter */}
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

      {/* Tabs */}
      <div className="grid grid-cols-4 bg-white rounded-2xl p-1 gap-1">
        {tabConfig.map(({ key, label, count, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex flex-col items-center py-2 rounded-xl text-xs font-medium transition-colors gap-0.5 ${
              activeTab === key ? 'bg-teal-600 text-white' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Icon size={14} />
            <span>{label}</span>
            <span className={`text-[10px] font-bold ${activeTab === key ? 'opacity-80' : 'text-slate-400'}`}>{count}</span>
          </button>
        ))}
      </div>

      {/* Service cards */}
      {isLoading ? (
        <div className="space-y-2 animate-pulse">
          {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-24" />)}
        </div>
      ) : tabData[activeTab].length === 0 ? (
        <EmptyState
          icon={activeTab === 'done' ? CheckCircle2 : Wrench}
          title={
            activeTab === 'today' ? 'No services today' :
            activeTab === 'week' ? 'No services this week' :
            activeTab === 'overdue' ? 'No overdue services' : 'No completed services'
          }
        />
      ) : (
        <div className="space-y-3">
          {groupByBuilding(tabData[activeTab]).map(([buildingKey, stops]) => {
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
                    .map(service => (
                      <div key={service.id} className="bg-white rounded-xl p-4 border border-slate-100">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              {service.stop_order != null && (
                                <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
                                  #{service.stop_order > 0 ? service.stop_order : 'C'}
                                </span>
                              )}
                              <p className="font-semibold text-slate-900 text-sm truncate">
                                {service.customer?.name ?? 'Unknown'}
                              </p>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">{service.customer?.area}</p>
                            <p className="text-xs text-slate-600 mt-1">
                              {service.service_type} · {formatDate(service.scheduled_date)}
                            </p>
                            {service.technician && (
                              <p className="text-xs text-slate-400 mt-0.5">Tech: {service.technician.name}</p>
                            )}
                          </div>
                          <Badge variant={service.status === 'Completed' ? 'completed' : activeTab === 'overdue' ? 'open' : 'pending'}>
                            {service.status}
                          </Badge>
                        </div>
                        {service.status === 'Pending' && (
                          <button
                            onClick={() => setConfirmId(service.id)}
                            className="w-full mt-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold hover:bg-teal-100"
                          >
                            ✓ Mark as Completed
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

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
    </div>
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
