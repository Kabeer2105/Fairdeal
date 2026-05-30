import { useState } from 'react'
import * as XLSX from 'xlsx'
import { Download, Users, CreditCard, Wrench, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { useMonthlyPayments } from '@/hooks/usePayments'
import { useAllInstallations } from '@/hooks/useInstallations'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { downloadCSV } from '@/lib/csv'
import { currentMonthYear } from '@/lib/formatters'

function formatMonthLabel(my: string) {
  const [y, m] = my.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' })
}

function changeMonth(my: string, dir: 1 | -1) {
  const [y, m] = my.split('-').map(Number)
  const d = new Date(y, m - 1 + dir)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Parse FGS serial to a sortable number — "FGS 0052" → 52, "TZ 0086" → 999086
function serialSortKey(serial: string): number {
  const s = (serial ?? '').toUpperCase().trim()
  const digits = parseInt(s.replace(/\D/g, ''), 10) || 0
  return s.startsWith('TZ') ? 900000 + digits : digits
}

const Export = () => {
  const [monthYear, setMonthYear] = useState(currentMonthYear())
  const [exported, setExported] = useState<string | null>(null)

  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()
  const { data: payments = [] } = useMonthlyPayments(monthYear)
  const { data: installations = [] } = useAllInstallations()

  const flash = (key: string) => {
    setExported(key)
    setTimeout(() => setExported(null), 2000)
  }

  // Build customer_id → primary FGS serial (lowest-numbered)
  const fgsByCustomer = new Map<string, string>()
  for (const inst of installations) {
    const existing = fgsByCustomer.get(inst.customer_id)
    if (!existing || serialSortKey(inst.ro_serial_number) < serialSortKey(existing)) {
      fgsByCustomer.set(inst.customer_id, inst.ro_serial_number)
    }
  }

  // ─── Excel payment exports ────────────────────────────────────────────────

  const exportOutstanding = () => {
    const unpaid = payments
      .filter(p => p.status === 'Unpaid')
      .map(p => ({ ...p, _serial: fgsByCustomer.get(p.customer_id) ?? 'ZZZ' }))
      .sort((a, b) => serialSortKey(a._serial) - serialSortKey(b._serial))

    const rows = unpaid.map(p => ({
      'FGS Serial':     p._serial,
      'Customer Name':  p.customer?.name ?? '',
      'Phone':          p.customer?.phone ?? '',
      'Area':           p.customer?.area ?? '',
      'Amount Due (TSh)': p.amount,
      'Month':          p.month_year,
    }))

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 10 }]
    XLSX.utils.book_append_sheet(wb, ws, 'Outstanding')
    XLSX.writeFile(wb, `outstanding-${monthYear}.xlsx`)
    flash('outstanding')
  }

  const exportAllPayments = () => {
    const sorted = payments
      .map(p => ({ ...p, _serial: fgsByCustomer.get(p.customer_id) ?? 'ZZZ' }))
      .sort((a, b) => serialSortKey(a._serial) - serialSortKey(b._serial))

    const rows = sorted.map(p => ({
      'FGS Serial':    p._serial,
      'Customer Name': p.customer?.name ?? '',
      'Phone':         p.customer?.phone ?? '',
      'Area':          p.customer?.area ?? '',
      'Amount (TSh)':  p.amount,
      'Method':        p.payment_method,
      'Payment Date':  p.payment_date,
      'Status':        p.status,
      'Month':         p.month_year,
    }))

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }]
    XLSX.utils.book_append_sheet(wb, ws, 'All Payments')
    XLSX.writeFile(wb, `payments-${monthYear}.xlsx`)
    flash('payments')
  }

  // ─── CSV exports ──────────────────────────────────────────────────────────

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

  return (
    <AppShell>
      <PageHeader title="Data Export" backTo="/more" />

      <div className="px-4 md:px-6 pt-3 pb-8 space-y-4">

        {/* ── Payment exports (by FGS serial) ── */}
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <div className="px-4 pt-4 pb-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-800">Payment Reports</p>
            <p className="text-xs text-slate-400 mt-0.5">Sorted by FGS serial number · exported as Excel</p>
          </div>

          {/* Month picker */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <button onClick={() => setMonthYear(m => changeMonth(m, -1))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
              <ChevronLeft size={16} />
            </button>
            <p className="text-sm font-semibold text-slate-700">{formatMonthLabel(monthYear)}</p>
            <button onClick={() => setMonthYear(m => changeMonth(m, 1))} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {/* Outstanding */}
            <div className="flex items-center gap-4 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                <CreditCard size={16} className="text-red-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">Outstanding</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {payments.filter(p => p.status === 'Unpaid').length} unpaid · FGS serial order
                </p>
              </div>
              <button
                onClick={exportOutstanding}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === 'outstanding'
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === 'outstanding' ? <><CheckCircle2 size={14} /> Done</> : <><Download size={14} /> Export</>}
              </button>
            </div>

            {/* All payments */}
            <div className="flex items-center gap-4 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                <CreditCard size={16} className="text-teal-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">All Payments</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {payments.length} records · paid + unpaid · FGS serial order
                </p>
              </div>
              <button
                onClick={exportAllPayments}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === 'payments'
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === 'payments' ? <><CheckCircle2 size={14} /> Done</> : <><Download size={14} /> Export</>}
              </button>
            </div>
          </div>
        </div>

        {/* ── Other CSV exports ── */}
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <div className="px-4 pt-4 pb-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-800">Other Exports</p>
            <p className="text-xs text-slate-400 mt-0.5">Exported as CSV</p>
          </div>
          <div className="divide-y divide-slate-100">
            {[
              { key: 'customers',  icon: Users,        label: 'Customers',  desc: `${customers.length} records`,  action: exportCustomers },
              { key: 'services',   icon: Wrench,       label: 'Services',   desc: `${services.length} records`,   action: exportServices  },
              { key: 'complaints', icon: AlertCircle,  label: 'Complaints', desc: `${complaints.length} records`, action: exportComplaints },
            ].map(({ key, icon: Icon, label, desc, action }) => (
              <div key={key} className="flex items-center gap-4 px-4 py-3.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                  <Icon size={16} className="text-slate-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
                <button
                  onClick={action}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                    exported === key
                      ? 'bg-teal-100 text-teal-700 border border-teal-200'
                      : 'bg-teal-600 text-white hover:bg-teal-700'
                  }`}
                >
                  {exported === key ? <><CheckCircle2 size={14} /> Done</> : <><Download size={14} /> Export</>}
                </button>
              </div>
            ))}
          </div>
        </div>

      </div>
    </AppShell>
  )
}

export default Export
