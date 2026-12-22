// Where a boss's step-by-step plan comes from: the version saved by the admin in the
// database if there is one, otherwise the plan shipped with the site.
import { supabase } from '../supabase.js'
import { adminToken } from '../admin.js'
import { normalizePlan } from './model.js'
import nythendra from './nythendra.js'

const SHIPPED = { nythendra }
export const shippedPlan = (slug) => SHIPPED[slug] || null

// → { plan, saved, error }. `error` means the saved version couldn't be read, so the
// editor must not overwrite it blindly.
export async function loadPlan(slug) {
  const fallback = shippedPlan(slug)
  if (!supabase) return { plan: fallback, saved: false, error: null }
  try {
    // On a bad connection, don't hold back the shipped plan for long.
    const { data, error } = await Promise.race([
      supabase.from('raid_plans').select('plan').eq('slug', slug).maybeSingle(),
      new Promise((r) => setTimeout(() => r({ error: { message: 'request timed out' } }), 6000)),
    ])
    if (error) return { plan: fallback, saved: false, error: error.message }
    const plan = data ? normalizePlan(data.plan) : null
    if (data && !plan) return { plan: fallback, saved: false, error: 'the saved plan is damaged' }
    return { plan: plan || fallback, saved: !!plan, error: null }
  } catch (e) {
    return { plan: fallback, saved: false, error: e.message }
  }
}

// Admin only: the edge function checks the token.
export async function savePlan(slug, plan) {
  if (!supabase) throw new Error('No database configured.')
  const { error } = await supabase.functions.invoke('save-raid-plan', { body: { token: adminToken(), slug, plan } })
  if (!error) return
  const body = await error.context?.json?.().catch(() => null)
  throw new Error(body?.error || error.message)
}

// Unsaved edits survive a reload or an accidental tab close.
const draftKey = (slug) => `crowlogs.raidplan.${slug}`
export function readDraft(slug) {
  try {
    return normalizePlan(JSON.parse(localStorage.getItem(draftKey(slug))))
  } catch {
    return null
  }
}
export function writeDraft(slug, plan) {
  try {
    if (plan) localStorage.setItem(draftKey(slug), JSON.stringify(plan))
    else localStorage.removeItem(draftKey(slug))
  } catch {
    /* storage blocked or full: edits just aren't backed up */
  }
}
