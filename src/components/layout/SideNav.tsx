import { NavLink } from 'react-router-dom'
import { Home, Users, CreditCard, Wrench, ShoppingBag, MoreHorizontal, Droplets, LogOut } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

const adminNavItems = [
  { to: '/',          icon: Home,           label: 'Home'      },
  { to: '/customers', icon: Users,          label: 'Customers' },
  { to: '/payments',  icon: CreditCard,     label: 'Payments'  },
  { to: '/services',  icon: Wrench,         label: 'Services'  },
  { to: '/sales',     icon: ShoppingBag,    label: 'Sales'     },
  { to: '/more',      icon: MoreHorizontal, label: 'More'      },
]

const techNavItems = [
  { to: '/',         icon: Home,   label: 'Home'     },
  { to: '/services', icon: Wrench, label: 'Services' },
]

export const SideNav = () => {
  const { isAdmin, profile, signOut } = useAuth()
  const items = isAdmin ? adminNavItems : techNavItems

  return (
    <aside className="hidden md:flex fixed left-0 top-0 h-full w-56 lg:w-64 bg-white border-r border-slate-100 flex-col z-40">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-teal-600 rounded-xl flex items-center justify-center shrink-0">
            <Droplets size={18} color="white" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">FairDeal RO</p>
            <p className="text-xs text-slate-400">Rental Management</p>
          </div>
        </div>
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-teal-50 text-teal-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={18} strokeWidth={isActive ? 2.5 : 1.8} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User + sign out */}
      <div className="px-3 py-4 border-t border-slate-100 space-y-1">
        <div className="px-3 py-2">
          <p className="text-sm font-medium text-slate-800 truncate">{profile?.full_name}</p>
          <p className="text-xs text-slate-400 capitalize">{profile?.role}</p>
        </div>
        <button
          onClick={signOut}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 transition-colors"
        >
          <LogOut size={18} />
          Sign Out
        </button>
      </div>
    </aside>
  )
}
