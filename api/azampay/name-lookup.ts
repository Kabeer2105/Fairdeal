import { createClient } from '@supabase/supabase-js'
import type { VercelRequest, VercelResponse } from '@vercel/node'

// ─── Types ────────────────────────────────────────────────────────────────────

interface NameLookupData {
  BillIdentifier: string
  Currency: string
  Language: string
  Country: string
  TimeStamp: string
  BillType: string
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

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ Status: 'fail', StatusCode: 405, Message: 'Method not allowed' })
  }

  // AzamPay wraps the payload: { Request: { Data: {...}, Hash: "..." }, Headers: null }
  const wrapper = req.body as { Request?: { Data?: NameLookupData; Hash?: string } } | null
  const body = wrapper?.Request ?? (wrapper as unknown as { Data?: NameLookupData; Hash?: string })
  if (!body?.Data || !body?.Hash) {
    return res.status(400).json({ Status: 'fail', StatusCode: 400, Message: 'Invalid request body' })
  }

  // Validate HMAC signature
  const secret = process.env.AZAMPAY_CLIENT_SECRET ?? ''
  if (secret && !(await validateHash(body.Data, body.Hash, secret))) {
    return res.status(401).json({ Status: 'fail', StatusCode: 401, Message: 'Invalid signature' })
  }

  const raw = body.Data.BillIdentifier?.trim() ?? ''
  if (!raw) {
    return res.status(400).json({ Status: 'fail', StatusCode: 400, Message: 'BillIdentifier is required' })
  }
  // Normalize: "fgs0415", "FGS 415", "fgs 0415" → "FGS 0415"
  const match = raw.toUpperCase().match(/^(FGS|TZ)\s*(\d+)$/)
  if (!match) {
    return res.status(404).json({ Status: 'fail', StatusCode: 404, Message: 'Reference number not found. Please check the machine number and try again.' })
  }
  const fgsNumber = `${match[1]} ${match[2].padStart(4, '0')}`

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // Find the active installation (active = end_date IS NULL)
  const { data: installation } = await supabase
    .from('customer_installations')
    .select('id, customer_id, monthly_rent')
    .eq('ro_serial_number', fgsNumber)
    .is('end_date', null)
    .maybeSingle()

  if (!installation) {
    return res.status(404).json({
      Status: 'fail',
      StatusCode: 404,
      Message: 'Reference number not found. Please check the machine number and try again.',
    })
  }

  const { data: customer } = await supabase
    .from('customers')
    .select('name, status')
    .eq('id', installation.customer_id)
    .maybeSingle()

  if (!customer || customer.status !== 'Active') {
    return res.status(404).json({ Status: 'fail', StatusCode: 404, Message: 'Customer account is inactive.' })
  }

  // Total monthly rent across all active installations for this customer
  const { data: allCustInstalls } = await supabase
    .from('customer_installations')
    .select('monthly_rent')
    .eq('customer_id', installation.customer_id)
    .is('end_date', null)

  const totalMonthlyRent = (allCustInstalls ?? []).reduce((sum, i) => sum + (i.monthly_rent ?? 0), 0)

  // Oldest outstanding payment
  const { data: oldest } = await supabase
    .from('payments')
    .select('month_year, amount, status')
    .eq('customer_id', installation.customer_id)
    .in('status', ['Unpaid', 'Partial'])
    .order('month_year', { ascending: true })
    .limit(1)
    .maybeSingle()

  const alreadyPaid = oldest?.status === 'Partial' ? (oldest.amount ?? 0) : 0
  const billAmount = totalMonthlyRent - alreadyPaid

  return res.status(200).json({
    Name: customer.name,
    BillAmount: billAmount > 0 ? billAmount : totalMonthlyRent,
    BillIdentifier: raw,
    Status: 'Success',
    Message: 'Name found for the provided BillIdentifier.',
    StatusCode: 0,
  })
}
