import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, MessageCircle, CheckCircle2, Clock, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useAllInstallations } from '@/hooks/useInstallations'
import { useMonthlyPayments, useMarkPaid, useMarkPartial, useMarkUnpaid, useMarkThanksSent, useMarkAllThanksSent, useMarkReminderSent, usePaidHistory2026 } from '@/hooks/usePayments'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { formatTSh, formatMonthYear, formatDate, currentMonthYear } from '@/lib/formatters'
import { openWhatsApp, sendPaymentThanks, buildPaymentReminderMessage } from '@/lib/whatsapp'
import { useMessageTemplates } from '@/hooks/useMessageTemplates'
import type { Customer, Payment } from '@/types'

type Tab = 'unpaid' | 'partial' | 'paid'

// Shared WhatsApp icon button used on both Unpaid and Paid cards
const WAButton = ({
  sent,
  onClick,
  sentTitle,
  unsentTitle,
}: {
  sent: boolean
  onClick: () => void
  sentTitle: string
  unsentTitle: string
}) => (
  <button
    onClick={onClick}
    title={sent ? sentTitle : unsentTitle}
    className={`p-2 rounded-lg transition-colors ${
      sent
        ? 'text-teal-300 hover:text-teal-500 hover:bg-teal-50'
        : 'text-green-500 hover:bg-green-50'
    }`}
  >
    <div className="relative">
      <MessageCircle size={16} />
      {sent && (
        <span className="absolute -top-1 -right-1 w-3 h-3 bg-teal-500 rounded-full flex items-center justify-center">
          <CheckCircle2 size={8} className="text-white" strokeWidth={3} />
        </span>
      )}
    </div>
  </button>
)

const PaymentList = () => {
  const navigate = useNavigate()
  const [monthYear, setMonthYear] = useState(currentMonthYear())
  const [activeTab, setActiveTab] = useState<Tab>('unpaid')
  const [payingId, setPayingId] = useState<string | null>(null)
  const [partialAmounts, setPartialAmounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')

  const { data: allCustomers = [] } = useCustomers()
  const { data: payments = [], isLoading } = useMonthlyPayments(monthYear)
  const { data: allInstallations = [] } = useAllInstallations()

  const serialsByCustomer = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const inst of allInstallations) {
      if (!inst.ro_serial_number) continue
      if (!map[inst.customer_id]) map[inst.customer_id] = []
      if (!map[inst.customer_id].includes(inst.ro_serial_number))
        map[inst.customer_id].push(inst.ro_serial_number)
    }
    return map
  }, [allInstallations])
  const { data: templates } = useMessageTemplates()
  const markPaid            = useMarkPaid()
  const markPartial         = useMarkPartial()
  const markUnpaid          = useMarkUnpaid()
  const markThanksSent      = useMarkThanksSent()
  const markAllThanksSent   = useMarkAllThanksSent()
  const markReminderSent    = useMarkReminderSent()

  const activeCustomers = allCustomers.filter(c => c.status !== 'Complimentary')
  const paymentMap = new Map(payments.map(p => [p.customer_id, p]))

  // Pre-fetch paid history for all unpaid customers so the reminder message
  // can show every overdue month. Fired once per month view, cached 5 min.
  const allUnpaidIds = useMemo(
    () => activeCustomers
      .filter(c => { const p = paymentMap.get(c.id); return !p || p.status === 'Unpaid' })
      .map(c => c.id),
    [activeCustomers, paymentMap]
  )
  const { data: paidHistoryRaw = [] } = usePaidHistory2026(allUnpaidIds)

  // Build full paid-set: history query + current month payments
  const paidSet = useMemo(() => {
    const s = new Set<string>()
    paidHistoryRaw.forEach(p => s.add(p.customer_id + ':' + p.month_year))
    payments.filter(p => p.status === 'Paid').forEach(p => s.add(p.customer_id + ':' + p.month_year))
    return s
  }, [paidHistoryRaw, payments])

  // Pre-compute reminder message per customer (synchronous at click time → iOS safe)
  const reminderMessages = useMemo(() => {
    const map = new Map<string, string>()
    for (const customer of activeCustomers) {
      const paid = new Set(
        [...paidSet].filter(k => k.startsWith(customer.id + ':')).map(k => k.split(':').slice(1).join(':'))
      )
      map.set(customer.id, buildPaymentReminderMessage({
        name: customer.name,
        installationDate: customer.installation_date,
        monthlyRent: customer.monthly_rent ?? 0,
        paidMonths: paid,
        upToMonth: monthYear,
        serialNumber: customer.ro_serial_number,
        templates,
      }))
    }
    return map
  }, [activeCustomers, paidSet, monthYear, templates])

  const installedByMonth = (installDate?: string) =>
    !installDate || installDate.slice(0, 7) <= monthYear

  const allUnpaid = activeCustomers
    .filter(c => {
      if (!installedByMonth(c.installation_date)) return false
      const p = paymentMap.get(c.id)
      return !p || p.status === 'Unpaid'
    })
    .sort((a, b) => {
      // Unsent reminders first, sent reminders sink to bottom
      const aSent = !!paymentMap.get(a.id)?.reminder_sent_at
      const bSent = !!paymentMap.get(b.id)?.reminder_sent_at
      if (aSent !== bSent) return aSent ? 1 : -1
      return a.name.localeCompare(b.name)
    })
  const allPartial = payments.filter(p => p.status === 'Partial' && installedByMonth(p.customer?.installation_date))
  const allPaid    = payments
    .filter(p => p.status === 'Paid' && installedByMonth(p.customer?.installation_date))
    .sort((a, b) => {
      // Unsent thanks first, sent thanks sink to bottom
      const aSent = !!a.thanks_sent_at
      const bSent = !!b.thanks_sent_at
      if (aSent !== bSent) return aSent ? 1 : -1
      return (a.customer?.name ?? '').localeCompare(b.customer?.name ?? '')
    })

  const q = search.trim().toLowerCase()
  const matchesCustomer = (id: string, name: string) => {
    if (!q) return true
    if (name.toLowerCase().includes(q)) return true
    return (serialsByCustomer[id] ?? []).some(s => s.toLowerCase().includes(q))
  }
  const unpaidCustomers = allUnpaid.filter(c => matchesCustomer(c.id, c.name))
  const partialPayments = allPartial.filter(p => matchesCustomer(p.customer_id, p.customer?.name ?? ''))
  const paidPayments    = allPaid.filter(p => matchesCustomer(p.customer_id, p.customer?.name ?? ''))

  const getWANumber = (c: Customer) => c.whatsapp_number || c.phone

  const handleMarkPaid = async (customer: Customer, method: 'Cash' | 'Mobile Money' = 'Cash') => {
    setPayingId(customer.id)
    // Open WhatsApp before any await — iOS Safari blocks window.open() after async breaks the user gesture chain
    const today = new Date().toISOString().split('T')[0]
    sendPaymentThanks(getWANumber(customer), customer.name, customer.monthly_rent ?? 0, formatMonthYear(monthYear), formatDate(today), templates)
    await markPaid.mutateAsync({
      customerId: customer.id,
      monthYear,
      amount: customer.monthly_rent ?? 0,
      paymentMethod: method,
    })
    setPayingId(null)
    markThanksSent.mutate({ customerId: customer.id, monthYear })
  }

  const handleMarkPartial = async (customer: Customer, method: 'Cash' | 'Mobile Money' = 'Cash') => {
    const raw = partialAmounts[customer.id]
    const amount = Number(raw)
    if (!raw || isNaN(amount) || amount <= 0) return
    setPayingId(customer.id)
    await markPartial.mutateAsync({ customerId: customer.id, monthYear, amount, paymentMethod: method })
    setPartialAmounts(prev => { const n = { ...prev }; delete n[customer.id]; return n })
    setPayingId(null)
  }

  const handleMarkUnpaid = async (customerId: string) => {
    await markUnpaid.mutateAsync({ customerId, monthYear })
  }

  const handleSendThanks = (payment: Payment) => {
    const phone = payment.customer?.whatsapp_number || payment.customer?.phone
    if (!phone) return
    sendPaymentThanks(
      phone,
      payment.customer!.name,
      payment.amount,
      formatMonthYear(monthYear),
      payment.payment_date ? formatDate(payment.payment_date) : undefined,
      templates,
    )
    markThanksSent.mutate({ customerId: payment.customer_id, monthYear })
  }

  const handleSendReminder = (customer: Customer) => {
    // reminderMessages is always populated for every activeCustomer; fallback is a safety net
    const message = reminderMessages.get(customer.id) ?? buildPaymentReminderMessage({
      name: customer.name,
      installationDate: customer.installation_date,
      monthlyRent: customer.monthly_rent ?? 0,
      paidMonths: new Set<string>(),
      upToMonth: monthYear,
      serialNumber: customer.ro_serial_number,
    })
    openWhatsApp(getWANumber(customer), message)
    markReminderSent.mutate({ customerId: customer.id, monthYear, amount: customer.monthly_rent ?? 0 })
  }

  const changeMonth = (dir: 1 | -1) => {
    const [y, m] = monthYear.split('-').map(Number)
    const d = new Date(y, m - 1 + dir)
    setMonthYear(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    setSearch('')
  }

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'unpaid',  label: 'Unpaid',  count: allUnpaid.length },
    { key: 'partial', label: 'Partial', count: allPartial.length },
    { key: 'paid',    label: 'Paid',    count: allPaid.length    },
  ]

  const unsentReminders = allUnpaid.filter(c => !paymentMap.get(c.id)?.reminder_sent_at).length
  const unsentThanks    = allPaid.filter(p => !p.thanks_sent_at).length

  const totalSearchResults = unpaidCustomers.length + partialPayments.length + paidPayments.length

  // ─── Unpaid card ──────────────────────────────────────────────────────────

  const UnpaidCard = ({ customer }: { customer: Customer }) => {
    const reminderSent = !!paymentMap.get(customer.id)?.reminder_sent_at
    return (
      <div className={`rounded-xl p-4 border ${reminderSent ? 'bg-green-50 border-green-200' : 'bg-white border-slate-100'}`}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
            <span className="text-slate-600 font-semibold text-sm">{customer.name.charAt(0)}</span>
          </div>
          <div className="flex-1 min-w-0">
            <button
              onClick={() => navigate(`/customers/${customer.id}`)}
              className="font-medium text-slate-900 text-sm truncate hover:text-teal-600 text-left block w-full"
            >
              {customer.name}
            </button>
            <p className="text-xs text-slate-400">{customer.area} · {formatTSh(customer.monthly_rent ?? 0)}/mo</p>
          </div>
          <WAButton
            sent={reminderSent}
            onClick={() => handleSendReminder(customer)}
            sentTitle="Reminder already sent — tap to send again"
            unsentTitle="Send payment reminder"
          />
        </div>
        <div className="flex gap-2 mt-3">
          <button
            onClick={() => handleMarkPaid(customer, 'Cash')}
            disabled={payingId === customer.id}
            className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            {payingId === customer.id ? 'Saving...' : 'Cash'}
          </button>
          <button
            onClick={() => handleMarkPaid(customer, 'Mobile Money')}
            disabled={payingId === customer.id}
            className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            Mobile Money
          </button>
        </div>
        <div className="mt-2 flex gap-2 items-center">
          <input
            type="text" inputMode="numeric"
            placeholder="Partial amount (TSh)"
            value={partialAmounts[customer.id] ?? ''}
            onChange={e => setPartialAmounts(prev => ({ ...prev, [customer.id]: e.target.value }))}
            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            onClick={() => handleMarkPartial(customer, 'Cash')}
            disabled={payingId === customer.id || !partialAmounts[customer.id]}
            className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            Partial
          </button>
        </div>
      </div>
    )
  }

  // ─── Paid card ────────────────────────────────────────────────────────────

  const PaidCard = ({ payment }: { payment: Payment }) => (
    <div className={`rounded-xl p-4 border ${payment.thanks_sent_at ? 'bg-green-50 border-green-200' : 'bg-white border-slate-100'}`}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
          <CheckCircle2 size={18} className="text-teal-600" />
        </div>
        <div className="flex-1 min-w-0">
          <button
            onClick={() => navigate(`/customers/${payment.customer_id}`)}
            className="font-medium text-slate-900 text-sm truncate hover:text-teal-600 text-left block w-full"
          >
            {payment.customer?.name ?? 'Unknown'}
          </button>
          <p className="text-xs text-slate-400">{payment.payment_date} · {payment.payment_method}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <p className="text-sm font-bold text-teal-600">{formatTSh(payment.amount)}</p>
            <button
              onClick={() => handleMarkUnpaid(payment.customer_id)}
              className="text-xs text-slate-400 hover:text-red-500 mt-0.5"
            >
              Undo
            </button>
          </div>
          <WAButton
            sent={!!payment.thanks_sent_at}
            onClick={() => handleSendThanks(payment)}
            sentTitle="Thanks already sent — tap to send again"
            unsentTitle="Send thank you message"
          />
        </div>
      </div>
    </div>
  )

  return (
    <AppShell>
      <PageHeader
        title="Payments"
        subtitle={formatMonthYear(monthYear)}
        right={
          <button
            onClick={() => navigate('/payments/add')}
            className="flex items-center gap-1.5 bg-teal-600 text-white text-sm font-medium px-3.5 py-2 rounded-full"
          >
            <Plus size={16} /> Record
          </button>
        }
      />

      <div className="px-4 md:px-6 pt-3 space-y-3 pb-8">

        {/* Month selector */}
        <div className="bg-white rounded-2xl p-3 flex items-center justify-between">
          <button onClick={() => changeMonth(-1)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <ChevronLeft size={20} />
          </button>
          <div className="text-center">
            <p className="text-base font-semibold text-slate-900">{formatMonthYear(monthYear)}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {allPaid.length} paid · {allPartial.length} partial · {allUnpaid.length} unpaid
            </p>
          </div>
          <button onClick={() => changeMonth(1)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or serial..."
            className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          )}
        </div>

        {/* ── SEARCH MODE ── */}
        {q ? (
          isLoading ? (
            <div className="space-y-2 animate-pulse">
              {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
            </div>
          ) : totalSearchResults === 0 ? (
            <EmptyState icon={Search} title={`No results for "${search}"`} description="No customer with that name or serial found in this month" />
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 px-1">{totalSearchResults} result{totalSearchResults !== 1 ? 's' : ''} across all statuses</p>
              {unpaidCustomers.map(customer => <UnpaidCard key={customer.id} customer={customer} />)}
              {partialPayments.map(payment => {
                const remaining = (payment.customer?.monthly_rent ?? 0) - payment.amount
                return (
                  <div key={payment.id} className="bg-white rounded-xl p-4 border border-amber-100">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                        <span className="text-amber-700 font-semibold text-sm">{(payment.customer?.name ?? '?').charAt(0)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <button onClick={() => navigate(`/customers/${payment.customer_id}`)} className="font-medium text-slate-900 text-sm hover:text-teal-600 text-left block">
                          {payment.customer?.name ?? 'Unknown'}
                        </button>
                        {remaining > 0 && <p className="text-xs text-amber-600 font-medium">Paid {formatTSh(payment.amount)} · {formatTSh(remaining)} remaining</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <Badge variant="partial">Partial</Badge>
                        <button onClick={() => handleMarkUnpaid(payment.customer_id)} className="block text-xs text-slate-400 hover:text-red-500 mt-1 ml-auto">Undo</button>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Cash' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid — Cash</button>
                      <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Mobile Money' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid — Mobile Money</button>
                    </div>
                  </div>
                )
              })}
              {paidPayments.map(payment => <PaidCard key={payment.id} payment={payment} />)}
            </div>
          )
        ) : (
          <>
            {/* ── NORMAL MODE: tab view ── */}
            <div className="flex bg-white rounded-2xl p-1 gap-1">
              {tabs.map(({ key, label, count }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`flex-1 py-2 rounded-xl text-xs font-medium transition-colors ${
                    activeTab === key ? 'bg-teal-600 text-white' : 'text-slate-500'
                  }`}
                >
                  {label} ({count})
                </button>
              ))}
            </div>

            {/* Unsent counts */}
            {activeTab === 'unpaid' && unsentReminders > 0 && (
              <div className="flex items-center gap-2 px-1">
                <MessageCircle size={13} className="text-green-500 shrink-0" />
                <p className="text-xs text-slate-500">
                  <span className="font-semibold text-green-600">{unsentReminders}</span> reminder{unsentReminders !== 1 ? 's' : ''} not yet sent
                </p>
              </div>
            )}
            {activeTab === 'paid' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    allPaid.forEach(p => {
                      const phone = p.customer?.whatsapp_number || p.customer?.phone
                      if (phone) sendPaymentThanks(
                        phone,
                        p.customer!.name,
                        p.amount,
                        formatMonthYear(monthYear),
                        p.payment_date ? formatDate(p.payment_date) : undefined,
                        templates,
                      )
                    })
                    markAllThanksSent.mutate({ monthYear })
                  }}
                  className="flex-1 flex items-center justify-center gap-2 bg-teal-50 border border-teal-200 rounded-xl py-2.5 text-sm font-medium text-teal-700"
                >
                  <MessageCircle size={16} /> Thank All via WhatsApp ({allPaid.length})
                </button>
                {unsentThanks > 0 && (
                  <span className="shrink-0 bg-green-100 text-green-700 text-xs font-semibold px-2.5 py-1 rounded-full">
                    {unsentThanks} unsent
                  </span>
                )}
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2 animate-pulse">
                {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
              </div>
            ) : activeTab === 'unpaid' ? (
              unpaidCustomers.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="All paid!" description="Every active customer has paid for this month" />
              ) : (
                <div className="space-y-2">
                  {unpaidCustomers.map(customer => <UnpaidCard key={customer.id} customer={customer} />)}
                </div>
              )
            ) : activeTab === 'partial' ? (
              partialPayments.length === 0 ? (
                <EmptyState icon={Clock} title="No partial payments" description="Partially paid customers appear here" />
              ) : (
                <div className="space-y-2">
                  {partialPayments.map(payment => {
                    const remaining = (payment.customer?.monthly_rent ?? 0) - payment.amount
                    return (
                      <div key={payment.id} className="bg-white rounded-xl p-4 border border-amber-100">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                            <span className="text-amber-700 font-semibold text-sm">{(payment.customer?.name ?? '?').charAt(0)}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <button onClick={() => navigate(`/customers/${payment.customer_id}`)} className="font-medium text-slate-900 text-sm truncate hover:text-teal-600 text-left block w-full">
                              {payment.customer?.name ?? 'Unknown'}
                            </button>
                            <p className="text-xs text-slate-400">{payment.payment_date} · {payment.payment_method}</p>
                            {remaining > 0 && <p className="text-xs text-amber-600 font-medium mt-0.5">Paid {formatTSh(payment.amount)} · {formatTSh(remaining)} remaining</p>}
                          </div>
                          <div className="text-right shrink-0">
                            <Badge variant="partial">Partial</Badge>
                            <button onClick={() => handleMarkUnpaid(payment.customer_id)} className="block text-xs text-slate-400 hover:text-red-500 mt-1 ml-auto">Undo</button>
                          </div>
                        </div>
                        <div className="flex gap-2 mt-3">
                          <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Cash' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid — Cash</button>
                          <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Mobile Money' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid — Mobile Money</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            ) : (
              paidPayments.length === 0 ? (
                <EmptyState icon={Clock} title="No payments yet" description="Paid customers will appear here" />
              ) : (
                <div className="space-y-2">
                  {paidPayments.map(payment => <PaidCard key={payment.id} payment={payment} />)}
                </div>
              )
            )}
          </>
        )}
      </div>
    </AppShell>
  )
}

export default PaymentList
