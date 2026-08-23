import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { AlertTriangle } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useTechnicians } from '@/hooks/useTechnicians'
import { useAddComplaint } from '@/hooks/useComplaints'
import { useAllInstallations } from '@/hooks/useInstallations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import CustomerSearch from '@/components/shared/CustomerSearch'
import { COMPLAINT_TYPES } from '@/lib/constants'
import type { ComplaintFormData } from '@/types'

const ComplaintAdd = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: customers = [] } = useCustomers()
  const { data: technicians = [] } = useTechnicians()
  const { data: allInstallations = [] } = useAllInstallations()
  const addComplaint = useAddComplaint()

  const [selectedCustomerId, setSelectedCustomerId] = useState(searchParams.get('customer') ?? '')
  const [priority, setPriority] = useState(false)
  const [error, setError] = useState('')

  // Build serial-by-customer map for search
  const serialsByCustomer: Record<string, string[]> = {}
  for (const inst of allInstallations) {
    if (!inst.ro_serial_number) continue
    if (!serialsByCustomer[inst.customer_id]) serialsByCustomer[inst.customer_id] = []
    if (!serialsByCustomer[inst.customer_id].includes(inst.ro_serial_number))
      serialsByCustomer[inst.customer_id].push(inst.ro_serial_number)
  }

  const { register, handleSubmit, formState: { isSubmitting } } = useForm<ComplaintFormData>({
    defaultValues: { type: 'Low Water Pressure' },
  })

  const onSubmit = async (data: ComplaintFormData) => {
    setError('')
    if (!selectedCustomerId) { setError('Please select a customer'); return }
    try {
      await addComplaint.mutateAsync({ ...data, customer_id: selectedCustomerId, priority } as any)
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

          {/* Customer */}
          <div>
            <label className={labelClass}>Customer *</label>
            <CustomerSearch
              customers={customers}
              value={selectedCustomerId}
              onChange={setSelectedCustomerId}
              placeholder="Search by name, area or serial..."
              serialsByCustomer={serialsByCustomer}
            />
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

          {/* Priority */}
          <div>
            <button
              type="button"
              onClick={() => setPriority(v => !v)}
              className={`flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                priority
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <AlertTriangle size={16} className={priority ? 'text-red-500' : 'text-slate-400'} />
              {priority ? 'Priority complaint' : 'Mark as priority'}
            </button>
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
          disabled={isSubmitting || !selectedCustomerId}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
        >
          {isSubmitting ? 'Adding...' : 'Add Complaint'}
        </button>
      </form>
    </AppShell>
  )
}

export default ComplaintAdd
