import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Machine, MachineStatus } from '@/types'

const QUERY_KEY = 'machines'

export const useMachines = () =>
  useQuery({
    queryKey: [QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('machines')
        .select('*')
        .order('ro_serial_number', { ascending: true })
      if (error) throw error
      return data as Machine[]
    },
  })

export const useUpdateMachine = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status?: MachineStatus; notes?: string }) => {
      const update: Partial<Machine> = { updated_at: new Date().toISOString() }
      if (status !== undefined) update.status = status
      if (notes !== undefined) update.notes = notes
      const { error } = await supabase.from('machines').update(update).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useAddMachine = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ ro_serial_number, status = 'In Stock', notes }: { ro_serial_number: string; status?: MachineStatus; notes?: string }) => {
      const { error } = await supabase.from('machines').insert({ ro_serial_number, status, notes })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useDeleteMachine = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('machines').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

/** All customer installations for a machine, ordered oldest first */
export const useMachineCustomerHistory = (serialNumber: string) =>
  useQuery({
    queryKey: ['machine-customer-history', serialNumber],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_installations')
        .select('id, installation_date, end_date, status, customer:customers(id, name, deleted_at)')
        .eq('ro_serial_number', serialNumber)
        .order('installation_date', { ascending: true, nullsFirst: false })
      if (error) throw error
      return (data ?? []) as any[]
    },
    enabled: !!serialNumber,
    staleTime: 1000 * 60 * 5,
  })

/**
 * All services ever performed on a machine (by serial number), across all customers.
 * Two-step: find all installation IDs for this serial, then fetch services.
 */
export const useMachineServiceHistory = (serialNumber: string) =>
  useQuery({
    queryKey: ['machine-history', serialNumber],
    queryFn: async () => {
      if (!serialNumber) return []

      const { data: installs, error: instErr } = await supabase
        .from('customer_installations')
        .select('id')
        .eq('ro_serial_number', serialNumber)
      if (instErr) throw instErr
      if (!installs?.length) return []

      const { data, error } = await supabase
        .from('services')
        .select(`
          id, service_type, service_category, status, scheduled_date, completed_date,
          tds_before, tds_after, parts_used, notes,
          customer:customers(id, name),
          technician:technicians(id, name)
        `)
        .in('installation_id', installs.map(i => i.id))
        .order('scheduled_date', { ascending: false })
      if (error) throw error
      return (data ?? []) as any[]
    },
    enabled: !!serialNumber,
    staleTime: 1000 * 60 * 5,
  })
