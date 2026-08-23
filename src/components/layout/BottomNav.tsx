import { NavLink } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Home, Users, CreditCard, Wrench, MoreHorizontal } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { supabase } from '@/lib/supabase'
import { currentMonthYear } from '@/lib/formatters'

const adminNavItems = [
  { to: '/',          icon: Home,           label: 'Home'      },
  { to: '/customers', icon: Users,          label: 'Customers' },
  { to: '/payments',  icon: CreditCard,     label: 'Payments'  },
  { to: '/services',  icon: Wrench,         label: 'Services'  },
  { to: '/more',      icon: MoreHorizontal, label: 'More'      },
]

const techNavItems = [
  { to: '/',         icon: Home,   label: 'Home'     },
  { to: '/services', icon: Wrench, label: 'Services' },
]

export const BottomNav = () => {
  const { isAdmin } = useAuth()
  const qc = useQueryClient()
  const items = isAdmin ? adminNavItems : techNavItems

  // Start fetching a page's data the moment the user's finger touches the nav item.
  // By the time the tap registers and the page renders, data is already in-flight or cached.
  const prefetchRoute = (to: string) => {
    if (to === '/customers') {
      void qc.prefetchQuery({
        queryKey: ['customers', { includeDeleted: false }],
        queryFn: async () => {
          const { data, error } = await supabase.from('customers').select('*').is('deleted_at', null).order('name')
          if (error) throw error
          return data
        },
      })
    } else if (to === '/payments') {
      void qc.prefetchQuery({
        queryKey: ['payments', 'month', currentMonthYear()],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('payments')
            .select('*, customer:customers(id, name, phone, whatsapp_number, status, deleted_at, installs:customer_installations(monthly_rent, installation_date, status, end_date, area))')
            .eq('month_year', currentMonthYear())
            .order('created_at', { ascending: false })
          if (error) throw error
          return (data as any[])
            .filter((p: any) => !p.customer?.deleted_at)
            .map((p: any) => {
              if (!p.customer) return p
              const installs = p.customer.installs ?? []
              const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
              const { installs: _, ...cf } = p.customer
              return {
                ...p,
                customer: {
                  ...cf,
                  area: active[0]?.area ?? installs[0]?.area ?? '',
                  monthly_rent: active.reduce((s: number, i: any) => s + (i.monthly_rent ?? 0), 0) || 0,
                  installation_date: installs.map((i: any) => i.installation_date).filter(Boolean).sort()[0],
                },
              }
            })
        },
      })
    } else if (to === '/services') {
      void qc.prefetchQuery({
        queryKey: ['services', { technicianId: undefined }],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('services')
            .select('*, customer:customers(id, name, phone, deleted_at, installs:customer_installations(area, address, status, end_date)), technician:technicians(id, name)')
            .order('scheduled_date', { ascending: true })
            .order('stop_order', { ascending: true })
          if (error) throw error
          return (data as any[])
            .filter((s: any) => !s.customer?.deleted_at)
            .map((s: any) => {
              if (!s.customer) return s
              const installs = s.customer.installs ?? []
              const active = installs.filter((i: any) => i.status === 'Active' && !i.end_date)
              const primary = active[0] ?? installs[0]
              const { installs: _, ...cf } = s.customer
              return { ...s, customer: { ...cf, area: primary?.area ?? '', address: primary?.address } }
            })
        },
      })
    }
  }

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-slate-200">
      <div className="flex items-center justify-around h-16 px-2">
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onPointerEnter={() => prefetchRoute(to)}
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
