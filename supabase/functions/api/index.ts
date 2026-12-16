// CrowLogs public API (Supabase Edge Function, Deno). Read-only, no key needed.
//
//   GET /api                          this list
//   GET /api/player/<name>            a player's raid history (kills; ?wipes=true adds wipes)
//         ?realm=evermoon  ?difficulty=Mythic  ?raid=The Emerald Nightmare  ?limit=200
//   GET /api/log/<logid>              one uploaded log: every pull with each player's numbers
//   GET /api/weeks                    the guild's raids per lockout week (Wednesday reset)
//         ?difficulty=Mythic  ?raid=The Emerald Nightmare
//   GET /api/weeks/<n>                one week: its pulls, merged across uploads, with players
//
// It reads with the anon key (the same public, read-only access the site has) and answers
// in a stable shape of its own, so the tables underneath can change without breaking
// anyone's script. Dates are the raid's wall clock as logged (server time), "YYYY-MM-DD HH:mm".
// Week grouping is the site's own (../_shared/raid-weeks.js), so the numbers match the
// Raids page.
//
// Deploy:
//   supabase functions deploy api --project-ref <ref> --no-verify-jwt
import { groupWeeks, realDate, nightKey, DAY } from '../_shared/raid-weeks.js'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const REST = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1`
const dbHeaders = { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` }
const SITE = 'https://ivkoneli.github.io/CrowLogs/'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

// ── Small per-instance rate limit: 60 requests a minute per IP ────────────────
const LIMIT = 60
const hits = new Map<string, { n: number; reset: number }>()
function limited(ip: string): boolean {
  const now = Date.now()
  const h = hits.get(ip)
  if (!h || now > h.reset) {
    hits.set(ip, { n: 1, reset: now + 60000 })
    if (hits.size > 5000) for (const [k, v] of hits) if (now > v.reset) hits.delete(k)
    return false
  }
  return ++h.n > LIMIT
}

class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message)
  }
}

// PostgREST answers at most 1,000 rows a request: page until a short page.
async function rows(query: string): Promise<any[]> {
  const out: any[] = []
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${REST}/${query}`, { headers: { ...dbHeaders, Range: `${from}-${from + 999}` } })
    if (!res.ok) throw new HttpError(502, `Database error ${res.status}`)
    const page = await res.json()
    out.push(...page)
    if (page.length < 1000) return out
  }
}

const enc = encodeURIComponent
const name = (player: string) => String(player).split('-')[0]
const realm = (player: string) => String(player).split('-')[1] || null
const round = (x: unknown) => (typeof x === 'number' ? Math.round(x) : null)
// "2026-12-15 21:23", the raid's own clock.
const when = (started: number) => realDate(started).toISOString().slice(0, 16).replace('T', ' ')
const logLink = (logid: string, started?: number) => `${SITE}#/log/${enc(logid)}${started != null ? `/${started}` : ''}`

// Class/spec/guild for a set of players, from the armory cache (keys are lowercase).
async function profiles(players: string[]): Promise<Map<string, any>> {
  const out = new Map<string, any>()
  const keys = [...new Set(players.map((p) => p.toLowerCase()))]
  for (let i = 0; i < keys.length; i += 80) {
    const chunk = keys.slice(i, i + 80).map((k) => `"${k.replace(/"/g, '')}"`).join(',')
    for (const c of await rows(`characters?key=in.(${enc(chunk)})&select=key,class,spec,guild,ilvl,faction,race`)) out.set(c.key, c)
  }
  return out
}

const FIGHT_COLS = 'logid,raid,boss,difficulty,player,kill,started,duration,damage,dps,healing,hps,spec,class,ilvl,deaths,boss_pct,discredited'

// ── /player/<name> ───────────────────────────────────────────────────────────
async function player(nameIn: string, q: URLSearchParams) {
  const wanted = nameIn.trim()
  if (!wanted || /[*,()"]/.test(wanted)) throw new HttpError(400, 'Give a character name, e.g. /api/player/Amserau')
  const base = wanted.includes('-') ? wanted : `${wanted}-*`
  let filter = `player=ilike.${enc(base)}&pet=is.false`
  if (q.get('difficulty')) filter += `&difficulty=eq.${enc(q.get('difficulty')!)}`
  if (q.get('raid')) filter += `&raid=eq.${enc(q.get('raid')!)}`
  let list = await rows(`fights?${filter}&select=${FIGHT_COLS}&order=started.desc`)
  const keys = [...new Set(list.map((r) => r.player))]
  const realmQ = q.get('realm')?.toLowerCase()
  const key = keys.find((k) => !realmQ || realm(k)?.toLowerCase() === realmQ)
  if (!key) throw new HttpError(404, `No raid history for ${wanted}${realmQ ? ` on ${realmQ}` : ''}.`)
  if (!realmQ && keys.length > 1) throw new HttpError(409, `More than one ${wanted}: add ?realm=…`, { matches: keys })
  list = list.filter((r) => r.player === key)
  // A night two raiders both uploaded is in two logs: keep the one with more of this
  // player's pulls (the other is the same pulls, often an hour off), so nothing counts twice.
  const perNight = new Map<string, Map<string, number>>()
  for (const r of list) {
    const night = nightKey(r.started)
    if (!perNight.has(night)) perNight.set(night, new Map())
    const m = perNight.get(night)!
    m.set(r.logid, (m.get(r.logid) || 0) + 1)
  }
  const keep = new Set([...perNight].map(([night, m]) => `${night}|${[...m].sort((a, b) => b[1] - a[1])[0][0]}`))
  list = list.filter((r) => keep.has(`${nightKey(r.started)}|${r.logid}`))
  const prof = (await profiles([key])).get(key.toLowerCase()) || {}

  const pulls = new Set(list.map((r) => `${r.logid}|${r.boss}|${r.started}`))
  const kills = list.filter((r) => r.kill !== false)
  // Bests per boss and difficulty, from kills that are on the rankings (not discredited).
  const bests = new Map<string, any>()
  for (const r of kills) {
    if (r.discredited) continue
    const k = `${r.raid}|${r.boss}|${r.difficulty}`
    const b = bests.get(k) || { raid: r.raid, boss: r.boss, difficulty: r.difficulty, kills: 0, best_dps: null, best_hps: null }
    b.kills++
    for (const [m, field] of [['dps', 'best_dps'], ['hps', 'best_hps']] as const) {
      if (!(r[m] > 0) || (b[field] && b[field].value >= r[m])) continue
      b[field] = { value: round(r[m]), spec: r.spec, date: when(r.started), log: r.logid, link: logLink(r.logid, r.started) }
    }
    bests.set(k, b)
  }
  const withWipes = q.get('wipes') === 'true'
  const limit = Math.min(Math.max(parseInt(q.get('limit') || '200', 10) || 200, 1), 1000)
  const history = (withWipes ? list : kills).slice(0, limit).map((r) => ({
    date: when(r.started),
    raid: r.raid,
    boss: r.boss,
    difficulty: r.difficulty,
    result: r.kill === false ? 'wipe' : 'kill',
    boss_hp_left: r.kill === false ? r.boss_pct ?? null : undefined,
    spec: r.spec,
    ilvl: r.ilvl,
    dps: round(r.dps),
    hps: round(r.hps),
    damage: round(r.damage),
    healing: round(r.healing),
    duration_s: round((r.duration || 0) / 1000),
    deaths: Array.isArray(r.deaths) ? r.deaths.length : null,
    unranked: r.discredited === true || undefined,
    log: r.logid,
    link: logLink(r.logid, r.started),
  }))
  return {
    player: name(key),
    realm: realm(key),
    class: prof.class ?? list[0]?.class ?? null,
    spec: prof.spec ?? null,
    guild: prof.guild ?? null,
    ilvl: prof.ilvl ?? null,
    totals: {
      raid_nights: perNight.size,
      pulls: pulls.size,
      kills: kills.length,
      wipes: list.length - kills.length,
    },
    bests: [...bests.values()],
    history,
    history_note: withWipes ? 'Kills and wipes, newest first.' : 'Kills only, newest first. Add ?wipes=true for wipes too.',
  }
}

// One pull's players, best first.
function pullPlayers(list: any[], prof: Map<string, any>) {
  return list
    .filter((r) => !r.pet)
    .map((r) => {
      const p = prof.get(String(r.player).toLowerCase()) || {}
      return {
        name: name(r.player),
        realm: realm(r.player),
        class: r.class ?? p.class ?? null,
        spec: r.spec ?? null,
        ilvl: r.ilvl ?? null,
        dps: round(r.dps),
        hps: round(r.hps),
        damage: round(r.damage),
        healing: round(r.healing),
        deaths: Array.isArray(r.deaths) ? r.deaths.length : null,
      }
    })
    .sort((a, b) => (b.dps || 0) - (a.dps || 0))
}

// ── /log/<logid> ─────────────────────────────────────────────────────────────
async function log(logid: string) {
  if (!/^[\w:-]{3,80}$/.test(logid)) throw new HttpError(400, 'Give a log id, e.g. /api/log/log_19b21ebb')
  const list = await rows(`fights?logid=eq.${enc(logid)}&pet=is.false&select=${FIGHT_COLS}&order=started`)
  if (!list.length) throw new HttpError(404, `No log ${logid}.`)
  const meta = (await rows(`logs?logid=eq.${enc(logid)}&select=label,created_at`))[0] || {}
  const prof = await profiles(list.map((r) => r.player))
  const byPull = new Map<string, any[]>()
  for (const r of list) {
    const k = `${r.boss}|${r.difficulty}|${r.started}`
    if (!byPull.has(k)) byPull.set(k, [])
    byPull.get(k)!.push(r)
  }
  const pulls = [...byPull.values()].map((g, i) => ({
    n: i + 1,
    date: when(g[0].started),
    boss: g[0].boss,
    difficulty: g[0].difficulty,
    result: g[0].kill === false ? 'wipe' : 'kill',
    boss_hp_left: g[0].kill === false ? g[0].boss_pct ?? null : undefined,
    duration_s: round(Math.max(...g.map((r) => r.duration || 0)) / 1000),
    link: logLink(logid, g[0].started),
    players: pullPlayers(g, prof),
  }))
  return {
    log: logid,
    label: meta.label ?? null,
    uploaded: meta.created_at ?? null,
    raid: list[0].raid,
    difficulty: [...new Set(list.map((r) => r.difficulty))].join(' / '),
    date: when(list[0].started),
    players: new Set(list.map((r) => r.player)).size,
    pulls: pulls.length,
    kills: pulls.filter((p) => p.result === 'kill').length,
    wipes: pulls.filter((p) => p.result === 'wipe').length,
    link: logLink(logid),
    encounters: pulls,
  }
}

// ── /weeks and /weeks/<n> ────────────────────────────────────────────────────
async function weeks(q: URLSearchParams, n: number | null) {
  const difficulty = q.get('difficulty') || 'Mythic'
  const raid = q.get('raid') || null
  const cols = n ? FIGHT_COLS : 'logid,raid,boss,difficulty,player,kill,started'
  const list = await rows(`fights?difficulty=eq.${enc(difficulty)}&pet=is.false${raid ? `&raid=eq.${enc(raid)}` : ''}&select=${cols}`)
  const prof = await profiles(list.map((r) => r.player))
  const withGuild = list.map((r) => ({ ...r, guild: prof.get(String(r.player).toLowerCase())?.guild ?? null }))
  const all = groupWeeks(withGuild, { difficulty, raid })
  const day = (d: Date) => d.toISOString().slice(0, 10)
  const summary = (w: any) => ({
    week: w.n,
    start: day(w.start),
    end: day(new Date(w.start.getTime() + 6 * DAY)),
    nights: w.nights,
    pulls: w.pulls.length,
    kills: w.kills,
    wipes: w.wipes,
    first_kills: w.firstKills,
    logs: w.logIds,
    note: w.logIds.length ? undefined : 'No raid logged this week.',
  })
  if (!n) return { difficulty, raid, reset: 'Wednesday 09:00 server time', weeks: all.map(summary) }
  const w = all.find((x) => x.n === n)
  if (!w) throw new HttpError(404, `No week ${n} (there are ${all.length}).`)
  return {
    difficulty,
    raid,
    ...summary(w),
    encounters: w.pulls.map((p: any, i: number) => ({
      n: i + 1,
      night: nightKey(p.started),
      date: when(p.started),
      raid: p.raid,
      boss: p.boss,
      result: p.kill ? 'kill' : 'wipe',
      boss_hp_left: p.kill ? undefined : p.rows[0]?.boss_pct ?? null,
      duration_s: round(Math.max(...p.rows.map((r: any) => r.duration || 0)) / 1000),
      players: pullPlayers(p.rows, prof),
    })),
  }
}

const INDEX = {
  name: 'CrowLogs API',
  about: 'Read-only raid data from CrowLogs. No key needed. Dates are the raid wall clock (server time).',
  site: SITE,
  endpoints: {
    '/api/player/<name>': 'Raid history and best numbers per boss. ?wipes=true ?realm= ?difficulty= ?raid= ?limit=',
    '/api/log/<logid>': 'One uploaded log: every pull with each player’s numbers.',
    '/api/weeks': 'The guild’s raids per lockout week. ?difficulty=Mythic ?raid=',
    '/api/weeks/<n>': 'One week, its pulls merged across uploads, with players.',
  },
  limits: `${LIMIT} requests a minute per IP. Responses are cached for a minute.`,
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const json = (body: unknown, status = 200, cache = true) =>
    new Response(JSON.stringify(body, null, 2), {
      status,
      headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache && status === 200 ? 'public, max-age=60' : 'no-store' },
    })
  if (req.method !== 'GET') return json({ error: 'Only GET.' }, 405)
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  if (limited(ip)) return json({ error: `Too many requests: ${LIMIT} a minute.` }, 429, false)

  const url = new URL(req.url)
  // The function is served under …/api; everything after it is the route.
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  const at = parts.indexOf('api')
  const [route, arg] = parts.slice(at + 1)
  try {
    if (!route) return json(INDEX)
    if (route === 'player' && arg) return json(await player(arg, url.searchParams))
    if (route === 'log' && arg) return json(await log(arg))
    if (route === 'weeks') return json(await weeks(url.searchParams, arg ? parseInt(arg, 10) || -1 : null))
    return json({ error: 'Unknown endpoint.', ...INDEX }, 404)
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status, false)
    console.error(e)
    return json({ error: 'Something went wrong.' }, 500, false)
  }
})
