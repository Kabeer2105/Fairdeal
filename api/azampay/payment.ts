import { createClient } from '@supabase/supabase-js'
import type { VercelRequest, VercelResponse } from '@vercel/node'

// ─── Types ────────────────────────────────────────────────────────────────────

interface PaymentData {
  FspReferenceId: string
  PgReferenceId?: string
  Amount: string | number
  BillIdentifier: string
  PaymentDesc?: string
  FspCode?: string
  Country?: string
  TimeStamp?: string
  BillType?: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function validateHash(data: unknown, receivedHash: string, secret: string): Promise<boolean> {
  try {
    const { createHmac, createHash } = await import('crypto')
    const sha256Digest = createHash('sha256').update(JSON.stringify(data), 'utf8').digest()
    const hmacHex = createHmac('sha256', secret).update(sha256Digest).digest('hex')
    return hmacHex === receivedHash
  } catch {
    return false
  }
}

function nextMonthYear(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number)
  const d = new Date(y, m)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ Status: 'fail', StatusCode: 1, Message: 'Method not allowed' })
  }

  // AzamPay wraps the payload: { Request: { Data: {...}, Hash: "..." }, Headers: null }
  const wrapper = req.body as { Request?: { Data?: PaymentData; Hash?: string } } | null
  const body = wrapper?.Request ?? (wrapper as unknown as { Data?: PaymentData; Hash?: string })
  if (!body?.Data || !body?.Hash) {
    return res.status(400).json({ Status: 'fail', StatusCode: 1, Message: 'Invalid request body' })
  }

  // Validate HMAC signature
  const secret = process.env.AZAMPAY_CLIENT_SECRET ?? ''
  if (secret && !(await validateHash(body.Data, body.Hash, secret))) {
    return res.status(401).json({ Status: 'fail', StatusCode: 1, Message: 'Invalid signature' })
  }

  const { FspReferenceId: txnId, BillIdentifier: rawFgs, Amount: rawAmount } = body.Data
  const amountPaid = Number(rawAmount)

  if (!txnId || !rawFgs || isNaN(amountPaid) || amountPaid <= 0) {
    return res.status(400).json({ Status: 'fail', StatusCode: 1, Message: 'Missing required fields' })
  }

  // Normalize: "fgs0415", "FGS 415", "fgs 0415" → "FGS 0415"
  const fgsMatch = rawFgs.trim().toUpperCase().match(/^(FGS|TZ)\s*(\d+)$/)
  if (!fgsMatch) {
    return res.status(404).json({ Status: 'fail', StatusCode: 1, Message: 'Reference number not found' })
  }
  const fgsNumber = `${fgsMatch[1]} ${fgsMatch[2].padStart(4, '0')}`

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // ── Idempotency ───────────────────────────────────────────────────────────
  const { data: dupe } = await supabase
    .from('payments').select('id').eq('azampay_transaction_id', txnId).maybeSingle()
  if (dupe) {
    return res.status(200).json({ MerchantReferenceId: dupe.id, Status: 'Success', StatusCode: 0, Message: 'Already processed.' })
  }

  // ── Find active installation ──────────────────────────────────────────────
  const { data: installation } = await supabase
    .from('customer_installations')
    .select('id, customer_id, monthly_rent')
    .eq('ro_serial_number', fgsNumber)
    .is('end_date', null)
    .maybeSingle()

  if (!installation) {
    return res.status(404).json({ Status: 'fail', StatusCode: 1, Message: 'Reference number not found' })
  }

  const { id: installationId, customer_id: customerId } = installation

  // ── Total monthly rent ────────────────────────────────────────────────────
  const { data: allMachines } = await supabase
    .from('customer_installations')
    .select('monthly_rent')
    .eq('customer_id', customerId)
    .is('end_date', null)

  const totalRent = (allMachines ?? []).reduce((s, m) => s + (m.monthly_rent ?? 0), 0)
  if (totalRent <= 0) {
    return res.status(422).json({ Status: 'fail', StatusCode: 1, Message: 'No active rent configured for this customer' })
  }

  // ── Outstanding months ────────────────────────────────────────────────────
  const { data: outstanding } = await supabase
    .from('payments')
    .select('id, month_year, amount, status')
    .eq('customer_id', customerId)
    .in('status', ['Unpaid', 'Partial'])
    .order('month_year', { ascending: true })

  const today = new Date().toISOString().split('T')[0]
  const currentMonthYear = today.slice(0, 7)

  type MonthEntry = { id: string | null; month_year: string; already_paid: number }

  let toProcess: MonthEntry[] = (outstanding ?? []).map(p => ({
    id: p.id,
    month_year: p.month_year,
    already_paid: p.status === 'Partial' ? (p.amount ?? 0) : 0,
  }))

  if (toProcess.length === 0) {
    const { data: currPaid } = await supabase
      .from('payments').select('id')
      .eq('customer_id', customerId).eq('month_year', currentMonthYear).eq('status', 'Paid')
      .maybeSingle()
    const startMonth = currPaid ? nextMonthYear(currentMonthYear) : currentMonthYear
    toProcess = [{ id: null, month_year: startMonth, already_paid: 0 }]
  }

  // ── Apply payment ─────────────────────────────────────────────────────────
  let remaining = amountPaid
  let firstPaymentId: string | null = null
  let isFirst = true

  for (const entry of toProcess) {
    if (remaining <= 0) break
    const stillOwed = totalRent - entry.already_paid
    if (stillOwed <= 0) continue

    const paying    = Math.min(remaining, stillOwed)
    const newAmount = entry.already_paid + paying
    const newStatus = newAmount >= totalRent ? 'Paid' : 'Partial'
    remaining -= paying

    const row = {
      customer_id: customerId, month_year: entry.month_year, amount: newAmount,
      payment_method: 'Mobile Money', payment_date: today, status: newStatus,
      installation_id: installationId, machine_reference: fgsNumber,
      azampay_transaction_id: isFirst ? txnId : null, payment_source: 'azampay',
    }

    if (entry.id) {
      const { data: updated } = await supabase.from('payments').update(row).eq('id', entry.id).select('id').single()
      if (isFirst) firstPaymentId = updated?.id ?? null
    } else {
      const { data: inserted } = await supabase.from('payments').insert(row).select('id').single()
      if (isFirst) firstPaymentId = inserted?.id ?? null
    }
    isFirst = false
  }

  // ── Overpayment into future months ────────────────────────────────────────
  if (remaining > 0) {
    let futureMonth = nextMonthYear(toProcess[toProcess.length - 1].month_year)
    let limit = 12
    while (remaining > 0 && limit-- > 0) {
      const { data: exist } = await supabase
        .from('payments').select('id, status, amount')
        .eq('customer_id', customerId).eq('month_year', futureMonth).maybeSingle()

      if (exist?.status === 'Paid') { futureMonth = nextMonthYear(futureMonth); continue }

      const alreadyPaid = exist?.amount ?? 0
      const paying      = Math.min(remaining, totalRent - alreadyPaid)
      const newAmount   = alreadyPaid + paying
      remaining -= paying

      const futureRow = {
        customer_id: customerId, month_year: futureMonth, amount: newAmount,
        payment_method: 'Mobile Money', payment_date: today,
        status: newAmount >= totalRent ? 'Paid' : 'Partial',
        installation_id: installationId, machine_reference: fgsNumber,
        azampay_transaction_id: null, payment_source: 'azampay',
      }

      if (exist) await supabase.from('payments').update(futureRow).eq('id', exist.id)
      else        await supabase.from('payments').insert(futureRow)

      futureMonth = nextMonthYear(futureMonth)
    }
  }

  return res.status(200).json({
    MerchantReferenceId: firstPaymentId ?? txnId,
    Status: 'Success',
    StatusCode: 0,
    Message: 'Payment successful.',
  })
}
