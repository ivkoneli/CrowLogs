import { useEffect, useMemo, useState } from 'react'
import { RAIDS, MAIN_RAIDS, OTHER_RAIDS, raidArt } from '../lib/raids.js'
import { searchPlayers, extraRaids } from '../lib/rankings.js'
import { searchMplusPlayers } from '../lib/mythicplus.js'
import { searchRaidPlayers } from '../lib/raidBests.js'
import { classColor } from '../lib/classes.js'
import { selectionToHash, inAppClick } from '../lib/router.js'
import logo from '../CrowsLogo.jpg'

const KNOWN_RAID_NAMES = RAIDS.map((r) => r.name)
// "New" pill on the Our Raids section until this date, then it goes away by itself.
const OUR_RAIDS_NEW_UNTIL = Date.parse('2027-01-20')
const OUR_RAIDS = [
  { view: 'guides', label: 'Raid Guides' },
  { view: 'raids', label: 'Raids' },
  { view: 'wrapped', label: 'Crows Wrapped' },
]

// One collapsible raid → boss list. Shared by the main sections and the
// "Other" drawer so both render identically.
function RaidGroup({ raid, selection, isOpen, onToggle, onSelectBoss }) {
  const art = raidArt(raid.name)
  return (
    <div className="raid-group">
      <button
        className={`raid-header${art ? ' has-art' : ''}`}
        style={art ? { '--raid-strip': `url(${art.strip})` } : undefined}
        onClick={() => onToggle(raid.name)}
      >
        <span className={`chevron ${isOpen ? 'open' : ''}`}>▸</span>
        <span>{raid.name}</span>
      </button>
      {isOpen && (
        <ul className="boss-list">
          {raid.bosses.map((boss) => {
            const active =
              selection?.view === 'boss' &&
              selection.boss === boss &&
              selection.raid === raid.name
            return (
              <li key={boss}>
                <button
                  className={`boss-item ${active ? 'active' : ''}`}
                  onClick={() => onSelectBoss(raid.name, boss)}
                >
                  <span className="boss-name">{boss}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default function Sidebar({ fights, selection, onSelectBoss, onSelectPlayer, onImport, onHome, onRankings, onGuides, onRaids, onWrapped, onApi, onClose }) {
  const [query, setQuery] = useState('')
  // Current progression starts expanded; everything under "Other" starts collapsed.
  const [openRaids, setOpenRaids] = useState(() => new Set(MAIN_RAIDS.map((r) => r.name)))
  const [otherOpen, setOtherOpen] = useState(false)
  // "Our Raids" starts folded, unless the page open is one of its own.
  const inOurRaids = OUR_RAIDS.some((o) => o.view === selection?.view)
  const [raidsOpen, setRaidsOpen] = useState(inOurRaids)
  useEffect(() => {
    if (inOurRaids) setRaidsOpen(true)
  }, [inOurRaids])

  // Retired raids plus any raid not in the registry (unrecognized encounters,
  // target dummies) share the "Other" drawer.
  const otherGroups = useMemo(
    () => [...OTHER_RAIDS, ...extraRaids(fights, KNOWN_RAID_NAMES)],
    [fights],
  )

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

  const matches = useMemo(() => {
    const out = logMatches.map((p) => ({ player: p, label: p, class: null, mplusOnly: false }))
    const seen = new Set(logMatches.map((p) => p.toLowerCase()))
    if (mplus.q && mplus.q === query.trim()) {
      for (const m of mplus.list) {
        if (out.length >= 8) break
        if (seen.has(m.player.toLowerCase())) continue
        seen.add(m.player.toLowerCase())
        out.push({ player: m.player, label: m.player, class: m.class, mplusOnly: !m.raider })
      }
    }
    return out
  }, [logMatches, mplus, query])

  const toggleRaid = (name) => {
    setOpenRaids((prev) => {
      const next = new Set(prev)
      next.has(name) ? next.delete(name) : next.add(name)
      return next
    })
  }

  return (
    <aside className="sidebar">
      <button className="nav-close" onClick={() => onClose?.()} aria-label="Close menu" title="Close menu">
        ✕
      </button>
      <div className="brand" onClick={() => onHome()} role="button" tabIndex={0} title="Home: best Mythic+ runs">
        <img className="brand-logo" src={logo} alt="Crows' Nest" />
        <span className="brand-name">CrowLogs</span>
      </div>

      <button className="import-btn" onClick={() => onImport()}>
        ＋ Import combat log
      </button>

      <a
        className={`nav-link ${selection?.view === 'mplus' ? 'on' : ''}`}
        href={selectionToHash({ view: 'mplus' })}
        onClick={inAppClick(() => onRankings())}
      >
        <span className="nav-link-icon" aria-hidden="true">
          🏆
        </span>
        M+ Rankings
      </a>

      <div className={`nav-section${raidsOpen ? ' open' : ''}`}>
        <button className="nav-section-title" onClick={() => setRaidsOpen((v) => !v)} aria-expanded={raidsOpen}>
          <span>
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

      <div className="search">
        <input
          type="text"
          placeholder="Search player…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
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

      <nav className="raid-nav">
        {MAIN_RAIDS.map((raid) => (
          <RaidGroup
            key={raid.name}
            raid={raid}
            selection={selection}
            isOpen={openRaids.has(raid.name)}
            onToggle={toggleRaid}
            onSelectBoss={onSelectBoss}
          />
        ))}

        {otherGroups.length > 0 && (
          <div className="other-section">
            <button
              className="raid-header other-header"
              onClick={() => setOtherOpen((v) => !v)}
            >
              <span className={`chevron ${otherOpen ? 'open' : ''}`}>▸</span>
              <span>Other</span>
            </button>
            {otherOpen && (
              <div className="other-body">
                {otherGroups.map((raid) => (
                  <RaidGroup
                    key={raid.name}
                    raid={raid}
                    selection={selection}
                    isOpen={openRaids.has(raid.name)}
                    onToggle={toggleRaid}
                    onSelectBoss={onSelectBoss}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      <a
        className={`sidebar-foot-link ${selection?.view === 'api' ? 'on' : ''}`}
        href={selectionToHash({ view: 'api' })}
        onClick={inAppClick(() => onApi())}
      >
        API
      </a>
    </aside>
  )
}
