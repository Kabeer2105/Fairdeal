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

function areaCenter(area: string): LatLng {
  const ll = AREA_COORDINATES[area as keyof typeof AREA_COORDINATES]
  return ll ? { lat: ll[0], lng: ll[1] } : { lat: -6.8, lng: 39.28 }
}

// ─── Nearest-neighbour sort for customers within an area ──────────────────────

function nearestNeighborCustomers(customers: Customer[], fallback: LatLng): Customer[] {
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

// ─── Nearest-neighbour area route (start southernmost, greedy nearest next) ───

function nearestNeighborAreas(areas: string[]): string[] {
  if (areas.length === 0) return []

  // Start southernmost (most negative latitude)
  let startIdx = 0
  for (let i = 1; i < areas.length; i++) {
    if (areaCenter(areas[i]).lat < areaCenter(areas[startIdx]).lat) startIdx = i
  }

  const remaining = areas.slice()
  const result: string[] = [remaining.splice(startIdx, 1)[0]]

  while (remaining.length > 0) {
    const last = areaCenter(result[result.length - 1])
    let nearestIdx = 0
    let minDist = haversine(last, areaCenter(remaining[0]))
    for (let i = 1; i < remaining.length; i++) {
      const d = haversine(last, areaCenter(remaining[i]))
      if (d < minDist) { minDist = d; nearestIdx = i }
    }
    result.push(remaining.splice(nearestIdx, 1)[0])
  }

  return result
}

// ─── Working day calculator (skip Sundays) ────────────────────────────────────

function nthWorkingDay(startDate: string, n: number): string {
  const d = new Date(startDate)
  if (d.getDay() === 0) d.setDate(d.getDate() + 1)
  let added = 0
  while (added < n) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0) added++
  }
  return d.toISOString().split('T')[0]
}

// ─── Building-group day chunking with soft quota ─────────────────────────────
// Each "group" is a list of customers at the same address. Buildings are kept
// together on one day. Pack greedily up to `quota`; when adding a group would
// exceed quota, push the group to a fresh day. A single group larger than the
// quota gets its own day (overflow allowed — it can't be split).

function chunkGroupsIntoDays(groups: Customer[][], quota: number): Customer[][][] {
  const days: Customer[][][] = []
  let current: Customer[][] = []
  let currentSize = 0

  for (const group of groups) {
    const fits = currentSize === 0 || currentSize + group.length <= quota
    if (fits) {
      current.push(group)
      currentSize += group.length
    } else {
      days.push(current)
      current = [group]
      currentSize = group.length
    }
  }
  if (current.length > 0) days.push(current)
  return days
}

// ─── Main scheduler ───────────────────────────────────────────────────────────

export function generateRound(
  batchId: string,
  customers: Customer[],
  technicians: Technician[],
  roundStartDate: string,
  stopsPerDay = 10,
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

  // 1. Group customers by area
  const byArea = new Map<string, Customer[]>()
  for (const c of eligible) {
    const area = c.area || 'Unknown'
    if (!byArea.has(area)) byArea.set(area, [])
    byArea.get(area)!.push(c)
  }

  // 2. Order areas by nearest-neighbour route
  const orderedAreas = nearestNeighborAreas(Array.from(byArea.keys()))

  // 3. Build the global ordered list of building groups across all areas
  const allBuildingGroups: Customer[][] = []
  for (const area of orderedAreas) {
    const fallback = areaCenter(area)
    const sorted = nearestNeighborCustomers(byArea.get(area)!, fallback)

    // Group consecutive same-address customers — preserves route order so
    // a building only appears once. Customers with no address each form a
    // singleton group.
    const localGroups: Customer[][] = []
    let lastKey = ''
    for (const c of sorted) {
      const key = c.address?.trim().toLowerCase()
      if (key && key === lastKey && localGroups.length > 0) {
        localGroups[localGroups.length - 1].push(c)
      } else {
        localGroups.push([c])
        lastKey = key ?? ''
      }
    }
    allBuildingGroups.push(...localGroups)
  }

  // 4. Round-robin assign building groups to technicians (preserves co-location:
  //    consecutive groups go to consecutive techs, so all techs end up working
  //    in roughly the same neighbourhood on the same day).
  const techCount = Math.max(technicians.length, 1)
  const perTech: Customer[][][] = Array.from({ length: techCount }, () => [])
  allBuildingGroups.forEach((group, i) => {
    perTech[i % techCount].push(group)
  })

  // 5. Chunk each tech's queue into days of `stopsPerDay` stops, then assign dates.
  const result: ScheduledServiceInsert[] = []
  perTech.forEach((techGroups, techIdx) => {
    const days = chunkGroupsIntoDays(techGroups, stopsPerDay)
    const tech = technicians[techIdx] ?? null
    days.forEach((day, dayIdx) => {
      const scheduledDate = nthWorkingDay(roundStartDate, dayIdx)
      let stopOrder = 1
      day.forEach(group => {
        for (const customer of group) {
          result.push({
            customer_id: customer.id,
            technician_id: tech?.id ?? null,
            scheduled_date: scheduledDate,
            service_type: 'Filter Replacement',
            tasks: [],
            status: 'Pending',
            stop_order: stopOrder,
            batch_id: batchId,
            notes: null,
          })
          stopOrder++
        }
      })
    })
  })

  return result
}

// ─── Quarter helpers ──────────────────────────────────────────────────────────

export function currentQuarterStart(today = new Date()): string {
  const month = today.getMonth()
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

export function getRoundStartForQuarter(today = new Date()): string {
  const anchor = new Date('2026-01-01')
  const d = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1)
  if (d < anchor) return anchor.toISOString().split('T')[0]
  return d.toISOString().split('T')[0]
}

export function getUpcomingRoundDates(count = 4, today = new Date()): string[] {
  const anchor = new Date('2026-01-01')
  let base = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1)
  if (base < anchor) base = anchor

  const dates: string[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getFullYear(), base.getMonth() + i * 3, 1)
    dates.push(d.toISOString().split('T')[0])
  }
  return dates
}
