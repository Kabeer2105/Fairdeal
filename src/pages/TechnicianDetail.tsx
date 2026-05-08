import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Wrench, MapPin, CheckCircle2, Clock, Calendar } from 'lucide-react'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useServices } from '@/hooks/useServices'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/formatters'
import type { Service } from '@/types'

type Tab = 'pending' | 'done'

const TechnicianDetail = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: technicians = [] } = useTechnicians()
  const { data: services = [], isLoading } = useServices(id)
  const [tab, setTab] = useState<Tab>('pending')

  const tech = technicians.find(t => t.id === id)

  const { pending, done, thisMonth, total } = useMemo(() => {
    const now = new Date()
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    return {
      pending: services.filter(s => s.status === 'Pending'),
      done: services.filter(s => s.status === 'Completed'),
      thisMonth: services.filter(s => s.status === 'Completed' && s.completed_date?.startsWith(monthKey)).length,
      total: services.length,
    }
  }, [services])

  if (!tech && !isLoading) {
    return (
      <AppShell>
        <PageHeader title="Technician" backTo="/technicians" />
        <div className="p-6">
          <EmptyState icon={Wrench} title="Not found" description="This technician may have been removed." />
        </div>
      </AppShell>
    )
  }

  const list: Service[] = tab === 'pending' ? pending : done

  return (
    <AppShell>
      <PageHeader
        title={tech?.name ?? 'Technician'}
        subtitle={`${total} total service${total === 1 ? '' : 's'}`}
        backTo="/technicians"
      />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-3">
        {/* Stat cards */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white rounded-xl p-3 border border-slate-100">
            <p className="text-xs text-slate-500">Pending</p>
            <p className="text-xl font-bold text-slate-800 mt-0.5">{pending.length}</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-slate-100">
            <p className="text-xs text-slate-500">Completed</p>
            <p className="text-xl font-bold text-teal-600 mt-0.5">{done.length}</p>
          </div>
          <div className="bg-white rounded-xl p-3 border border-slate-100">
            <p className="text-xs text-slate-500">This Month</p>
            <p className="text-xl font-bold text-slate-800 mt-0.5">{thisMonth}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex bg-white rounded-2xl p-1 gap-1">
          <button
            onClick={() => setTab('pending')}
            className={`flex-1 py-2 rounded-xl text-xs font-medium transition-colors ${
              tab === 'pending' ? 'bg-teal-600 text-white' : 'text-slate-500'
            }`}
          >
            Pending ({pending.length})
          </button>
          <button
            onClick={() => setTab('done')}
            className={`flex-1 py-2 rounded-xl text-xs font-medium transition-colors ${
              tab === 'done' ? 'bg-teal-600 text-white' : 'text-slate-500'
            }`}
          >
            Completed ({done.length})
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map(i => <div key={i} className="bg-white rounded-xl h-20" />)}
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            icon={tab === 'pending' ? Clock : CheckCircle2}
            title={tab === 'pending' ? 'Nothing pending' : 'No completed services yet'}
          />
        ) : (
          <div className="space-y-2">
            {list.map(s => (
              <button
                key={s.id}
                onClick={() => navigate(`/customers/${s.customer_id}`)}
                className="w-full bg-white rounded-xl p-4 border border-slate-100 text-left hover:border-teal-200 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    s.status === 'Completed' ? 'bg-teal-100' : 'bg-slate-100'
                  }`}>
                    <Wrench size={15} className={s.status === 'Completed' ? 'text-teal-600' : 'text-slate-500'} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 text-sm truncate">
                      {s.customer?.name ?? 'Unknown'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                      <Calendar size={10} className="shrink-0" />
                      {s.status === 'Completed' && s.completed_date
                        ? `Done ${formatDate(s.completed_date)}`
                        : `Scheduled ${formatDate(s.scheduled_date)}`}
                    </p>
                    {s.customer?.address && (
                      <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                        <MapPin size={10} className="shrink-0" />
                        <span className="truncate">{s.customer.address}</span>
                      </p>
                    )}
                  </div>
                  <Badge variant={s.status === 'Completed' ? 'paid' : 'pending'}>
                    {s.status}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}

export default TechnicianDetail
