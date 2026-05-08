import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SearchIcon, User, Wrench, AlertCircle, HardHat } from 'lucide-react'
import { useSearch } from '@/hooks/useSearch'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/formatters'

const Search = () => {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const { results, total } = useSearch(query)

  return (
    <AppShell>
      <PageHeader title="Search" backTo="/more" />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-4">
        {/* Search input */}
        <div className="relative">
          <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search customers, technicians, services..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
          />
        </div>

        {!query && (
          <p className="text-sm text-slate-400 text-center py-8">Type to search across all records</p>
        )}

        {query && total === 0 && (
          <p className="text-sm text-slate-400 text-center py-8">No results for "{query}"</p>
        )}

        {/* Technicians */}
        {(results.technicians?.length ?? 0) > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <HardHat size={12} /> Technicians ({results.technicians!.length})
            </p>
            <div className="space-y-1.5">
              {results.technicians!.map(t => (
                <button
                  key={t.id}
                  onClick={() => navigate(`/technicians/${t.id}`)}
                  className="w-full bg-white rounded-xl p-3.5 border border-slate-100 text-left hover:border-teal-200 transition-colors"
                >
                  <p className="text-sm font-semibold text-slate-900 truncate">{t.name}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Customers */}
        {(results.customers?.length ?? 0) > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <User size={12} /> Customers ({results.customers!.length})
            </p>
            <div className="space-y-1.5">
              {results.customers!.map(c => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/customers/${c.id}`)}
                  className="w-full bg-white rounded-xl p-3.5 border border-slate-100 text-left hover:border-teal-200 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{c.phone} · {c.area}</p>
                    </div>
                    <Badge variant={c.status === 'Active' ? 'active' : 'inactive'}>{c.status}</Badge>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Services */}
        {(results.services?.length ?? 0) > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <Wrench size={12} /> Services ({results.services!.length})
            </p>
            <div className="space-y-1.5">
              {results.services!.map(s => (
                <button
                  key={s.id}
                  onClick={() => navigate(`/customers/${s.customer_id}`)}
                  className="w-full bg-white rounded-xl p-3.5 border border-slate-100 text-left hover:border-teal-200 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{s.customer?.name ?? 'Unknown'}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{s.service_type} · {formatDate(s.scheduled_date)}</p>
                    </div>
                    <Badge variant={s.status === 'Completed' ? 'completed' : 'pending'}>{s.status}</Badge>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Complaints */}
        {(results.complaints?.length ?? 0) > 0 && (
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <AlertCircle size={12} /> Complaints ({results.complaints!.length})
            </p>
            <div className="space-y-1.5">
              {results.complaints!.map(c => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/customers/${c.customer_id}`)}
                  className="w-full bg-white rounded-xl p-3.5 border border-slate-100 text-left hover:border-teal-200 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{c.customer?.name ?? 'Unknown'}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{c.type}</p>
                    </div>
                    <Badge variant={c.status === 'Resolved' ? 'resolved' : 'open'}>{c.status}</Badge>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

export default Search
