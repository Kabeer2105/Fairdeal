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

// Returns the new customer plus a `geocoded` flag — the form can use this to
// decide whether to open the manual map-pin picker.
export const useAddCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: CustomerFormData): Promise<{ customer: Customer; geocoded: boolean }> => {
      const { data: result, error } = await supabase
        .from('customers')
        .insert(data)
        .select()
        .single()
      if (error) throw error
      const customer = result as Customer

      let geocoded = false
      if (data.address && data.area) {
        try {
          const coords = await geocodeAddress(data.address, data.area)
          if (coords) {
            await supabase
              .from('customers')
              .update({ latitude: coords.lat, longitude: coords.lng })
              .eq('id', customer.id)
            customer.latitude = coords.lat
            customer.longitude = coords.lng
            geocoded = true
          }
        } catch {
          /* swallow — fall through and let the form open the map picker */
        }
      }
      return { customer, geocoded }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

// Update just lat/lng — used by the map-pin picker.
export const useUpdateCustomerLocation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, lat, lng }: { id: string; lat: number; lng: number }) => {
      const { error } = await supabase
        .from('customers')
        .update({ latitude: lat, longitude: lng })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: (_v, { id }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, id] })
    },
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
