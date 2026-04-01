import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, ShoppingBag, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { useSales, useDeleteSale, useUpdateSale } from '@/hooks/useSales'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { formatTSh, formatDate } from '@/lib/formatters'
import { openWhatsApp } from '@/lib/whatsapp'
import type { Sale } from '@/types'

const SalesList = () => {
  const navigate = useNavigate()
  const { data: sales = [], isLoading } = useSales()
  const deleteSale = useDeleteSale()
  const updateSale = useUpdateSale()

  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editSale, setEditSale] = useState<Sale | null>(null)

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  const totalRevenue = sales.reduce((sum, s) => sum + (s.sale_price ?? 0), 0)

  return (
    <AppShell>
      <PageHeader
        title="Sales"
        subtitle={`${sales.length} records`}
        right={
          <button
            onClick={() => navigate('/sales/add')}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add Sale
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-3">
        {/* Summary */}
        {sales.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Total Sales</p>
              <p className="text-2xl font-bold text-slate-800">{sales.length}</p>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-100">
              <p className="text-xs text-slate-500 mb-1">Total Revenue</p>
              <p className="text-2xl font-bold text-teal-600">{formatTSh(totalRevenue)}</p>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-20" />)}
          </div>
        ) : sales.length === 0 ? (
          <EmptyState
            icon={ShoppingBag}
            title="No sales recorded"
            description="Machine sale records will appear here"
            action={
              <button onClick={() => navigate('/sales/add')} className="bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-full">
                Add Sale
              </button>
            }
          />
        ) : (
          <div className="space-y-2">
            {sales.map(sale => (
              <div key={sale.id} className="bg-white rounded-xl p-4 border border-slate-100">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                    <span className="text-teal-700 font-bold text-sm">{sale.buyer_name.charAt(0)}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 text-sm truncate">{sale.buyer_name}</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {sale.machine_model && `${sale.machine_model} · `}
                          {formatDate(sale.sale_date)}
                        </p>
                        {sale.buyer_phone && (
                          <p className="text-xs text-slate-500 mt-0.5">{sale.buyer_phone}</p>
                        )}
                        {sale.notes && (
                          <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{sale.notes}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        {sale.sale_price ? (
                          <p className="text-sm font-bold text-teal-600">{formatTSh(sale.sale_price)}</p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex gap-2 mt-3">
                      {(sale.buyer_whatsapp || sale.buyer_phone) && (
                        <button
                          onClick={() => openWhatsApp(sale.buyer_whatsapp || sale.buyer_phone!, '')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-50 border border-green-200 text-green-700 text-xs font-medium"
                        >
                          <MessageCircle size={13} /> WhatsApp
                        </button>
                      )}
                      <button
                        onClick={() => setEditSale(sale)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-medium"
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        onClick={() => setDeleteId(sale.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 border border-red-100 text-red-500 text-xs font-medium"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      <Modal isOpen={!!editSale} title="Edit Sale" onClose={() => setEditSale(null)}>
        {editSale && (
          <div className="space-y-3">
            <div>
              <label className={labelClass}>Buyer Name</label>
              <input value={editSale.buyer_name} onChange={e => setEditSale(s => s ? { ...s, buyer_name: e.target.value } : s)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input value={editSale.buyer_phone ?? ''} onChange={e => setEditSale(s => s ? { ...s, buyer_phone: e.target.value } : s)} className={inputClass} placeholder="+255..." />
            </div>
            <div>
              <label className={labelClass}>WhatsApp <span className="text-slate-400 font-normal">(if different)</span></label>
              <input value={editSale.buyer_whatsapp ?? ''} onChange={e => setEditSale(s => s ? { ...s, buyer_whatsapp: e.target.value } : s)} className={inputClass} placeholder="+255..." />
            </div>
            <div>
              <label className={labelClass}>Machine Model</label>
              <input value={editSale.machine_model ?? ''} onChange={e => setEditSale(s => s ? { ...s, machine_model: e.target.value } : s)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Sale Price (TSh)</label>
              <input type="number" value={editSale.sale_price ?? ''} onChange={e => setEditSale(s => s ? { ...s, sale_price: Number(e.target.value) } : s)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Sale Date</label>
              <input type="date" value={editSale.sale_date} onChange={e => setEditSale(s => s ? { ...s, sale_date: e.target.value } : s)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Notes</label>
              <textarea value={editSale.notes ?? ''} onChange={e => setEditSale(s => s ? { ...s, notes: e.target.value } : s)} rows={2} className={inputClass + ' resize-none'} />
            </div>
            <button
              onClick={async () => { await updateSale.mutateAsync(editSale); setEditSale(null) }}
              disabled={updateSale.isPending}
              className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {updateSale.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete Sale"
        message="This will permanently delete this sale record."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { if (deleteId) deleteSale.mutate(deleteId); setDeleteId(null) }}
        onCancel={() => setDeleteId(null)}
      />
    </AppShell>
  )
}

export default SalesList
