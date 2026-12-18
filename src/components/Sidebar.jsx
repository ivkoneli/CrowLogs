import { useEffect, useMemo, useState } from 'react'
import { MAIN_RAIDS, raidArt } from '../lib/raids.js'
import { searchPlayers } from '../lib/rankings.js'
import { searchMplusPlayers } from '../lib/mythicplus.js'
import { searchRaidPlayers } from '../lib/raidBests.js'
import { classColor } from '../lib/classes.js'
import { selectionToHash, inAppClick } from '../lib/router.js'
import logo from '../CrowsLogo.jpg'
import santaLogo from '../CrowsLogoSanta.jpg' // the same logo with the hat painted on: no overlay to misplace
import { Lights, FestiveSwitch, SnowDrift } from './Festive.jsx'
import { useFestive } from '../lib/festive.js'

// "New" pill on the Our Raids section until this date, then it goes away by itself.
const OUR_RAIDS_NEW_UNTIL = Date.parse('2027-01-20')
const OUR_RAIDS = [
  { view: 'guides', label: 'Raid Guides' },
  { view: 'raids', label: 'Raids' },
  { view: 'wrapped', label: 'Crows Wrapped' },
]

// A current raid: its artwork as a full-width header that folds the boss list (open by
// default); each boss opens its rankings.
function RaidCard({ raid, selection, onSelectBoss }) {
  const art = raidArt(raid.name)
  const [open, setOpen] = useState(true)
  return (
    <section className={`raid-card${open ? ' open' : ''}`}>
      <button
        className={`raid-card-head${art ? ' has-art' : ''}`}
        style={art ? { '--raid-strip': `url(${art.strip})` } : undefined}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="raid-card-name">{raid.name}</span>
        <span className={`chevron ${open ? 'open' : ''}`}>▸</span>
        <Lights className="xmas-lights-banner" width={230} spacing={30} />
      </button>
      <div className="raid-card-body" inert={open ? undefined : ''}>
        <ul className="boss-list">
          {raid.bosses.map((boss) => {
            const active = selection?.view === 'boss' && selection.boss === boss && selection.raid === raid.name
            return (
              <li key={boss}>
                <button className={`boss-item ${active ? 'active' : ''}`} onClick={() => onSelectBoss(raid.name, boss)}>
                  <span className="boss-name">{boss}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export default function Sidebar({ fights, selection, onSelectBoss, onSelectPlayer, onImport, onHome, onRankings, onGuides, onRaids, onWrapped, onApi, onClose }) {
  const [query, setQuery] = useState('')
  const festive = useFestive()
  // "Our Raids" starts folded, unless the page open is one of its own.
  const inOurRaids = OUR_RAIDS.some((o) => o.view === selection?.view)
  const [raidsOpen, setRaidsOpen] = useState(inOurRaids)
  useEffect(() => {
    if (inOurRaids) setRaidsOpen(true)
  }, [inOurRaids])

  // Players from imported logs match instantly (any part of the name)…
  const logMatches = useMemo(
    () => (query ? searchPlayers(fights, query).slice(0, 8) : []),
    [fights, query],
  )
  // …and anyone on the M+ leaderboards is looked up server-side by name prefix, so a
  // player with no raid logs can still be found. Debounced; stale answers are dropped.
  const [mplus, setMplus] = useState({ q: '', list: [] })
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    let cancelled = false
    const t = setTimeout(() => {
      // Raiders seen on Tauri first (they have raid rankings), then M+ players.
      Promise.all([searchRaidPlayers(q).catch(() => []), searchMplusPlayers(q)])
        .then(([raid, mp]) => !cancelled && setMplus({ q, list: [...raid.map((r) => ({ ...r, raider: true })), ...mp] }))
        .catch(() => !cancelled && setMplus({ q, list: [] }))
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [query])
  const mplusPending = query.trim().length >= 2 && mplus.q !== query.trim()

  // Each logged player's class, from their fight rows, so log matches are colored too.
  const logClass = useMemo(() => {
    const m = new Map()
    for (const f of fights) if (f.class && !m.has(f.player)) m.set(f.player, f.class)
    return m
  }, [fights])

  const matches = useMemo(() => {
    const out = logMatches.map((p) => ({ player: p, label: p, class: logClass.get(p) ?? null, mplusOnly: false }))
    const seen = new Map(out.map((o) => [o.player.toLowerCase(), o]))
    if (mplus.q && mplus.q === query.trim()) {
      for (const m of mplus.list) {
        const dup = seen.get(m.player.toLowerCase())
        if (dup) {
          dup.class ??= m.class ?? null
          continue
        }
        if (out.length >= 8) continue
        const row = { player: m.player, label: m.player, class: m.class, mplusOnly: !m.raider }
        seen.set(m.player.toLowerCase(), row)
        out.push(row)
      }
    }
    return out
  }, [logMatches, logClass, mplus, query])

  return (
    <aside className="sidebar">
      <button className="nav-close" onClick={() => onClose?.()} aria-label="Close menu" title="Close menu">
        ✕
      </button>
      <div className="brand" onClick={() => onHome()} role="button" tabIndex={0} title="Home: best Mythic+ runs">
        <span className="brand-logo-wrap">
          <img className="brand-logo" src={festive ? santaLogo : logo} alt="Crows' Nest" />
        </span>
        <span className="brand-name">CrowLogs</span>
      </div>

      <button className="import-btn" onClick={() => onImport()}>
        ＋ Import combat log
      </button>

      <div className="search">
        <label className="search-field">
          <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5 20 20" />
          </svg>
          <input
            type="text"
            placeholder="Search player…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
              ✕
            </button>
          )}
          <span className="search-line" aria-hidden="true" />
        </label>
        {matches.length > 0 && (
          <ul className="search-results">
            {matches.map((m) => (
              <li key={m.player}>
                <a
                  href={selectionToHash({ view: 'player', player: m.player })}
                  onClick={inAppClick(() => {
                    onSelectPlayer(m.player)
                    setQuery('')
                  })}
                >
                  <span className="search-name" title={m.label} style={m.class ? { color: classColor(m.class) } : undefined}>
                    {m.label}
                  </span>
                  {m.mplusOnly && (
                    <span className="search-tag" title="Found on the Mythic+ leaderboards">
                      M+
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
        {query && matches.length === 0 && !mplusPending && <p className="no-match">No player found</p>}
      </div>

      <div className="nav-group">
        <a
          className={`nav-link ${selection?.view === 'mplus' ? 'on' : ''}`}
          href={selectionToHash({ view: 'mplus' })}
          onClick={inAppClick(() => onRankings())}
        >
          <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
            <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />
          </svg>
          M+ Rankings
        </a>

        <div className={`nav-section${raidsOpen ? ' open' : ''}`}>
          <button className="nav-section-title" onClick={() => setRaidsOpen((v) => !v)} aria-expanded={raidsOpen}>
            <span className="nav-section-label">
              <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" />
                <path d="m9 11 2 2 4-4" />
              </svg>
              Our Raids
              {Date.now() < OUR_RAIDS_NEW_UNTIL && <span className="new-pill">New</span>}
            </span>
            <span className={`chevron ${raidsOpen ? 'open' : ''}`}>▸</span>
          </button>
          {/* Always rendered, so the drop can animate open and shut. */}
          <div className="nav-section-body" inert={raidsOpen ? undefined : ''}>
            <div className="nav-section-inner">
              {OUR_RAIDS.map(({ view, label }) => (
                <a
                  key={view}
                  className={`nav-sublink ${selection?.view === view ? 'on' : ''}`}
                  href={selectionToHash({ view })}
                  onClick={inAppClick(() => ({ guides: onGuides, raids: onRaids, wrapped: onWrapped })[view]())}
                >
                  {label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      <nav className="raid-nav">
        {MAIN_RAIDS.map((raid) => (
          <RaidCard key={raid.name} raid={raid} selection={selection} onSelectBoss={onSelectBoss} />
        ))}
      </nav>

      {festive && <p className="xmas-greeting">Happy Winter Veil from the Crows</p>}
      <div className="sidebar-foot">
        <SnowDrift className="xmas-drift-side" />
        <a
          className={`sidebar-foot-link ${selection?.view === 'api' ? 'on' : ''}`}
          href={selectionToHash({ view: 'api' })}
          onClick={inAppClick(() => onApi())}
        >
          API
        </a>
        <FestiveSwitch />
      </div>
    </aside>
  )
}
