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
      const email = nameToAuthEmail(name)
      // Use an Edge Function so the auth user is created server-side via
      // admin.createUser() — this does NOT touch the browser session, so the
      // admin stays logged in.
      const { data, error } = await supabase.functions.invoke('create-technician', {
        body: { name, email, password },
      })
      if (error) throw new Error(error.message ?? 'Failed to create technician')
      if (data && (data as any).error) throw new Error((data as any).error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}

export const useUpdateTechnician = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      name,
      primary_areas,
      service_types,
    }: {
      id: string
      name: string
      primary_areas?: string[]
      service_types?: string[]
    }) => {
      const { error } = await supabase
        .from('technicians')
        .update({ name, ...(primary_areas !== undefined && { primary_areas }), ...(service_types !== undefined && { service_types }) })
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
      const { data, error } = await supabase.functions.invoke('delete-technician', {
        body: { technician_id: id },
      })
      if (error) throw new Error(error.message ?? 'Failed to delete technician')
      if (data && (data as any).error) throw new Error((data as any).error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [QUERY_KEY] }),
  })
}
