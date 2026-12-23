import { useEffect, useMemo, useRef, useState } from 'react'
import RaidStage from './RaidStage.jsx'
import { LEGION_CLASSES } from '../lib/classes.js'
import { SPELLS, drawingUrl, guideSpells, hasMap } from '../lib/raidGuides.js'
import {
  BLAST,
  DEFAULT_MAP,
  FX,
  KINDS,
  MOMENT,
  MIN_PATH,
  STAGE_H,
  STAGE_W,
  SWATCHES,
  blastsAt,
  clockAt,
  clamp,
  cluster,
  edit,
  flatSteps,
  focusOf,
  isRaider,
  frameAt,
  lineText,
  lines,
  litZones,
  newId,
  normalizePlan,
  partCount,
  partOf,
  partTime,
  startOf,
  pathsBetween,
  planFor,
  quad,
  setText,
  spellColor,
} from '../lib/raidPlans/model.js'
import { createSwarm, swarmConfig } from '../lib/raidPlans/swarm.js'
import { readDraft, savePlan, shippedPlan, writeDraft } from '../lib/raidPlans/index.js'

const ZONES = {
  ellipse: { label: 'Circle', make: () => ({ rx: 60, ry: 60, rot: 0 }) },
  rect: { label: 'Box', make: () => ({ rx: 90, ry: 40, rot: 0 }) },
  cone: { label: 'Cone', make: () => ({ r: 220, dir: 90, spread: 45 }) },
  line: { label: 'Line', make: () => ({ arrow: false }) },
  arrow: { label: 'Arrow', make: () => ({ arrow: true }) },
}
// Guide markup down to plain words, for the line picker.
const plain = (l) => l.replace(/^\s*\{(for|only):([a-z, ]+)\}/, '').replace(/\{r:\w+\}\s*/g, '').replace(/\{(\w+):([^}|]+)(?:\|([^}]+))?\}/g, (_, t, k, name) => (t === 's' ? SPELLS[k]?.name || k : name || k)).replace(/\*\*/g, '')
const audienceNote = (l) => {
  const m = l.match(/^\s*\{(for|only):([a-z, ]+)\}/)
  return m && <em className="muted">({m[1] === 'only' ? 'only ' : ''}{m[2].replace(/\s*,\s*/g, ', ')}) </em>
}
const deg = (dy, dx) => (Math.atan2(dy, dx) * 180) / Math.PI
const inside = (p) => ({ x: clamp(p.x, 0, STAGE_W), y: clamp(p.y, 0, STAGE_H) })

function shiftZone(z, dx, dy) {
  if (z.type === 'line') z.pts = z.pts.map((p) => inside({ x: p.x + dx, y: p.y + dy }))
  else Object.assign(z, inside({ x: z.x + dx, y: z.y + dy }))
}
function shiftToken(p, dx, dy) {
  Object.assign(p, inside({ x: p.x + dx, y: p.y + dy }))
}

function Color({ value, onChange }) {
  return (
    <div className="rp-swatches">
      {SWATCHES.map((c) => (
        <button key={c} type="button" className={c === value ? 'on' : ''} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => onChange(c)} />
      ))}
      <input type="color" value={value} aria-label="Custom colour" onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function SpellSelect({ spells, value, none, onChange }) {
  const list = value && SPELLS[value] && !spells.includes(value) ? [...spells, value] : spells
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {list.map((k) => (
        <option key={k} value={k}>
          {SPELLS[k].name}
        </option>
      ))}
    </select>
  )
}

const exampleIn = (ex) => ex.in.map((r) => (r === 'all' ? 'everyone' : KINDS[r].label.toLowerCase())).join(' and ') + ' guide'

export default function RaidPlanEditor({ guide, initial, isSaved, loadError, renderText, onSaved, onClose, fullButton }) {
  const slug = guide.slug
  const [start] = useState(() => {
    const draft = readDraft(slug)
    const differs = draft && JSON.stringify(draft) !== JSON.stringify(initial)
    return { plan: differs ? draft : initial, restored: !!differs }
  })
  const [saved, setSaved] = useState(initial)
  const [hist, setHist] = useState({ past: [], now: start.plan, future: [] })
  const [live, setLive] = useState(null) // the plan mid-drag, before it becomes one undo step
  const [idx, setIdx] = useState(0)
  const [sel, setSel] = useState(() => new Set())
  const [marquee, setMarquee] = useState(null)
  const [ghost, setGhost] = useState(null)
  const [under, setUnder] = useState('')
  const [showPaths, setShowPaths] = useState(true)
  const [msg, setMsg] = useState(start.restored ? { text: 'Your unsaved changes from last time are back.' } : null)
  const [busy, setBusy] = useState(false)
  const svg = useRef(null)
  const root = useRef(null)
  const textRef = useRef(null)

  const plan = live || hist.now
  const steps = useMemo(() => flatSteps(plan), [plan])
  const at = Math.min(idx, steps.length - 1)
  const { step, phase, pi, si } = steps[at]
  const prev = at > 0 ? steps[at - 1].step : null
  const spells = useMemo(() => guideSpells(guide), [guide])
  const dirty = useMemo(() => JSON.stringify(hist.now) !== JSON.stringify(saved), [hist.now, saved])

  // `run` names a stream of small changes (typing in one box, moving one slider); changes of
  // the same run less than a second apart are a single undo step.
  const lastRun = useRef({ run: null, time: 0 })
  const commit = (next, run = null) => {
    const now = Date.now()
    const merge = run && run === lastRun.current.run && now - lastRun.current.time < 1000
    lastRun.current = { run, time: now }
    setLive(null)
    setHist((h) => ({ past: merge ? h.past : [...h.past.slice(-99), h.now], now: next, future: [] }))
  }
  // fn(plan, steps, currentStep) mutates a copy.
  const change = (fn, run) => commit(edit(hist.now, (p, s) => fn(p, s, s[at])), run && `${run}:${at}:${[...sel]}`)
  const undo = () => {
    lastRun.current.run = null
    setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1), future: [h.now, ...h.future] } : h))
  }
  const redo = () => setHist((h) => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1) } : h))

  useEffect(() => {
    writeDraft(slug, dirty ? hist.now : null)
  }, [slug, dirty, hist.now])
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Only what's on this step can be selected (undo or a step change may have removed it).
  const selTokens = plan.tokens.filter((t) => sel.has(t.id) && step.pos[t.id])
  const selZones = step.zones.filter((z) => sel.has(z.id))
  const count = selTokens.length + selZones.length
  const oneToken = count === 1 ? selTokens[0] : null
  const oneZone = count === 1 ? selZones[0] : null

  const goStep = (n) => setIdx(clamp(n, 0, steps.length - 1))

  // ───────────── pointer work ─────────────
  const toStage = (e) => {
    const m = svg.current.getScreenCTM().inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return { x: p.x, y: p.y }
  }
  // Follows the pointer until it's released; Escape or a cancelled touch drops the change.
  const track = (e, onMove, onEnd) => {
    const id = e.pointerId
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
    }
    const move = (ev) => ev.pointerId === id && onMove(ev)
    const up = (ev) => {
      if (ev.pointerId !== id) return
      stop()
      onEnd(ev)
    }
    const cancel = () => {
      stop()
      onEnd(null)
    }
    const key = (ev) => {
      if (ev.key !== 'Escape') return
      ev.stopPropagation()
      cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
  }
  // A drag that edits the plan: fn(currentStep, dx, dy, point) always starts from the
  // plan as it was at pointer-down, and the whole drag is a single undo step.
  const dragEdit = (e, fn) => {
    const base = hist.now
    const p0 = toStage(e)
    let next = null
    track(
      e,
      (ev) => {
        const p = toStage(ev)
        if (!next && Math.hypot(p.x - p0.x, p.y - p0.y) < 3) return
        next = edit(base, (d, s) => fn(s[at], p.x - p0.x, p.y - p0.y, p, d))
        setLive(next)
      },
      (ev) => {
        if (ev && next) commit(next)
        else setLive(null)
      },
    )
  }

  const onStageDown = (e) => {
    if (e.button !== 0 || live) return
    setPreview(null)
    e.preventDefault() // no text selection or native image drag
    root.current.focus({ preventScroll: true })
    if (e.target.closest('[data-entrance]')) {
      setSel(new Set())
      dragEdit(e, (_, __, ___, q, d) => (d.arena.entrance = inside(q)))
      return
    }
    const hit = e.target.closest('[data-token], [data-zone]')
    const id = hit?.dataset.token || hit?.dataset.zone
    const add = e.shiftKey || e.ctrlKey || e.metaKey
    if (id) {
      if (add && sel.has(id)) {
        setSel(new Set([...sel].filter((x) => x !== id)))
        return
      }
      const ids = add ? new Set([...sel, id]) : sel.has(id) ? sel : new Set([id])
      setSel(ids)
      dragEdit(e, (s, dx, dy) => {
        for (const k of ids) if (s.pos[k]) shiftToken(s.pos[k], dx, dy)
        for (const z of s.zones) if (ids.has(z.id)) shiftZone(z, dx, dy)
      })
      return
    }
    // Empty floor: draw a box around circles to select them.
    const p0 = toStage(e)
    const keep = add ? [...sel] : []
    if (!add) setSel(new Set())
    track(
      e,
      (ev) => {
        const p = toStage(ev)
        const b = { x: Math.min(p.x, p0.x), y: Math.min(p.y, p0.y), w: Math.abs(p.x - p0.x), h: Math.abs(p.y - p0.y) }
        setMarquee(b)
        const within = Object.entries(step.pos).filter(([, q]) => q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h)
        setSel(new Set([...keep, ...within.map(([k]) => k)]))
      },
      () => setMarquee(null),
    )
  }

  // ───────────── adding ─────────────
  const addToken = (kind, p) => {
    const id = newId('t')
    change((d, s) => {
      const k = KINDS[kind]
      const n = d.tokens.filter((t) => t.kind === kind).length + 1
      d.tokens.push({ id, kind, label: kind === 'boss' ? guide.name : `${k.short}${n}`.slice(0, 3), count: 1, size: k.size })
      // A raider is there for the whole fight; an add or a second boss appears from here on.
      const from = isRaider(kind) ? 0 : at
      s.slice(from).forEach((st) => (st.pos[id] = { ...inside(p), ...(kind === 'boss' ? { dir: 90 } : {}) }))
    })
    setSel(new Set([id]))
  }
  const addZone = (tool, p) => {
    const id = newId('z')
    const type = tool === 'arrow' ? 'line' : tool
    const z = { id, type, color: tool === 'arrow' ? '#f8fafc' : SWATCHES[0], ...ZONES[tool].make() }
    if (type === 'line') z.pts = [inside({ x: p.x - 90, y: p.y }), inside(p), inside({ x: p.x + 90, y: p.y })]
    else Object.assign(z, inside(p))
    change((_, __, s) => s.zones.push(z))
    setSel(new Set([id]))
  }
  // Palette items: drag one onto the arena, or just click to put it in the middle.
  const paletteProps = (add, name, color) => ({
    type: 'button',
    onPointerDown: (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      const from = { x: e.clientX, y: e.clientY }
      let moved = false
      track(
        e,
        (ev) => {
          moved ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 5
          if (moved) setGhost({ x: ev.clientX, y: ev.clientY, name, color })
        },
        (ev) => {
          setGhost(null)
          if (!ev) return
          const r = svg.current.getBoundingClientRect()
          const over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom
          if (!moved) add({ x: STAGE_W / 2, y: STAGE_H / 2 + 120 })
          else if (over) add(toStage(ev))
        },
      )
    },
    // Keyboard only: pointer clicks are handled above.
    onClick: (e) => e.detail === 0 && add({ x: STAGE_W / 2, y: STAGE_H / 2 + 120 }),
  })

  // ───────────── selection actions ─────────────
  const remove = (scope) => {
    change((d, s) => {
      const list = scope === 'here' ? [s[at]] : scope === 'later' ? s.slice(at) : s
      for (const st of list) {
        for (const id of sel) delete st.pos[id]
        st.zones = st.zones.filter((z) => !sel.has(z.id))
      }
      // A circle that is on no step any more is gone for good.
      d.tokens = d.tokens.filter((t) => !sel.has(t.id) || s.some((st) => st.pos[t.id]))
    })
    setSel(new Set())
  }
  const copyToLater = () =>
    change((_, s, cur) => {
      for (const st of s.slice(at + 1)) {
        for (const t of selTokens) {
          const { x, y, dir } = cur.pos[t.id]
          const keep = { ...st.pos[t.id] }
          delete keep.via
          delete keep.dir
          st.pos[t.id] = { ...keep, x, y, ...(dir != null ? { dir } : {}) }
        }
        for (const z of selZones) {
          const k = st.zones.findIndex((o) => o.id === z.id)
          if (k >= 0) st.zones[k] = structuredClone(z)
          else st.zones.push(structuredClone(z))
        }
      }
    })
  const duplicate = () => {
    if (!count) return
    const ids = new Set()
    change((d, s, cur) => {
      for (const t of selTokens) {
        const id = newId('t')
        ids.add(id)
        const n = d.tokens.filter((o) => o.kind === t.kind).length + 1
        const label = /^[A-Z]\d+$/.test(t.label) ? `${KINDS[t.kind].short}${n}`.slice(0, 3) : t.label
        d.tokens.push({ ...t, id, label })
        for (const st of s) {
          if (!st.pos[t.id]) continue
          st.pos[id] = structuredClone(st.pos[t.id])
          shiftToken(st.pos[id], 30, 30)
        }
      }
      for (const z of selZones) {
        const c = { ...structuredClone(z), id: newId('z') }
        shiftZone(c, 30, 30)
        ids.add(c.id)
        cur.zones.push(c)
      }
    })
    setSel(ids)
  }
  const stackSelected = () =>
    change((_, __, s) => {
      const pts = selTokens.map((t) => s.pos[t.id])
      const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length
      const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length
      const size = Math.max(...selTokens.map((t) => t.size))
      cluster(cx, cy, pts.length, size * 1.9).forEach((p, i) => Object.assign(pts[i], p))
    })
  const splitGroup = (t) => {
    const ids = Array.from({ length: t.count }, () => newId('t'))
    change((d, s) => {
      const base = d.tokens.filter((o) => o.kind === t.kind && o.id !== t.id).length
      const k = d.tokens.findIndex((o) => o.id === t.id)
      d.tokens.splice(k, 1, ...ids.map((id, i) => ({ ...t, id, count: 1, label: `${KINDS[t.kind].short}${base + i + 1}`.slice(0, 3), size: KINDS[t.kind].size })))
      for (const st of s) {
        const p = st.pos[t.id]
        if (!p) continue
        delete st.pos[t.id]
        cluster(p.x, p.y, ids.length, KINDS[t.kind].size * 1.9).forEach((q, i) => (st.pos[ids[i]] = { ...q, ...(p.part ? { part: p.part } : {}), ...(p.debuff ? { debuff: { ...p.debuff } } : {}) }))
      }
    })
    setSel(new Set(ids))
  }
  const setDebuff = (patch) =>
    change((_, __, s) => {
      for (const t of selTokens) {
        if (patch) s.pos[t.id].debuff = { ...s.pos[t.id].debuff, ...patch }
        else delete s.pos[t.id].debuff
      }
    })
  const setToken = (patch) => change((d) => Object.assign(d.tokens.find((t) => t.id === oneToken.id), patch), `token-${Object.keys(patch)}`)
  const setZone = (patch) => change((_, __, s) => Object.assign(s.zones.find((z) => z.id === oneZone.id), patch), `zone-${Object.keys(patch)}`)
  const setStep = (patch) =>
    change((_, __, s) => {
      if ('text' in patch) setText(s, patch.text)
      else Object.assign(s, patch)
    }, `step-${Object.keys(patch)}`)
  // Circles, and round zones, can count down and explode.
  const blastable = [...selTokens.map((t) => step.pos[t.id]), ...selZones.filter((z) => z.type === 'ellipse')]
  const blast = blastable.find((o) => o.blast)?.blast
  const setBlast = (patch) =>
    change((_, __, s) => {
      for (const o of [...selTokens.map((t) => s.pos[t.id]), ...s.zones.filter((z) => sel.has(z.id))]) {
        if (patch) o.blast = { ...BLAST, ...o.blast, ...patch }
        else delete o.blast
      }
    }, patch && `blast-${Object.keys(patch)}`)
  const setPart = (n) =>
    change((_, __, s) => {
      for (const o of [...selTokens.map((t) => s.pos[t.id]), ...s.zones.filter((z) => sel.has(z.id))]) {
        if (n) o.part = n
        else delete o.part
      }
    })

  // ───────────── steps and phases ─────────────
  const addStep = () => {
    change((d, _, cur) => {
      const copy = { ...structuredClone(cur), id: newId('s'), title: '', text: '' }
      for (const p of Object.values(copy.pos)) {
        for (const k of MOMENT) delete p[k]
      }
      for (const z of copy.zones) {
        delete z.part
        delete z.blast
      }
      d.phases[pi].steps.splice(si + 1, 0, copy)
    })
    setIdx(at + 1)
  }
  const removeStep = () => {
    if (steps.length < 2) return
    change((d) => {
      d.phases[pi].steps.splice(si, 1)
      if (!d.phases[pi].steps.length) d.phases.splice(pi, 1)
    })
    setIdx(Math.max(0, at - 1))
  }
  const moveStep = (by) => {
    change((d) => {
      const list = d.phases[pi].steps
      const [s] = list.splice(si, 1)
      list.splice(si + by, 0, s)
    })
    setIdx(at + by)
  }
  const addPhase = () => {
    const lastOfPhase = at + (phase.steps.length - 1 - si)
    change((d) => {
      const copy = { ...structuredClone(d.phases[pi].steps.at(-1)), id: newId('s'), title: '', text: '' }
      for (const p of Object.values(copy.pos)) {
        for (const k of MOMENT) delete p[k]
      }
      for (const z of copy.zones) {
        delete z.part
        delete z.blast
      }
      d.phases.splice(pi + 1, 0, { id: newId('p'), name: `Phase ${d.phases.length + 1}`, steps: [copy] })
    })
    setIdx(lastOfPhase + 1)
  }

  const save = async () => {
    if (loadError && !window.confirm(`The saved plan couldn't be read (${loadError}). Saving replaces whatever is there. Save anyway?`)) return
    const next = normalizePlan(hist.now)
    setBusy(true)
    setMsg(null)
    try {
      await savePlan(slug, next)
      setSaved(hist.now)
      onSaved(next)
      setMsg({ text: 'Saved. Everyone sees this version now.', ok: true })
    } catch (e) {
      setMsg({ text: `Not saved: ${e.message} Your changes are kept in this browser.`, bad: true })
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (e) => {
    if (e.target.closest('input, textarea, select')) return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]
    if (mod && k === 'z') (e.shiftKey ? redo : undo)()
    else if (mod && k === 'y') redo()
    else if (mod && k === 'd') duplicate()
    else if (mod && k === 'a') setSel(new Set(Object.keys(step.pos)))
    else if (mod) return
    else if ((k === 'delete' || k === 'backspace') && count) remove('here')
    else if (k === 'escape') {
      if (!sel.size) return // nothing to deselect: let full screen close
      setSel(new Set())
    }
    else if (nudge && count) {
      const by = e.shiftKey ? 10 : 2
      change((_, __, s) => {
        for (const id of sel) if (s.pos[id]) shiftToken(s.pos[id], nudge[0] * by, nudge[1] * by)
        for (const z of s.zones) if (sel.has(z.id)) shiftZone(z, nudge[0] * by, nudge[1] * by)
      })
    } else if (k === 'pageup') goStep(at - 1)
    else if (k === 'pagedown') goStep(at + 1)
    else return
    e.preventDefault()
  }

  // ───────────── handles for the single selected thing ─────────────
  const Handle = (key, x, y, fn, title, extra) => (
    <circle
      key={key}
      className="rp-handle"
      data-handle={key}
      cx={clamp(x, 4, STAGE_W - 4)}
      cy={clamp(y, 4, STAGE_H - 4)}
      r="7"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        e.preventDefault()
        dragEdit(e, fn)
      }}
      {...extra}
    >
      <title>{title}</title>
    </circle>
  )
  const handles = []
  if (oneToken) {
    const p = step.pos[oneToken.id]
    const id = oneToken.id
    if (p.dir != null) {
      const r = oneToken.size + 34
      const a = (p.dir * Math.PI) / 180
      handles.push(
        Handle('dir', p.x + r * Math.cos(a), p.y + r * Math.sin(a), (s, _, __, q) => (s.pos[id].dir = deg(q.y - s.pos[id].y, q.x - s.pos[id].x)), 'Drag to turn'),
      )
    }
    if (p.ex)
      handles.push(
        Handle('ex', p.ex.x, p.ex.y, (s, _, __, q) => Object.assign(s.pos[id].ex, inside(q)), `Where they go as the example (${exampleIn(p.ex)})`, { 'data-kind': 'ex' }),
      )
    const a = prev?.pos[id]
    if (showPaths && a && Math.hypot(a.x - p.x, a.y - p.y) > MIN_PATH) {
      const m = quad(a, p.via, p, 0.5)
      handles.push(
        Handle(
          'via',
          m.x,
          m.y,
          (s, _, __, q) => {
            const b = s.pos[id]
            b.via = inside({ x: 2 * q.x - (a.x + b.x) / 2, y: 2 * q.y - (a.y + b.y) / 2 })
          },
          'Drag to bend the path, double-click to straighten',
          { onDoubleClick: () => change((_, __, s) => delete s.pos[id].via), 'data-kind': 'via' },
        ),
      )
    }
  }
  if (oneZone) {
    const z = oneZone
    const find = (s) => s.zones.find((o) => o.id === z.id)
    if (z.type === 'line')
      z.pts.forEach((p, i) =>
        handles.push(
          Handle(`pt${i}`, p.x, p.y, (s, _, __, q) => (find(s).pts[i] = inside(q)), 'Drag to bend, double-click to remove', {
            onDoubleClick: () => z.pts.length > 2 && change((_, __, s) => find(s).pts.splice(i, 1)),
          }),
        ),
      )
    else if (z.type === 'cone') {
      const tip = (d, r) => [z.x + r * Math.cos((d * Math.PI) / 180), z.y + r * Math.sin((d * Math.PI) / 180)]
      handles.push(
        Handle('tip', ...tip(z.dir, z.r), (s, _, __, q) => {
          Object.assign(find(s), { dir: deg(q.y - z.y, q.x - z.x), r: Math.max(20, Math.hypot(q.x - z.x, q.y - z.y)) })
        }, 'Drag to aim and set the length'),
        Handle('spread', ...tip(z.dir + z.spread / 2, z.r * 0.7), (s, _, __, q) => {
          const off = Math.abs(((((deg(q.y - z.y, q.x - z.x) - z.dir) % 360) + 540) % 360) - 180)
          find(s).spread = clamp(off * 2, 5, 340)
        }, 'Drag to widen'),
      )
    } else {
      const a = (z.rot * Math.PI) / 180
      handles.push(
        Handle('rx', z.x + z.rx * Math.cos(a), z.y + z.rx * Math.sin(a), (s, _, __, q) => {
          const d = Math.max(6, Math.hypot(q.x - z.x, q.y - z.y))
          // A round circle stays round; an oval or a box turns with this handle.
          if (z.type === 'ellipse' && z.rx === z.ry) Object.assign(find(s), { rx: d, ry: d })
          else Object.assign(find(s), { rx: d, rot: deg(q.y - z.y, q.x - z.x) })
        }, 'Drag to resize'),
        Handle('ry', z.x - z.ry * Math.sin(a), z.y + z.ry * Math.cos(a), (s, _, __, q) => {
          find(s).ry = Math.max(6, Math.abs(-(q.x - z.x) * Math.sin(a) + (q.y - z.y) * Math.cos(a)))
        }, 'Drag to squash or stretch'),
      )
    }
  }

  // Preview: play this step the way one of the guides shows it.
  const [preview, setPreview] = useState(null) // { part, ms }
  const [as, setAs] = useState('')
  useEffect(() => {
    setPreview(null)
  }, [at, plan, as])
  const played = useMemo(() => planFor(plan, as || null), [plan, as])
  const pStep = flatSteps(played)[at].step
  const pPrev = at > 0 ? flatSteps(played)[at - 1].step : startOf(played)
  const playing = !!preview
  useEffect(() => {
    if (!playing) return
    let raf
    const times = Array.from({ length: partCount(pStep) }, (_, i) => partTime(played, pPrev, pStep, i + 1).total + 800)
    const sim = pStep.swarm && createSwarm(played, pPrev, pStep)
    // Not the first live step in a row: it has been going for a while.
    if (sim && pPrev?.swarm) sim.run(5000, swarmConfig(pStep, 1, as || null))
    const t0 = performance.now()
    let last = t0
    const tick = (now) => {
      let ms = Math.max(0, now - t0)
      let i = 0
      while (i < times.length && ms >= times[i]) ms -= times[i++]
      if (i === times.length) return setPreview(null)
      sim?.run(clamp(now - last, 0, 50), swarmConfig(pStep, i + 1, as || null))
      last = now
      // Not if it was stopped since the last frame.
      const view = sim?.view()
      const part = i + 1
      setPreview((p) => p && { part, ms, live: view })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, played, pStep, pPrev, as])

  const now = preview?.live
  const drawn = preview ? frameAt(played, pPrev, pStep, preview.part, clockAt(played, pPrev, pStep, preview.part, preview.ms)) : frameAt(plan, null, step)
  const frame = now ? { ...drawn, tokens: now.tokens } : drawn
  const moving = now ? now.paths : preview ? pathsBetween(played, pPrev, pStep, preview.part).filter((p) => !p.a.enter) : pathsBetween(plan, prev, step)
  // While editing, the reach of a selected circle's explosion shows as a ring.
  const reach = {
    hit: new Set(),
    blasts: selTokens
      .filter((t) => step.pos[t.id].blast)
      .map((t) => {
        const { x, y, blast, debuff } = step.pos[t.id]
        const r = blast.r * plan.arena.yard
        return { id: t.id, x, y, rx: r, ry: r, rot: 0, top: 0, color: debuff?.color || SWATCHES[0], count: 0, yards: blast.r, left: 0, boom: 0 }
      }),
  }
  const walkers = new Set(moving.map((p) => p.token.id))
  const parts = new Map(plan.tokens.filter((t) => step.pos[t.id] && (walkers.has(t.id) || step.pos[t.id].part)).map((t) => [t.id, partOf(step, t)]))
  const picked = [...new Set([...selTokens.map((t) => step.pos[t.id].part || 0), ...selZones.map((z) => z.part || 0)])]
  const autoParts = [...new Set(selTokens.map((t) => partOf({ ...step, pos: {} }, t)))]
  const debuffs = selTokens.map((t) => step.pos[t.id].debuff).filter(Boolean)
  const insertSpell = (k) => {
    const el = textRef.current
    const s = el.selectionStart ?? step.text.length
    setStep({ text: `${step.text.slice(0, s)}{s:${k}}${step.text.slice(el.selectionEnd ?? s)}` })
  }

  return (
    <div className="rp-editor" ref={root} tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="rg-figure-head">
        <h3>Editing: {guide.name}</h3>
        <div className="rg-figure-tools">
          <span className="rp-status">{dirty ? 'Unsaved changes' : isSaved || saved !== initial ? 'Saved' : shippedPlan(slug) ? 'Built-in plan' : 'New plan'}</span>
          <button type="button" className="rp-btn" onClick={undo} disabled={!hist.past.length} title="Ctrl+Z">
            Undo
          </button>
          <button type="button" className="rp-btn" onClick={redo} disabled={!hist.future.length} title="Ctrl+Y">
            Redo
          </button>
          <button type="button" className="rp-btn primary" onClick={save} disabled={busy || !dirty}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="rp-btn" onClick={onClose}>
            Close
          </button>
          {fullButton}
        </div>
      </div>
      {msg && (
        <p className={`rp-note ${msg.bad ? 'warn' : msg.ok ? 'ok' : ''}`} role="status">
          {msg.text}{' '}
          {start.restored && dirty && !msg.bad && !msg.ok && (
            <button
              type="button"
              className="rp-link"
              onClick={() => {
                commit(saved)
                setMsg(null)
              }}
            >
              Throw them away
            </button>
          )}
        </p>
      )}

      <div className="rp-phases">
        {plan.phases.map((p, n) => (
          <div key={p.id} className={`rp-phase ${n === pi ? 'on' : ''}`}>
            <span className="rp-phase-name">{p.name || 'Unnamed phase'}</span>
            <div className="rp-dots">
              {steps.map((s, k) =>
                s.pi !== n ? null : (
                  <button key={s.step.id} type="button" className={`rp-dot ${k === at ? 'on' : ''}`} title={s.step.title} aria-label={`Step ${k + 1}`} onClick={() => goStep(k)}>
                    {k + 1}
                  </button>
                ),
              )}
              {n === pi && (
                <button type="button" className="rp-dot add" onClick={addStep} title="New step after this one, starting from its positions" aria-label="Add a step">
                  +
                </button>
              )}
            </div>
          </div>
        ))}
        <button type="button" className="rp-btn small" onClick={addPhase}>
          + Phase
        </button>
      </div>

      <div className="rp-palette">
        <span>Drag in:</span>
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} {...paletteProps((p) => addToken(k, p), v.label, v.color)} className="rp-pal" data-add={k} style={{ '--tk': v.color }}>
            <i />
            {v.label}
          </button>
        ))}
        <span className="rp-sep" />
        {Object.entries(ZONES).map(([k, v]) => (
          <button key={k} {...paletteProps((p) => addZone(k, p), v.label, SWATCHES[0])} className="rp-pal zone" data-add={k}>
            <i className={k} />
            {v.label}
          </button>
        ))}
      </div>

      <div className="rp-work">
        <div>
          <RaidStage
            ref={svg}
            className={`editable ${live ? 'dragging' : ''}`}
            arena={plan.arena}
            slug={slug}
            frame={frame}
            paths={showPaths ? moving : []}
            focus={now ? now.focus : preview ? focusOf(played, pPrev, pStep, preview.part, as || null) : null}
            lit={preview ? litZones(pPrev, pStep, preview.part) : null}
            blasts={now ? now.blasts : preview ? blastsAt(played, pPrev, pStep, preview.part, preview.ms) : reach}
            named={preview ? [...(lines(pStep)[preview.part - 1] || '').matchAll(/\{c:([^}|]+)/g)].map((m) => m[1]) : null}
            role={preview ? as || null : null}
            parts={preview ? null : parts}
            selection={sel}
            showMap={under === 'map'}
            label={`Editing step ${at + 1}`}
            onPointerDown={onStageDown}
            underlay={
              under === 'drawing' && (
                <image
                  className="rp-underlay"
                  href={drawingUrl(slug)}
                  width={STAGE_W}
                  height={STAGE_H}
                  preserveAspectRatio="xMidYMid slice"
                />
              )
            }
          >
            {!preview && handles}
            {marquee && <rect className="rp-marquee" x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} />}
          </RaidStage>
          <div className="rp-under-tools">
            <button type="button" className="rp-btn small primary" onClick={() => setPreview(preview ? null : { part: 1, ms: 0 })}>
              {preview ? 'Stop' : 'Play this step'}
            </button>
            <label>
              as{' '}
              <select data-as value={as} onChange={(e) => setAs(e.target.value)}>
                <option value="">everyone</option>
                {['tank', 'healer', 'melee', 'ranged'].map((r) => (
                  <option key={r} value={r}>
                    {KINDS[r].label.toLowerCase()} guide
                  </option>
                ))}
              </select>
            </label>
            <label className="rg-check">
              <input type="checkbox" checked={showPaths} onChange={(e) => setShowPaths(e.target.checked)} /> Paths
            </label>
            <label>
              Trace over{' '}
              <select value={under} onChange={(e) => setUnder(e.target.value)}>
                <option value="">nothing</option>
                <option value="drawing">the drawing</option>
                {hasMap(guide) && <option value="map">the in-game map</option>}
              </select>
            </label>
            <label>
              Arena{' '}
              <select value={plan.arena.shape} onChange={(e) => change((d) => (d.arena.shape = e.target.value))}>
                <option value="ellipse">round</option>
                <option value="rect">square</option>
              </select>
            </label>
            <label>
              Width <input type="range" min="100" max="495" value={plan.arena.rx} onChange={(e) => change((d) => (d.arena.rx = +e.target.value), 'rx')} />
            </label>
            <label>
              Height <input type="range" min="100" max="355" value={plan.arena.ry} onChange={(e) => change((d) => (d.arena.ry = +e.target.value), 'ry')} />
            </label>
            <label title="How big 8 yards is in this room. The ring shows on a circle with an explosion.">
              8 yards <input data-yard type="range" min="3" max="40" step="0.5" value={plan.arena.yard} onChange={(e) => change((d) => (d.arena.yard = +e.target.value), 'yard')} />
            </label>
            <label className="rg-check">
              <input
                type="checkbox"
                checked={!!plan.arena.entrance}
                onChange={(e) =>
                  change((d) => {
                    if (e.target.checked) d.arena.entrance = { x: STAGE_W / 2, y: STAGE_H / 2 + d.arena.ry }
                    else delete d.arena.entrance
                  })
                }
              />{' '}
              Entrance
            </label>
          </div>
          {under === 'map' && (
            <div className="rp-under-tools">
              <strong>Line up the map:</strong>
              {[
                ['size', 'Size', 300, 5000],
                ['rot', 'Turn', -180, 180],
                ['x', 'Left / right', -800, 1800],
                ['y', 'Up / down', -900, 1600],
              ].map(([k, name, min, max]) => (
                <label key={k}>
                  {name}{' '}
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={(plan.arena.map || DEFAULT_MAP)[k]}
                    onChange={(e) => change((d) => (d.arena.map = { ...DEFAULT_MAP, ...d.arena.map, [k]: +e.target.value }), `map-${k}`)}
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        <aside className="rp-side">
          {!count && (
            <p className="muted">
              Click a circle or a zone to change it. Drag over the floor to select several, or Shift-click to add one. Arrow keys nudge, Delete removes, Ctrl+D
              duplicates.
            </p>
          )}
          {!count && (
            <>
              <label className="rg-check">
                <input data-swarm type="checkbox" checked={!!step.swarm} onChange={(e) => setStep({ swarm: e.target.checked ? { bugs: 21, burst: 7, r: 8 } : undefined })} /> Live bugs on this step
              </label>
              {step.swarm && (
                <>
                  <p className="muted">Everyone moves and dodges by themselves here. Press Play this step to see it.</p>
                  {[
                    ['bugs', 'Bugs in the room', 0, 40],
                    ['burst', 'Swelling at once', 0, 12],
                    ['r', 'Yards', 1, 30],
                  ].map(([k, name, min, max]) => (
                    <label key={k} className="rp-field">
                      {name}
                      <input type="number" min={min} max={max} value={step.swarm[k]} onChange={(e) => setStep({ swarm: { ...step.swarm, [k]: clamp(Math.round(+e.target.value) || min, min, max) } })} />
                    </label>
                  ))}
                  {[
                    ['part', 'They start swelling on line', 'the first'],
                    ['example', 'Right and wrong example on line', 'none'],
                  ].map(([k, name, none]) => (
                    <label key={k} className="rp-field">
                      {name}
                      <select value={step.swarm[k] || 0} onChange={(e) => setStep({ swarm: { ...step.swarm, [k]: +e.target.value || undefined } })}>
                        <option value={0}>{none}</option>
                        {lines(step).map((_, n) => (
                          <option key={n} value={n + 1}>
                            {n + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </>
              )}
            </>
          )}
          {count > 1 && <h4>{count} selected</h4>}
          {oneToken && (
            <>
              <h4>{KINDS[oneToken.kind].label}</h4>
              <label className="rp-field">
                Name
                <input value={oneToken.label} maxLength={24} onChange={(e) => setToken({ label: e.target.value })} />
              </label>
              <label className="rp-field">
                Role
                <select value={oneToken.kind} onChange={(e) => setToken({ kind: e.target.value })}>
                  {Object.entries(KINDS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rp-field">
                Class (coloured when the line names it)
                <select data-cls value={oneToken.cls || ''} onChange={(e) => setToken({ cls: e.target.value })}>
                  <option value="">Any</option>
                  {LEGION_CLASSES.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="rp-field">
                How many
                <input type="number" min="1" max="40" value={oneToken.count} onChange={(e) => setToken({ count: clamp(Math.round(+e.target.value) || 1, 1, 40) })} />
              </label>
              {oneToken.count > 1 && (
                <button type="button" className="rp-btn small" onClick={() => splitGroup(oneToken)}>
                  Split into {oneToken.count} circles
                </button>
              )}
              <label className="rp-field">
                Size
                <input type="range" min="10" max="90" value={oneToken.size} onChange={(e) => setToken({ size: +e.target.value })} />
              </label>
              <label className="rg-check">
                <input
                  type="checkbox"
                  checked={step.pos[oneToken.id].dir != null}
                  onChange={(e) =>
                    change((_, __, s) => {
                      if (e.target.checked) s.pos[oneToken.id].dir = 90
                      else delete s.pos[oneToken.id].dir
                    })
                  }
                />{' '}
                Show facing
              </label>
            </>
          )}
          {selTokens.length > 0 && (
            <>
              <label className="rp-field">
                Debuff on this step
                <SpellSelect
                  spells={spells}
                  value={debuffs[0]?.spell}
                  none={debuffs.length ? 'Colour only' : 'None'}
                  onChange={(k) => setDebuff(k ? { spell: k, color: spellColor(k) } : { spell: '' })}
                />
              </label>
              <Color value={debuffs[0]?.color || ''} onChange={(c) => setDebuff({ spell: debuffs[0]?.spell || '', color: c })} />
              {debuffs.length > 0 && (
                <button type="button" className="rp-btn small" onClick={() => setDebuff(null)}>
                  Clear debuff
                </button>
              )}
            </>
          )}
          {oneToken && (
            <label className="rp-field">
              Note on the arena, this step
              <input
                value={step.pos[oneToken.id].note || ''}
                maxLength={60}
                placeholder="Why do they move?"
                onChange={(e) =>
                  change((_, __, s) => {
                    if (e.target.value) s.pos[oneToken.id].note = e.target.value
                    else delete s.pos[oneToken.id].note
                  }, 'note')
                }
              />
            </label>
          )}
          {count > 0 && (
            <label className="rp-field">
              {selTokens.length ? 'Moves with line' : 'Appears with line'}
              <select data-part value={picked.length === 1 ? picked[0] : 'mixed'} onChange={(e) => setPart(+e.target.value)}>
                {picked.length > 1 && (
                  <option value="mixed" disabled>
                    Different lines
                  </option>
                )}
                <option value={0}>{selTokens.length ? `Automatic${autoParts.length === 1 ? ` (line ${autoParts[0]})` : ', by role'}` : 'From the start'}</option>
                {lines(step).map((l, n) => (
                  <option key={n} value={n + 1}>
                    {n + 1}: {plain(l).slice(0, 40)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selTokens.length > 0 && (
            <label className="rp-field">
              Example of
              <select
                data-mark
                value={step.pos[selTokens[0].id].mark || ''}
                onChange={(e) =>
                  change((_, __, s) => {
                    for (const t of selTokens) {
                      if (e.target.value) s.pos[t.id].mark = e.target.value
                      else delete s.pos[t.id].mark
                    }
                  })
                }
              >
                <option value="">nothing special</option>
                <option value="good">doing it right ✓</option>
                <option value="bad">doing it wrong ✗</option>
              </select>
            </label>
          )}
          {selTokens.length > 0 && (
            <label className="rp-field">
              Starts moving after (seconds)
              <input
                data-wait
                type="number"
                min="0"
                max="9"
                step="0.1"
                value={step.pos[selTokens[0].id].wait || 0}
                onChange={(e) =>
                  change((_, __, s) => {
                    for (const t of selTokens) {
                      if (+e.target.value > 0) s.pos[t.id].wait = clamp(+e.target.value, 0, 9)
                      else delete s.pos[t.id].wait
                    }
                  }, 'wait')
                }
              />
            </label>
          )}
          {oneToken && step.pos[oneToken.id].ex && (
            <p className="muted">
              In the {exampleIn(step.pos[oneToken.id].ex)} this circle is the {step.pos[oneToken.id].ex.mark === 'bad' ? 'wrong' : 'right'} example and goes to the pink handle instead.{' '}
              <button type="button" className="rp-link" onClick={() => change((_, __, s) => delete s.pos[oneToken.id].ex)}>
                Remove
              </button>
            </p>
          )}
          {count > 0 && blastable.length === count && (
            <>
              <label className="rg-check">
                <input data-blast type="checkbox" checked={!!blast} onChange={(e) => setBlast(e.target.checked ? { ...BLAST } : null)} /> Countdown and explosion
              </label>
              {blast && (
                <div className="rp-blast-edit">
                  <label className="rp-field">
                    Counts from
                    <input type="number" min="0" max="9" value={blast.count} onChange={(e) => setBlast({ count: clamp(Math.round(+e.target.value) || 0, 0, 9) })} />
                  </label>
                  {selTokens.length > 0 && (
                    <label className="rp-field">
                      Yards
                      <input type="number" min="1" max="60" value={blast.r} onChange={(e) => setBlast({ r: clamp(+e.target.value || 1, 1, 60) })} />
                    </label>
                  )}
                  <label className="rp-field">
                    Bursts
                    <input type="number" min="1" max="5" value={blast.times || 1} onChange={(e) => setBlast({ times: clamp(Math.round(+e.target.value) || 1, 1, 5) })} />
                  </label>
                  <label className="rp-field">
                    On line
                    <select value={blast.part || 0} onChange={(e) => setBlast({ part: +e.target.value || undefined })}>
                      <option value={0}>same</option>
                      {lines(step).map((_, n) => (
                        <option key={n} value={n + 1}>
                          {n + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </>
          )}
          {selTokens.length > 1 && (
            <button type="button" className="rp-btn small" onClick={stackSelected}>
              Stack them together
            </button>
          )}
          {oneZone && (
            <>
              <h4>{oneZone.type === 'line' ? (oneZone.arrow ? 'Arrow' : 'Line') : ZONES[oneZone.type].label}</h4>
              <label className="rp-field">
                Label
                <input value={oneZone.label || ''} maxLength={60} onChange={(e) => setZone({ label: e.target.value })} />
              </label>
              <label className="rp-field">
                Spell icon
                <SpellSelect spells={spells} value={oneZone.spell} none="None" onChange={(k) => setZone(k ? { spell: k, color: spellColor(k) } : { spell: '' })} />
              </label>
              <Color value={oneZone.color} onChange={(c) => setZone({ color: c })} />
              <label className="rp-field">
                Shown in
                <select value={oneZone.role || ''} onChange={(e) => setZone({ role: e.target.value })}>
                  <option value="">every guide</option>
                  {['tank', 'healer', 'melee', 'ranged'].map((r) => (
                    <option key={r} value={r}>
                      only the {KINDS[r].label.toLowerCase()} guide
                    </option>
                  ))}
                </select>
              </label>
              {(oneZone.type === 'cone' || oneZone.type === 'ellipse') && (
                <>
                  <label className="rp-field">
                    Animation
                    <select data-fx value={oneZone.fx?.kind || ''} onChange={(e) => setZone({ fx: e.target.value ? { kind: e.target.value, token: oneZone.fx?.token || plan.tokens.find((t) => isRaider(t.kind) && step.pos[t.id])?.id || '' } : undefined })}>
                      <option value="">none</option>
                      {Object.entries(FX)
                        .filter(([k]) => (oneZone.type === 'cone') === (k !== 'freeze'))
                        .map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {oneZone.fx && (
                    <label className="rp-field">
                      {oneZone.fx.kind === 'lock' ? 'Target' : 'Cast by'}
                      <select value={oneZone.fx.token} onChange={(e) => setZone({ fx: { ...oneZone.fx, token: e.target.value } })}>
                        {plan.tokens
                          .filter((t) => isRaider(t.kind) && step.pos[t.id])
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label || KINDS[t.kind].label}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {oneZone.type === 'line' && (
                <>
                  <label className="rg-check">
                    <input type="checkbox" checked={oneZone.arrow} onChange={(e) => setZone({ arrow: e.target.checked })} /> Arrowhead
                  </label>
                  <button
                    type="button"
                    className="rp-btn small"
                    onClick={() =>
                      change((_, __, s) => {
                        const { pts } = s.zones.find((z) => z.id === oneZone.id)
                        const [a, b] = pts.slice(-2)
                        pts.splice(-1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
                      })
                    }
                  >
                    Add a point
                  </button>
                </>
              )}
            </>
          )}
          {count > 0 && (
            <div className="rp-actions">
              <button type="button" className="rp-btn small" onClick={duplicate}>
                Duplicate
              </button>
              {at < steps.length - 1 && (
                <button type="button" className="rp-btn small" onClick={copyToLater} title="Later steps keep their own debuffs and notes">
                  Same place on all later steps
                </button>
              )}
              <button type="button" className="rp-btn small danger" onClick={() => remove('here')}>
                Remove from this step
              </button>
              <button type="button" className="rp-btn small danger" onClick={() => remove('later')}>
                Remove from here on
              </button>
              <button type="button" className="rp-btn small danger" onClick={() => remove('all')}>
                Remove everywhere
              </button>
            </div>
          )}
        </aside>
      </div>

      <div className="rp-text-edit">
        <div>
          <label className="rp-field">
            Phase name
            <input value={phase.name} maxLength={80} onChange={(e) => change((d) => (d.phases[pi].name = e.target.value), 'phase')} />
          </label>
          <label className="rp-field">
            Step {at + 1} title
            <input value={step.title} maxLength={120} onChange={(e) => setStep({ title: e.target.value })} />
          </label>
          <label className="rp-field">
            What happens (each line plays on its own, in this order)
            <textarea ref={textRef} rows={6} maxLength={3000} value={step.text} onChange={(e) => setStep({ text: e.target.value })} />
          </label>
          <div className="rp-actions row">
            <SpellSelect spells={spells} value="" none="Insert a spell…" onChange={(k) => k && insertSpell(k)} />
            <button type="button" className="rp-btn small" onClick={() => moveStep(-1)} disabled={si === 0}>
              ← Move step
            </button>
            <button type="button" className="rp-btn small" onClick={() => moveStep(1)} disabled={si === phase.steps.length - 1}>
              Move step →
            </button>
            <button type="button" className="rp-btn small danger" onClick={removeStep} disabled={steps.length < 2}>
              Delete step
            </button>
            {shippedPlan(slug) && (
              <button type="button" className="rp-btn small" onClick={() => commit(shippedPlan(slug))} title="You can undo this">
                Back to the built-in plan
              </button>
            )}
          </div>
        </div>
        <div className="rp-caption">
          <h4>{step.title || 'Untitled step'}</h4>
          {step.text
            .split('\n')
            .filter((l) => l.trim())
            .map((l, n) => (
              <p key={n}><strong className="muted">{n + 1}.</strong> {audienceNote(l)}
                {renderText(lineText(l))}
              </p>
            ))}
          <p className="muted rp-hint">
            Start a line with <code>{'{for:tank,healer}'}</code> to choose whose guides show it, or <code>{'{only:healer}'}</code> to keep it out of the everyone guide. Lines with
            a role badge only show for that role.
            <br />
            <code>**bold**</code> <code>{'{r:tank}'}</code> <code>{'{c:Warrior}'}</code> <code>{'{m:orange|text}'}</code> <code>{'{s:rot}'}</code>
          </p>
        </div>
      </div>
      {ghost && (
        <div className="rp-ghost" style={{ left: ghost.x, top: ghost.y, '--tk': ghost.color }}>
          {ghost.name}
        </div>
      )}
    </div>
  )
}
