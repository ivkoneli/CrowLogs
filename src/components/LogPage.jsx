import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { logSummary, raidTime, formatHours } from '../lib/rankings.js'
import { formatDuration } from '../parser.js'
import { deleteLog, discreditLog } from '../lib/store.js'
import { isAdmin, adminToken } from '../lib/admin.js'
import { HEROISM_ICON, REBIRTH_ICON } from '../lib/classes.js'
import { MeterHead, MeterRow, MetricToggle } from './Meter.jsx'
import LogSkeleton from './LogSkeleton.jsx'

// "Iplayretail 0:04" — a lust cast and how far into the fight it landed.
// Boss health left: one decimal under 10% (1.7%), whole numbers above (58%).
const fmtPct = (p) => `${p < 10 ? p.toFixed(1) : Math.round(p)}%`
const lustLabel = (l) => `${l.player.split('-')[0]} ${formatDuration(l.t * 1000)}`
const short = (name) => (name || '').split('-')[0]

// Combat resses on a pull, from every player's death list ({ t, res, by } entries; see
// parser.js): Rebirth, Soulstone and the like, cast by someone else. A self-res
// (Reincarnation) isn't a battle res and is left out. → [{ t, res, by, target }] by time.
function combatResses(rows) {
  const out = []
  for (const r of rows) for (const d of r.deaths || []) if (d.res && d.by) out.push({ t: d.t, res: d.res, by: d.by, target: r.player })
  return out.sort((a, b) => a.t - b.t)
}

// `focus` (optional) = { started }: open on the tab of the encounter with that start
// time (unique within a log) — set by ranking/history row clicks and by shared
// #/log/<id>/<started> URLs, where it arrives as a string. `onEncounterChange`
// reports tab switches so the address bar can keep pointing at the visible pull.
// `summary` (optional): an already-built log (logSummary's shape) to show instead of the
// upload `logId` — e.g. a week of raids merged from several uploads. It has no upload of its
// own, so the admin tools are off; `title`/`kicker` replace the heading lines and
// `nightOf(encounter)` labels the pull tabs by night.
export default function LogPage({ fights, logId, focus, onSelectPlayer, onEncounterChange, onBack, onDeleted, onChanged, summary = null, title = null, kicker = null, header = null, nightOf = null }) {
  const log = useMemo(() => summary || logSummary(fights, logId), [summary, fights, logId])
  const time = useMemo(() => raidTime(log.encounters), [log])
  const admin = isAdmin() && !summary
  const focusIndex = useMemo(() => {
    if (focus?.started == null) return 0
    return Math.max(0, log.encounters.findIndex((e) => String(e.started) === String(focus.started)))
  }, [log, focus])
  const [active, setActive] = useState(focusIndex)
  const [metric, setMetric] = useState('dps')
  const [rollback, setRollback] = useState(null) // { busy?, error? }

  // Re-aim the active tab if the page is reused for a different log/focus.
  useEffect(() => {
    setActive(focusIndex)
  }, [logId, focusIndex])

  // Owner-only rollback: removes every fight row from this import. Only rendered in admin
  // mode (see lib/admin.js) and uses the locally-stored token, which delete-log verifies
  // server-side — so the public never sees this and a stranger can't trigger it.
  const handleRollback = useCallback(async () => {
    if (!window.confirm('Permanently delete every fight from this log? This cannot be undone.')) return
    setRollback({ busy: true })
    try {
      const res = await deleteLog(logId, adminToken())
      onDeleted?.(res)
    } catch (e) {
      setRollback({ error: e.message || 'Delete failed.' })
    }
  }, [logId, onDeleted])
  // On a phone the pulls are one swipeable strip; keep the open one in view.
  const tabsRef = useRef(null)
  useEffect(() => {
    tabsRef.current?.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [active, logId])
  // Owner-only: take one player's results in this log off the boss rankings (a game bug
  // inflated them), or put them back. Covers every encounter of theirs in the log.
  const [marking, setMarking] = useState(null) // player being updated
  const handleDiscredit = useCallback(
    async (player, discredit) => {
      const name = player.split('-')[0]
      const ask = discredit
        ? `Leave ${name}'s results in this log off the boss rankings? They stay in the log and on the profile.`
        : `Put ${name}'s results in this log back on the boss rankings?`
      let reason = null
      if (discredit) {
        // The note shown when hovering the Unranked tag on their profile. Cancel = don't mark.
        reason = window.prompt(`${ask}\n\nWhat was wrong? (shown when hovering "Unranked")`, '')
        if (reason === null) return
      } else if (!window.confirm(ask)) return
      setMarking(player)
      try {
        await discreditLog(logId, player, discredit, adminToken(), reason)
        await onChanged?.()
      } catch (e) {
        setRollback({ error: e.message || 'Update failed.' })
      } finally {
        setMarking(null)
      }
    },
    [logId, onChanged],
  )
  const enc = log.encounters[active] || log.encounters[0]
  const rate = useCallback((r) => (metric === 'hps' ? r.hps : r.dps), [metric])
  // Difficulties present in this log (usually just one — e.g. "Mythic").
  const difficulty = [...new Set(log.encounters.map((e) => e.difficulty).filter(Boolean))].join(' / ')

  // Rows for the active encounter, ranked by the chosen meter.
  const rows = useMemo(() => {
    if (!enc) return []
    return [...enc.rows].filter((r) => rate(r) > 0).sort((a, b) => rate(b) - rate(a))
  }, [enc, rate])
  const maxValue = rows.length ? Math.max(...rows.map(rate), 1) : 1
  // From every row on the pull, not just the ones the active meter shows.
  const ress = useMemo(() => (enc ? combatResses(enc.rows) : []), [enc])

  // No encounters resolved yet for this logId — the fights are still landing (the analyze
  // overlay just cleared, or this is a cold open from a shared link). Show the content's
  // skeleton instead of a blank page so the layout doesn't pop in empty.
  if (!log.encounters.length) return <LogSkeleton />

  return (
    <div className="boss-page wide">
      <div className="log-topbar">
        {onBack && (
          <button className="back-link" onClick={onBack}>
            <span className="back-arrow">←</span> Back
          </button>
        )}
        {admin && (
          <button
            className="linkbtn rollback-link"
            onClick={handleRollback}
            disabled={rollback?.busy}
            title="Delete this entire log (admin)"
          >
            {rollback?.busy ? 'Deleting…' : '🗑 delete log'}
          </button>
        )}
      </div>
      {rollback?.error && <div className="error">{rollback.error}</div>}
      {header}
      <div className="page-head center">
        <h2 className="log-title">
          {title || (
            <>
              {log.raid || 'Combat'} {difficulty && <span className="title-diff">{difficulty}</span>} Log
            </>
          )}
        </h2>
        <p className="kills">
          {kicker || (
            <>
              {log.day} · {log.encounters.length} {log.encounters.length === 1 ? 'encounter' : 'encounters'}
              {log.encounters.length > 1 && ` · ${formatHours(time.total)} raid time (${formatHours(time.fights)} in boss fights)`}
            </>
          )}
        </p>
        {admin && (
          <p
            className="addon-coverage"
            title="Players confirmed running CrowLogsHelper this raid (broadcast or inspected via the addon), out of everyone in the log."
          >
            {log.addonCount}/{log.playerCount} ran the addon
          </p>
        )}
        <MetricToggle metric={metric} onChange={setMetric} />
      </div>

      {log.encounters.length > 1 && (
        <div className="tabbar log-tabs" ref={tabsRef}>
          {log.encounters.map((e, i) => {
            const night = nightOf?.(e)
            const newNight = night && (i === 0 || night !== nightOf(log.encounters[i - 1]))
            return [
              newNight && (
                <span key={`n-${night}`} className="tab-night">
                  {night}
                </span>
              ),
            <button
              key={e.key}
              className={`tab ${i === active ? 'active' : ''} ${e.kill ? '' : 'wipe'} ${e.reset ? 'reset' : ''}`}
              onClick={() => {
                setActive(i)
                onEncounterChange?.(e.started)
              }}
            >
              <span className="tab-num">{i + 1}</span>
              {e.boss}
              {!e.kill && (
                <span className="wipe-dot" title={e.bossPct != null ? `Wipe with ${e.bossPctOf || 'the boss'} at ${fmtPct(e.bossPct)}` : 'Wipe'}>
                  {e.bossPct != null ? fmtPct(e.bossPct) : '✕'}
                </span>
              )}
              {e.reset && (
                <span className="reset-dot" title={`Reset (a guess): ${e.reset}`}>
                  R
                </span>
              )}
            </button>,
            ]
          })}
        </div>
      )}

      {enc && (
        <div className="log-encounter">
          <div className="encounter-head">
            <h3>
              {enc.boss}
              {enc.kill ? (
                <span className="result-badge kill">Kill</span>
              ) : (
                <span className="result-badge wipe">
                  Wipe{enc.bossPct != null && ` · ${enc.bossPctOf ? 'Eye ' : ''}${fmtPct(enc.bossPct)}`}
                </span>
              )}
              {enc.reset && (
                <span className="result-badge reset" title={`A guess: ${enc.reset}`}>
                  Reset
                </span>
              )}
            </h3>
            <span className="kicker">
              {enc.difficulty} · {enc.day && `${enc.day} · `}{formatDuration(enc.duration)} · {rows.length}{' '}
              {rows.length === 1 ? 'player' : 'players'}
            </span>
            {!enc.kill && enc.bossPct != null && (
              <div className="boss-hp" title={`${enc.bossPctOf || 'Boss'} health left when the raid wiped (from the damage it took)`}>
                <span className="boss-hp-label">{enc.bossPctOf ? `${enc.bossPctOf} HP` : 'Boss HP'}</span>
                <span className="boss-hp-bar">
                  <span style={{ width: `${enc.bossPct}%` }} />
                </span>
                <span className="boss-hp-value">{fmtPct(enc.bossPct)} left</span>
              </div>
            )}
            {enc.bloodlust?.length > 0 && (
              <div className="lust-hint" title="Bloodlust / Heroism / Time Warp">
                <img className="lust-icon" src={HEROISM_ICON} alt="" />
                <span className="lust-label">Lust</span>
                {enc.bloodlust.map((l, i) => (
                  <span key={i} className="lust-cast">
                    {lustLabel(l)}
                  </span>
                ))}
              </div>
            )}
            {ress.length > 0 && (
              <div className="lust-hint" title="Combat resurrections (Rebirth, Soulstone, …), time into the pull">
                <img className="lust-icon" src={REBIRTH_ICON} alt="" />
                <span className="lust-label">Combat res</span>
                {ress.map((c, i) => (
                  <span key={i} className="lust-cast" title={`${c.res}: ${short(c.by)} ressed ${short(c.target)} at ${formatDuration(c.t * 1000)}`}>
                    {formatDuration(c.t * 1000)} {short(c.by)} → {short(c.target)}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="table-scroll">
            <table className="meter boss-meter">
              <MeterHead metric={metric} showTime={false} />
              <tbody>
                {rows.map((r, i) => (
                  <MeterRow
                    key={r.player}
                    rank={i + 1}
                    value={rate(r)}
                    maxValue={maxValue}
                    name={r.player}
                    klass={r.class}
                    spec={r.spec}
                    specIcon={r.specIcon}
                    race={r.race}
                    gender={r.gender}
                    faction={r.faction}
                    subLabel={r.spec ? [r.spec, r.class].filter(Boolean).join(' ') : null}
                    pet={r.pet}
                    // Admin-only data-provenance tag (inspect/armory; addon stays unmarked).
                    source={isAdmin() ? r.snapshotSrc : null}
                    action={
                      admin && !r.pet ? (
                        <button
                          className={`src-tag rank-toggle${r.discredited ? ' off' : ''}`}
                          disabled={marking === r.player}
                          title={
                            r.discredited
                              ? 'Off the boss rankings (whole log). Click to put back.'
                              : 'Take this player’s results in this log off the boss rankings (admin)'
                          }
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDiscredit(r.player, !r.discredited)
                          }}
                        >
                          {marking === r.player ? '…' : r.discredited ? 'unranked' : 'discredit'}
                        </button>
                      ) : null
                    }
                    potions={r.potions}
                    deaths={r.deaths}
                    ilvl={r.ilvl}
                    ilvlIsLive={r.ilvlIsLive}
                    talents={r.talents}
                    trinkets={r.trinkets}
                    legendaries={r.legendaries}
                    fightId={r.id}
                    metric={metric}
                    total={metric === 'hps' ? r.healing : r.damage}
                    duration={r.duration}
                    when={enc.day}
                    showTime={false}
                    onClick={() => onSelectPlayer(r.player)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
