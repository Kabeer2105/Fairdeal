// Supabase Edge Function: create-technician
//
// Creates a technician auth user + profile + technicians row using the service
// role key. This avoids the supabase.auth.signUp() auto-login behaviour that
// would replace the admin's browser session.
//
// Body: { name: string, email: string, password: string }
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

  // 1. Verify the caller is an authenticated admin.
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
  let body: { name?: string; email?: string; password?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }
  const { name, email, password } = body
  if (!name || !email || !password) return json({ error: 'name, email, and password are required' }, 400)
  if (password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400)

  // 3. Use service-role client — createUser does NOT affect the browser session.
  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name, role: 'technician' },
  })
  if (authError) {
    if (/already registered/i.test(authError.message) || authError.message.includes('already been registered')) {
      return json({ error: 'A technician with this name already exists. Use a different name (e.g. add a last initial).' }, 409)
    }
    return json({ error: authError.message }, 500)
  }
  if (!authData.user) return json({ error: 'Failed to create user account' }, 500)

  const userId = authData.user.id

  // 4. Update profile role (the on_auth_user_created trigger creates the row).
  const { error: profileError } = await adminClient
    .from('profiles')
    .update({ full_name: name, role: 'technician' })
    .eq('id', userId)
  if (profileError) return json({ error: profileError.message }, 500)

  // 5. Insert into technicians table.
  const { data: tech, error: techError } = await adminClient
    .from('technicians')
    .insert({ profile_id: userId, name, email })
    .select()
    .single()
  if (techError) return json({ error: techError.message }, 500)

  return json({ success: true, technician: tech })
})
