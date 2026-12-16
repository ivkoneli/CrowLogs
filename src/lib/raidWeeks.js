// "Our Raids": the guild's own uploads, merged into lockout weeks.
//
// A log is the guild's when it is a real raid (10+ players, a known raid) and at least half of
// its players are in one of the Crows guilds (the armory's guild, see characters.js). Every
// other group's upload scores under 10%, the guild's own runs 60-95%, so the cut is clean.
//
// Weeks follow the lockout: they start Wednesday 09:00 (server time). A fight's `started` is
// the logger's wall clock stored as if it were UTC in a fixed year (see parser.js), so its
// month/day/time are right but its year isn't: the year is the latest one that doesn't put
// the night in the future.
//
// Two raiders uploading the same night (often an hour apart: another time zone) would show
// every pull twice. Within a week, each further upload's pulls are matched to the ones already
// kept (same boss and difficulty, the same start once whole hours are taken off, most of the
// roster shared); a matched pull only adds players the first log missed, an unmatched one is
// kept, moved onto the first log's clock.
import { logSummary } from './rankings.js'
import { RAIDS } from './raids.js'

export const CROWS_GUILDS = ['Crows at Midnight', 'A Murder of Crows']
const CROWS = new Set(CROWS_GUILDS.map((g) => g.toLowerCase()))
const MIN_PLAYERS = 10
const MIN_SHARE = 0.5
const DAY = 86400000
const WEEK = 7 * DAY
const HOUR = 3600000
const SAME_PULL_MS = 90000
const SAME_ROSTER = 0.5

// The Crows Wrapped story: this raid on this difficulty, from the first week the guild pulled
// it to the week its last boss died for the first time.
export const WRAPPED = { raid: 'The Emerald Nightmare', difficulty: 'Mythic' }

const SHORT_BOSS = { 'Dragons of Nightmare': 'Dragons', 'Elerethe Renferal': 'Elerethe', "Il'gynoth, The Heart of Corruption": "Il'gynoth" }
export const shortBoss = (b) => SHORT_BOSS[b] || b

// Real date (UTC-based Date carrying the wall clock) of a fight's `started`.
export function realDate(started, now = Date.now()) {
  const d = new Date(started)
  const y = new Date(now).getUTCFullYear()
  const at = (yy) => Date.UTC(yy, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds())
  const t = at(y)
  return new Date(t > now + 2 * DAY ? at(y - 1) : t)
}

// Wednesday 09:00 on or before `date` (wall clock, held in UTC fields).
export function weekStartOf(date) {
  const t = date.getTime()
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 9))
  let back = (d.getUTCDay() - 3 + 7) % 7 // days since Wednesday
  let start = d.getTime() - back * DAY
  if (start > t) start -= WEEK
  return start
}

const knownRaids = new Set(RAIDS.map((r) => r.name))

// logid → { raid, difficulty, players, share } for the guild's logs only.
export function crowsLogs(fights) {
  const logs = new Map()
  for (const f of fights) {
    if (f.pet) continue
    let l = logs.get(f.logid)
    if (!l) logs.set(f.logid, (l = { logid: f.logid, raid: f.raid, difficulty: f.difficulty, players: new Map(), first: f.started }))
    l.players.set(f.player, f.guild)
    if (f.started < l.first) l.first = f.started
  }
  const out = new Map()
  for (const l of logs.values()) {
    if (!knownRaids.has(l.raid) || l.players.size < MIN_PLAYERS) continue
    const ours = [...l.players.values()].filter((g) => g && CROWS.has(String(g).toLowerCase())).length
    if (ours / l.players.size >= MIN_SHARE) out.set(l.logid, l)
  }
  return out
}

function pullsOf(rows) {
  const m = new Map()
  for (const r of rows) {
    const k = `${r.boss}|${r.difficulty}|${r.started}`
    let p = m.get(k)
    if (!p) m.set(k, (p = { key: k, boss: r.boss, difficulty: r.difficulty, started: r.started, rows: [], roster: new Set() }))
    p.rows.push(r)
    if (!r.pet) p.roster.add(r.player)
  }
  return [...m.values()]
}

function sameRoster(a, b) {
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  return inter / (Math.min(a.size, b.size) || 1) >= SAME_ROSTER
}

// One week's uploads → the pulls to show, each a list of fight rows (copies on one clock).
function mergeLogs(logRows) {
  const ordered = [...logRows.entries()].map(([logid, rows]) => ({ logid, pulls: pullsOf(rows) })).sort((a, b) => b.pulls.length - a.pulls.length)
  const kept = []
  for (const { logid, pulls } of ordered) {
    // Only another upload's pull can be a twin: one log's quick re-pulls are real pulls.
    const same = (k, p, t) => k.logid !== logid && k.boss === p.boss && k.difficulty === p.difficulty && Math.abs(t - k.started) <= SAME_PULL_MS && sameRoster(p.roster, k.roster)
    // This upload's clock offset against the pulls kept so far: whole hours, best match wins.
    let best = { off: 0, hits: -1 }
    for (let h = -3; h <= 3; h++) {
      const off = h * HOUR
      const hits = pulls.filter((p) => kept.some((k) => same(k, p, p.started - off))).length
      if (hits > best.hits || (hits === best.hits && h === 0)) best = { off, hits }
    }
    for (const p of pulls) {
      const t = p.started - best.off
      const twin = kept.find((k) => same(k, p, t))
      if (twin) {
        // Same pull from another logger: only add who the kept copy is missing.
        for (const r of p.rows) if (!r.pet && !twin.roster.has(r.player)) twin.extra.push(r)
        continue
      }
      kept.push({ ...p, logid, started: t, extra: [] })
    }
  }
  return kept.sort((a, b) => a.started - b.started)
}

// Every week (lockout) the guild raided on `difficulty` (any raid unless `raid` is given),
// from its first such week to its last, empty weeks included so the numbering never skips.
// → [{ n, start, end, nights: [Date], log, logIds, firstKills: [boss], pulls, wipes, kills }]
export function crowsWeeks(fights, { difficulty = 'Mythic', raid = null } = {}) {
  const ours = crowsLogs(fights)
  const byWeek = new Map() // week start → Map(logid → rows)
  for (const f of fights) {
    const l = ours.get(f.logid)
    if (!l || f.difficulty !== difficulty || (raid && f.raid !== raid)) continue
    const ws = weekStartOf(realDate(f.started))
    if (!byWeek.has(ws)) byWeek.set(ws, new Map())
    const logs = byWeek.get(ws)
    if (!logs.has(f.logid)) logs.set(f.logid, [])
    logs.get(f.logid).push(f)
  }
  if (!byWeek.size) return []
  const starts = [...byWeek.keys()].sort((a, b) => a - b)
  const weeks = []
  const killed = new Set()
  for (let ws = starts[0], n = 1; ws <= starts[starts.length - 1]; ws += WEEK, n++) {
    const logs = byWeek.get(ws)
    const week = { n, start: new Date(ws), end: new Date(ws + WEEK - 1), nights: [], logIds: [], log: null, firstKills: [], pulls: 0, wipes: 0, kills: 0 }
    weeks.push(week)
    if (!logs) continue
    week.logIds = [...logs.keys()]
    const id = `week:${difficulty}:${n}`
    const pulls = mergeLogs(logs)
    const rows = []
    const nights = new Map()
    for (const p of pulls) {
      for (const r of [...p.rows, ...p.extra]) rows.push({ ...r, logid: id, started: p.started })
      const night = realDate(p.started)
      // A raid past midnight still belongs to the evening it started.
      const key = new Date(night.getTime() - 6 * HOUR).toISOString().slice(0, 10)
      if (!nights.has(key)) nights.set(key, night)
    }
    week.nights = [...nights.values()]
    week.log = logSummary(rows, id)
    for (const e of week.log.encounters) {
      if (e.kill) {
        week.kills++
        if (!killed.has(e.boss)) {
          killed.add(e.boss)
          week.firstKills.push(e.boss)
        }
      } else week.wipes++
    }
    week.pulls = week.log.encounters.length
  }
  return weeks
}

// The Crows Wrapped weeks: the WRAPPED raid's progression, up to the week every boss had died.
export function wrappedWeeks(fights) {
  const weeks = crowsWeeks(fights, WRAPPED)
  const bosses = RAIDS.find((r) => r.name === WRAPPED.raid)?.bosses || []
  const down = new Set()
  for (let i = 0; i < weeks.length; i++) {
    for (const b of weeks[i].firstKills) down.add(b)
    if (bosses.length && bosses.every((b) => down.has(b))) return weeks.slice(0, i + 1)
  }
  return weeks
}

const DAY_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
const SHORT_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
export const fmtNight = (d) => DAY_FMT.format(d)
export const fmtShort = (d) => SHORT_FMT.format(d)
// Wednesday → Tuesday (the lockout's last raid evening).
export const fmtRange = (w) => `${fmtShort(w.start)} – ${fmtShort(new Date(w.start.getTime() + 6 * DAY))}`
