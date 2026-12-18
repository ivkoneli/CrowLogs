// The numbers behind the Crows Wrapped story (components/WrappedStory.jsx): one pass over the
// progression weeks (raidWeeks.js wrappedWeeks), every pull counted once (raid-weeks.js merges
// the nights two raiders both uploaded).
import { realDate } from './raidWeeks.js'

const EVENING = 6 * 3600000 // a pull after midnight belongs to the evening before
const nightOf = (started) => new Date(realDate(started).getTime() - EVENING)
const dayDiff = (a, b) =>
  Math.round((Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate())) / 86400000)

// A real death on the pull: revives and cheated deaths are logged next to them.
const deathsIn = (row) => (Array.isArray(row.deaths) ? row.deaths.filter((d) => !d.res && !d.cheat).length : 0)

// Wipes before the first kill that the uploaded logs miss (nights nobody logged): the raid's own
// count, so the nemesis is the boss that really cost us the most.
const KNOWN_WIPES_BEFORE_KILL = { 'Dragons of Nightmare': 22 }

function bump(map, key, add) {
  const cur = map.get(key)
  if (cur) Object.keys(add).forEach((k) => (cur[k] = (cur[k] || 0) + add[k]))
  else map.set(key, { ...add })
}

export function wrappedStory(weeks, bossOrder = []) {
  const pulls = []
  for (const w of weeks) for (const e of w.log?.encounters || []) pulls.push({ ...e, week: w.n })
  if (!pulls.length) return null
  pulls.sort((a, b) => a.started - b.started)

  const nights = new Set()
  const bosses = new Map() // boss → { boss, pulls, wipes, wipesBeforeKill, firstKill, week, closest }
  const players = new Map() // player → { class, pulls, damage, healing, deaths, potions, kills }
  let combatMs = 0
  let damage = 0
  let healing = 0
  let lusts = 0
  let potions = 0
  let deaths = 0
  let deathPulls = 0
  let closest = null
  let longest = null

  for (const p of pulls) {
    nights.add(nightOf(p.started).toISOString().slice(0, 10))
    combatMs += p.duration || 0
    if ((p.bloodlust || []).length) lusts++ // pulls with a lust (several casts can land on one)
    if (!longest || p.duration > longest.duration) longest = p

    let b = bosses.get(p.boss)
    if (!b) bosses.set(p.boss, (b = { boss: p.boss, pulls: 0, wipes: 0, resets: 0, wipesBeforeKill: 0, firstKill: null, week: null, nights: new Set() }))
    b.pulls++
    if (!b.firstKill) b.nights.add(nightOf(p.started).toISOString().slice(0, 10))
    if (p.kill) {
      if (!b.firstKill) {
        b.firstKill = nightOf(p.started)
        b.week = p.week
      }
    } else {
      b.wipes++
      if (p.reset) b.resets++
      if (!b.firstKill) b.wipesBeforeKill++
      // the closest call: the boss itself low, on a real try
      if (p.bossPct != null && !p.bossPctOf && p.bossPct > 0 && !p.reset && (!closest || p.bossPct < closest.pct))
        closest = { boss: p.boss, pct: p.bossPct, night: nightOf(p.started), week: p.week, duration: p.duration }
    }

    const tracked = p.rows.some((r) => Array.isArray(r.deaths))
    if (tracked) deathPulls++
    for (const r of p.rows) {
      damage += r.damage || 0
      healing += r.healing || 0
      if (r.pet) continue
      const d = deathsIn(r)
      deaths += d
      potions += r.potions || 0
      bump(players, r.player, { pulls: 1, damage: r.damage || 0, healing: r.healing || 0, deaths: d, potions: r.potions || 0, kills: p.kill ? 1 : 0, kp: p.kill ? 1 : 0 })
      const pl = players.get(r.player)
      pl.class = pl.class || r.class
      if (p.kill && r.dps) pl.killDps = (pl.killDps || 0) + r.dps
    }
  }

  const first = nightOf(pulls[0].started)
  const lastKill = [...pulls].reverse().find((p) => p.kill)
  const last = lastKill ? nightOf(lastKill.started) : nightOf(pulls[pulls.length - 1].started)
  const wipes = pulls.filter((p) => !p.kill).length
  const kills = pulls.length - wipes
  const order = (b) => (bossOrder.indexOf(b.boss) + 1 || 99) * 1e13 + (b.firstKill?.getTime() || 9e12)
  const bossList = [...bosses.values()]
    .map((b) => ({ ...b, nights: b.nights.size, wipesBeforeKill: Math.max(b.wipesBeforeKill, KNOWN_WIPES_BEFORE_KILL[b.boss] || 0) }))
    .sort((a, z) => order(a) - order(z))
  const people = [...players.entries()].map(([player, v]) => ({ player, ...v, name: player.split('-')[0] }))
  const top = (key, n = 3, min = 1) => people.filter((p) => (p[key] || 0) >= min).sort((a, b) => b[key] - a[key]).slice(0, n)
  const regulars = people.filter((p) => p.pulls >= pulls.length * 0.3)

  return {
    first,
    last,
    days: dayDiff(first, last),
    weeks: weeks.length,
    nights: nights.size,
    pulls: pulls.length,
    wipes,
    kills,
    resets: pulls.filter((p) => p.reset).length,
    // every pull in order: 'k' kill, 'r' reset, 'w' wipe (the wall of wipes)
    sequence: pulls.map((p) => (p.kill ? 'k' : p.reset ? 'r' : 'w')),
    combatHours: combatMs / 3600000,
    damage,
    healing,
    lusts,
    potions,
    deaths,
    deathPulls,
    raiders: people.length,
    bosses: bossList,
    nemesis: [...bossList].sort((a, b) => b.wipesBeforeKill - a.wipesBeforeKill)[0],
    closest,
    longest: longest && { boss: longest.boss, duration: longest.duration, kill: longest.kill, night: nightOf(longest.started) },
    topDamage: top('damage'),
    topHealing: top('healing'),
    topDeaths: top('deaths'),
    topPotions: top('potions'),
    // most pulls, then the most kills among the ironmen
    attendance: people
      .sort((a, b) => b.pulls - a.pulls || b.kills - a.kills)
      .slice(0, 6)
      .map((p) => ({ ...p, share: p.pulls / pulls.length })),
    regulars: regulars.length,
  }
}
