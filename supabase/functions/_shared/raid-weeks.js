// The guild's own raids, merged into lockout weeks. Shared by the site (src/lib/raidWeeks.js:
// the Raids and Crows Wrapped pages) and the public API (supabase/functions/api), so the two
// always count the same pulls. Plain JS, no imports: it runs in the browser and in Deno.
//
// A log is the guild's when it is a real raid (10+ players, a known raid) and at least half of
// its players are in one of the Crows guilds (the armory's guild). Every other group's upload
// scores under 10%, the guild's own runs 60-95%, so the cut is clean. The guild is the
// player's CURRENT one, and the guild gets renamed (Crows at Midnight → Crows of Conquest on
// 2026-12-16 emptied these pages), so any guild with the word "Crows" in its name counts.
//
// Weeks follow the lockout: they start Wednesday 09:00 (server time). A fight's `started` is
// the logger's wall clock stored as if it were UTC in a fixed year (see src/parser.js), so its
// month/day/time are right but its year isn't: the year is the latest one that doesn't put
// the night in the future.
//
// Two raiders uploading the same night (often an hour apart: another time zone) would show
// every pull twice. Within a week, each further upload's pulls are matched to the ones already
// kept (same boss and difficulty, the same start once whole hours are taken off, most of the
// roster shared); a matched pull only adds players the first log missed, an unmatched one is
// kept, moved onto the first log's clock.

export const CROWS_GUILDS = ['Crows of Conquest', 'Crows at Midnight', 'A Murder of Crows']
const isCrows = (guild) => /\bcrows\b/i.test(String(guild || ''))
const MIN_PLAYERS = 10
const MIN_SHARE = 0.5
export const DAY = 86400000
export const WEEK = 7 * DAY
export const HOUR = 3600000
const SAME_PULL_MS = 90000
const SAME_ROSTER = 0.5
// A pull after midnight belongs to the evening it started.
export const EVENING = 6 * HOUR

// Unrecognized encounters (target dummies, trash) are filed under 'Other'.
const anyRealRaid = (raid) => !!raid && raid !== 'Other'

// Real date (UTC-based Date carrying the wall clock) of a fight's `started`.
export function realDate(started, now = Date.now()) {
  const d = new Date(started)
  const y = new Date(now).getUTCFullYear()
  const at = (yy) => Date.UTC(yy, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds())
  const t = at(y)
  return new Date(t > now + 2 * DAY ? at(y - 1) : t)
}

// The evening a pull belongs to, as YYYY-MM-DD.
export const nightKey = (started) => new Date(realDate(started).getTime() - EVENING).toISOString().slice(0, 10)

// Wednesday 09:00 on or before `date` (wall clock, held in UTC fields).
export function weekStartOf(date) {
  const t = date.getTime()
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 9))
  const back = (d.getUTCDay() - 3 + 7) % 7 // days since Wednesday
  let start = d.getTime() - back * DAY
  if (start > t) start -= WEEK
  return start
}

// logid → { logid, raid, difficulty, players: Map(player → guild), first } for the guild's
// logs only. Rows need logid, raid, difficulty, player, pet, started and guild.
export function crowsLogs(fights, isKnownRaid = anyRealRaid) {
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
    if (!isKnownRaid(l.raid) || l.players.size < MIN_PLAYERS) continue
    const ours = [...l.players.values()].filter(isCrows).length
    if (ours / l.players.size >= MIN_SHARE) out.set(l.logid, l)
  }
  return out
}

function pullsOf(rows) {
  const m = new Map()
  for (const r of rows) {
    const k = `${r.boss}|${r.difficulty}|${r.started}`
    let p = m.get(k)
    if (!p) m.set(k, (p = { key: k, raid: r.raid, boss: r.boss, difficulty: r.difficulty, started: r.started, rows: [], roster: new Set() }))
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

// One week's uploads (Map logid → rows) → its pulls in time order, each
// { raid, boss, difficulty, started, kill, rows } with every row on the kept upload's clock.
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
  return kept
    .sort((a, b) => a.started - b.started)
    .map((p) => ({
      raid: p.raid,
      boss: p.boss,
      difficulty: p.difficulty,
      started: p.started,
      // Wipes are flagged false; legacy/unknown counts as a kill (as the log page does).
      kill: p.rows[0]?.kill !== false,
      rows: [...p.rows, ...p.extra].map((r) => ({ ...r, started: p.started })),
    }))
}

// Every week (lockout) the guild raided on `difficulty` (any raid unless `raid` is given),
// from its first such week to its last, empty weeks included so the numbering never skips.
// → [{ n, start, end, nights: [YYYY-MM-DD], logIds, pulls: [pull], wipes, kills, firstKills }]
export function groupWeeks(fights, { difficulty = 'Mythic', raid = null, isKnownRaid = anyRealRaid } = {}) {
  const ours = crowsLogs(fights, isKnownRaid)
  const byWeek = new Map() // week start → Map(logid → rows)
  for (const f of fights) {
    if (!ours.has(f.logid) || f.difficulty !== difficulty || (raid && f.raid !== raid)) continue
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
    const week = { n, start: new Date(ws), end: new Date(ws + WEEK - 1), nights: [], logIds: [], pulls: [], wipes: 0, kills: 0, firstKills: [] }
    weeks.push(week)
    if (!logs) continue
    week.logIds = [...logs.keys()]
    week.pulls = mergeLogs(logs)
    week.nights = [...new Set(week.pulls.map((p) => nightKey(p.started)))]
    for (const p of week.pulls) {
      if (!p.kill) {
        week.wipes++
        continue
      }
      week.kills++
      if (!killed.has(p.boss)) {
        killed.add(p.boss)
        week.firstKills.push(p.boss)
      }
    }
  }
  return weeks
}

// The weeks up to (and including) the one in which every boss in `bosses` had died once.
export function untilCleared(weeks, bosses) {
  const down = new Set()
  for (let i = 0; i < weeks.length; i++) {
    for (const b of weeks[i].firstKills) down.add(b)
    if (bosses.length && bosses.every((b) => down.has(b))) return weeks.slice(0, i + 1)
  }
  return weeks
}
