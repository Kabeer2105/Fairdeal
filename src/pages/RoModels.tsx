import { useState } from 'react'
import { Cpu, Plus, Pencil, Trash2 } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { useRoModels, useAddRoModel, useUpdateRoModel, useDeleteRoModel } from '@/hooks/useRoModels'
import type { RoModel } from '@/types'

const RoModels = () => {
  const { data: models = [], isLoading } = useRoModels()
  const addModel = useAddRoModel()
  const updateModel = useUpdateRoModel()
  const deleteModel = useDeleteRoModel()

  const [addOpen, setAddOpen] = useState(false)
  const [editModel, setEditModel] = useState<RoModel | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"

  const handleAdd = async () => {
    if (!newName.trim()) return
    await addModel.mutateAsync(newName.trim())
    setNewName('')
    setAddOpen(false)
  }

  const handleUpdate = async () => {
    if (!editModel || !editModel.name.trim()) return
    await updateModel.mutateAsync({ id: editModel.id, name: editModel.name.trim() })
    setEditModel(null)
  }

  return (
    <AppShell>
      <PageHeader
        title="RO Models"
        backTo="/more"
        subtitle={`${models.length} models`}
        right={
          <button
            onClick={() => { setNewName(''); setAddOpen(true) }}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 pt-3 pb-8">
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-14" />)}
          </div>
        ) : models.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="No RO models yet"
            description="Add machine models used in your rentals"
            action={
              <button onClick={() => setAddOpen(true)} className="bg-teal-600 text-white text-sm font-medium px-4 py-2 rounded-full">
                Add Model
              </button>
            }
          />
        ) : (
          <div className="bg-white rounded-2xl overflow-hidden divide-y divide-slate-100">
            {models.map(model => (
              <div key={model.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
                  <Cpu size={15} className="text-teal-600" />
                </div>
                <span className="flex-1 text-sm font-medium text-slate-800">{model.name}</span>
                <button
                  onClick={() => setEditModel({ ...model })}
                  className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => setDeleteId(model.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Modal */}
      <Modal isOpen={addOpen} title="Add RO Model" onClose={() => setAddOpen(false)}>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Model Name</label>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="e.g. Kent Grand Plus"
              className={inputClass}
              autoFocus
              onKeyDown={e => { if (e.key === 'Enter') handleAdd() }}
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={addModel.isPending || !newName.trim()}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {addModel.isPending ? 'Adding...' : 'Add Model'}
          </button>
        </div>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editModel} title="Edit RO Model" onClose={() => setEditModel(null)}>
        {editModel && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Model Name</label>
              <input
                value={editModel.name}
                onChange={e => setEditModel(m => m ? { ...m, name: e.target.value } : m)}
                className={inputClass}
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleUpdate() }}
              />
            </div>
            <button
              onClick={handleUpdate}
              disabled={updateModel.isPending || !editModel.name.trim()}
              className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {updateModel.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Delete RO Model"
        message="This will remove the model from the dropdown. Existing customers with this model are unaffected."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { if (deleteId) deleteModel.mutate(deleteId); setDeleteId(null) }}
        onCancel={() => setDeleteId(null)}
      />
    </AppShell>
  )
}

export default RoModels
