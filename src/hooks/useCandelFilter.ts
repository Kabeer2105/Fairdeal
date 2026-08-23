import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Service } from '@/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toYYYYMM(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function firstOfMonth(yyyymm: string): string {
  return `${yyyymm}-01`
}

/** Add N days to a date string and return a Date (parsed as local midnight to avoid UTC offset issues) */
function addDays(dateStr: string, days: number): Date {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + days)
  return d
}

/** Format a Date to YYYY-MM-DD using local time (avoids UTC shift) */
function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ─── Queue query ──────────────────────────────────────────────────────────────

/**
 * Candle-filter queue: all pending (unassigned) candle-filter services.
 * Also auto-generates pending records for overdue/due installations.
 *
 * Due logic per installation:
 *   dueDate = (lastCompletedService.completed_date ?? installation_date) + filter_interval_days
 *   dueMonth = YYYY-MM of dueDate
 *   Show in queue if: dueMonth <= currentMonth AND no pending/assigned record exists for this cycle
 *   Overdue: today > dueDate  →  overdueDays = today - dueDate (in days)
 */
export const useCandelFilterQueue = (enabled = true) => {
  return useQuery({
    queryKey: ['candle-filter-queue'],
    enabled,
    queryFn: async () => {
      const today = new Date()
      const currentMonth = toYYYYMM(today)

      // 1. Fetch all active installations with filter_interval_days set
      const { data: installs, error: ie } = await supabase
        .from('customer_installations')
        .select('id, customer_id, ro_serial_number, filter_interval_days, installation_date, created_at, address, area, customer:customers(id, name, phone, deleted_at, status)')
        .is('end_date', null)
        .not('filter_interval_days', 'is', null)
      if (ie) throw ie

      const activeInstalls = (installs as any[])
        .filter(i => !i.customer?.deleted_at && i.customer?.status === 'Active')
        .map(i => ({
          ...i,
          // Use installation_date if available, otherwise fall back to when the record was created
          installation_date: i.installation_date ?? i.created_at?.split('T')[0],
        }))
        .filter(i => !!i.installation_date)

      // 2. Fetch last completed candle-filter service per installation
      const installIds = activeInstalls.map(i => i.id)
      if (installIds.length === 0) return []
      const installIdSet = new Set(installIds)

      // Fetch ALL completed candle-filter services — no .in() to avoid URL length limits
      // with hundreds of installation IDs. Filter client-side instead.
      const { data: lastServices, error: lse } = await supabase
        .from('services')
        .select('installation_id, completed_date')
        .eq('service_category', 'candle_filter')
        .eq('status', 'Completed')
        .order('completed_date', { ascending: false })
      if (lse) throw lse

      // Build map: installation_id → last completed_date (only for our active installations)
      const lastCompletedMap = new Map<string, string>()
      for (const s of (lastServices as any[])) {
        if (s.installation_id && installIdSet.has(s.installation_id) && !lastCompletedMap.has(s.installation_id)) {
          lastCompletedMap.set(s.installation_id, s.completed_date)
        }
      }

      // 3. Fetch existing pending/assigned candle-filter services — no .in() to avoid URL length limits.
      // Fetch all pending candle-filter services and filter client-side.
      const { data: existingPending, error: epe } = await supabase
        .from('services')
        .select('id, installation_id, scheduled_date, technician_id, status, customer_id, scheduled_time, locked, parts_used, notes, tasks, service_type, service_category, created_at, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)), technician:technicians(id, name), installation:customer_installations(id, ro_serial_number, address, area)')
        .eq('service_category', 'candle_filter')
        .eq('status', 'Pending')
      if (epe) throw epe

      const pendingMap = new Map<string, any>()
      for (const s of (existingPending as any[])) {
        // Only include pending records that belong to our active installations
        if (!s.installation_id || !installIdSet.has(s.installation_id)) continue
        // Flatten nested installs into customer.area/address
        if (s.customer?.installs) {
          const installs = s.customer.installs
          const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
          const primary = active[0] ?? installs[0]
          const { installs: _, ...cf } = s.customer
          s.customer = { ...cf, area: primary?.area ?? '', address: primary?.address }
        }
        pendingMap.set(s.installation_id, s)
      }

      // 4. For each installation, determine if a pending record needs to be created
      const toCreate: { installation_id: string; customer_id: string; due_date: string; scheduled_date: string }[] = []

      for (const inst of activeInstalls) {
        const lastDate = lastCompletedMap.get(inst.id) ?? inst.installation_date
        const dueDate = addDays(lastDate, inst.filter_interval_days)
        const dueMonth = toYYYYMM(dueDate)

        // Only create if due month is now or in the past AND no pending record exists
        if (dueMonth <= currentMonth && !pendingMap.has(inst.id)) {
          toCreate.push({
            installation_id: inst.id,
            customer_id: inst.customer_id,
            due_date: toLocalDateStr(dueDate),
            scheduled_date: firstOfMonth(dueMonth),
          })
        }
      }

      // 5. Insert missing pending records in batches of 50 (large single inserts can fail)
      //    INSERT and SELECT are kept separate — combined insert+select with nested joins
      //    is unreliable for large batches in PostgREST.
      if (toCreate.length > 0) {
        const BATCH = 50
        for (let i = 0; i < toCreate.length; i += BATCH) {
          const chunk = toCreate.slice(i, i + BATCH)
          const inserts = chunk.map(r => ({
            customer_id: r.customer_id,
            installation_id: r.installation_id,
            service_category: 'candle_filter',
            service_type: 'Filter Replacement',
            tasks: [],
            scheduled_date: r.scheduled_date,
            status: 'Pending',
            locked: false,
            parts_used: [],
          }))
          const { error: ce } = await supabase.from('services').insert(inserts)
          if (ce) throw ce
        }

        // Re-fetch newly created pending records — fetch all pending candle-filter services
        // and filter client-side (avoids URL length limits with many installation IDs)
        const newInstallIdSet = new Set(toCreate.map(r => r.installation_id))
        const { data: fresh, error: fpe } = await supabase
          .from('services')
          .select('id, installation_id, scheduled_date, technician_id, status, customer_id, scheduled_time, locked, parts_used, notes, tasks, service_type, service_category, created_at, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)), technician:technicians(id, name), installation:customer_installations(id, ro_serial_number, address, area)')
          .eq('service_category', 'candle_filter')
          .eq('status', 'Pending')
        if (fpe) throw fpe
        for (const s of (fresh as any[])) {
          if (!s.installation_id || !newInstallIdSet.has(s.installation_id)) continue
          if (s.customer?.installs) {
            const installs = s.customer.installs
            const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
            const primary = active[0] ?? installs[0]
            const { installs: _, ...cf } = s.customer
            s.customer = { ...cf, area: primary?.area ?? '', address: primary?.address }
          }
          pendingMap.set(s.installation_id, s)
        }
      }

      // 6. Build final queue: all pending records, annotated with overdue days
      const queue: (Service & { overdueDays: number; dueDate: string })[] = []

      for (const inst of activeInstalls) {
        const pending = pendingMap.get(inst.id)
        if (!pending) continue  // already assigned or completed this cycle

        const lastDate = lastCompletedMap.get(inst.id) ?? inst.installation_date
        const dueDate = addDays(lastDate, inst.filter_interval_days)
        const dueDateStr = toLocalDateStr(dueDate)
        const overdueDays = Math.max(0, Math.floor((today.getTime() - dueDate.getTime()) / 86400000))

        queue.push({
          ...(pending as Service),
          overdueDays,
          dueDate: dueDateStr,
          installation: pending.installation
            ? { ...pending.installation, filter_interval_days: inst.filter_interval_days }
            : pending.installation,
        })
      }

      // Sort: overdue first (most overdue at top), then by due date
      queue.sort((a, b) => b.overdueDays - a.overdueDays || a.dueDate.localeCompare(b.dueDate))
      return queue
    },
    staleTime: 1000 * 60 * 5,
    placeholderData: keepPreviousData,
  })
}

// ─── Mutations ────────────────────────────────────────────────────────────────

/** Complaints (unassigned open complaints, priority first).
 *  NOTE: area/address were removed from customers — join through installations. */
export const useComplaintsQueue = () =>
  useQuery({
    queryKey: ['complaints', 'queue'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('*, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date))')
        .eq('status', 'Open')
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data as any[])
        .filter(c => !c.customer?.deleted_at)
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
    placeholderData: keepPreviousData,
  })

/** Global map of complaintId → scheduledDate for all Pending assigned complaints.
 *  Used to hide future-assigned complaints from the queue and show past-assigned ones
 *  with an overdue badge. No longer date-scoped — covers all dates. */
export const useComplaintAssignedMap = () =>
  useQuery({
    queryKey: ['complaint-assigned-global'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select('complaint_id, scheduled_date')
        .not('complaint_id', 'is', null)
        .not('technician_id', 'is', null)
        .eq('status', 'Pending')
      if (error) throw error
      const map: Record<string, string> = {}
      for (const s of (data as any[])) {
        if (s.complaint_id && s.scheduled_date) {
          map[s.complaint_id] = s.scheduled_date
        }
      }
      return map
    },
    staleTime: 1000 * 60 * 2,
  })
