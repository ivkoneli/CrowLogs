import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { wrappedStory } from '../lib/wrappedStory.js'
import { RAIDS } from '../lib/raids.js'
import { WRAPPED, shortBoss } from '../lib/raidWeeks.js'
import { classColor, HEROISM_ICON } from '../lib/classes.js'

// Crows Wrapped, the story: full-screen cards one after another, Spotify Wrapped style. Each card
// plays its own animation when it comes up; they advance on their own (hold to pause), or with a
// click (left third = back) and the arrow keys. Esc or the last card's button goes to the weeks.

const BASE = import.meta.env.BASE_URL
const SECONDS = 7.5
const BOSS_IMG = {
  Nythendra: 'nythendra',
  Ursoc: 'ursoc',
  'Dragons of Nightmare': 'dragons',
  'Elerethe Renferal': 'elerethe',
  "Il'gynoth, The Heart of Corruption": 'ilgynoth',
  "Il'gynoth": 'ilgynoth',
  Cenarius: 'cenarius',
  Xavius: 'xavius',
}
// Potion of the Old War, the tier's damage potion
const POTION_ICON = 'https://legion-static.tauri.hu/images/icons/large/inv_alchemy_70_orange.png'
const bossImg = (boss) => (BOSS_IMG[boss] ? `${BASE}raid-guides/bosses/${BOSS_IMG[boss]}.png` : null)

const DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const fmtDate = (d) => (d ? DATE.format(d) : '')
const fmtNum = (n, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
function fmtBig(n) {
  if (n >= 1e9) return { v: n / 1e9, unit: 'billion', d: 1 }
  if (n >= 1e6) return { v: n / 1e6, unit: 'million', d: 1 }
  return { v: n, unit: '', d: 0 }
}
const fmtDur = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Counts from 0 up to `to` over `ms`, starting after `delay`.
function useCountUp(to, ms = 1600, delay = 300) {
  const [v, setV] = useState(calm() ? to : 0)
  useEffect(() => {
    if (calm()) return setV(to)
    let raf
    const t0 = performance.now() + delay
    const tick = (now) => {
      const x = Math.min(1, Math.max(0, (now - t0) / ms))
      setV(to * (1 - Math.pow(1 - x, 3)))
      if (x < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, ms, delay])
  return v
}

function Count({ to, digits = 0, ms, delay }) {
  const v = useCountUp(to, ms, delay)
  return <>{fmtNum(v, digits)}</>
}

const Name = ({ p }) => (
  <span className="ws-name" style={{ color: classColor(p.class) }}>
    {p.name}
  </span>
)

// ── the cards ──────────────────────────────────────────────────────────────────

function Intro({ s }) {
  return (
    <div className="ws-card ws-intro">
      <div className="ws-crows" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <i key={i} style={{ '--i': i }} />
        ))}
      </div>
      <img className="ws-logo" src={`${BASE}CrowsLogo.jpg`} alt="" />
      <p className="ws-kicker ws-up" style={{ '--d': '0.5s' }}>
        {s.first.getUTCFullYear()} · {WRAPPED.raid}
      </p>
      <h1 className="ws-title">
        {/* letter by letter, but each word kept whole so a narrow phone never breaks one */}
        {['Crows', 'Wrapped'].map((word, w) => (
          <span key={word} className="ws-word">
            {word.split('').map((c, i) => (
              <span key={i} style={{ '--d': `${0.7 + (w * 6 + i) * 0.05}s` }}>
                {c}
              </span>
            ))}
          </span>
        ))}
      </h1>
      <p className="ws-sub ws-up" style={{ '--d': '1.6s' }}>
        {s.days} days, {s.pulls} pulls and one very stubborn {s.nemesis?.boss === 'Cenarius' ? 'tree' : shortBoss(s.nemesis?.boss || 'boss')}. Here's our {WRAPPED.difficulty} year.
      </p>
      <p className="ws-hint ws-up" style={{ '--d': '2.4s' }}>
        Tap or → to continue
      </p>
    </div>
  )
}

function Grind({ s }) {
  const rows = [
    { to: s.days, label: 'days from the first pull to 7/7' },
    { to: s.weeks, label: 'lockout weeks' },
    { to: s.nights, label: 'raid nights' },
    { to: s.combatHours, label: 'hours in boss fights', digits: 1 },
  ]
  return (
    <div className="ws-card ws-grind">
      <p className="ws-kicker ws-up">The grind</p>
      <h2 className="ws-up" style={{ '--d': '0.2s' }}>
        It took a while.
      </h2>
      <div className="ws-stack">
        {rows.map((r, i) => (
          <div key={r.label} className="ws-stat ws-pop" style={{ '--d': `${0.5 + i * 0.45}s` }}>
            <b>
              <Count to={r.to} digits={r.digits} delay={500 + i * 450} />
            </b>
            <span>{r.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// The wall of pulls, drawn on a canvas: each square pops in after the one before it. As
// hundreds of animated elements it stuttered; one canvas redrawn per frame stays smooth.
const COLS = 18
const GAP = 3
const FILL = { w: '#e2566b', r: 'rgba(226, 86, 107, 0.38)', k: '#f5d36b' }
function WipeWall({ pulls, delay = 800, spread = 1600, pop = 320 }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const rows = Math.ceil(pulls.length / COLS)
    let raf
    let size = 0
    const fit = () => {
      const w = canvas.clientWidth
      const dpr = window.devicePixelRatio || 1
      size = (w - GAP * (COLS - 1)) / COLS
      const h = rows * size + (rows - 1) * GAP
      canvas.style.height = `${h}px`
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    const t0 = performance.now()
    const draw = (now) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let busy = false
      pulls.forEach((t, i) => {
        const start = delay + (i * spread) / pulls.length
        let x = calm() ? 1 : (now - t0 - start) / pop
        if (x < 1) busy = true
        if (x <= 0) return
        x = Math.min(1, x)
        // ease-out with a little overshoot, like a pop
        const k = 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2)
        const cx = (i % COLS) * (size + GAP) + size / 2
        const cy = Math.floor(i / COLS) * (size + GAP) + size / 2
        const s = size * k
        ctx.globalAlpha = Math.min(1, x * 2)
        ctx.fillStyle = FILL[t] || FILL.w
        if (t === 'k') {
          ctx.shadowColor = '#f5d36b'
          ctx.shadowBlur = 8
        }
        ctx.beginPath()
        ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 2)
        ctx.fill()
        ctx.shadowBlur = 0
      })
      ctx.globalAlpha = 1
      if (busy) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    const ro = new ResizeObserver(() => {
      fit()
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(draw)
    })
    ro.observe(canvas)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [pulls, delay, spread, pop])
  return <canvas ref={ref} className="ws-dots" aria-hidden="true" />
}

function Wipes({ s }) {
  // one tile per pull, in order: a wall of red with the gold kills in it
  const dots = s.sequence
  return (
    <div className="ws-card ws-wipes">
      <p className="ws-kicker ws-up">Getting back up</p>
      <h2 className="ws-mega ws-pop" style={{ '--d': '0.3s' }}>
        <Count to={s.wipes} ms={2200} delay={300} />
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.6s' }}>
        wipes. We ran back every single time.
      </p>
      <WipeWall pulls={dots} />
      <p className="ws-foot ws-up" style={{ '--d': '2.6s' }}>
        Every square is a pull: {s.kills} gold kills{s.resets ? `, ${s.resets} faded resets` : ''}
      </p>
    </div>
  )
}

function Nemesis({ s }) {
  const b = s.nemesis
  const marks = Math.min(b.wipesBeforeKill, 60)
  return (
    <div className="ws-card ws-nemesis">
      <p className="ws-kicker ws-up">Our nemesis</p>
      {bossImg(b.boss) && <img className="ws-boss ws-slide" src={bossImg(b.boss)} alt="" />}
      <h2 className="ws-up" style={{ '--d': '0.5s' }}>
        {shortBoss(b.boss)}
      </h2>
      <p className="ws-big ws-up" style={{ '--d': '0.8s' }}>
        <Count to={b.wipesBeforeKill} delay={900} /> wipes
      </p>
      <div className="ws-tally" aria-hidden="true">
        {Array.from({ length: marks }, (_, i) => (
          <i key={i} className={(i + 1) % 5 === 0 ? 'cross' : ''} style={{ '--d': `${1 + i * 0.035}s` }} />
        ))}
      </div>
      <p className="ws-sub ws-up" style={{ '--d': '2.8s' }}>
        before it finally went down on {fmtDate(b.firstKill)}, after {b.nights} {b.nights === 1 ? 'night' : 'nights'} of trying.
      </p>
    </div>
  )
}

function SoClose({ s }) {
  const c = s.closest
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setPhase(1), 2900)
    return () => clearTimeout(t)
  }, [])
  // the boss's health drains from 100% to what was left, then the raid dies
  const drained = useCountUp(100 - c.pct, 2400, 500)
  return (
    <div className={`ws-card ws-soclose${phase ? ' wiped' : ''}`}>
      <p className="ws-kicker ws-up">So. Close.</p>
      {bossImg(c.boss) && <img className="ws-boss small ws-slide" src={bossImg(c.boss)} alt="" />}
      <h2 className="ws-up" style={{ '--d': '0.3s' }}>
        {shortBoss(c.boss)}
      </h2>
      <div className="ws-hp ws-up" style={{ '--d': '0.4s' }}>
        <span className="ws-hp-fill" style={{ '--to': `${c.pct}%` }} />
        <span className="ws-hp-num">{fmtNum(phase ? c.pct : 100 - drained, 1)}%</span>
      </div>
      <p className="ws-stamp" aria-hidden={!phase}>
        WIPE
      </p>
      <p className="ws-sub ws-up" style={{ '--d': '3.2s' }}>
        {fmtNum(c.pct, 1)}% left on {fmtDate(c.night)}. Our closest call of the whole tier.
      </p>
    </div>
  )
}

function Road({ s }) {
  const killed = s.bosses.filter((b) => b.firstKill).sort((a, b) => a.firstKill - b.firstKill)
  return (
    <div className="ws-card ws-road">
      <p className="ws-kicker ws-up">The road to 7/7</p>
      <ol className="ws-path" style={{ '--n': killed.length }}>
        <span className="ws-line" aria-hidden="true" />
        {killed.map((b, i) => (
          <li key={b.boss} className="ws-pop" style={{ '--d': `${0.5 + i * 0.5}s` }}>
            {bossImg(b.boss) ? <img src={bossImg(b.boss)} alt="" /> : <span className="ws-dot" />}
            <span className="ws-road-boss">{shortBoss(b.boss)}</span>
            <span className="ws-road-when">
              {fmtDate(b.firstKill)} · week {b.week}
              {b.wipesBeforeKill ? ` · ${b.wipesBeforeKill} wipes` : ' · first pull'}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Podium({ list, metric, unit }) {
  const max = list[0]?.[metric] || 1
  const order = [1, 0, 2].filter((i) => list[i])
  return (
    <div className="ws-podium">
      {order.map((i) => {
        const p = list[i]
        return (
          <div key={p.player} className={`ws-step place-${i + 1}`} style={{ '--d': `${1.2 + (2 - i) * 0.35}s`, '--h': `${40 + 60 * (p[metric] / max)}%`, '--c': classColor(p.class) }}>
            <Name p={p} />
            <span className="ws-step-val">
              {fmtNum(fmtBig(p[metric]).v, 1)} {unit}
            </span>
            <span className="ws-step-bar">
              <b>{i + 1}</b>
            </span>
          </div>
        )
      })}
    </div>
  )
}

function Damage({ s }) {
  const big = fmtBig(s.damage)
  return (
    <div className="ws-card ws-damage">
      <p className="ws-kicker ws-up">Pure violence</p>
      <h2 className="ws-mega ws-pop" style={{ '--d': '0.2s' }}>
        <Count to={big.v} digits={big.d} ms={1800} delay={200} />
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.5s' }}>
        {big.unit} damage into the Nightmare's bosses.
      </p>
      <p className="ws-kicker ws-up" style={{ '--d': '1s' }}>
        Most of it came from
      </p>
      <Podium list={s.topDamage} metric="damage" unit={fmtBig(s.topDamage[0]?.damage || 0).unit === 'billion' ? 'B' : 'M'} />
    </div>
  )
}

function Healing({ s }) {
  const big = fmtBig(s.healing)
  return (
    <div className="ws-card ws-healing">
      <div className="ws-pulse" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <p className="ws-kicker ws-up">Somebody kept us alive</p>
      <h2 className="ws-mega ws-pop" style={{ '--d': '0.2s' }}>
        <Count to={big.v} digits={big.d} ms={1800} delay={200} />
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.5s' }}>
        {big.unit} healing. Mostly these three:
      </p>
      <Podium list={s.topHealing} metric="healing" unit={fmtBig(s.topHealing[0]?.healing || 0).unit === 'billion' ? 'B' : 'M'} />
    </div>
  )
}

function Iron({ s }) {
  return (
    <div className="ws-card ws-iron">
      <p className="ws-kicker ws-up">Iron Crows</p>
      <h2 className="ws-up" style={{ '--d': '0.2s' }}>
        Always there.
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.4s' }}>
        Out of {s.pulls} pulls, these raiders were in the most.
      </p>
      <div className="ws-bars">
        {s.attendance.map((p, i) => (
          <div key={p.player} className="ws-bar ws-up" style={{ '--d': `${0.7 + i * 0.25}s`, '--w': `${p.share * 100}%`, '--c': classColor(p.class) }}>
            <Name p={p} />
            <span className="ws-bar-track">
              <span />
            </span>
            <b>{Math.round(p.share * 100)}%</b>
          </div>
        ))}
      </div>
      <p className="ws-foot ws-up" style={{ '--d': '2.6s' }}>
        {s.raiders} different Crows raided Mythic EN · {s.regulars} were in at least 30% of the pulls
      </p>
    </div>
  )
}

function Floor({ s }) {
  const list = s.topDeaths
  return (
    <div className="ws-card ws-floor">
      <div className="ws-rain" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${(i * 0.37) % 3}s`, '--s': `${0.8 + (i % 4) * 0.25}` }}>
            💀
          </i>
        ))}
      </div>
      <p className="ws-kicker ws-up">Floor inspectors</p>
      <h2 className="ws-mega ws-pop" style={{ '--d': '0.2s' }}>
        <Count to={s.deaths} ms={1800} delay={200} />
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.5s' }}>
        deaths in the {s.deathPulls} pulls we've tracked them (since 28 Nov). The ground knows these names best:
      </p>
      <ol className="ws-rank">
        {list.map((p, i) => (
          <li key={p.player} className="ws-pop" style={{ '--d': `${1.2 + i * 0.4}s` }}>
            <span className="ws-rank-n">{i + 1}</span>
            <Name p={p} />
            <b>{p.deaths}</b>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Lust({ s }) {
  const pot = s.topPotions[0]
  return (
    <div className="ws-card ws-lust">
      <p className="ws-kicker ws-up">Fuel</p>
      <div className="ws-duo">
        <div className="ws-pop" style={{ '--d': '0.3s' }}>
          <img className="ws-icon bolt" src={HEROISM_ICON} alt="" />
          <b>
            <Count to={s.lusts} delay={400} />
          </b>
          <span>pulls we lusted</span>
        </div>
        <div className="ws-pop" style={{ '--d': '0.8s' }}>
          <img className="ws-icon flask" src={POTION_ICON} alt="" />
          <b>
            <Count to={s.potions} delay={900} />
          </b>
          <span>potions drunk</span>
        </div>
      </div>
      {pot && (
        <p className="ws-sub ws-up" style={{ '--d': '2s' }}>
          Thirstiest Crow: <Name p={pot} /> with {pot.potions} potions.
        </p>
      )}
      {s.longest && (
        <p className="ws-foot ws-up" style={{ '--d': '2.6s' }}>
          Longest pull: {fmtDur(s.longest.duration)} on {shortBoss(s.longest.boss)} ({fmtDate(s.longest.night)}){s.longest.kill ? ', and it died' : ''}.
        </p>
      )}
    </div>
  )
}

const CONFETTI = Array.from({ length: 40 }, (_, i) => ({ x: (i * 47) % 100, d: (i % 10) * 0.12, r: (i * 71) % 360, c: ['#8b5cf6', '#a78bfa', '#5cd2ff', '#f5c451', '#4cd07d', '#ec4899'][i % 6] }))

function Outro({ s, onClose, onReplay }) {
  const last = s.bosses.filter((b) => b.firstKill).sort((a, b) => a.firstKill - b.firstKill).pop()
  return (
    <div className="ws-card ws-outro">
      <div className="ws-confetti" aria-hidden="true">
        {CONFETTI.map((p, i) => (
          <i key={i} style={{ '--x': `${p.x}%`, '--d': `${0.6 + p.d}s`, '--r': `${p.r}deg`, '--c': p.c }} />
        ))}
      </div>
      {last && bossImg(last.boss) && <img className="ws-boss ws-slide" src={bossImg(last.boss)} alt="" />}
      <h2 className="ws-mega ws-pop" style={{ '--d': '0.3s' }}>
        7/7
      </h2>
      <p className="ws-sub ws-up" style={{ '--d': '0.6s' }}>
        {shortBoss(last?.boss || '')} died on {fmtDate(s.last)}. {WRAPPED.raid}, {WRAPPED.difficulty}. Cleared.
      </p>
      <p className="ws-kicker ws-up" style={{ '--d': '1s' }}>
        Thanks for the year, Crows.
      </p>
      <div className="ws-actions ws-up" style={{ '--d': '1.4s' }}>
        <button onClick={onClose}>See every week</button>
        <button className="ghost" onClick={onReplay}>
          Watch again
        </button>
      </div>
    </div>
  )
}

// ── the player ─────────────────────────────────────────────────────────────────

export default function WrappedStory({ weeks, start = 0, onClose }) {
  const s = useMemo(() => {
    const order = RAIDS.find((r) => r.name === WRAPPED.raid)?.bosses || []
    return wrappedStory(weeks, order)
  }, [weeks])
  const cards = useMemo(() => {
    if (!s) return []
    const all = [Intro, Grind, Wipes, s.nemesis && Nemesis, s.closest && SoClose, Road, s.topDamage.length && Damage, s.topHealing.length && Healing, Iron, s.topDeaths.length && Floor, Lust, Outro]
    return all.filter(Boolean)
  }, [s])
  const [i, setI] = useState(Math.min(Math.max(0, start), Math.max(0, cards.length - 1)))
  const [paused, setPaused] = useState(false)
  const [run, setRun] = useState(0) // remounts the cards on "Watch again"
  const held = useRef(0)
  const lastCard = i === cards.length - 1

  const go = useCallback((d) => setI((x) => Math.min(Math.max(0, x + d), cards.length - 1)), [cards.length])

  useEffect(() => {
    const key = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go, onClose])

  // the next card comes up on its own when the bar fills (CSS drives the bar; this follows it)
  // ?hold in the address keeps the card from moving on (a still for a screenshot or a share)
  const hold = useMemo(() => new URLSearchParams(window.location.search).has('hold'), [])
  useEffect(() => {
    if (paused || lastCard || hold || calm()) return
    const t = setTimeout(() => go(1), SECONDS * 1000)
    return () => clearTimeout(t)
  }, [i, paused, lastCard, hold, go, run])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  if (!s) return null
  const Card = cards[i]

  // a short press is a tap (next / back), a long one only pauses
  const down = () => {
    held.current = Date.now()
    setPaused(true)
  }
  const up = (e) => {
    setPaused(false)
    if (Date.now() - held.current > 350 || lastCard) return
    const r = e.currentTarget.getBoundingClientRect()
    go(e.clientX - r.left < r.width / 3 ? -1 : 1)
  }

  // on <body>: the page around it animates with transforms, which would trap a fixed overlay
  return createPortal(
    <div className="ws-overlay" role="dialog" aria-label="Crows Wrapped">
      <div className="ws-backdrop" style={{ '--art': `url(${BASE}raids/emerald-nightmare.webp)` }} />
      <div className={`ws-frame theme-${i % 6}${paused ? ' paused' : ''}`}>
        <div className="ws-progress">
          {cards.map((_, k) => (
            <span key={k} className={k < i ? 'done' : k === i ? 'now' : ''}>
              <i key={`${run}-${i}`} style={{ animationDuration: `${SECONDS}s` }} />
            </span>
          ))}
        </div>
        <button className="ws-close" onClick={onClose} aria-label="Close the story">
          ×
        </button>
        <div className="ws-tap" onPointerDown={down} onPointerUp={up} onPointerLeave={() => setPaused(false)}>
          <Card
            key={`${run}-${i}`}
            s={s}
            onClose={onClose}
            onReplay={() => {
              setRun((r) => r + 1)
              setI(0)
            }}
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}
