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
        .select('*, customer:customers(id, name, area), technician:technicians(id, name)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as Complaint[]
    },
  })
}

export const useCustomerComplaints = (customerId: string) => {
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
