import { X } from 'lucide-react'

interface Props {
  isOpen: boolean
  title: string
  onClose: () => void
  children: React.ReactNode
}

export const Modal = ({ isOpen, title, onClose, children }: Props) => {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center px-0 sm:px-4">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} />

      {/*
        iOS Safari fix: overflow-y:auto on a max-height element inside position:fixed
        does not scroll by touch. The reliable pattern is a flex-column container with
        a definite height, a non-scrolling header, and a flex-1 overflow-y-auto body.
        flex-1 gives the content a definite height so iOS knows to scroll it.
      */}
      <div className="relative bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-lg
                      h-[92dvh] sm:h-auto sm:max-h-[90dvh]
                      flex flex-col shadow-xl">

        {/* Header — never scrolls */}
        <div className="flex-none border-b border-slate-100 px-4 py-3 flex items-center justify-between rounded-t-2xl bg-white">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        {/* Scrollable content — flex-1 gives it a definite height, enabling iOS touch scroll.
            pb-20 gives a buffer below the last element so iOS rubber-band doesn't hide it. */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-20">
          {children}
        </div>
      </div>
    </div>
  )
}
