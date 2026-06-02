import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, MessageCircle, CheckCircle2, Clock, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useCustomers } from '@/hooks/useCustomers'
import { useMonthlyPayments, useMarkPaid, useMarkPartial, useMarkUnpaid } from '@/hooks/usePayments'
import { AppShell } from '@/components/layout/AppShell'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Badge } from '@/components/ui/Badge'
import { formatTSh, formatMonthYear, currentMonthYear } from '@/lib/formatters'
import { sendPaymentReminder, sendPaymentThanks } from '@/lib/whatsapp'
import type { Customer } from '@/types'

type Tab = 'unpaid' | 'partial' | 'paid'

const PaymentList = () => {
  const navigate = useNavigate()
  const [monthYear, setMonthYear] = useState(currentMonthYear())
  const [activeTab, setActiveTab] = useState<Tab>('unpaid')
  const [payingId, setPayingId] = useState<string | null>(null)
  const [partialAmounts, setPartialAmounts] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')

  const { data: allCustomers = [] } = useCustomers()
  const { data: payments = [], isLoading } = useMonthlyPayments(monthYear)
  const markPaid    = useMarkPaid()
  const markPartial = useMarkPartial()
  const markUnpaid  = useMarkUnpaid()

  const activeCustomers = allCustomers.filter(c => c.status !== 'Complimentary')
  const paymentMap = new Map(payments.map(p => [p.customer_id, p]))

  const installedByMonth = (installDate?: string) =>
    !installDate || installDate.slice(0, 7) <= monthYear

  // Unfiltered counts for tab badges and summary line
  const allUnpaid = activeCustomers.filter(c => {
    if (!installedByMonth(c.installation_date)) return false
    const p = paymentMap.get(c.id)
    return !p || p.status === 'Unpaid'
  })
  const allPartial = payments.filter(p => p.status === 'Partial' && installedByMonth(p.customer?.installation_date))
  const allPaid    = payments.filter(p => p.status === 'Paid'    && installedByMonth(p.customer?.installation_date))

  // Search filter applied only when typing
  const q = search.trim().toLowerCase()
  const unpaidCustomers = q ? allUnpaid.filter(c => c.name.toLowerCase().includes(q)) : allUnpaid
  const partialPayments = q ? allPartial.filter(p => (p.customer?.name ?? '').toLowerCase().includes(q)) : allPartial
  const paidPayments    = q ? allPaid.filter(p => (p.customer?.name ?? '').toLowerCase().includes(q)) : allPaid

  const handleMarkPaid = async (customer: Customer, method: 'Cash' | 'Mobile Money' = 'Cash') => {
    setPayingId(customer.id)
    await markPaid.mutateAsync({ customerId: customer.id, monthYear, amount: customer.monthly_rent ?? 0, paymentMethod: method })
    setPayingId(null)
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

  const changeMonth = (dir: 1 | -1) => {
    const [y, m] = monthYear.split('-').map(Number)
    const d = new Date(y, m - 1 + dir)
    setMonthYear(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    setSearch('')
  }

  const getWANumber = (c: Customer) => c.whatsapp_number || c.phone

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'unpaid',  label: 'Unpaid',  count: allUnpaid.length },
    { key: 'partial', label: 'Partial', count: allPartial.length },
    { key: 'paid',    label: 'Paid',    count: allPaid.length    },
  ]

  const totalSearchResults = unpaidCustomers.length + partialPayments.length + paidPayments.length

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

        {/* Search — above tabs so it searches ALL statuses at once */}
        <div className="relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search any customer across all statuses..."
            className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          )}
        </div>

        {/* ── SEARCH MODE: unified results across all statuses ── */}
        {q ? (
          isLoading ? (
            <div className="space-y-2 animate-pulse">
              {[1,2,3].map(i => <div key={i} className="bg-white rounded-xl h-16" />)}
            </div>
          ) : totalSearchResults === 0 ? (
            <EmptyState icon={Search} title={`No results for "${search}"`} description="No customer with that name found in this month" />
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 px-1">{totalSearchResults} result{totalSearchResults !== 1 ? 's' : ''} across all statuses</p>

              {/* Unpaid results */}
              {unpaidCustomers.map(customer => (
                <div key={customer.id} className="bg-white rounded-xl p-4 border border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                      <span className="text-slate-600 font-semibold text-sm">{customer.name.charAt(0)}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <button onClick={() => navigate(`/customers/${customer.id}`)} className="font-medium text-slate-900 text-sm hover:text-teal-600 text-left block">
                        {customer.name}
                      </button>
                      <p className="text-xs text-slate-400">{customer.area} · {formatTSh(customer.monthly_rent ?? 0)}/mo</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-medium">Unpaid</span>
                      <button onClick={() => sendPaymentReminder(getWANumber(customer), customer.name, customer.monthly_rent ?? 0, customer.ro_serial_number)} className="p-1.5 rounded-lg text-green-500 hover:bg-green-50">
                        <MessageCircle size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => handleMarkPaid(customer, 'Cash')} disabled={payingId === customer.id} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold disabled:opacity-50">
                      {payingId === customer.id ? 'Saving...' : '✓ Cash'}
                    </button>
                    <button onClick={() => handleMarkPaid(customer, 'Mobile Money')} disabled={payingId === customer.id} className="flex-1 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold disabled:opacity-50">
                      ✓ Mobile Money
                    </button>
                  </div>
                  <div className="mt-2 flex gap-2 items-center">
                    <input
                      type="number"
                      placeholder="Partial amount (TSh)"
                      value={partialAmounts[customer.id] ?? ''}
                      onChange={e => setPartialAmounts(prev => ({ ...prev, [customer.id]: e.target.value }))}
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button onClick={() => handleMarkPartial(customer, 'Cash')} disabled={payingId === customer.id || !partialAmounts[customer.id]} className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap">
                      Partial
                    </button>
                  </div>
                </div>
              ))}

              {/* Partial results */}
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
                      <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Cash' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid (Cash)</button>
                      <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Mobile Money' })} className="flex-1 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold">Mark Fully Paid (M-Money)</button>
                    </div>
                  </div>
                )
              })}

              {/* Paid results */}
              {paidPayments.map(payment => (
                <div key={payment.id} className="bg-white rounded-xl p-4 border border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                      <CheckCircle2 size={18} className="text-teal-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <button onClick={() => navigate(`/customers/${payment.customer_id}`)} className="font-medium text-slate-900 text-sm hover:text-teal-600 text-left block">
                        {payment.customer?.name ?? 'Unknown'}
                      </button>
                      <p className="text-xs text-slate-400">{payment.payment_date} · {payment.payment_method}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-teal-600">{formatTSh(payment.amount)}</p>
                      <button onClick={() => handleMarkUnpaid(payment.customer_id)} className="text-xs text-slate-400 hover:text-red-500 mt-0.5">Undo</button>
                    </div>
                  </div>
                </div>
              ))}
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

            {/* Bulk actions */}
            {activeTab === 'unpaid' && allUnpaid.length > 0 && (
              <button onClick={() => allUnpaid.forEach(c => sendPaymentReminder(getWANumber(c), c.name, c.monthly_rent ?? 0, c.ro_serial_number))} className="w-full flex items-center justify-center gap-2 bg-green-50 border border-green-200 rounded-xl py-2.5 text-sm font-medium text-green-700">
                <MessageCircle size={16} /> Remind All Unpaid via WhatsApp ({allUnpaid.length})
              </button>
            )}
            {activeTab === 'paid' && allPaid.length > 0 && (
              <button onClick={() => allPaid.forEach(p => { const phone = p.customer?.whatsapp_number || p.customer?.phone; if (phone) sendPaymentThanks(phone, p.customer!.name, p.amount, formatMonthYear(monthYear)) })} className="w-full flex items-center justify-center gap-2 bg-teal-50 border border-teal-200 rounded-xl py-2.5 text-sm font-medium text-teal-700">
                <MessageCircle size={16} /> Thank All Paid via WhatsApp ({allPaid.length})
              </button>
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
                  {unpaidCustomers.map(customer => (
                    <div key={customer.id} className="bg-white rounded-xl p-4 border border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                          <span className="text-slate-600 font-semibold text-sm">{customer.name.charAt(0)}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <button onClick={() => navigate(`/customers/${customer.id}`)} className="font-medium text-slate-900 text-sm truncate hover:text-teal-600 text-left block w-full">
                            {customer.name}
                          </button>
                          <p className="text-xs text-slate-400">{customer.area} · {formatTSh(customer.monthly_rent ?? 0)}/mo</p>
                        </div>
                        <button onClick={() => sendPaymentReminder(getWANumber(customer), customer.name, customer.monthly_rent ?? 0, customer.ro_serial_number)} className="p-2 rounded-lg text-green-500 hover:bg-green-50">
                          <MessageCircle size={16} />
                        </button>
                      </div>
                      <div className="flex gap-2 mt-3">
                        <button onClick={() => handleMarkPaid(customer, 'Cash')} disabled={payingId === customer.id} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold disabled:opacity-50">
                          {payingId === customer.id ? 'Saving...' : '✓ Cash'}
                        </button>
                        <button onClick={() => handleMarkPaid(customer, 'Mobile Money')} disabled={payingId === customer.id} className="flex-1 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold disabled:opacity-50">
                          ✓ Mobile Money
                        </button>
                      </div>
                      <div className="mt-2 flex gap-2 items-center">
                        <input
                          type="number"
                          placeholder="Partial amount (TSh)"
                          value={partialAmounts[customer.id] ?? ''}
                          onChange={e => setPartialAmounts(prev => ({ ...prev, [customer.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
                        />
                        <button onClick={() => handleMarkPartial(customer, 'Cash')} disabled={payingId === customer.id || !partialAmounts[customer.id]} className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap">
                          Partial
                        </button>
                      </div>
                    </div>
                  ))}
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
                          <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Cash' })} className="flex-1 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold">Mark Fully Paid (Cash)</button>
                          <button onClick={() => markPaid.mutate({ customerId: payment.customer_id, monthYear, amount: payment.customer?.monthly_rent ?? payment.amount, paymentMethod: 'Mobile Money' })} className="flex-1 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-semibold">Mark Fully Paid (M-Money)</button>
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
                  {paidPayments.map(payment => (
                    <div key={payment.id} className="bg-white rounded-xl p-4 border border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                          <CheckCircle2 size={18} className="text-teal-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <button onClick={() => navigate(`/customers/${payment.customer_id}`)} className="font-medium text-slate-900 text-sm truncate hover:text-teal-600 text-left block w-full">
                            {payment.customer?.name ?? 'Unknown'}
                          </button>
                          <p className="text-xs text-slate-400">{payment.payment_date} · {payment.payment_method}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-teal-600">{formatTSh(payment.amount)}</p>
                          <button onClick={() => handleMarkUnpaid(payment.customer_id)} className="text-xs text-slate-400 hover:text-red-500 mt-0.5">Undo</button>
                        </div>
                      </div>
                    </div>
                  ))}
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
