import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { Customer } from '@/types'

interface Props {
  customers: Customer[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  className?: string
  /** Optional serial-by-customer map for serial-number search */
  serialsByCustomer?: Record<string, string[]>
}

const CustomerSearch = ({ customers, value, onChange, placeholder = 'Search by name, area or serial...', className = '', serialsByCustomer }: Props) => {
  const selected = customers.find(c => c.id === value)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const filtered = query.trim().length === 0
    ? customers.slice(0, 8)
    : customers
        .filter(c => {
          const q = query.toLowerCase()
          if (c.name.toLowerCase().includes(q)) return true
          if (c.area?.toLowerCase().includes(q)) return true
          if (serialsByCustomer) {
            const serials = serialsByCustomer[c.id] ?? []
            if (serials.some(s => s.toLowerCase().includes(q))) return true
          }
          return false
        })
        .slice(0, 10)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const handleSelect = (c: Customer) => {
    onChange(c.id)
    setQuery('')
    setOpen(false)
  }

  const handleClear = () => {
    onChange('')
    setQuery('')
  }

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${className}`

  return (
    <div ref={containerRef} className="relative">
      {selected && !open ? (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-teal-300 bg-teal-50 text-sm">
          <span className="flex-1 font-medium text-slate-900">
            {selected.name}
            <span className="text-slate-400 font-normal ml-1.5 text-xs">({selected.area})</span>
          </span>
          <button type="button" onClick={handleClear} className="text-slate-400 hover:text-red-500 transition-colors">
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true) }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            className={`${inputClass} pl-9`}
            autoComplete="off"
          />
        </div>
      )}

      {open && (
        <div className="absolute z-50 w-full mt-1 bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400 text-center">No customers found</p>
            ) : (
              filtered.map(c => {
                const serials = serialsByCustomer?.[c.id]
                const matchedSerial = query.trim() && serials?.find(s => s.toLowerCase().includes(query.toLowerCase()))
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => handleSelect(c)}
                    className="w-full px-4 py-2.5 text-left hover:bg-teal-50 transition-colors border-b border-slate-50 last:border-0"
                  >
                    <span className="font-medium text-slate-900 text-sm">{c.name}</span>
                    <span className="text-slate-400 text-xs ml-2">{c.area}</span>
                    {matchedSerial && (
                      <span className="text-xs text-teal-600 ml-2">{matchedSerial}</span>
                    )}
                  </button>
                )
              })
            )}
          </div>
          {query.trim().length === 0 && customers.length > 8 && (
            <p className="px-4 py-2 text-xs text-slate-400 border-t border-slate-100 bg-slate-50">
              Type to search all {customers.length} customers
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default CustomerSearch
