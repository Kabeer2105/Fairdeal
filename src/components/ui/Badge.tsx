interface BadgeProps {
  variant: 'active' | 'inactive' | 'complimentary' | 'paid' | 'unpaid' | 'partial' | 'pending' | 'completed' | 'open' | 'resolved'
  children: React.ReactNode
}

const variantClasses: Record<BadgeProps['variant'], string> = {
  active:        'bg-teal-100 text-teal-700',
  inactive:      'bg-slate-100 text-slate-500',
  complimentary: 'bg-violet-100 text-violet-700',
  paid:      'bg-teal-100 text-teal-700',
  unpaid:    'bg-red-100 text-red-600',
  partial:   'bg-amber-100 text-amber-700',
  pending:   'bg-amber-100 text-amber-700',
  completed: 'bg-teal-100 text-teal-700',
  open:      'bg-red-100 text-red-600',
  resolved:  'bg-teal-100 text-teal-700',
}

export const Badge = ({ variant, children }: BadgeProps) => (
  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variantClasses[variant]}`}>
    {children}
  </span>
)
