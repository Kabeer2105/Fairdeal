import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { supabase } from '@/lib/supabase'
import { currentMonthYear } from '@/lib/formatters'

const CACHE_KEY = 'fairdeal-cache'

// Fires all core admin queries in the background immediately after login.
// Wave 1 (priority): customers, payments, services, complaints, inventory, technicians,
//   today/tomorrow schedule, complaints queue, installations, documents.
// Wave 2 (secondary): fires after Wave 1 settles — locations, ro_models, machines, sales.
// Technician queries are small enough that they don't need pre-warming.
export const DataPrefetcher = () => {
  const { isAdmin, session, profile } = useAuth()
  const qc = useQueryClient()
  const done = useRef(false)
  const prevUserId = useRef<string | null>(null)

  // When the logged-in user changes (account switch), wipe all cached data so the
  // new user never sees the previous user's data. Also resets done so the prefetcher
  // runs fresh for the new session.
  useEffect(() => {
    const currentUserId = session?.user?.id ?? null
    if (currentUserId === prevUserId.current) return
    // User changed (or logged out)
    if (prevUserId.current !== null) {
      // Coming from a real session — clear in-memory cache and localStorage
      qc.clear()
      try { localStorage.removeItem(CACHE_KEY) } catch {}
    }
    prevUserId.current = currentUserId
    done.current = false
  }, [session?.user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Wait until profile is resolved so isAdmin is meaningful.
    // Only run once per session.
    if (!session || !profile || done.current) return
    done.current = true

    if (!isAdmin) return

    const month = currentMonthYear()

    // ── Wave 1 ── Priority queries, all in parallel ────────────────────────────
    const wave1: Promise<unknown>[] = []

    wave1.push(qc.prefetchQuery({
      queryKey: ['customers', { includeDeleted: false }],
      queryFn: async () => {
        const CUSTOMER_COLS = 'id, name, phone, whatsapp_number, additional_phones, nida_number, passport_number, permit_number, driving_license_number, voter_id_number, tin_number, nida_card_url, passport_copy_url, status, created_at, updated_at, deleted_at'
        const INSTALL_SELECT = 'customer_installations(area, address, monthly_rent, installation_date, ro_serial_number, ro_model_id, status, end_date, latitude, longitude, ro_model:ro_models(id, name))'
        const { data, error } = await supabase
          .from('customers')
          .select(`${CUSTOMER_COLS}, ${INSTALL_SELECT}`)
          .is('deleted_at', null)
          .order('name')
        if (error) throw error
        return (data as any[]).map((raw: any) => {
          const installs = (raw.customer_installations ?? []) as any[]
          const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
          const primary = active[0] ?? installs[0]
          const { customer_installations: _, ...fields } = raw
          return {
            ...fields,
            area: primary?.area ?? '',
            address: primary?.address,
            monthly_rent: active.reduce((s: number, i: any) => s + (i.monthly_rent ?? 0), 0) || 0,
            installation_date: installs.map((i: any) => i.installation_date).filter(Boolean).sort()[0],
            ro_serial_number: primary?.ro_serial_number,
            ro_model: primary?.ro_model?.name,
            latitude: primary?.latitude ?? null,
            longitude: primary?.longitude ?? null,
          }
        })
      },
    }))

    wave1.push(qc.prefetchQuery({
      queryKey: ['payments', 'month', month],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('payments')
          .select('*, customer:customers(id, name, phone, whatsapp_number, status, deleted_at, installs:customer_installations(monthly_rent, installation_date, status, end_date, area))')
          .eq('month_year', month)
          .order('created_at', { ascending: false })
        if (error) throw error
        return (data as any[])
          .filter((p: any) => !p.customer?.deleted_at)
          .map((p: any) => {
            if (!p.customer) return p
            const installs = p.customer.installs ?? []
            const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
            const { installs: _, ...cf } = p.customer
            return {
              ...p,
              customer: {
                ...cf,
                area: active[0]?.area ?? installs[0]?.area ?? '',
                monthly_rent: active.reduce((s: number, i: any) => s + (i.monthly_rent ?? 0), 0) || 0,
                installation_date: installs.map((i: any) => i.installation_date).filter(Boolean).sort()[0],
              },
            }
          })
      },
    }))

    wave1.push(qc.prefetchQuery({
      queryKey: ['services', { technicianId: undefined }],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('services')
          .select('*, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)), technician:technicians(id, name)')
          .order('scheduled_date', { ascending: true })
          .order('stop_order', { ascending: true })
        if (error) throw error
        return (data as any[])
          .filter((s: any) => !s.customer?.deleted_at)
          .map((s: any) => {
            if (!s.customer) return s
            const installs = s.customer.installs ?? []
            const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
            const primary = active[0] ?? installs[0]
            const { installs: _, ...cf } = s.customer
            return { ...s, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
          })
      },
    }))

    wave1.push(qc.prefetchQuery({
      queryKey: ['complaints'],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('complaints')
          .select('*, customer:customers(id, name, deleted_at, installs:customer_installations(area, status, end_date)), technician:technicians(id, name)')
          .order('created_at', { ascending: false })
        if (error) throw error
        return (data as any[]).map((raw: any) => {
          if (!raw.customer) return raw
          const installs = raw.customer.installs ?? []
          const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
          const primary = active[0] ?? installs[0]
          const { installs: _, ...cf } = raw.customer
          return { ...raw, customer: { ...cf, area: primary?.area ?? '' } }
        })
      },
    }))

    wave1.push(qc.prefetchQuery({
      queryKey: ['inventory'],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('inventory')
          .select('*')
          .order('name')
        if (error) throw error
        return data
      },
    }))

    wave1.push(qc.prefetchQuery({
      queryKey: ['technicians'],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('technicians')
          .select('*')
          .order('name')
        if (error) throw error
        return data
      },
    }))

    // Pre-warm today + tomorrow schedule so Services page is instant on first open
    const SCHED_SELECT = `id, customer_id, technician_id, service_type, service_category, installation_id, complaint_id, tasks, scheduled_date, scheduled_time, completed_date, status, locked, started_at, completed_at, parts_used, notes, stop_order, created_at, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)), technician:technicians(id, name), installation:customer_installations(id, ro_serial_number, address, area)`
    const today = new Date().toISOString().split('T')[0]
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0]

    for (const date of [today, tomorrow]) {
      for (const cat of ['troubleshooting', 'candle_filter'] as const) {
        wave1.push(qc.prefetchQuery({
          queryKey: ['schedule', date, cat],
          queryFn: async () => {
            const { data, error } = await supabase
              .from('services')
              .select(SCHED_SELECT)
              .eq('scheduled_date', date)
              .eq('service_category', cat)
              .not('technician_id', 'is', null)
              .order('scheduled_time', { ascending: true, nullsFirst: false })
            if (error) throw error
            return ((data ?? []) as any[]).map((s: any) => {
              if (!s.customer) return s
              const installs = s.customer.installs ?? []
              const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
              const primary = active[0] ?? installs[0]
              const { installs: _, ...cf } = s.customer
              return { ...s, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
            })
          },
          staleTime: 1000 * 60 * 5,
        }))
      }
    }

    // Pre-warm complaints queue
    wave1.push(qc.prefetchQuery({
      queryKey: ['complaints', 'queue'],
      queryFn: async () => {
        const { data, error } = await supabase
          .from('complaints')
          .select('*, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date))')
          .eq('status', 'Open')
          .order('created_at', { ascending: true })
        if (error) throw error
        return (data as any[])
          .filter((c: any) => !c.customer?.deleted_at)
          .map((c: any) => {
            if (!c.customer) return c
            const installs = c.customer.installs ?? []
            const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
            const primary = active[0] ?? installs[0]
            const { installs: _, ...cf } = c.customer
            return { ...c, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
          })
          .sort((a: any, b: any) => (b.priority ? 1 : 0) - (a.priority ? 1 : 0))
      },
      staleTime: 1000 * 60 * 5,
    }))

    // Fetch all installations — populates Machines-page 'all' cache and per-customer caches
    wave1.push((async () => {
      const { data, error } = await supabase
        .from('customer_installations')
        .select('*, ro_model:ro_models(id, name), customer:customers(id, name, deleted_at)')
        .order('created_at')
      if (error) return
      const all = (data as any[]).filter((i: any) => !i.customer?.deleted_at)

      qc.setQueryData(['installations', 'all'], all.map((i: any) => ({
        ro_serial_number: i.ro_serial_number,
        customer_id: i.customer_id,
        customer: i.customer ? { id: i.customer.id, name: i.customer.name } : undefined,
      })))

      const byCustomer = new Map<string, any[]>()
      for (const inst of all) {
        if (!byCustomer.has(inst.customer_id)) byCustomer.set(inst.customer_id, [])
        byCustomer.get(inst.customer_id)!.push(inst)
      }
      for (const [customerId, installs] of byCustomer) {
        qc.setQueryData(['installations', customerId], installs)
      }
    })())

    // Fetch all customer documents — populates per-customer caches so Docs tab is instant
    wave1.push((async () => {
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .order('created_at')
      if (error) return
      const byCustomer = new Map<string, any[]>()
      for (const doc of data as any[]) {
        if (!byCustomer.has(doc.customer_id)) byCustomer.set(doc.customer_id, [])
        byCustomer.get(doc.customer_id)!.push(doc)
      }
      for (const [customerId, docs] of byCustomer) {
        qc.setQueryData(['customer_documents', customerId], docs)
      }
    })())

    // ── Wave 2 ── Secondary queries, fire after Wave 1 settles ─────────────────
    void Promise.allSettled(wave1).then(() => {
      void qc.prefetchQuery({
        queryKey: ['locations'],
        queryFn: async () => {
          const { data, error } = await supabase.from('locations').select('*').order('name')
          if (error) throw error
          return data
        },
      })

      void qc.prefetchQuery({
        queryKey: ['ro_models'],
        queryFn: async () => {
          const { data, error } = await supabase.from('ro_models').select('*').order('name')
          if (error) throw error
          return data
        },
      })

      void qc.prefetchQuery({
        queryKey: ['machines'],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('machines')
            .select('*')
            .order('ro_serial_number', { ascending: true })
          if (error) throw error
          return data
        },
      })

      void qc.prefetchQuery({
        queryKey: ['sales'],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('sales')
            .select('*')
            .order('sale_date', { ascending: false })
          if (error) throw error
          return data
        },
      })
    })
  }, [session, profile]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep all connected devices in sync via Supabase Realtime.
  // Any INSERT/UPDATE/DELETE on payments or customers triggers a cache invalidation
  // so the other laptop sees the change within ~1 second without refreshing.
  useEffect(() => {
    if (!session) return

    const channel = supabase
      .channel('realtime-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => {
        qc.invalidateQueries({ queryKey: ['payments'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, () => {
        qc.invalidateQueries({ queryKey: ['customers'] })
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [session]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
