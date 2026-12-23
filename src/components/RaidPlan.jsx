import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import RaidStage from './RaidStage.jsx'
import { KINDS, blankPlan, blastsAt, clockAt, flatSteps, focusOf, frameAt, lines, litZones, partCount, partTime, pathsBetween, planFor, startOf } from '../lib/raidPlans/model.js'
import { createSwarm, swarmConfig } from '../lib/raidPlans/swarm.js'
import { loadPlan, readDraft, shippedPlan } from '../lib/raidPlans/index.js'
import { useMediaQuery } from '../lib/useMediaQuery.js'
import { ROLE_INFO, hasMap } from '../lib/raidGuides.js'
import { isAdmin } from '../lib/admin.js'
import '../raidPlan.css'

const RaidPlanEditor = lazy(() => import('./RaidPlanEditor.jsx'))

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// ───────────── the text, word by word ─────────────
const WORD_MS = 55
// Words, with the guide's markup ({s:…}, **…**) kept in one piece.
const chunks = (line) => line.match(/(?:\{[^}]*\}|\*\*.+?\*\*|[^\s{*]|\{|\*)+/g) || []
const spokenMs = (line) => chunks(line).length * WORD_MS
// Long enough to read the line after it has come in.
const readingMs = (line) => 1400 + line.replace(/\{\w:([^}|]+)(?:\|([^}]+))?\}/g, '$1').length * 42

function Reveal({ line, still, renderText }) {
  return (
    <p className="rp-say">
      {chunks(line).map((c, i) => (
        <span key={i}>
          <span className={still ? '' : 'rp-word'} style={still ? undefined : { animationDelay: `${i * WORD_MS}ms` }}>
            {renderText(c)}
          </span>{' '}
        </span>
      ))}
    </p>
  )
}

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
)
const PLAY = 'M7 4.5v15l12.5-7.5z'
const PAUSE = 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z'
const AGAIN = 'M12 5V1.5L7 6l5 4.5V7a5.5 5.5 0 1 1-5.4 6.5H4.6A7.5 7.5 0 1 0 12 5z'

function RolePicker({ role, roles, onPick }) {
  return (
    <div className="rp-roles" role="group" aria-label="Whose guide">
      {roles.map((r) => (
        <button key={r.label} type="button" className={role === r.value ? 'on' : ''} style={r.value ? { '--role': ROLE_INFO[r.value].color } : undefined} aria-pressed={role === r.value} onClick={() => onPick(r.value)}>
          {r.value && <i style={{ background: KINDS[r.value].color }} />}
          {r.label}
        </button>
      ))}
    </div>
  )
}

// The guide itself, always full screen: the arena, one line of text under it, big controls.
function PlanPlayer({ guide, plan: source, role, roles, setRole, renderText, onClose }) {
  const plan = useMemo(() => planFor(source, role), [source, role])
  const steps = useMemo(() => flatSteps(plan), [plan])
  const start = useMemo(() => startOf(plan), [plan])
  // Step i, part k (from 1). Each part is one line of the text and the people it's about.
  const [at, setAt] = useState(() => ({ i: 0, k: 1, still: reducedMotion() }))
  const [ms, setMs] = useState(() => (reducedMotion() ? Infinity : 0)) // since the part began; Infinity = finished
  const [playing, setPlaying] = useState(true)
  const [hint, setHint] = useState(true)
  // A live scene keeps its own clock, and goes on while the text changes or waits.
  const sim = useRef(null)
  const [live, setLive] = useState(null)
  const [frozen, setFrozen] = useState(false)
  const [showPaths, setShowPaths] = useState(true)
  const [showMap, setShowMap] = useState(false)
  const phone = useMediaQuery('(max-width: 640px)')
  const cur = Math.min(at.i, steps.length - 1)
  const last = steps.length - 1
  const { step } = steps[cur]
  const prev = at.from || (cur > 0 ? steps[cur - 1].step : start)
  const parts = partCount(step)
  const part = Math.min(at.k, parts)
  // Walking on from a live scene, its bugs are still there to fade out.
  const shown = useMemo(() => (at.from ? { ...plan, tokens: [...plan.tokens, ...at.from.tokens] } : plan), [plan, at.from])
  const { total } = partTime(plan, prev, step, part)
  const atEnd = cur === last && part === parts
  const line = lines(step)[part - 1] || ''

  // Starts a live scene; arriving in the middle of one, it has been going for a while.
  const enter = (i, k) => {
    let first = i
    while (steps[first - 1]?.step.swarm) first--
    sim.current = createSwarm(plan, first > 0 ? steps[first - 1].step : start, steps[first].step)
    if (i > first || k > 1 || reducedMotion()) sim.current.run(7000, swarmConfig(steps[i].step, k, role))
    setLive(sim.current.view())
  }
  const go = (i, k, still = reducedMotion()) => {
    const to = steps[i].step
    let from = i === cur ? at.from : undefined
    if (to.swarm) {
      if (!sim.current || !step.swarm) enter(i, k)
    } else {
      if (sim.current && i === cur + 1) from = sim.current.snapshot()
      sim.current = null
      setLive(null)
    }
    setFrozen(false)
    setMs(still ? Infinity : 0)
    setAt({ i, k, still, from })
  }
  const next = () => (part < parts ? go(cur, part + 1) : cur < last && go(cur + 1, 1))
  const back = () => (part > 1 ? go(cur, part - 1, true) : cur > 0 && go(cur - 1, partCount(steps[cur - 1].step), true))
  const nextRef = useRef(next)
  nextRef.current = next

  const busy = Math.max(total, spokenMs(line) + 300)
  useEffect(() => {
    if (at.still) return
    let raf
    let from
    const tick = (now) => {
      from ??= now
      const gone = now - from
      setMs(gone < busy ? gone : Infinity)
      if (gone < busy) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [at, busy])

  const isLive = !!step.swarm
  const config = useRef(null)
  config.current = isLive ? swarmConfig(step, part, role) : null
  useEffect(() => {
    if (!isLive || frozen || reducedMotion()) return
    let raf
    let last
    const tick = (now) => {
      // A slow frame or a hidden tab doesn't make it jump.
      sim.current?.run(Math.min(50, now - (last ?? now)), config.current)
      last = now
      if (sim.current) setLive(sim.current.view())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [isLive, frozen])
  // A plan that opens with a live scene.
  const enterRef = useRef(enter)
  enterRef.current = enter
  useEffect(() => {
    if (isLive && !sim.current) enterRef.current(cur, part)
  }, [isLive, cur, part])

  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      const id = setTimeout(() => setPlaying(false), busy)
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => nextRef.current(), Math.max(readingMs(line), total + 900))
    return () => clearTimeout(id)
  }, [playing, at, atEnd, line, total, busy])

  useEffect(() => {
    const id = setTimeout(() => setHint(false), 9000)
    return () => clearTimeout(id)
  }, [])

  // Stepping by hand stops the autoplay: from there on it goes at the viewer's pace.
  const by = (n) => {
    setPlaying(false)
    setHint(false)
    if (n > 0) next()
    else back()
  }
  const toggle = () => {
    setHint(false)
    if (!playing && atEnd) go(0, 1)
    setFrozen(playing)
    setPlaying(!playing)
  }
  const keys = useRef(null)
  keys.current = { ArrowRight: () => by(1), ArrowLeft: () => by(-1), ' ': toggle, Escape: onClose }
  const root = useRef(null)
  useEffect(() => {
    root.current.focus({ preventScroll: true })
    const onKey = (e) => {
      const act = keys.current[e.key]
      if (!act || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
      // Space on a focused button presses that button.
      if (e.key === ' ' && e.target.closest?.('button, input, summary, a')) return
      e.preventDefault()
      act()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const still = frameAt(shown, prev, step, part, clockAt(shown, prev, step, part, ms))
  const now = isLive ? live : null
  const frame = now ? { ...still, tokens: now.tokens } : still
  const blasts = now ? now.blasts : blastsAt(shown, prev, step, part, ms)
  const named = [...line.matchAll(/\{c:([^}|]+)/g)].map((m) => m[1])
  const done = ms === Infinity

  return (
    // Clicks don't take the focus, so Space keeps meaning play / pause.
    <div className="rp-player" ref={root} tabIndex={-1} onMouseDown={(e) => e.target.closest('button') && e.preventDefault()}>
      <div className="rp-top">
        <h3>{guide.name}</h3>
        <RolePicker
          role={role}
          roles={roles}
          onPick={(r) => {
            setRole(r)
            go(cur, 1)
          }}
        />
        <div className="rp-top-right">
          {hasMap(guide) && (
            <label className="rg-check">
              <input type="checkbox" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} /> In-game map
            </label>
          )}
          <label className="rg-check">
            <input type="checkbox" checked={showPaths} onChange={(e) => setShowPaths(e.target.checked)} /> Paths
          </label>
          <button type="button" className="rp-close" onClick={onClose}>
            ✕ <span>Close</span>
          </button>
        </div>
      </div>

      <div className="rp-screen">
        <RaidStage
          showMap={showMap}
          arena={plan.arena}
          slug={guide.slug}
          frame={frame}
          paths={!showPaths ? [] : now ? now.paths : pathsBetween(shown, prev, step, part).filter((p) => !p.a.enter)}
          focus={now ? now.focus : focusOf(shown, prev, step, part, role)}
          lit={litZones(prev, step, part)}
          blasts={blasts}
          named={named}
          role={role}
          crop={phone}
          label={`${guide.name}, step ${cur + 1}: ${step.title}`}
        />
        {hint && (
          <div className="rp-hello">
            {phone ? (
              <span>
                It plays by itself. Tap <b>Next</b> to go at your own pace.
              </span>
            ) : (
              <>
                <span>It plays by itself. Go at your own pace with</span>
                <kbd>←</kbd>
                <kbd>→</kbd>
                <span>
                  or <b>Next</b>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="rp-caption" aria-live={playing ? 'off' : 'polite'}>
        <h4>{step.title}</h4>
        <Reveal key={`${role}-${cur}-${part}`} line={line} still={at.still} renderText={renderText} />
      </div>

      <div className="rp-track">
        {plan.phases.map((p, pi) => (
          <div key={p.id} className="rp-track-phase" style={{ flexGrow: p.steps.length }}>
            <span className={steps[cur].pi === pi ? 'on' : ''}>{p.name}</span>
            <div>
              {steps.map((s, n) =>
                s.pi !== pi ? null : (
                  <button
                    key={s.step.id}
                    type="button"
                    className={`rp-seg ${n === cur ? 'on' : ''}`}
                    aria-label={`Step ${n + 1}: ${s.step.title}`}
                    aria-current={n === cur ? 'step' : undefined}
                    title={s.step.title}
                    onClick={() => {
                      setHint(false)
                      go(n, 1)
                    }}
                  >
                    <i style={{ width: `${n < cur ? 100 : n > cur ? 0 : (part / parts) * 100}%` }} />
                  </button>
                ),
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="rp-bar">
        <button type="button" className="rp-nav" onClick={() => by(-1)} disabled={cur === 0 && part === 1}>
          ← Back
        </button>
        <button type="button" className="rp-playbtn" onClick={toggle} aria-label={playing ? 'Pause' : atEnd ? 'Play again' : 'Play'}>
          <Icon d={playing ? PAUSE : atEnd ? AGAIN : PLAY} />
        </button>
        <button type="button" className={`rp-nav next ${done && !playing && !atEnd ? 'ready' : ''}`} onClick={() => by(1)} disabled={atEnd}>
          Next →
        </button>
      </div>
    </div>
  )
}

// What the page shows before that: the arena with one big play button.
function Poster({ guide, plan: source, role, onPlay }) {
  const plan = useMemo(() => planFor(source, role), [source, role])
  const steps = useMemo(() => flatSteps(plan), [plan])
  const minutes = useMemo(() => {
    let ms = 0
    let prev = startOf(plan)
    for (const { step } of steps) {
      lines(step).forEach((l, i) => (ms += Math.max(readingMs(l), partTime(plan, prev, step, i + 1).total + 900)))
      prev = step
    }
    return Math.max(1, Math.round(ms / 60000))
  }, [plan, steps])
  return (
    <button type="button" className="rp-poster" onClick={onPlay}>
      <RaidStage arena={plan.arena} slug={guide.slug} frame={frameAt(plan, null, steps[0].step, 1, 1)} label="" aria-hidden="true" />
      <span className="rp-poster-front">
        <span className="rp-bigplay">
          <Icon d={PLAY} />
        </span>
        <strong>Play the {guide.name} guide</strong>
        <span>
          {role ? `${ROLE_INFO[role].label} version` : 'Everyone’s version'} · about {minutes} min · opens full screen
        </span>
      </span>
    </button>
  )
}

// The guide card on a boss page. Bosses without a plan show nothing, except to the admin,
// who can start one.
export default function RaidPlan({ guide, role, roles, setRole, renderText }) {
  const admin = isAdmin()
  const [state, setState] = useState(null)
  const [editing, setEditing] = useState(false)
  // Full screen covers the whole page, sidebar included; the page behind stops scrolling.
  const [full, setFull] = useState(false)
  const open = () => {
    setFull(true)
    // The browser's own full screen where there is one (not on iPhones); the cover works without it.
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const close = useCallback(() => {
    setFull(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [])
  useEffect(() => {
    if (!full) return
    // Esc in the browser's full screen only tells us that it ended.
    const onChange = () => !document.fullscreenElement && setFull(false)
    const onKey = (e) => e.key === 'Escape' && !e.defaultPrevented && close()
    document.documentElement.classList.add('rp-lock')
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.classList.remove('rp-lock')
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [full, close])
  useEffect(() => {
    let live = true
    loadPlan(guide.slug).then((s) => live && setState(s))
    return () => {
      live = false
    }
  }, [guide.slug])

  if (!state)
    return shippedPlan(guide.slug) ? (
      <section className="rg-card rp" aria-busy="true" aria-label="Loading the step-by-step guide">
        <span className="sk rp-sk-stage" />
      </section>
    ) : null
  const { plan } = state
  if (!plan && !admin) return null

  if (editing)
    return (
      <section className={`rg-card rp ${full ? 'rp-full' : ''}`}>
        <Suspense fallback={<p className="muted">Loading the editor…</p>}>
          <RaidPlanEditor
            guide={guide}
            initial={plan || blankPlan()}
            isSaved={state.saved}
            loadError={state.error}
            renderText={renderText}
            onSaved={(next) => setState({ plan: next, saved: true, error: null })}
            onClose={() => {
              close()
              setEditing(false)
            }}
            fullButton={
              <button type="button" className={`rp-btn ${full ? '' : 'primary'}`} onClick={full ? close : open}>
                {full ? 'Exit full screen' : 'Full screen'}
              </button>
            }
          />
        </Suspense>
      </section>
    )

  const editButton = admin && (
    <button type="button" className="rp-btn" onClick={() => setEditing(true)}>
      {plan ? 'Edit' : readDraft(guide.slug) ? 'Continue your draft' : 'Create a plan'}
    </button>
  )
  return (
    <section className={`rg-card rp ${full ? 'rp-full' : ''}`}>
      {plan && full ? (
        <PlanPlayer guide={guide} plan={plan} role={role} roles={roles} setRole={setRole} renderText={renderText} onClose={close} />
      ) : (
        <>
          {plan && <Poster guide={guide} plan={plan} role={role} onPlay={open} />}
          {editButton && (
            <div className="rp-admin">
              <span className="muted">Step by step{state.error ? `: couldn't read the saved plan (${state.error})` : ''}</span>
              {editButton}
            </div>
          )}
        </>
      )}
    </section>
  )
}
