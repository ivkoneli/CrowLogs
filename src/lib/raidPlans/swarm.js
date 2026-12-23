// A live scene: bugs crawl, swell and burst all over the room while the raid keeps moving and
// dodges them. It runs on its own clock, so the text can change (or wait) while it goes on.
// Nobody follows a script: everyone walks to spots that stay clear of every circle, and a bug may
// only swell where all the people near it can still get out in time. The one exception is the
// example, where one player leaves at once and another too late.
import { BOOM_MS, KINDS, STAGE_H, STAGE_W, clamp, clockAt, frameAt, isRaider } from './model.js'

const TICK = 1000 / 60
const COUNT = 4
const COUNT_MS = 650
const GAP_MS = 950 // from one burst to the next
const BURSTS = 3
const FIRST = COUNT * COUNT_MS
const LAST = FIRST + (BURSTS - 1) * GAP_MS
const WALK = 42 // stage units per second
const RUN = 74
const EDGE = 13 // people stop this far outside a circle
// How far from the boss each role likes to be.
const BAND = { tank: [95, 145], melee: [90, 155], healer: [150, 280], ranged: [160, 310], dps: [100, 280] }

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
// Shortest distance from c to the walk a → b.
function passes(c, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const f = clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return Math.hypot(a.x + dx * f - c.x, a.y + dy * f - c.y)
}

// `from` = the step before (where everyone stands), `step` = the first live step.
export function createSwarm(plan, from, step) {
  let seed = 7
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const { rx, ry, shape } = plan.arena
  const R = (step.swarm.r || 8) * plan.arena.yard
  const inRoom = (p, k) => {
    const [x, y] = [(p.x - STAGE_W / 2) / rx, (p.y - STAGE_H / 2) / ry]
    return shape === 'rect' ? Math.max(Math.abs(x), Math.abs(y)) < k : Math.hypot(x, y) < k
  }
  const start = (id) => from?.pos[id] || step.pos[id]
  const fixed = plan.tokens.filter((tk) => !isRaider(tk.kind) && step.pos[tk.id])
  const boss = fixed.find((tk) => tk.kind === 'boss')
  const mid = boss ? step.pos[boss.id] : { x: STAGE_W / 2, y: STAGE_H / 2 }
  const body = boss ? boss.size + 20 : 0

  let t = 0
  let bugs = []
  let born = 0
  let nextSwell = 0
  let show = null // the right / wrong example being played
  let nextShow = 0
  let lastLate = null
  let wanted = null // since when an example is waiting for room
  const hits = new Map() // id → until when the flash lasts
  const caught = [] // every hit so far, for the tests
  const people = plan.tokens
    .filter((tk) => isRaider(tk.kind) && step.pos[tk.id])
    .map((token) => {
      const { x, y } = start(token.id)
      return { token, a: { x, y }, b: { x, y }, t0: 0, t1: 0, rest: rnd() * 900 }
    })

  const where = (p, at) => {
    const f = p.t1 > p.t0 ? clamp((at - p.t0) / (p.t1 - p.t0), 0, 1) : 1
    return { x: p.a.x + (p.b.x - p.a.x) * f, y: p.a.y + (p.b.y - p.a.y) * f }
  }
  // Puddles still sliding to the boss when this starts.
  const sliding = (at) =>
    from && at < 3200
      ? frameAt(plan, from, step, 1, clockAt(plan, from, step, 1, at)).zones.filter((z) => z.op > 0.1 && z.zone.type === 'ellipse' && z.zone.color !== '').map((z) => z.zone)
      : []
  const slides = new Map()
  const slidingAt = (at) => {
    const k = Math.round(at / 100)
    if (!slides.has(k)) slides.set(k, sliding(k * 100))
    return slides.get(k)
  }

  // Is this walk clear of the circles in `list` (and of the puddles)? Someone outside a circle
  // never enters it; someone inside is out before it bursts.
  function clear(walk, list, spare = null) {
    const a = where(walk, t)
    for (const g of list) {
      if (dist(a, g) >= R + EDGE - 1) {
        if (passes(g, a, walk.b) < R + EDGE - 1.5) return false
        continue
      }
      if (dist(walk.b, g) < R + EDGE - 1) return false
      for (let i = 0; i < BURSTS; i++) {
        const at = g.swell + FIRST + i * GAP_MS
        if (at >= t - 1 && !(g === spare && i === 0) && dist(where(walk, at), g) < R + 5) return false
      }
    }
    for (let at = t; at < 3200; at += 100) {
      const p = where(walk, at)
      if (slidingAt(at).some((z) => dist(p, z) < z.rx + 17)) return false
    }
    return true
  }

  const active = () => bugs.filter((g) => g.swell != null && t <= g.swell + LAST)

  // The best clear spot near someone: about their distance from the boss, not on top of others.
  function choose(p, list, { run = false, delay = 0, spare = null } = {}) {
    const a = where(p, t)
    const [near, far] = BAND[p.token.kind]
    let best = null
    for (let i = 0; i < (run ? 64 : 26); i++) {
      const ang = rnd() * Math.PI * 2
      const len = run ? 30 + rnd() * 170 : 34 + rnd() * 85
      const b = { x: a.x + Math.cos(ang) * len, y: a.y + Math.sin(ang) * len }
      if (!inRoom(b, 0.93) || (passes(mid, a, b) < body && dist(a, mid) >= body)) continue
      const t0 = t + delay
      const walk = { a, b, t0, t1: t0 + (len / (run ? RUN : WALK)) * 1000 }
      const d = dist(b, mid)
      let bad = Math.max(0, near - d, d - far) * 1.2 + (run ? len * 0.5 : rnd() * 40)
      // Tanks keep near each other (and on one side of the boss).
      if (p.token.kind === 'tank') for (const o of people) if (o !== p && o.token.kind === 'tank') bad += Math.max(0, dist(b, o.b) - 80) * 2
      for (const o of people) if (o !== p) bad += Math.max(0, 40 - dist(b, o.b)) * 14 + Math.max(0, 30 - dist(b, where(o, t))) * 2
      if (best && bad >= best.bad) continue
      if (clear(walk, list, spare)) best = { walk, bad }
    }
    return best?.walk || null
  }

  // Lets a bug swell if everyone in reach has a way out, and sends them on it.
  function swell(g) {
    const old = active()
    const list = [...old, { ...g, swell: t }]
    const news = list.at(-1)
    const go = []
    for (const p of people) {
      if (p === show?.late && g === show.bug) {
        const walk = choose(p, list, { run: true, delay: FIRST - 280, spare: news })
        if (!walk) return false
        go.push([p, walk])
      } else if (!clear(p, [news])) {
        if (p.held && g !== show?.bug) return false
        const walk = choose(p, list, { run: true, delay: 180 + rnd() * 450 })
        if (!walk) return false
        go.push([p, walk])
      }
    }
    for (const [p, walk] of go) Object.assign(p, walk, { rest: 150 + rnd() * 500 })
    g.swell = t
    return true
  }

  function startShow(kind) {
    const team = people.filter((p) => p.token.kind === kind)
    const pairs = team.flatMap((p, i) => team.slice(i + 1).map((q) => [p, q])).sort((u, v) => dist(where(u[0], t), where(u[1], t)) - dist(where(v[0], t), where(v[1], t)))
    const list = active()
    for (let i = 0; i < 48; i++) {
      const pair = pairs[i % Math.min(pairs.length, 8)]
      if (!pair) return
      const [good, late] = pair[1].token.id === lastLate ? [pair[1], pair[0]] : pair
      const [u, v] = [where(good, t), where(late, t)]
      const at = { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }
      if (i > 7) {
        at.x += (rnd() - 0.5) * 320
        at.y += (rnd() - 0.5) * 320
      }
      const pull = Math.max(1, 150 / (dist(at, mid) || 1))
      at.x = mid.x + (at.x - mid.x) * pull
      at.y = mid.y + (at.y - mid.y) * pull
      if (!inRoom(at, 0.8) || list.some((g) => dist(g, at) < R * 2)) continue
      const d = dist(u, v) || 1
      const side = { x: ((u.x - v.x) / d) * 23, y: ((u.y - v.y) / d) * 23 }
      const walk = (a, sign) => {
        const b = { x: at.x + side.x * sign, y: at.y + side.y * sign }
        return { a, b, t0: t, t1: t + (dist(a, b) / WALK) * 1000 }
      }
      const [w1, w2] = [walk(u, 1), walk(v, -1)]
      if (w1.t1 - t > 3000 || w2.t1 - t > 3000 || !clear(w1, list) || !clear(w2, list) || passes(mid, u, w1.b) < body || passes(mid, v, w2.b) < body) continue
      const bug = bugs.filter((g) => g.swell == null).sort((x, y) => dist(x, at) - dist(y, at))[0]
      if (!bug) return
      Object.assign(good, w1, { held: true })
      Object.assign(late, w2, { held: true })
      show = { good, late, bug, at }
      return
    }
  }

  function tick(cfg) {
    t += TICK
    const dt = TICK / 1000
    // Bursts: who's inside right now?
    for (const g of bugs) {
      if (g.swell == null) continue
      for (let i = 0; i < BURSTS; i++) {
        const at = g.swell + FIRST + i * GAP_MS
        if (at <= t && at > t - TICK)
          for (const p of people)
            if (dist(where(p, t), g) <= R) {
              hits.set(p.token.id, t + 1600)
              caught.push({ id: p.token.id, planned: p === show?.late && g === show.bug, t })
              if (p === show?.late) show.hit = true
            }
      }
    }
    bugs = bugs.filter((g) => g.swell == null || t < g.swell + LAST + BOOM_MS + 350)

    if (bugs.length < cfg.bugs && (t - born > 70 || !born)) {
      for (let i = 0; i < 12; i++) {
        const g = { x: STAGE_W / 2 + (rnd() * 2 - 1) * rx, y: STAGE_H / 2 + (rnd() * 2 - 1) * ry }
        if (!inRoom(g, 0.92) || dist(g, mid) < body + 15 || bugs.some((o) => dist(o, g) < 38)) continue
        born = t
        bugs.push({ ...g, id: `swarm${Math.round(t)}`, dir: rnd() * Math.PI * 2, turn: 0, pace: 22 + rnd() * 20, born: t, swell: null })
        break
      }
    }

    for (const g of bugs) {
      if (g.swell != null) continue
      let pace = g.pace * (0.65 + 0.35 * Math.sin(t / 260 + g.pace)) // little spurts
      if (g === show?.bug) {
        const d = dist(g, show.at)
        if (d < 3) pace = 0
        else {
          g.dir = Math.atan2(show.at.y - g.y, show.at.x - g.x)
          pace = Math.max(60, d * 0.6)
        }
      } else {
        g.turn = clamp(g.turn + (rnd() - 0.5) * 24 * dt, -1.6, 1.6)
        g.dir += g.turn * dt
        // Away from the wall, the boss and each other.
        const push = { x: 0, y: 0 }
        const off = (o, reach, k) => {
          const d = dist(g, o) || 1
          if (d < reach) {
            push.x += ((g.x - o.x) / d) * (1 - d / reach) * k
            push.y += ((g.y - o.y) / d) * (1 - d / reach) * k
          }
        }
        off(mid, body + 40, 4)
        for (const o of bugs) if (o !== g) off(o, 46, 1.5)
        if (!inRoom(g, 0.86)) {
          const d = dist(g, { x: STAGE_W / 2, y: STAGE_H / 2 })
          push.x += ((STAGE_W / 2 - g.x) / d) * 1.5
          push.y += ((STAGE_H / 2 - g.y) / d) * 1.5
        }
        if (push.x || push.y) {
          const want = Math.atan2(Math.sin(g.dir) + push.y, Math.cos(g.dir) + push.x)
          g.dir += Math.atan2(Math.sin(want - g.dir), Math.cos(want - g.dir)) * Math.min(1, 5 * dt)
        }
      }
      g.x += Math.cos(g.dir) * pace * dt
      g.y += Math.sin(g.dir) * pace * dt
    }

    const list = active()
    // The example: both walk up to a bug, it swells, one leaves and one doesn't.
    if (show) {
      const { good, late, bug } = show
      if (bug.swell == null) {
        if (t >= good.t1 && t >= late.t1 && dist(bug, show.at) < 4 && (show.tried || 0) < t) {
          show.tried = t + 100
          if (swell(bug)) show.began = t
        }
      } else if (t > bug.swell + LAST + 1300) {
        lastLate = late.token.id
        good.held = late.held = false
        nextShow = t + 1800
        show = null
      }
    } else if (cfg.example && t >= nextShow) {
      wanted ??= t
      nextShow = t + 200
      startShow(cfg.example)
      if (show) wanted = null
    }

    // An example that finds no free spot gets some: fewer new circles for a moment.
    const most = wanted == null || !cfg.example ? cfg.burst : Math.max(2, cfg.burst - Math.floor((t - wanted) / 700))
    if (list.length < most && t >= nextSwell) {
      const near = (g) => people.filter((p) => dist(where(p, t), g) < R).length
      const ready = bugs
        .filter((g) => g.swell == null && g !== show?.bug && t - g.born > 1200 && list.every((o) => dist(o, g) > R * 1.35) && !(show && dist(show.at, g) < R * 2.1))
        .map((g) => ({ g, k: Math.min(3, near(g)) + rnd() * 2.5 }))
        .sort((u, v) => v.k - u.k)
      const done = ready.slice(0, 6).some(({ g }) => swell(g))
      nextSwell = t + (done ? (LAST / Math.max(1, cfg.burst)) * (0.7 + rnd() * 0.5) : 120)
    }

    // Whoever has arrived soon walks on.
    for (const p of people) {
      if (p.held || t < p.t1 + p.rest) continue
      const walk = choose(p, active())
      Object.assign(p, walk || { a: where(p, t), b: where(p, t), t0: t, t1: t }, { rest: walk ? 80 + rnd() * 450 : 250 })
    }
  }

  let owed = 0
  const bugToken = (g) => ({ id: g.id, kind: 'bug', label: '', count: 1, size: KINDS.bug.size })
  const fade = (g) => clamp((t - g.born) / 500, 0, 1) * (g.swell == null ? 1 : 1 - clamp((t - g.swell - LAST - BOOM_MS) / 350, 0, 1))

  return {
    caught,
    // cfg: how many bugs, how many swelling at once, and whose example to play (a role, or null).
    run(ms, cfg) {
      for (owed += ms; owed >= TICK; owed -= TICK) tick(cfg)
    },
    // What the stage draws right now.
    view() {
      const tokens = fixed.map((token) => ({ token, ...step.pos[token.id], note: undefined, op: 1 }))
      for (const g of bugs) tokens.push({ token: bugToken(g), x: g.x, y: g.y, dir: (g.dir * 180) / Math.PI, op: fade(g) })
      const on = show?.began ? show : null
      const paths = []
      const list = active()
      for (const p of people) {
        const at = where(p, t)
        const f = { token: p.token, ...at, op: 1 }
        if (on?.good === p) Object.assign(f, { mark: 'good', note: 'Leaves right away' })
        if (on?.late === p) Object.assign(f, on.hit ? { mark: 'bad', note: 'Too late: hit' } : { note: 'Still casting…' })
        tokens.push(f)
        if (t < p.t1 && dist(at, p.b) > 14 && list.some((g) => dist(g, at) < R)) paths.push({ token: p.token, a: at, b: p.b })
      }
      const hit = new Set([...hits].filter(([, until]) => until > t).map(([id]) => id))
      const blasts = bugs
        .filter((g) => g.swell != null && t < g.swell + LAST + BOOM_MS)
        .map((g) => {
          const gone = t - g.swell
          const boom = gone < FIRST ? 0 : clamp(((gone - FIRST) % GAP_MS) / BOOM_MS, 0.001, 1)
          return { id: g.id, x: g.x, y: g.y, rx: R, ry: R, rot: 0, top: 34, color: KINDS.bug.color, count: COUNT, left: Math.max(0, COUNT - gone / COUNT_MS), boom, yards: R / plan.arena.yard }
        })
      return { tokens, paths, blasts: { blasts, hit }, focus: on ? new Set([on.good.token.id, on.late.token.id, on.bug.id]) : null }
    },
    // The same moment as a step, for the next step to start from: everyone walks on from where they are.
    snapshot() {
      const pos = {}
      for (const token of fixed) pos[token.id] = step.pos[token.id]
      for (const p of people) pos[p.token.id] = where(p, t)
      for (const g of bugs) pos[g.id] = { x: g.x, y: g.y, dir: (g.dir * 180) / Math.PI }
      return { pos, zones: [], tokens: bugs.map(bugToken) }
    },
  }
}

// What a live step asks for while line `part` shows, in one role's guide (null = everyone's).
export const swarmConfig = (step, part, role) => ({
  bugs: step.swarm.bugs,
  burst: part >= (step.swarm.part || 1) ? step.swarm.burst : 0,
  example: step.swarm.example === part ? role || 'ranged' : null,
})
