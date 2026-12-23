// The data behind the step-by-step raid view: a top-down stage with circles for the raid,
// shown one step at a time. Pure functions only (no React, no network), shared by the
// viewer, the admin editor and the shipped plans.
//
// plan = {
//   v: 1,
//   arena:  { shape: 'ellipse' | 'rect', rx, ry,           centred on the stage
//             yard,                                      stage units per yard (/range 8 to scale)
//             entrance?: { x, y },
//             map?: { x, y, size, rot } }                  how the in-game map lies under it
//   tokens: [{ id, kind, label, count, size, cls? }]       kind: KINDS below; count > 1 = a group
//   phases: [{ id, name, steps: [step] }]
// }
// step = {
//   id, title, text,                                       text uses the guide markup, one line per row
//   pos:   { [tokenId]: { x, y, dir?, via?, debuff?, note?, part?,
//                         blast?, mark?, wait?, ex? } }   no pos = not on the stage
//   swarm?: { bugs, burst, r (yards), part?, example? }    a live scene, see swarm.js
//   zones: [{ id, type, color, label?, spell?, part?, blast?, role?, … }] role = only in that guide
//                                                          ellipse/rect: x y rx ry rot
// }                                                        cone: x y r dir spread · line: pts arrow
// Every step is a full snapshot. A path is simply where a token stood one step earlier;
// `via` bends it (the control point of a quadratic curve). `debuff` is { spell, color }
// and recolours the circle; `part` is the text line it moves (or a zone appears) with, from 1;
// `blast` { r (yards), count, part } counts down over the circle and explodes, and a zone's
// { count, part } over the zone; `mark` 'good' | 'bad' shows a right or wrong example; `cls` is a
// class, shown in its colour when a line names it ({c:Warrior});
// `wait` = seconds before it starts moving (someone who reacts too late); `ex` = { in: [roles],
// …the same fields } replaces those fields in those guides only ('all' = the everyone guide), so
// each guide can show its own people as the example. A `bug` swells and bursts: its countdown
// runs while people move (`blast.times` bursts in a row), everyone else's starts after the walk.
// A zone that stands somewhere else than one step earlier slides there.
// A zone's `fx` { kind, token } plays an ability: 'lock' = `token` gets targeted, then the cone comes;
// 'wave' = goes out from the caster `token`; 'freeze' = thrown by `token`, freezes who's inside.
// `note` is the few words shown beside it (why it moves). Angles are degrees, 0 = right, 90 = down.

export const STAGE_W = 1000
export const STAGE_H = 720
export const YARD = 9

export const KINDS = {
  boss: { label: 'Boss', short: '', color: '#ff4d4d', size: 46 },
  add: { label: 'Add', short: 'A', color: '#f59e0b', size: 22 },
  bug: { label: 'Bug', short: '', color: '#f43f5e', size: 10 },
  tank: { label: 'Tank', short: 'T', color: '#4aa3ff', size: 15 },
  healer: { label: 'Healer', short: 'H', color: '#3ddc84', size: 15 },
  melee: { label: 'Melee', short: 'M', color: '#ff7a59', size: 15 },
  ranged: { label: 'Ranged', short: 'R', color: '#c58cff', size: 15 },
  dps: { label: 'DPS', short: 'D', color: '#ff5d73', size: 15 },
}

export const isRaider = (kind) => !['boss', 'add', 'bug'].includes(kind)

export const SWATCHES = ['#a3e635', '#facc15', '#fb923c', '#f43f5e', '#e879f9', '#a78bfa', '#38bdf8', '#2dd4bf', '#f8fafc']
const SPELL_COLORS = {
  rot: '#a3e635',
  infested: '#fde047',
  volatileRot: '#facc15',
  infestedMind: '#e879f9',
  infestedBreath: '#84cc16',
  infestedGround: '#65a30d',
  shockwave: '#c79c6e',
  heartOfSwarm: '#f43f5e',
}
export function spellColor(key) {
  if (SPELL_COLORS[key]) return SPELL_COLORS[key]
  let h = 0
  for (const ch of key || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return SWATCHES[h % (SWATCHES.length - 1)]
}

let seq = 0
export const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const round = (v) => Math.round(v * 10) / 10

// ───────────── reading ─────────────
export function flatSteps(plan) {
  const out = []
  plan.phases.forEach((phase, pi) => phase.steps.forEach((step, si) => out.push({ step, phase, pi, si })))
  return out
}

export function quad(a, c, b, t) {
  const u = 1 - t
  if (!c) return { x: a.x * u + b.x * t, y: a.y * u + b.y * t }
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}
const lerpAngle = (a, b, t) => a + (((((b - a) % 360) + 540) % 360) - 180) * t

// ───────────── parts: one step plays line by line ─────────────
// A line can start with who it's for: {for:tank,healer} = everyone's guide and those roles'
// (instead of the roles it mentions), {only:healer} = that role's guide alone. "all" stands
// for every role in {for:…}, and for the everyone guide in {only:…}.
const AUDIENCE = /^\s*\{(for|only):([a-z, ]+)\}\s*/
export const lineText = (l) => l.replace(AUDIENCE, '')
export const lines = (step) => (step.text || '').split('\n').filter((l) => lineText(l).trim())
export const partCount = (step) => Math.max(1, lines(step).length)
const isOnly = (l) => l.match(AUDIENCE)?.[1] === 'only'
const isDps = (kind) => kind === 'melee' || kind === 'ranged'

export function lineIsFor(line, role) {
  const m = line.match(AUDIENCE)
  const roles = m ? m[2].split(',').map((r) => r.trim()) : [...line.matchAll(/\{r:(\w+)\}/g)].map((x) => x[1])
  const named = roles.includes(role) || (isDps(role) && roles.includes('dps'))
  if (isOnly(line)) return role ? named : roles.includes('all')
  return !role || !roles.length || named || roles.includes('all')
}

// The line a circle belongs to: the one picked in the editor, else the first line tagged
// with its role ({r:melee}, or {r:dps} for both kinds of dps), else the first line.
export function partOf(step, token) {
  const set = step.pos[token.id]?.part
  if (set) return Math.min(set, partCount(step))
  const all = lines(step)
  const tagged = (role) => all.findIndex((l) => !isOnly(l) && l.includes(`{r:${role}}`)) + 1
  return tagged(token.kind) || (isDps(token.kind) ? tagged('dps') : 0) || 1
}

// The plan as one guide shows it: everyone's (no role) or one role's. Lines for others are
// dropped. Who moved in a dropped line still moves, quietly, with the next one; what belongs to
// another guide's {only:…} line never happens. Every part number is filled in, and `picked`
// marks the circles a part is explicitly about. The viewer only ever plays this version.
export function planFor(plan, role) {
  const next = structuredClone(plan)
  let prev = null
  for (const { step } of flatSteps(next)) {
    const all = lines(step)
    let shown = all.map((_, i) => i + 1).filter((n) => lineIsFor(all[n - 1], role))
    if (!shown.length) shown = all.map((_, i) => i + 1)
    const nextShown = (n) => {
      const i = shown.findIndex((k) => k >= n)
      return (i < 0 ? shown.length - 1 : i) + 1
    }
    const place = (n) => {
      if (!all.length || shown.includes(n)) return { part: all.length ? shown.indexOf(n) + 1 : 1 }
      return isOnly(all[n - 1]) ? null : { part: nextShown(n), quiet: true }
    }
    const pos = {}
    for (const token of next.tokens) {
      const { ex, ...own } = step.pos[token.id] || {}
      if (!step.pos[token.id]) continue
      const p = ex?.in.includes(role || 'all') ? { ...own, ...ex, in: undefined } : own
      const to = place(partOf(step, token))
      if (!to) {
        const old = prev?.pos[token.id]
        if (old) pos[token.id] = { x: old.x, y: old.y, ...(old.dir != null ? { dir: old.dir } : {}), part: 1, quiet: true }
        continue
      }
      const q = { ...p, ...to, picked: !!p.part && !to.quiet }
      if (to.quiet) for (const k of ['note', 'mark', 'wait']) delete q[k]
      if (q.blast) {
        const b = place(Math.min(q.blast.part || p.part || 1, partCount(step)))
        if (b && !b.quiet && (q.blast.part || !to.quiet)) q.blast = { ...q.blast, part: b.part }
        else delete q.blast
      }
      pos[token.id] = q
    }
    const zones = []
    for (const z of step.zones) {
      if (z.role && z.role !== role) continue
      const to = z.part ? place(zonePart(step, z)) : { part: 1 }
      if (!to) continue
      const q = { ...z, ...to }
      if (z.blast) q.blast = { ...z.blast, part: nextShown(Math.min(z.blast.part || z.part || 1, partCount(step))) }
      zones.push(q)
    }
    if (step.swarm) {
      const { part, example, ...rest } = step.swarm
      const ex = example && place(Math.min(example, partCount(step)))
      step.swarm = { ...rest, part: nextShown(Math.min(part || 1, partCount(step))), ...(ex ? { example: ex.part } : {}) }
    }
    Object.assign(step, { pos, zones, text: shown.map((n) => lineText(all[n - 1] || '')).join('\n') })
    prev = step
  }
  return next
}

const zonePart = (step, zone) => Math.min(zone.part || 1, partCount(step))

const progress = (n, part, t) => (n < part ? 1 : n > part ? 0 : t)

// Before the first step the raid stands at the entrance, so the guide opens with them running in.
export function startOf(plan) {
  const door = plan.arena.entrance
  if (!door) return null
  const { step } = flatSteps(plan)[0]
  const pos = {}
  for (const token of plan.tokens) {
    const p = step.pos[token.id]
    if (p) pos[token.id] = isRaider(token.kind) ? { ...door, enter: true } : p
  }
  return { pos, zones: [] }
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const FADE_MS = 500
const SLIDE_MS = 3000
// How long each ability animation takes.
export const FX = {
  lock: { ms: 3000, name: 'Locks onto a player' },
  wave: { ms: 1900, name: 'Goes out from the caster' },
  freeze: { ms: 2500, name: 'Thrown, then freezes' },
}
const slides = (a, b) => !!a && b.type !== 'line' && Math.hypot(a.x - b.x, a.y - b.y) > 5

// When everything in a part starts and how long it takes: longer walks take longer, and people
// set off one after another instead of all in the same instant. id → { delay, dur }.
function schedule(plan, from, step, part) {
  const out = new Map()
  let n = 0
  for (const token of plan.tokens) {
    const [a, b] = [from?.pos[token.id], step.pos[token.id]]
    if (!b || partOf(step, token) !== part) continue
    const d = a ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    const wait = (b.wait || 0) * 1000
    if (!a) out.set(token.id, { delay: isRaider(token.kind) ? 0 : (n++ % 12) * 45, dur: FADE_MS })
    else if (d > 2) out.set(token.id, { delay: wait || Math.min(n++ * 35, 350), dur: wait ? 850 : clamp(700 + d * 2.6, 850, 1900) })
    else if (a.dir !== b.dir) out.set(token.id, { delay: wait, dur: 900 })
  }
  for (const z of step.zones) {
    if (zonePart(step, z) !== part) continue
    const a = from?.zones.find((o) => o.id === z.id)
    if (slides(a, z)) out.set(z.id, { delay: 0, dur: SLIDE_MS })
    else if (!a && z.fx) out.set(z.id, { delay: 0, dur: FX[z.fx.kind].ms, even: true })
  }
  return out
}

// How far each circle and zone is (0…1), `ms` into a part. Goes to frameAt as its `t`.
export function clockAt(plan, from, step, part, ms) {
  const plans = schedule(plan, from, step, part)
  return (id) => {
    const { delay, dur, even } = plans.get(id) || { delay: 0, dur: FADE_MS }
    const p = clamp((ms - delay) / dur, 0, 1)
    return even ? p : ease(p)
  }
}

// What the stage shows while `part` of step `to` is playing (`t` 0…1, or clockAt for each circle's
// own pace), coming from the step before it. Without a part: the finished step with every note, as the editor shows it.
export function frameAt(plan, from, to, part = Infinity, t = 1) {
  const now = typeof t === 'function' ? t : () => t
  const tokens = []
  for (const token of plan.tokens) {
    const b = to.pos[token.id]
    const a = from?.pos[token.id]
    if (!b) {
      const p = progress(1, part, now(token.id))
      if (a && p < 1) tokens.push({ token, ...a, note: undefined, op: 1 - p })
      continue
    }
    const n = partOf(to, token)
    const p = from ? progress(n, part, now(token.id)) : 1
    const note = part === Infinity || n === part ? b.note : undefined
    if (!a) {
      if (p > 0) tokens.push({ token, ...b, note, op: p })
      continue
    }
    const dir = a.dir != null && b.dir != null && p < 1 ? lerpAngle(a.dir, b.dir, p) : b.dir
    // The debuff shows from the first line on: people get it first, then they move.
    tokens.push({ token, ...(p < 1 ? quad(a, b.via, b, p) : { x: b.x, y: b.y }), dir, debuff: b.debuff, note, mark: n <= part ? b.mark : undefined, op: a.enter ? Math.min(1, p * 6) : 1 })
  }
  const had = new Map((from?.zones || []).map((z) => [z.id, z]))
  const zones = []
  for (const zone of to.zones) {
    const a = had.get(zone.id)
    const p = progress(zonePart(to, zone), part, now(zone.id))
    if (slides(a, zone) && p < 1) {
      const mix = (k) => a[k] + (zone[k] - a[k]) * p
      zones.push({ zone: { ...zone, x: mix('x'), y: mix('y'), ...(zone.type === 'cone' ? {} : { rx: mix('rx'), ry: mix('ry') }) }, op: 1 })
    } else if (zone.fx && !a) {
      // Plays its own animation: `p` is how far, `now` whether this is its line.
      if (p > 0) zones.push({ zone, op: 1, p, now: zonePart(to, zone) === part })
    } else if (a || p > 0) zones.push({ zone, op: a ? 1 : p })
  }
  const gone = 1 - progress(1, part, now(''))
  if (from && gone > 0) {
    const has = new Set(to.zones.map((z) => z.id))
    for (const zone of from.zones) if (!has.has(zone.id)) zones.push({ zone, op: gone })
  }
  return { tokens, zones }
}

// Shorter moves than this are a shuffle, not a path worth drawing.
export const MIN_PATH = 30

// The paths walked to reach `to`: every token that moved noticeably since `from`, or only
// those moving in one part.
export function pathsBetween(plan, from, to, part = null) {
  if (!from) return []
  const out = []
  for (const token of plan.tokens) {
    const a = from.pos[token.id]
    const b = to.pos[token.id]
    if (!a || !b || b.quiet || (part && partOf(to, token) !== part)) continue
    if (Math.hypot(a.x - b.x, a.y - b.y) > MIN_PATH) out.push({ token, a, b, via: b.via })
  }
  return out
}

// Is this spot inside a round zone or a cone?
export function covers(z, p, r = z.r) {
  if (z.type === 'cone') {
    const off = Math.abs(((((Math.atan2(p.y - z.y, p.x - z.x) * 180) / Math.PI - z.dir) % 360) + 540) % 360 - 180)
    return off <= z.spread / 2 && Math.hypot(p.x - z.x, p.y - z.y) <= r
  }
  return z.type === 'ellipse' && Math.hypot((p.x - z.x) / z.rx, (p.y - z.y) / z.ry) <= 1
}

// Who a part is about, so the rest can go dark: the circles that move or were picked for it,
// else the roles its line names, else (first line) whoever just got a debuff, else in a role's
// own guide that role. null = everyone.
export function focusOf(plan, from, to, part, role = null) {
  const here = plan.tokens.filter((tk) => to.pos[tk.id] && !to.pos[tk.id].quiet)
  const ids = (fn) => {
    const list = here.filter(fn).map((tk) => tk.id)
    return list.length ? new Set(list) : null
  }
  // Bugs bursting: everyone is dodging, and so are the bugs that burst.
  if (blastsIn(plan, to, part).some((b) => b.live)) return ids((tk) => isRaider(tk.kind) || to.pos[tk.id].blast?.part === part)
  const line = lines(to)[part - 1] || ''
  const appears = (tk) => !isRaider(tk.kind) && from && !from.pos[tk.id] && partOf(to, tk) === part
  const moves = new Set(pathsBetween(plan, from, to, part).map((p) => p.token.id))
  const got = (tk) => to.pos[tk.id].debuff && to.pos[tk.id].debuff.spell !== from?.pos[tk.id]?.debuff?.spell
  const has = (tk) => to.pos[tk.id].debuff && line.includes(`{s:${to.pos[tk.id].debuff.spell}`)
  const fx = to.zones.filter((z) => z.fx && zonePart(to, z) === part && !from?.zones.some((o) => o.id === z.id))
  const played = (tk) => fx.some((z) => z.fx.token === tk.id || (z.fx.kind !== 'lock' && to.pos[tk.id].debuff && covers(z, to.pos[tk.id])))
  const main =
    ids((tk) => moves.has(tk.id) || appears(tk) || played(tk) || (to.pos[tk.id].picked && to.pos[tk.id].part === part) || to.pos[tk.id].blast?.part === part) ||
    ids((tk) => line.includes(`{r:${tk.kind}}`) || (line.includes('{r:dps}') && isDps(tk.kind))) ||
    (part === 1 && (ids((tk) => got(tk) && has(tk)) || ids(got))) ||
    (role && ids((tk) => tk.kind === role))
  // Whoever carries a debuff the line talks about is part of it too.
  const carriers = plan.tokens.filter((tk) => to.pos[tk.id] && has(tk)).map((tk) => tk.id)
  return main || carriers.length ? new Set([...(main || []), ...carriers]) : null
}

// The zones a part is about: new ones, and those its line mentions by spell or marker colour
// (a zone whose id is that colour).
export function litZones(from, to, part) {
  const line = lines(to)[part - 1] || ''
  const had = new Map((from?.zones || []).map((z) => [z.id, z]))
  const named = (k) => new RegExp(`\\{[sm]:${k}[|}]`).test(line)
  return new Set(
    to.zones
      .filter((z) => (!z.quiet && (!had.has(z.id) || slides(had.get(z.id), z)) && zonePart(to, z) === part && (part > 1 || z.part > 1 || from)) || z.blast?.part === part || named(z.id) || (z.spell && named(z.spell)))
      .map((z) => z.id),
  )
}

// ───────────── countdowns and explosions ─────────────
export const COUNT_MS = 650
export const BOOM_MS = 600
export const BLAST = { r: 8, count: 3 }

const blastsIn = (plan, step, part) => {
  const px = plan.arena.yard
  const out = []
  for (const token of plan.tokens) {
    const p = step.pos[token.id]
    if (p?.blast?.part !== part) continue
    const bug = token.kind === 'bug'
    out.push({ id: token.id, x: p.x, y: p.y, rx: p.blast.r * px, ry: p.blast.r * px, rot: 0, top: token.size + 24, color: p.debuff?.color || (bug ? KINDS.bug.color : SWATCHES[0]), count: p.blast.count, times: p.blast.times || 1, yards: p.blast.r, live: bug })
  }
  for (const z of step.zones)
    if (z.blast?.part === part && z.type === 'ellipse') out.push({ id: z.id, x: z.x, y: z.y, rx: z.rx, ry: z.ry, rot: z.rot, top: 0, color: z.color, count: z.blast.count, times: z.blast.times || 1 })
  return out
}

// How long a part takes: the walking, then its countdown and explosion (a bug's runs meanwhile).
export function partTime(plan, from, step, part) {
  const blasts = blastsIn(plan, step, part)
  let move = blasts.length ? 250 : FADE_MS
  for (const { delay, dur } of schedule(plan, from, step, part).values()) move = Math.max(move, delay + dur)
  const total = Math.max(move, ...blasts.map((b) => (b.live ? 0 : move) + b.count * COUNT_MS + b.times * BOOM_MS))
  // A live scene goes on by itself; this is how long a line should stay.
  if (step.swarm) return { move, total: Math.max(total, step.swarm.example === part ? 9000 : 4000) }
  return { move, total }
}

// The countdowns `ms` into the part, and everyone caught in an explosion so far.
export function blastsAt(plan, from, step, part, ms) {
  const hit = new Set()
  const { move } = partTime(plan, from, step, part)
  const blasts = blastsIn(plan, step, part).map((b) => {
    const gone = Math.max(0, ms - (b.live ? 0 : move))
    const since = (gone - b.count * COUNT_MS) / BOOM_MS // 0 = the first burst, 1 = the second…
    const boom = since <= 0 ? 0 : since >= b.times ? 1 : since % 1 || 0.001
    if (since > 0.25)
      for (const tk of plan.tokens) {
        const p = step.pos[tk.id]
        if (!p || tk.id === b.id || !isRaider(tk.kind)) continue
        const a = (-b.rot * Math.PI) / 180
        const [dx, dy] = [p.x - b.x, p.y - b.y]
        if (Math.hypot((dx * Math.cos(a) - dy * Math.sin(a)) / b.rx, (dx * Math.sin(a) + dy * Math.cos(a)) / b.ry) <= 1) hit.add(tk.id)
      }
    return { ...b, left: Math.max(0, b.count - gone / COUNT_MS), boom }
  })
  return { blasts, hit }
}

// New text for a step. Lines added or removed in the middle take the picked parts with them.
export function setText(step, text) {
  const old = lines(step)
  step.text = text
  const now = lines(step)
  const by = now.length - old.length
  if (!by) return
  let same = 0
  while (same < Math.min(old.length, now.length) && old.at(-1 - same) === now.at(-1 - same)) same++
  const all = [...Object.values(step.pos), ...step.zones]
  for (const o of [...all, ...all.map((a) => a.blast || {}), step.swarm || {}]) if (o.part > old.length - same) o.part = Math.max(1, o.part + by)
}

// ───────────── editing (each returns a new plan) ─────────────
export function edit(plan, fn) {
  const next = structuredClone(plan)
  fn(next, flatSteps(next).map((f) => f.step))
  return next
}

const HEX = /^#[0-9a-f]{6}$/i
const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? round(clamp(v, lo, hi)) : fallback)
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
const color = (v) => (HEX.test(v) ? v : SWATCHES[0])
const point = (p) => ({ x: num(p?.x, 0, STAGE_W, STAGE_W / 2), y: num(p?.y, 0, STAGE_H, STAGE_H / 2) })

// The map is drawn in a `size` × `size` box centred on (x, y), turned by `rot`.
export const DEFAULT_MAP = { x: STAGE_W / 2, y: STAGE_H / 2, size: 1400, rot: 0 }
const cleanMap = (m) => ({
  x: num(m.x, -1500, 2500, DEFAULT_MAP.x),
  y: num(m.y, -1500, 2500, DEFAULT_MAP.y),
  size: num(m.size, 300, 6000, DEFAULT_MAP.size),
  rot: num(m.rot, -180, 180, 0),
})

const cleanPart = (v) => Math.round(num(v, 1, 40, 1))
const cleanBlast = (b) => ({ r: num(b.r, 1, 60, BLAST.r), count: Math.round(num(b.count, 0, 9, BLAST.count)), ...(b.times > 1 ? { times: Math.round(num(b.times, 1, 5, 1)) } : {}), ...(b.part ? { part: cleanPart(b.part) } : {}) })

function cleanZone(z) {
  const base = { id: str(z.id, 40) || newId('z'), type: z.type, color: color(z.color) }
  if (z.label) base.label = str(z.label, 60)
  if (z.spell) base.spell = str(z.spell, 40)
  if (z.part) base.part = cleanPart(z.part)
  if (z.blast) base.blast = cleanBlast(z.blast)
  if (KINDS[z.role]) base.role = z.role
  if (FX[z.fx?.kind] && z.type !== 'line' && z.type !== 'rect') base.fx = { kind: z.fx.kind, token: str(z.fx.token, 40) }
  if (z.type === 'line') {
    const pts = (Array.isArray(z.pts) ? z.pts : []).slice(0, 30).map((p) => point(p))
    return pts.length < 2 ? null : { ...base, pts, arrow: !!z.arrow }
  }
  if (z.type === 'cone')
    return { ...base, ...point(z), r: num(z.r, 20, 1200, 200), dir: num(z.dir, -720, 720, 90), spread: num(z.spread, 5, 340, 40) }
  if (z.type === 'ellipse' || z.type === 'rect')
    return { ...base, ...point(z), rx: num(z.rx, 6, 800, 40), ry: num(z.ry, 6, 800, 40), rot: num(z.rot, -720, 720, 0) }
  return null
}

const cleanSwarm = (w) => ({
  bugs: Math.round(num(w.bugs, 0, 40, 21)),
  burst: Math.round(num(w.burst, 0, 12, 7)),
  r: num(w.r, 1, 30, BLAST.r),
  ...(w.part ? { part: cleanPart(w.part) } : {}),
  ...(w.example ? { example: cleanPart(w.example) } : {}),
})

function cleanPos(q) {
  const p = point(q)
  if (Number.isFinite(q.dir)) p.dir = round(q.dir)
  if (q.via) p.via = point(q.via)
  if (q.part) p.part = cleanPart(q.part)
  if (q.wait > 0) p.wait = num(q.wait, 0, 9, 0)
  if (q.blast) p.blast = cleanBlast(q.blast)
  if (q.mark === 'good' || q.mark === 'bad') p.mark = q.mark
  if (q.note) p.note = str(q.note, 60)
  if (q.debuff) p.debuff = { spell: str(q.debuff.spell, 40), color: color(q.debuff.color) }
  return p
}

// What happens at one moment only, so a copied step starts without it.
export const MOMENT = ['via', 'note', 'part', 'blast', 'mark', 'wait', 'ex']

// Whatever comes from the database or a local draft goes through here, so a broken or
// hand-edited plan can't crash the guide page. Returns null when it isn't a plan at all.
export function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tokens) || !Array.isArray(raw.phases)) return null
  const tokens = raw.tokens
    .filter((t) => t && KINDS[t.kind] && typeof t.id === 'string')
    .slice(0, 80)
    .map((t) => ({
      id: t.id.slice(0, 40),
      kind: t.kind,
      label: str(t.label, 24),
      count: Math.round(num(t.count, 1, 40, 1)),
      size: num(t.size, 10, 120, KINDS[t.kind].size),
      ...(t.cls ? { cls: str(t.cls, 20) } : {}),
    }))
  const phases = raw.phases
    .filter((p) => p && Array.isArray(p.steps) && p.steps.length)
    .map((p) => ({
      id: str(p.id, 40) || newId('p'),
      name: str(p.name, 80),
      steps: p.steps.filter(Boolean).map((s) => {
        const pos = {}
        for (const t of tokens) {
          const q = s.pos?.[t.id]
          if (!q) continue
          pos[t.id] = cleanPos(q)
          const roles = Array.isArray(q.ex?.in) ? q.ex.in.filter((r) => r === 'all' || (KINDS[r] && isRaider(r))) : []
          if (roles.length) pos[t.id].ex = { ...cleanPos(q.ex), in: roles }
        }
        return {
          id: str(s.id, 40) || newId('s'),
          title: str(s.title, 120),
          text: str(s.text, 3000),
          pos,
          ...(s.swarm && typeof s.swarm === 'object' ? { swarm: cleanSwarm(s.swarm) } : {}),
          zones: (Array.isArray(s.zones) ? s.zones : []).filter(Boolean).slice(0, 80).map(cleanZone).filter(Boolean),
        }
      }),
    }))
    .filter((p) => p.steps.length)
  if (!phases.length) return null
  const a = raw.arena || {}
  return {
    v: 1,
    arena: {
      shape: a.shape === 'rect' ? 'rect' : 'ellipse',
      rx: num(a.rx, 100, 495, 380),
      ry: num(a.ry, 100, 355, 340),
      yard: num(a.yard, 3, 40, YARD),
      ...(a.entrance ? { entrance: point(a.entrance) } : {}),
      ...(a.map ? { map: cleanMap(a.map) } : {}),
    },
    tokens,
    phases,
  }
}

// Loose circle packing around a point: 1 in the middle, 6 around it, 12 around those…
export function cluster(cx, cy, n, gap = 33) {
  const pts = [{ x: cx, y: cy }]
  for (let ring = 1; pts.length < n; ring++) {
    const k = Math.min(ring * 6, n - pts.length)
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + ring * 0.4
      pts.push({ x: cx + Math.cos(a) * ring * gap, y: cy + Math.sin(a) * ring * gap })
    }
  }
  return pts.slice(0, n).map((p) => ({ x: round(clamp(p.x, 0, STAGE_W)), y: round(clamp(p.y, 0, STAGE_H)) }))
}

export function blankPlan() {
  const boss = { id: 'boss', kind: 'boss', label: 'Boss', count: 1, size: KINDS.boss.size }
  return {
    v: 1,
    arena: { shape: 'ellipse', rx: 380, ry: 340, yard: YARD },
    tokens: [boss],
    phases: [
      {
        id: newId('p'),
        name: 'Phase 1',
        steps: [{ id: newId('s'), title: 'Starting positions', text: '', pos: { boss: { x: 500, y: 330, dir: 90 } }, zones: [] }],
      },
    ],
  }
}
