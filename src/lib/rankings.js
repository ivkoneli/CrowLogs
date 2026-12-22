// Pure selectors over the flat list of fight records.

// Difficulty ordering for "highest available" defaults / sorting.
export const DIFFICULTY_ORDER = ['Mythic', 'Heroic', 'Normal', 'LFR']

// Best record per player for a given boss, ranked by `metric` ('dps' | 'hps').
// Only KILLS count (wipes are excluded), and only players who actually did the
// thing being ranked (damage for dps, healing for hps). A falsy `difficulty`
// means "all difficulties" (best result per player across them).
export function bossRanking(fights, raid, boss, difficulty, metric = 'dps', spec = null) {
  const rate = metric === 'hps' ? 'hps' : 'dps'
  const total = metric === 'hps' ? 'healing' : 'damage'
  const best = new Map()
  for (const f of fights) {
    if (f.raid !== raid || f.boss !== boss) continue
    if (difficulty && f.difficulty !== difficulty) continue
    if (spec && f.spec !== spec) continue // a specific spec's leaderboard
    if (f.kill === false) continue // kills only
    if (f.discredited) continue // bug-inflated result: kept on the profile, not ranked
    if (!(f[total] > 0)) continue // only players who dealt damage / did healing
    const cur = best.get(f.player)
    if (!cur || f[rate] > cur[rate]) best.set(f.player, f)
  }
  return [...best.values()].sort((a, b) => b[rate] - a[rate])
}

// Difficulties actually present for a boss, ordered hardest-first.
export function difficultiesFor(fights, raid, boss) {
  const set = new Set()
  for (const f of fights) {
    if (f.raid === raid && f.boss === boss && f.difficulty) set.add(f.difficulty)
  }
  return [...set].sort(
    (a, b) => DIFFICULTY_ORDER.indexOf(a) - DIFFICULTY_ORDER.indexOf(b),
  )
}

// For a player: their best result + rank on each boss of a raid, by `metric`.
// A falsy `difficulty` ranks across all difficulties.
export function playerSummary(fights, player, raid, bosses, difficulty, metric = 'dps', spec = null) {
  const rate = metric === 'hps' ? 'hps' : 'dps'
  return bosses.map((boss) => {
    const ranking = bossRanking(fights, raid, boss, difficulty, metric, spec)
    const idx = ranking.findIndex((r) => r.player === player)
    const top = ranking.length ? ranking[0][rate] || null : null // rank 1's value
    if (idx >= 0) return { boss, record: ranking[idx], rank: idx + 1, total: ranking.length, top }
    // Not on the (metric > 0) leaderboard. If they still KILLED it in this spec, show
    // that kill with its (possibly 0) value, unranked — never "no kill" for a real kill
    // (e.g. an Arms warrior did 0 healing on a boss they downed). A discredited kill is
    // also unranked, and is only shown while it is the player's only kill of the boss:
    // any clean kill replaces it, however much lower.
    let killRec = null
    for (const f of fights) {
      if (f.player !== player || f.raid !== raid || f.boss !== boss) continue
      if (difficulty && f.difficulty !== difficulty) continue
      if (spec && f.spec !== spec) continue
      if (f.kill === false) continue
      const better =
        !killRec ||
        (!!killRec.discredited !== !!f.discredited ? !f.discredited : (f[rate] || 0) > (killRec[rate] || 0))
      if (better) killRec = f
    }
    return { boss, record: killRec, rank: null, total: ranking.length, top }
  })
}

// Count distinct KILLS recorded per boss (for the sidebar). Wipes don't count.
// A falsy `difficulty` counts across all difficulties.
export function bossCounts(fights, raid, difficulty) {
  const seen = {} // boss -> Set(started)
  for (const f of fights) {
    if (f.raid !== raid) continue
    if (difficulty && f.difficulty !== difficulty) continue
    if (f.kill === false) continue
    ;(seen[f.boss] = seen[f.boss] || new Set()).add(f.started)
  }
  const counts = {}
  for (const boss of Object.keys(seen)) counts[boss] = seen[boss].size
  return counts
}

// Unique player names, optionally filtered by a search query.
// Accent-free lowercase form for search, matching the database's name_fold(): "Rúne",
// "Rùne" and "Rune" all fold to "rune". NFD splits off combining accents; the map covers
// letters that aren't a base letter + accent (ø, æ, ß, …).
const FOLD_MAP = { ø: 'o', đ: 'd', ð: 'd', ł: 'l', æ: 'ae', œ: 'oe', ß: 'ss', þ: 'th', ı: 'i' }
export function foldName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[øđðłæœßþı]/g, (c) => FOLD_MAP[c])
}

// Players from imported logs whose name contains the query, ignoring accents. Names that
// START with it come first, then alphabetical.
export function searchPlayers(fights, query) {
  const seen = new Set()
  for (const f of fights) seen.add(f.player)
  const all = [...seen].sort((a, b) => a.localeCompare(b))
  if (!query) return all
  const q = foldName(query.trim())
  const hits = []
  for (const p of all) {
    const i = foldName(p).indexOf(q)
    if (i !== -1) hits.push({ p, starts: i === 0 })
  }
  return hits.sort((a, b) => Number(b.starts) - Number(a.starts)).map((h) => h.p)
}

// Character info for a player, gathered from their fight records (which the
// armory cache enriches). Picks the first non-empty value for each field.
// `character` is the player's armory cache row: used directly when they have no fights
// at all (e.g. found through the M+ leaderboards), so "Update profile" still fills the
// header and gear for someone who has never been in an imported log.
export function playerProfile(fights, player, character = null) {
  const recs = fights.filter((f) => f.player === player)
  if (!recs.length && character) {
    return {
      class: character.class ?? null,
      spec: character.spec ?? null,
      race: character.race ?? null,
      gender: character.gender ?? null,
      faction: character.faction ?? null,
      guild: character.guild ?? null,
      ilvl: character.ilvl ?? null,
      specIcon: character.spec_icon ?? null,
      talents: character.talents || [],
      gear: character.gear || [],
    }
  }
  const first = (k) => {
    for (const r of recs) if (r[k] != null && r[k] !== '') return r[k]
    return null
  }
  // The header is the player's CURRENT character card (it shows live gear/ilvl), so prefer
  // the live armory spec/talents and only fall back to a frozen per-fight value when the
  // armory hasn't been scraped — otherwise one off-spec pull can mislabel the whole profile.
  const liveTalents = recs.find((r) => r.liveTalents && r.liveTalents.length)?.liveTalents
  const talents = liveTalents?.length
    ? liveTalents
    : recs.find((r) => r.talents && r.talents.length)?.talents || []
  return {
    class: first('class'),
    spec: first('liveSpec') ?? first('spec'),
    race: first('race'),
    gender: first('gender'),
    faction: first('faction'),
    guild: first('guild'),
    // Prefer the live armory ilvl (current gear) over a frozen per-fight value, so the
    // profile + equipment panel don't show a stale ilvl next to the player's live gear.
    ilvl: first('liveIlvl') ?? first('ilvl'),
    specIcon: first('liveSpecIcon') ?? first('specIcon'),
    talents,
    gear: recs.find((r) => r.gear && r.gear.length)?.gear || [],
  }
}

// A player's history: one entry per boss kill/pull they appear in (kept
// separate, not merged per log), newest first. DPS/duration come straight from
// the per-fight record so they match the ranking pages exactly.
export function playerLogs(fights, player) {
  return fights
    .filter((f) => f.player === player && f.logid)
    .map((f) => ({
      id: f.id,
      logId: f.logid,
      started: f.started,
      day: f.day,
      raid: f.raid,
      difficulty: f.difficulty,
      boss: f.boss,
      kill: f.kill,
      discredited: f.discredited === true,
      discreditReason: f.discredit_reason || null,
      spec: f.spec || null,
      specIcon: f.specIcon || null,
      class: f.class || null,
      damage: f.damage,
      dps: f.dps,
      healing: f.healing || 0,
      hps: f.hps || 0,
      duration: f.duration,
    }))
    .sort((a, b) => b.started - a.started)
}

// How long the raid went on: first pull to the end of the last one, breaks between pulls
// included. A gap over an hour is another night (or another run) and isn't counted.
// `fights` is the part of it spent on a boss. Both in ms.
const RAID_BREAK_MS = 3600000
export function raidTime(encounters) {
  let total = 0
  let fights = 0
  let from = null
  let to = null
  for (const e of [...encounters].sort((a, b) => a.started - b.started)) {
    const end = e.started + (e.duration || 0)
    fights += e.duration || 0
    if (from == null || e.started - to > RAID_BREAK_MS) {
      if (from != null) total += to - from
      from = e.started
      to = end
    } else to = Math.max(to, end)
  }
  if (from != null) total += to - from
  return { total, fights }
}

// "3h 05m" / "42m"
export function formatHours(ms) {
  const min = Math.round(ms / 60000)
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`
}

// One uploaded log, broken out into separate encounters (boss kills/pulls).
// Each encounter is its own ranked player table — kills are kept distinct, not
// merged. DPS comes straight from the per-fight record (already correct).
export function logSummary(fights, logId) {
  const byEncounter = new Map() // key -> { boss, difficulty, raid, started, day, duration, rows[] }
  let day = null
  let raid = null
  const bosses = new Set()
  const players = new Set() // distinct non-pet players in the log
  const addonPlayers = new Set() // …of those, the ones confirmed running the addon
  for (const f of fights) {
    if (f.logid !== logId) continue
    day = day ?? f.day
    raid = raid ?? f.raid
    bosses.add(f.boss)
    if (!f.pet) {
      players.add(f.player)
      if (f.from_addon === true) addonPlayers.add(f.player)
    }
    const key = `${f.boss}|${f.difficulty}|${f.started}`
    let enc = byEncounter.get(key)
    if (!enc) {
      enc = {
        key,
        boss: f.boss,
        difficulty: f.difficulty,
        raid: f.raid,
        started: f.started,
        day: f.day,
        kill: f.kill !== false, // wipes are flagged false; legacy/unknown → kill
        bloodlust: f.bloodlust || [], // [{ player, t }] — same for the whole encounter
        // Boss health left when the pull ended (0-100), same for the whole encounter; null = unknown.
        bossPct: f.boss_pct ?? null,
        bossPctOf: f.boss_pct_of || null, // e.g. "Eye of Il'gynoth" when the % isn't the boss's
        duration: 0,
        rows: [],
      }
      byEncounter.set(key, enc)
    }
    enc.duration = Math.max(enc.duration, f.duration)
    enc.rows.push({
      // The fight row's id: the meter's hover fetches its per-spell breakdown by it.
      id: f.id,
      player: f.player,
      class: f.class,
      spec: f.spec,
      specIcon: f.specIcon,
      race: f.race,
      gender: f.gender,
      faction: f.faction,
      ilvl: f.ilvl,
      ilvlIsLive: f.ilvlIsLive === true,
      talents: f.talents,
      trinkets: f.trinkets,
      legendaries: f.legendaries,
      pet: f.pet,
      // Frozen per-fight: did they run the addon on this pull? Drives the "no addon" badge.
      fromAddon: f.from_addon === true,
      // Left off the boss rankings (bug-inflated); the log page's admin toggle reads it.
      discredited: f.discredited === true,
      // 'addon' | 'inspect' | 'armory' — where this pull's build came from (admin-only badge).
      snapshotSrc: f.snapshotSrc || null,
      damage: f.damage,
      dps: f.dps,
      healing: f.healing || 0,
      hps: f.hps || 0,
      potions: f.potions || 0,
      // Deaths on the pull ([{ t }] / [{ t, cheat }]); null on logs imported before 2026-11-28.
      deaths: Array.isArray(f.deaths) ? f.deaths : null,
      duration: f.duration,
      hits: f.hits || 0,
    })
  }
  // Rows are returned unsorted-by-metric; the view sorts by the active meter.
  const encounters = [...byEncounter.values()].sort((a, b) => a.started - b.started)

  // A wipe the raid meant to end gets a "Reset" tag (a guess from the pull itself, nothing stored).
  // The raid's size is the most players on any pull of that difficulty in the log.
  const raidSize = new Map()
  for (const e of encounters) {
    const n = e.rows.filter((r) => !r.pet).length
    raidSize.set(e.difficulty, Math.max(raidSize.get(e.difficulty) || 0, n))
  }
  for (const e of encounters) e.reset = resetReason(e, raidSize.get(e.difficulty))

  return {
    logId,
    day,
    raid,
    bosses: [...bosses],
    encounters,
    playerCount: players.size,
    addonCount: addonPlayers.size,
  }
}

// Thresholds for telling a reset (a pull the raid ended on purpose) from a real wipe.
const RESET = {
  fewPlayers: 0.6, // under this share of the raid in the fight: a pull by mistake
  quickSeconds: 30, // ended this fast…
  untouchedPct: 90, // …with the boss still at or above this % left
  aliveShare: 0.25, // under this share of the raid died: the raid called it…
  aliveMinPct: 30, // …while the boss still had this much left (lower = a real try)
}

/**
 * Why a wipe looks like a reset, or null for a real wipe (and for kills). A guess from the pull:
 * players in the fight, length, boss health left and (from 2026-11-28 on) how many died.
 * Il'gynoth's Heart isn't fought from the pull, so its % doesn't count against a reset.
 */
export function resetReason(enc, raidSize) {
  if (enc.kill) return null
  const players = enc.rows.filter((r) => !r.pet)
  const seconds = Math.round(enc.duration / 1000)
  const pct = enc.bossPct
  const heart = /Il'gynoth/i.test(enc.boss) && !enc.bossPctOf

  if (raidSize >= 5 && players.length < raidSize * RESET.fewPlayers)
    return `Only ${players.length} of ${raidSize} players were in the fight`

  if (!heart && seconds < RESET.quickSeconds && (pct == null || pct >= RESET.untouchedPct))
    return `Ended after ${seconds}s with the boss barely touched`

  if (players.length && players.every((r) => r.deaths)) {
    const died = players.filter((r) => r.deaths.some((d) => !d.res && !d.cheat)).length
    if (died < raidSize * RESET.aliveShare && (heart || pct == null || pct >= RESET.aliveMinPct))
      return `Only ${died} of ${players.length} died: the raid called it`
  }
  return null
}

// Split a ranked list into spec groups (e.g. Fury Warrior / Arms Warrior),
// each internally ranked, ordered by the group's top rate for `metric`.
export function groupBySpec(ranking, metric = 'dps') {
  const rate = metric === 'hps' ? 'hps' : 'dps'
  const groups = new Map()
  for (const r of ranking) {
    const label = r.class && r.spec ? `${r.spec} ${r.class}` : r.class || 'Unknown spec'
    if (!groups.has(label)) groups.set(label, { label, class: r.class, spec: r.spec, rows: [] })
    groups.get(label).rows.push(r)
  }
  return [...groups.values()].sort((a, b) => (b.rows[0]?.[rate] || 0) - (a.rows[0]?.[rate] || 0))
}

// Realm is the part of a WoW name after the dash ("Name-Realm").
export function realmOf(name) {
  const i = (name || '').indexOf('-')
  return i >= 0 ? name.slice(i + 1) : ''
}

// Unique realms present in a list of records, sorted.
export function realmsIn(records) {
  const set = new Set()
  for (const r of records) {
    const realm = realmOf(r.player)
    if (realm) set.add(realm)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

// Number of distinct KILLS logged for a boss (by encounter start time). Wipes
// (ENCOUNTER_END success = 0) are excluded.
export function killCount(fights, raid, boss, difficulty) {
  const set = new Set()
  for (const f of fights) {
    if (f.raid !== raid || f.boss !== boss) continue
    if (difficulty && f.difficulty !== difficulty) continue
    if (f.kill === false) continue
    set.add(f.started)
  }
  return set.size
}

// Any raids that aren't in the known registry (e.g. "Other" target dummies).
export function extraRaids(fights, knownRaidNames) {
  const map = new Map() // raidName -> Set(bosses)
  for (const f of fights) {
    if (knownRaidNames.includes(f.raid)) continue
    if (!map.has(f.raid)) map.set(f.raid, new Set())
    map.get(f.raid).add(f.boss)
  }
  return [...map.entries()].map(([name, bosses]) => ({ name, bosses: [...bosses] }))
}
