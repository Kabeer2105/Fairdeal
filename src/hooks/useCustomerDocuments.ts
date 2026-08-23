import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface CustomerDocument {
  id: string
  customer_id: string
  doc_type: string
  url: string
  created_at: string
}

export const DOC_TYPES = [
  'NIDA Card',
  'Passport',
  'TIN Certificate',
  'Driving License',
  'Company Registration',
  'Birth Certificate',
  'Voter ID',
  'Residence Permit',
  'Work Permit',
  'Other',
]

export const useCustomerDocuments = (customerId: string) =>
  useQuery({
    queryKey: ['customer_documents', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .eq('customer_id', customerId)
        .order('created_at')
      if (error) throw error
      return data as CustomerDocument[]
    },
    enabled: !!customerId,
  })

export const useAddCustomerDocument = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ customer_id, doc_type, url }: { customer_id: string; doc_type: string; url: string }) => {
      const { error } = await supabase
        .from('customer_documents')
        .insert({ customer_id, doc_type, url })
      if (error) throw error
    },
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: ['customer_documents', vars.customer_id] }),
  })
}

export const useDeleteCustomerDocument = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, customer_id: _cid }: { id: string; customer_id: string }) => {
      const { error } = await supabase.from('customer_documents').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: ['customer_documents', vars.customer_id] }),
  })
}
