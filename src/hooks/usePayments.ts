import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Payment, PaymentFormData } from '@/types'

const QUERY_KEY = 'payments'

// All payments for a specific month — joined with customer name/phone/rent
export const useMonthlyPayments = (monthYear: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, 'month', monthYear],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('*, customer:customers(id, name, phone, whatsapp_number, monthly_rent, area, status, deleted_at, installation_date)')
        .eq('month_year', monthYear)
        .order('created_at', { ascending: false })
      if (error) throw error
      // Exclude payments for soft-deleted customers
      return (data as Payment[]).filter(p => !p.customer?.deleted_at)
    },
    enabled: !!monthYear,
  })
}

// Total revenue (Paid + Partial amounts) for a given year — for dashboard
// Uses a Postgres RPC to avoid PostgREST's 1000-row default fetch cap.
export const useYearlyRevenue = (year: number) => {
  return useQuery({
    queryKey: [QUERY_KEY, 'year', year],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yearly_revenue', { p_year: year })
      if (error) throw error
      return (data as number) ?? 0
    },
  })
}

// All payments for a specific customer (for detail page tabs)
export const useCustomerPayments = (customerId: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, 'customer', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('customer_id', customerId)
        .order('month_year', { ascending: false })
      if (error) throw error
      return data as Payment[]
    },
    enabled: !!customerId,
  })
}

// Mark a customer as paid for a month (upsert — creates record if none exists)
export const useMarkPaid = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customerId,
      monthYear,
      amount,
      paymentMethod = 'Cash',
    }: {
      customerId: string
      monthYear: string
      amount: number
      paymentMethod?: 'Cash' | 'Mobile Money'
    }) => {
      const { error } = await supabase.from('payments').upsert(
        {
          customer_id: customerId,
          month_year: monthYear,
          amount,
          payment_method: paymentMethod,
          payment_date: new Date().toISOString().split('T')[0],
          status: 'Paid',
        },
        { onConflict: 'customer_id,month_year' }
      )
      if (error) throw error
    },
    onSuccess: (_v, { monthYear, customerId }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
    },
  })
}

// Mark a partial payment for a month
export const useMarkPartial = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customerId,
      monthYear,
      amount,
      paymentMethod = 'Cash',
    }: {
      customerId: string
      monthYear: string
      amount: number
      paymentMethod?: 'Cash' | 'Mobile Money'
    }) => {
      const { error } = await supabase.from('payments').upsert(
        {
          customer_id: customerId,
          month_year: monthYear,
          amount,
          payment_method: paymentMethod,
          payment_date: new Date().toISOString().split('T')[0],
          status: 'Partial',
        },
        { onConflict: 'customer_id,month_year' }
      )
      if (error) throw error
    },
    onSuccess: (_v, { monthYear, customerId }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
    },
  })
}

// Mark a customer as unpaid for a month
export const useMarkUnpaid = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ customerId, monthYear }: { customerId: string; monthYear: string }) => {
      const { error } = await supabase
        .from('payments')
        .update({ status: 'Unpaid' })
        .eq('customer_id', customerId)
        .eq('month_year', monthYear)
      if (error) throw error
    },
    onSuccess: (_v, { monthYear, customerId }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
    },
  })
}

// Record a full payment (from the add payment form)
export const useAddPayment = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: PaymentFormData) => {
      const { error } = await supabase.from('payments').upsert(
        { ...data, status: 'Paid' },
        { onConflict: 'customer_id,month_year' }
      )
      if (error) throw error
    },
    onSuccess: (_v, data) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', data.month_year] })
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'customer', data.customer_id] })
    },
  })
}
