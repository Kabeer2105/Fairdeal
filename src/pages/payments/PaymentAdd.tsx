import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useCustomers } from '@/hooks/useCustomers'
import { useAddPayment } from '@/hooks/usePayments'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import CustomerSearch from '@/components/shared/CustomerSearch'
import { currentMonthYear } from '@/lib/formatters'
import { PAYMENT_METHODS } from '@/lib/constants'
import type { PaymentFormData } from '@/types'

const PaymentAdd = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: customers = [] } = useCustomers()
  const addPayment = useAddPayment()

  const { register, handleSubmit, watch, setValue, formState: { isSubmitting, errors } } = useForm<PaymentFormData>({
    defaultValues: {
      customer_id: searchParams.get('customer') ?? '',
      month_year: currentMonthYear(),
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'Cash',
    },
  })

  const selectedCustomerId = watch('customer_id')
  const selectedCustomer = customers.find(c => c.id === selectedCustomerId)

  const onSubmit = async (data: PaymentFormData) => {
    await addPayment.mutateAsync({
      ...data,
      amount: selectedCustomer?.monthly_rent ?? data.amount,
    })
    navigate('/payments')
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-sm font-medium text-slate-700 mb-1.5"

  return (
    <AppShell>
      <PageHeader title="Record Payment" backTo="/payments" />

      <form onSubmit={handleSubmit(onSubmit as any)} className="px-4 md:px-6 py-4 space-y-4 pb-8">
        <div className="bg-white rounded-2xl p-4 space-y-4">

          <div>
            <label className={labelClass}>Customer *</label>
            <CustomerSearch
              customers={customers}
              value={selectedCustomerId}
              onChange={id => setValue('customer_id', id, { shouldValidate: true })}
            />
            <input type="hidden" {...register('customer_id', { required: true })} />
          </div>

          {selectedCustomer && (
            <div className="bg-teal-50 rounded-xl px-3.5 py-2.5 text-sm text-teal-700">
              Monthly rent: <strong>{selectedCustomer.monthly_rent?.toLocaleString() ?? 0} TSh</strong>
            </div>
          )}

          <div>
            <label className={labelClass}>Amount (TSh) *</label>
            <input
              {...register('amount', { required: true, valueAsNumber: true })}
              type="number"
              defaultValue={selectedCustomer?.monthly_rent ?? ''}
              placeholder="e.g. 15000"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Payment Method *</label>
            <select {...register('payment_method')} className={inputClass}>
              {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div>
            <label className={labelClass}>Payment Date</label>
            <input {...register('payment_date')} type="date" className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Month</label>
            <input
              {...register('month_year', {
                validate: v =>
                  !selectedCustomer?.installation_date ||
                  v >= selectedCustomer.installation_date.slice(0, 7) ||
                  `Cannot record payment before installation (${selectedCustomer.installation_date.slice(0, 7)})`
              })}
              type="month"
              min={selectedCustomer?.installation_date?.slice(0, 7)}
              className={inputClass}
            />
            {errors.month_year && (
              <p className="text-xs text-red-500 mt-1">{errors.month_year.message}</p>
            )}
          </div>
        </div>

        {addPayment.error && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            <p className="text-sm text-red-600">Failed to record payment. That month may already exist for this customer.</p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !selectedCustomerId}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
        >
          {isSubmitting ? 'Saving...' : 'Record Payment'}
        </button>
      </form>
    </AppShell>
  )
}

export default PaymentAdd
