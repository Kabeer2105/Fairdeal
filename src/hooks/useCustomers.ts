import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { geocodeAddress } from '@/lib/geocode'
import type { Customer, CustomerFormData } from '@/types'

const QUERY_KEY = 'customers'

// ─── Fetch ────────────────────────────────────────────────────────────────────

export const useCustomers = (includeDeleted = false) => {
  return useQuery({
    queryKey: [QUERY_KEY, { includeDeleted }],
    queryFn: async () => {
      let query = supabase
        .from('customers')
        .select('*')
        .order('name')

      if (!includeDeleted) query = query.is('deleted_at', null)

      const { data, error } = await query
      if (error) throw error
      return data as Customer[]
    },
  })
}

export const useCustomer = (id: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('id', id)
        .single()
      if (error) throw error
      return data as Customer
    },
    enabled: !!id,
  })
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export const useAddCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: CustomerFormData) => {
      const { data: result, error } = await supabase
        .from('customers')
        .insert(data)
        .select()
        .single()
      if (error) throw error
      const customer = result as Customer
      // Silently geocode in background — don't block the form
      if (data.address && data.area) {
        geocodeAddress(data.address, data.area).then(coords => {
          if (coords) {
            supabase
              .from('customers')
              .update({ latitude: coords.lat, longitude: coords.lng })
              .eq('id', customer.id)
              .then(() => qc.invalidateQueries({ queryKey: [QUERY_KEY] }))
          }
        })
      }
      return customer
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useUpdateCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<CustomerFormData> }) => {
      const { error } = await supabase
        .from('customers')
        .update(data)
        .eq('id', id)
      if (error) throw error
      // Re-geocode if address or area changed
      if (data.address && data.area) {
        geocodeAddress(data.address, data.area).then(coords => {
          if (coords) {
            supabase
              .from('customers')
              .update({ latitude: coords.lat, longitude: coords.lng })
              .eq('id', id)
              .then(() => qc.invalidateQueries({ queryKey: [QUERY_KEY] }))
          }
        })
      }
    },
    onSuccess: (_v, { id }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, id] })
    },
  })
}

export const useSoftDeleteCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useRestoreCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useHardDeleteCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
