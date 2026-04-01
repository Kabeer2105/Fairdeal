import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { InventoryItem } from '@/types'

const QUERY_KEY = 'inventory'

export const useInventory = () => {
  return useQuery({
    queryKey: [QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('inventory')
        .select('*')
        .order('name')
      if (error) throw error
      return data as InventoryItem[]
    },
  })
}

export const useUpdateInventoryItem = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: { id: string; name?: string; quantity?: number; minimum_stock?: number }) => {
      const { error } = await supabase.from('inventory').update(fields).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useAddInventoryItem = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, quantity, minimum_stock }: { name: string; quantity: number; minimum_stock: number }) => {
      const { error } = await supabase.from('inventory').insert({ name, quantity, minimum_stock })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useDeleteInventoryItem = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('inventory').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
