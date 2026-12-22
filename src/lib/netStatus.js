// What the page shows when data can't be loaded: the skeletons stay, and one notice
// (components/LoadNotice.jsx) offers to try again. Every part of a page that failed
// registers here, so a dead network gives one notice, not one per card.
import { useEffect, useRef, useSyncExternalStore } from 'react'

export const TIMED_OUT = 'Request timed out'
// Postgres gives up on a slow query with its own wording; to a visitor it's the same thing.
export const isTimeout = (e) => /request timed out|statement timeout/i.test(e?.message || String(e || ''))

const READ_LIMIT_MS = 20000 // a request that hangs
const OFFLINE_LIMIT_MS = 12000 // no connection: keep trying this long
const RETRY_EVERY_MS = 1500

// fetch for the Supabase client. Database reads get a time limit and survive a short network
// drop. Uploads, scrapes and the other edge functions can take minutes, so they're left alone.
export async function fetchWithLimit(input, init = {}) {
  const url = typeof input === 'string' ? input : input.url
  const method = (init.method || 'GET').toUpperCase()
  const read = url.includes('/rest/v1/') && (method === 'GET' || (method === 'POST' && url.includes('/rpc/')))
  if (!read) return fetch(input, init)
  const startedAt = Date.now()
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), READ_LIMIT_MS)
  try {
    for (;;) {
      try {
        const res = await fetch(input, { ...init, signal: abort.signal })
        // Read it all here, so a connection that dies halfway counts too.
        const body = await res.arrayBuffer()
        return new Response(body.byteLength ? body : null, { status: res.status, statusText: res.statusText, headers: res.headers })
      } catch {
        if (abort.signal.aborted || Date.now() - startedAt + RETRY_EVERY_MS > OFFLINE_LIMIT_MS) break
        await new Promise((r) => setTimeout(r, RETRY_EVERY_MS))
      }
    }
  } finally {
    clearTimeout(timer)
  }
  return new Response(JSON.stringify({ message: TIMED_OUT }), { status: 408, headers: { 'Content-Type': 'application/json' } })
}

let failures = [] // [{ error, retry }]
const listeners = new Set()
const update = (next) => {
  failures = next
  listeners.forEach((l) => l())
}
const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useFailures = () => useSyncExternalStore(subscribe, () => failures)
export const retryAll = () => failures.forEach((f) => f.retry())

// While `error` is set, the notice is up and its button calls `retry`.
export function useLoadFailure(error, retry) {
  const latest = useRef(retry)
  useEffect(() => {
    latest.current = retry
  })
  useEffect(() => {
    if (!error) return
    const entry = { error, retry: () => latest.current() }
    update([...failures, entry])
    return () => update(failures.filter((f) => f !== entry))
  }, [error])
}
