import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Technician } from '@/types'

const QUERY_KEY = 'technicians'

export const useTechnicians = () => {
  return useQuery({
    queryKey: [QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('technicians')
        .select('*')
        .order('name')
      if (error) throw error
      return data as Technician[]
    },
  })
}

export const useAddTechnician = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      name, phone, username, password,
    }: { name: string; phone?: string; username: string; password: string }) => {
      const email = username.includes('@') ? username : `${username}@fairdeal.tech`

      // 1. Create auth account
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, role: 'technician' } },
      })
      if (authError) throw authError
      if (!authData.user) throw new Error('Failed to create user account')

      // 2. Update profile role (trigger creates it as technician by default, just set full_name)
      await supabase
        .from('profiles')
        .update({ full_name: name, role: 'technician', phone })
        .eq('id', authData.user.id)

      // 3. Create technician record
      const { error: techError } = await supabase.from('technicians').insert({
        profile_id: authData.user.id,
        name,
        phone: phone ?? null,
        email,
      })
      if (techError) throw techError
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useUpdateTechnician = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name, phone }: { id: string; name: string; phone?: string }) => {
      const { error } = await supabase
        .from('technicians')
        .update({ name, phone: phone ?? null })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useDeleteTechnician = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('technicians').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
