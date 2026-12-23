// Nythendra (Mythic), step by step. Built from the raid leader's notes and drawing in
// raidGuides.js: positions are the drawing's, scaled onto the stage.
import { classColor } from '../classes.js'
import { normalizePlan, spellColor } from './model.js'

const BOSS = { x: 497, y: 321 }
const TANKS = { x: 498, y: 412 }
const BLUE = { x: 504, y: 640 }

const tokens = [
  { id: 'boss', kind: 'boss', label: 'Nythendra' },
  { id: 't1', kind: 'tank', label: 'T1' },
  { id: 't2', kind: 'tank', label: 'T2' },
  { id: 'war', kind: 'melee', label: 'W', cls: 'Warrior' },
  ...[1, 2, 3, 4, 5].map((n) => ({ id: `m${n}`, kind: 'melee', label: `M${n}` })),
  ...[1, 2, 3, 4].map((n) => ({ id: `h${n}`, kind: 'healer', label: `H${n}` })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `r${n}`, kind: 'ranged', label: `R${n}`, ...(n === 4 ? { cls: 'Mage' } : {}) })),
]

// Left to right along the leader's green curve.
const LINE = ['r1', 'h1', 'r2', 'r3', 'h2', 'r4', 'r5', 'h3', 'r6', 'r7', 'h4', 'r8']
const curve = (deg) => {
  const a = (deg * Math.PI) / 180
  return { x: 511 - 218 * Math.cos(a), y: 490 - 388 * Math.sin(a) }
}
// Even steps along the curve, not even angles (the sides are much longer than the top).
const CURVE = (() => {
  const pts = Array.from({ length: 181 }, (_, d) => curve(d))
  const len = [0]
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  const at = (f) => pts[len.findIndex((l) => l >= f * len[180] - 1e-6)]
  return LINE.map((_, i) => at(i / (LINE.length - 1)))
})()

const MELEE = ['war', 'm1', 'm2', 'm3', 'm4', 'm5']
const home = { boss: { ...BOSS, dir: 90 }, t1: { x: 478, y: 412 }, t2: { x: 520, y: 412 } }
LINE.forEach((id, i) => (home[id] = CURVE[i]))
MELEE.forEach((id, i) => {
  const a = ((186 + i * 33.6) * Math.PI) / 180
  home[id] = { x: BOSS.x + 100 * Math.cos(a), y: BOSS.y + 100 * Math.sin(a) }
})

const debuff = (spell) => ({ spell, color: spellColor(spell) })
const rot = debuff('rot')
const at = (changes = {}) => {
  const pos = structuredClone(home)
  for (const [id, c] of Object.entries(changes)) pos[id] = { ...pos[id], ...c }
  return pos
}

const spreadLine = {
  id: 'green',
  type: 'line',
  color: '#22c55e',
  pts: [0, 25, 50, 70, 90, 110, 130, 155, 180].map(curve),
}
const blueZone = { id: 'blue', type: 'ellipse', x: BLUE.x, y: BLUE.y, rx: 160, ry: 40, color: '#3b82f6', label: 'Tank puddles' }
const orange = { id: 'orange', type: 'ellipse', x: TANKS.x, y: TANKS.y, rx: 52, ry: 32, color: '#fb923c' }
const ground = (id, x, y, r, extra) => ({ id, type: 'ellipse', x, y, rx: r, ry: r, color: spellColor('infestedGround'), ...extra })

// Puddles, stacked towards the edge like the purple ones in the drawing: rot on both sides, the
// tank's at the bottom, a few from the breath. 15 of them by the time she falls asleep.
const pool = (id, x, y, r = 24, extra) => ground(id, x, y, r, extra)
const puddles = [pool('g1', 780, 205, 24, { spell: 'infestedGround', label: 'Rot puddles' }), pool('g2', 722, 150), pool('g3', 276, 140)]
const healerPuddle = pool('g6', 205, 212)
const tankPuddles = [pool('v1', 412, 636, 20), pool('v2', 448, 650, 20), pool('v3', 432, 606, 20)]
const breathGround = [pool('b1', 300, 190, 18), pool('b2', 328, 212, 18)]
const lateRot = [pool('g4', 600, 645), pool('g5', 640, 628)]
const later = [pool('g7', 742, 205), pool('g8', 694, 180), pool('g9', 772, 250), pool('g10', 238, 176)]
const early = [...puddles, { ...healerPuddle, role: 'healer' }]
const beforeSleep = [...puddles, healerPuddle, ...tankPuddles, ...breathGround, ...lateRot, ...later]

// The mind control: the marked people (10+ stacks) stack on the pink mark right in front of the
// tanks, and the others stand in an arc around them.
const MARK = { x: 499, y: 478 }
const MC = ['m1', 'r3', 'h2', 'r5']
const slots = [[-21, -20], [21, -20], [-21, 22], [21, 22]].map(([dx, dy]) => ({ x: MARK.x + dx, y: MARK.y + dy }))
const AROUND = ['r2', 'h1', 'r1', 'm2', 'm3', 'm4', 'm5', 'r4', 'h4', 'h3', 'r6']
const around = Object.fromEntries(
  AROUND.map((id, i) => {
    const a = ((200 - i * 22) * Math.PI) / 180
    return [id, { x: MARK.x + 98 * Math.cos(a), y: MARK.y + 98 * Math.sin(a) }]
  }),
)
const inMark = (extra) => Object.fromEntries(MC.map((id, i) => [id, { ...slots[i], ...extra }]))
const mcZone = { id: 'mc', type: 'ellipse', ...MARK, rx: 50, ry: 50, color: spellColor('infestedMind') }
// A step closer to them, to bring them down.
const closer = (id) => ({ x: MARK.x + (around[id].x - MARK.x) * 0.8, y: MARK.y + (around[id].y - MARK.y) * 0.8 })
const outside = { r7: { x: 678, y: 590, via: { x: 760, y: 500 } }, r8: { x: 600, y: 645, via: { x: 735, y: 610 } } }
const SHOCK = { x: 330, y: 478 }

// Sleep phase. Positions worked out so nobody stands in the way of a puddle sliding to her
// (OFF_PATH), and after each wave everyone is out of all seven circles (8 yards).
const xy = (o) => Object.fromEntries(Object.entries(o).map(([id, [x, y]]) => [id, { x, y }]))
const OFF_PATH = xy({
  r1: [293, 490], r2: [317, 314], r3: [419, 197], r4: [469, 109], r5: [556, 111],
  r6: [654, 329], r7: [707, 320], r8: [729, 490], h1: [300, 396], h2: [399, 157],
  h3: [627, 161], h4: [723, 403], war: [403, 334], m1: [450, 220], m2: [486, 225],
  m3: [515, 204], m4: [541, 231], m5: [610, 338], t1: [424, 412], t2: [572, 371],
})
const WAVE_1 = xy({
  r1: [263, 496], r2: [253, 329], r3: [384, 205], r4: [447, 88], r5: [543, 93],
  r6: [588, 381], r7: [703, 302], r8: [733, 513], h1: [278, 418], h2: [373, 162],
  h3: [636, 202], h4: [770, 366], war: [431, 356], m1: [424, 274], m2: [511, 114],
  m3: [569, 204], m4: [558, 155], m5: [554, 383], t1: [415, 435], t2: [572, 413],
})
const WAVE_2 = xy({
  r1: [249, 516], r2: [206, 318], r3: [408, 205], r4: [426, 131], r5: [581, 63],
  r6: [572, 311], r7: [729, 290], r8: [757, 508], h1: [296, 456], h2: [414, 171],
  h3: [665, 209], h4: [736, 388], war: [401, 318], m1: [388, 255], m2: [490, 157],
  m3: [558, 251], m4: [509, 216], m5: [575, 477], t1: [397, 473], t2: [542, 451],
})
const WAVE_3 = xy({
  r1: [249, 537], r2: [282, 282], r3: [365, 184], r4: [399, 101], r5: [605, 68],
  r6: [583, 275], r7: [725, 308], r8: [783, 480], h1: [268, 431], h2: [400, 160],
  h3: [644, 212], h4: [743, 359], war: [422, 334], m1: [350, 273], m2: [438, 91],
  m3: [585, 239], m4: [532, 235], m5: [602, 494], t1: [399, 433], t2: [557, 415],
})
const BUGS = [
  [[346, 322], [638, 110], [476, 199], [683, 393], [824, 444], [609, 289], [574, 567]],
  [[487, 62], [584, 163], [450, 397], [615, 394], [286, 364], [320, 170], [491, 630]],
  [[437, 244], [491, 538], [517, 143], [788, 239], [233, 188], [215, 347], [701, 440]],
]
BUGS.forEach((wave, w) => wave.forEach((_, i) => tokens.push({ id: `bug${w + 1}${i + 1}`, kind: 'bug', label: '' })))
// The bugs still alive in wave `n`; that wave's seven swell on `part`.
const bugs = (n, part) =>
  Object.fromEntries(
    BUGS.flatMap((wave, w) =>
      w + 1 < n ? [] : wave.map(([x, y], i) => [`bug${w + 1}${i + 1}`, { x, y, part: 1, ...(w + 1 === n ? { blast: { r: 8, count: 4, times: 3, part } } : {}) }]),
    ),
  )

// The right / wrong example in wave 2. Every guide shows its own people: [guides, does it right,
// does it wrong]. The late one starts too late and is still inside the circle when it bursts.
const EXAMPLES = [
  [['all', 'ranged'], 'r5', 'r4'],
  [['melee'], 'm3', 'm4'],
  [['healer'], 'h1', 'h2'],
  [['tank'], 't1', 't2'],
]
const late = (id) => {
  const from = WAVE_1[id]
  const [bx, by] = BUGS[1].reduce((a, b) => (Math.hypot(b[0] - from.x, b[1] - from.y) < Math.hypot(a[0] - from.x, a[1] - from.y) ? b : a))
  const to = WAVE_2[id]
  const len = Math.hypot(to.x - bx, to.y - by)
  return { x: bx + ((to.x - bx) / len) * 58, y: by + ((to.y - by) / len) * 58 }
}
// The same positions, moving with line `part`.
const parts = (where, part) => Object.fromEntries(Object.entries(where).map(([id, p]) => [id, { ...p, part }]))
// Which way each group of puddles goes when she pulls them in.
const PULL = [[752, 192], [238, 172], [430, 632], [620, 638]].map(([x, y], i) => {
  const end = { x: BOSS.x + (x - BOSS.x) * 0.28, y: BOSS.y + (y - BOSS.y) * 0.28 }
  return { id: `pull${i}`, type: 'line', arrow: true, color: '#a3e635', pts: [{ x, y }, end] }
})
const examples = Object.fromEntries(
  EXAMPLES.flatMap(([guides, good, bad]) => [
    [good, { ...WAVE_2[good], ex: { ...WAVE_2[good], in: guides, mark: 'good', note: 'Leaves right away' } }],
    [bad, { ...WAVE_2[bad], ex: { ...late(bad), in: guides, mark: 'bad', wait: 1.6, note: 'Finishes a cast: too late' } }],
  ]),
)

// Each text line plays on its own, so a line is about one group: whoever has the debuff
// first, then melee, ranged and healers, tanks. Circles follow the line tagged with their role
// unless `part` says otherwise. {for:…} and {only:…} decide whose guide shows a line.
const phases = [
  {
    id: 'awake',
    name: 'Phase 1 · Nythendra awake',
    steps: [
      {
        id: 'start',
        title: 'Starting positions',
        text:
          '{r:tank} Tanks go in first with {s:bloodlust}: hold her in the middle, facing **down**, and stand on {m:orange}.\n' +
          '{r:melee} Behind and beside her, in the top part of the room.\n' +
          '{r:ranged}{r:healer} Spread along the {m:green|green line}, never closer to the tanks than that. Type **/range 8** in /s.',
        pos: at(),
        zones: [orange, { ...blueZone, part: 1 }, { ...spreadLine, part: 3 }],
      },
      {
        id: 'rot',
        title: 'Rot: walk it to the edge',
        text:
          '{for:all} A few people get {s:rot}. It hits everyone within **8 yards** of them.\n' +
          '{r:melee} Melee with Rot: walk out to the **edge of the room**.\n' +
          '{r:ranged} Ranged with Rot: step back to the edge behind you.\n' +
          '{only:healer}{r:healer} You can get it too: walk to the edge, then come back to heal.\n' +
          '{for:all} When the timer ends it **bursts**. Nobody may be inside your circle.',
        pos: at({
          m4: { x: 722, y: 150, debuff: rot, part: 2, note: 'Rot: take it to the edge', blast: { r: 8, count: 3, part: 5 } },
          r6: { x: 780, y: 205, debuff: rot, part: 3, blast: { r: 8, count: 3, part: 5 } },
          r2: { x: 276, y: 140, debuff: rot, part: 3, note: 'Rot: away from everyone', blast: { r: 8, count: 3, part: 5 } },
          h1: { debuff: undefined, ex: { x: 205, y: 212, in: ['healer'], debuff: rot, part: 4, note: 'Rot: take it to the edge', blast: { r: 8, count: 3, part: 5 } } },
        }),
        zones: [spreadLine, orange, blueZone],
      },
      {
        id: 'puddles',
        title: 'Stack the puddles',
        text:
          '{for:all} Rot leaves a puddle ({s:infestedGround}). Put puddles **against each other** at the edge, not in a row along the wall, then go back to your spot.',
        pos: at({ m4: { part: 1, note: 'Back to the boss' }, r2: { part: 1, note: 'Back to the line' }, r6: { part: 1 }, h1: { part: 1 } }),
        zones: [spreadLine, orange, blueZone, ...early],
      },
      {
        id: 'volatile',
        title: 'Volatile Rot: tank goes to dark blue',
        text:
          '{for:all} {r:tank} One tank gets {s:volatileRot}: use a cooldown and run to {m:blue|dark blue}. The other tank keeps her facing down. Everyone else stays away from the bottom.',
        pos: at({
          t1: { x: 435, y: 624, debuff: debuff('volatileRot'), part: 1, note: 'Volatile Rot: drop it here' },
          t2: { x: 498, y: 412, part: 1, note: 'Holds the boss' },
        }),
        zones: [spreadLine, orange, { ...blueZone, label: undefined }, ...early],
      },
      {
        id: 'breath',
        title: 'Tank comes back, then Infested Breath',
        text:
          '{for:all} {r:tank} It leaves puddles down there. The tank goes back to the boss.\n' +
          '{for:all} She turns and aims {s:infestedBreath} at a **random player who isn\'t a tank**.\n' +
          '{for:melee,ranged,healer} In the cone? Step out to the nearest side. Every hit gives you {s:infested} stacks.',
        pos: at({
          boss: { dir: 217, part: 2 },
          t1: { part: 1, note: 'Back to the boss' },
          t2: { part: 1 },
          m1: { x: 437, y: 220, part: 3 },
          m2: { x: 476, y: 206, part: 3 },
          r2: { x: 262, y: 268, part: 3, note: 'Out of the breath' },
          r3: { x: 392, y: 118, part: 3 },
          h2: { x: 440, y: 150, part: 3 },
        }),
        zones: [
          spreadLine,
          orange,
          { ...blueZone, label: undefined },
          ...early,
          ...tankPuddles,
          { id: 'cone', type: 'cone', ...BOSS, r: 335, dir: 217, spread: 26, color: spellColor('infestedBreath'), spell: 'infestedBreath', part: 2 },
        ],
      },
      {
        id: 'stack',
        title: 'Mind control: marked people stack first',
        text:
          '{for:all} **10+** {s:infested} stacks (yellow) means mind control in 2–3 seconds. **They go first:** all on one spot in front of the tanks.\n' +
          '{for:melee,ranged,healer} Just got {s:rot}? **Don\'t stack.** Go near {m:blue|dark blue}: out of the way, but not far.\n' +
          '{r:melee} Not marked? Now move in and stand **around** them.\n' +
          '{r:ranged}{r:healer} Not marked? Come in and close the circle.\n' +
          '{for:melee} The assigned {c:Warrior} lines up so one {s:shockwave} hits everyone marked with {s:infested}.',
        pos: at({
          ...around,
          ...inMark({ debuff: debuff('infested'), part: 1 }),
          h2: { ...slots[2], debuff: debuff('infested'), part: 1, note: '10+ stacks: stack here' },
          boss: { part: 1 },
          r7: { ...outside.r7, debuff: rot, part: 2 },
          r8: { ...outside.r8, debuff: rot, part: 2, note: 'Rot: don\'t stack' },
          war: { ...SHOCK, via: { x: 335, y: 370 }, part: 5, note: 'Lines up Shockwave' },
        }),
        zones: [orange, { ...blueZone, label: undefined }, ...early, ...tankPuddles, ...breathGround, { ...mcZone, part: 1 }],
      },
      {
        id: 'shockwave',
        title: 'Stun them, then break them gently',
        text:
          '{for:all} They\'re mind-controlled now ({s:infestedMind}, pink). The {c:Warrior} stuns all of them at once with {s:shockwave}.\n' +
          '{for:all} {r:dps} bring them down to **50%** and stop, no big burst. {r:healer} look after everyone else first.\n' +
          '{for:ranged} {s:rot} runs out down here. Then step off the puddles.',
        pos: at({
          ...around,
          ...Object.fromEntries(MC.map((id, i) => [id, { ...slots[i], debuff: debuff('infestedMind'), part: 1 }])),
          ...Object.fromEntries(['m2', 'm3', 'm4', 'm5', 'r1', 'r2', 'r4', 'r6'].map((id) => [id, { ...closer(id), part: 2 }])),
          war: { ...SHOCK, part: 1, note: 'Shockwave' },
          r7: { x: 745, y: 535, part: 3, note: 'Off the puddles' },
          r8: { x: 665, y: 530, part: 3 },
        }),
        zones: [
          orange,
          { ...blueZone, label: undefined },
          ...early,
          ...tankPuddles,
          ...breathGround,
          mcZone,
          ...lateRot.map((z) => ({ ...z, part: 3 })),
          { id: 'wave', type: 'cone', ...SHOCK, r: 285, dir: 0, spread: 58, color: classColor('Warrior'), spell: 'shockwave', part: 1 },
        ],
      },
      {
        id: 'nowarrior',
        title: 'What if the Warrior is mind-controlled?',
        text:
          '{for:all} This time the {c:Warrior} is one of the marked people, so there\'s no {s:shockwave}.\n' +
          '{for:all} Any other **AoE stun** works: here a {c:Mage} uses {s:ringOfFrost}. {s:legSweep}, {s:chaosNova} and {s:shadowfury} are good too.',
        pos: at({
          ...around,
          ...inMark({ debuff: debuff('infestedMind'), part: 1 }),
          war: { ...MARK, debuff: debuff('infestedMind'), part: 1, note: 'Warrior is mind-controlled' },
          r4: { ...around.r4, part: 2, note: 'Mage: Ring of Frost' },
          r7: { x: 745, y: 535 },
          r8: { x: 665, y: 530 },
        }),
        zones: [
          orange,
          { ...blueZone, label: undefined },
          ...early,
          ...tankPuddles,
          ...breathGround,
          ...lateRot,
          mcZone,
          { id: 'frost', type: 'ellipse', ...MARK, rx: 66, ry: 66, color: '#7dd3fc', part: 2 },
        ],
      },
      {
        id: 'back',
        title: 'Spread again and repeat',
        text:
          '{for:all} Free again? Straight back to your spots, the next {s:rot} is coming.\n' +
          '{for:all} All of it happens **twice** before she falls asleep. By then there are around **15 puddles** ({s:infestedGround}).',
        pos: at({ r2: { x: 262, y: 268 } }),
        zones: [
          { ...spreadLine, part: 1 },
          orange,
          { ...blueZone, label: undefined },
          ...early,
          { ...healerPuddle, id: 'g6b', part: 2 },
          ...tankPuddles,
          ...breathGround,
          ...lateRot,
          ...later.map((z) => ({ ...z, part: 2 })),
        ],
      },
    ],
  },
  {
    id: 'sleep',
    name: 'Phase 2 · Heart of the Swarm',
    steps: [
      {
        id: 'collapse',
        title: 'She falls asleep: get off the paths',
        text:
          '{for:all} At 0 energy she falls asleep ({s:heartOfSwarm}) and **pulls every puddle in to her**. Don\'t stand between a puddle and the boss.',
        pos: at(OFF_PATH),
        zones: [...beforeSleep, ...PULL],
      },
      {
        id: 'absorb',
        title: 'The puddles slide in',
        text: '{for:all} They all slide to her and disappear. Let them pass, don\'t cross in front of one.',
        pos: at(OFF_PATH),
        zones: beforeSleep.map((z) => ({ ...z, x: BOSS.x, y: BOSS.y, rx: 8, ry: 8, label: undefined, spell: undefined, part: 1 })),
      },
      {
        id: 'bugs',
        title: 'Bugs all around the room',
        text:
          '{for:all} Bugs crawl out **all around the room**. You can\'t kill them.\n' +
          '{for:all} Several swell at once. The red circle is how far they reach (**8 yards**): get out before the countdown ends. Each one bursts **3 times**, so don\'t walk back in.',
        pos: at({ ...parts(WAVE_1, 2), ...bugs(1, 2) }),
        zones: [],
      },
      {
        id: 'example',
        title: 'In time, and too late',
        text: '{for:all} The next ones swell. One player leaves right away and is fine. The other finishes a cast first, starts too late and **gets hit**.',
        pos: at({ ...WAVE_2, ...examples, ...bugs(2, 1) }),
        zones: [],
      },
      {
        id: 'last',
        title: 'Keep moving until she wakes up',
        text: '{for:all} And again. Every hit adds {s:infested} stacks, so **survival comes first** and damage second. Use your defensives here.',
        pos: at({ ...WAVE_3, ...bugs(3, 1) }),
        zones: [],
      },
      {
        id: 'wake',
        title: 'She wakes up: back to the start',
        text:
          '{for:all} {r:tank} Pick her up and face her **down** again.\n' +
          '{for:all} Everyone else goes back to their spots and phase 1 starts over.',
        pos: at({ ...parts(home, 2), boss: {}, t1: { part: 1, note: 'Pick her up' }, t2: { part: 1 }, r8: { part: 2, note: 'Back to the line' } }),
        zones: [{ ...spreadLine, part: 2 }, orange, blueZone],
      },
    ],
  },
]

// The notes put orange "very close to the entrance", so the entrance is at the bottom of
// the drawing. On the in-game map (north up) it's the passage at the top right (the swirl on
// the left is a portal), so the map is turned to match.
const arena = { shape: 'ellipse', rx: 358, ry: 337, yard: 9, entrance: { x: 500, y: 696 }, map: { x: 475, y: 365, size: 1870, rot: 123 } }

export default normalizePlan({ v: 1, arena, tokens: tokens.map((t) => ({ count: 1, ...t })), phases })
