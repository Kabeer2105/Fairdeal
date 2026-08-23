import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Phone, Users, SlidersHorizontal, X, Check } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useLocations } from '@/hooks/useLocations'
import { useAllInstallations } from '@/hooks/useInstallations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatTSh } from '@/lib/formatters'

interface Filters {
  locations: string[]
  status: 'All' | 'Active' | 'Inactive' | 'Complimentary'
  roModel: string
}

const defaultFilters: Filters = { locations: [], status: 'All', roModel: '' }

const CustomerList = () => {
  const navigate = useNavigate()
  const { data: customers = [], isLoading } = useCustomers()
  const { data: locations = [] } = useLocations()
  const { data: allInstallations = [] } = useAllInstallations()

  const serialsByCustomer: Record<string, string[]> = {}
  for (const inst of allInstallations) {
    if (!inst.ro_serial_number) continue
    if (!serialsByCustomer[inst.customer_id]) serialsByCustomer[inst.customer_id] = []
    if (!serialsByCustomer[inst.customer_id].includes(inst.ro_serial_number))
      serialsByCustomer[inst.customer_id].push(inst.ro_serial_number)
  }

  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draft, setDraft] = useState<Filters>(defaultFilters)

  const activeFilterCount =
    filters.locations.length +
    (filters.status !== 'All' ? 1 : 0) +
    (filters.roModel ? 1 : 0)

  const filtered = customers.filter(c => {
    const q = search.toLowerCase()
    const serials = serialsByCustomer[c.id] ?? []
    const matchSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      serials.some(s => s.toLowerCase().includes(q))
    const matchLocation =
      filters.locations.length === 0 || filters.locations.includes(c.area)
    const matchStatus =
      filters.status === 'All' || c.status === filters.status
    const matchModel =
      !filters.roModel ||
      (c.ro_model ?? '').toLowerCase().includes(filters.roModel.toLowerCase())
    return matchSearch && matchLocation && matchStatus && matchModel
  })

  const openFilter = () => { setDraft(filters); setFilterOpen(true) }
  const applyFilter = () => { setFilters(draft); setFilterOpen(false) }
  const clearFilter = () => { setDraft(defaultFilters); setFilters(defaultFilters); setFilterOpen(false) }

  const toggleLocation = (name: string) => {
    setDraft(d => ({
      ...d,
      locations: d.locations.includes(name)
        ? d.locations.filter(l => l !== name)
        : [...d.locations, name],
    }))
  }

  return (
    <AppShell>
      <PageHeader
        title="Customers"
        subtitle={
          activeFilterCount > 0 || search
            ? `${filtered.length} of ${customers.length}`
            : `${customers.length} total`
        }
        right={
          <button
            onClick={() => navigate('/customers/add')}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 space-y-3">
        {/* Search + Filter row */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or serial..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <button
            onClick={openFilter}
            className={`relative flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
              activeFilterCount > 0
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <SlidersHorizontal size={16} />
            <span className="hidden sm:inline">Filter</span>
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-white text-teal-600 text-[10px] font-bold rounded-full flex items-center justify-center border border-teal-200">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Active filter chips */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {filters.locations.map(l => (
              <span key={l} className="flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-700 text-xs rounded-full border border-teal-100">
                {l}
                <button onClick={() => setFilters(f => ({ ...f, locations: f.locations.filter(x => x !== l) }))}>
                  <X size={11} />
                </button>
              </span>
            ))}
            {filters.status !== 'All' && (
              <span className="flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-700 text-xs rounded-full border border-teal-100">
                {filters.status}
                <button onClick={() => setFilters(f => ({ ...f, status: 'All' }))}><X size={11} /></button>
              </span>
            )}
            {filters.roModel && (
              <span className="flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-700 text-xs rounded-full border border-teal-100">
                Model: {filters.roModel}
                <button onClick={() => setFilters(f => ({ ...f, roModel: '' }))}><X size={11} /></button>
              </span>
            )}
            <button onClick={clearFilter} className="px-2.5 py-1 text-xs text-slate-400 hover:text-red-500">
              Clear all
            </button>
          </div>
        )}

        {/* Customer list */}
        {isLoading ? (
          <div className="space-y-3 pt-2">
            {[1,2,3,4,5].map(i => (
              <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                <div className="h-4 bg-slate-100 rounded w-2/3 mb-2" />
                <div className="h-3 bg-slate-100 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search || activeFilterCount > 0 ? 'No customers match' : 'No customers yet'}
            description={search || activeFilterCount > 0 ? 'Try adjusting your search or filters' : 'Add your first customer to get started'}
            action={
              !search && activeFilterCount === 0 ? (
                <button
                  onClick={() => navigate('/customers/add')}
                  className="bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-full"
                >
                  + Add Customer
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pb-4">
            {filtered.map(customer => (
              <button
                key={customer.id}
                onClick={() => navigate(`/customers/${customer.id}`)}
                className="bg-white rounded-xl p-4 flex items-center gap-3 text-left border border-slate-100 active:bg-slate-50 hover:border-teal-200 hover:shadow-sm transition-all"
              >
                <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                  <span className="text-teal-700 font-semibold text-sm">
                    {customer.name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-900 text-sm truncate">{customer.name}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Phone size={11} className="text-slate-400 shrink-0" />
                    <p className="text-xs text-slate-500 truncate">{customer.phone}</p>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{customer.area}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <Badge variant={customer.status === 'Active' ? 'active' : customer.status === 'Complimentary' ? 'complimentary' : 'inactive'}>
                    {customer.status}
                  </Badge>
                  {customer.monthly_rent ? (
                    <p className="text-xs text-teal-600 font-medium">
                      {formatTSh(customer.monthly_rent)}/mo
                    </p>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter Panel */}
      {filterOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <div className="fixed inset-0 bg-black/40" onClick={() => setFilterOpen(false)} />
          <div className="relative bg-white rounded-t-2xl md:rounded-2xl w-full md:max-w-md max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between rounded-t-2xl">
              <h2 className="text-base font-semibold text-slate-900">Filter Customers</h2>
              <button onClick={() => setFilterOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-5">
              {/* Status */}
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Status</p>
                <div className="flex gap-2">
                  {(['All', 'Active', 'Inactive', 'Complimentary'] as const).map(s => (
                    <button
                      key={s}
                      onClick={() => setDraft(d => ({ ...d, status: s }))}
                      className={`flex-1 py-2 rounded-xl text-sm font-medium border transition-colors ${
                        draft.status === s
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Location */}
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Location {draft.locations.length > 0 && `(${draft.locations.length} selected)`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {locations.map(loc => {
                    const selected = draft.locations.includes(loc.name)
                    return (
                      <button
                        key={loc.id}
                        onClick={() => toggleLocation(loc.name)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-colors ${
                          selected
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {selected && <Check size={12} />}
                        {loc.name}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* RO Model */}
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">RO Model</p>
                <input
                  value={draft.roModel}
                  onChange={e => setDraft(d => ({ ...d, roModel: e.target.value }))}
                  placeholder="e.g. Kent Grand Plus"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-white border-t border-slate-100 p-4 flex gap-3">
              <button
                onClick={clearFilter}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-600"
              >
                Clear All
              </button>
              <button
                onClick={applyFilter}
                className="flex-1 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-medium"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

export default CustomerList
