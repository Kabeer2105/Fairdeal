import { createClient } from '@supabase/supabase-js'

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ Status: 'fail', StatusCode: 405, Message: 'Method not allowed' }, 405)
  }

  const body = await request.json().catch(() => null) as { MerchantReferenceId?: string } | null
  if (!body) return json({ Status: 'fail', StatusCode: 400, Message: 'Invalid JSON' }, 400)

  const { MerchantReferenceId: referenceId } = body
  if (!referenceId) {
    return json({ Status: 'fail', StatusCode: 400, Message: 'MerchantReferenceId is required' }, 400)
  }

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  // Look up by our payment ID or by AzamPay transaction ID
  const { data: payment } = await supabase
    .from('payments')
    .select('id, status, amount, month_year, azampay_transaction_id, machine_reference')
    .or(`id.eq.${referenceId},azampay_transaction_id.eq.${referenceId}`)
    .maybeSingle()

  if (!payment) {
    return json({ Status: 'fail', StatusCode: 404, Message: 'Transaction not found' }, 404)
  }

  return json({
    Status: 'success',
    StatusCode: 200,
    Message: 'Transaction found',
    MerchantReferenceId: payment.id,
    TransactionStatus: payment.status,
    Amount: payment.amount,
    MonthYear: payment.month_year,
  })
}

export const config = { runtime: 'edge' }
