import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { CustomerInstallation } from '@/types'

export const useAllInstallations = () =>
  useQuery({
    queryKey: ['installations', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_installations')
        .select('ro_serial_number, customer_id, customer:customers(id, name, deleted_at)')
      if (error) throw error
      return (data as any[]).filter(i => !i.customer?.deleted_at) as Array<{
        ro_serial_number: string
        customer_id: string
        customer: { id: string; name: string }
      }>
    },
  })

export const useInstallations = (customerId: string) =>
  useQuery({
    queryKey: ['installations', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_installations')
        .select('*, ro_model:ro_models(id, name)')
        .eq('customer_id', customerId)
        .order('created_at')
      if (error) throw error
      return data as CustomerInstallation[]
    },
    enabled: !!customerId,
  })

export const useAddInstallation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: Omit<CustomerInstallation, 'id' | 'created_at' | 'ro_model'>) => {
      const { data, error } = await supabase
        .from('customer_installations')
        .insert(payload)
        .select()
        .single()
      if (error) throw error
      return data as CustomerInstallation
    },
    onSuccess: (_, vars) =>
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] }),
  })
}

export const useUpdateInstallation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, customer_id: _cid, data }: { id: string; customer_id: string; data: Partial<CustomerInstallation> }) => {
      const { error } = await supabase
        .from('customer_installations')
        .update(data)
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) =>
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] }),
  })
}

export const useDeleteInstallation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, customer_id: _cid }: { id: string; customer_id: string }) => {
      const { error } = await supabase
        .from('customer_installations')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) =>
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] }),
  })
}
