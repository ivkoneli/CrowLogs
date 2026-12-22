import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import RaidStage from './RaidStage.jsx'
import { KINDS, blankPlan, blastsAt, flatSteps, focusOf, frameAt, lines, litZones, partCount, partTime, pathsBetween, planFor } from '../lib/raidPlans/model.js'
import { loadPlan, readDraft, shippedPlan } from '../lib/raidPlans/index.js'
import { useMediaQuery } from '../lib/useMediaQuery.js'
import { ROLE_INFO, SPELLS, hasMap, spellIconUrl } from '../lib/raidGuides.js'
import { isAdmin } from '../lib/admin.js'
import '../raidPlan.css'

const RaidPlanEditor = lazy(() => import('./RaidPlanEditor.jsx'))

function FullButton({ full, setFull }) {
  return (
    <button type="button" className={`rp-btn ${full ? '' : 'primary'}`} onClick={() => setFull(!full)}>
      {full ? 'Exit full screen' : 'Full screen'}
    </button>
  )
}

const MOVE_MS = 1100
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
// Long enough to watch the move and read the line.
const readingTime = (line) => MOVE_MS + Math.min(7000, 1200 + line.length * 30)

// Who carries what on this step, for the list beside the arena.
function debuffsOn(plan, step) {
  const by = new Map()
  for (const t of plan.tokens) {
    const d = step.pos[t.id]?.debuff
    if (!d || !SPELLS[d.spell]) continue
    if (!by.has(d.spell)) by.set(d.spell, { ...d, who: [] })
    by.get(d.spell).who.push(t.label || KINDS[t.kind].label)
  }
  return [...by.values()]
}

function PlanPlayer({ guide, plan: source, role, roles, setRole, renderText, onEdit, full, setFull }) {
  const plan = useMemo(() => planFor(source, role), [source, role])
  const steps = useMemo(() => flatSteps(plan), [plan])
  // Step i, part k (from 1). Each part is one line of the text and the people it's about.
  const [at, setAt] = useState({ i: 0, k: 1, still: true })
  const [ms, setMs] = useState(Infinity) // since the part began; Infinity = finished
  const [playing, setPlaying] = useState(false)
  const [showPaths, setShowPaths] = useState(true)
  const [showMap, setShowMap] = useState(false)
  const stage = useRef(null)
  const phone = useMediaQuery('(max-width: 640px)')
  const cur = Math.min(at.i, steps.length - 1)
  const last = steps.length - 1
  const { step, phase } = steps[cur]
  const prev = cur > 0 ? steps[cur - 1].step : null
  const parts = partCount(step)
  const part = Math.min(at.k, parts)
  const time = partTime(plan, prev, step, part, MOVE_MS)
  const atEnd = cur === last && part === parts

  const go = (i, k, still = reducedMotion()) => {
    setMs(still ? Infinity : 0)
    setAt({ i, k, still })
  }
  const next = () => (part < parts ? go(cur, part + 1) : cur < last && go(cur + 1, 1))
  const back = () => (part > 1 ? go(cur, part - 1, true) : cur > 0 && go(cur - 1, partCount(steps[cur - 1].step), true))
  const nextRef = useRef(next)
  nextRef.current = next

  const { total } = time
  useEffect(() => {
    if (at.still) return
    let raf
    let start
    const tick = (now) => {
      start ??= now
      const gone = now - start
      setMs(gone < total ? gone : Infinity)
      if (gone < total) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [at, total])

  const line = lines(step)[part - 1] || ''
  useEffect(() => {
    if (!playing) return
    if (atEnd) {
      setPlaying(false)
      return
    }
    const id = setTimeout(() => nextRef.current(), Math.max(readingTime(line), total + 900))
    return () => clearTimeout(id)
  }, [playing, at, atEnd, line, total])

  const frame = frameAt(plan, prev, step, part, ease(Math.min(1, ms / time.move)))
  const blasts = blastsAt(plan, step, part, ms - time.move)
  const named = [...line.matchAll(/\{c:([^}|]+)/g)].map((m) => m[1])
  const by = (n) => {
    setPlaying(false)
    if (n > 0) next()
    else back()
  }
  const jump = (i, k = 1) => {
    setPlaying(false)
    go(i, k)
  }
  const byRef = useRef(by)
  byRef.current = by
  // ← → go part by part: always in full screen, otherwise while the arena is on screen.
  useEffect(() => {
    const onKey = (e) => {
      const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      if (!dir || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.closest?.('input:not([type=checkbox]), textarea, select')) return
      const r = stage.current.getBoundingClientRect()
      const mid = (r.top + r.bottom) / 2
      if (!full && (mid < 0 || mid > window.innerHeight)) return
      e.preventDefault()
      byRef.current(dir)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [full])
  // Keep the current line in view when the text is longer than the full-screen column.
  const caption = useRef(null)
  useEffect(() => {
    const box = caption.current
    const now = box?.querySelector('.rp-line-text.on')
    if (!full || !now) return
    const over = now.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom
    if (over > 0) box.scrollTop += over + 8
    else if (part === 1) box.scrollTop = 0
  }, [full, cur, part])
  const debuffs = debuffsOn(plan, step)
  const kinds = [...new Set(plan.tokens.filter((tk) => tk.kind !== 'boss').map((tk) => tk.kind))]

  return (
    <div className="rp-player">
      <div className="rg-figure-head">
        <h3>{full ? guide.name : 'Step by step'}</h3>
        <div className="rg-figure-tools">
          {hasMap(guide) && (
            <label className="rg-check">
              <input type="checkbox" checked={showMap} onChange={(e) => setShowMap(e.target.checked)} /> In-game map
            </label>
          )}
          <label className="rg-check">
            <input type="checkbox" checked={showPaths} onChange={(e) => setShowPaths(e.target.checked)} /> Paths
          </label>
          {onEdit && (
            <button type="button" className="rp-btn" onClick={onEdit}>
              Edit
            </button>
          )}
          <FullButton full={full} setFull={setFull} />
        </div>
      </div>

      <div className="rg-filter" role="group" aria-label="Whose guide">
        <span className="rg-filter-label">Guide for</span>
        {roles.map((r) => (
          <button
            key={r.label}
            type="button"
            className={`rg-filter-btn ${role === r.value ? 'on' : ''}`}
            style={r.value ? { '--role': ROLE_INFO[r.value].color } : undefined}
            aria-pressed={role === r.value}
            onClick={() => {
              setPlaying(false)
              go(cur, 1, true)
              setRole(r.value)
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="rp-phases">
        {plan.phases.map((p, pi) => (
          <div key={p.id} className={`rp-phase ${p === phase ? 'on' : ''}`}>
            <span className="rp-phase-name">{p.name}</span>
            <div className="rp-dots">
              {steps.map((s, n) =>
                s.pi !== pi ? null : (
                  <button
                    key={s.step.id}
                    type="button"
                    className={`rp-dot ${n === cur ? 'on' : ''} ${n < cur ? 'done' : ''}`}
                    aria-label={`Step ${n + 1}: ${s.step.title}`}
                    aria-current={n === cur ? 'step' : undefined}
                    title={s.step.title}
                    onClick={() => jump(n)}
                  >
                    {n + 1}
                  </button>
                ),
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="rp-view">
        <div className="rp-main">
      <RaidStage
        ref={stage}
        showMap={showMap}
        arena={plan.arena}
        slug={guide.slug}
        frame={frame}
        paths={showPaths ? pathsBetween(plan, prev, step, part) : []}
        focus={focusOf(plan, prev, step, part, role)}
        lit={litZones(prev, step, part)}
        blasts={blasts}
        named={named}
        role={role}
        crop={phone}
        label={`${guide.name}, step ${cur + 1}: ${step.title}`}
      />

      <div className="rp-bar">
        <button type="button" className="rp-btn" onClick={() => by(-1)} disabled={cur === 0 && part === 1}>
          ← Back
        </button>
        <button
          type="button"
          className="rp-btn"
          onClick={() => {
            if (!playing && atEnd) go(0, 1)
            setPlaying(!playing)
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="rp-btn primary" onClick={() => by(1)} disabled={atEnd}>
          Next →
        </button>
        <ul className="rp-key">
          {kinds.map((k) => (
            <li key={k} style={{ '--tk': KINDS[k].color }}>
              {KINDS[k].label}
            </li>
          ))}
        </ul>
      </div>
        </div>

      <div className="rp-caption" ref={caption} aria-live={playing ? 'off' : 'polite'}>
        {role && (
          <p className="rp-guide-for" style={{ '--role': ROLE_INFO[role].color }}>
            {ROLE_INFO[role].label} guide: your circles have a white edge
          </p>
        )}
        <h4>
          <span className="rp-caption-n">
            {cur + 1}/{steps.length}
          </span>
          {step.title}
        </h4>
        {parts > 1 && (
          <div className="rp-pips">
            {Array.from({ length: parts }, (_, n) => (
              <button
                key={n}
                type="button"
                className={n + 1 === part ? 'on' : n + 1 < part ? 'done' : ''}
                aria-label={`Part ${n + 1} of ${parts}`}
                aria-current={n + 1 === part ? 'step' : undefined}
                onClick={() => jump(cur, n + 1)}
              />
            ))}
          </div>
        )}
        {/* One line at a time: the current one lit up, the earlier ones faded. */}
        {lines(step)
          .slice(0, part)
          .map((l, n) => (
            <p key={`${cur}-${n}`} className={`rp-line-text ${n + 1 === part ? 'on' : ''}`}>
              {renderText(l)}
            </p>
          ))}
          {debuffs.length > 0 && (
            <ul className="rp-debuffs">
              {debuffs.map((d) => (
                <li key={d.spell} style={{ '--db': d.color }}>
                  <img src={spellIconUrl(SPELLS[d.spell].icon)} alt="" />
                  <div>
                    <strong>{SPELLS[d.spell].name}</strong>
                    <span>{d.who.join(', ')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="rp-keys">Use ← → to go through it{full ? ', Esc to close' : ''}</p>
        </div>
      </div>
    </div>
  )
}

// The "Step by step" card on a guide page. Bosses without a plan show nothing, except to
// the admin, who can start one.
export default function RaidPlan({ guide, role, roles, setRole, renderText }) {
  const admin = isAdmin()
  const [state, setState] = useState(null)
  const [editing, setEditing] = useState(false)
  // Full screen covers the whole page, sidebar included; the page behind stops scrolling.
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!full) return
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setFull(false)
    }
    document.documentElement.classList.add('rp-lock')
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.classList.remove('rp-lock')
      window.removeEventListener('keydown', onKey)
    }
  }, [full])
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
        <span className="sk rp-sk-head" />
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
            onClose={() => setEditing(false)}
            fullButton={<FullButton full={full} setFull={setFull} />}
          />
        </Suspense>
      </section>
    )

  return (
    <section className={`rg-card rp ${full ? 'rp-full' : ''}`}>
      {plan ? (
        <PlanPlayer guide={guide} plan={plan} role={role} roles={roles} setRole={setRole} renderText={renderText} onEdit={admin ? () => setEditing(true) : null} full={full} setFull={setFull} />
      ) : (
        <div className="rg-figure-head">
          <h3>Step by step</h3>
          <button type="button" className="rp-btn primary" onClick={() => setEditing(true)}>
            {readDraft(guide.slug) ? 'Continue your draft' : 'Create a plan'}
          </button>
        </div>
      )}
      {admin && state.error && <p className="rp-note warn">Couldn&apos;t read the saved plan ({state.error}).</p>}
    </section>
  )
}
