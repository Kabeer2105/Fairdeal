import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { generateRound, getRoundStartForQuarter, currentQuarterStart, currentQuarterEnd } from '@/lib/serviceScheduler'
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
      const roundDate = getRoundStartForQuarter()

      // Check again (race-condition guard)
      const qStart = currentQuarterStart()
      const qEnd = currentQuarterEnd()
      const { data: existing } = await supabase
        .from('service_rounds')
        .select('id')
        .gte('round_date', qStart)
        .lte('round_date', qEnd)
        .limit(1)
        .maybeSingle()

      if (existing) return existing.id

      // Insert the round record first
      const { data: round, error: rErr } = await supabase
        .from('service_rounds')
        .insert({ round_date: roundDate, status: 'Active' })
        .select()
        .single()
      if (rErr) throw rErr

      // Generate and bulk-insert service records
      const services = generateRound(round.id, customers, technicians, roundDate)
      if (services.length > 0) {
        const { error: sErr } = await supabase.from('services').insert(services)
        if (sErr) throw sErr
      }

      return round.id as string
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
