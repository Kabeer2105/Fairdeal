import React from 'react'
import { WifiOff } from 'lucide-react'
import { BottomNav } from './BottomNav'
import { SideNav } from './SideNav'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

interface Props {
  children: React.ReactNode
  /** When true, main fills the remaining viewport height with overflow hidden — use for
   *  pages that have their own internal scroll areas (e.g. block schedule grid). */
  fullHeight?: boolean
}

export const AppShell = ({ children, fullHeight }: Props) => {
  const isOnline = useOnlineStatus()

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar — desktop only */}
      <SideNav />

      {/* Main content */}
      <div className="flex-1 flex flex-col min-h-screen md:ml-56 lg:ml-64">
        {/* Offline banner */}
        {!isOnline && (
          <div className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-slate-800 text-white text-xs font-medium py-2 px-4">
            <WifiOff size={13} />
            You're offline — showing cached data
          </div>
        )}
        <main className={`w-full ${fullHeight ? 'flex-1 min-h-0 overflow-hidden flex flex-col' : 'flex-1 pb-20 md:pb-6'}`}>
          {children}
        </main>
      </div>

      {/* Bottom nav — mobile only */}
      <BottomNav />
    </div>
  )
}
