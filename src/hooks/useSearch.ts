import { useMemo } from 'react'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAllInstallations } from '@/hooks/useInstallations'

export interface SearchResults {
  customers: ReturnType<typeof useCustomers>['data']
  services:  ReturnType<typeof useServices>['data']
  complaints: ReturnType<typeof useComplaints>['data']
  technicians: ReturnType<typeof useTechnicians>['data']
}

export const useSearch = (query: string) => {
  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()
  const { data: technicians = [] } = useTechnicians()
  const { data: allInstallations = [] } = useAllInstallations()

  const q = query.toLowerCase().trim()

  const serialsByCustomer = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const inst of allInstallations) {
      if (!inst.ro_serial_number) continue
      if (!map[inst.customer_id]) map[inst.customer_id] = []
      if (!map[inst.customer_id].includes(inst.ro_serial_number))
        map[inst.customer_id].push(inst.ro_serial_number)
    }
    return map
  }, [allInstallations])

  const results = useMemo<SearchResults>(() => {
    if (!q) return { customers: [], services: [], complaints: [], technicians: [] }

    return {
      customers: customers.filter(c => {
        const serials = serialsByCustomer[c.id] ?? []
        return (
          c.name.toLowerCase().includes(q) ||
          c.area.toLowerCase().includes(q) ||
          serials.some(s => s.toLowerCase().includes(q))
        )
      }),
      services: services.filter(s =>
        (s.customer?.name ?? '').toLowerCase().includes(q) ||
        s.service_type.toLowerCase().includes(q)
      ),
      complaints: complaints.filter(c =>
        (c.customer?.name ?? '').toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q)
      ),
      technicians: technicians.filter(t =>
        t.name.toLowerCase().includes(q)
      ),
    }
  }, [q, customers, services, complaints, technicians, serialsByCustomer])

  const total =
    (results.customers?.length ?? 0) +
    (results.services?.length ?? 0) +
    (results.complaints?.length ?? 0) +
    (results.technicians?.length ?? 0)

  return { results, total }
}
