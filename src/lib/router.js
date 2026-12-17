// Tiny hash router: maps the app's `selection` state to shareable URLs and back.
// Hash-based (#/boss/…) because GitHub Pages can't rewrite deep paths to index.html.
// Only the page identity goes in the URL — filters/tabs/metrics stay client-side
// on purpose, so a shared link always lands on the page's default view.
//
//   #/                        home (best M+ runs)
//   #/import                  import a combat log
//   #/mplus?class=&spec=&realm=&guild=&keys=&q=&page=&player=   M+ rankings (every part optional)
//   #/boss/<raid>/<boss>      boss rankings
//   #/player/<name>           player profile
//   #/log/<logId>             uploaded log breakdown (first encounter)
//   #/log/<logId>/<started>   …opened on the encounter with that start time
//   #/upload/<id>,<id>,…      the logs one upload was split into (pick one to open)
//   #/guides[/<boss>]         raid guides (Emerald Nightmare), opened on that boss
//   #/raids[/<difficulty>[/<week>]]   the guild's raids merged per lockout week (latest week)
//   #/wrapped[/<week>]        Crows Wrapped: the Mythic progression weeks
//   #/wrapped/story[/<card>]  Crows Wrapped, the story (card number, from 1)
//   #/api                     public API docs

const seg = encodeURIComponent

export function selectionToHash(sel) {
  switch (sel?.view) {
    case 'boss':
      return `#/boss/${seg(sel.raid)}/${seg(sel.boss)}`
    case 'player':
      return `#/player/${seg(sel.player)}`
    case 'log':
      return (
        `#/log/${seg(sel.logId)}` + (sel.focus?.started != null ? `/${seg(sel.focus.started)}` : '')
      )
    case 'upload':
      return `#/upload/${(sel.logIds || []).map(seg).join(',')}`
    case 'import':
      return '#/import'
    case 'guides':
      return sel.boss ? `#/guides/${seg(sel.boss)}` : '#/guides'
    case 'raids':
      return sel.difficulty ? `#/raids/${seg(sel.difficulty)}${sel.week ? `/${sel.week}` : ''}` : '#/raids'
    case 'wrapped':
      if (sel.story) return `#/wrapped/story/${sel.story}`
      return sel.week ? `#/wrapped/${sel.week}` : '#/wrapped'
    case 'api':
      return '#/api'
    case 'mplus': {
      // Filters, page and the highlighted player are all part of the address, so a
      // rankings view can be shared as-is. `realm` is a slug (evermoon / tauri / wod).
      const q = new URLSearchParams()
      if (sel.klass) q.set('class', sel.klass)
      if (sel.klass && sel.spec) q.set('spec', sel.spec)
      if (sel.realm) q.set('realm', sel.realm)
      if (sel.guild) q.set('guild', sel.guild)
      if (sel.minKey) q.set('keys', String(sel.minKey))
      if (sel.search) q.set('q', sel.search)
      if (sel.page > 1) q.set('page', String(sel.page))
      if (sel.focus) q.set('player', sel.focus)
      const qs = q.toString()
      return qs ? `#/mplus?${qs}` : '#/mplus'
    }
    default:
      return '#/'
  }
}

// Click handler for an in-app <a href={selectionToHash(…)}>: a plain left click navigates
// in place (no reload), while ctrl/cmd/shift/middle click and the right-click menu keep
// the browser's own behaviour — "open in new tab" works because the href is real.
export function inAppClick(navigate) {
  return (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate()
  }
}

export function selectionFromHash(hash) {
  const mplus = /^#\/?mplus(?:\?(.*))?$/.exec(hash || '')
  if (mplus) {
    const q = new URLSearchParams(mplus[1] || '')
    const page = parseInt(q.get('page'), 10)
    const klass = q.get('class') || null
    const minKey = parseInt(q.get('keys'), 10)
    return {
      view: 'mplus',
      klass,
      spec: (klass && q.get('spec')) || null,
      realm: q.get('realm') || null,
      guild: q.get('guild') || null,
      minKey: minKey > 0 ? minKey : null,
      search: q.get('q') || null,
      // Only an explicit page > 1 is kept: no page + a player means "find their page".
      page: page > 1 ? page : q.get('player') ? null : 1,
      focus: q.get('player') || null,
    }
  }
  // Split BEFORE decoding so encoded slashes inside a name don't create segments.
  const parts = (hash || '')
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent)
  const [view, a, b] = parts
  if (view === 'boss' && a && b) return { view: 'boss', raid: a, boss: b }
  if (view === 'player' && a) return { view: 'player', player: a }
  if (view === 'log' && a) return { view: 'log', logId: a, focus: b ? { started: b } : null }
  if (view === 'upload' && a) return { view: 'upload', logIds: a.split(',').filter(Boolean) }
  if (view === 'import') return { view: 'import' }
  if (view === 'guides') return { view: 'guides', boss: a || null }
  if (view === 'raids') return { view: 'raids', difficulty: a || null, week: parseInt(b, 10) || null }
  if (view === 'wrapped' && a === 'story') return { view: 'wrapped', week: null, story: parseInt(b, 10) || 1 }
  if (view === 'wrapped') return { view: 'wrapped', week: parseInt(a, 10) || null }
  if (view === 'api') return { view: 'api' }
  return { view: 'home' }
}

// Push the selection's URL onto the history stack (no-op if already there),
// so back/forward walk through pages instead of leaving the site. The entry is
// stamped `inApp` so canGoBack() knows the previous entry is one of ours.
export function pushSelection(sel) {
  const hash = selectionToHash(sel)
  if (window.location.hash === hash || (hash === '#/' && !window.location.hash)) return
  window.history.pushState({ inApp: true }, '', hash)
}

// Rewrite the current entry instead of pushing a new one — for sub-state like
// the active encounter tab, so back still leaves the page in one step. Keeps
// the entry's state (the inApp stamp) intact.
export function replaceSelection(sel) {
  window.history.replaceState(window.history.state, '', selectionToHash(sel))
}

// True when the current entry was created by in-app navigation, i.e. going
// back lands on another page of this site rather than leaving it (false on a
// fresh tab / shared deep link, where back should fall back to home instead).
export function canGoBack() {
  return window.history.state?.inApp === true
}
