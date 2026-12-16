import { useMemo } from 'react'
import LogPage from './LogPage.jsx'
import { crowsWeeks, wrappedWeeks, crowsLogs, realDate, fmtNight, fmtRange, shortBoss, WRAPPED } from '../lib/raidWeeks.js'
import { DIFFICULTIES } from '../lib/raids.js'
import { selectionToHash, inAppClick } from '../lib/router.js'

const EVENING = 6 * 3600000 // a pull after midnight belongs to the evening before
const nightOf = (e) => fmtNight(new Date(realDate(e.started).getTime() - EVENING))
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// "Nythendra & Ursoc first kill" / "Elerethe, Il'gynoth & Cenarius first kills".
function firstKillLine(bosses) {
  if (!bosses.length) return null
  const names = bosses.map(shortBoss)
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
  return `${list} first kill${names.length > 1 ? 's' : ''}`
}

function weekKicker(w) {
  const parts = [w.nights.map(fmtNight).join(' + '), plural(w.pulls, 'pull'), plural(w.wipes, 'wipe'), plural(w.kills, 'kill')]
  if (w.logIds.length && w.logIds.every((id) => id.startsWith('log_tauri_'))) parts.push('kills only: this night wasn’t logged')
  return parts.join(' · ')
}

function WeekLog({ week, difficulty, fights, onSelectPlayer, header }) {
  if (!week?.log) {
    return (
      <>
        {header}
        <div className="rw-empty">
          <strong>No raid logged in week {week?.n}</strong>
          <span>{week ? fmtRange(week) : ''}: no upload and no kill on Tauri, so there is nothing to show.</span>
        </div>
      </>
    )
  }
  return (
    <LogPage
      key={week.log.logId}
      fights={fights}
      summary={week.log}
      header={header}
      title={
        <>
          {week.log.raid} <span className="title-diff">{difficulty}</span> · Week {week.n}
        </>
      }
      kicker={weekKicker(week)}
      nightOf={nightOf}
      onSelectPlayer={onSelectPlayer}
    />
  )
}

// ── Crows Wrapped: the progression weeks, every one a tile ───────────────────────
function Wrapped({ fights, week, onNavigate, onSelectPlayer }) {
  const weeks = useMemo(() => wrappedWeeks(fights), [fights])
  if (!weeks.length) return <div className="empty-state">No guild raids logged yet.</div>
  const cur = weeks.find((w) => w.n === week) || weeks[0]
  const last = weeks[weeks.length - 1]
  const firstNight = weeks.find((w) => w.nights.length)?.nights[0]
  const lastKill = last.log?.encounters.filter((e) => e.kill && last.firstKills.includes(e.boss)).pop()
  const lastNight = lastKill ? new Date(realDate(lastKill.started).getTime() - EVENING) : null
  const days = firstNight && lastNight ? Math.round((Date.UTC(lastNight.getUTCFullYear(), lastNight.getUTCMonth(), lastNight.getUTCDate()) - Date.UTC(firstNight.getUTCFullYear(), firstNight.getUTCMonth(), firstNight.getUTCDate())) / 86400000) : null
  const sum = (k) => weeks.reduce((s, w) => s + (k === 'nights' ? w.nights.length : w[k]), 0)
  const header = (
    <div className="rw-wrapped">
      <div className="rw-hero">
        <div>
          <h2>Crows Wrapped</h2>
          <p>
            {WRAPPED.raid} <span className="title-diff">{WRAPPED.difficulty}</span> · from the first pull to {shortBoss(last.firstKills[last.firstKills.length - 1] || '')} dead
          </p>
        </div>
        <div className="rw-stats">
          <span><b>{weeks.length}</b> weeks</span>
          {days != null && <span><b>{days}</b> days</span>}
          <span><b>{sum('nights')}</b> raid nights</span>
          <span><b>{sum('pulls')}</b> pulls</span>
          <span><b>{sum('wipes')}</b> wipes logged</span>
        </div>
      </div>
      {firstNight && lastNight && (
        <p className="rw-span">
          First pull {fmtNight(firstNight)} → 7/7 on {fmtNight(lastNight)}
        </p>
      )}
      <nav className="rw-strip" aria-label="Weeks" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(104px, 1fr))` }}>
        {weeks.map((w) => {
          const line = firstKillLine(w.firstKills)
          return (
            <a
              key={w.n}
              className={`rw-tile${w.n === cur.n ? ' on' : ''}${w.log ? '' : ' empty'}${line ? ' milestone' : ''}`}
              href={selectionToHash({ view: 'wrapped', week: w.n })}
              onClick={inAppClick(() => onNavigate({ view: 'wrapped', week: w.n }))}
            >
              <span className="rw-tile-week">Week {w.n}</span>
              <span className="rw-tile-date">{fmtRange(w)}</span>
              <span className="rw-tile-sub">{line || (w.log ? plural(w.nights.length, 'night') : 'No logs')}</span>
            </a>
          )
        })}
      </nav>
    </div>
  )
  return <WeekLog week={cur} difficulty={WRAPPED.difficulty} fights={fights} onSelectPlayer={onSelectPlayer} header={header} />
}

// ── Raids: every guild week, one at a time, with prev/next ───────────────────────
function Raids({ fights, week, difficulty, onNavigate, onSelectPlayer }) {
  const diffs = useMemo(() => {
    const have = new Set([...crowsLogs(fights).values()].map((l) => l.difficulty))
    return DIFFICULTIES.filter((d) => have.has(d))
  }, [fights])
  const diff = diffs.find((d) => d.toLowerCase() === (difficulty || '').toLowerCase()) || diffs[0] || 'Mythic'
  const weeks = useMemo(() => crowsWeeks(fights, { difficulty: diff }), [fights, diff])
  if (!weeks.length) return <div className="empty-state">No guild raids logged yet.</div>
  const cur = weeks.find((w) => w.n === week) || weeks[weeks.length - 1]
  const prev = weeks.find((w) => w.n === cur.n - 1)
  const next = weeks.find((w) => w.n === cur.n + 1)
  const go = (w, d = diff) => onNavigate({ view: 'raids', difficulty: d.toLowerCase(), week: w })
  const href = (w, d = diff) => selectionToHash({ view: 'raids', difficulty: d.toLowerCase(), week: w })
  const line = firstKillLine(cur.firstKills)
  const header = (
    <div className="rw-raids">
      {diffs.length > 1 && (
        <div className="rw-diffs" role="tablist">
          {diffs.map((d) => (
            <a key={d} className={`rw-diff${d === diff ? ' on' : ''}`} href={href(null, d)} onClick={inAppClick(() => go(null, d))}>
              {d}
            </a>
          ))}
        </div>
      )}
      <div className="rw-stepper">
        {prev ? (
          <a className="rw-arrow" href={href(prev.n)} onClick={inAppClick(() => go(prev.n))} title={`Week ${prev.n}`}>
            ‹ <span>Week {prev.n}</span>
          </a>
        ) : (
          <span className="rw-arrow off">‹</span>
        )}
        <div className="rw-current">
          <span className="rw-current-week">Week {cur.n}</span>
          <span className="rw-current-date">
            {fmtRange(cur)} · {cur.log ? plural(cur.nights.length, 'night') : 'no logs'}
          </span>
          {line && <span className="rw-current-sub">★ {line}</span>}
        </div>
        {next ? (
          <a className="rw-arrow" href={href(next.n)} onClick={inAppClick(() => go(next.n))} title={`Week ${next.n}`}>
            <span>Week {next.n}</span> ›
          </a>
        ) : (
          <span className="rw-arrow off">›</span>
        )}
      </div>
    </div>
  )
  return <WeekLog week={cur} difficulty={diff} fights={fights} onSelectPlayer={onSelectPlayer} header={header} />
}

export default function RaidWeeksPage({ mode, fights, week, difficulty, onNavigate, onSelectPlayer }) {
  return (
    <div className="rw-page">
      {mode === 'wrapped' ? (
        <Wrapped fights={fights} week={week} onNavigate={onNavigate} onSelectPlayer={onSelectPlayer} />
      ) : (
        <Raids fights={fights} week={week} difficulty={difficulty} onNavigate={onNavigate} onSelectPlayer={onSelectPlayer} />
      )}
    </div>
  )
}

