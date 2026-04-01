import type { Customer, Technician } from '@/types'
import { AREA_COORDINATES } from './constants'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ScheduledServiceInsert {
  customer_id: string
  technician_id: string | null
  scheduled_date: string
  service_type: string
  tasks: string[]
  status: 'Pending'
  stop_order: number
  batch_id: string
  notes: string | null
}

// ─── Geo utils ────────────────────────────────────────────────────────────────

type LatLng = { lat: number; lng: number }

function haversine(a: LatLng, b: LatLng): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function customerLatLng(c: Customer, fallback: LatLng): LatLng {
  return c.latitude != null && c.longitude != null
    ? { lat: c.latitude, lng: c.longitude }
    : fallback
}

// ─── Nearest-neighbour sort (west-to-east start) ──────────────────────────────

function nearestNeighborSort(customers: Customer[], fallback: LatLng): Customer[] {
  if (customers.length === 0) return []

  const coords = customers.map(c => customerLatLng(c, fallback))

  // Start from westernmost customer (lowest longitude)
  let startIdx = 0
  for (let i = 1; i < coords.length; i++) {
    if (coords[i].lng < coords[startIdx].lng) startIdx = i
  }

  const remaining = customers.map((c, i) => ({ c, ll: coords[i] }))
  const first = remaining.splice(startIdx, 1)[0]
  const result: typeof first[] = [first]

  while (remaining.length > 0) {
    const last = result[result.length - 1].ll
    let nearestIdx = 0
    let minDist = haversine(last, remaining[0].ll)
    for (let i = 1; i < remaining.length; i++) {
      const d = haversine(last, remaining[i].ll)
      if (d < minDist) { minDist = d; nearestIdx = i }
    }
    result.push(remaining.splice(nearestIdx, 1)[0])
  }

  return result.map(r => r.c)
}

// ─── Area ordering (south → north across Dar) ─────────────────────────────────

function sortAreasSouthToNorth(areas: string[]): string[] {
  return [...areas].sort((a, b) => {
    // More negative latitude = further south = comes first
    const latA = AREA_COORDINATES[a as keyof typeof AREA_COORDINATES]?.[0] ?? -6.8
    const latB = AREA_COORDINATES[b as keyof typeof AREA_COORDINATES]?.[0] ?? -6.8
    return latA - latB
  })
}

// ─── Working day calculator (skip Sundays) ────────────────────────────────────

function nthWorkingDay(startDate: string, n: number): string {
  // n=0 returns startDate itself if it's not Sunday, else skips to Monday
  const d = new Date(startDate)
  // If start is Sunday, move to Monday
  if (d.getDay() === 0) d.setDate(d.getDate() + 1)
  let added = 0
  while (added < n) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0) added++ // skip Sundays
  }
  return d.toISOString().split('T')[0]
}

// ─── Main scheduler ───────────────────────────────────────────────────────────

export function generateRound(
  batchId: string,
  customers: Customer[],
  technicians: Technician[],
  roundStartDate: string,
): ScheduledServiceInsert[] {
  // Eligible: Active, not deleted, installed > 30 days before round start
  const cutoff = new Date(roundStartDate)
  cutoff.setDate(cutoff.getDate() - 30)
  const cutoffStr = cutoff.toISOString().split('T')[0]

  const eligible = customers.filter(
    c =>
      c.status === 'Active' &&
      !c.deleted_at &&
      c.installation_date != null &&
      c.installation_date <= cutoffStr,
  )

  if (eligible.length === 0) return []

  // Group by area
  const byArea = new Map<string, Customer[]>()
  for (const c of eligible) {
    const area = c.area || 'Unknown'
    if (!byArea.has(area)) byArea.set(area, [])
    byArea.get(area)!.push(c)
  }

  const sortedAreas = sortAreasSouthToNorth(Array.from(byArea.keys()))
  const result: ScheduledServiceInsert[] = []
  const hasTechs = technicians.length > 0

  sortedAreas.forEach((area, areaIndex) => {
    const areaCustomers = byArea.get(area)!
    const [fallbackLat, fallbackLng] =
      AREA_COORDINATES[area as keyof typeof AREA_COORDINATES] ?? [-6.8, 39.28]
    const fallback: LatLng = { lat: fallbackLat, lng: fallbackLng }

    // Sort customers by shortest-distance route
    const sorted = nearestNeighborSort(areaCustomers, fallback)

    // Group by building address — keep first occurrence order
    const buildingMap = new Map<string, Customer[]>()
    for (const c of sorted) {
      const key = c.address?.trim().toLowerCase() ?? `__solo__${c.id}`
      if (!buildingMap.has(key)) buildingMap.set(key, [])
      buildingMap.get(key)!.push(c)
    }
    const buildingGroups = Array.from(buildingMap.values())

    // Assign groups to technicians in round-robin (all work same area same day)
    // Track stop_order per technician
    const techStopOrder = new Map<string, number>()
    technicians.forEach(t => techStopOrder.set(t.id, 1))

    const scheduledDate = nthWorkingDay(roundStartDate, areaIndex)

    buildingGroups.forEach((group, groupIdx) => {
      const tech = hasTechs
        ? technicians[groupIdx % technicians.length]
        : null

      const techId = tech?.id ?? null
      const stopNum = tech ? (techStopOrder.get(techId!) ?? 1) : groupIdx + 1

      group.forEach(customer => {
        result.push({
          customer_id: customer.id,
          technician_id: techId,
          scheduled_date: scheduledDate,
          service_type: 'Filter Replacement',
          tasks: [],
          status: 'Pending',
          stop_order: stopNum,
          batch_id: batchId,
          notes: null,
        })
      })

      if (tech) {
        techStopOrder.set(techId!, stopNum + 1)
      }
    })
  })

  return result
}

// ─── Quarter helpers ──────────────────────────────────────────────────────────

export function currentQuarterStart(today = new Date()): string {
  const month = today.getMonth() // 0-indexed
  const quarterStartMonth = Math.floor(month / 3) * 3
  return new Date(today.getFullYear(), quarterStartMonth, 1)
    .toISOString()
    .split('T')[0]
}

export function currentQuarterEnd(today = new Date()): string {
  const month = today.getMonth()
  const quarterEndMonth = Math.floor(month / 3) * 3 + 2
  const lastDay = new Date(today.getFullYear(), quarterEndMonth + 1, 0)
  return lastDay.toISOString().split('T')[0]
}

// First round anchor = Jan 1 2026; every 3 months after that
export function getRoundStartForQuarter(today = new Date()): string {
  const anchor = new Date('2026-01-01')
  const d = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1)
  // Don't generate rounds before the anchor
  if (d < anchor) return anchor.toISOString().split('T')[0]
  return d.toISOString().split('T')[0]
}
