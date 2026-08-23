import { createClient } from '@supabase/supabase-js'
import type { VercelRequest, VercelResponse } from '@vercel/node'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ Status: 'fail', StatusCode: 405, Message: 'Method not allowed' })
  }

  const body = req.body as { MerchantReferenceId?: string } | null
  const referenceId = body?.MerchantReferenceId
  if (!referenceId) {
    return res.status(400).json({ Status: 'fail', StatusCode: 400, Message: 'MerchantReferenceId is required' })
  }

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

  const { data: payment } = await supabase
    .from('payments')
    .select('id, status, amount, month_year')
    .or(`id.eq.${referenceId},azampay_transaction_id.eq.${referenceId}`)
    .maybeSingle()

  if (!payment) {
    return res.status(404).json({ Status: 'fail', StatusCode: 404, Message: 'Transaction not found' })
  }

  return res.status(200).json({
    Status: 'success', StatusCode: 200, Message: 'Transaction found',
    MerchantReferenceId: payment.id,
    TransactionStatus: payment.status,
    Amount: payment.amount,
    MonthYear: payment.month_year,
  })
}
