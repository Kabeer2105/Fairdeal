import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Service, ServiceCategory, ServicePart } from '@/types'

// area/address were dropped from customers — join through customer_installations instead
const SERVICE_SELECT = `
  id, customer_id, technician_id, service_type, service_category,
  installation_id, complaint_id, tasks, scheduled_date, scheduled_time,
  completed_date, status, locked, started_at, completed_at,
  parts_used, notes, stop_order, created_at,
  tds_before, tds_after, machine_photo_url,
  customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)),
  technician:technicians(id, name),
  installation:customer_installations(id, ro_serial_number, address, area)
`

const STALE_MS = 1000 * 60 * 5

function flattenServiceCustomer(s: any): any {
  if (!s.customer) return s
  const installs = s.customer.installs ?? []
  const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
  const primary = active[0] ?? installs[0]
  const { installs: _, ...cf } = s.customer
  return { ...s, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
}

async function fetchSchedule(date: string, category: ServiceCategory) {
  const { data, error } = await supabase
    .from('services')
    .select(SERVICE_SELECT)
    .eq('scheduled_date', date)
    .eq('service_category', category)
    .not('technician_id', 'is', null)
    .order('scheduled_time', { ascending: true, nullsFirst: false })
  if (error) throw error
  return ((data ?? []) as any[]).map(flattenServiceCustomer) as Service[]
}

// ─── Queries ──────────────────────────────────────────────────────────────────

/** All services scheduled for a specific date + category (admin: all technicians) */
export const useScheduledServices = (date: string, category: ServiceCategory) =>
  useQuery({
    queryKey: ['schedule', date, category],
    queryFn: () => fetchSchedule(date, category),
    enabled: !!date,
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
  })

/** Prefetch adjacent days so prev/next navigation is instant */
export const usePrefetchSchedule = () => {
  const qc = useQueryClient()
  return (date: string, category: ServiceCategory) => {
    qc.prefetchQuery({
      queryKey: ['schedule', date, category],
      queryFn: () => fetchSchedule(date, category),
      staleTime: STALE_MS,
    })
  }
}

/** Services scheduled for a specific technician on a date */
export const useTechnicianSchedule = (technicianId: string, date: string, category: ServiceCategory) =>
  useQuery({
    queryKey: ['schedule', date, category, technicianId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(SERVICE_SELECT)
        .eq('scheduled_date', date)
        .eq('service_category', category)
        .eq('technician_id', technicianId)
        .order('scheduled_time', { ascending: true, nullsFirst: false })
      if (error) throw error
      return ((data ?? []) as any[]).map(flattenServiceCustomer) as Service[]
    },
    enabled: !!technicianId && !!date,
  })

// ─── Mutations ────────────────────────────────────────────────────────────────

/** Assign a complaint (from queue) to a technician time slot — creates a service record */
export const useAssignComplaint = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      complaintId,
      customerId,
      technicianId,
      date,
      hour,
      locked = false,
    }: {
      complaintId: string
      customerId: string
      technicianId: string
      date: string
      hour: number
      locked?: boolean
    }) => {
      const { data, error } = await supabase
        .from('services')
        .insert({
          customer_id: customerId,
          complaint_id: complaintId,
          technician_id: technicianId,
          service_category: 'troubleshooting',
          service_type: 'Maintenance',
          tasks: [],
          scheduled_date: date,
          scheduled_time: hour,
          status: 'Pending',
          locked,
          parts_used: [],
        })
        .select('id')
        .single()
      if (error) throw error
      return data
    },
    onMutate: async ({ complaintId, date }) => {
      await qc.cancelQueries({ queryKey: ['complaint-assigned-global'] })
      const prev = qc.getQueryData<Record<string, string>>(['complaint-assigned-global']) ?? {}
      qc.setQueryData(['complaint-assigned-global'], { ...prev, [complaintId]: date })
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(['complaint-assigned-global'], ctx?.prev)
    },
    onSettled: (_d, _e, { date }) => {
      qc.invalidateQueries({ queryKey: ['schedule', date] })
      qc.invalidateQueries({ queryKey: ['complaints'] })
      qc.invalidateQueries({ queryKey: ['complaint-assigned-global'] })
    },
  })
}

/** Assign a pending candle-filter service to a technician slot */
export const useAssignCandelFilter = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      serviceId,
      technicianId,
      date,
      hour,
      locked = false,
    }: {
      serviceId: string
      technicianId: string
      date: string
      hour: number
      locked?: boolean
    }) => {
      const { error } = await supabase
        .from('services')
        .update({ technician_id: technicianId, scheduled_date: date, scheduled_time: hour, locked })
        .eq('id', serviceId)
      if (error) throw error
    },
    onMutate: async ({ serviceId }) => {
      await qc.cancelQueries({ queryKey: ['candle-filter-queue'] })
      const prev = qc.getQueryData<any[]>(['candle-filter-queue']) ?? []
      qc.setQueryData(['candle-filter-queue'], prev.filter((s: any) => s.id !== serviceId))
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(['candle-filter-queue'], ctx?.prev)
    },
    onSettled: (_d, _e, { date }) => {
      qc.invalidateQueries({ queryKey: ['schedule', date] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
    },
  })
}

/** Move a scheduled block to a different hour or technician (admin only) */
export const useMoveBlock = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      serviceId,
      technicianId,
      hour,
      date,
    }: {
      serviceId: string
      technicianId: string
      hour: number
      date: string
    }) => {
      const { error } = await supabase
        .from('services')
        .update({ technician_id: technicianId, scheduled_time: hour, scheduled_date: date })
        .eq('id', serviceId)
      if (error) throw error
    },
    onSuccess: (_d, { date }) => {
      qc.invalidateQueries({ queryKey: ['schedule', date] })
    },
  })
}

/** Unassign a block — removes technician + time, sends it back to queue */
export const useUnassignBlock = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ serviceId, isComplaintBased }: {
      serviceId: string
      isComplaintBased: boolean
      complaintId?: string
      date?: string
    }) => {
      if (isComplaintBased) {
        const { error } = await supabase.from('services').delete().eq('id', serviceId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('services')
          .update({ technician_id: null, scheduled_time: null })
          .eq('id', serviceId)
        if (error) throw error
      }
    },
    onMutate: async ({ complaintId, serviceId }) => {
      // Optimistically remove from global assigned map so complaint reappears in queue immediately
      if (complaintId) {
        await qc.cancelQueries({ queryKey: ['complaint-assigned-global'] })
        const prev = qc.getQueryData<Record<string, string>>(['complaint-assigned-global']) ?? {}
        const next = { ...prev }
        delete next[complaintId]
        qc.setQueryData(['complaint-assigned-global'], next)
      }
      // Optimistically remove from block schedule
      await qc.cancelQueries({ queryKey: ['schedule'] })
      const schedKeys = qc.getQueriesData<Service[]>({ queryKey: ['schedule'] })
      schedKeys.forEach(([key, data]) => {
        if (data) qc.setQueryData(key, data.filter((s: Service) => s.id !== serviceId))
      })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['schedule'] })
      qc.invalidateQueries({ queryKey: ['complaints'] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
      qc.invalidateQueries({ queryKey: ['complaint-assigned-global'] })
    },
  })
}

/** Toggle lock on a scheduled block (admin only) */
export const useToggleLock = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ serviceId, locked }: { serviceId: string; locked: boolean }) => {
      const { error } = await supabase.from('services').update({ locked }).eq('id', serviceId)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['schedule'] }) },
  })
}

/** Technician marks start of work */
export const useStartWork = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (serviceId: string) => {
      const { error } = await supabase
        .from('services')
        .update({ started_at: new Date().toISOString() })
        .eq('id', serviceId)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['schedule'] }) },
  })
}

/** Technician completes a job — marks resolved, records parts, decrements inventory */
export const useCompleteJob = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      serviceId,
      complaintId,
      parts,
      notes,
      installationId,
      tds_before,
      tds_after,
      machine_photo_url,
    }: {
      serviceId: string
      complaintId?: string
      parts: ServicePart[]
      notes: string
      installationId?: string
      tds_before?: number
      tds_after?: number
      machine_photo_url?: string
    }) => {
      const now = new Date().toISOString()
      const today = now.split('T')[0]

      // 1. Complete the service
      const { error: svcErr } = await supabase
        .from('services')
        .update({
          status: 'Completed',
          completed_date: today,
          completed_at: now,
          parts_used: parts,
          notes,
          tds_before: tds_before ?? null,
          tds_after: tds_after ?? null,
          machine_photo_url: machine_photo_url ?? null,
        })
        .eq('id', serviceId)
      if (svcErr) throw svcErr

      // 2. If linked to installation (candle filter), set installation's completed_date
      if (installationId) {
        // No direct update needed — next service date is computed from last service
      }

      // 3. Resolve complaint if linked
      if (complaintId) {
        const { error: cErr } = await supabase
          .from('complaints')
          .update({ status: 'Resolved', resolved_at: now })
          .eq('id', complaintId)
        if (cErr) throw cErr
      }

      // 4. Decrement inventory for each part used
      for (const part of parts) {
        const { data: item } = await supabase
          .from('inventory')
          .select('quantity')
          .eq('id', part.inventory_id)
          .single()
        if (item) {
          await supabase
            .from('inventory')
            .update({ quantity: Math.max(0, item.quantity - part.quantity) })
            .eq('id', part.inventory_id)
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schedule'] })
      qc.invalidateQueries({ queryKey: ['complaints'] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
      qc.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

/** Move all unstarted pending services from a past date to another date (carry-forward) */
export const useCarryForward = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ fromDate, toDate, category }: { fromDate: string; toDate: string; category: import('@/types').ServiceCategory }) => {
      const { error } = await supabase
        .from('services')
        .update({ scheduled_date: toDate })
        .eq('scheduled_date', fromDate)
        .eq('service_category', category)
        .eq('status', 'Pending')
        .is('started_at', null)
      if (error) throw error
    },
    onSuccess: (_d, { fromDate, toDate }) => {
      qc.invalidateQueries({ queryKey: ['schedule', fromDate] })
      qc.invalidateQueries({ queryKey: ['schedule', toDate] })
    },
  })
}

/** Add a service directly to the schedule (admin: full form with time slot) */
export const useAddScheduledService = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customer_id,
      service_type,
      service_category,
      scheduled_date,
      scheduled_time,
      technician_id,
      notes,
      tasks,
      // optional complaint fields
      complaint_type,
      complaint_description,
    }: {
      customer_id: string
      service_type: string
      service_category: import('@/types').ServiceCategory
      scheduled_date: string
      scheduled_time: number
      technician_id?: string
      notes?: string
      tasks?: string[]
      complaint_type?: string
      complaint_description?: string
    }) => {
      let complaint_id: string | undefined

      // Create complaint record if type is provided
      if (complaint_type) {
        const { data: complaint, error: cErr } = await supabase
          .from('complaints')
          .insert({
            customer_id,
            type: complaint_type,
            description: complaint_description ?? null,
            status: 'Open',
          })
          .select('id')
          .single()
        if (cErr) throw cErr
        complaint_id = complaint.id
      }

      const { error } = await supabase.from('services').insert({
        customer_id,
        service_type,
        service_category,
        scheduled_date,
        scheduled_time: technician_id ? scheduled_time : null,
        technician_id: technician_id ?? null,
        status: 'Pending',
        tasks: tasks ?? [],
        parts_used: [],
        notes: notes ?? null,
        complaint_id: complaint_id ?? null,
        locked: false,
      })
      if (error) throw error
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['schedule', vars.scheduled_date] })
      qc.invalidateQueries({ queryKey: ['complaints'] })
      qc.invalidateQueries({ queryKey: ['candle-filter-queue'] })
      qc.invalidateQueries({ queryKey: ['complaint-assigned-global'] })
    },
  })
}

// ─── Technician day areas ─────────────────────────────────────────────────────

/**
 * Reads and writes each technician's assigned area for a given day.
 * Persisted in Supabase so it's consistent across all devices.
 * One row per technician per date — automatically "resets" because a different date
 * returns a different (initially empty) result.
 */
export const useTechnicianDayAreas = (date: string) => {
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: ['tech-day-areas', date],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('technician_day_areas')
        .select('technician_id, area')
        .eq('date', date)
      if (error) throw error
      return Object.fromEntries(
        (data ?? []).map((r: any) => [r.technician_id, r.area])
      ) as Record<string, string>
    },
    staleTime: STALE_MS,
  })

  const setTechArea = async (technicianId: string, area: string) => {
    const prev = qc.getQueryData<Record<string, string>>(['tech-day-areas', date]) ?? {}
    // Optimistic update
    if (area) {
      qc.setQueryData(['tech-day-areas', date], { ...prev, [technicianId]: area })
      await supabase
        .from('technician_day_areas')
        .upsert(
          { technician_id: technicianId, date, area, updated_at: new Date().toISOString() },
          { onConflict: 'technician_id,date' }
        )
    } else {
      const next = { ...prev }
      delete next[technicianId]
      qc.setQueryData(['tech-day-areas', date], next)
      await supabase
        .from('technician_day_areas')
        .delete()
        .eq('technician_id', technicianId)
        .eq('date', date)
    }
    qc.invalidateQueries({ queryKey: ['tech-day-areas', date] })
  }

  return { ...query, setTechArea }
}

/** Admin toggles priority on a complaint */
export const useToggleComplaintPriority = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ complaintId, priority }: { complaintId: string; priority: boolean }) => {
      const { error } = await supabase.from('complaints').update({ priority }).eq('id', complaintId)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['complaints'] }) },
  })
}
