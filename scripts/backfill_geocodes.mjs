// One-shot backfill: geocode every customer with NULL latitude/longitude.
//
// Usage:
//   1. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to your .env.local
//      (the service role key is REQUIRED — anon key can't bulk-update under RLS)
//   2. Run:  node --env-file=.env.local scripts/backfill_geocodes.mjs
//
// Nominatim allows ~1 request/second on the free tier, so 558 customers takes
// roughly 10 minutes. Anything that fails is logged at the end so you know
// which customers still need a manual map pin from the customer detail page.

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.')
  console.error('Add them to .env.local and run: node --env-file=.env.local scripts/backfill_geocodes.mjs')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

async function geocode(address, area) {
  const query = `${address}, ${area}, Dar es Salaam, Tanzania`
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=tz`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'FairDealRO-Backfill/1.0 (admin@fairdeal.local)' },
  })
  if (!res.ok) throw new Error(`Nominatim ${res.status}`)
  const arr = await res.json()
  if (!Array.isArray(arr) || arr.length === 0) return null
  const { lat, lon } = arr[0]
  return { lat: parseFloat(lat), lng: parseFloat(lon) }
}

async function main() {
  const { data: customers, error } = await supabase
    .from('customers')
    .select('id, name, address, area, latitude, longitude')
    .is('latitude', null)
    .is('deleted_at', null)
    .not('address', 'is', null)
  if (error) throw error
  if (!customers || customers.length === 0) {
    console.log('No customers need geocoding. ✓')
    return
  }

  console.log(`Geocoding ${customers.length} customers (~${Math.ceil(customers.length / 60)} min)...`)
  const failed = []
  let done = 0

  for (const c of customers) {
    if (!c.address || !c.area) {
      failed.push({ ...c, reason: 'missing address or area' })
      continue
    }
    try {
      const coords = await geocode(c.address, c.area)
      if (coords) {
        const { error: updErr } = await supabase
          .from('customers')
          .update({ latitude: coords.lat, longitude: coords.lng })
          .eq('id', c.id)
        if (updErr) failed.push({ ...c, reason: updErr.message })
      } else {
        failed.push({ ...c, reason: 'no result from Nominatim' })
      }
    } catch (e) {
      failed.push({ ...c, reason: e.message })
    }

    done++
    if (done % 25 === 0) console.log(`  ${done}/${customers.length}`)
    await sleep(1100) // stay under 1 req/sec
  }

  const successCount = customers.length - failed.length
  console.log(`\n✓ Geocoded ${successCount}/${customers.length}`)
  if (failed.length > 0) {
    console.log(`✗ ${failed.length} failed — drop a pin manually from the customer detail page:\n`)
    for (const f of failed) {
      console.log(`  - ${f.name} (${f.area}) — ${f.address?.slice(0, 60)} — ${f.reason}`)
    }
  }
}

main().catch(e => { console.error(e); process.exit(1) })
