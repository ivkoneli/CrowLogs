// Skulls after a player's name on the log page: one per death on the pull, so a player who
// was combat-ressed twice and died again shows three. A cheated death they lived through
// (Trial by Combat, Cheat Death) is a hollow amber skull; one that failed shows only the
// death that followed it. Hover tells the story in order, counted from the pull:
//   ToD 0:46 · Combat res at 1:03 (Rebirth from Durulmadár) · ToD 2:16
// `deaths` = fights.deaths: [{ t }] death, [{ t, res, by }] revive, [{ t, cheat }] cheated
// death; t = seconds into the pull.

// A cheated death followed by a death within this long is the same death (Trial by Combat
// kills ~8 s later, a failed Cheat Death within a few).
const CHEAT_FOLD_S = 15
const MAX_SKULLS = 6

// "1:05" — time into the pull, not the clock time.
const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`

const Skull = ({ hollow }) => (
  <svg className={hollow ? 'hollow' : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2a9 9 0 0 0-5 16.5V21a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2.5A9 9 0 0 0 12 2z" />
    <circle cx="9" cy="12" r="1.5" />
    <circle cx="15" cy="12" r="1.5" />
    <path d="M10 21v-2M14 21v-2" />
  </svg>
)

export default function DeathMarks({ deaths }) {
  if (!deaths?.length) return null
  const icons = [] // 'dead' | 'cheat'
  const lines = []
  deaths.forEach((d, i) => {
    if (d.cheat) {
      const next = deaths[i + 1]
      const failed = next && !next.cheat && !next.res && next.t - d.t <= CHEAT_FOLD_S
      lines.push(`Cheated death at ${clock(d.t)} (${d.cheat})${failed ? '' : ' — survived'}`)
      if (!failed) icons.push('cheat')
      return
    }
    if (d.res) {
      const who = d.by ? ` from ${d.by.split('-')[0]}` : ''
      lines.push(`${d.by ? 'Combat res' : 'Self-res'} at ${clock(d.t)} (${d.res}${who})`)
      return
    }
    lines.push(`ToD ${clock(d.t)}`)
    icons.push('dead')
  })
  const shown = icons.slice(0, MAX_SKULLS)
  return (
    <span className="death-marks" title={lines.join('\n')} aria-label={lines.join(', ')} onClick={(e) => e.stopPropagation()}>
      {shown.map((k, i) => (
        <Skull key={i} hollow={k === 'cheat'} />
      ))}
      {icons.length > shown.length && <span className="death-more">+{icons.length - shown.length}</span>}
    </span>
  )
}
