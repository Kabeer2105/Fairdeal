import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types'

const QUERY_KEY = 'admins'

export const useAdmins = () => {
  return useQuery({
    queryKey: [QUERY_KEY],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'admin')
        .order('created_at')
      if (error) throw error
      return data as Profile[]
    },
  })
}

export const useUpdateAdmin = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, full_name }: { id: string; full_name: string }) => {
      const { error } = await supabase.from('profiles').update({ full_name }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useAddAdmin = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      name, username, password,
    }: { name: string; username: string; password: string }) => {
      const email = username.includes('@') ? username : `${username}@fairdeal.tech`

      // 1. Create auth account
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, role: 'admin' } },
      })
      if (authError) throw authError
      if (!authData.user) throw new Error('Failed to create user account')

      // 2. Set profile role to admin
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ full_name: name, role: 'admin' })
        .eq('id', authData.user.id)
      if (profileError) throw profileError
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
