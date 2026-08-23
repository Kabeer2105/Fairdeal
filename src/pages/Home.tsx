import { useState } from 'react'
import { LogOut, AlertTriangle, Download, CheckCircle2, Search, UserPlus, CreditCard, Wrench, MessageSquare, MapPin, ArrowRightCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices, useTodaySchedule, usePullNextStop } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { useInventory } from '@/hooks/useInventory'
import { useMonthlyPayments, useYearlyRevenue } from '@/hooks/usePayments'
import { useTechnicians } from '@/hooks/useTechnicians'
import { usePWAInstall } from '@/hooks/usePWAInstall'
import { useCompleteService } from '@/hooks/useServices'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { currentMonthYear, formatTSh } from '@/lib/formatters'

const today = new Date().toISOString().split('T')[0]
const weekEnd = (() => {
  const d = new Date(); d.setDate(d.getDate() + 7)
  return d.toISOString().split('T')[0]
})()

// ─── Technician View ──────────────────────────────────────────────────────────

const TechHome = () => {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()
  const { data: technicians = [] } = useTechnicians()
  const myTech = technicians.find(t => t.profile_id === profile?.id)

  const { data: todayStops = [], isLoading } = useTodaySchedule(myTech?.id)
  const { data: allServices = [] } = useServices(myTech?.id)
  const completeService = useCompleteService()
  const pullNext = usePullNextStop()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [pullError, setPullError] = useState('')

  const pending = allServices.filter(s => s.status === 'Pending')
  const upcomingCount = pending.filter(s => s.scheduled_date > today && s.scheduled_date <= weekEnd).length
  const futurePending = pending.filter(s => s.scheduled_date > today && s.batch_id)
  const overdueCount  = pending.filter(s => s.scheduled_date < today && !s.batch_id).length
  const doneTodayCount = todayStops.filter(s => s.status === 'Completed').length
  const pendingTodayCount = todayStops.filter(s => s.status === 'Pending').length

  const handlePullNext = async () => {
    if (!myTech?.id) return
    setPullError('')
    try {
      const next = await pullNext.mutateAsync({ technicianId: myTech.id })
      if (!next) setPullError('No upcoming stops to pull')
    } catch (e: any) {
      setPullError(e.message ?? 'Failed to pull next stop')
    }
  }

  return (
    <AppShell>
      {/* Mobile header */}
      <header className="md:hidden sticky top-0 z-40 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-slate-900">FairDeal RO</h1>
          <p className="text-xs text-slate-500">Technician Portal</p>
        </div>
        <button
          onClick={signOut}
          className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-50"
        >
          <LogOut size={16} />
        </button>
      </header>

      <div className="px-4 md:px-6 pt-5 pb-8 space-y-4">
        {/* Welcome banner */}
        <div className="bg-teal-600 rounded-2xl p-4 text-white">
          <p className="text-sm opacity-80">Welcome back</p>
          <p className="text-lg font-semibold mt-0.5">{profile?.full_name ?? ''}</p>
          <div className="flex gap-3 mt-3">
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{pendingTodayCount}</p>
              <p className="text-[10px] opacity-80">Remaining</p>
            </div>
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{doneTodayCount}</p>
              <p className="text-[10px] opacity-80">Done Today</p>
            </div>
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{upcomingCount}</p>
              <p className="text-[10px] opacity-80">This Week</p>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        {todayStops.length > 0 && (
          <div className="bg-white rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-slate-700">Today's Progress</p>
              <p className="text-sm font-bold text-teal-600">{doneTodayCount}/{todayStops.length}</p>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-500 rounded-full transition-all"
                style={{ width: `${(doneTodayCount / todayStops.length) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Today's stops */}
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-20" />)}
          </div>
        ) : todayStops.length === 0 ? (
          <div className="flex flex-col items-center py-10 gap-3">
            <div className="w-14 h-14 rounded-full bg-teal-100 flex items-center justify-center">
              <CheckCircle2 size={28} className="text-teal-600" />
            </div>
            <p className="text-sm font-semibold text-slate-700">No stops today</p>
            <p className="text-xs text-slate-400">
              {futurePending.length > 0 ? `${futurePending.length} scheduled in upcoming days` : 'All caught up!'}
            </p>
            {futurePending.length > 0 && (
              <button
                onClick={handlePullNext}
                disabled={pullNext.isPending}
                className="flex items-center gap-2 mt-1 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold disabled:opacity-60"
              >
                <ArrowRightCircle size={14} />
                {pullNext.isPending ? 'Pulling...' : 'Pull Next Stop'}
              </button>
            )}
            {pullError && <p className="text-xs text-red-500">{pullError}</p>}
            {upcomingCount > 0 && (
              <button onClick={() => navigate('/services')} className="text-xs text-teal-600 font-medium">
                View full schedule →
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Today · {todayStops[0]?.customer?.area}
            </p>
            {todayStops.map((s, idx) => (
              <div
                key={s.id}
                className={`bg-white rounded-xl p-4 border ${s.status === 'Completed' ? 'border-teal-100 opacity-60' : 'border-slate-100'}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                    s.status === 'Completed' ? 'bg-teal-100 text-teal-600' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {s.status === 'Completed' ? '✓' : idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 text-sm">{s.customer?.name ?? 'Unknown'}</p>
                    {s.customer?.address && (
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                        <MapPin size={10} className="shrink-0" />{s.customer.address}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 mt-0.5">{s.customer?.phone}</p>
                  </div>
                  {s.status === 'Completed' ? (
                    <span className="text-xs bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full font-medium shrink-0">Done</span>
                  ) : (
                    <button
                      onClick={() => setConfirmId(s.id)}
                      className="shrink-0 px-3 py-1.5 bg-teal-600 text-white text-xs font-semibold rounded-xl"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            ))}
            {pendingTodayCount === 0 && futurePending.length > 0 && (
              <button
                onClick={handlePullNext}
                disabled={pullNext.isPending}
                className="w-full flex items-center justify-center gap-2 mt-2 px-4 py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold disabled:opacity-60"
              >
                <ArrowRightCircle size={15} />
                {pullNext.isPending ? 'Pulling...' : 'Pull Next Stop'}
              </button>
            )}
            {pullError && <p className="text-xs text-red-500 text-center">{pullError}</p>}
            <button
              onClick={() => navigate('/services')}
              className="w-full text-center text-xs text-teal-600 font-medium py-2"
            >
              View full schedule →
            </button>
          </div>
        )}

        {overdueCount > 0 && (
          <button
            onClick={() => navigate('/services')}
            className="w-full flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-left"
          >
            <AlertTriangle size={15} className="text-red-500 shrink-0" />
            <p className="text-sm text-red-700 flex-1">
              <span className="font-semibold">{overdueCount} overdue</span> manual service{overdueCount > 1 ? 's' : ''}
            </p>
          </button>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmId}
        title="Mark as Done"
        message="Mark this service as completed?"
        confirmLabel="Done"
        onConfirm={() => {
          if (confirmId) completeService.mutate({ id: confirmId })
          setConfirmId(null)
        }}
        onCancel={() => setConfirmId(null)}
      />
    </AppShell>
  )
}

// ─── Admin View ───────────────────────────────────────────────────────────────

const AdminHome = () => {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()
  const { canInstall, install } = usePWAInstall()

  const { data: customers = [], isLoading: loadingCustomers } = useCustomers()
  const { data: services = [], isLoading: loadingServices } = useServices()
  const { data: complaints = [], isLoading: loadingComplaints } = useComplaints()
  const { data: inventory = [] } = useInventory()
  const { data: payments = [], isLoading: loadingPayments } = useMonthlyPayments(currentMonthYear())
  const { data: yearRevenue = 0, isLoading: loadingYear } = useYearlyRevenue(new Date().getFullYear())
  const isLoading = loadingCustomers || loadingServices || loadingComplaints || loadingPayments || loadingYear

  const activeCustomers  = customers.filter(c => c.status === 'Active')
  const servicesDueSoon  = services.filter(s => s.status === 'Pending' && s.scheduled_date >= today && s.scheduled_date <= weekEnd)
  const openComplaints   = complaints.filter(c => c.status === 'Open')
  const lowStockItems    = inventory.filter(i => i.quantity < i.minimum_stock)
  const monthRevenue     = payments.filter(p => p.status === 'Paid' || p.status === 'Partial').reduce((sum, p) => sum + p.amount, 0)

  // Unpaid = active customers with no payment record this month OR record with status Unpaid
  // (must match PaymentList's logic so the counts agree)
  const paymentMap = new Map(payments.map(p => [p.customer_id, p]))
  const unpaidCount = activeCustomers.filter(c => {
    const p = paymentMap.get(c.id)
    return !p || p.status === 'Unpaid'
  }).length

  const stats = [
    { label: 'Total Customers', value: customers.length,       route: '/customers'  },
    { label: 'Active',          value: activeCustomers.length, route: '/customers'  },
    { label: 'Unpaid This Month', value: unpaidCount,          route: '/payments'   },
    { label: 'Services Due',    value: servicesDueSoon.length, route: '/services'   },
    { label: 'Open Complaints', value: openComplaints.length,  route: '/complaints' },
    { label: 'Revenue This Month', value: formatTSh(monthRevenue), route: '/payments' },
    { label: 'Revenue This Year',  value: formatTSh(yearRevenue),  route: '/payments' },
  ]

  return (
    <AppShell>
      {/* Mobile header */}
      <header className="md:hidden sticky top-0 z-40 bg-white border-b border-slate-100 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold text-slate-900">FairDeal RO</h1>
          <p className="text-xs text-slate-500">Rental Management</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => navigate('/search')}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <Search size={18} />
          </button>
          <button
            onClick={signOut}
            className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-50"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div className="px-4 md:px-6 pt-5 pb-4 space-y-4">
        {/* Desktop title */}
        <div className="hidden md:flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Dashboard</h2>
            <p className="text-sm text-slate-500 mt-0.5">Welcome back, {profile?.full_name}</p>
          </div>
          <button
            onClick={() => navigate('/search')}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-500 hover:bg-white hover:border-teal-300 transition-colors"
          >
            <Search size={15} />
            Search...
          </button>
        </div>

        {/* Mobile welcome */}
        <div className="md:hidden bg-teal-600 rounded-2xl p-4 text-white">
          <p className="text-sm opacity-80">Welcome back</p>
          <p className="text-lg font-semibold mt-0.5">{profile?.full_name ?? ''}</p>
          <p className="text-xs opacity-70 mt-1 capitalize">{profile?.role ?? ''}</p>
        </div>

        {/* PWA install banner */}
        {canInstall && (
          <button
            onClick={install}
            className="w-full flex items-center gap-3 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 text-left hover:bg-teal-100 transition-colors"
          >
            <Download size={16} className="text-teal-600 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-teal-800">Install App</p>
              <p className="text-xs text-teal-600">Add FairDeal RO to your home screen for quick access</p>
            </div>
          </button>
        )}

        {/* Low stock alert */}
        {lowStockItems.length > 0 && (
          <button
            onClick={() => navigate('/inventory')}
            className="w-full flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-left hover:bg-amber-100 transition-colors"
          >
            <AlertTriangle size={16} className="text-amber-500 shrink-0" />
            <p className="text-sm text-amber-800 flex-1">
              <span className="font-semibold">{lowStockItems.length} item{lowStockItems.length > 1 ? 's' : ''} low on stock</span>
              {' — '}{lowStockItems.map(i => i.name).join(', ')}
            </p>
          </button>
        )}

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {isLoading
            ? Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl p-4 border border-slate-100 animate-pulse">
                  <div className="h-3 w-24 bg-slate-100 rounded mb-3" />
                  <div className="h-7 w-16 bg-slate-100 rounded" />
                </div>
              ))
            : stats.map(({ label, value, route }) => (
                <button
                  key={label}
                  onClick={() => navigate(route)}
                  className="bg-white rounded-2xl p-4 border border-slate-100 text-left hover:border-teal-200 transition-colors"
                >
                  <p className="text-xs text-slate-500 mb-1">{label}</p>
                  <p className="text-2xl font-bold text-slate-800">{value}</p>
                </button>
              ))
          }
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Quick Actions</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { icon: UserPlus,     label: 'Add Customer',     route: '/customers/add'   },
              { icon: CreditCard,   label: 'Record Payment',   route: '/payments/add'    },
              { icon: Wrench,       label: 'Schedule Service', route: '/services/add'    },
              { icon: MessageSquare,label: 'Add Complaint',    route: '/complaints/add'  },
            ].map(({ icon: Icon, label, route }) => (
              <button
                key={route}
                onClick={() => navigate(route)}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-100 hover:border-teal-200 hover:bg-teal-50 transition-colors text-left"
              >
                <div className="w-7 h-7 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
                  <Icon size={14} className="text-teal-600" />
                </div>
                <span className="text-xs font-medium text-slate-700">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  )
}

// ─── Root ─────────────────────────────────────────────────────────────────────

const Home = () => {
  const { isAdmin } = useAuth()
  return isAdmin ? <AdminHome /> : <TechHome />
}

export default Home
