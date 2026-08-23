import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Search, Droplets, CheckCircle } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { useCustomersFilterStatus, useBulkSetFilterInterval, useAllInstallations } from '@/hooks/useInstallations'

const INTERVALS = [30, 60, 90] as const
type Interval = typeof INTERVALS[number]

const FilterSetup = () => {
  const navigate = useNavigate()
  const [selectedInterval, setSelectedInterval] = useState<Interval>(30)
  const [search, setSearch] = useState('')
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set())
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const { data: customers = [], isLoading } = useCustomersFilterStatus()
  const { data: allInstallations = [] } = useAllInstallations()
  const bulkSet = useBulkSetFilterInterval()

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

  const handleTabChange = (interval: Interval) => {
    setSelectedInterval(interval)
    setCheckedIds(new Set())
  }

  const filtered = useMemo(() => {
    if (!search) return customers
    const q = search.toLowerCase()
    return customers.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (serialsByCustomer[c.id] ?? []).some(s => s.toLowerCase().includes(q))
    )
  }, [customers, search, serialsByCustomer])

  const allChecked = filtered.length > 0 && filtered.every(c => checkedIds.has(c.id))

  const toggleAll = () => {
    if (allChecked) {
      setCheckedIds(prev => { const n = new Set(prev); filtered.forEach(c => n.delete(c.id)); return n })
    } else {
      setCheckedIds(prev => { const n = new Set(prev); filtered.forEach(c => n.add(c.id)); return n })
    }
  }

  const toggleOne = (id: string) => {
    setCheckedIds(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  const handleSave = async () => {
    if (checkedIds.size === 0) return
    try {
      await bulkSet.mutateAsync({ customerIds: Array.from(checkedIds), interval: selectedInterval })
      setSuccessMsg(`Done — ${checkedIds.size} customer${checkedIds.size > 1 ? 's' : ''} set to ${selectedInterval}-day cycle`)
      setCheckedIds(new Set())
      setTimeout(() => setSuccessMsg(null), 3500)
    } catch {
      // keep selection, let user retry
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col h-full">

        {/* Success toast */}
        {successMsg && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-teal-600 text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-lg whitespace-nowrap">
            <CheckCircle size={16} />{successMsg}
          </div>
        )}

        {/* Header */}
        <div className="px-4 pt-4 pb-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-slate-500 mb-3">
            <ChevronLeft size={16} /> Back
          </button>
          <div className="flex items-center gap-2 mb-0.5">
            <Droplets size={18} className="text-teal-600" />
            <h1 className="text-lg font-bold text-slate-900">Candle Filter Setup</h1>
          </div>
          <p className="text-sm text-slate-500">Choose a cycle, check the customers, then tap Apply.</p>
        </div>

        {/* Step 1: Pick cycle */}
        <div className="px-4 pt-3 pb-3 bg-white border-b border-slate-100">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Step 1 — Choose filter cycle</p>
          <div className="flex gap-2">
            {INTERVALS.map(d => (
              <button
                key={d}
                onClick={() => handleTabChange(d)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-colors ${
                  selectedInterval === d
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300'
                }`}
              >
                {d} days
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Select customers */}
        <div className="px-4 pt-3 pb-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Step 2 — Select customers</p>
            {checkedIds.size > 0 && (
              <p className="text-xs text-teal-600 font-semibold mt-0.5">{checkedIds.size} selected</p>
            )}
          </div>
          <button
            onClick={toggleAll}
            className="text-sm text-teal-600 font-semibold whitespace-nowrap"
          >
            {allChecked ? 'Deselect all' : 'Select all'}
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-2 bg-white border-b border-slate-100">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={`Search among ${customers.length} customers…`}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        {/* Customer list */}
        <div className="flex-1 overflow-y-auto bg-white">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400 text-sm">Loading customers…</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">No customers found</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map(customer => {
                const checked = checkedIds.has(customer.id)
                const alreadyThis = customer.interval === selectedInterval
                return (
                  <button
                    key={customer.id}
                    onClick={() => toggleOne(customer.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                      checked ? 'bg-teal-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    {/* Checkbox */}
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                      checked ? 'bg-teal-600 border-teal-600' : 'border-slate-300'
                    }`}>
                      {checked && (
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4l3 3 5-6" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </div>
                    {/* Name + area */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{customer.name}</p>
                      {customer.area && <p className="text-xs text-slate-400">{customer.area}</p>}
                    </div>
                    {/* Current cycle badge */}
                    {customer.interval ? (
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                        alreadyThis ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {customer.interval}d
                      </span>
                    ) : (
                      <span className="text-xs text-slate-300 flex-shrink-0">—</span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Bottom hint when nothing selected */}
        {checkedIds.size === 0 && (
          <div className="p-4 bg-white border-t border-slate-100 text-center text-sm text-slate-400">
            Step 3 — tap customers above, then apply
          </div>
        )}

        {/* Floating apply button — sits above bottom nav, visible from anywhere on the list */}
        {checkedIds.size > 0 && (
          <div className="fixed bottom-20 left-4 right-4 z-30">
            <button
              onClick={handleSave}
              disabled={bulkSet.isPending}
              className="w-full py-3.5 rounded-xl text-sm font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xl"
            >
              {bulkSet.isPending
                ? 'Saving…'
                : `Apply ${selectedInterval}-day cycle to ${checkedIds.size} customer${checkedIds.size > 1 ? 's' : ''}`
              }
            </button>
          </div>
        )}

      </div>
    </AppShell>
  )
}

export default FilterSetup
