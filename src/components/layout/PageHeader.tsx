import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

interface Props {
  title: string
  subtitle?: string
  backTo?: string
  right?: React.ReactNode
}

export const PageHeader = ({ title, subtitle, backTo, right }: Props) => {
  const navigate = useNavigate()

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-100 px-4 md:px-6 py-3">
      <div className="flex items-center gap-3 w-full">
        {backTo !== undefined && (
          <button
            onClick={() => backTo ? navigate(backTo) : navigate(-1)}
            className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Go back"
          >
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold text-slate-900 truncate">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
      </div>
    </header>
  )
}
