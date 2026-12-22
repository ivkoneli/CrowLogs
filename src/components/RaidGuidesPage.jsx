import { Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  GUIDES,
  SPELLS,
  MARKER_COLORS,
  ROLE_INFO,
  guideBySlug,
  guideSpells,
  hasMap,
  drawingUrl,
  mapUrl,
  portraitUrl,
  spellIconUrl,
  wowheadSpellUrl,
} from '../lib/raidGuides.js'
import { classColor } from '../lib/classes.js'
import { selectionToHash, inAppClick } from '../lib/router.js'
import RaidPlan from './RaidPlan.jsx'

// ───────────── spell tooltip (one shared popover for the whole page) ─────────────
// Hover shows it, click pins it (that's how it opens on a phone). It carries the
// in-game description, so the guide still works where Wowhead is blocked.
const TipContext = createContext(null)

function SpellTooltip({ tip, onEnter, onLeave }) {
  const ref = useRef(null)
  const [pos, setPos] = useState(null)
  useLayoutEffect(() => {
    if (!tip || !ref.current) return
    const r = tip.rect
    const el = ref.current
    const w = el.offsetWidth
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(8, Math.min(r.left, vw - w - 8))
    const below = r.bottom + 6
    const top = below + h > vh - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below
    setPos({ left, top })
  }, [tip])
  if (!tip) return null
  const s = SPELLS[tip.key]
  return (
    <div
      ref={ref}
      className="rg-tip"
      role="tooltip"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="rg-tip-head">
        <img src={spellIconUrl(s.icon)} alt="" />
        <div>
          <div className="rg-tip-name">{s.name}</div>
          <div className="rg-tip-id">Spell {s.id}</div>
        </div>
      </div>
      {s.desc && <p className="rg-tip-desc">{s.desc}</p>}
      <a className="rg-tip-link" href={wowheadSpellUrl(s.id)} target="_blank" rel="noopener noreferrer">
        Open on Wowhead ↗
      </a>
    </div>
  )
}

function SpellChip({ k, label }) {
  const tip = useContext(TipContext)
  const s = SPELLS[k]
  if (!s) return <span>{label || k}</span>
  return (
    <a
      className="rg-spell"
      href={wowheadSpellUrl(s.id)}
      target="_blank"
      rel="noopener noreferrer"
      onMouseEnter={(e) => tip.show(k, e.currentTarget)}
      onMouseLeave={tip.hideSoon}
      onClick={(e) => {
        // Plain click pins the tooltip (works on touch); ctrl/cmd-click still opens Wowhead.
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        tip.pin(k, e.currentTarget)
      }}
    >
      <img src={spellIconUrl(s.icon)} alt="" loading="lazy" />
      {label || s.name}
    </a>
  )
}

function MarkerChip({ color, label }) {
  const c = MARKER_COLORS[color] || MARKER_COLORS.white
  return (
    <span className="rg-marker" style={{ '--mk': c.hex }}>
      <span className="rg-marker-dot" aria-hidden="true" />
      {(label || c.label).toUpperCase()}
    </span>
  )
}

function RoleBadge({ role }) {
  const r = ROLE_INFO[role]
  if (!r) return null
  return (
    <span className="rg-role" style={{ '--role': r.color }}>
      {r.label}
    </span>
  )
}

// Renders the guide markup ({s:…} {m:…} {r:…} {c:…} **…**) into React nodes.
const TOKEN = /\{([smrc]):([^}|]+)(?:\|([^}]+))?\}|\*\*(.+?)\*\*/g
function Rich({ text }) {
  const out = []
  let last = 0
  let i = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const [, kind, key, label, bold] = m
    const k = i++
    if (bold != null) out.push(<strong key={k}>{bold}</strong>)
    else if (kind === 's') out.push(<SpellChip key={k} k={key} label={label} />)
    else if (kind === 'm') out.push(<MarkerChip key={k} color={key} label={label} />)
    else if (kind === 'r') out.push(<RoleBadge key={k} role={key} />)
    else if (kind === 'c')
      out.push(
        <span key={k} className="rg-class" style={{ color: classColor(key) }}>
          {label || key}
        </span>,
      )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return <>{out}</>
}

// A line tagged for roles fades out when another role is picked in the filter.
// Untagged lines are for everyone and always stay. "dps" covers melee and ranged.
function roleMatches(roles, filter) {
  if (!filter || !roles?.length) return true
  if (roles.includes(filter)) return true
  return roles.includes('dps') && (filter === 'melee' || filter === 'ranged')
}

function GuideList({ items, filter, numbered }) {
  let n = 0
  const groups = []
  for (const item of items) {
    if (item.heading) groups.push({ heading: item.heading, lines: [] })
    else {
      if (!groups.length) groups.push({ heading: null, lines: [] })
      groups[groups.length - 1].lines.push(item)
    }
  }
  return groups.map((g, gi) => (
    <Fragment key={gi}>
      {g.heading && <h4 className="rg-phase">{g.heading}</h4>}
      <ol className={`rg-list ${numbered ? 'numbered' : ''}`}>
        {g.lines.map((l, li) => {
          n++
          const dim = !roleMatches(l.roles, filter)
          return (
            <li key={li} className={dim ? 'dim' : ''} data-n={n}>
              {l.roles?.map((r) => <RoleBadge key={r} role={r} />)}
              <Rich text={l.text} />
            </li>
          )
        })}
      </ol>
    </Fragment>
  ))
}

// ───────────── annotated drawing ─────────────
// Markers are positioned in % of the drawing, so they track it at every width.
// Boss markers cover the leader's coloured dot with the boss portrait (ringed in the
// dot's colour) and redraw his facing arrow on top in the same direction.
function Arrow({ dir }) {
  return (
    <svg className="rg-arrow" viewBox="-50 -50 100 100" style={{ transform: `rotate(${dir}deg)` }} aria-hidden="true">
      <line className="halo" x1="52" y1="0" x2="96" y2="0" />
      <line x1="52" y1="0" x2="96" y2="0" />
      <path d="M 88 -17 L 122 0 L 88 17 Z" />
    </svg>
  )
}

function MarkerLabel({ m, offset }) {
  const style = { '--mk': (MARKER_COLORS[m.color] || MARKER_COLORS.white).hex }
  const off = `${offset}%`
  if (m.side === 'l') Object.assign(style, { right: `calc(${100 - m.x}% + ${off})`, top: `${m.y}%`, transform: 'translateY(-50%)' })
  else if (m.side === 't') Object.assign(style, { left: `${m.x}%`, bottom: `calc(${100 - m.y}% + ${offset * 2.07}%)`, transform: 'translateX(-50%)' })
  else if (m.side === 'b') Object.assign(style, { left: `${m.x}%`, top: `calc(${m.y}% + ${offset * 2.07}%)`, transform: 'translateX(-50%)' })
  else Object.assign(style, { left: `calc(${m.x}% + ${off})`, top: `${m.y}%`, transform: 'translateY(-50%)' })
  return (
    <span className="rg-label" style={style}>
      {m.label}
    </span>
  )
}

function Drawing({ guide, annotated, labels }) {
  return (
    <div className="rg-canvas">
      <img className="rg-drawing" src={drawingUrl(guide.slug)} alt={`${guide.name} positioning drawing`} />
      {annotated && (
        <div className="rg-overlay">
          {guide.markers.map((m, i) => {
            const c = (MARKER_COLORS[m.color] || MARKER_COLORS.white).hex
            const size = m.size || 5.2
            if (m.type === 'pin') {
              return (
                <Fragment key={i}>
                  <span className="rg-pin" style={{ left: `${m.x}%`, top: `${m.y}%`, '--mk': c }} />
                  {labels && m.label && <MarkerLabel m={m} offset={0.9} />}
                </Fragment>
              )
            }
            const img = m.type === 'icon' ? spellIconUrl(SPELLS[m.spell].icon) : portraitUrl(guide.slug)
            return (
              <Fragment key={i}>
                <span
                  className={`rg-boss ${m.type === 'icon' ? 'icon' : ''}`}
                  style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${size}%`, '--mk': c }}
                >
                  <img src={img} alt="" />
                  {m.dir != null && <Arrow dir={m.dir} />}
                </span>
                {labels && m.label && <MarkerLabel m={m} offset={size / 2 + 0.5} />}
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Legend({ items }) {
  return (
    <ul className="rg-legend">
      {items.map((l, i) => {
        const c = MARKER_COLORS[l.color] || MARKER_COLORS.white
        return (
          <li key={i}>
            <span className="rg-swatch" style={{ '--mk': c.hex }} aria-hidden="true" />
            <div>
              <strong>{l.name}</strong> <Rich text={l.text} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const renderText = (text) => <Rich text={text} />

const FILTERS = [
  { value: null, label: 'Everyone' },
  { value: 'tank', label: 'Tank' },
  { value: 'healer', label: 'Healer' },
  { value: 'melee', label: 'Melee' },
  { value: 'ranged', label: 'Ranged' },
]

export default function RaidGuidesPage({ boss, onSelectGuide }) {
  const guide = guideBySlug(boss) || GUIDES[0]
  const [filter, setFilter] = useState(null)
  const [annotated, setAnnotated] = useState(true)
  const [labels, setLabels] = useState(true)
  const spells = useMemo(() => guideSpells(guide), [guide])

  // Tooltip state: { key, rect, pinned }.
  const [tip, setTip] = useState(null)
  const hideTimer = useRef(null)
  const cancelHide = useCallback(() => clearTimeout(hideTimer.current), [])
  const tipApi = useMemo(
    () => ({
      show: (key, el) => {
        clearTimeout(hideTimer.current)
        setTip((t) => (t?.pinned ? t : { key, rect: el.getBoundingClientRect(), pinned: false }))
      },
      hideSoon: () => {
        clearTimeout(hideTimer.current)
        hideTimer.current = setTimeout(() => setTip((t) => (t?.pinned ? t : null)), 160)
      },
      pin: (key, el) =>
        setTip((t) => (t?.pinned && t.key === key ? null : { key, rect: el.getBoundingClientRect(), pinned: true })),
    }),
    [],
  )
  useEffect(() => () => clearTimeout(hideTimer.current), [])
  // A fixed popover would drift away from its chip, so scrolling or clicking elsewhere closes it.
  useEffect(() => {
    if (!tip) return
    const close = () => setTip(null)
    const onDown = (e) => {
      if (!e.target.closest('.rg-tip, .rg-spell')) close()
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    document.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [tip])
  useEffect(() => setTip(null), [guide])

  return (
    <TipContext.Provider value={tipApi}>
      <div className="rg-page">
        <div className="page-head">
          <div className="kicker">The Emerald Nightmare · Mythic</div>
          <h2>Raid guides</h2>
          <p className="kills">Our raid leader&apos;s notes and drawings, with every spell linked and the markers explained.</p>
        </div>

        <nav className="rg-bosses" aria-label="Bosses">
          {GUIDES.map((g, i) => (
            <a
              key={g.slug}
              className={`rg-boss-tab ${g.slug === guide.slug ? 'on' : ''}`}
              href={selectionToHash({ view: 'guides', boss: g.slug })}
              onClick={inAppClick(() => onSelectGuide(g.slug))}
              aria-current={g.slug === guide.slug ? 'page' : undefined}
            >
              <img src={portraitUrl(g.slug)} alt="" />
              <span className="rg-boss-tab-num">{i + 1}</span>
              <span className="rg-boss-tab-name">{g.name.replace(', Heart of Corruption', '')}</span>
            </a>
          ))}
        </nav>

        <section className="rg-hero">
          <img className="rg-hero-portrait" src={portraitUrl(guide.slug)} alt="" />
          <div className="rg-hero-body">
            <h3>{guide.name}</h3>
            <div className="rg-glance">
              <div className="rg-glance-card lust">
                <span className="rg-glance-label">
                  <img src={spellIconUrl(SPELLS.bloodlust.icon)} alt="" /> Bloodlust
                </span>
                <span className="rg-glance-text">{guide.lust}</span>
              </div>
              {guide.glance.map((g, i) => (
                <div key={i} className="rg-glance-card">
                  <span className="rg-glance-label">{g.label}</span>
                  <span className="rg-glance-text">
                    <Rich text={g.text} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="rg-filter" role="group" aria-label="Highlight lines for a role">
          <span className="rg-filter-label">Highlight for</span>
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={`rg-filter-btn ${filter === f.value ? 'on' : ''}`}
              style={f.value ? { '--role': ROLE_INFO[f.value].color } : undefined}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <section className="rg-card rg-specifics">
          <h3>Key notes</h3>
          <GuideList items={guide.specifics} filter={filter} />
        </section>

        <RaidPlan key={guide.slug} guide={guide} role={filter} roles={FILTERS} setRole={setFilter} renderText={renderText} />

        <section className="rg-card">
          <div className="rg-figure-head">
            <h3>Positioning</h3>
            <div className="rg-figure-tools">
              <div className="view-toggle" role="group" aria-label="Drawing view">
                <button type="button" className={`seg ${annotated ? 'on' : ''}`} onClick={() => setAnnotated(true)}>
                  Annotated
                </button>
                <button type="button" className={`seg ${!annotated ? 'on' : ''}`} onClick={() => setAnnotated(false)}>
                  Original
                </button>
              </div>
              {annotated && (
                <label className="rg-check">
                  <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> Labels
                </label>
              )}
              <a className="rg-open" href={drawingUrl(guide.slug)} target="_blank" rel="noopener noreferrer">
                Full size ↗
              </a>
            </div>
          </div>
          <Drawing guide={guide} annotated={annotated} labels={labels} />
          <div className="rg-figure-foot">
            <Legend items={guide.legend} />
            {hasMap(guide) ? (
              <figure className="rg-map">
                <a href={mapUrl(guide.slug)} target="_blank" rel="noopener noreferrer" title="Open the in-game map">
                  <img src={mapUrl(guide.slug)} alt={`${guide.name} in-game map`} loading="lazy" />
                </a>
                <figcaption>
                  <strong>In-game map</strong> (north up; the drawing may be turned differently). {guide.mapNote}
                </figcaption>
              </figure>
            ) : (
              <p className="rg-map-none">{guide.mapNote}</p>
            )}
          </div>
        </section>

        <section className="rg-card">
          <h3>Strategy</h3>
          <GuideList items={guide.strategy} filter={filter} numbered />
        </section>

        <details className="rg-card rg-abilities">
          <summary>
            <h3>Abilities in this guide ({spells.length})</h3>
          </summary>
          <ul className="rg-ability-grid">
            {spells.map((k) => {
              const s = SPELLS[k]
              return (
                <li key={k}>
                  <img src={spellIconUrl(s.icon)} alt="" loading="lazy" />
                  <div>
                    <a href={wowheadSpellUrl(s.id)} target="_blank" rel="noopener noreferrer">
                      {s.name}
                    </a>
                    {s.desc && <p>{s.desc}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
        </details>
      </div>
      <SpellTooltip tip={tip} onEnter={cancelHide} onLeave={tipApi.hideSoon} />
    </TipContext.Provider>
  )
}
