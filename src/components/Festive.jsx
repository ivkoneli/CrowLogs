import { useEffect, useState } from 'react'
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

// A Santa hat that sits on the crow's head in the logo.
export function SantaHat() {
  if (!useFestive()) return null
  return (
    <svg className="santa-hat" viewBox="0 0 120 90" aria-hidden="true">
      <defs>
        <linearGradient id="hat-red" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4a4a" />
          <stop offset="1" stopColor="#a50f1f" />
        </linearGradient>
      </defs>
      {/* cone, flopping back over the crow's head */}
      <path d="M14 66 C 22 34, 46 12, 74 10 C 92 9, 104 22, 108 40 C 100 30, 88 26, 80 30 C 92 40, 98 54, 98 66 Z" fill="url(#hat-red)" />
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
