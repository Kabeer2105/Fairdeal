import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useCustomers } from '@/hooks/useCustomers'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAddService } from '@/hooks/useServices'
import { useLocations } from '@/hooks/useLocations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { SERVICE_TYPES, FILTER_TASKS } from '@/lib/constants'
import type { ServiceFormData } from '@/types'

const ServiceAdd = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: customers = [] } = useCustomers()
  const { data: technicians = [] } = useTechnicians()
  const { data: locations = [] } = useLocations()
  const addService = useAddService()

  const [selectedTasks, setSelectedTasks] = useState<string[]>([])
  const [locationFilter, setLocationFilter] = useState('')
  const [error, setError] = useState('')

  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm<ServiceFormData>({
    defaultValues: {
      customer_id: searchParams.get('customer') ?? '',
      scheduled_date: new Date().toISOString().split('T')[0],
      service_type: 'Maintenance',
      tasks: [],
    },
  })

  const serviceType = watch('service_type')
  const showTasks = serviceType === 'Filter Replacement' || serviceType === 'Full RO Service'

  const filteredCustomers = locationFilter
    ? customers.filter(c => c.area === locationFilter)
    : customers

  const toggleTask = (task: string) => {
    setSelectedTasks(prev =>
      prev.includes(task) ? prev.filter(t => t !== task) : [...prev, task]
    )
  }

  const onSubmit = async (data: ServiceFormData) => {
    setError('')
    if (!data.customer_id) { setError('Please select a customer'); return }
    try {
      await addService.mutateAsync({ ...data, tasks: selectedTasks })
      navigate('/services')
    } catch {
      setError('Failed to schedule service. Please try again.')
    }
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-sm font-medium text-slate-700 mb-1.5"

  return (
    <AppShell>
      <PageHeader title="Schedule Service" backTo="/services" />

      <form onSubmit={handleSubmit(onSubmit as any)} className="px-4 md:px-6 py-4 space-y-4 pb-8">
        <div className="bg-white rounded-2xl p-4 space-y-4">

          {/* Filter by location */}
          <div>
            <label className={labelClass}>Filter by Location</label>
            <select value={locationFilter} onChange={e => setLocationFilter(e.target.value)} className={inputClass}>
              <option value="">All locations</option>
              {locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
            </select>
          </div>

          {/* Customer */}
          <div>
            <label className={labelClass}>Customer * <span className="text-slate-400 font-normal">({filteredCustomers.length} found)</span></label>
            <select {...register('customer_id', { required: true })} className={inputClass}>
              <option value="">Select customer...</option>
              {filteredCustomers.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.area})</option>
              ))}
            </select>
          </div>

          {/* Service type */}
          <div>
            <label className={labelClass}>Service Type *</label>
            <select {...register('service_type')} className={inputClass}>
              {SERVICE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {/* Tasks (only for filter/full service) */}
          {showTasks && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className={labelClass + ' mb-0'}>Tasks</label>
                <button
                  type="button"
                  onClick={() => setSelectedTasks(selectedTasks.length === FILTER_TASKS.length ? [] : [...FILTER_TASKS])}
                  className="text-xs text-teal-600 font-medium"
                >
                  {selectedTasks.length === FILTER_TASKS.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              <div className="space-y-2">
                {FILTER_TASKS.map(task => (
                  <label key={task} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTasks.includes(task)}
                      onChange={() => toggleTask(task)}
                      className="w-4 h-4 rounded accent-teal-600"
                    />
                    <span className="text-sm text-slate-700">{task}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Date */}
          <div>
            <label className={labelClass}>Scheduled Date</label>
            <input {...register('scheduled_date')} type="date" className={inputClass} />
          </div>

          {/* Technician */}
          <div>
            <label className={labelClass}>Assign Technician</label>
            <select {...register('technician_id')} className={inputClass}>
              <option value="">Unassigned</option>
              {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              {...register('notes')}
              rows={3}
              placeholder="Any extra details..."
              className={inputClass + ' resize-none'}
            />
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
        >
          {isSubmitting ? 'Scheduling...' : 'Schedule Service'}
        </button>
      </form>
    </AppShell>
  )
}

export default ServiceAdd
