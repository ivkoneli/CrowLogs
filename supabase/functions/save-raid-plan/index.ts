// CrowLogs — admin save of a boss's step-by-step raid plan (Supabase Edge Function, Deno).
//
// The only writer to `raid_plans` (public RLS there is read-only). Gated by the same
// ADMIN_TOKEN secret as delete-log. The plan itself is checked for size and rough shape
// here; the site normalizes every field again when it reads one.
//
// Deploy:
//   supabase functions deploy save-raid-plan --no-verify-jwt

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ADMIN_TOKEN = Deno.env.get('ADMIN_TOKEN') || ''
const REST = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1`
const MAX_BYTES = 1_000_000

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Constant-time string compare so the token can't be guessed by timing the response.
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

  if (!ADMIN_TOKEN) return json({ error: 'Server missing ADMIN_TOKEN secret.' }, 500)

  const body = await req.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  if (!safeEqual(token, ADMIN_TOKEN)) return json({ error: 'The admin token was not accepted.' }, 401)

  const slug = typeof body.slug === 'string' ? body.slug : ''
  const plan = body.plan
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return json({ error: 'Bad boss name.' }, 400)
  if (!plan || !Array.isArray(plan.tokens) || !Array.isArray(plan.phases) || !plan.phases.length)
    return json({ error: 'That is not a raid plan.' }, 400)
  if (JSON.stringify(plan).length > MAX_BYTES) return json({ error: 'The plan is too large.' }, 413)

  const res = await fetch(`${REST}/raid_plans?on_conflict=slug`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ slug, plan, updated_at: new Date().toISOString() }),
  })
  if (!res.ok) return json({ error: `Saving failed: HTTP ${res.status}` }, 500)
  return json({ slug })
})
