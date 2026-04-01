import { useMemo } from 'react'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'

export interface SearchResults {
  customers: ReturnType<typeof useCustomers>['data']
  services:  ReturnType<typeof useServices>['data']
  complaints: ReturnType<typeof useComplaints>['data']
}

export const useSearch = (query: string) => {
  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()

  const q = query.toLowerCase().trim()

  const results = useMemo<SearchResults>(() => {
    if (!q) return { customers: [], services: [], complaints: [] }

    return {
      customers: customers.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.area.toLowerCase().includes(q) ||
        (c.ro_model ?? '').toLowerCase().includes(q)
      ),
      services: services.filter(s =>
        (s.customer?.name ?? '').toLowerCase().includes(q) ||
        s.service_type.toLowerCase().includes(q)
      ),
      complaints: complaints.filter(c =>
        (c.customer?.name ?? '').toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q)
      ),
    }
  }, [q, customers, services, complaints])

  const total = (results.customers?.length ?? 0) + (results.services?.length ?? 0) + (results.complaints?.length ?? 0)

  return { results, total }
}
