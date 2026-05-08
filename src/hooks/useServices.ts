import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Service, ServiceFormData } from '@/types'

const QUERY_KEY = 'services'

export const useServices = (technicianId?: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, { technicianId }],
    queryFn: async () => {
      let query = supabase
        .from('services')
        .select('*, customer:customers(id, name, area, phone, address, deleted_at), technician:technicians(id, name)')
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })

      if (technicianId) query = query.eq('technician_id', technicianId)

      const { data, error } = await query
      if (error) throw error
      return (data as Service[]).filter(s => !s.customer?.deleted_at)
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
        .select('*, customer:customers(id, name, area, phone, address, deleted_at), technician:technicians(id, name)')
        .eq('technician_id', technicianId!)
        .eq('scheduled_date', today)
        .not('batch_id', 'is', null)
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as Service[]).filter(s => !s.customer?.deleted_at)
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
        .select('*, customer:customers(id, name, area, phone, address, deleted_at), technician:technicians(id, name)')
        .eq('technician_id', technicianId!)
        .gte('scheduled_date', start)
        .lte('scheduled_date', end)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as Service[]).filter(s => !s.customer?.deleted_at)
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
        .select('*, customer:customers(id, name, area, phone, address, deleted_at), technician:technicians(id, name)')
        .gte('scheduled_date', start)
        .lte('scheduled_date', end)
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })
      if (error) throw error
      return (data as Service[]).filter(s => !s.customer?.deleted_at)
    },
  })
}

export const useCustomerServices = (customerId: string) => {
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
      // DB trigger auto-updates customers.next_service_date = today + 3 months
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
