import { useState } from 'react'
import { Trash2, RotateCcw, X } from 'lucide-react'
import { useCustomers, useRestoreCustomer, useHardDeleteCustomer } from '@/hooks/useCustomers'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/formatters'

const Trash = () => {
  const { data: deleted = [], isLoading } = useCustomers(true)
  const restore = useRestoreCustomer()
  const hardDelete = useHardDeleteCustomer()
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const trashedCustomers = deleted.filter(c => c.deleted_at)

  return (
    <AppShell>
      <PageHeader title="Trash Bin" subtitle={`${trashedCustomers.length} deleted`} backTo="/more" />

      <div className="px-4 pt-3 pb-8">
        {isLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1,2].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
          </div>
        ) : trashedCustomers.length === 0 ? (
          <EmptyState icon={Trash2} title="Trash is empty" description="Deleted customers will appear here" />
        ) : (
          <div className="space-y-2">
            {trashedCustomers.map(c => (
              <div key={c.id} className="bg-white rounded-xl p-4 flex items-center gap-3 border border-slate-100">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-800 text-sm">{c.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Deleted {c.deleted_at ? formatDate(c.deleted_at) : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => restore.mutate(c.id)}
                    className="p-2 rounded-lg bg-teal-50 text-teal-600 hover:bg-teal-100"
                    title="Restore"
                  >
                    <RotateCcw size={16} />
                  </button>
                  <button
                    onClick={() => setConfirmId(c.id)}
                    className="p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                    title="Delete permanently"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Permanently Delete"
        message="This cannot be undone. All data for this customer will be lost forever."
        confirmLabel="Delete Forever"
        destructive
        onConfirm={() => { if (confirmId) hardDelete.mutate(confirmId); setConfirmId(null) }}
        onCancel={() => setConfirmId(null)}
      />
    </AppShell>
  )
}

export default Trash
