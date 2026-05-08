import { createClient } from '@supabase/supabase-js'

// ─── Types ────────────────────────────────────────────────────────────────────

interface PaymentRequest {
  Data: {
    FspReferenceId: string   // AzamPay's unique transaction ID (used for idempotency)
    PgReferenceId: string
    Amount: number
    BillIdentifier: string   // FGS machine reference number
    PaymentDesc: string
    FspCode: string          // e.g. "TIGOPESA", "AIRTEL", "MPESA"
    Country: string
    TimeStamp: string
    BillType: string
    AdditionalProperties?: Record<string, unknown>
  }
  Hash: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function validateHash(data: unknown, receivedHash: string, secret: string): Promise<boolean> {
  try {
    const encoder = new TextEncoder()
    // Step 1: SHA-256 of minified JSON
    const sha256Buffer = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(data)))
    const sha256Hex = Array.from(new Uint8Array(sha256Buffer))
      .map(b => b.toString(16).padStart(2, '0')).join('')
    // Step 2: HMAC-SHA256 of the hex string using client secret
    const key = await crypto.subtle.importKey(
      'raw', encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    )
    const hmacBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(sha256Hex))
    const hmacHex = Array.from(new Uint8Array(hmacBuffer))
      .map(b => b.toString(16).padStart(2, '0')).join('')
    return hmacHex === receivedHash
  } catch {
    return false
  }
}

function nextMonthYear(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number)
  const d = new Date(y, m) // JS Date: month is 0-indexed, so m = next month
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ Status: 'fail', StatusCode: 405, Message: 'Method not allowed' }, 405)
  }

  const body = await request.json().catch(() => null) as PaymentRequest | null
  if (!body) return json({ Status: 'fail', StatusCode: 400, Message: 'Invalid JSON' }, 400)

  const secret = process.env.AZAMPAY_CLIENT_SECRET ?? ''

  // Validate HMAC — skipped in sandbox when secret is not yet configured
  if (secret && !(await validateHash(body.Data, body.Hash, secret))) {
    return json({ Status: 'fail', StatusCode: 401, Message: 'Invalid signature' }, 401)
  }

  const { FspReferenceId: txnId, BillIdentifier: fgsNumber, Amount: amountPaid } = body.Data ?? {}

  if (!txnId || !fgsNumber || !amountPaid || amountPaid <= 0) {
    return json({ Status: 'fail', StatusCode: 400, Message: 'Missing required fields' }, 400)
  }

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // ── Idempotency: reject duplicate AzamPay transactions ───────────────────
  const { data: dupe } = await supabase
    .from('payments')
    .select('id')
    .eq('azampay_transaction_id', txnId)
    .maybeSingle()

  if (dupe) {
    return json({ Status: 'success', StatusCode: 200, Message: 'Already processed', MerchantReferenceId: dupe.id })
  }

  // ── Find machine by FGS number ────────────────────────────────────────────
  const { data: installation } = await supabase
    .from('customer_installations')
    .select('id, customer_id, monthly_rent')
    .eq('ro_serial_number', fgsNumber.trim())
    .eq('status', 'Active')
    .maybeSingle()

  if (!installation) {
    return json({ Status: 'fail', StatusCode: 404, Message: 'Reference number not found' }, 404)
  }

  const { id: installationId, customer_id: customerId } = installation

  // ── Total monthly rent across all active machines for this customer ───────
  const { data: allMachines } = await supabase
    .from('customer_installations')
    .select('monthly_rent')
    .eq('customer_id', customerId)
    .eq('status', 'Active')

  const totalRent = (allMachines ?? []).reduce((s, m) => s + (m.monthly_rent ?? 0), 0)
  if (totalRent <= 0) {
    return json({ Status: 'fail', StatusCode: 422, Message: 'No active rent configured for this customer' }, 422)
  }

  // ── Find outstanding months (Unpaid/Partial), oldest first ───────────────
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
    // Unpaid means nothing paid yet — amount column is just the rent, not a real payment
    already_paid: p.status === 'Partial' ? (p.amount ?? 0) : 0,
  }))

  if (toProcess.length === 0) {
    // No outstanding — check if current month is already fully paid
    const { data: currPaid } = await supabase
      .from('payments')
      .select('id')
      .eq('customer_id', customerId)
      .eq('month_year', currentMonthYear)
      .eq('status', 'Paid')
      .maybeSingle()

    const startMonth = currPaid ? nextMonthYear(currentMonthYear) : currentMonthYear
    toProcess = [{ id: null, month_year: startMonth, already_paid: 0 }]
  }

  // ── Apply payment across months, oldest first ─────────────────────────────
  let remaining = amountPaid
  let firstPaymentId: string | null = null
  let isFirst = true

  for (const entry of toProcess) {
    if (remaining <= 0) break

    const stillOwed = totalRent - entry.already_paid
    if (stillOwed <= 0) continue

    const paying = Math.min(remaining, stillOwed)
    const newAmount = entry.already_paid + paying
    const newStatus = newAmount >= totalRent ? 'Paid' : 'Partial'
    remaining -= paying

    const row = {
      customer_id: customerId,
      month_year: entry.month_year,
      amount: newAmount,
      payment_method: 'Mobile Money',
      payment_date: today,
      status: newStatus,
      installation_id: installationId,
      machine_reference: fgsNumber.trim(),
      azampay_transaction_id: isFirst ? txnId : null,
      payment_source: 'azampay',
    }

    if (entry.id) {
      const { data: updated } = await supabase
        .from('payments').update(row).eq('id', entry.id).select('id').single()
      if (isFirst) firstPaymentId = updated?.id ?? null
    } else {
      const { data: inserted } = await supabase
        .from('payments').insert(row).select('id').single()
      if (isFirst) firstPaymentId = inserted?.id ?? null
    }

    isFirst = false
  }

  // ── Carry overpayment into future months ──────────────────────────────────
  if (remaining > 0) {
    let futureMonth = nextMonthYear(toProcess[toProcess.length - 1].month_year)
    let limit = 12

    while (remaining > 0 && limit-- > 0) {
      const { data: exist } = await supabase
        .from('payments')
        .select('id, status, amount')
        .eq('customer_id', customerId)
        .eq('month_year', futureMonth)
        .maybeSingle()

      if (exist?.status === 'Paid') {
        futureMonth = nextMonthYear(futureMonth)
        continue
      }

      const alreadyPaid = exist?.amount ?? 0
      const paying = Math.min(remaining, totalRent - alreadyPaid)
      const newAmount = alreadyPaid + paying
      remaining -= paying

      const futureRow = {
        customer_id: customerId,
        month_year: futureMonth,
        amount: newAmount,
        payment_method: 'Mobile Money',
        payment_date: today,
        status: newAmount >= totalRent ? 'Paid' : 'Partial',
        installation_id: installationId,
        machine_reference: fgsNumber.trim(),
        azampay_transaction_id: null,
        payment_source: 'azampay',
      }

      if (exist) {
        await supabase.from('payments').update(futureRow).eq('id', exist.id)
      } else {
        await supabase.from('payments').insert(futureRow)
      }

      futureMonth = nextMonthYear(futureMonth)
    }
  }

  return json({
    Status: 'success',
    StatusCode: 200,
    Message: 'Payment recorded successfully',
    MerchantReferenceId: firstPaymentId ?? txnId,
  })
}

export const config = { runtime: 'edge' }
