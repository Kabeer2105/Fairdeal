import { useEffect, useState } from 'react'
import { Settings as SettingsIcon, Save, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { useSetting, useUpdateSetting } from '@/hooks/useSettings'

const Settings = () => {
  const { data: stopsPerDay = 10, isLoading } = useSetting('stops_per_day')
  const update = useUpdateSetting()
  const qc = useQueryClient()

  const [stops, setStops] = useState<number>(stopsPerDay)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { setStops(stopsPerDay) }, [stopsPerDay])

  const handleSave = async () => {
    setError('')
    setSaved(false)
    if (!Number.isFinite(stops) || stops < 1 || stops > 100) {
      setError('Enter a number between 1 and 100')
      return
    }
    try {
      await update.mutateAsync({ key: 'stops_per_day', value: Math.round(stops) })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e: any) {
      setError(e.message ?? 'Failed to save')
    }
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  return (
    <AppShell>
      <PageHeader title="Settings" backTo="/more" />

      <div className="px-4 md:px-6 py-4 space-y-4 pb-8">
        <div className="bg-white rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <SettingsIcon size={15} className="text-teal-600" />
            <p className="text-sm font-semibold text-slate-800">Service Scheduling</p>
          </div>

          <div>
            <label className={labelClass}>Stops per technician per day</label>
            <input
              type="number"
              min={1}
              max={100}
              value={Number.isFinite(stops) ? stops : ''}
              onChange={e => setStops(parseInt(e.target.value, 10))}
              disabled={isLoading}
              className={inputClass}
            />
            <p className="text-xs text-slate-400 mt-1.5">
              Default 10. The auto-scheduler chunks each technician's quarterly route into days of this many stops. Buildings stay together — actual count may slightly overflow to keep a building on the same day.
            </p>
          </div>

          {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
          {saved && <p className="text-xs text-teal-600 bg-teal-50 px-3 py-2 rounded-lg">Saved. Force-regenerate the round to apply.</p>}

          <button
            onClick={handleSave}
            disabled={update.isPending}
            className="w-full flex items-center justify-center gap-2 bg-teal-600 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-60"
          >
            <Save size={14} />
            {update.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
        {/* Cache */}
        <div className="bg-white rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Trash2 size={15} className="text-slate-500" />
            <p className="text-sm font-semibold text-slate-800">App Cache</p>
          </div>
          <p className="text-xs text-slate-400">
            Data is cached locally for instant loading. Clear if you see stale data.
          </p>
          <button
            onClick={() => {
              qc.clear()
              localStorage.removeItem('fairdeal-cache')
              window.location.reload()
            }}
            className="w-full flex items-center justify-center gap-2 border border-slate-200 text-slate-600 font-semibold py-2.5 rounded-xl text-sm hover:border-red-200 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <Trash2 size={14} />
            Clear Cache &amp; Reload
          </button>
        </div>
      </div>
    </AppShell>
  )
}

export default Settings
