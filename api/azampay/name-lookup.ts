import { createClient } from '@supabase/supabase-js'

// ─── Types ────────────────────────────────────────────────────────────────────

interface NameLookupRequest {
  Data: {
    BillIdentifier: string
    Currency: string
    Language: string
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

  const body = await request.json().catch(() => null) as NameLookupRequest | null
  if (!body) return json({ Status: 'fail', StatusCode: 400, Message: 'Invalid JSON' }, 400)

  const secret = process.env.AZAMPAY_CLIENT_SECRET ?? ''

  // Validate HMAC — skipped in sandbox when secret is not yet set
  if (secret && !(await validateHash(body.Data, body.Hash, secret))) {
    return json({ Status: 'fail', StatusCode: 401, Message: 'Invalid signature' }, 401)
  }

  const fgsNumber = body.Data?.BillIdentifier?.trim()
  if (!fgsNumber) {
    return json({ Status: 'fail', StatusCode: 400, Message: 'BillIdentifier is required' }, 400)
  }

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // Find the active installation by FGS number
  const { data: installation } = await supabase
    .from('customer_installations')
    .select('id, customer_id, monthly_rent')
    .eq('ro_serial_number', fgsNumber)
    .eq('status', 'Active')
    .maybeSingle()

  if (!installation) {
    return json({
      Status: 'fail',
      StatusCode: 404,
      Message: 'Reference number not found. Please check the machine number and try again.',
    }, 404)
  }

  // Get the customer's name and status
  const { data: customer } = await supabase
    .from('customers')
    .select('name, status')
    .eq('id', installation.customer_id)
    .maybeSingle()

  if (!customer || customer.status !== 'Active') {
    return json({ Status: 'fail', StatusCode: 404, Message: 'Customer account is inactive.' }, 404)
  }

  // Total monthly rent across all active installations for this customer
  const { data: allInstallations } = await supabase
    .from('customer_installations')
    .select('monthly_rent')
    .eq('customer_id', installation.customer_id)
    .eq('status', 'Active')

  const totalMonthlyRent = (allInstallations ?? []).reduce((sum, i) => sum + (i.monthly_rent ?? 0), 0)

  // Oldest outstanding amount owed right now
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

  return json({
    Status: 'success',
    StatusCode: 200,
    Message: 'Customer found',
    Name: customer.name,
    BillAmount: billAmount > 0 ? billAmount : totalMonthlyRent,
    BillIdentifier: fgsNumber,
  })
}

export const config = { runtime: 'edge' }
