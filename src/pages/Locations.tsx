import { useState } from 'react'
import { MapPin, Plus, Trash2 } from 'lucide-react'
import { useLocations, useAddLocation, useDeleteLocation } from '@/hooks/useLocations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'

const Locations = () => {
  const { data: locations = [], isLoading } = useLocations()
  const addLocation = useAddLocation()
  const deleteLocation = useDeleteLocation()

  const [newName, setNewName] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const handleAdd = async () => {
    const name = newName.trim()
    if (!name) return
    if (locations.some(l => l.name.toLowerCase() === name.toLowerCase())) {
      setError('Location already exists')
      return
    }
    setError('')
    await addLocation.mutateAsync(name)
    setNewName('')
  }

  return (
    <AppShell>
      <PageHeader title="Locations" subtitle={`${locations.length} locations`} backTo="/more" />

      <div className="px-4 md:px-6 pt-4 pb-8 space-y-4">
        {/* Add new */}
        <div className="bg-white rounded-2xl p-4">
          <p className="text-sm font-semibold text-slate-700 mb-3">Add New Location</p>
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={e => { setNewName(e.target.value); setError('') }}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              placeholder="e.g. Sinza, Mbezi Beach..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              onClick={handleAdd}
              disabled={!newName.trim() || addLocation.isPending}
              className="flex items-center gap-1.5 bg-teal-600 disabled:opacity-50 text-white text-sm font-medium px-4 py-2.5 rounded-xl"
            >
              <Plus size={16} /> Add
            </button>
          </div>
          {error && <p className="text-xs text-red-500 mt-1.5">{error}</p>}
        </div>

        {/* List */}
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-12" />)}
          </div>
        ) : locations.length === 0 ? (
          <EmptyState icon={MapPin} title="No locations yet" description="Add your first location above" />
        ) : (
          <div className="bg-white rounded-2xl divide-y divide-slate-100">
            {locations.map(loc => (
              <div key={loc.id} className="flex items-center gap-3 px-4 py-3">
                <MapPin size={15} className="text-teal-500 shrink-0" />
                <span className="flex-1 text-sm text-slate-800">{loc.name}</span>
                <button
                  onClick={() => setConfirmId(loc.id)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Remove Location"
        message="This location will be removed from the list. Existing customers with this area won't be affected."
        confirmLabel="Remove"
        destructive
        onConfirm={() => { if (confirmId) deleteLocation.mutate(confirmId); setConfirmId(null) }}
        onCancel={() => setConfirmId(null)}
      />
    </AppShell>
  )
}

export default Locations
