import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { geocodeAddress } from '@/lib/geocode'
import type { Customer, CustomerFormData } from '@/types'

const QUERY_KEY = 'customers'

// Columns to select from customer_installations when embedding in a customer query.
// ro_model joins the model name so we can set customer.ro_model as a string.
const INSTALL_SELECT =
  'customer_installations(area, address, monthly_rent, installation_date, ro_serial_number, ro_model_id, status, end_date, latitude, longitude, ro_model:ro_models(id, name))'

// All customer columns that still live on the customers table.
const CUSTOMER_COLS =
  'id, name, phone, whatsapp_number, additional_phones, ' +
  'nida_number, passport_number, permit_number, driving_license_number, ' +
  'voter_id_number, tin_number, nida_card_url, passport_copy_url, ' +
  'status, created_at, updated_at, deleted_at'

type RawInstall = {
  area?: string; address?: string; monthly_rent: number
  installation_date?: string; ro_serial_number?: string; ro_model_id?: string
  status: string; end_date?: string; latitude?: number; longitude?: number
  ro_model?: { id: string; name: string }
}

// Transform a raw DB row (with embedded installations) into a Customer object.
// All location/machine/rent fields are derived from customer_installations.
function transformCustomer(raw: any): Customer {
  const installs = (raw.customer_installations ?? []) as RawInstall[]
  const active = installs.filter(i => i.status === 'Active' && !i.end_date)
  const primary = active[0] ?? installs[0] // first active, or first historical
  const { customer_installations: _, ...fields } = raw

  return {
    ...fields,
    area:              primary?.area ?? '',
    address:           primary?.address,
    monthly_rent:      active.reduce((s, i) => s + (i.monthly_rent ?? 0), 0) || 0,
    installation_date: installs.map(i => i.installation_date).filter(Boolean).sort()[0],
    ro_serial_number:  primary?.ro_serial_number,
    ro_model:          primary?.ro_model?.name,
    latitude:          primary?.latitude ?? null,
    longitude:         primary?.longitude ?? null,
  } as Customer
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

export const useCustomers = (includeDeleted = false) => {
  return useQuery({
    queryKey: [QUERY_KEY, { includeDeleted }],
    queryFn: async () => {
      let query = supabase
        .from('customers')
        .select(`${CUSTOMER_COLS}, ${INSTALL_SELECT}`)
        .order('name')

      if (!includeDeleted) query = query.is('deleted_at', null)

      const { data, error } = await query
      if (error) throw error
      return (data as any[]).map(transformCustomer)
    },
  })
}

export const useCustomer = (id: string) => {
  const qc = useQueryClient()
  return useQuery({
    queryKey: [QUERY_KEY, id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select(`${CUSTOMER_COLS}, ${INSTALL_SELECT}`)
        .eq('id', id)
        .single()
      if (error) throw error
      return transformCustomer(data)
    },
    enabled: !!id,
    // Seed from the already-cached customer list so the profile renders instantly.
    // initialDataUpdatedAt tells TanStack Query when the list was last fetched —
    // if it's within staleTime the background refetch is skipped entirely.
    initialData: () => {
      const list = qc.getQueryData<Customer[]>([QUERY_KEY, { includeDeleted: false }])
      return list?.find(c => c.id === id)
    },
    initialDataUpdatedAt: () =>
      qc.getQueryState([QUERY_KEY, { includeDeleted: false }])?.dataUpdatedAt,
  })
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export const useAddCustomer = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: CustomerFormData): Promise<Customer> => {
      const { data: result, error } = await supabase
        .from('customers')
        .insert(data)
        .select(CUSTOMER_COLS)
        .single()
      if (error) throw error
      // Return a minimal Customer — installations will be created by the caller (CustomerAdd)
      return { ...(result as object), area: '', monthly_rent: 0 } as Customer
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

// Update lat/lng on all active installations for this customer.
// Used by the map-pin picker in CustomerAdd and CustomerDetail.
export const useUpdateCustomerLocation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, lat, lng }: { id: string; lat: number; lng: number }) => {
      const { error } = await supabase
        .from('customer_installations')
        .update({ latitude: lat, longitude: lng })
        .eq('customer_id', id)
        .eq('status', 'Active')
        .is('end_date', null)
      if (error) throw error
    },
    onSuccess: (_v, { id }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, id] })
      qc.invalidateQueries({ queryKey: ['installations', id] })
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
    },
    onSuccess: (_v, { id }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, id] })
      qc.invalidateQueries({ queryKey: ['installations', id] })
      qc.invalidateQueries({ queryKey: ['payments'] })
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

// Re-export geocodeAddress so callers (CustomerAdd) can use it without importing from lib directly.
export { geocodeAddress }
