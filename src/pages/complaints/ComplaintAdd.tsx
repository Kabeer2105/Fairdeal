import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useCustomers } from '@/hooks/useCustomers'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAddComplaint } from '@/hooks/useComplaints'
import { useLocations } from '@/hooks/useLocations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { COMPLAINT_TYPES } from '@/lib/constants'
import type { ComplaintFormData } from '@/types'

const ComplaintAdd = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: customers = [] } = useCustomers()
  const { data: technicians = [] } = useTechnicians()
  const { data: locations = [] } = useLocations()
  const addComplaint = useAddComplaint()

  const [locationFilter, setLocationFilter] = useState('')
  const [error, setError] = useState('')

  const { register, handleSubmit, formState: { isSubmitting } } = useForm<ComplaintFormData>({
    defaultValues: {
      customer_id: searchParams.get('customer') ?? '',
      type: 'Low Water Pressure',
    },
  })

  const filteredCustomers = locationFilter
    ? customers.filter(c => c.area === locationFilter)
    : customers

  const onSubmit = async (data: ComplaintFormData) => {
    setError('')
    if (!data.customer_id) { setError('Please select a customer'); return }
    try {
      await addComplaint.mutateAsync(data)
      navigate('/complaints')
    } catch {
      setError('Failed to add complaint. Please try again.')
    }
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-sm font-medium text-slate-700 mb-1.5"

  return (
    <AppShell>
      <PageHeader title="Add Complaint" backTo="/complaints" />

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

          {/* Complaint type */}
          <div>
            <label className={labelClass}>Complaint Type *</label>
            <select {...register('type')} className={inputClass}>
              {COMPLAINT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {/* Description */}
          <div>
            <label className={labelClass}>Description</label>
            <textarea
              {...register('description')}
              rows={3}
              placeholder="Describe the issue..."
              className={inputClass + ' resize-none'}
            />
          </div>

          {/* Technician */}
          <div>
            <label className={labelClass}>Assign Technician</label>
            <select {...register('technician_id')} className={inputClass}>
              <option value="">Unassigned</option>
              {technicians.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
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
          {isSubmitting ? 'Adding...' : 'Add Complaint'}
        </button>
      </form>
    </AppShell>
  )
}

export default ComplaintAdd
