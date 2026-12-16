import { useSyncExternalStore } from 'react'

// Christmas decorations on/off. On by default; the visitor's choice is remembered.
const KEY = 'crowlogs.festive'
const listeners = new Set()

function read() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

let festive = read()

export function setFestive(on) {
  festive = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // private mode etc.: the switch still works for this visit
  }
  listeners.forEach((l) => l())
}

function subscribe(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useFestive() {
  return useSyncExternalStore(subscribe, () => festive)
}
