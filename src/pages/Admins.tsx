import { useState } from 'react'
import { ShieldCheck, Eye, EyeOff, RefreshCw, Pencil } from 'lucide-react'
import { useAdmins, useAddAdmin, useUpdateAdmin } from '@/hooks/useAdmins'
import { useAuth } from '@/context/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/EmptyState'

const generatePassword = () => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

const Admins = () => {
  const { profile: currentProfile } = useAuth()
  const { data: admins = [], isLoading } = useAdmins()
  const addAdmin    = useAddAdmin()
  const updateAdmin = useUpdateAdmin()

  const [addOpen, setAddOpen]   = useState(false)
  const [editAdmin, setEditAdmin] = useState<{ id: string; full_name: string } | null>(null)
  const [showPw, setShowPw]     = useState(false)
  const [error, setError]       = useState('')
  const [form, setForm]         = useState({ name: '', username: '', password: generatePassword() })

  const handleAdd = async () => {
    setError('')
    if (!form.name.trim() || !form.username.trim() || !form.password.trim()) {
      setError('Name, username and password are required')
      return
    }
    try {
      await addAdmin.mutateAsync(form)
      setAddOpen(false)
      setForm({ name: '', username: '', password: generatePassword() })
    } catch (e: any) {
      setError(e.message ?? 'Failed to create admin account')
    }
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  return (
    <AppShell>
      <PageHeader
        title="Admins"
        subtitle={`${admins.length} total`}
        backTo="/more"
        right={
          <button
            onClick={() => setAddOpen(true)}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            + Add
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 pb-8">
        {isLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
          </div>
        ) : admins.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No admins found" />
        ) : (
          <div className="space-y-2">
            {admins.map(admin => (
              <div key={admin.id} className="bg-white rounded-xl p-4 border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                    <span className="text-teal-700 font-bold text-sm">
                      {(admin.full_name ?? '?').charAt(0)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900 text-sm">{admin.full_name ?? '—'}</p>
                      {admin.id === currentProfile?.id && (
                        <span className="text-[10px] bg-teal-100 text-teal-700 font-semibold px-1.5 py-0.5 rounded-full">You</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 capitalize">{admin.role}</p>
                  </div>
                  <button
                    onClick={() => setEditAdmin({ id: admin.id, full_name: admin.full_name ?? '' })}
                    className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-600"
                  >
                    <Pencil size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal isOpen={addOpen} title="Add Admin" onClose={() => { setAddOpen(false); setError('') }}>
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Full Name *</label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Ahmed Salim"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Username *</label>
            <div className="relative">
              <input
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                placeholder="e.g. ahmed"
                className={inputClass}
              />
              {form.username && !form.username.includes('@') && (
                <p className="text-xs text-slate-400 mt-1">Will login as: {form.username}@fairdeal.tech</p>
              )}
            </div>
          </div>
          <div>
            <label className={labelClass}>Password *</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, password: generatePassword() }))}
                className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                title="Generate password"
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          <button
            onClick={handleAdd}
            disabled={addAdmin.isPending}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {addAdmin.isPending ? 'Creating account...' : 'Add Admin'}
          </button>
        </div>
      </Modal>

      {/* Edit Name Modal */}
      <Modal isOpen={!!editAdmin} title="Edit Admin" onClose={() => setEditAdmin(null)}>
        {editAdmin && (
          <div className="space-y-3">
            <div>
              <label className={labelClass}>Full Name</label>
              <input
                value={editAdmin.full_name}
                onChange={e => setEditAdmin(a => a ? { ...a, full_name: e.target.value } : a)}
                className={inputClass}
              />
            </div>
            <p className="text-xs text-slate-400">To change the password, use Account Settings from the More menu.</p>
            <button
              onClick={async () => {
                await updateAdmin.mutateAsync(editAdmin)
                setEditAdmin(null)
              }}
              disabled={updateAdmin.isPending}
              className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {updateAdmin.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </Modal>
    </AppShell>
  )
}

export default Admins
