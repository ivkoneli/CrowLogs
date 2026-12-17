// CrowLogsHelper addon ingest. The addon snapshots each raider's spec/talents/ilvl/gear
// per pull into CrowLogsHelper.lua (see Capture.lua/Storage.lua). This module turns that
// file into per-fight "frozen" character data and joins it onto parsed combat-log fights,
// so the Lua snapshot — not the armory — is the source of truth for what a player ran on a
// given pull (people swap talents/specs/trinkets between fights).
//
// Talents are GetTalentInfo talentIDs (resolved via TALENT_BY_ID); trinkets are the item
// in equip slots 13/14 (resolved via ITEM_ICONS). Both come from static wago.tools maps,
// so this runs fully in the browser with no armory/Wowhead call.

import { parseLua, luaArray } from './luaParse.js'
import { TALENT_BY_ID } from './talentIcons.js'
import { ITEM_ICONS, LEGENDARY_ICONS } from './itemIcons.js'
import { iconUrl, specIconUrl } from './classes.js'
import { foldPetsByOwner } from './petfold.js'
import { difficultyFromId } from './raids.js'

// WoW class token (UnitClass's second return) -> our display name.
const CLASS_TOKEN = {
  WARRIOR: 'Warrior', PALADIN: 'Paladin', HUNTER: 'Hunter', ROGUE: 'Rogue',
  PRIEST: 'Priest', DEATHKNIGHT: 'Death Knight', SHAMAN: 'Shaman', MAGE: 'Mage',
  WARLOCK: 'Warlock', MONK: 'Monk', DRUID: 'Druid', DEMONHUNTER: 'Demon Hunter',
}
const TALENT_ROWS = 7
// A snapshot older than this (relative to its pull) is from another raid night: not trusted.
const SNAPSHOT_MAX_AGE_SEC = 12 * 60 * 60

// Parse a SavedVariables file into { loadouts: {hash->loadout}, pulls: [pull] }.
// Returns null if it doesn't look like a CrowLogsHelper DB.
export function parseAddonFile(text) {
  let db
  try {
    db = parseLua(text).CrowLogsHelperDB
  } catch {
    return null
  }
  if (!db || typeof db !== 'object' || !db.loadouts) return null
  // `pets` maps a live pet GUID to its owner's player GUID (recorded by the addon at
  // pull start), so a permanent pet with no SPELL_SUMMON in the log still folds into
  // the right player — even when two of the same class are present. See petfold.js.
  // `addonUsers` is guid -> name of everyone confirmed running the addon (replied over
  // comms), so a player whose build was frozen from an inspect still counts as an addon
  // user (they never changed gear, so they were only ever inspected, not broadcast).
  return {
    loadouts: db.loadouts || {},
    pulls: luaArray(db.pulls),
    pets: db.pets || {},
    addonUsers: db.addonUsers || {},
  }
}

// Item-link string "item:128024:..." -> numeric item id (or null).
function itemId(link) {
  const m = /^item:(\d+)/.exec(link || '')
  return m ? m[1] : null
}

// One equipped trinket -> { name, icon, ilvl, quality } via the static item map.
function trinket(link) {
  const id = itemId(link)
  const it = id && ITEM_ICONS[id]
  if (!it) return null
  return { id: +id, name: it.name, icon: iconUrl(it.icon), ilvl: it.ilvl, quality: it.quality }
}

// Every equipped legendary, in slot order -> [{ id, name, icon, ilvl, quality }]. The
// addon records all 19 slots, so legendaries are read from the same snapshot as trinkets.
function legendariesOf(gear) {
  const out = []
  for (let slot = 1; slot <= 19; slot++) {
    const id = itemId(gear[slot])
    const it = id && LEGENDARY_ICONS[id]
    if (it) out.push({ id: +id, name: it.name, icon: iconUrl(it.icon), ilvl: it.ilvl, quality: it.quality })
  }
  return out
}

// Turn a Lua loadout into the frozen character fields a fight row carries.
// The player who ran the addon and recorded these pulls: every pull stores its recorder's
// GUID (myGUID). Returns { guid, name } with the name taken from the log's own rows, or null.
export function addonRecorder(fights, addon) {
  const counts = new Map()
  for (const p of addon?.pulls || []) {
    if (p?.myGUID) counts.set(p.myGUID, (counts.get(p.myGUID) || 0) + 1)
  }
  if (!counts.size) return null
  const guid = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  const row = (fights || []).find((f) => f.guid === guid && !f.pet)
  const name = row?.player || addon?.addonUsers?.[guid]
  return { guid, name: typeof name === 'string' ? name : null }
}

export function loadoutSnapshot(loadout) {
  if (!loadout) return null
  const klass = CLASS_TOKEN[loadout.class] || null
  const spec = loadout.specName || null
  // 7 rows in tier order; loadout.talents is keyed by tier (1..7) = the chosen talentID.
  const talents = []
  for (let tier = 1; tier <= TALENT_ROWS; tier++) {
    const t = TALENT_BY_ID[loadout.talents?.[tier]]
    talents.push(t ? { row: tier, col: t.col, icon: t.icon } : { row: tier, col: 0, icon: '' })
  }
  const gear = loadout.gear || {}
  const trinkets = [trinket(gear[13]), trinket(gear[14])].filter(Boolean)
  const legendaries = legendariesOf(gear)
  // Same threshold as the addon's Capture.IsComplete: 12+ filled slots = a fully loaded gear
  // read (inspects included), so "no legendary" really means none was equipped.
  const gearComplete = Object.keys(gear).length >= 12
  const ilvl = loadout.ilvl || null
  // "Complete" = has the fields inspect can't give (real ilvl + both trinkets). Comm/self
  // snapshots are complete; inspect ones (ilvl 0, sometimes a half-read gear set) are not,
  // so they still get armory-backfilled for ilvl/trinkets/race while the Lua owns spec+talents.
  const complete = ilvl != null && ilvl > 0 && trinkets.length >= 2
  return {
    class: klass,
    spec,
    spec_icon: specIconUrl(klass, spec),
    ilvl,
    talents,
    trinkets,
    legendaries,
    gearComplete,
    complete,
    // The player was actually running the addon on this pull only if their snapshot came
    // from a comm reply (or is the recorder's own). An `inspect` snapshot means the leader
    // inspected them precisely because they had no addon.
    hadAddon: loadout.source === 'comm' || loadout.source === 'self',
  }
}

// "06/08 00:45:05" -> ms in the SAME synthetic-2024 frame the log parser uses, so a pull's
// start clock is directly comparable to a fight's `started` for nearest-in-time matching.
function clockToMs(clock) {
  const [date, time] = (clock || '').split(' ')
  if (!time) return NaN
  const [mm, dd] = date.split('/').map(Number)
  const [h, m, s] = time.split(':').map(Number)
  return Date.UTC(2024, (mm || 1) - 1, dd || 1, h || 0, m || 0, s || 0)
}

const norm = (s) => (s || '').toLowerCase().trim()

// Does a pull describe the same boss as a fight? Prefer encounterID (exact); fall back to
// the encounter name when the addon opened a pull without an id (so a Lady Deathwhisper
// snapshot can't bleed onto a Lord Marrowgar fight just because it's the nearest in time).
function sameEncounter(pull, fight) {
  if (pull.encounterID != null && fight.encounterID != null) {
    return +pull.encounterID === +fight.encounterID
  }
  const pn = norm(pull.encounterName)
  const fn = norm(fight.boss)
  if (pn && fn) return pn === fn || pn.includes(fn) || fn.includes(pn)
  return true // not enough info to exclude
}

// Same difficulty? Unknown on either side (a pull opened without ENCOUNTER_START, a log
// without markers) can't exclude.
function sameDifficulty(pull, fight) {
  if (pull.difficultyID == null || fight.encounterID == null || !fight.difficulty) return true
  return difficultyFromId(pull.difficultyID) === fight.difficulty
}

// How far apart a fight and a pull started. Both clocks are month/day only, in one fixed
// year, so the distance wraps: 12/31 23:50 to 1/1 00:10 is 20 minutes.
const YEAR_MS = 366 * 24 * 3600 * 1000
function clockDist(pull, fight) {
  const d = Math.abs(clockToMs(pull.startClock) - fight.started)
  return Math.min(d, Math.abs(YEAR_MS - d))
}

// A pull further than this from the fight is another raid night. Wide enough for an addon
// file recorded in another timezone than the log, and for borrowing a neighbouring pull of
// the same boss when the recorder missed one.
const SAME_NIGHT_MS = 12 * 3600 * 1000
const sameNight = (pull, fight) => clockDist(pull, fight) <= SAME_NIGHT_MS

// Can this pull's builds describe this fight at all? Boss alone isn't enough: on 11/30 an
// addon file holding only the 11/29 Normal clear froze those builds onto a Heroic night.
const describes = (pull, fight) =>
  sameEncounter(pull, fight) && sameDifficulty(pull, fight) && sameNight(pull, fight)

// Pick the pull a fight belongs to: same boss, difficulty and raid night, the player must be
// a participant, and among those the one whose start clock is nearest the fight.
function matchPull(fight, pulls) {
  let best = null
  let bestDist = Infinity
  for (const p of pulls) {
    if (!p.participants || !p.participants[fight.guid]) continue
    if (!describes(p, fight)) continue
    const dist = clockDist(p, fight)
    if (dist < bestDist) {
      bestDist = dist
      best = p
    }
  }
  return best
}

// The log's raid nights the addon file doesn't (fully) cover, oldest first, for the import
// page's warning: [{ day, difficulty, bosses, all, latest }]. `bosses` have no usable pull in
// the file, `all` = no boss of that night does, `latest` = the log's last night (the one a
// missed /reload loses). A night runs to 06:00, so a raid crossing midnight stays one.
export function addonGaps(fights, addon) {
  const nights = new Map()
  for (const f of fights) {
    const night = new Date(f.started - 6 * 3600 * 1000)
    const day = `${night.getUTCMonth() + 1}/${night.getUTCDate()}`
    const key = `${day}|${f.difficulty}`
    let n = nights.get(key)
    if (!n) nights.set(key, (n = { day, difficulty: f.difficulty, last: f.started, pulls: new Map() }))
    n.last = Math.max(n.last, f.started)
    n.pulls.set(`${f.boss}|${f.started}`, f)
  }
  const list = [...nights.values()].sort((a, b) => a.last - b.last)
  const out = []
  for (const n of list) {
    const all = new Set()
    const missing = new Set()
    for (const f of n.pulls.values()) {
      all.add(f.boss)
      if (!addon.pulls.some((p) => p.participants && describes(p, f))) missing.add(f.boss)
    }
    if (missing.size) {
      out.push({
        day: n.day,
        difficulty: n.difficulty,
        bosses: [...missing],
        all: missing.size === all.size,
        latest: n.day === list[list.length - 1].day,
      })
    }
  }
  return out
}

// A gear set's identity: the item ids in each slot (enchants/gems/bonus ids aside).
const gearKey = (lo) =>
  Object.entries(lo?.gear || {})
    .map(([slot, item]) => `${slot}:${String(item).split(':')[1] || ''}`)
    .sort()
    .join(',')

// The player's own (comm/self) snapshot in the inspect's spec that best stands in for an
// inspect attached to a pull at `epoch`. Broadcasts fire mid gear-swap too (one legendary
// off, the next not on yet), so time alone can pick a build that was never worn on the
// pull. In order: the same gear the inspect saw, nearest; else the latest one before the
// pull started; else the earliest after it — all within the snapshot age limit.
function standInBroadcast(loadouts, guid, epoch, inspect) {
  const own = Object.entries(loadouts || {}).filter(
    ([, lo]) =>
      lo?.guid === guid &&
      (lo.source === 'comm' || lo.source === 'self') &&
      (!inspect?.specName || lo.specName === inspect.specName) &&
      Math.abs((epoch || 0) - (lo.capturedAt || 0)) <= SNAPSHOT_MAX_AGE_SEC,
  )
  if (!own.length) return null
  const dist = ([, lo]) => Math.abs((epoch || 0) - (lo.capturedAt || 0))
  const want = gearKey(inspect)
  const same = own.filter(([, lo]) => gearKey(lo) === want).sort((a, b) => dist(a) - dist(b))
  if (same.length) return same[0][0]
  const before = own.filter(([, lo]) => lo.capturedAt <= epoch).sort((a, b) => b[1].capturedAt - a[1].capturedAt)
  if (before.length) return before[0][0]
  return own.sort((a, b) => a[1].capturedAt - b[1].capturedAt)[0][0]
}

// Join parsed combat-log fights with an addon DB, freezing each matched fight's
// spec/talents/ilvl/trinkets from the Lua snapshot. Unmatched fights pass through
// unchanged (the armory cache still fills them in at read time). Pets are skipped.
// Returns { fights, covered } — `covered` is the set of player names the snapshot
// resolved, so the caller can armory-scrape only the players it didn't cover.
export function freezeFromAddon(fights, addon) {
  const covered = new Set()
  if (!addon || !addon.pulls?.length) return { fights, covered }
  const cache = new Map() // loadout hash -> snapshot (built once per loadout)
  const snapshotFor = (hash) => {
    if (!cache.has(hash)) cache.set(hash, loadoutSnapshot(addon.loadouts[hash]))
    return cache.get(hash)
  }
  // Confirmed addon users (replied over comms at least once) — true even when their build
  // was frozen from an inspect, so `from_addon` means "ran the addon" regardless of how
  // we got their data. The site's per-raid addon count is derived from this.
  const addonUsers = addon.addonUsers || {}
  const hasAddon = (guid) => guid != null && addonUsers[guid] != null
  const out = fights.map((f) => {
    if (f.pet) return f
    const pull = matchPull(f, addon.pulls)
    // Even with no matched pull / snapshot, a confirmed addon user still counts as one, as
    // long as the file holds that raid night (an older file says nothing about tonight).
    if (!pull) {
      return hasAddon(f.guid) && addon.pulls.some((p) => sameNight(p, f)) ? { ...f, from_addon: true } : f
    }
    let hash = pull.participants[f.guid]
    // Addons before 1.14 let a pre-pull inspect landing mid-fight replace an addon user's
    // own broadcast on that pull (an inspect has no ilvl). Use their own broadcast of the
    // same build instead (see standInBroadcast).
    if (addon.loadouts[hash]?.source === 'inspect') {
      const alt = standInBroadcast(addon.loadouts, f.guid, pull.startEpoch, addon.loadouts[hash])
      if (alt) hash = alt
    }
    // Addon versions before 1.12 attached the newest stored snapshot at pull start with no
    // age limit, so a build inspected on a past raid night (a different spec, old talents
    // and gear) could be frozen onto tonight's pull. Ignore any snapshot captured more than
    // 12h before the pull; the player then falls back to the armory like an uncovered one.
    //
    // But addons before 1.14 also kept an unchanged build's FIRST capture time, so an
    // addon user who didn't touch their build since yesterday looked a day stale. Those
    // snapshots are still trusted when they can't be a past night's build: the recorder's
    // own (rebuilt at every pull start), or a broadcast one whose spec matches the spec the
    // log shows them playing on this pull.
    const lo = addon.loadouts[hash]
    const old = lo?.capturedAt && pull.startEpoch && pull.startEpoch - lo.capturedAt > SNAPSHOT_MAX_AGE_SEC
    const ownBuild = pull.myGUID != null && f.guid === pull.myGUID
    const sameSpec = (lo?.source === 'comm' || lo?.source === 'self') && f.spec && lo.specName === f.spec
    const stale = old && !ownBuild && !sameSpec
    const snap = stale ? null : snapshotFor(hash)
    if (!snap) return hasAddon(f.guid) ? { ...f, from_addon: true } : f
    // Only a COMPLETE snapshot marks the player covered (skips the armory). A partial one
    // (inspect) still freezes the reliable spec/talents, but leaves ilvl/trinkets unset so
    // the armory backfills them — better current data than a half-captured set.
    if (snap.complete) covered.add(f.player)
    return {
      ...f,
      class: snap.class ?? f.class,
      spec: snap.spec ?? f.spec,
      spec_icon: snap.spec_icon ?? f.spec_icon ?? null,
      ilvl: snap.ilvl ?? f.ilvl,
      talents: snap.talents.length ? snap.talents : f.talents,
      trinkets: snap.trinkets.length >= 2 ? snap.trinkets : f.trinkets,
      // Legendaries are trusted whenever the gear read was fully loaded (inspects included,
      // unlike ilvl); a half-loaded read could miss one, so then the armory fills them in.
      legendaries: snap.gearComplete ? snap.legendaries : f.legendaries,
      // Confirmed running the addon: broadcast their build (comm/self) OR replied over
      // comms (hasAddon) even though this pull's build was frozen from an inspect.
      from_addon: !!snap.hadAddon || hasAddon(f.guid),
    }
  })
  // Fold any pet rows whose owner the addon identified by GUID (exact, class-agnostic)
  // into that player, so the pet's output is credited correctly even with two mages.
  return { fights: foldPetsByOwner(out, addon.pets), covered }
}
