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
