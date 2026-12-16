import { useSyncExternalStore } from 'react'

// Christmas decorations on/off. On by default from Dec 1 to Jan 6, off the rest of the
// year. A visitor's own choice is remembered for the current season only, so nobody is
// left with decorations in March.
const KEY = 'crowlogs.festive'
const listeners = new Set()

// "2026" for Dec 2026 and Jan 1–6 2027; null outside the season.
function seasonOf(d = new Date()) {
  const m = d.getMonth()
  if (m === 11) return String(d.getFullYear())
  if (m === 0 && d.getDate() <= 6) return String(d.getFullYear() - 1)
  return null
}
const SEASON = seasonOf() ?? 'off'

function read() {
  try {
    const [choice, season] = (localStorage.getItem(KEY) || '').split(':')
    if (season === SEASON && (choice === 'on' || choice === 'off')) return choice === 'on'
  } catch {
    // no storage: fall through to the default
  }
  return SEASON !== 'off'
}

let festive = read()

function apply() {
  document.documentElement.classList.toggle('festive', festive)
}
apply()

export function setFestive(on) {
  festive = on
  try {
    localStorage.setItem(KEY, `${on ? 'on' : 'off'}:${SEASON}`)
  } catch {
    // private mode etc.: the switch still works for this visit
  }
  apply()
  listeners.forEach((l) => l())
}

function subscribe(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useFestive() {
  return useSyncExternalStore(subscribe, () => festive)
}

// A logged kill between Dec 20 and Jan 2 (any year) earns the Christmas Raider badge.
export function isChristmasKill(date) {
  const m = date.getUTCMonth()
  const d = date.getUTCDate()
  return (m === 11 && d >= 20) || (m === 0 && d <= 2)
}
