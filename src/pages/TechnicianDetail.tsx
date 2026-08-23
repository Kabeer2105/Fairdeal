import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Wrench, MapPin, CheckCircle2, Clock, Calendar, Droplets, Package } from 'lucide-react'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/formatters'
import type { Service } from '@/types'

type Tab = 'pending' | 'done'

// Only fetches new-system services (those with a service_category set)
const useTechnicianNewServices = (technicianId: string) =>
  useQuery({
    queryKey: ['services', 'tech-new', technicianId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(`
          id, customer_id, technician_id, service_type, service_category,
          scheduled_date, completed_date, status, notes, parts_used,
          tds_before, tds_after, machine_photo_url, created_at,
          customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)),
          installation:customer_installations(id, ro_serial_number)
        `)
        .eq('technician_id', technicianId)
        .not('service_category', 'is', null)
        .order('scheduled_date', { ascending: false })
      if (error) throw error
      // flatten area/address from customer_installations
      return ((data ?? []) as any[]).map((s: any) => {
        if (!s.customer) return s
        const installs = s.customer.installs ?? []
        const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
        const primary = active[0] ?? installs[0]
        const { installs: _, ...cf } = s.customer
        return { ...s, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
      }) as unknown as Service[]
    },
    enabled: !!technicianId,
    staleTime: 1000 * 60 * 2,
  })

const TechnicianDetail = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: technicians = [] } = useTechnicians()
  const { data: services = [], isLoading } = useTechnicianNewServices(id ?? '')
  const [tab, setTab] = useState<Tab>('pending')

  const tech = technicians.find(t => t.id === id)

  const { pending, done, thisMonth } = useMemo(() => {
    const now = new Date()
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    return {
      pending: services.filter(s => s.status === 'Pending'),
      done: services.filter(s => s.status === 'Completed'),
      thisMonth: services.filter(s => s.status === 'Completed' && s.completed_date?.startsWith(monthKey)).length,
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

  const categoryIcon = (svc: Service) =>
    svc.service_category === 'candle_filter'
      ? <Droplets size={15} className={svc.status === 'Completed' ? 'text-teal-600' : 'text-blue-400'} />
      : <Wrench size={15} className={svc.status === 'Completed' ? 'text-teal-600' : 'text-slate-500'} />

  return (
    <AppShell>
      <PageHeader
        title={tech?.name ?? 'Technician'}
        subtitle={tech?.service_types?.length ? tech.service_types.map(t => t === 'complaints' ? 'Troubleshooting' : 'Candle Filter').join(' · ') : 'No service type set'}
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

        {/* Areas */}
        {(tech?.primary_areas?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tech!.primary_areas.map(a => (
              <span key={a} className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{a}</span>
            ))}
          </div>
        )}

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
            title={tab === 'pending' ? 'Nothing assigned yet' : 'No completed services yet'}
            description={tab === 'pending' ? 'Jobs assigned on the schedule will appear here' : undefined}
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
                    {categoryIcon(s)}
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
                    {(s.installation as any)?.ro_serial_number && (
                      <p className="text-xs text-slate-400 mt-0.5">{(s.installation as any).ro_serial_number}</p>
                    )}
                    {s.customer?.address && (
                      <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                        <MapPin size={10} className="shrink-0" />
                        <span className="truncate">{s.customer.address}</span>
                      </p>
                    )}
                    {/* TDS report */}
                    {s.status === 'Completed' && (s.tds_before != null || s.tds_after != null) && (
                      <p className="text-xs text-teal-600 mt-0.5 flex items-center gap-1">
                        <Droplets size={10} className="shrink-0" />
                        TDS: {s.tds_before ?? '–'} → {s.tds_after ?? '–'} ppm
                      </p>
                    )}
                    {/* Parts used */}
                    {s.status === 'Completed' && s.parts_used?.length > 0 && (
                      <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1 truncate">
                        <Package size={10} className="shrink-0" />
                        <span className="truncate">{(s.parts_used as any[]).map((p: any) => `${p.name} ×${p.quantity}`).join(', ')}</span>
                      </p>
                    )}
                    {/* Notes */}
                    {s.notes && (
                      <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{s.notes}</p>
                    )}
                    {/* Machine photo */}
                    {s.machine_photo_url && (
                      <a href={s.machine_photo_url} target="_blank" rel="noopener noreferrer" className="block mt-1">
                        <img src={s.machine_photo_url} alt="Machine" className="w-full max-h-28 object-cover rounded-lg" />
                      </a>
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
