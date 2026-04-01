import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAddSale } from '@/hooks/useSales'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'

const SaleAdd = () => {
  const navigate = useNavigate()
  const addSale = useAddSale()

  const [form, setForm] = useState({
    buyer_name: '',
    buyer_phone: '',
    buyer_whatsapp: '',
    machine_model: '',
    sale_price: '',
    sale_date: new Date().toISOString().split('T')[0],
    notes: '',
  })
  const [error, setError] = useState('')

  const fmt = (p: string) => p ? (p.startsWith('+') ? p : `+255${p.replace(/^0/, '')}`) : ''

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!form.buyer_name.trim()) { setError('Buyer name is required'); return }
    try {
      await addSale.mutateAsync({
        buyer_name: form.buyer_name.trim(),
        buyer_phone: fmt(form.buyer_phone) || undefined,
        buyer_whatsapp: fmt(form.buyer_whatsapp) || undefined,
        machine_model: form.machine_model.trim() || undefined,
        sale_price: form.sale_price ? Number(form.sale_price) : undefined,
        sale_date: form.sale_date,
        notes: form.notes.trim() || undefined,
      })
      navigate('/sales')
    } catch {
      setError('Failed to record sale. Please try again.')
    }
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-sm font-medium text-slate-700 mb-1.5"

  return (
    <AppShell>
      <PageHeader title="Record Sale" backTo="/sales" />

      <form onSubmit={handleSubmit} className="px-4 md:px-6 py-4 space-y-4 pb-8">
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Buyer Info</h2>

          <div>
            <label className={labelClass}>Buyer Name *</label>
            <input
              value={form.buyer_name}
              onChange={e => setForm(f => ({ ...f, buyer_name: e.target.value }))}
              placeholder="e.g. John Mwangi"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Phone Number</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">+255</span>
              <input
                value={form.buyer_phone}
                onChange={e => setForm(f => ({ ...f, buyer_phone: e.target.value }))}
                placeholder="712 345 678"
                className={`${inputClass} pl-14`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>WhatsApp Number <span className="text-slate-400 font-normal">(if different)</span></label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">+255</span>
              <input
                value={form.buyer_whatsapp}
                onChange={e => setForm(f => ({ ...f, buyer_whatsapp: e.target.value }))}
                placeholder="712 345 678"
                className={`${inputClass} pl-14`}
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Machine & Sale Details</h2>

          <div>
            <label className={labelClass}>Machine Model</label>
            <input
              value={form.machine_model}
              onChange={e => setForm(f => ({ ...f, machine_model: e.target.value }))}
              placeholder="e.g. Kent Grand Plus"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Sale Price (TSh)</label>
            <input
              type="number"
              value={form.sale_price}
              onChange={e => setForm(f => ({ ...f, sale_price: e.target.value }))}
              placeholder="e.g. 250000"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Sale Date</label>
            <input
              type="date"
              value={form.sale_date}
              onChange={e => setForm(f => ({ ...f, sale_date: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              rows={3}
              placeholder="Any additional info..."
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
          disabled={addSale.isPending}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm"
        >
          {addSale.isPending ? 'Saving...' : 'Record Sale'}
        </button>
      </form>
    </AppShell>
  )
}

export default SaleAdd
