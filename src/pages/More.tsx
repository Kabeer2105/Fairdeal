import { useNavigate } from 'react-router-dom'
import { Users, ShieldCheck, MessageSquare, Package, Map, Search, Trash2, Download, MapPin, Settings, ChevronRight, LogOut, Cpu, Sliders, Boxes, Droplets, MessageCircle, ShoppingBag } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAuth } from '@/context/AuthContext'

const menuItems = [
  { icon: ShoppingBag,  label: 'Sales',                route: '/sales'        },
  { icon: Users,        label: 'Technicians',          route: '/technicians'  },
  { icon: ShieldCheck,  label: 'Admins',               route: '/admins'       },
  { icon: MessageSquare,label: 'Complaints',            route: '/complaints'   },
  { icon: Package,      label: 'Filter Inventory',      route: '/inventory'    },
  { icon: Cpu,          label: 'RO Models',             route: '/ro-models'    },
  { icon: Boxes,        label: 'Machines',              route: '/machines'     },
  { icon: Droplets,     label: 'Candle Filter Setup',   route: '/filter-setup' },
  { icon: MessageCircle,label: 'Message Templates',     route: '/message-templates' },
  { icon: MapPin,       label: 'Manage Locations',      route: '/locations'    },
  { icon: Map,          label: 'Customer Map',          route: '/map'          },
  { icon: Search,       label: 'Search',                route: '/search'       },
  { icon: Trash2,       label: 'Trash Bin',             route: '/trash'        },
  { icon: Download,     label: 'Data Export & Backup',  route: '/export'       },
  { icon: Sliders,      label: 'Settings',              route: '/settings'     },
  { icon: Settings,     label: 'Account Settings',      route: '/account'      },
]

const More = () => {
  const navigate = useNavigate()
  const { signOut } = useAuth()

  return (
    <AppShell>
      <PageHeader title="More" />

      <div className="px-4 pt-3 pb-8 space-y-2">
        <div className="bg-white rounded-2xl overflow-hidden divide-y divide-slate-100">
          {menuItems.map(({ icon: Icon, label, route }) => (
            <button
              key={route}
              onClick={() => navigate(route)}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <Icon size={16} className="text-slate-600" />
              </div>
              <span className="flex-1 text-sm font-medium text-slate-800">{label}</span>
              <ChevronRight size={16} className="text-slate-300" />
            </button>
          ))}
        </div>

        <button
          onClick={signOut}
          className="w-full flex items-center justify-center gap-2 bg-red-50 border border-red-100 rounded-xl py-3 text-sm font-semibold text-red-600 hover:bg-red-100 transition-colors mt-4"
        >
          <LogOut size={16} />
          Sign Out
        </button>
      </div>
    </AppShell>
  )
}

export default More
