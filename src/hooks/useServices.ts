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
        .select('*, customer:customers(id, name, area, phone, address), technician:technicians(id, name)')
        .order('scheduled_date', { ascending: true })
        .order('stop_order', { ascending: true })

      if (technicianId) query = query.eq('technician_id', technicianId)

      const { data, error } = await query
      if (error) throw error
      return data as Service[]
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
        .select('*, customer:customers(id, name, area, phone, address), technician:technicians(id, name)')
        .eq('technician_id', technicianId!)
        .eq('scheduled_date', today)
        .not('batch_id', 'is', null)
        .order('stop_order', { ascending: true })
      if (error) throw error
      return data as Service[]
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
