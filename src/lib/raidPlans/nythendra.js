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

// Rot puddles, stacked towards the edge like the purple ones in the drawing.
const rotR = [ground('g1', 780, 205, 38, { spell: 'infestedGround', label: 'Rot puddles' }), ground('g2', 720, 150, 38)]
const rotL = [ground('g3', 276, 140, 36)]
const puddles = [...rotR, ...rotL, ground('g6', 205, 212, 36, { role: 'healer' })]
const tankPuddles = [
  ground('v1', 420, 640, 26, { spell: 'infestedGround' }),
  ground('v2', 462, 652, 24),
  ground('v3', 438, 612, 22),
]
const breathGround = [ground('b1', 312, 180, 24), ground('b2', 284, 176, 24), ground('b3', 256, 186, 22)]
const lateRot = [ground('g4', 600, 645, 36), ground('g5', 672, 612, 36)]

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
const outside = { r7: { x: 672, y: 612, via: { x: 760, y: 500 } }, r8: { x: 600, y: 645, via: { x: 735, y: 610 } } }
const SHOCK = { x: 330, y: 478 }
const dodge = { count: 3 }

// Sleep phase: everyone keeps away from the puddles, wherever the clear floor is.
const SAFE = {
  t1: { x: 450, y: 520 }, t2: { x: 548, y: 520 }, war: { x: 385, y: 330 }, m1: { x: 420, y: 238 }, m2: { x: 470, y: 205 },
  m3: { x: 530, y: 208 }, m4: { x: 585, y: 240 }, m5: { x: 612, y: 312 }, h1: { x: 270, y: 390 }, h2: { x: 420, y: 90 },
  h3: { x: 585, y: 95 }, h4: { x: 750, y: 380 }, r1: { x: 250, y: 460 }, r2: { x: 265, y: 310 }, r3: { x: 345, y: 385 },
  r4: { x: 500, y: 70 }, r5: { x: 540, y: 140 }, r6: { x: 770, y: 280 }, r7: { x: 690, y: 320 }, r8: { x: 750, y: 460 },
}

// The same floor a moment later, after everyone dodged a little.
const DODGED = {
  ...SAFE,
  m1: { x: 432, y: 262 }, h2: { x: 445, y: 80 }, r2: { x: 240, y: 345 }, r3: { x: 355, y: 440 }, h3: { x: 560, y: 60 },
  r5: { x: 520, y: 150 }, r6: { x: 790, y: 340 }, r7: { x: 680, y: 380 }, t1: { x: 480, y: 500 }, t2: { x: 570, y: 480 },
  r8: { x: 770, y: 430 }, r1: { x: 230, y: 480 },
}
const swollen = (id, x, y, r, extra) => ({ id, type: 'ellipse', x, y, rx: r, ry: r, color: spellColor('heartOfSwarm'), ...extra })

// The right / wrong example. Every guide shows its own people: [who, does it right, does it
// wrong, tag]. Lines 2-5 bring the pair in; next step 1-4 is the right one, 5-8 the wrong one.
const PAIRS = [
  ['all,ranged', 'r2', 'r3', 'ranged'],
  ['melee', 'm1', 'm2', 'melee'],
  ['healer', 'h2', 'h1', 'healer'],
  ['tank', 't1', 't2', 'tank'],
]
const NEAR = { x: 335, y: 215 }
const CLOSE = { x: 262, y: 238 }
const name = (id) => tokens.find((t) => t.id === id).label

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
          '{r:tank} Hold the boss in the middle, facing **down**, and stand on {m:orange}. That side is close to the entrance.\n' +
          '{r:melee} Behind and beside the boss, in the top part of the room.\n' +
          '{r:ranged}{r:healer} Spread along the {m:green|green line}. Never come closer to the tanks than that line.\n' +
          'Type **/range 8** in /s. {s:bloodlust} on pull.',
        pos: at(),
        zones: [orange, blueZone, { ...spreadLine, part: 3 }],
      },
      {
        id: 'rot',
        title: 'Rot: walk it to the edge',
        text:
          'A few people get {s:rot} (the coloured circles). It hits everyone within 8 yards of them.\n' +
          '{r:melee} M4 has it: walk out to the **edge of the room**, away from people.\n' +
          '{r:ranged} R2 and R6 have it: step back to the edge behind you.\n' +
          '{only:healer}{r:healer} You can get it too. H1 has it: walk to the edge, then come back to heal.\n' +
          '{only:tank}{r:tank} Nothing changes for you: keep the boss still, facing down.\n' +
          '{for:melee,ranged,healer} When the timer ends it **bursts**. Make sure nobody is inside your 8 yards. Nobody near you? Then there\'s no rush: pick a good spot first.',
        pos: at({
          m4: { x: 720, y: 150, debuff: rot, part: 2, note: 'Rot: take it to the edge', blast: { r: 8, count: 3, part: 6 } },
          r6: { x: 780, y: 205, debuff: rot, part: 3, blast: { r: 8, count: 3, part: 6 } },
          r2: { x: 276, y: 140, debuff: rot, part: 3, note: 'Rot: away from everyone', blast: { r: 8, count: 3, part: 6 } },
          h1: { x: 205, y: 212, debuff: rot, part: 4, note: 'Rot: take it to the edge', blast: { r: 8, count: 3, part: 6 } },
        }),
        zones: [spreadLine, orange, blueZone],
      },
      {
        id: 'puddles',
        title: 'Rot is gone: stack the puddles',
        text:
          'It leaves {s:infestedGround} where you stood. Put puddles **against each other**, not in a row along the wall: it leaves more room for the sleep phase.\n' +
          '{r:melee} M4 walks straight back to the boss.\n' +
          '{r:ranged} R2 and R6 go back to the line.\n' +
          '{only:healer}{r:healer} H1 goes back to the line.',
        pos: at({
          m4: { part: 2, note: 'Back to the boss' },
          r2: { part: 3, note: 'Back to the line' },
          r6: { part: 3, note: 'Back to the line' },
          h1: { part: 4, note: 'Back to the line' },
        }),
        zones: [spreadLine, orange, blueZone, ...puddles],
      },
      {
        id: 'volatile',
        title: 'Volatile Rot: tank goes to dark blue',
        text:
          '{for:all} {r:tank} T1 gets {s:volatileRot} and runs to {m:blue|dark blue} at the bottom.\n' +
          '{only:tank}{r:tank} Use a cooldown for it, every time (for example {s:barkskin}, {s:ams} or {s:shieldWall}).\n' +
          '{r:tank} T2 keeps the boss facing down.\n' +
          '{for:melee,ranged,healer} Everyone else: stay where you are, away from the bottom. The farther you are, the less it hurts.',
        pos: at({
          t1: { x: 435, y: 624, debuff: debuff('volatileRot'), part: 1, note: 'Volatile Rot: drop it here' },
          t2: { x: 498, y: 412, part: 3, note: 'Holds the boss' },
        }),
        zones: [spreadLine, orange, blueZone, ...puddles],
      },
      {
        id: 'breath',
        title: 'Infested Breath: step out of the cone',
        text:
          '{r:tank} T1 has dropped the puddles and goes back to the boss.\n' +
          'She turns and aims {s:infestedBreath} at a **random player who isn\'t a tank**.\n' +
          '{r:melee} In the cone? Step sideways, out of it.\n' +
          '{r:ranged}{r:healer} In the cone? Out to the nearest side. If it isn\'t near you, stay on the line.\n' +
          'Every hit gives you {s:infested} stacks. That\'s also why nobody stands near the tanks: a breath there ruins the next step.',
        pos: at({
          boss: { dir: 217, part: 2 },
          t1: { part: 1, note: 'Back to the boss' },
          t2: { part: 1 },
          m1: { x: 437, y: 220, part: 3 },
          m2: { x: 476, y: 206, part: 3 },
          r2: { x: 262, y: 268, part: 4, note: 'Out of the breath' },
          r3: { x: 392, y: 118, part: 4 },
          h2: { x: 440, y: 150, part: 4 },
        }),
        zones: [
          spreadLine,
          orange,
          { ...blueZone, label: undefined },
          ...puddles,
          ...tankPuddles,
          { id: 'cone', type: 'cone', ...BOSS, r: 335, dir: 217, spread: 26, color: spellColor('infestedBreath'), spell: 'infestedBreath', part: 2 },
        ],
      },
      {
        id: 'stack',
        title: 'Mind control: marked people stack first',
        text:
          'The breath is over. Everyone at **10+** {s:infested} stacks (yellow here) gets mind-controlled in 2–3 seconds.\n' +
          '{for:all} **They go first:** all of them stack on one spot, right in front of the tanks on {m:orange}.\n' +
          '{for:melee,ranged,healer} Just got {s:rot}? **Don\'t stack.** Go near {m:blue|dark blue}: out of the way, but not far.\n' +
          '{r:melee} Not marked? Now move in and stand **around** them.\n' +
          '{r:ranged}{r:healer} Not marked? Come in and close the circle around them.\n' +
          '{r:tank} Stay on {m:orange}, boss facing down. If it\'s covered in puddles, stand on clean floor and they stack in front of you there.\n' +
          '{for:melee} The assigned {c:Warrior} lines up so one {s:shockwave} hits everyone marked with {s:infested}.',
        pos: at({
          ...around,
          ...inMark({ debuff: debuff('infested'), part: 2 }),
          h2: { ...slots[2], debuff: debuff('infested'), part: 2, note: '10+ stacks: stack here' },
          boss: { part: 1 },
          r7: { ...outside.r7, debuff: rot, part: 3 },
          r8: { ...outside.r8, debuff: rot, part: 3, note: 'Rot: don\'t stack' },
          war: { ...SHOCK, via: { x: 335, y: 370 }, part: 7, note: 'Lines up Shockwave' },
        }),
        zones: [orange, { ...blueZone, label: undefined }, ...puddles, ...tankPuddles, ...breathGround, { ...mcZone, part: 2 }],
      },
      {
        id: 'shockwave',
        title: 'Stun them, then break them gently',
        text:
          'The marked people are now mind-controlled ({s:infestedMind}, pink). If that\'s you: just before it lands, drop any passive armor you can (forms, stances).\n' +
          '{for:all} The {c:Warrior} stuns everyone with {s:infestedMind} at once: {s:shockwave}. 3 seconds is all we need.\n' +
          '{r:dps} Bring the pink ones down to **50%** and stop. No big burst on your own raiders.\n' +
          '{only:healer}{r:healer} The pink ones have to drop to 50% to break free, so look after everyone else first.\n' +
          '{only:tank}{r:tank} Keep the boss in place, facing down, until they\'re free.\n' +
          '{for:ranged} R7 and R8: your {s:rot} runs out down here. Then step off the puddles.',
        pos: at({
          ...around,
          ...Object.fromEntries(MC.map((id, i) => [id, { ...slots[i], debuff: debuff('infestedMind'), part: 3 }])),
          ...Object.fromEntries(['m2', 'm3', 'm4', 'm5', 'r1', 'r2', 'r4', 'r6'].map((id) => [id, { ...around[id], part: 3 }])),
          war: { ...SHOCK, part: 2, note: 'Shockwave' },
          r7: { x: 745, y: 535, part: 6, note: 'Off the puddles' },
          r8: { x: 672, y: 530, part: 6 },
        }),
        zones: [
          orange,
          { ...blueZone, label: undefined },
          ...puddles,
          ...tankPuddles,
          ...breathGround,
          mcZone,
          ...lateRot.map((z) => ({ ...z, part: 6 })),
          { id: 'wave', type: 'cone', ...SHOCK, r: 285, dir: 0, spread: 58, color: classColor('Warrior'), spell: 'shockwave', part: 2 },
        ],
      },
      {
        id: 'nowarrior',
        title: 'What if the Warrior is mind-controlled?',
        text:
          'Same moment, but this time the {c:Warrior} is one of the marked people, so there\'s no {s:shockwave}.\n' +
          '{for:all} Any other **AoE stun or CC** works. Here a {c:Mage} puts {s:ringOfFrost} on everyone with {s:infestedMind}.\n' +
          'Also good: {s:legSweep}, {s:chaosNova}, {s:shadowfury}. Have one ready if your class has it.\n' +
          '{r:dps} Then the same as before: down to **50%** and stop.',
        pos: at({
          ...around,
          ...Object.fromEntries(MC.map((id, i) => [id, { ...slots[i], debuff: debuff('infestedMind'), part: 4 }])),
          ...Object.fromEntries(['m2', 'm3', 'm4', 'm5', 'r1', 'r2', 'r6'].map((id) => [id, { ...around[id], part: 4 }])),
          war: { ...MARK, debuff: debuff('infestedMind'), part: 1, note: 'Warrior is mind-controlled' },
          r4: { ...around.r4, part: 2, note: 'Mage: Ring of Frost' },
          r7: { x: 745, y: 535 },
          r8: { x: 672, y: 530 },
        }),
        zones: [
          orange,
          { ...blueZone, label: undefined },
          ...puddles,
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
          'The next {s:rot} is coming, so spread out at once.\n' +
          '{r:melee} Back around the boss.\n' +
          '{r:ranged}{r:healer} Back to the {m:green|green line}.\n' +
          '{r:tank} Stay on {m:orange}, boss facing down.\n' +
          'There are **2 breaths** before each sleep phase, so you do the breath, the stack and the stun twice.',
        pos: at({ r2: { x: 262, y: 268 } }),
        zones: [{ ...spreadLine, part: 3 }, orange, { ...blueZone, label: undefined }, ...puddles, ...tankPuddles, ...breathGround, ...lateRot],
      },
    ],
  },
  {
    id: 'sleep',
    name: 'Phase 2 · Heart of the Swarm',
    steps: [
      {
        id: 'collapse',
        title: 'She falls asleep: get off the puddles',
        text:
          'At 0 energy she collapses ({s:heartOfSwarm}) and the insects in the puddles start to swell. **Get to clear floor.** This is where well-stacked puddles pay off.\n' +
          '{r:melee} Spread around her, away from every puddle.\n' +
          '{r:ranged}{r:healer} Find clear floor further out.\n' +
          '{r:tank} You too: move off to clear floor.\n' +
          'Use your defensives here; you don\'t need them for anything else.',
        pos: at({ ...SAFE, r3: { ...SAFE.r3, note: 'Off the puddles' }, r6: { ...SAFE.r6, note: 'Clear floor' } }),
        zones: [...puddles, ...tankPuddles, ...breathGround, ...lateRot],
      },
      {
        id: 'dodge',
        title: 'Dodge the bursts',
        text:
          'An insect that is about to burst swells up. The **red circle** is how far it reaches.\n' +
          '{r:melee} Move to the nearest clear spot.\n' +
          '{r:ranged}{r:healer} Keep out of the red, and keep moving.\n' +
          '{r:tank} Same for you.\n' +
          'Then they **burst**. Nobody inside means nobody gets hit.',
        pos: at({ ...DODGED, r3: { ...DODGED.r3, note: 'Away from the red' } }),
        zones: [
          ...puddles,
          ...tankPuddles,
          ...breathGround,
          ...lateRot,
          swollen('burst0', 748, 178, 92, { blast: { ...dodge, part: 5 } }),
          swollen('burst1', 284, 176, 88, { blast: { ...dodge, part: 5 } }),
          swollen('burst2', 438, 625, 88, { blast: { ...dodge, part: 5 } }),
          swollen('burst3', 636, 628, 88, { blast: { ...dodge, part: 5 } }),
        ],
      },
      {
        id: 'close',
        title: 'Example: a bug swells next to you',
        text:
          'Another insect starts to swell.\n' +
          PAIRS.map(([who, good, bad, tag]) => `{only:${who}}{r:${tag}} ${name(good)} and ${name(bad)} are standing too close to it. What now?`).join('\n'),
        pos: at({
          ...DODGED,
          ...Object.fromEntries(PAIRS.flatMap(([, good, bad], i) => [[good, { ...NEAR, part: i + 2 }], [bad, { ...CLOSE, part: i + 2 }]])),
        }),
        zones: [...puddles, ...tankPuddles, ...breathGround, ...lateRot, swollen('bug', 284, 176, 88)],
      },
      {
        id: 'example',
        title: 'Example: right and wrong',
        text: [
          ...PAIRS.map(([who, good, , tag]) => `{only:${who}}{r:${tag}} **Right:** ${name(good)} sees it swell and leaves the red circle right away.`),
          ...PAIRS.map(([who, , bad, tag]) => `{only:${who}}{r:${tag}} **Wrong:** ${name(bad)} stays to finish a cast or a hit, and gets caught in the burst.`),
          'Every hit adds {s:infested} stacks. **Survival is priority #1**, damage comes second.',
        ].join('\n'),
        pos: at({
          ...DODGED,
          ...Object.fromEntries(
            PAIRS.flatMap(([, good, bad], i) => [
              [good, { x: 372, y: 288, part: i + 1, mark: 'good', note: 'Out in time' }],
              [bad, { ...CLOSE, part: i + 5, mark: 'bad', note: 'Too close!' }],
            ]),
          ),
        }),
        zones: [...puddles, ...tankPuddles, ...breathGround, ...lateRot, swollen('bug', 284, 176, 88, { blast: { count: 3, part: 5 } })],
      },
      {
        id: 'wake',
        title: 'She wakes up: back to the start',
        text:
          '{r:tank} Pick her up and face her **down** again.\n' +
          '{r:melee} Back around the boss.\n' +
          '{r:ranged}{r:healer} Back to the {m:green|green line}.\n' +
          'Phase 1 starts over, with less clean floor each time.',
        pos: at({ t1: { note: 'Pick her up' }, r8: { note: 'Back to the line' } }),
        zones: [{ ...spreadLine, part: 3 }, orange, blueZone, ...puddles, ...tankPuddles, ...breathGround, ...lateRot],
      },
    ],
  },
]

// The notes put orange "very close to the entrance", so the entrance is at the bottom of
// the drawing. On the in-game map (north up) it's the passage at the top right (the swirl on
// the left is a portal), so the map is turned to match.
const arena = { shape: 'ellipse', rx: 358, ry: 337, yard: 9, entrance: { x: 500, y: 696 }, map: { x: 475, y: 365, size: 1870, rot: 123 } }

export default normalizePlan({ v: 1, arena, tokens: tokens.map((t) => ({ count: 1, ...t })), phases })
