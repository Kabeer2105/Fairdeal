import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, User, Lock } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'

const AccountSettings = () => {
  const { profile, isAdmin } = useAuth()

  const [nameSuccess, setNameSuccess] = useState(false)
  const [nameError, setNameError]     = useState('')
  const [pwSuccess, setPwSuccess]     = useState(false)
  const [pwError, setPwError]         = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew]         = useState(false)

  const nameForm = useForm({ defaultValues: { full_name: profile?.full_name ?? '' } })
  const pwForm   = useForm<{ current_password: string; new_password: string; confirm_password: string }>()

  const inputClass = "w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
  const labelClass = "block text-xs font-medium text-slate-500 mb-1"

  const handleNameSave = async ({ full_name }: { full_name: string }) => {
    setNameError('')
    setNameSuccess(false)
    if (!full_name.trim()) { setNameError('Name cannot be empty'); return }
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: full_name.trim() })
      .eq('id', profile!.id)
    if (error) { setNameError(error.message); return }
    setNameSuccess(true)
    setTimeout(() => setNameSuccess(false), 3000)
  }

  const handlePasswordSave = async (data: { current_password: string; new_password: string; confirm_password: string }) => {
    setPwError('')
    setPwSuccess(false)
    if (data.new_password.length < 8) { setPwError('New password must be at least 8 characters'); return }
    if (data.new_password !== data.confirm_password) { setPwError('Passwords do not match'); return }

    // Re-authenticate with current password first
    const { data: userData } = await supabase.auth.getUser()
    const email = userData.user?.email
    if (!email) { setPwError('Could not get current user'); return }

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: data.current_password })
    if (signInError) { setPwError('Current password is incorrect'); return }

    const { error } = await supabase.auth.updateUser({ password: data.new_password })
    if (error) { setPwError(error.message); return }

    setPwSuccess(true)
    pwForm.reset()
    setTimeout(() => setPwSuccess(false), 3000)
  }

  return (
    <AppShell>
      <PageHeader title="Account Settings" backTo="/more" />

      <div className="px-4 md:px-6 py-4 space-y-4 pb-8">

        {/* Change Name */}
        <div className="bg-white rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <User size={15} className="text-teal-600" />
            <p className="text-sm font-semibold text-slate-800">Display Name</p>
          </div>
          <form onSubmit={nameForm.handleSubmit(handleNameSave)} className="space-y-3">
            <div>
              <label className={labelClass}>Full Name</label>
              <input {...nameForm.register('full_name')} className={inputClass} />
            </div>
            {nameError   && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{nameError}</p>}
            {nameSuccess && <p className="text-xs text-teal-600 bg-teal-50 px-3 py-2 rounded-lg">Name updated successfully</p>}
            <button
              type="submit"
              disabled={nameForm.formState.isSubmitting}
              className="w-full bg-teal-600 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-60"
            >
              {nameForm.formState.isSubmitting ? 'Saving...' : 'Save Name'}
            </button>
          </form>
        </div>

        {/* Change Password — admins only. Technician passwords are set by admin
            and cannot be changed by the technician themselves. */}
        {isAdmin && (
        <div className="bg-white rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Lock size={15} className="text-teal-600" />
            <p className="text-sm font-semibold text-slate-800">Change Password</p>
          </div>
          <form onSubmit={pwForm.handleSubmit(handlePasswordSave)} className="space-y-3">
            <div>
              <label className={labelClass}>Current Password</label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  {...pwForm.register('current_password', { required: true })}
                  className={inputClass}
                />
                <button type="button" onClick={() => setShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <div>
              <label className={labelClass}>New Password</label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  {...pwForm.register('new_password', { required: true })}
                  placeholder="Min. 8 characters"
                  className={inputClass}
                />
                <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <div>
              <label className={labelClass}>Confirm New Password</label>
              <input
                type="password"
                {...pwForm.register('confirm_password', { required: true })}
                className={inputClass}
              />
            </div>
            {pwError   && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{pwError}</p>}
            {pwSuccess && <p className="text-xs text-teal-600 bg-teal-50 px-3 py-2 rounded-lg">Password changed successfully</p>}
            <button
              type="submit"
              disabled={pwForm.formState.isSubmitting}
              className="w-full bg-teal-600 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-60"
            >
              {pwForm.formState.isSubmitting ? 'Updating...' : 'Change Password'}
            </button>
          </form>
        </div>
        )}

      </div>
    </AppShell>
  )
}

export default AccountSettings
