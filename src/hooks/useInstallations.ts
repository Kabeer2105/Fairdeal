import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { CustomerInstallation } from '@/types'

// All ACTIVE installations (no end_date) joined with customer — used by Machines page
export const useAllInstallations = () =>
  useQuery({
    queryKey: ['installations', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_installations')
        .select('ro_serial_number, customer_id, customer:customers(id, name, deleted_at)')
        .is('end_date', null)
      if (error) throw error
      return (data as any[]).filter(i => !i.customer?.deleted_at) as Array<{
        ro_serial_number: string
        customer_id: string
        customer: { id: string; name: string }
      }>
    },
  })

// All installations for a customer (active + historical)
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
      // Create machine if it doesn't exist, or mark existing one as Rented
      if (payload.ro_serial_number) {
        await supabase
          .from('machines')
          .upsert(
            { ro_serial_number: payload.ro_serial_number, status: 'Rented' },
            { onConflict: 'ro_serial_number' }
          )
      }
      return data as CustomerInstallation
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] })
      qc.invalidateQueries({ queryKey: ['installations', 'all'] })
      qc.invalidateQueries({ queryKey: ['machines'] })
      // Trigger updates customers.monthly_rent and customers.installation_date
      qc.invalidateQueries({ queryKey: ['customers'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
    },
  })
}

// End a specific installation (machine returned) — sets end_date + machine → In Stock
export const useEndInstallation = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, customer_id: _cid, ro_serial_number }: { id: string; customer_id: string; ro_serial_number: string }) => {
      const today = new Date().toISOString().split('T')[0]
      const { error } = await supabase
        .from('customer_installations')
        .update({ end_date: today })
        .eq('id', id)
      if (error) throw error
      await supabase
        .from('machines')
        .update({ status: 'In Stock' })
        .eq('ro_serial_number', ro_serial_number)
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] })
      qc.invalidateQueries({ queryKey: ['installations', 'all'] })
      qc.invalidateQueries({ queryKey: ['machines'] })
      qc.invalidateQueries({ queryKey: ['customers'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
    },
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
      // Create machine if serial is new or didn't exist yet
      if (data.ro_serial_number) {
        await supabase
          .from('machines')
          .upsert(
            { ro_serial_number: data.ro_serial_number, status: 'Rented' },
            { onConflict: 'ro_serial_number', ignoreDuplicates: true }
          )
      }
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] })
      qc.invalidateQueries({ queryKey: ['installations', 'all'] })
      qc.invalidateQueries({ queryKey: ['installations', 'filter-status'] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
      qc.invalidateQueries({ queryKey: ['machines'] })
      qc.invalidateQueries({ queryKey: ['customers'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
    },
  })
}

/** Fetch all active customers with their current filter interval (if set).
 *  Two-step: customers first (always works), intervals second (may not exist if migration pending). */
export const useCustomersFilterStatus = () =>
  useQuery({
    queryKey: ['installations', 'filter-status'],
    queryFn: async () => {
      // 1. Fetch all active customers with their primary area from installations
      const { data: custData, error: custErr } = await supabase
        .from('customers')
        .select('id, name, deleted_at, status, installs:customer_installations(area, status, end_date)')
        .is('deleted_at', null)
        .eq('status', 'Active')
        .order('name')
      if (custErr) throw custErr

      const customers = (custData as any[]).map((c: any) => {
        const installs = c.installs ?? []
        const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
        const primary = active[0] ?? installs[0]
        return { id: c.id, name: c.name, area: primary?.area ?? '', interval: null as number | null }
      })

      // 2. Try to fetch filter intervals — gracefully skip if column doesn't exist yet
      try {
        const { data: intData } = await supabase
          .from('customer_installations')
          .select('customer_id, filter_interval_days')
          .is('end_date', null)
          .not('filter_interval_days', 'is', null)
        if (intData) {
          const intervalMap = new Map<string, number>()
          for (const row of intData as any[]) {
            if (!intervalMap.has(row.customer_id)) intervalMap.set(row.customer_id, row.filter_interval_days)
          }
          for (const c of customers) c.interval = intervalMap.get(c.id) ?? null
        }
      } catch { /* filter_interval_days column may not exist yet — just show no interval */ }

      return customers
    },
    staleTime: 1000 * 60 * 2,
  })

/** Set filter_interval_days on all active installations for the given customer IDs */
export const useBulkSetFilterInterval = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ customerIds, interval }: { customerIds: string[]; interval: number }) => {
      if (customerIds.length === 0) return
      const { error } = await supabase
        .from('customer_installations')
        .update({ filter_interval_days: interval })
        .in('customer_id', customerIds)
        .is('end_date', null)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['installations', 'filter-status'] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
    },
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
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['installations', vars.customer_id] })
      qc.invalidateQueries({ queryKey: ['customers'] })
      qc.invalidateQueries({ queryKey: ['payments'] })
    },
  })
}
