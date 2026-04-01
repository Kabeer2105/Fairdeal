import { NavLink } from 'react-router-dom'
import { Home, Users, CreditCard, Wrench, ShoppingBag, MoreHorizontal } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

const adminNavItems = [
  { to: '/',          icon: Home,           label: 'Home'      },
  { to: '/customers', icon: Users,          label: 'Customers' },
  { to: '/payments',  icon: CreditCard,     label: 'Payments'  },
  { to: '/sales',     icon: ShoppingBag,    label: 'Sales'     },
  { to: '/more',      icon: MoreHorizontal, label: 'More'      },
]

const techNavItems = [
  { to: '/',         icon: Home,   label: 'Home'     },
  { to: '/services', icon: Wrench, label: 'Services' },
]

export const BottomNav = () => {
  const { isAdmin } = useAuth()
  const items = isAdmin ? adminNavItems : techNavItems

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-slate-200">
      <div className="flex items-center justify-around h-16 px-2">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg transition-colors min-w-[56px] ${
                isActive ? 'text-teal-600' : 'text-slate-400 hover:text-slate-600'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={22} strokeWidth={isActive ? 2.5 : 1.8} />
                <span className="text-[10px] font-medium">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
