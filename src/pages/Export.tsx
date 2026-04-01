import { useState } from 'react'
import { Download, Users, CreditCard, Wrench, AlertCircle, CheckCircle2 } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { useMonthlyPayments } from '@/hooks/usePayments'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { downloadCSV } from '@/lib/csv'
import { currentMonthYear } from '@/lib/formatters'

const Export = () => {
  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()
  const { data: payments = [] } = useMonthlyPayments(currentMonthYear())

  const [exported, setExported] = useState<string | null>(null)

  const flash = (key: string) => {
    setExported(key)
    setTimeout(() => setExported(null), 2000)
  }

  const exportCustomers = () => {
    downloadCSV(
      customers.map(c => ({
        Name: c.name,
        Phone: c.phone,
        Area: c.area,
        Address: c.address ?? '',
        Status: c.status,
        'RO Model': c.ro_model ?? '',
        'Monthly Rent': c.monthly_rent ?? '',
        'Installation Date': c.installation_date ?? '',
        'Next Service': c.next_service_date ?? '',
        'NIDA Number': c.nida_number ?? '',
        'Passport Number': c.passport_number ?? '',
        'Created At': c.created_at.split('T')[0],
      })),
      `fairdeal-customers-${new Date().toISOString().split('T')[0]}.csv`
    )
    flash('customers')
  }

  const exportPayments = () => {
    downloadCSV(
      payments.map(p => ({
        Customer: p.customer?.name ?? p.customer_id,
        Amount: p.amount,
        Method: p.payment_method,
        'Payment Date': p.payment_date,
        Month: p.month_year,
        Status: p.status,
      })),
      `fairdeal-payments-${currentMonthYear()}.csv`
    )
    flash('payments')
  }

  const exportServices = () => {
    downloadCSV(
      services.map(s => ({
        Customer: s.customer?.name ?? s.customer_id,
        Area: s.customer?.area ?? '',
        'Service Type': s.service_type,
        Tasks: s.tasks.join('; '),
        'Scheduled Date': s.scheduled_date,
        'Completed Date': s.completed_date ?? '',
        Status: s.status,
        Technician: s.technician?.name ?? '',
        Notes: s.notes ?? '',
      })),
      `fairdeal-services-${new Date().toISOString().split('T')[0]}.csv`
    )
    flash('services')
  }

  const exportComplaints = () => {
    downloadCSV(
      complaints.map(c => ({
        Customer: c.customer?.name ?? c.customer_id,
        Area: c.customer?.area ?? '',
        Type: c.type,
        Description: c.description ?? '',
        Status: c.status,
        Technician: c.technician?.name ?? '',
        'Created At': c.created_at.split('T')[0],
        'Resolved At': c.resolved_at ? c.resolved_at.split('T')[0] : '',
      })),
      `fairdeal-complaints-${new Date().toISOString().split('T')[0]}.csv`
    )
    flash('complaints')
  }

  const exports = [
    {
      key: 'customers',
      icon: Users,
      label: 'Customers',
      description: `${customers.length} records — name, phone, area, status, rent`,
      action: exportCustomers,
    },
    {
      key: 'payments',
      icon: CreditCard,
      label: 'Payments (This Month)',
      description: `${payments.length} records — customer, amount, method, status`,
      action: exportPayments,
    },
    {
      key: 'services',
      icon: Wrench,
      label: 'Services (All)',
      description: `${services.length} records — type, tasks, date, status, technician`,
      action: exportServices,
    },
    {
      key: 'complaints',
      icon: AlertCircle,
      label: 'Complaints (All)',
      description: `${complaints.length} records — type, description, status`,
      action: exportComplaints,
    },
  ]

  return (
    <AppShell>
      <PageHeader title="Data Export" backTo="/more" />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-3">
        <p className="text-sm text-slate-500">Download records as CSV files for use in Excel or Google Sheets.</p>

        <div className="space-y-2">
          {exports.map(({ key, icon: Icon, label, description, action }) => (
            <div key={key} className="bg-white rounded-xl p-4 border border-slate-100 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <Icon size={18} className="text-slate-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">{label}</p>
                <p className="text-xs text-slate-400 mt-0.5">{description}</p>
              </div>
              <button
                onClick={action}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === key
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === key ? (
                  <><CheckCircle2 size={14} /> Done</>
                ) : (
                  <><Download size={14} /> Export</>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  )
}

export default Export
