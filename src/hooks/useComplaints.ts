import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Complaint, ComplaintFormData } from '@/types'

const QUERY_KEY = 'complaints'

export const useComplaints = () => {
  return useQuery({
    queryKey: [QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('*, customer:customers(id, name, deleted_at, installs:customer_installations(area, status, end_date)), technician:technicians(id, name)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as any[]).map(raw => {
        if (!raw.customer) return raw as Complaint
        const installs = raw.customer.installs ?? []
        const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
        const primary = active[0] ?? installs[0]
        const { installs: _, ...cf } = raw.customer
        return { ...raw, customer: { ...cf, area: primary?.area ?? '' } } as Complaint
      })
    },
  })
}

export const useCustomerComplaints = (customerId: string) => {
  const qc = useQueryClient()
  return useQuery({
    queryKey: [QUERY_KEY, 'customer', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('*, technician:technicians(id, name)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Complaint[]
    },
    enabled: !!customerId,
    initialData: () => {
      const all = qc.getQueryData<Complaint[]>([QUERY_KEY])
      return all?.filter(c => c.customer_id === customerId)
    },
    initialDataUpdatedAt: () =>
      qc.getQueryState([QUERY_KEY])?.dataUpdatedAt,
  })
}

export const useAddComplaint = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: ComplaintFormData) => {
      const { error } = await supabase.from('complaints').insert(data)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useResolveComplaint = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('complaints')
        .update({ status: 'Resolved', resolved_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useDeleteComplaint = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('complaints').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
