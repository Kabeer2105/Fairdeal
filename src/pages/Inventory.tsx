import { useState } from 'react'
import { Package, AlertTriangle, Pencil, Trash2, Plus } from 'lucide-react'
import { useInventory, useUpdateInventoryItem, useAddInventoryItem, useDeleteInventoryItem } from '@/hooks/useInventory'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'

const Inventory = () => {
  const { data: items = [], isLoading } = useInventory()
  const updateItem = useUpdateInventoryItem()
  const addItem = useAddInventoryItem()
  const deleteItem = useDeleteInventoryItem()

  const [addOpen, setAddOpen] = useState(false)
  const [editItem, setEditItem] = useState<{ id: string; name: string; quantity: number; minimum_stock: number } | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const [addForm, setAddForm] = useState({ name: '', quantity: '', minimum_stock: '' })

  const lowStockItems = items.filter(i => i.quantity < i.minimum_stock)

  const handleAdd = async () => {
    setError('')
    const qty = Number(addForm.quantity)
    const min = Number(addForm.minimum_stock)
    if (!addForm.name.trim()) { setError('Name is required'); return }
    if (isNaN(qty) || qty < 0) { setError('Enter a valid quantity'); return }
    if (isNaN(min) || min < 0) { setError('Enter a valid minimum stock'); return }
    try {
      await addItem.mutateAsync({ name: addForm.name.trim(), quantity: qty, minimum_stock: min })
      setAddOpen(false)
      setAddForm({ name: '', quantity: '', minimum_stock: '' })
    } catch {
      setError('Failed to add item')
    }
  }

  const handleUpdate = async () => {
    if (!editItem) return
    await updateItem.mutateAsync(editItem)
    setEditItem(null)
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  return (
    <AppShell>
      <PageHeader
        title="Filter Inventory"
        subtitle={`${items.length} items`}
        backTo="/more"
        right={
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-3">
        {/* Low stock alert */}
        {lowStockItems.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-3">
            <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800">Low Stock Alert</p>
              <p className="text-xs text-amber-700 mt-0.5">
                {lowStockItems.map(i => i.name).join(', ')} {lowStockItems.length === 1 ? 'is' : 'are'} running low.
              </p>
            </div>
          </div>
        )}

        {/* Items list */}
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3, 4].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Package} title="No inventory items" description="Add filter items to track stock levels" />
        ) : (
          <div className="space-y-2">
            {items.map(item => {
              const isLow = item.quantity < item.minimum_stock
              const pct = item.minimum_stock > 0
                ? Math.min(100, Math.round((item.quantity / (item.minimum_stock * 2)) * 100))
                : 100
              return (
                <div key={item.id} className={`bg-white rounded-xl p-4 border ${isLow ? 'border-amber-200' : 'border-slate-100'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isLow ? 'bg-amber-100' : 'bg-teal-50'}`}>
                      <Package size={16} className={isLow ? 'text-amber-600' : 'text-teal-600'} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => setEditItem({ id: item.id, name: item.name, quantity: item.quantity, minimum_stock: item.minimum_stock })}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-600"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => setDeleteId(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${isLow ? 'bg-amber-400' : 'bg-teal-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className={`text-xs font-medium shrink-0 ${isLow ? 'text-amber-600' : 'text-slate-600'}`}>
                          {item.quantity} / min {item.minimum_stock}
                        </span>
                      </div>
                      {isLow && (
                        <p className="text-[10px] text-amber-600 font-medium mt-0.5">Low stock</p>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add Modal */}
      <Modal isOpen={addOpen} title="Add Inventory Item" onClose={() => { setAddOpen(false); setError(''); setAddForm({ name: '', quantity: '', minimum_stock: '' }) }}>
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Item Name *</label>
            <input value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Sediment Filter (PP)" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Current Quantity *</label>
            <input type="number" min="0" value={addForm.quantity} onChange={e => setAddForm(f => ({ ...f, quantity: e.target.value }))} placeholder="0" className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Minimum Stock (alert threshold) *</label>
            <input type="number" min="0" value={addForm.minimum_stock} onChange={e => setAddForm(f => ({ ...f, minimum_stock: e.target.value }))} placeholder="5" className={inputClass} />
          </div>
          {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
          <button
            onClick={handleAdd}
            disabled={addItem.isPending}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {addItem.isPending ? 'Adding...' : 'Add Item'}
          </button>
        </div>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editItem} title="Edit Item" onClose={() => setEditItem(null)}>
        {editItem && (
          <div className="space-y-3">
            <div>
              <label className={labelClass}>Item Name</label>
              <input value={editItem.name} onChange={e => setEditItem(i => i ? { ...i, name: e.target.value } : i)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Current Quantity</label>
              <input type="number" min="0" value={editItem.quantity} onChange={e => setEditItem(i => i ? { ...i, quantity: Number(e.target.value) } : i)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Minimum Stock</label>
              <input type="number" min="0" value={editItem.minimum_stock} onChange={e => setEditItem(i => i ? { ...i, minimum_stock: Number(e.target.value) } : i)} className={inputClass} />
            </div>
            <button
              onClick={handleUpdate}
              disabled={updateItem.isPending}
              className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {updateItem.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete Item"
        message="This will remove the item from inventory."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { if (deleteId) deleteItem.mutate(deleteId); setDeleteId(null) }}
        onCancel={() => setDeleteId(null)}
      />
    </AppShell>
  )
}

export default Inventory
