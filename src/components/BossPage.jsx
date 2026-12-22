import { useEffect, useMemo, useState } from 'react'
import { bossRanking, realmsIn, realmOf, killCount, groupBySpec, difficultiesFor, DIFFICULTY_ORDER } from '../lib/rankings.js'
import { getRaidBoard } from '../lib/raidBests.js'
import { isShared } from '../lib/store.js'
import { classColor, roleOf } from '../lib/classes.js'
import { useLoadFailure } from '../lib/netStatus.js'
import FilterBar from './FilterBar.jsx'
import { Pager, PagerSpace } from './MythicPlusCard.jsx'
import { MeterHead, MeterRow, MetricToggle, SkeletonMeterRows } from './Meter.jsx'

// Opens on Mythic; "All difficulties" is still in the dropdown.
const EMPTY = { difficulty: 'Mythic', class: null, spec: null, role: null, faction: null, realm: null }
// Realm slugs a player key can carry (the board's realm filter).
const REALMS = ['evermoon', 'tauri', 'wod']
// Overall board: players per page (fetched a page at a time). By spec still loads the top 500.
const PAGE_SIZE = 25
// Bosses whose rankings come from uploaded logs only (Tauri over-credits Shimmering Feather
// users on Elerethe). Their board shows Tauri's numbers too unless "Trusted logs only" is on.
const LOG_ONLY_BOSSES = new Set(['Elerethe Renferal'])

// Map a ranking record to the shared MeterRow for the active metric. Clicking the
// name opens the player's profile; clicking anywhere else on the row opens the log
// this parse came from, on the matching encounter (only kills from an uploaded log have one).
function rowProps(r, rank, maxValue, metric, onSelectPlayer, onSelectLog) {
  return {
    rank,
    leaderboard: true,
    value: metric === 'hps' ? r.hps : r.dps,
    maxValue,
    name: r.player,
    klass: r.class,
    spec: r.spec,
    specIcon: r.specIcon,
    race: r.race,
    gender: r.gender,
    faction: r.faction,
    subLabel: r.spec ? [r.spec, r.class].filter(Boolean).join(' ') : null,
    pet: r.pet,
    potions: r.potions,
    ilvl: r.ilvl,
    ilvlIsLive: r.ilvlIsLive === true,
    talents: r.talents,
    trinkets: r.trinkets,
    legendaries: r.legendaries,
    fightId: r.id,
    metric,
    total: metric === 'hps' ? r.healing : r.damage,
    duration: r.duration,
    when: r.day,
    source: r.untrusted ? 'untrusted' : null,
    onClick: () => onSelectPlayer(r.player),
    onRowClick: r.logid ? () => onSelectLog(r.logid, { started: r.started }) : undefined,
  }
}

export default function BossPage({ fights, killCounts, raid, boss, onSelectPlayer, onSelectLog }) {
  const [filter, setFilter] = useState(EMPTY)
  const [bySpec, setBySpec] = useState(false)
  const [metric, setMetric] = useState('dps')
  const [page, setPage] = useState(1)
  const [trustedOnly, setTrustedOnly] = useState(false)
  const logOnly = LOG_ONLY_BOSSES.has(boss)
  const trusted = !logOnly || trustedOnly
  const difficulty = filter.difficulty
  const rate = (r) => (metric === 'hps' ? r.hps : r.dps)

  // Server-wide board (every Tauri kill + uploaded logs), filtered on the server. Without
  // Supabase (local-only mode) the uploaded fights are ranked in the browser as before.
  const [board, setBoard] = useState({ key: null, rows: [], total: 0, error: '' })
  const [attempt, setAttempt] = useState(0) // bumped by the notice's Try again
  const boardKey = JSON.stringify([raid, boss, metric, filter, bySpec, page, trusted])
  // Any other change starts over on page 1.
  useEffect(() => setPage(1), [raid, boss, metric, filter, bySpec, trusted])
  useEffect(() => {
    if (!isShared) return
    let cancelled = false
    const paged = { limit: bySpec ? 500 : PAGE_SIZE, offset: bySpec ? 0 : (page - 1) * PAGE_SIZE }
    getRaidBoard({ raid, boss, difficulty: filter.difficulty, metric, filter, trusted, ...paged })
      .then((b) => !cancelled && setBoard({ key: boardKey, ...b, error: '' }))
      .catch((e) => !cancelled && setBoard({ key: boardKey, rows: [], total: 0, error: e.message }))
    return () => {
      cancelled = true
    }
  }, [raid, boss, metric, filter, bySpec, page, trusted, boardKey, attempt])
  const loading = isShared && (board.key !== boardKey || !!board.error) // a failed load keeps its skeleton
  useLoadFailure(board.key === boardKey ? board.error : '', () => {
    setBoard((b) => ({ ...b, error: '', key: null }))
    setAttempt((n) => n + 1)
  })

  // A board row from an uploaded log is matched to that fight: its id (hovering shows the
  // per-spell breakdown) and, where the stored best lacks them, the fight's merged build —
  // e.g. the live armory ilvl (flagged as such) for a pull that never froze one.
  const fightOf = useMemo(() => {
    const m = new Map()
    for (const f of fights) if (f.raid === raid && f.boss === boss && f.logid) m.set(`${f.logid}|${f.started}|${f.player.toLowerCase()}`, f)
    return m
  }, [fights, raid, boss])

  const localRanking = useMemo(
    () => (isShared ? [] : bossRanking(fights, raid, boss, difficulty, metric)),
    [fights, raid, boss, difficulty, metric],
  )
  const filtered = useMemo(() => {
    if (isShared) {
      return board.rows.map((r) => {
        const f = r.logid ? fightOf.get(`${r.logid}|${r.started}|${r.player.toLowerCase()}`) : null
        if (!f) return { ...r, id: null }
        return {
          ...r,
          id: f.id,
          ilvl: r.ilvl ?? f.ilvl ?? null,
          ilvlIsLive: r.ilvl == null && f.ilvlIsLive === true,
          talents: r.talents?.length ? r.talents : f.talents,
          trinkets: r.trinkets?.length ? r.trinkets : f.trinkets,
          legendaries: r.legendaries?.length ? r.legendaries : f.legendaries ?? r.legendaries,
          specIcon: f.specIcon,
          potions: f.potions,
        }
      })
    }
    return localRanking.filter((r) => {
      if (filter.class && r.class !== filter.class) return false
      if (filter.spec && r.spec !== filter.spec) return false
      if (filter.role && roleOf(r.class, r.spec) !== filter.role) return false
      if (filter.faction && r.faction !== filter.faction) return false
      if (filter.realm && realmOf(r.player) !== filter.realm) return false
      return true
    })
  }, [board.rows, fightOf, localRanking, filter])

  // Difficulties and kill counts: server-wide when shared (raid_kill_counts), else the logs'.
  const counts = useMemo(() => (killCounts || []).filter((k) => k.raid === raid && k.boss === boss), [killCounts, raid, boss])
  const difficulties = useMemo(() => {
    if (!isShared) return difficultiesFor(fights, raid, boss)
    const set = new Set([...counts.map((k) => k.difficulty), ...difficultiesFor(fights, raid, boss)])
    return [...set].sort((a, b) => DIFFICULTY_ORDER.indexOf(a) - DIFFICULTY_ORDER.indexOf(b))
  }, [counts, fights, raid, boss])
  const kills = isShared
    ? counts.filter((k) => !difficulty || k.difficulty === difficulty).reduce((s, k) => s + k.kills, 0)
    : killCount(fights, raid, boss, difficulty)
  const realms = isShared ? REALMS : realmsIn(localRanking)
  // Nothing on this difficulty at all (as opposed to nothing matching the other filters).
  const { difficulty: _d, ...others } = filter
  const empty = isShared ? !loading && board.total === 0 && !Object.values(others).some(Boolean) : localRanking.length === 0

  // Overall view pages: the server already sent just this page; local mode slices here.
  const pageStart = (page - 1) * PAGE_SIZE
  const shown = isShared ? filtered : filtered.slice(pageStart, pageStart + PAGE_SIZE)
  const pages = Math.max(1, Math.ceil((isShared ? board.total : filtered.length) / PAGE_SIZE))

  const maxValue = filtered.length ? Math.max(...filtered.map(rate), 1) : 1
  const groups = useMemo(() => (bySpec ? groupBySpec(filtered, metric) : null), [bySpec, filtered, metric])

  return (
    <div className="boss-page wide">
      <FilterBar filter={filter} onFilter={setFilter} realms={realms} difficulties={difficulties} />

      <div className="page-head center">
        <h2>
          {boss} <span className="title-diff">{difficulty || 'All Difficulties'}</span>
        </h2>
        <p className="kills">
          {isShared && !killCounts ? <span className="sk sk-kills" /> : `${kills} ${kills === 1 ? 'Kill' : 'Kills'}`}
        </p>
        <div className="meter-controls">
          <MetricToggle metric={metric} onChange={setMetric} />
          <div className="view-toggle">
            <button className={`seg ${!bySpec ? 'on' : ''}`} onClick={() => setBySpec(false)}>
              Overall
            </button>
            <button className={`seg ${bySpec ? 'on' : ''}`} onClick={() => setBySpec(true)}>
              By spec
            </button>
          </div>
          {logOnly && isShared && (
            <button
              type="button"
              role="switch"
              aria-checked={trustedOnly}
              className={`trusted-toggle ${trustedOnly ? 'on' : ''}`}
              onClick={() => setTrustedOnly((v) => !v)}
              title="Tauri over-credits Shimmering Feather users on this boss. On, the board only shows numbers from uploaded logs (what profiles and ranks always use)."
            >
              <svg className="trusted-shield" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" />
                <path className="tick" d="m8.5 12 2.5 2.5 4.5-5" />
              </svg>
              <span>Trusted logs only</span>
              <span className="trusted-track">
                <span className="trusted-knob" />
              </span>
            </button>
          )}
        </div>
      </div>

      {loading && !board.rows.length ? (
        // The board's own table, shimmering: no layout jump when the rows land.
        <div aria-busy="true" aria-label="Loading rankings">
          <div className="table-scroll">
            <table className="meter boss-meter">
              <MeterHead metric={metric} />
              <tbody>
                <SkeletonMeterRows rows={PAGE_SIZE} />
              </tbody>
            </table>
          </div>
          {!bySpec && <PagerSpace />}
        </div>
      ) : empty ? (
        <div className="empty-state">
          <p>No {difficulty ? `${difficulty} ` : ''}kills of this boss recorded yet.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <p>No parses match these filters yet.</p>
        </div>
      ) : (
        <div className={loading ? 'board-refreshing' : undefined}>
          {bySpec ? (
            groups.map((g) => {
              const gMax = Math.max(...g.rows.map(rate), 1)
              return (
                <div key={g.label} className="spec-section">
                  <h3 className="spec-section-head" style={g.class ? { color: classColor(g.class) } : undefined}>
                    {g.label} <span className="muted">· {g.rows.length}</span>
                  </h3>
                  <div className="table-scroll">
                    <table className="meter boss-meter">
                      <MeterHead metric={metric} />
                      <tbody>
                        {g.rows.map((r, i) => (
                          <MeterRow key={r.player} {...rowProps(r, i + 1, gMax, metric, onSelectPlayer, onSelectLog)} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })
          ) : (
            <div className="table-scroll">
              <table className="meter boss-meter">
                <MeterHead metric={metric} />
                <tbody>
                  {shown.map((r, i) => (
                    <MeterRow key={r.player} {...rowProps(r, pageStart + i + 1, maxValue, metric, onSelectPlayer, onSelectLog)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!bySpec && <Pager page={page} pages={pages} onChange={setPage} />}
          {bySpec && isShared && board.total > filtered.length && (
            <p className="muted small board-more">
              Showing the top {filtered.length.toLocaleString('en-US')} of {board.total.toLocaleString('en-US')} players. Use the
              filters to narrow it down.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
