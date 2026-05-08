import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { nameToAuthEmail } from '@/lib/formatters'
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
      name, password,
    }: { name: string; password: string }) => {
      // Technicians sign in with their name only. We derive a deterministic
      // synthetic email so Supabase Auth (which requires email or phone) has
      // something to bind to. The technician never sees this email.
      const email = nameToAuthEmail(name)

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, role: 'technician' } },
      })
      if (authError) {
        if (/already registered/i.test(authError.message)) {
          throw new Error('A technician with this name already exists. Use a different name (e.g. add a last initial).')
        }
        throw authError
      }
      if (!authData.user) throw new Error('Failed to create user account')

      await supabase
        .from('profiles')
        .update({ full_name: name, role: 'technician' })
        .eq('id', authData.user.id)

      const { error: techError } = await supabase.from('technicians').insert({
        profile_id: authData.user.id,
        name,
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
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('technicians')
        .update({ name })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

// Admin-only password reset. Calls the `reset-technician-password` Edge
// Function (must be deployed in Supabase) which runs with the service role
// and updates the technician's auth password without touching their data.
export const useResetTechnicianPassword = () => {
  return useMutation({
    mutationFn: async ({ technicianId, newPassword }: { technicianId: string; newPassword: string }) => {
      const { data, error } = await supabase.functions.invoke('reset-technician-password', {
        body: { technician_id: technicianId, new_password: newPassword },
      })
      if (error) throw new Error(error.message ?? 'Password reset failed')
      if (data && (data as any).error) throw new Error((data as any).error)
      return data
    },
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
