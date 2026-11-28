// All playable classes/specs in WoW: Legion (7.x). Demon Hunter is included;
// nothing newer (no Evoker). Colors are the official class colors.
// role: 'dps' | 'tank' | 'healer'.
import { TALENT_ICONS } from './talentIcons.js'

export const LEGION_CLASSES = [
  {
    name: 'Death Knight',
    color: '#C41E3A',
    specs: [
      { name: 'Blood', role: 'tank' },
      { name: 'Frost', role: 'dps' },
      { name: 'Unholy', role: 'dps' },
    ],
  },
  {
    name: 'Demon Hunter',
    color: '#A330C9',
    specs: [
      { name: 'Havoc', role: 'dps' },
      { name: 'Vengeance', role: 'tank' },
    ],
  },
  {
    name: 'Druid',
    color: '#FF7C0A',
    specs: [
      { name: 'Balance', role: 'dps' },
      { name: 'Feral', role: 'dps' },
      { name: 'Guardian', role: 'tank' },
      { name: 'Restoration', role: 'healer' },
    ],
  },
  {
    name: 'Hunter',
    color: '#AAD372',
    specs: [
      { name: 'Beast Mastery', role: 'dps' },
      { name: 'Marksmanship', role: 'dps' },
      { name: 'Survival', role: 'dps' },
    ],
  },
  {
    name: 'Mage',
    color: '#3FC7EB',
    specs: [
      { name: 'Arcane', role: 'dps' },
      { name: 'Fire', role: 'dps' },
      { name: 'Frost', role: 'dps' },
    ],
  },
  {
    name: 'Monk',
    color: '#00FF98',
    specs: [
      { name: 'Brewmaster', role: 'tank' },
      { name: 'Mistweaver', role: 'healer' },
      { name: 'Windwalker', role: 'dps' },
    ],
  },
  {
    name: 'Paladin',
    color: '#F48CBA',
    specs: [
      { name: 'Holy', role: 'healer' },
      { name: 'Protection', role: 'tank' },
      { name: 'Retribution', role: 'dps' },
    ],
  },
  {
    name: 'Priest',
    color: '#FFFFFF',
    specs: [
      { name: 'Discipline', role: 'healer' },
      { name: 'Holy', role: 'healer' },
      { name: 'Shadow', role: 'dps' },
    ],
  },
  {
    name: 'Rogue',
    color: '#FFF468',
    specs: [
      { name: 'Assassination', role: 'dps' },
      { name: 'Outlaw', role: 'dps' },
      { name: 'Subtlety', role: 'dps' },
    ],
  },
  {
    name: 'Shaman',
    color: '#0070DD',
    specs: [
      { name: 'Elemental', role: 'dps' },
      { name: 'Enhancement', role: 'dps' },
      { name: 'Restoration', role: 'healer' },
    ],
  },
  {
    name: 'Warlock',
    color: '#8788EE',
    specs: [
      { name: 'Affliction', role: 'dps' },
      { name: 'Demonology', role: 'dps' },
      { name: 'Destruction', role: 'dps' },
    ],
  },
  {
    name: 'Warrior',
    color: '#C69B6D',
    specs: [
      { name: 'Arms', role: 'dps' },
      { name: 'Fury', role: 'dps' },
      { name: 'Protection', role: 'tank' },
    ],
  },
]

export const CLASS_COLORS = Object.fromEntries(
  LEGION_CLASSES.map((c) => [c.name, c.color]),
)

export function classColor(className) {
  return CLASS_COLORS[className] || '#8b84a6'
}

export const ROLES = [
  { value: 'tank', label: 'Tank' },
  { value: 'healer', label: 'Healer' },
  { value: 'dps', label: 'DPS' },
]

export const FACTIONS = ['Alliance', 'Horde']

export function specsOf(className) {
  const c = LEGION_CLASSES.find((c) => c.name === className)
  return c ? c.specs : []
}

// Spec icons (Legion). The Tauri armory CDN uses the standard WoW icon names, so we
// build the URL from a per-class map. Anything missing/wrong is hidden via onError
// in the UI, so this degrades to a text-only tab rather than a broken image.
const SPEC_ICON_BASE = 'https://legion-static.tauri.hu/images/icons/large/'

// Build a full icon URL from a bare WoW icon name (e.g. "inv_sword_48"). Used for
// talent/trinket icons resolved from the static maps (Lua snapshots). Returns null
// for an empty name so callers can render an empty slot instead of a broken image.
export function iconUrl(name) {
  return name ? `${SPEC_ICON_BASE}${name}.png` : null
}
const SPEC_ICON_NAMES = {
  'Death Knight': { Blood: 'spell_deathknight_bloodpresence', Frost: 'spell_deathknight_frostpresence', Unholy: 'spell_deathknight_unholypresence' },
  'Demon Hunter': { Havoc: 'ability_demonhunter_specdps', Vengeance: 'ability_demonhunter_spectank' },
  Druid: { Balance: 'spell_nature_starfall', Feral: 'ability_druid_catform', Guardian: 'ability_racial_bearform', Restoration: 'spell_nature_healingtouch' },
  Hunter: { 'Beast Mastery': 'ability_hunter_bestialdiscipline', Marksmanship: 'ability_hunter_focusedaim', Survival: 'ability_hunter_camouflage' },
  Mage: { Arcane: 'spell_holy_magicalsentry', Fire: 'spell_fire_firebolt02', Frost: 'spell_frost_frostbolt02' },
  Monk: { Brewmaster: 'spell_monk_brewmaster_spec', Mistweaver: 'spell_monk_mistweaver_spec', Windwalker: 'spell_monk_windwalker_spec' },
  Paladin: { Holy: 'spell_holy_holybolt', Protection: 'ability_paladin_shieldofthetemplar', Retribution: 'spell_holy_auraoflight' },
  Priest: { Discipline: 'spell_holy_powerwordshield', Holy: 'spell_holy_guardianspirit', Shadow: 'spell_shadow_shadowwordpain' },
  Rogue: { Assassination: 'ability_rogue_deadlybrew', Outlaw: 'ability_rogue_waylay', Subtlety: 'ability_stealth' },
  Shaman: { Elemental: 'spell_nature_lightning', Enhancement: 'spell_shaman_improvedstormstrike', Restoration: 'spell_nature_magicimmunity' },
  Warlock: { Affliction: 'spell_shadow_deathcoil', Demonology: 'spell_shadow_metamorphosis', Destruction: 'spell_shadow_rainoffire' },
  Warrior: { Arms: 'ability_warrior_savageblow', Fury: 'ability_warrior_innerrage', Protection: 'ability_warrior_defensivestance' },
}
export function specIconUrl(className, spec) {
  const name = SPEC_ICON_NAMES[className]?.[spec]
  return name ? `${SPEC_ICON_BASE}${name}.png` : null
}

// Race portrait icon (Tauri CDN uses the achievement_character_<race>_<gender> set).
// gender: 0/'0' = male, 1/'1' = female. The CDN lacks some of that set (Worgen,
// Goblin, Pandaren male, the allied races), so those use the closest icon it does have.
const RACE_ICON_OVERRIDES = {
  worgen: { male: 'achievement_worganhead', female: 'achievement_worganhead' },
  goblin: { male: 'achievement_goblinhead', female: 'achievement_goblinhead' },
  pandaren: { male: 'achievement_guild_classypanda' },
  nightborne: { male: 'achievement_alliedrace_nightborne', female: 'achievement_alliedrace_nightborne' },
  highmountaintauren: { male: 'achievement_alliedrace_highmountaintauren', female: 'achievement_alliedrace_highmountaintauren' },
  voidelf: { male: 'achievement_alliedrace_voidelf', female: 'achievement_alliedrace_voidelf' },
  lightforgeddraenei: { male: 'achievement_alliedrace_lightforgeddraenei', female: 'achievement_alliedrace_lightforgeddraenei' },
}
const RACE_KEY_ALIASES = { scourge: 'undead', forsaken: 'undead' }
export function raceIconUrl(race, gender) {
  if (!race) return null
  const raw = race.toLowerCase().replace(/[\s-]+/g, '')
  const key = RACE_KEY_ALIASES[raw] || raw
  const g = gender === 1 || gender === '1' ? 'female' : 'male'
  const name = RACE_ICON_OVERRIDES[key]?.[g] || `achievement_character_${key}_${g}`
  return `${SPEC_ICON_BASE}${name}.png`
}

// Class crest icon (classicon_<class>), the fallback when a spec isn't known.
export function classIconUrl(className) {
  return className ? `${SPEC_ICON_BASE}classicon_${className.toLowerCase().replace(/\s+/g, '')}.png` : null
}

// Bloodlust / Heroism / Time Warp marker on the log page.
export const HEROISM_ICON = `${SPEC_ICON_BASE}ability_shaman_heroism.png`
// Rebirth — the log page's combat res row.
export const REBIRTH_ICON = `${SPEC_ICON_BASE}spell_nature_reincarnation.png`

// Faction crest icon (the PvP achievement crests).
export function factionIconUrl(faction) {
  if (faction === 'Alliance') return `${SPEC_ICON_BASE}achievement_pvp_a_a.png`
  if (faction === 'Horde') return `${SPEC_ICON_BASE}achievement_pvp_h_h.png`
  return null
}

// Icon for the talent picked at (row 1-7, col 1-3) for a class/spec, from the
// generated Legion talent table. Returns null for "no talent" (col 0) or unknowns.
export function talentIconUrl(className, spec, row, col) {
  if (!col) return null
  const name = TALENT_ICONS[className]?.[spec]?.[row - 1]?.[col - 1]
  return name ? `${SPEC_ICON_BASE}${name}.png` : null
}

export function roleOf(className, spec) {
  const c = LEGION_CLASSES.find((c) => c.name === className)
  if (!c) return null
  const s = c.specs.find((s) => s.name === spec)
  return s ? s.role : null
}

// How many talent slots a player picks (Legion talent rows + extra slot the UI shows).
export const TALENT_SLOTS = 8
