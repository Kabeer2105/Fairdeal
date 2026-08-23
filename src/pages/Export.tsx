import { useState, useEffect, useRef } from 'react'
import { Download, Users, CreditCard, Wrench, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, CalendarDays, TrendingDown, Loader2 } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useServices } from '@/hooks/useServices'
import { useComplaints } from '@/hooks/useComplaints'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { downloadCSV } from '@/lib/csv'
import { currentMonthYear } from '@/lib/formatters'
import { monthRange } from '@/lib/whatsapp'
import { supabase } from '@/lib/supabase'

// PostgREST enforces a hard 1000-row cap. Fetch all pages until exhausted.
async function paginate<T>(
  queryFn: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const size = 1000
  const all: T[] = []
  let from = 0
  while (true) {
    const { data, error } = await queryFn(from, from + size - 1)
    if (error) throw error
    all.push(...(data ?? []))
    if (!data || data.length < size) break
    from += size
  }
  return all
}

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
  const [outstandingLoading, setOutstandingLoading] = useState(false)
  const [paymentsLoading, setPaymentsLoading] = useState(false)
  const [installLoading, setInstallLoading] = useState(false)
  const [ytdLoading, setYtdLoading] = useState(false)
  // Pre-load xlsx on mount so export handlers are synchronous (iOS Safari blocks file writes after await)
  const xlsxRef = useRef<typeof import('xlsx') | null>(null)
  useEffect(() => { import('xlsx').then(mod => { xlsxRef.current = mod }) }, [])

  const { data: customers = [] } = useCustomers()
  const { data: services = [] } = useServices()
  const { data: complaints = [] } = useComplaints()

  const flash = (key: string) => {
    setExported(key)
    setTimeout(() => setExported(null), 2000)
  }

  // ─── Excel payment exports ────────────────────────────────────────────────

  // Fetch all active customers with their total monthly rent, grouped by customer.
  // Returns a map: customer_id → { name, phone, serial, monthlyRent, installDate }
  async function fetchActiveCustomers(beforeDate: string) {
    const data = await paginate<any>((from, to) =>
      supabase
        .from('customer_installations')
        .select('customer_id, ro_serial_number, monthly_rent, installation_date, customer:customers(id, name, phone, status, deleted_at)')
        .is('end_date', null)
        .lte('installation_date', beforeDate)
        .order('id')
        .range(from, to)
    )

    const map = new Map<string, { name: string; phone: string; serial: string; monthlyRent: number; installDate: string }>()
    for (const inst of (data as any[])) {
      if (inst.customer?.deleted_at || inst.customer?.status !== 'Active') continue
      const cid = inst.customer_id
      if (!map.has(cid)) {
        map.set(cid, {
          name: inst.customer?.name ?? '',
          phone: inst.customer?.phone ?? '',
          serial: inst.ro_serial_number ?? '',
          monthlyRent: 0,
          installDate: inst.installation_date ?? beforeDate,
        })
      }
      const c = map.get(cid)!
      c.monthlyRent += inst.monthly_rent ?? 0
      if (serialSortKey(inst.ro_serial_number) < serialSortKey(c.serial)) c.serial = inst.ro_serial_number
      if (inst.installation_date && inst.installation_date < c.installDate) c.installDate = inst.installation_date
    }
    return map
  }

  const exportOutstanding = async () => {
    const XLSX = xlsxRef.current
    if (!XLSX || outstandingLoading) return
    setOutstandingLoading(true)
    try {
      const [y, m] = monthYear.split('-').map(Number)
      const lastDay = `${monthYear}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
      const customerMap = await fetchActiveCustomers(lastDay)

      // Fetch all payment records for the month (any status)
      const monthPayments = await paginate<any>((from, to) =>
        supabase
          .from('payments')
          .select('customer_id, amount, status')
          .eq('month_year', monthYear)
          .order('id')
          .range(from, to)
      )

      const paymentMap = new Map<string, { amount: number; status: string }>()
      for (const p of (monthPayments as any[])) paymentMap.set(p.customer_id, { amount: p.amount ?? 0, status: p.status })

      const rows: Record<string, string | number>[] = []
      for (const [cid, c] of customerMap) {
        if (c.monthlyRent === 0) continue
        const pmt = paymentMap.get(cid)
        let amountDue: number
        if (!pmt || pmt.status === 'Unpaid') {
          amountDue = c.monthlyRent
        } else if (pmt.status === 'Partial') {
          amountDue = c.monthlyRent - pmt.amount
        } else {
          continue // Paid — skip
        }
        rows.push({
          'FGS Serial':          c.serial,
          'Customer Name':       c.name,
          'Phone':               c.phone,
          'Installation Date':   c.installDate,
          'Amount Due (TSh)':    amountDue,
          'Month':               monthYear,
        })
      }
      rows.sort((a, b) => serialSortKey(String(a['FGS Serial'])) - serialSortKey(String(b['FGS Serial'])))

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      ws['!cols'] = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 10 }]
      XLSX.utils.book_append_sheet(wb, ws, 'Outstanding')
      XLSX.writeFile(wb, `outstanding-${monthYear}.xlsx`)
      flash('outstanding')
    } catch (e) {
      console.error('Outstanding export error:', e)
      alert(`Export failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setOutstandingLoading(false)
    }
  }

  const exportAllPayments = async () => {
    const XLSX = xlsxRef.current
    if (!XLSX || paymentsLoading) return
    setPaymentsLoading(true)
    try {
      const [y, m] = monthYear.split('-').map(Number)
      const lastDay = `${monthYear}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
      const customerMap = await fetchActiveCustomers(lastDay)

      const monthPayments = await paginate<any>((from, to) =>
        supabase
          .from('payments')
          .select('customer_id, amount, status, payment_method, payment_date')
          .eq('month_year', monthYear)
          .order('id')
          .range(from, to)
      )

      const paymentMap = new Map<string, { amount: number; status: string; payment_method: string; payment_date: string }>()
      for (const p of (monthPayments as any[])) {
        paymentMap.set(p.customer_id, {
          amount: p.amount ?? 0,
          status: p.status,
          payment_method: p.payment_method ?? '',
          payment_date: p.payment_date ?? '',
        })
      }

      const rows: Record<string, string | number>[] = []
      for (const [cid, c] of customerMap) {
        if (c.monthlyRent === 0) continue
        const pmt = paymentMap.get(cid)
        rows.push({
          'FGS Serial':          c.serial,
          'Customer Name':       c.name,
          'Phone':               c.phone,
          'Installation Date':   c.installDate,
          'Amount (TSh)':        pmt?.amount ?? 0,
          'Method':              pmt?.payment_method ?? '',
          'Payment Date':        pmt?.payment_date ?? '',
          'Status':              pmt?.status ?? 'Unpaid',
          'Month':               monthYear,
        })
      }
      rows.sort((a, b) => serialSortKey(String(a['FGS Serial'])) - serialSortKey(String(b['FGS Serial'])))

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      ws['!cols'] = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }]
      XLSX.utils.book_append_sheet(wb, ws, 'All Payments')
      XLSX.writeFile(wb, `payments-${monthYear}.xlsx`)
      flash('payments')
    } catch (e) {
      console.error('All payments export error:', e)
      alert(`Export failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setPaymentsLoading(false)
    }
  }

  // ─── Monthly installations export ─────────────────────────────────────────

  const exportInstallations = async () => {
    const XLSX = xlsxRef.current
    if (!XLSX || installLoading) return
    setInstallLoading(true)
    try {
      const [y, m] = monthYear.split('-').map(Number)
      const lastDay = new Date(y, m, 0).getDate()
      const { data, error } = await supabase
        .from('customer_installations')
        .select('ro_serial_number, installation_date, monthly_rent, area, address, customer:customers(name, phone, deleted_at)')
        .gte('installation_date', `${monthYear}-01`)
        .lte('installation_date', `${monthYear}-${String(lastDay).padStart(2, '0')}`)
      if (error) throw error

      const rows = (data as any[])
        .filter(i => !i.customer?.deleted_at)
        .sort((a, b) => serialSortKey(a.ro_serial_number) - serialSortKey(b.ro_serial_number))
        .map(i => ({
          'FGS Serial':          i.ro_serial_number ?? '',
          'Customer Name':       i.customer?.name ?? '',
          'Phone':               i.customer?.phone ?? '',
          'Area':                i.area ?? '',
          'Address':             i.address ?? '',
          'Monthly Rent (TSh)':  i.monthly_rent ?? 0,
          'Installation Date':   i.installation_date ?? '',
        }))

      if (rows.length === 0) {
        alert(`No installations found for ${formatMonthLabel(monthYear)}.`)
        return
      }

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      ws['!cols'] = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 14 }, { wch: 32 }, { wch: 18 }, { wch: 18 }]
      XLSX.utils.book_append_sheet(wb, ws, 'Installations')
      XLSX.writeFile(wb, `installations-${monthYear}.xlsx`)
      flash('installations')
    } catch (e) {
      console.error('Installations export error:', e)
      alert(`Export failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setInstallLoading(false)
    }
  }

  // ─── YTD outstanding export ────────────────────────────────────────────────

  const exportYTDOutstanding = async () => {
    const XLSX = xlsxRef.current
    if (!XLSX || ytdLoading) return
    setYtdLoading(true)
    try {
      const now = currentMonthYear()
      const year = now.slice(0, 4)
      const yearStart = `${year}-01`
      const months = monthRange(yearStart, now) // ['2026-01', '2026-02', ..., '2026-07']
      // Short month labels for column headers: "Jan", "Feb", etc.
      const monthLabels = months.map(my => {
        const [y, m] = my.split('-').map(Number)
        return new Date(y, m - 1, 1).toLocaleString('en', { month: 'short' })
      })

      // All active installations with customer info
      const installs = await paginate<any>((from, to) =>
        supabase
          .from('customer_installations')
          .select('customer_id, ro_serial_number, monthly_rent, installation_date, customer:customers(id, name, phone, status, deleted_at)')
          .is('end_date', null)
          .order('id')
          .range(from, to)
      )

      // Group by customer: sum monthly_rent, lowest FGS serial, earliest install date
      const customerMap = new Map<string, {
        name: string; phone: string; serial: string; monthlyRent: number; installDate: string
      }>()
      for (const inst of (installs as any[])) {
        if (inst.customer?.deleted_at || inst.customer?.status !== 'Active') continue
        const cid = inst.customer_id
        if (!customerMap.has(cid)) {
          customerMap.set(cid, {
            name: inst.customer?.name ?? '',
            phone: inst.customer?.phone ?? '',
            serial: inst.ro_serial_number ?? '',
            monthlyRent: 0,
            installDate: inst.installation_date ?? yearStart,
          })
        }
        const c = customerMap.get(cid)!
        c.monthlyRent += inst.monthly_rent ?? 0
        if (serialSortKey(inst.ro_serial_number) < serialSortKey(c.serial)) c.serial = inst.ro_serial_number
        if (inst.installation_date && inst.installation_date < c.installDate) c.installDate = inst.installation_date
      }

      // All payment records for the year — all statuses, to get actual amounts paid
      const yearPayments = await paginate<any>((from, to) =>
        supabase
          .from('payments')
          .select('customer_id, month_year, amount, status')
          .like('month_year', `${year}-%`)
          .lte('month_year', now)
          .order('id')
          .range(from, to)
      )

      // payment lookup: customer_id → month_year → { amount, status }
      const payLookup = new Map<string, Map<string, { amount: number; status: string }>>()
      for (const p of (yearPayments as any[])) {
        if (!payLookup.has(p.customer_id)) payLookup.set(p.customer_id, new Map())
        payLookup.get(p.customer_id)!.set(p.month_year, { amount: p.amount ?? 0, status: p.status })
      }

      // Build report rows — one column per month
      const rows: Record<string, string | number>[] = []
      for (const [cid, c] of customerMap) {
        if (c.monthlyRent === 0) continue
        const customerStart = c.installDate.slice(0, 7) > yearStart ? c.installDate.slice(0, 7) : yearStart
        const custPayments = payLookup.get(cid) ?? new Map()

        const row: Record<string, string | number> = {
          'FGS Serial':        c.serial,
          'Customer Name':     c.name,
          'Phone':             c.phone,
          'Installation Date': c.installDate,
        }

        let totalOwed = 0
        for (let i = 0; i < months.length; i++) {
          const my = months[i]
          const label = monthLabels[i]
          if (my < customerStart) {
            row[label] = '' // not yet a customer
            continue
          }
          const pmt = custPayments.get(my)
          let owed: number
          if (!pmt || pmt.status === 'Unpaid') {
            owed = c.monthlyRent
          } else if (pmt.status === 'Partial') {
            owed = c.monthlyRent - pmt.amount
          } else {
            owed = 0 // Paid
          }
          row[label] = owed > 0 ? owed : ''
          totalOwed += owed
        }

        if (totalOwed === 0) continue // fully paid for all months
        row['Total Outstanding (TSh)'] = totalOwed
        rows.push(row)
      }

      rows.sort((a, b) => serialSortKey(String(a['FGS Serial'])) - serialSortKey(String(b['FGS Serial'])))

      // Total row at bottom
      const totalRow: Record<string, string | number> = {
        'FGS Serial': '',
        'Customer Name': 'TOTAL',
        'Phone': '',
        'Installation Date': '',
      }
      for (const label of monthLabels) {
        totalRow[label] = rows.reduce((s, r) => s + (typeof r[label] === 'number' ? (r[label] as number) : 0), 0) || ''
      }
      totalRow['Total Outstanding (TSh)'] = rows.reduce((s, r) => s + (typeof r['Total Outstanding (TSh)'] === 'number' ? (r['Total Outstanding (TSh)'] as number) : 0), 0)
      rows.push(totalRow)

      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.json_to_sheet(rows)
      // Column widths: fixed cols + one per month + total
      const fixedCols = [{ wch: 14 }, { wch: 35 }, { wch: 16 }, { wch: 18 }]
      const monthCols = months.map(() => ({ wch: 10 }))
      ws['!cols'] = [...fixedCols, ...monthCols, { wch: 22 }]
      XLSX.utils.book_append_sheet(wb, ws, 'YTD Outstanding')
      XLSX.writeFile(wb, `ytd-outstanding-${now}.xlsx`)
      flash('ytd')
    } catch (e) {
      console.error('YTD outstanding export error:', e)
      alert(`Export failed: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setYtdLoading(false)
    }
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
                <p className="text-xs text-slate-400 mt-0.5">All active customers · unpaid/partial · FGS serial order</p>
              </div>
              <button
                onClick={exportOutstanding}
                disabled={outstandingLoading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === 'outstanding'
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : outstandingLoading
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === 'outstanding'
                  ? <><CheckCircle2 size={14} /> Done</>
                  : outstandingLoading
                  ? <><Loader2 size={14} className="animate-spin" /> Loading</>
                  : <><Download size={14} /> Export</>}
              </button>
            </div>

            {/* All payments */}
            <div className="flex items-center gap-4 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                <CreditCard size={16} className="text-teal-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">All Payments</p>
                <p className="text-xs text-slate-400 mt-0.5">All active customers · paid + unpaid · FGS serial order</p>
              </div>
              <button
                onClick={exportAllPayments}
                disabled={paymentsLoading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === 'payments'
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : paymentsLoading
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === 'payments'
                  ? <><CheckCircle2 size={14} /> Done</>
                  : paymentsLoading
                  ? <><Loader2 size={14} className="animate-spin" /> Loading</>
                  : <><Download size={14} /> Export</>}
              </button>
            </div>

            {/* Monthly installations */}
            <div className="flex items-center gap-4 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-violet-50 flex items-center justify-center shrink-0">
                <CalendarDays size={16} className="text-violet-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900">New Installations</p>
                <p className="text-xs text-slate-400 mt-0.5">Customers installed in selected month</p>
              </div>
              <button
                onClick={exportInstallations}
                disabled={installLoading}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                  exported === 'installations'
                    ? 'bg-teal-100 text-teal-700 border border-teal-200'
                    : installLoading
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-teal-600 text-white hover:bg-teal-700'
                }`}
              >
                {exported === 'installations'
                  ? <><CheckCircle2 size={14} /> Done</>
                  : installLoading
                  ? <><Loader2 size={14} className="animate-spin" /> Loading</>
                  : <><Download size={14} /> Export</>}
              </button>
            </div>
          </div>
        </div>

        {/* ── YTD Outstanding ── */}
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <div className="px-4 pt-4 pb-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-800">Annual Outstanding</p>
            <p className="text-xs text-slate-400 mt-0.5">Jan–{formatMonthLabel(currentMonthYear())} · per customer total</p>
          </div>
          <div className="flex items-center gap-4 px-4 py-3.5">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
              <TrendingDown size={16} className="text-orange-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">Total Outstanding</p>
              <p className="text-xs text-slate-400 mt-0.5">Unpaid since · months owed · total amount per customer</p>
            </div>
            <button
              onClick={exportYTDOutstanding}
              disabled={ytdLoading}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                exported === 'ytd'
                  ? 'bg-teal-100 text-teal-700 border border-teal-200'
                  : ytdLoading
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
            >
              {exported === 'ytd'
                ? <><CheckCircle2 size={14} /> Done</>
                : ytdLoading
                ? <><Loader2 size={14} className="animate-spin" /> Loading</>
                : <><Download size={14} /> Export</>}
            </button>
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
