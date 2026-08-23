import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, Pencil, Trash2, Eye, EyeOff, RefreshCw, ChevronRight, KeyRound, Wrench, Droplets } from 'lucide-react'
import { useTechnicians, useAddTechnician, useUpdateTechnician, useDeleteTechnician, useResetTechnicianPassword } from '@/hooks/useTechnicians'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { AREAS } from '@/lib/constants'
import type { Technician } from '@/types'

const generatePassword = () => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

type EditForm = { id: string; name: string; primary_areas: string[]; service_types: string[] }

const SERVICE_TYPE_OPTIONS = [
  { value: 'complaints', label: 'Troubleshooting & Installations', icon: Wrench },
  { value: 'candle_filter', label: 'Candle Filter Services', icon: Droplets },
]

const Technicians = () => {
  const navigate = useNavigate()
  const { data: technicians = [], isLoading } = useTechnicians()
  const addTechnician = useAddTechnician()
  const updateTechnician = useUpdateTechnician()
  const deleteTechnician = useDeleteTechnician()
  const resetPassword = useResetTechnicianPassword()

  const [addOpen, setAddOpen] = useState(false)
  const [editTech, setEditTech] = useState<EditForm | null>(null)
  const [resetTech, setResetTech] = useState<{ id: string; name: string } | null>(null)
  const [resetPwForm, setResetPwForm] = useState({ password: generatePassword() })
  const [resetError, setResetError] = useState('')
  const [resetSuccess, setResetSuccess] = useState(false)
  const [showResetPw, setShowResetPw] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')

  // Add form state
  const [form, setForm] = useState({ name: '', password: generatePassword() })

  const openEdit = (tech: Technician) => {
    setEditTech({
      id: tech.id,
      name: tech.name,
      primary_areas: tech.primary_areas ?? [],
      service_types: tech.service_types ?? [],
    })
  }

  const toggleArea = (area: string) => {
    setEditTech(t => {
      if (!t) return t
      const has = t.primary_areas.includes(area)
      return { ...t, primary_areas: has ? t.primary_areas.filter(a => a !== area) : [...t.primary_areas, area] }
    })
  }

  const toggleServiceType = (type: string) => {
    setEditTech(t => {
      if (!t) return t
      const has = t.service_types.includes(type)
      return { ...t, service_types: has ? t.service_types.filter(s => s !== type) : [...t.service_types, type] }
    })
  }

  const handleAdd = async () => {
    setError('')
    if (!form.name.trim() || !form.password.trim()) {
      setError('Name and password are required')
      return
    }
    try {
      await addTechnician.mutateAsync(form)
      setAddOpen(false)
      setForm({ name: '', password: generatePassword() })
    } catch (e: any) {
      setError(e.message ?? 'Failed to create technician account')
    }
  }

  const handleUpdate = async () => {
    if (!editTech) return
    await updateTechnician.mutateAsync({
      id: editTech.id,
      name: editTech.name,
      primary_areas: editTech.primary_areas,
      service_types: editTech.service_types,
    })
    setEditTech(null)
  }

  const handleResetPassword = async () => {
    if (!resetTech) return
    setResetError('')
    setResetSuccess(false)
    if (resetPwForm.password.length < 6) {
      setResetError('Password must be at least 6 characters')
      return
    }
    try {
      await resetPassword.mutateAsync({ technicianId: resetTech.id, newPassword: resetPwForm.password })
      setResetSuccess(true)
    } catch (e: any) {
      setResetError(e.message ?? 'Failed to reset password')
    }
  }

  const closeResetModal = () => {
    setResetTech(null)
    setResetError('')
    setResetSuccess(false)
    setResetPwForm({ password: generatePassword() })
  }

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  return (
    <AppShell>
      <PageHeader
        title="Technicians"
        subtitle={`${technicians.length} total`}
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
            {[1,2].map(i => <div key={i} className="bg-white rounded-xl h-20" />)}
          </div>
        ) : technicians.length === 0 ? (
          <EmptyState icon={Users} title="No technicians yet" description="Add your first technician to start assigning services" />
        ) : (
          <div className="space-y-2">
            {technicians.map(tech => {
              const types = tech.service_types ?? []
              const areas = tech.primary_areas ?? []
              return (
                <div key={tech.id} className="bg-white rounded-xl p-4 border border-slate-100">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => navigate(`/technicians/${tech.id}`)}
                      title="View service history"
                      className="flex-1 min-w-0 flex items-center gap-3 text-left"
                    >
                      <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                        <span className="text-teal-700 font-bold text-sm">{tech.name.charAt(0)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-900 text-sm">{tech.name}</p>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {types.length === 0 ? (
                            <span className="text-xs text-slate-400">No service type set</span>
                          ) : (
                            types.map(t => (
                              <span key={t} className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700">
                                {t === 'complaints' ? <Wrench size={10} /> : <Droplets size={10} />}
                                {t === 'complaints' ? 'Troubleshooting' : 'Candle Filter'}
                              </span>
                            ))
                          )}
                          {areas.length > 0 && (
                            <span className="text-xs text-slate-400 truncate">· {areas.join(', ')}</span>
                          )}
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-slate-300 shrink-0" />
                    </button>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setResetTech({ id: tech.id, name: tech.name })}
                        title="Reset password"
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                      >
                        <KeyRound size={15} />
                      </button>
                      <button
                        onClick={() => openEdit(tech)}
                        title="Edit technician"
                        className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-600"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setDeleteId(tech.id)}
                        title="Remove technician"
                        className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add Technician Modal */}
      <Modal isOpen={addOpen} title="Add Technician" onClose={() => { setAddOpen(false); setError('') }}>
        <div className="space-y-3">
          <div>
            <label className={labelClass}>Full Name *</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Kulwa Hassan" className={inputClass} />
          </div>
          <p className="text-xs text-slate-400">The technician will sign in with their name and the password below.</p>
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
                <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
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
            disabled={addTechnician.isPending}
            className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
          >
            {addTechnician.isPending ? 'Creating account...' : 'Add Technician'}
          </button>
        </div>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editTech} title="Edit Technician" onClose={() => setEditTech(null)}>
        {editTech && (
          <div className="space-y-4">
            <div>
              <label className={labelClass}>Display Name</label>
              <input value={editTech.name} onChange={e => setEditTech(t => t ? { ...t, name: e.target.value } : t)} className={inputClass} />
              <p className="text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg mt-2">
                Changing the name only updates how they appear in the app — login uses the original name.
              </p>
            </div>

            <div>
              <label className={labelClass}>Service Types</label>
              <div className="space-y-2">
                {SERVICE_TYPE_OPTIONS.map(opt => {
                  const Icon = opt.icon
                  const checked = editTech.service_types.includes(opt.value)
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleServiceType(opt.value)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm text-left transition-colors ${
                        checked ? 'bg-teal-50 border-teal-300 text-teal-800' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Icon size={15} className={checked ? 'text-teal-600' : 'text-slate-400'} />
                      {opt.label}
                      {checked && <span className="ml-auto text-teal-600 text-xs font-medium">✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label className={labelClass}>Primary Areas</label>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {AREAS.map(area => {
                  const checked = editTech.primary_areas.includes(area)
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => toggleArea(area)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                        checked ? 'bg-teal-600 text-white border-teal-600' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {area}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              onClick={handleUpdate}
              disabled={updateTechnician.isPending}
              className="w-full bg-teal-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {updateTechnician.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </Modal>

      {/* Reset Password Modal */}
      <Modal isOpen={!!resetTech} title={`Reset password for ${resetTech?.name ?? ''}`} onClose={closeResetModal}>
        {resetTech && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Set a new password for this technician. Their account, name, and service history are preserved.
              They will need to use this new password to sign in next time.
            </p>
            <div>
              <label className={labelClass}>New Password *</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    value={resetPwForm.password}
                    onChange={e => setResetPwForm({ password: e.target.value })}
                    className={inputClass}
                  />
                  <button type="button" onClick={() => setShowResetPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    {showResetPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setResetPwForm({ password: generatePassword() })}
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                  title="Generate password"
                >
                  <RefreshCw size={15} />
                </button>
              </div>
            </div>
            {resetError   && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{resetError}</p>}
            {resetSuccess && <p className="text-xs text-teal-600 bg-teal-50 px-3 py-2 rounded-lg">Password updated. Make sure to share the new password with them.</p>}
            <button
              onClick={handleResetPassword}
              disabled={resetPassword.isPending}
              className="w-full bg-amber-500 hover:bg-amber-600 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-60"
            >
              {resetPassword.isPending ? 'Resetting...' : resetSuccess ? 'Done' : 'Reset Password'}
            </button>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteId}
        title="Remove Technician"
        message="This will remove the technician from the system. Their assigned services will become unassigned."
        confirmLabel="Remove"
        destructive
        onConfirm={() => { if (deleteId) deleteTechnician.mutate(deleteId); setDeleteId(null) }}
        onCancel={() => setDeleteId(null)}
      />
    </AppShell>
  )
}

export default Technicians
