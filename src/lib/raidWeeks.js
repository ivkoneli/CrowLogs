// "Our Raids": the guild's own uploads, merged into lockout weeks. The grouping lives in
// supabase/functions/_shared/raid-weeks.js (shared with the public API, so both count the
// same pulls); this adds what the pages need: each week as a log the log view can show.
import { logSummary } from './rankings.js'
import { RAIDS } from './raids.js'
import { groupWeeks, untilCleared, crowsLogs as crowsLogsOf, realDate, nightKey, DAY } from '../../supabase/functions/_shared/raid-weeks.js'

export { CROWS_GUILDS, realDate, weekStartOf } from '../../supabase/functions/_shared/raid-weeks.js'

// The Crows Wrapped story: this raid on this difficulty, from the first week the guild pulled
// it to the week its last boss died for the first time.
export const WRAPPED = { raid: 'The Emerald Nightmare', difficulty: 'Mythic' }

const SHORT_BOSS = { 'Dragons of Nightmare': 'Dragons', 'Elerethe Renferal': 'Elerethe', "Il'gynoth, The Heart of Corruption": "Il'gynoth" }
export const shortBoss = (b) => SHORT_BOSS[b] || b

const knownRaids = new Set(RAIDS.map((r) => r.name))
const isKnownRaid = (raid) => knownRaids.has(raid)

export const crowsLogs = (fights) => crowsLogsOf(fights, isKnownRaid)

// Every week the guild raided on `difficulty`, each with its pulls as one log (`week.log`,
// logSummary's shape) and its nights as dates. Empty weeks have no log.
export function crowsWeeks(fights, { difficulty = 'Mythic', raid = null } = {}) {
  return groupWeeks(fights, { difficulty, raid, isKnownRaid }).map((w) => {
    const id = `week:${difficulty}:${w.n}`
    const rows = w.pulls.flatMap((p) => p.rows.map((r) => ({ ...r, logid: id })))
    const nights = w.nights.map((k) => {
      const first = w.pulls.find((p) => nightKey(p.started) === k)
      return realDate(first.started)
    })
    return { ...w, pulls: w.pulls.length, nights, log: rows.length ? logSummary(rows, id) : null }
  })
}

// The Crows Wrapped weeks: the WRAPPED raid's progression, up to the week every boss had died.
export function wrappedWeeks(fights) {
  const bosses = RAIDS.find((r) => r.name === WRAPPED.raid)?.bosses || []
  return untilCleared(crowsWeeks(fights, WRAPPED), bosses)
}

const DAY_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
const SHORT_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
export const fmtNight = (d) => DAY_FMT.format(d)
export const fmtShort = (d) => SHORT_FMT.format(d)
// Wednesday → Tuesday (the lockout's last raid evening).
export const fmtRange = (w) => `${fmtShort(w.start)} – ${fmtShort(new Date(w.start.getTime() + 6 * DAY))}`
