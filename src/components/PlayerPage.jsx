import { useEffect, useMemo, useState } from 'react'
import { MAIN_RAIDS } from '../lib/raids.js'
import { playerSummary, playerProfile, playerLogs } from '../lib/rankings.js'
import { formatDps, formatDuration } from '../parser.js'
import { classColor, specsOf, specIconUrl, roleOf } from '../lib/classes.js'
import { MetricToggle } from './Meter.jsx'
import TalentStrip from './TalentStrip.jsx'
import FactionIcon from './FactionIcon.jsx'
import { SpecRaceSlots } from './IconSlots.jsx'
import { useLoadFailure } from '../lib/netStatus.js'
import PlayerGear from './PlayerGear.jsx'
import MythicPlusCard from './MythicPlusCard.jsx'
import SpecTabs from './SpecTabs.jsx'
import { charKey } from '../lib/characters.js'
import { getPlayerBests, cachedPlayerBests, playerBestSummary } from '../lib/raidBests.js'
import { SantaHat, ChristmasRaiderBadge } from './Festive.jsx'
import { isChristmasKill } from '../lib/festive.js'
import { realDate } from '../lib/raidWeeks.js'
import { isShared } from '../lib/store.js'

// Difficulty sections inside the Rankings tab (hardest first).
const DIFF_TABS = ['Mythic', 'Heroic', 'Normal', 'LFR']

const rankClass = (rank) => {
  if (rank === 1) return 'gold'
  if (rank === 2) return 'silver'
  if (rank === 3) return 'bronze'
  return ''
}

// One raid's per-boss ranking for the selected difficulty + metric. `klass` colors
// the bars; `valueLabel` is the rate column header (DPS / Heals / Absorbs).
// Shared mode ranks the player's server-wide bests (every Tauri kill + uploaded logs);
// local-only mode ranks the uploaded fights in the browser.
function RaidRankCard({ fights, bests, player, raid, difficulty, metric, spec, klass, valueLabel, onSelectBoss, loading = false }) {
  const rows = isShared
    ? playerBestSummary(bests, raid.name, raid.bosses, difficulty, metric, spec)
    : playerSummary(fights, player, raid.name, raid.bosses, difficulty, metric, spec)
  const rate = (rec) => (metric === 'hps' ? rec.hps : rec.dps)
  const ranked = rows.filter((r) => r.record)
  // Each bar is the player's share of rank 1 on that boss (300k vs a 600k #1 = half full).
  // Rows without a known #1 (an older cached copy) fall back to their own best boss.
  const ownBest = ranked.length ? Math.max(...ranked.map((r) => rate(r.record)), 1) : 1
  const barPct = (r) => Math.min(100, (rate(r.record) / Math.max(r.top || ownBest, rate(r.record), 1)) * 100)
  const barBg = klass
    ? `linear-gradient(90deg, ${classColor(klass)}33, ${classColor(klass)}cc)`
    : undefined

  return (
    <div className="player-card">
      <div className="card-head">
        <h3>{raid.name}</h3>
        {loading && !ranked.length ? (
          <span className="sk sk-cell sk-sm" aria-hidden="true" />
        ) : (
          <span className="muted">
            {ranked.length} of {raid.bosses.length} bosses
          </span>
        )}
      </div>
      <div className="table-scroll peek-scroll">
      <table className="meter rank-meter">
        <thead>
          <tr>
            <th>Boss</th>
            <th className="num">{valueLabel}</th>
            <th className="num">Rank</th>
            <th className="num">Duration</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { boss, record, rank, total } = row
            return (
            <tr key={boss}>
              <td className="name-cell">
                <div className="bar-wrap">
                  <div
                    className="bar"
                    style={{ width: record ? `${barPct(row)}%` : '0%', background: record ? barBg : undefined }}
                  />
                  <button className="name link" onClick={() => onSelectBoss(raid.name, boss)}>
                    {boss}
                  </button>
                </div>
              </td>
              {record ? (
                <>
                  <td className="num strong">{formatDps(rate(record))}</td>
                  <td className="num">
                    {rank ? (
                      <span className={`rank-pill ${rankClass(rank)}`}>
                        #{rank}
                        <span className="of">/ {total}</span>
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="num muted">{formatDuration(record.duration)}</td>
                </>
              ) : loading ? (
                // Server bests still on their way: shimmer, not a premature "no kill".
                <>
                  <td className="num">
                    <span className="sk sk-cell sk-sm" />
                  </td>
                  <td className="num">
                    <span className="sk sk-cell sk-sm" />
                  </td>
                  <td className="num">
                    <span className="sk sk-cell sk-sm" />
                  </td>
                </>
              ) : (
                <>
                  <td className="num muted">—</td>
                  <td className="num muted">—</td>
                  <td className="num muted">no kill</td>
                </>
              )}
            </tr>
            )
          })}
        </tbody>
      </table>
      </div>
    </div>
  )
}

// What an armory refresh changed, in a few words ('' = nothing).
function armoryChanges(before, after) {
  const out = []
  if (before.ilvl !== after.ilvl && after.ilvl != null) out.push(before.ilvl != null ? `ilvl ${before.ilvl} → ${after.ilvl}` : `ilvl ${after.ilvl}`)
  if (before.spec !== after.spec && after.spec) out.push(`now ${after.spec}`)
  if ((before.guild || '') !== (after.guild || '')) out.push(after.guild ? `guild <${after.guild}>` : 'left the guild')
  const had = new Set((before.gear || []).map((g) => `${g.id}|${g.ilvl}`))
  const items = (after.gear || []).filter((g) => !had.has(`${g.id}|${g.ilvl}`)).length
  if (items) out.push(`${items} ${items === 1 ? 'item' : 'items'} changed`)
  if (JSON.stringify(before.talents || []) !== JSON.stringify(after.talents || [])) out.push('new talents')
  return out.join(', ')
}

export default function PlayerPage({ fights, characters, player, onSelectBoss, onSelectLog, onSelectPlayer, onUpdateProfile, onSelectRankings }) {
  const [tab, setTab] = useState('rankings')
  // null = not picked by hand: the page opens on the hardest difficulty they have a kill on.
  const [pickedDiff, setDiff] = useState(null)
  // null = not picked by hand: healers with healing logs open on Healing, everyone else on DPS.
  const [pickedHistMetric, setHistMetric] = useState(null)
  const [histSpec, setHistSpec] = useState(null) // null = All specs
  const [killsOnly, setKillsOnly] = useState(false)
  const [pickedRankMetric, setRankMetric] = useState(null)
  const [rankSpec, setRankSpec] = useState(null) // null = All specs
  const [updating, setUpdating] = useState(false)
  const [updateMsg, setUpdateMsg] = useState(null) // { ok, msg }
  const character = useMemo(
    () => (characters || []).find((c) => charKey(c.key || c.name) === charKey(player)) || null,
    [characters, player],
  )
  // Server-wide bests + ranks (raid_player_bests). { player, rows } so a profile never
  // shows the previous player's bests while the next one loads.
  // The browser's remembered copy shows at once; the fresh one replaces it when it lands,
  // and a failed fetch keeps the remembered copy instead of an empty profile.
  const [bestsState, setBestsState] = useState({ player: null, rows: [] })
  const [bestsError, setBestsError] = useState(null)
  const [attempt, setAttempt] = useState(0) // bumped by the notice's Try again
  useLoadFailure(bestsError, () => setAttempt((n) => n + 1))
  useEffect(() => {
    if (!isShared) return
    setBestsError(null)
    let cancelled = false
    getPlayerBests(player)
      .then((rows) => !cancelled && setBestsState({ player, rows }))
      .catch((e) => {
        if (cancelled) return
        const rows = cachedPlayerBests(player)
        if (rows) setBestsState({ player, rows })
        else setBestsError(e.message || 'Request failed.')
      })
    return () => {
      cancelled = true
    }
  }, [player, attempt])
  // Nothing to show yet: no fresh copy for this player and none remembered in this browser.
  const bestsLoading = isShared && bestsState.player !== player && !cachedPlayerBests(player)
  const bests = useMemo(
    () => (bestsState.player === player ? bestsState.rows : (isShared && cachedPlayerBests(player)) || []),
    [bestsState, player],
  )
  // A raider seen only on Tauri (no uploaded log, never scraped): the header comes from
  // their highest-ilvl best (their most recent gear), with the build Tauri recorded then.
  const profile = useMemo(() => {
    const p = playerProfile(fights, player, character)
    if (p.class || !bests.length) return p
    const b = bests.reduce((a, x) => ((x.ilvl || 0) > (a.ilvl || 0) ? x : a))
    return { ...p, class: b.class, spec: b.spec, race: b.race, gender: b.gender, faction: b.faction, guild: b.guild, ilvl: b.ilvl, talents: b.talents || [] }
  }, [fights, player, character, bests])
  const logs = useMemo(() => playerLogs(fights, player), [fights, player])
  // Mythic first, then Heroic, Normal, LFR: the first one with a kill in a listed raid, so
  // a player with no Mythic logs lands on their Heroic rankings instead of an empty table.
  const autoDiff = useMemo(() => {
    const raids = new Set(MAIN_RAIDS.map((r) => r.name))
    const killed = new Set(logs.filter((l) => l.kill !== false && raids.has(l.raid)).map((l) => l.difficulty))
    for (const b of bests) if (raids.has(b.raid)) killed.add(b.difficulty)
    return DIFF_TABS.find((d) => killed.has(d)) || DIFF_TABS[0]
  }, [logs, bests])
  const diff = pickedDiff ?? autoDiff
  const autoMetric = useMemo(() => {
    if (roleOf(profile.class, profile.spec) !== 'healer') return 'dps'
    const healed = bests.some((b) => b.metric === 'hps') || logs.some((l) => l.hps > 0)
    return healed ? 'hps' : 'dps'
  }, [profile.class, profile.spec, bests, logs])
  const rankMetric = pickedRankMetric ?? autoMetric
  const histMetric = pickedHistMetric ?? autoMetric
  // A hand-picked difficulty / metric belongs to the profile it was picked on.
  useEffect(() => {
    setDiff(null)
    setRankMetric(null)
    setHistMetric(null)
  }, [player])

  // All of the class's specs (not just ones with logs) for the spec sub-tabs.
  const classSpecs = useMemo(
    () => specsOf(profile.class).map((s) => ({ spec: s.name, role: s.role, icon: specIconUrl(profile.class, s.name) })),
    [profile.class],
  )
  // The healing button is labelled by the selected spec's role; no role gating —
  // Damage/Healing is always available (a healer's damage / a dps's offheal both count).
  const healLabelFor = (s) => {
    const r = classSpecs.find((x) => x.spec === s)?.role
    return r === 'tank' ? 'Absorbs' : r === 'healer' ? 'Heals' : 'Healing'
  }

  // History logs filtered by the selected spec, newest-first (playerLogs already sorts
  // by time). The metric toggle only changes which value column shows, not the order.
  // "Kills only" drops wipes; a pull with no kill flag (older imports) counts as a kill.
  const histLogs = useMemo(
    () => logs.filter((l) => (!histSpec || l.spec === histSpec) && (!killsOnly || l.kill !== false)),
    [logs, histSpec, killsOnly],
  )

  // Group the (spec-filtered) history by the log each encounter came from — one
  // collapsible section per import (raid · difficulty · date), newest first — so a
  // player with many encounters across a few raid nights stays compact.
  const histGroups = useMemo(() => {
    const byLog = new Map()
    for (const log of histLogs) {
      let g = byLog.get(log.logId)
      if (!g) {
        g = { logId: log.logId, raid: log.raid, day: log.day, started: log.started, diffs: new Set(), encounters: [] }
        byLog.set(log.logId, g)
      }
      g.diffs.add(log.difficulty)
      if (log.started > g.started) g.started = log.started
      g.encounters.push(log)
    }
    return [...byLog.values()].sort((a, b) => b.started - a.started)
  }, [histLogs])

  // Distinct imported logs (ignores the spec filter) — drives the History tab count.
  // Any kill logged Dec 20 – Jan 2 (Christmas Raider badge).
  const christmasKill = useMemo(
    () => logs.some((l) => l.kill !== false && l.started && isChristmasKill(realDate(l.started))),
    [logs],
  )
  const logCount = useMemo(() => new Set(logs.map((l) => l.logId)).size, [logs])

  // Which log sections are expanded. `null` = untouched → default to the newest open.
  const [openLogs, setOpenLogs] = useState(null)
  const defaultOpen = () => new Set(histGroups.slice(0, 1).map((g) => g.logId))
  const openSet = openLogs ?? defaultOpen()
  const toggleLog = (logId) =>
    setOpenLogs((prev) => {
      const next = new Set(prev ?? defaultOpen())
      next.has(logId) ? next.delete(logId) : next.add(logId)
      return next
    })

  // Auto-clear the update status after 8s (the reserved row stays, so tables
  // below don't shift when it appears/disappears).
  useEffect(() => {
    if (!updateMsg) return
    const t = setTimeout(() => setUpdateMsg(null), 8000)
    return () => clearTimeout(t)
  }, [updateMsg])

  const handleUpdate = async () => {
    if (!onUpdateProfile || updating) return
    setUpdating(true)
    setUpdateMsg(null)
    try {
      const data = await onUpdateProfile(player)
      const now = data?.updated?.[0]
      const changed = now && character ? armoryChanges(character, now) : null
      setUpdateMsg({
        ok: true,
        msg: changed ? `✓ Updated: ${changed}` : changed === '' ? '✓ Checked the armory just now, nothing changed' : '✓ Updated from the armory',
      })
    } catch (e) {
      setUpdateMsg({ ok: false, msg: e.message || 'Update failed.' })
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className={`player-page player-layout ${updating ? 'is-updating' : ''}`} aria-busy={updating}>
      <div className="player-main">
      <div className="page-head">
        <span className="kicker">Player</span>
        <h2 style={profile.class ? { color: classColor(profile.class) } : undefined}>
          {profile.faction && <FactionIcon faction={profile.faction} size={26} title={profile.faction} />}
          <span className="xmas-hat-host">
            <SpecRaceSlots
              klass={profile.class}
              spec={profile.spec}
              specIcon={profile.specIcon}
              race={profile.race}
              gender={profile.gender}
              size={20}
            />
            <SantaHat className="mini" />
          </span>
          {player}
        </h2>
        <div className="player-meta">
          {profile.guild && <span className="meta-item guild">&lt;{profile.guild}&gt;</span>}
          {profile.spec && (
            <span className="meta-item">
              {profile.spec} {profile.class}
            </span>
          )}
          <span className="meta-item ilvl-badge">
            {profile.ilvl != null ? `${profile.ilvl} ilvl` : 'ilvl —'}
          </span>
          <ChristmasRaiderBadge show={christmasKill} />
          {profile.faction && (
            <span className={`meta-item faction-${profile.faction.toLowerCase()}`}>{profile.faction}</span>
          )}
          {profile.talents.length > 0 && (
            <span className="meta-talents">
              <span className="meta-label">Talents</span>
              <TalentStrip talents={profile.talents} klass={profile.class} spec={profile.spec} />
            </span>
          )}
          {onUpdateProfile && (
            <button className="update-profile-btn" onClick={handleUpdate} disabled={updating}>
              {updating ? 'Updating…' : '↻ Update profile'}
            </button>
          )}
        </div>
        <div className="update-status">
          {updateMsg && <span className={updateMsg.ok ? 'ok' : 'bad'}>{updateMsg.msg}</span>}
        </div>
      </div>

      <div className="tabbar">
            <button className={`tab ${tab === 'rankings' ? 'active' : ''}`} onClick={() => setTab('rankings')}>
              Rankings
            </button>
            <button className={`tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
              History {logCount ? `(${logCount})` : ''}
            </button>
          </div>

          {tab === 'rankings' && (
            <>
              <div className="rank-controls">
                <div className="diff-subtabs">
                  {DIFF_TABS.map((d) => (
                    <button
                      key={d}
                      className={`seg ${diff === d ? 'on' : ''}`}
                      onClick={() => setDiff(d)}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                {classSpecs.length > 0 && <SpecTabs specs={classSpecs} value={rankSpec} onChange={setRankSpec} />}
                <MetricToggle
                  metric={rankMetric}
                  onChange={setRankMetric}
                  healLabel={rankSpec ? healLabelFor(rankSpec) : 'Healing'}
                />
              </div>
              {MAIN_RAIDS.map((raid) => (
                <RaidRankCard
                  key={raid.name}
                  fights={fights}
                  bests={bests}
                  player={player}
                  raid={raid}
                  difficulty={diff}
                  metric={rankMetric}
                  spec={rankSpec}
                  klass={profile.class}
                  valueLabel={rankMetric === 'hps' ? (rankSpec ? healLabelFor(rankSpec) : 'Healing') : 'DPS'}
                  onSelectBoss={onSelectBoss}
                  loading={bestsLoading}
                />
              ))}
              {/* M+ comes from the Tauri armory mirror, not logs, so the difficulty /
                  spec / metric controls above don't apply to it. */}
              <MythicPlusCard
                key={player}
                player={player}
                klass={profile.class}
                onSelectPlayer={onSelectPlayer}
                onSelectRankings={onSelectRankings}
              />
            </>
          )}

          {tab === 'history' && (
            <div className="player-card">
              {logs.length === 0 ? (
                <div className="empty-state">
                  <p>No logs recorded for {player} yet. Imported logs they appear in will show here.</p>
                </div>
              ) : (
                <>
                  <div className="hist-controls">
                    {classSpecs.length > 0 && <SpecTabs specs={classSpecs} value={histSpec} onChange={setHistSpec} />}
                    <MetricToggle
                      metric={histMetric}
                      onChange={setHistMetric}
                      healLabel={histSpec ? healLabelFor(histSpec) : 'Healing'}
                    />
                    <label className="hist-kills-only">
                      <input type="checkbox" checked={killsOnly} onChange={(e) => setKillsOnly(e.target.checked)} />
                      Kills only
                    </label>
                  </div>
                  {histGroups.length === 0 ? (
                    <div className="empty-state">
                      <p>No {histSpec ? `${histSpec} ` : ''}{killsOnly ? 'kills' : 'logs'} for {player} yet.</p>
                    </div>
                  ) : (
                    histGroups.map((g) => {
                      const isOpen = openSet.has(g.logId)
                      const valueLabel = histMetric === 'hps' ? (histSpec ? healLabelFor(histSpec) : 'Healing') : 'DPS'
                      return (
                        <div key={g.logId} className="hist-group">
                          <button
                            className={`hist-group-head ${isOpen ? 'open' : ''}`}
                            onClick={() => toggleLog(g.logId)}
                          >
                            <span className={`chevron ${isOpen ? 'open' : ''}`}>▸</span>
                            <span className="hist-group-title">{g.raid || 'Combat'}</span>
                            <span className="hist-group-diff">{[...g.diffs].join(' / ')}</span>
                            <span className="hist-group-date">{g.day}</span>
                            <span className="hist-group-count">
                              {g.encounters.length} {g.encounters.length === 1 ? 'encounter' : 'encounters'}
                            </span>
                          </button>
                          {isOpen && (
                            <div className="table-scroll peek-scroll">
                            <table className="meter hist-meter">
                              <thead>
                                <tr>
                                  <th>Encounter</th>
                                  {!histSpec && <th className="spec-col">Spec</th>}
                                  <th className="num">{valueLabel}</th>
                                  <th className="num dur-col">Duration</th>
                                  <th className="num when-col">When</th>
                                </tr>
                              </thead>
                              <tbody>
                                {g.encounters.map((log) => (
                                  <tr
                                    key={log.id}
                                    className="log-row"
                                    onClick={() => onSelectLog(log.logId, { started: log.started })}
                                  >
                                    <td className="name-cell">
                                      <button className="name link boss-link">{log.boss}</button>
                                      <span className="spec-tag">{log.difficulty}</span>
                                      {log.kill === false ? (
                                        <span className="result-badge wipe sm">Wipe</span>
                                      ) : (
                                        <span className="result-badge kill sm">Kill</span>
                                      )}
                                      {log.discredited && (
                                        <span
                                          className="result-badge unranked sm"
                                          title={`${log.discreditReason || 'A game bug inflated this result'} · left off the boss rankings`}
                                        >
                                          Unranked
                                        </span>
                                      )}
                                    </td>
                                    {!histSpec && (
                                      <td className="muted">
                                        <span className="spec-cell">
                                          {log.specIcon && <img className="spec-tab-icon" src={log.specIcon} alt="" />}
                                          <span className="spec-name">{log.spec || '—'}</span>
                                        </span>
                                      </td>
                                    )}
                                    <td className="num strong">
                                      {formatDps(histMetric === 'hps' ? log.hps : log.dps)}
                                    </td>
                                    <td className="num muted">{formatDuration(log.duration)}</td>
                                    <td className="num muted">{log.day}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </>
              )}
            </div>
          )}
      </div>

      <PlayerGear profile={profile} />
    </div>
  )
}
