import { LogOut, AlertTriangle, Download, CheckCircle2, Search, UserPlus, CreditCard, Wrench, MessageSquare } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { AppShell } from '@/components/layout/AppShell'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { useInventory } from '@/hooks/useInventory'
import { useMonthlyPayments } from '@/hooks/usePayments'
import { useTechnicians } from '@/hooks/useTechnicians'
import { usePWAInstall } from '@/hooks/usePWAInstall'
import { currentMonthYear, formatTSh, formatDate } from '@/lib/formatters'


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
  const { data: services = [], isLoading } = useServices(myTech?.id)

  const pending   = services.filter(s => s.status === 'Pending')
  const todayJobs = pending.filter(s => s.scheduled_date === today)
  const upcoming  = pending.filter(s => s.scheduled_date > today && s.scheduled_date <= weekEnd)
  const overdue   = pending.filter(s => s.scheduled_date < today)

  const sections = [
    { label: 'Today',    items: todayJobs, color: 'text-teal-600',  bg: 'bg-teal-50'  },
    { label: 'Overdue',  items: overdue,   color: 'text-red-600',   bg: 'bg-red-50'   },
    { label: 'This Week',items: upcoming,  color: 'text-amber-600', bg: 'bg-amber-50' },
  ]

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
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-red-500 transition-colors px-3 py-1.5 rounded-lg hover:bg-red-50"
        >
          <LogOut size={16} />
        </button>
      </header>

      <div className="px-4 md:px-6 pt-5 pb-4 space-y-4">
        {/* Desktop title */}
        <div className="hidden md:block">
          <h2 className="text-xl font-bold text-slate-900">My Dashboard</h2>
          <p className="text-sm text-slate-500 mt-0.5">Welcome, {profile?.full_name}</p>
        </div>

        {/* Mobile welcome */}
        <div className="md:hidden bg-teal-600 rounded-2xl p-4 text-white">
          <p className="text-sm opacity-80">Welcome back</p>
          <p className="text-lg font-semibold mt-0.5">{profile?.full_name ?? ''}</p>
          <div className="flex gap-3 mt-3">
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{todayJobs.length}</p>
              <p className="text-[10px] opacity-80">Today</p>
            </div>
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{overdue.length}</p>
              <p className="text-[10px] opacity-80">Overdue</p>
            </div>
            <div className="bg-teal-500 rounded-xl px-3 py-2 text-center">
              <p className="text-xl font-bold">{upcoming.length}</p>
              <p className="text-[10px] opacity-80">This Week</p>
            </div>
          </div>
        </div>

        {/* Service sections */}
        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map(i => <div key={i} className="bg-white rounded-xl h-20" />)}
          </div>
        ) : (
          sections.map(({ label, items, color, bg }) =>
            items.length === 0 ? null : (
              <div key={label}>
                <p className={`text-xs font-semibold uppercase tracking-wide mb-2 ${color}`}>
                  {label} · {items.length}
                </p>
                <div className="space-y-2">
                  {items.map(s => (
                    <button
                      key={s.id}
                      onClick={() => navigate('/services')}
                      className={`w-full text-left bg-white rounded-xl p-4 border border-slate-100 hover:border-teal-200 transition-colors`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-900 text-sm truncate">
                            {s.customer?.name ?? 'Unknown'}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">{s.customer?.area}</p>
                          <p className="text-xs text-slate-600 mt-1">
                            {s.service_type} · {formatDate(s.scheduled_date)}
                          </p>
                          {s.tasks.length > 0 && (
                            <p className="text-xs text-slate-400 mt-0.5 truncate">
                              Tasks: {s.tasks.join(', ')}
                            </p>
                          )}
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${bg} ${color}`}>
                          {label}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )
          )
        )}

        {!isLoading && pending.length === 0 && (
          <div className="flex flex-col items-center py-12 gap-3">
            <div className="w-14 h-14 rounded-full bg-teal-100 flex items-center justify-center">
              <CheckCircle2 size={28} className="text-teal-600" />
            </div>
            <p className="text-sm font-semibold text-slate-700">All caught up!</p>
            <p className="text-xs text-slate-400">No pending services assigned to you.</p>
          </div>
        )}
      </div>
    </AppShell>
  )
}

// ─── Admin View ───────────────────────────────────────────────────────────────

const AdminHome = () => {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()
  const { canInstall, install } = usePWAInstall()

  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()
  const { data: inventory = [] } = useInventory()
  const { data: payments = [] } = useMonthlyPayments(currentMonthYear())

  const activeCustomers  = customers.filter(c => c.status === 'Active')
  const servicesDueSoon  = services.filter(s => s.status === 'Pending' && s.scheduled_date >= today && s.scheduled_date <= weekEnd)
  const openComplaints   = complaints.filter(c => c.status === 'Open')
  const lowStockItems    = inventory.filter(i => i.quantity < i.minimum_stock)
  const monthRevenue     = payments.filter(p => p.status === 'Paid').reduce((sum, p) => sum + p.amount, 0)
  const unpaidCount      = payments.filter(p => p.status === 'Unpaid').length

  const stats = [
    { label: 'Total Customers', value: customers.length,       route: '/customers'  },
    { label: 'Active',          value: activeCustomers.length, route: '/customers'  },
    { label: 'Unpaid This Month', value: unpaidCount,          route: '/payments'   },
    { label: 'Services Due',    value: servicesDueSoon.length, route: '/services'   },
    { label: 'Open Complaints', value: openComplaints.length,  route: '/complaints' },
    { label: 'Revenue This Month', value: formatTSh(monthRevenue), route: '/payments' },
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
          {stats.map(({ label, value, route }) => (
            <button
              key={label}
              onClick={() => navigate(route)}
              className="bg-white rounded-2xl p-4 border border-slate-100 text-left hover:border-teal-200 transition-colors"
            >
              <p className="text-xs text-slate-500 mb-1">{label}</p>
              <p className="text-2xl font-bold text-slate-800">{value}</p>
            </button>
          ))}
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
