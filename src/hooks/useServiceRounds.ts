import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { generateRound, getUpcomingRoundDates, currentQuarterStart, currentQuarterEnd } from '@/lib/serviceScheduler'
import type { ServiceRound, Customer, Technician } from '@/types'

const QUERY_KEY = 'service_rounds'

// ─── Fetch current quarter's round ───────────────────────────────────────────

export const useCurrentRound = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'current'],
    queryFn: async () => {
      const qStart = currentQuarterStart()
      const qEnd = currentQuarterEnd()
      const { data, error } = await supabase
        .from('service_rounds')
        .select('*')
        .gte('round_date', qStart)
        .lte('round_date', qEnd)
        .order('generated_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as ServiceRound | null
    },
  })

// ─── Auto-generate round if not yet created ───────────────────────────────────

async function getStopsPerDay(): Promise<number> {
  const { data } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'stops_per_day')
    .maybeSingle()
  const v = data?.value
  return typeof v === 'number' ? v : 10
}

async function doGenerateRound(
  customers: Customer[],
  technicians: Technician[],
  roundDate: string,
  stopsPerDay: number,
): Promise<string> {
  const { data: round, error: rErr } = await supabase
    .from('service_rounds')
    .insert({ round_date: roundDate, status: 'Active' })
    .select()
    .single()
  if (rErr) throw rErr

  const services = generateRound(round.id, customers, technicians, roundDate, stopsPerDay)
  if (services.length > 0) {
    const { error: sErr } = await supabase.from('services').insert(services)
    if (sErr) throw sErr
  }

  return round.id as string
}

// Generate all upcoming rounds that don't exist yet (current + next 3 quarters)
export const useGenerateRound = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customers,
      technicians,
    }: {
      customers: Customer[]
      technicians: Technician[]
    }) => {
      const roundDates = getUpcomingRoundDates(4)
      const stopsPerDay = await getStopsPerDay()

      for (const roundDate of roundDates) {
        // Check if a round already exists for this date
        const { data: existing } = await supabase
          .from('service_rounds')
          .select('id')
          .eq('round_date', roundDate)
          .limit(1)
          .maybeSingle()

        if (existing) {
          // If it has services, skip. If empty, delete and regenerate.
          const { count } = await supabase
            .from('services')
            .select('id', { count: 'exact', head: true })
            .eq('batch_id', existing.id)
          if ((count ?? 0) > 0) continue
          await supabase.from('service_rounds').delete().eq('id', existing.id)
        }

        await doGenerateRound(customers, technicians, roundDate, stopsPerDay)
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: ['services'] })
    },
  })
}

// ─── Force-regenerate ALL rounds (delete everything, rebuild) ─────────────────

export const useForceRegenerate = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      customers,
      technicians,
    }: {
      customers: Customer[]
      technicians: Technician[]
    }) => {
      const roundDates = getUpcomingRoundDates(4)
      const stopsPerDay = await getStopsPerDay()

      for (const roundDate of roundDates) {
        const { data: existing } = await supabase
          .from('service_rounds')
          .select('id')
          .eq('round_date', roundDate)
          .limit(1)
          .maybeSingle()

        if (existing) {
          await supabase.from('services').delete().eq('batch_id', existing.id)
          await supabase.from('service_rounds').delete().eq('id', existing.id)
        }

        await doGenerateRound(customers, technicians, roundDate, stopsPerDay)
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] })
      qc.invalidateQueries({ queryKey: ['services'] })
    },
  })
}

// ─── Carry-over: push overdue pending services to today ───────────────────────

export const useCarryOver = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const today = new Date().toISOString().split('T')[0]

      // Find pending services (from auto-rounds) with scheduled_date < today
      const { data: overdue, error } = await supabase
        .from('services')
        .select('id, technician_id, stop_order')
        .eq('status', 'Pending')
        .not('batch_id', 'is', null)
        .lt('scheduled_date', today)

      if (error) throw error
      if (!overdue || overdue.length === 0) return 0

      // For each technician's carried-over services, renumber stop_order
      // starting at negative values so they sort before today's stops
      const byTech = new Map<string, typeof overdue>()
      for (const s of overdue) {
        const key = s.technician_id ?? '__unassigned__'
        if (!byTech.has(key)) byTech.set(key, [])
        byTech.get(key)!.push(s)
      }

      const updates: { id: string; scheduled_date: string; stop_order: number }[] = []
      for (const [, services] of byTech) {
        // Sort by original stop_order so carry-over preserves sequence
        services.sort((a, b) => (a.stop_order ?? 0) - (b.stop_order ?? 0))
        services.forEach((s, i) => {
          updates.push({ id: s.id, scheduled_date: today, stop_order: -(services.length - i) })
        })
      }

      // Batch update
      for (const u of updates) {
        await supabase
          .from('services')
          .update({ scheduled_date: u.scheduled_date, stop_order: u.stop_order })
          .eq('id', u.id)
      }

      return updates.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['services'] }),
  })
}

// ─── Round summary stats ──────────────────────────────────────────────────────

export const useRoundStats = (batchId?: string) =>
  useQuery({
    queryKey: [QUERY_KEY, 'stats', batchId],
    enabled: !!batchId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select('status, scheduled_date, customer:customers(area)')
        .eq('batch_id', batchId!)
      if (error) throw error
      const total = data.length
      const done = data.filter(s => s.status === 'Completed').length
      const pending = total - done
      return { total, done, pending }
    },
  })
