import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { RoModel } from '@/types'

export const useRoModels = () =>
  useQuery({
    queryKey: ['ro_models'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ro_models')
        .select('*')
        .order('name')
      if (error) throw error
      return data as RoModel[]
    },
  })

export const useAddRoModel = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await supabase
        .from('ro_models')
        .insert({ name })
        .select()
        .single()
      if (error) throw error
      return data as RoModel
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ro_models'] }),
  })
}

export const useUpdateRoModel = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('ro_models')
        .update({ name })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ro_models'] }),
  })
}

export const useDeleteRoModel = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ro_models').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ro_models'] }),
  })
}
