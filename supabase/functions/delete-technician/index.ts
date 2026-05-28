// Supabase Edge Function: delete-technician
//
// Deletes a technician completely: technicians row, profiles row, and auth user.
// Requires service role to delete from auth.users.
//
// Body: { technician_id: string }
// Caller: must be authenticated and have role='admin' in profiles.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
  const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // 1. Verify caller is an authenticated admin.
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return json({ error: 'Not authenticated' }, 401)

  const { data: profile } = await userClient
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .single()
  if (profile?.role !== 'admin') return json({ error: 'Admin only' }, 403)

  // 2. Validate input.
  let body: { technician_id?: string }
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON body' }, 400) }
  const { technician_id } = body
  if (!technician_id) return json({ error: 'technician_id is required' }, 400)

  // 3. Look up the profile_id via service role client.
  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  const { data: tech, error: techErr } = await adminClient
    .from('technicians')
    .select('profile_id')
    .eq('id', technician_id)
    .single()
  if (techErr || !tech?.profile_id) return json({ error: 'Technician not found' }, 404)

  const profileId = tech.profile_id

  // 4. Delete technicians row.
  await adminClient.from('technicians').delete().eq('id', technician_id)

  // 5. Delete profiles row.
  await adminClient.from('profiles').delete().eq('id', profileId)

  // 6. Delete auth user — requires service role.
  const { error: authDeleteErr } = await adminClient.auth.admin.deleteUser(profileId)
  if (authDeleteErr) return json({ error: authDeleteErr.message }, 500)

  return json({ success: true })
})
