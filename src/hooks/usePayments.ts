import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Payment, PaymentFormData } from '@/types'

const QUERY_KEY = 'payments'

// All payments for a specific month — joined with customer + their installations
// (monthly_rent and installation_date are now per-machine, not on the customers row)
export const useMonthlyPayments = (monthYear: string) => {
  return useQuery({
    queryKey: [QUERY_KEY, 'month', monthYear],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          customer:customers(
            id, name, phone, whatsapp_number, status, deleted_at,
            installs:customer_installations(monthly_rent, installation_date, status, end_date, area)
          )
        `)
        .eq('month_year', monthYear)
        .order('created_at', { ascending: false })
      if (error) throw error

      return (data as any[])
        .filter(p => !p.customer?.deleted_at)
        .map(p => {
          if (!p.customer) return p as Payment
          const installs = (p.customer.installs ?? []) as Array<{
            monthly_rent: number; installation_date?: string; status: string; end_date?: string; area?: string
          }>
          const active = installs.filter(i => i.status === 'Active' && !i.end_date)
          const { installs: _, ...customerFields } = p.customer
          return {
            ...p,
            customer: {
              ...customerFields,
              area: active[0]?.area ?? installs[0]?.area ?? '',
              monthly_rent: active.reduce((s, i) => s + (i.monthly_rent ?? 0), 0) || 0,
              installation_date: installs.map(i => i.installation_date).filter(Boolean).sort()[0],
            },
          } as Payment
        })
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

type MonthPayments = import('@/types').Payment[]
type CustomerPayments = import('@/types').Payment[]

function makeStub(customerId: string, monthYear: string, patch: Partial<import('@/types').Payment> & { status: import('@/types').PaymentStatus }): import('@/types').Payment {
  return {
    id: `optimistic-${customerId}-${monthYear}`,
    customer_id: customerId,
    month_year: monthYear,
    amount: patch.amount ?? 0,
    payment_method: patch.payment_method ?? 'Cash',
    payment_date: patch.payment_date ?? monthYear + '-01',
    status: patch.status,
    created_at: new Date().toISOString(),
  } as import('@/types').Payment
}

// Patch the monthly payments list (PaymentList page)
function patchMonthCache(
  qc: ReturnType<typeof useQueryClient>,
  monthYear: string,
  customerId: string,
  patch: Partial<import('@/types').Payment> & { status: import('@/types').PaymentStatus },
) {
  qc.setQueryData<MonthPayments>([QUERY_KEY, 'month', monthYear], old => {
    if (!old) return old
    const exists = old.some(p => p.customer_id === customerId)
    if (exists) return old.map(p => p.customer_id === customerId ? { ...p, ...patch } : p)
    return [...old, makeStub(customerId, monthYear, patch)]
  })
}

// Patch the per-customer payments list (CustomerDetail profile page)
function patchCustomerCache(
  qc: ReturnType<typeof useQueryClient>,
  customerId: string,
  monthYear: string,
  patch: Partial<import('@/types').Payment> & { status: import('@/types').PaymentStatus },
) {
  qc.setQueryData<CustomerPayments>([QUERY_KEY, 'customer', customerId], old => {
    if (!old) return old
    const exists = old.some(p => p.month_year === monthYear)
    if (exists) return old.map(p => p.month_year === monthYear ? { ...p, ...patch } : p)
    return [...old, makeStub(customerId, monthYear, patch)]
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
    onMutate: async ({ customerId, monthYear, amount, paymentMethod = 'Cash' }) => {
      const patch = { status: 'Paid' as const, amount, payment_method: paymentMethod, payment_date: new Date().toISOString().split('T')[0] }
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
      const monthSnap    = qc.getQueryData<MonthPayments>([QUERY_KEY, 'month', monthYear])
      const customerSnap = qc.getQueryData<CustomerPayments>([QUERY_KEY, 'customer', customerId])
      patchMonthCache(qc, monthYear, customerId, patch)
      patchCustomerCache(qc, customerId, monthYear, patch)
      return { monthSnap, customerSnap }
    },
    onError: (_e, { monthYear, customerId }, ctx) => {
      if (ctx?.monthSnap)    qc.setQueryData([QUERY_KEY, 'month', monthYear], ctx.monthSnap)
      if (ctx?.customerSnap) qc.setQueryData([QUERY_KEY, 'customer', customerId], ctx.customerSnap)
    },
    onSettled: (_v, _e, { monthYear, customerId }) => {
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
    onMutate: async ({ customerId, monthYear, amount, paymentMethod = 'Cash' }) => {
      const patch = { status: 'Partial' as const, amount, payment_method: paymentMethod, payment_date: new Date().toISOString().split('T')[0] }
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
      const monthSnap    = qc.getQueryData<MonthPayments>([QUERY_KEY, 'month', monthYear])
      const customerSnap = qc.getQueryData<CustomerPayments>([QUERY_KEY, 'customer', customerId])
      patchMonthCache(qc, monthYear, customerId, patch)
      patchCustomerCache(qc, customerId, monthYear, patch)
      return { monthSnap, customerSnap }
    },
    onError: (_e, { monthYear, customerId }, ctx) => {
      if (ctx?.monthSnap)    qc.setQueryData([QUERY_KEY, 'month', monthYear], ctx.monthSnap)
      if (ctx?.customerSnap) qc.setQueryData([QUERY_KEY, 'customer', customerId], ctx.customerSnap)
    },
    onSettled: (_v, _e, { monthYear, customerId }) => {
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
    onMutate: async ({ customerId, monthYear }) => {
      const patch = { status: 'Unpaid' as const }
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
      await qc.cancelQueries({ queryKey: [QUERY_KEY, 'customer', customerId] })
      const monthSnap    = qc.getQueryData<MonthPayments>([QUERY_KEY, 'month', monthYear])
      const customerSnap = qc.getQueryData<CustomerPayments>([QUERY_KEY, 'customer', customerId])
      patchMonthCache(qc, monthYear, customerId, patch)
      patchCustomerCache(qc, customerId, monthYear, patch)
      return { monthSnap, customerSnap }
    },
    onError: (_e, { monthYear, customerId }, ctx) => {
      if (ctx?.monthSnap)    qc.setQueryData([QUERY_KEY, 'month', monthYear], ctx.monthSnap)
      if (ctx?.customerSnap) qc.setQueryData([QUERY_KEY, 'customer', customerId], ctx.customerSnap)
    },
    onSettled: (_v, _e, { monthYear, customerId }) => {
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

// All Paid month_years in 2026 for a given list of customers — used to build
// multi-month reminders without hitting the network at click time.
// Paginated to bypass PostgREST's 1000-row cap.
export const usePaidHistory2026 = (customerIds: string[]) =>
  useQuery({
    queryKey: [QUERY_KEY, 'paid-history-2026', customerIds.slice().sort().join(',')],
    queryFn: async () => {
      if (customerIds.length === 0) return [] as { customer_id: string; month_year: string }[]
      const all: { customer_id: string; month_year: string }[] = []
      const size = 1000
      let from = 0
      while (true) {
        const { data, error } = await supabase
          .from('payments')
          .select('customer_id, month_year')
          .in('customer_id', customerIds)
          .like('month_year', '2026-%')
          .eq('status', 'Paid')
          .order('id')
          .range(from, from + size - 1)
        if (error) throw error
        all.push(...(data ?? []))
        if (!data || data.length < size) break
        from += size
      }
      return all
    },
    enabled: customerIds.length > 0,
    staleTime: 1000 * 60 * 5,
  })

// Mark reminder sent for a customer in a month.
// Unpaid customers may have no payment record yet — in that case we insert a stub
// so we have somewhere to store reminder_sent_at.
export const useMarkReminderSent = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customerId,
      monthYear,
      amount,
    }: {
      customerId: string
      monthYear: string
      amount: number
    }) => {
      const now = new Date().toISOString()

      // Try updating an existing record first
      const { data, error: updateErr } = await supabase
        .from('payments')
        .update({ reminder_sent_at: now })
        .eq('customer_id', customerId)
        .eq('month_year', monthYear)
        .select('id')
      if (updateErr) throw updateErr

      // No existing record — create a stub so reminder_sent_at has a home
      if (!data || data.length === 0) {
        const { error: insertErr } = await supabase
          .from('payments')
          .insert({
            customer_id: customerId,
            month_year: monthYear,
            amount,
            payment_method: 'Cash',
            payment_date: now.split('T')[0],
            status: 'Unpaid',
            reminder_sent_at: now,
          })
        if (insertErr) throw insertErr
      }
    },
    onSuccess: (_v, { monthYear }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
    },
  })
}

// Mark thanks sent for a single payment
export const useMarkThanksSent = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ customerId, monthYear }: { customerId: string; monthYear: string }) => {
      const { error } = await supabase
        .from('payments')
        .update({ thanks_sent_at: new Date().toISOString() })
        .eq('customer_id', customerId)
        .eq('month_year', monthYear)
      if (error) throw error
    },
    onSuccess: (_v, { monthYear }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
    },
  })
}

// Mark thanks sent for all Paid payments in a month (bulk "Thank All")
export const useMarkAllThanksSent = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ monthYear }: { monthYear: string }) => {
      const { error } = await supabase
        .from('payments')
        .update({ thanks_sent_at: new Date().toISOString() })
        .eq('month_year', monthYear)
        .eq('status', 'Paid')
      if (error) throw error
    },
    onSuccess: (_v, { monthYear }) => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, 'month', monthYear] })
    },
  })
}
