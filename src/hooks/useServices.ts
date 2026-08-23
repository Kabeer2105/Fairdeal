import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Service, ServiceFormData } from '@/types'

const QUERY_KEY = 'services'

const CUSTOMER_JOIN = 'customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date))'

function transformService(raw: any): Service {
  if (!raw.customer) return raw as Service
  const installs = raw.customer.installs ?? []
  const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
  const primary = active[0] ?? installs[0]
  const { installs: _, ...cf } = raw.customer
  return { ...raw, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } } as Service
}

export const useServices = (technicianId?: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, { technicianId }],
    queryFn: async () => {
      let query = supabase
        .from('services')
        .select(`*, ${CUSTOMER_JOIN}, technician:technicians(id, name)`)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })

      if (technicianId) query = query.eq('technician_id', technicianId)

      const { data, error } = await query
      if (error) throw error
      return (data as any[]).map(transformService).filter(s => !s.customer?.deleted_at)
    },
  })
}

export const useTodaySchedule = (technicianId?: string) => {
  const today = new Date().toISOString().split('T')[0]
  return useQuery({
    queryKey: [QUERY_KEY, 'today', technicianId],
    enabled: !!technicianId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(`*, ${CUSTOMER_JOIN}, technician:technicians(id, name)`)
        .eq('technician_id', technicianId!)
        .eq('scheduled_date', today)
        .not('batch_id', 'is', null)
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as any[]).map(transformService).filter(s => !s.customer?.deleted_at)
    },
  })
}

export const useServicesByMonthForTech = (monthYear: string, technicianId?: string) => {
  const [year, month] = monthYear.split('-').map(Number)
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  return useQuery({
    queryKey: [QUERY_KEY, 'month-tech', monthYear, technicianId],
    enabled: !!technicianId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(`*, ${CUSTOMER_JOIN}, technician:technicians(id, name)`)
        .eq('technician_id', technicianId!)
        .gte('scheduled_date', start)
        .lte('scheduled_date', end)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as any[]).map(transformService).filter(s => !s.customer?.deleted_at)
    },
  })
}

export const useServicesByMonth = (monthYear: string) => {
  // monthYear = 'YYYY-MM'
  const [year, month] = monthYear.split('-').map(Number)
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  return useQuery({
    queryKey: [QUERY_KEY, 'month', monthYear],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(`*, ${CUSTOMER_JOIN}, technician:technicians(id, name)`)
        .gte('scheduled_date', start)
        .lte('scheduled_date', end)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as any[]).map(transformService).filter(s => !s.customer?.deleted_at)
    },
  })
}

export const useCustomerServices = (customerId: string) => {
  const qc = useQueryClient()
  return useQuery({
    queryKey: [QUERY_KEY, 'customer', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select('*, technician:technicians(id, name)')
        .eq('customer_id', customerId)
        .order('scheduled_date', { ascending: false })
      if (error) throw error
      return data as Service[]
    },
    enabled: !!customerId,
    // Seed instantly from the already-prefetched global services cache.
    // initialDataUpdatedAt tells TanStack Query when this data was fetched so
    // it knows whether a background refresh is needed (based on staleTime).
    initialData: () => {
      const all = qc.getQueryData<Service[]>([QUERY_KEY, { technicianId: undefined }])
      return all?.filter(s => s.customer_id === customerId)
    },
    initialDataUpdatedAt: () =>
      qc.getQueryState([QUERY_KEY, { technicianId: undefined }])?.dataUpdatedAt,
  })
}

export const useAddService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: ServiceFormData) => {
      const { error } = await supabase.from('services').insert(data)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

// Pull the technician's earliest future pending stop into today. Used when a
// technician finishes their day early and wants to start on tomorrow's work
// immediately. The stop's scheduled_date is moved to today; tomorrow now has
// one fewer pending stop.
export const usePullNextStop = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ technicianId }: { technicianId: string }) => {
      const today = new Date().toISOString().split('T')[0]

      const { data: next, error: findError } = await supabase
        .from('services')
        .select('id, stop_order, scheduled_date')
        .eq('technician_id', technicianId)
        .eq('status', 'Pending')
        .not('batch_id', 'is', null)
        .gt('scheduled_date', today)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (findError) throw findError
      if (!next) return null

      // New stop_order = max stop_order among today's stops for this tech + 1
      const { data: todayStops } = await supabase
        .from('services')
        .select('stop_order')
        .eq('technician_id', technicianId)
        .eq('scheduled_date', today)
        .order('stop_order', { ascending: false })
        .limit(1)
      const nextStopOrder = ((todayStops?.[0]?.stop_order ?? 0) as number) + 1

      const { error: updateError } = await supabase
        .from('services')
        .update({ scheduled_date: today, stop_order: nextStopOrder })
        .eq('id', next.id)
      if (updateError) throw updateError
      return next
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
    },
  })
}

export const useCompleteService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes?: string }) => {
      const { error } = await supabase
        .from('services')
        .update({
          status: 'Completed',
          completed_date: new Date().toISOString().split('T')[0],
          notes: notes ?? null,
        })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export const useUpdateService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<ServiceFormData> }) => {
      const { error } = await supabase.from('services').update(data).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useDeleteService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('services').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

// ── Candle filter service CRUD ────────────────────────────────────────────────

export const useCustomerCandleServices = (customerId: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'candle', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select('*, technician:technicians(id, name)')
        .eq('customer_id', customerId)
        .eq('service_category', 'candle_filter')
        .eq('status', 'Completed')
        .order('completed_date', { ascending: false })
      if (error) throw error
      return data as any[]
    },
    enabled: !!customerId,
  })

export const useAddCandleService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      customer_id: string
      installation_id: string
      completed_date: string
      technician_id?: string | null
      parts_used: string[]
      notes?: string | null
    }) => {
      const { error } = await supabase.from('services').insert({
        customer_id: payload.customer_id,
        installation_id: payload.installation_id,
        service_type: 'Filter Replacement',
        service_category: 'candle_filter',
        status: 'Completed',
        scheduled_date: payload.completed_date,
        completed_date: payload.completed_date,
        tasks: ['Candle filter change'],
        technician_id: payload.technician_id || null,
        parts_used: payload.parts_used,
        notes: payload.notes || null,
      })
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'candle', vars.customer_id] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', vars.customer_id] })
    },
  })
}

export const useUpdateCandleService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, customer_id: _cid, data }: {
      id: string
      customer_id: string
      data: {
        installation_id: string
        completed_date: string
        technician_id?: string | null
        parts_used: string[]
        notes?: string | null
      }
    }) => {
      const { error } = await supabase.from('services').update({
        installation_id: data.installation_id,
        scheduled_date: data.completed_date,
        completed_date: data.completed_date,
        technician_id: data.technician_id || null,
        parts_used: data.parts_used,
        notes: data.notes || null,
      }).eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'candle', vars.customer_id] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', vars.customer_id] })
    },
  })
}

export const useDeleteCandleService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string; customer_id: string }) => {
      const { error } = await supabase.from('services').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'candle', vars.customer_id] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', vars.customer_id] })
    },
  })
}
