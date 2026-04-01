import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Wrench, CheckCircle2, Clock, AlertTriangle } from 'lucide-react'
import { useServices, useCompleteService } from '@/hooks/useServices'
import { useAuth } from '@/context/AuthContext'
import { useTechnicians } from '@/hooks/useTechnicians'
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

const ServiceList = () => {
  const navigate = useNavigate()
  const { isAdmin, profile } = useAuth()
  const { data: technicians = [] } = useTechnicians()

  // Admin sees all; technician sees only their own
  const myTechRecord = technicians.find(t => t.profile_id === profile?.id)
  const { data: services = [], isLoading } = useServices(isAdmin ? undefined : myTechRecord?.id)
  const completeService = useCompleteService()

  const [activeTab, setActiveTab] = useState<Tab>('today')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [locationFilter, setLocationFilter] = useState('All')

  const uniqueAreas = ['All', ...Array.from(new Set(services.map(s => s.customer?.area).filter(Boolean) as string[]))]

  const pending = services.filter(s => s.status === 'Pending')
  const filtered = (locationFilter === 'All' ? pending : pending.filter(s => s.customer?.area === locationFilter))

  const todayServices  = filtered.filter(s => s.scheduled_date === today)
  const weekServices   = filtered.filter(s => s.scheduled_date > today && s.scheduled_date <= weekEnd)
  const overdueServices = filtered.filter(s => s.scheduled_date < today)
  const doneServices   = (locationFilter === 'All'
    ? services
    : services.filter(s => s.customer?.area === locationFilter)
  ).filter(s => s.status === 'Completed')

  const tabData: Record<Tab, Service[]> = {
    today:   todayServices,
    week:    weekServices,
    overdue: overdueServices,
    done:    doneServices,
  }

  const tabConfig = [
    { key: 'today'   as Tab, label: 'Today',     icon: Clock,          count: todayServices.length    },
    { key: 'week'    as Tab, label: 'This Week',  icon: Wrench,         count: weekServices.length     },
    { key: 'overdue' as Tab, label: 'Overdue',    icon: AlertTriangle,  count: overdueServices.length  },
    { key: 'done'    as Tab, label: 'Done',       icon: CheckCircle2,   count: doneServices.length     },
  ]

  return (
    <AppShell>
      <PageHeader
        title="Services"
        subtitle={`${pending.length} pending`}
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

      <div className="px-4 md:px-6 pt-3 space-y-3 pb-8">
        {/* Location filter — admin only */}
        {isAdmin && uniqueAreas.length > 1 && (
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
              <span className={`text-[10px] font-bold ${activeTab === key ? 'opacity-80' : 'text-slate-400'}`}>
                {count}
              </span>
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
              activeTab === 'today' ? 'No services due today' :
              activeTab === 'week' ? 'No services this week' :
              activeTab === 'overdue' ? 'No overdue services' :
              'No completed services'
            }
          />
        ) : (
          <div className="space-y-2">
            {tabData[activeTab].map(service => (
              <div key={service.id} className="bg-white rounded-xl p-4 border border-slate-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 text-sm truncate">
                      {service.customer?.name ?? 'Unknown'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">{service.customer?.area}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {service.service_type} · {formatDate(service.scheduled_date)}
                    </p>
                    {service.technician && (
                      <p className="text-xs text-slate-400 mt-0.5">Tech: {service.technician.name}</p>
                    )}
                    {service.tasks.length > 0 && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        Tasks: {service.tasks.join(', ')}
                      </p>
                    )}
                  </div>
                  <Badge variant={service.status === 'Completed' ? 'completed' : activeTab === 'overdue' ? 'open' : 'pending'}>
                    {service.status}
                  </Badge>
                </div>

                {/* Complete button — show for pending services */}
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
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Mark Service Completed"
        message="This will mark the service as done and automatically schedule the next service in 3 months."
        confirmLabel="Mark Completed"
        onConfirm={() => {
          if (confirmId) completeService.mutate({ id: confirmId })
          setConfirmId(null)
        }}
        onCancel={() => setConfirmId(null)}
      />
    </AppShell>
  )
}

export default ServiceList
