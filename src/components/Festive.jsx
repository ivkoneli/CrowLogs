import { useEffect, useId, useState } from 'react'
import { useFestive, setFestive } from '../lib/festive.js'

const COLORS = ['#ff4d5e', '#ffd36b', '#3ee08f', '#5cd2ff', '#c58bff']

// A strand of Christmas lights: a sagging wire with a bulb hanging from each dip.
// `spacing` is the rough gap between bulbs in px; the count follows the strand's width
// (`width`, or the window's when it spans the page).
export function Lights({ className = '', spacing = 46, width }) {
  const festive = useFestive()
  const [winW, setWinW] = useState(() => window.innerWidth)
  useEffect(() => {
    if (width) return
    const on = () => setWinW(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [width])
  if (!festive) return null
  const n = Math.max(3, Math.round((width ?? winW) / spacing))
  let d = 'M0 3'
  for (let i = 0; i < n; i++) d += ` Q${i * 20 + 10} 17 ${i * 20 + 20} 3`
  return (
    <span className={`xmas-lights ${className}`} aria-hidden="true">
      <svg viewBox={`0 0 ${n * 20} 24`} preserveAspectRatio="none">
        <path d={d} />
      </svg>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className="xmas-bulb"
          style={{
            left: `${((i + 0.5) / n) * 100}%`,
            '--bulb': COLORS[i % COLORS.length],
            '--delay': `${((i * 7) % 11) * -0.37}s`,
          }}
        />
      ))}
    </span>
  )
}

// A Santa hat: on the crow's head in the logo, or (className="mini") on a profile's spec icon.
export function SantaHat({ className = '' }) {
  const id = useId()
  if (!useFestive()) return null
  return (
    <svg className={`santa-hat ${className}`} viewBox="0 0 120 90" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4a4a" />
          <stop offset="1" stopColor="#a50f1f" />
        </linearGradient>
      </defs>
      {/* cone, flopping back over the head */}
      <path d="M14 66 C 22 34, 46 12, 74 10 C 92 9, 104 22, 108 40 C 100 30, 88 26, 80 30 C 92 40, 98 54, 98 66 Z" fill={`url(#${id})`} />
      <path d="M30 60 C 40 38, 58 22, 76 18" stroke="rgba(255,255,255,0.18)" strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* bobble */}
      <circle cx="108" cy="44" r="9" fill="#f6f2ff" />
      <circle cx="105" cy="41" r="3" fill="#fff" />
      {/* fur brim */}
      <rect x="6" y="60" width="98" height="20" rx="10" fill="#f6f2ff" />
      <path d="M14 70 h80" stroke="rgba(160,150,190,0.45)" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
    </svg>
  )
}

// Faint snow drifting down behind the page. Fixed positions so it never reshuffles.
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  size: 2 + ((i * 7) % 3),
  dur: 14 + ((i * 11) % 12),
  delay: -((i * 13) % 26),
  drift: ((i % 5) - 2) * 14,
  o: 0.18 + ((i * 3) % 4) * 0.06,
}))
export function Snow() {
  if (!useFestive()) return null
  return (
    <div className="xmas-snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <i
          key={i}
          style={{
            left: `${f.x}%`,
            width: f.size,
            height: f.size,
            opacity: f.o,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
          }}
        />
      ))}
    </div>
  )
}

// A low snowdrift along the bottom of whatever it's placed in.
export function SnowDrift({ className = '' }) {
  if (!useFestive()) return null
  return (
    <svg className={`xmas-drift ${className}`} viewBox="0 0 240 14" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 14 V9 C 18 4, 34 4, 52 8 S 86 12, 104 7 S 140 2, 160 7 S 200 12, 220 6 S 236 5, 240 7 V14 Z" />
    </svg>
  )
}

// Top three on a leaderboard: the rank sits in a little bauble.
const BAUBLES = { 1: '#d63a48', 2: '#e0b44a', 3: '#2f9e5c' }
export function RankBauble({ rank, children }) {
  const festive = useFestive()
  if (!festive || !BAUBLES[rank]) return children ?? rank
  return (
    <span className="xmas-bauble" style={{ '--bauble': BAUBLES[rank] }} title={`#${rank}`}>
      {rank}
    </span>
  )
}

// A tiny wrapped gift next to the #1 name.
export function TopGift() {
  if (!useFestive()) return null
  return (
    <svg className="xmas-gift" viewBox="0 0 16 16" aria-label="Top of the list for Christmas" role="img">
      <title>Top of the list for Christmas</title>
      <rect x="2" y="7" width="12" height="8" rx="1.2" fill="#c42b3b" />
      <rect x="1.2" y="4.6" width="13.6" height="3.2" rx="1" fill="#e04354" />
      <rect x="7" y="4.6" width="2" height="10.4" fill="#f0c85a" />
      <path d="M8 4.6 C 6 1.2, 3.4 2.4, 5 4.6 M8 4.6 C 10 1.2, 12.6 2.4, 11 4.6" stroke="#f0c85a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function ChristmasRaiderBadge({ show }) {
  if (!useFestive() || !show) return null
  return (
    <span className="meta-item xmas-badge" title="Killed a boss between Dec 20 and Jan 2">
      <TopGift /> Christmas Raider
    </span>
  )
}

// The on/off switch at the foot of the sidebar.
export function FestiveSwitch() {
  const festive = useFestive()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={festive}
      className={`festive-switch ${festive ? 'on' : ''}`}
      onClick={() => setFestive(!festive)}
      title={festive ? 'Turn Christmas decorations off' : 'Turn Christmas decorations on'}
    >
      <span className="festive-switch-label">Festive</span>
      <span className="festive-switch-track">
        <span className="festive-switch-knob" />
      </span>
    </button>
  )
}
