import { forwardRef, useId } from 'react'
import { SPELLS, mapUrl, portraitUrl, spellIconUrl } from '../lib/raidGuides.js'
import { classColor } from '../lib/classes.js'
import { DEFAULT_MAP, KINDS, STAGE_H, STAGE_W, clamp, isRaider } from '../lib/raidPlans/model.js'

const rad = (deg) => (deg * Math.PI) / 180

function conePath({ x, y, r, dir, spread }) {
  const p = (deg) => `${x + r * Math.cos(rad(deg))} ${y + r * Math.sin(rad(deg))}`
  return `M ${x} ${y} L ${p(dir - spread / 2)} A ${r} ${r} 0 ${spread > 180 ? 1 : 0} 1 ${p(dir + spread / 2)} Z`
}

// Smooth curve through the points (Catmull-Rom as cubic Béziers).
function linePath(pts) {
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]]
    d += ` C ${b.x + (c.x - a.x) / 6} ${b.y + (c.y - a.y) / 6} ${c.x - (e.x - b.x) / 6} ${c.y - (e.y - b.y) / 6} ${c.x} ${c.y}`
  }
  return d
}

function ArrowHead({ x, y, dir, size = 11, fill }) {
  return <path d={`M 0 0 L ${-size} ${-size * 0.6} L ${-size} ${size * 0.6} Z`} transform={`translate(${x} ${y}) rotate(${dir})`} fill={fill} />
}

function zoneAnchor(z) {
  if (z.type === 'line') return z.pts[Math.floor(z.pts.length / 2)]
  if (z.type === 'cone') return { x: z.x + z.r * 0.62 * Math.cos(rad(z.dir)), y: z.y + z.r * 0.62 * Math.sin(rad(z.dir)) }
  return { x: z.x, y: z.y }
}

function ZoneShape({ z, selected }) {
  const cls = `rp-shape ${selected ? 'sel' : ''}`
  if (z.type === 'line') {
    const [a, b] = z.pts.slice(-2)
    return (
      <>
        <path className="rp-line-hit" d={linePath(z.pts)} />
        <path className={`rp-line ${selected ? 'sel' : ''}`} d={linePath(z.pts)} stroke={z.color} />
        {z.arrow && <ArrowHead x={b.x} y={b.y} size={20} dir={(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI} fill={z.color} />}
      </>
    )
  }
  const paint = { fill: z.color, stroke: z.color }
  if (z.type === 'cone') return <path className={cls} d={conePath(z)} {...paint} />
  const turn = `rotate(${z.rot} ${z.x} ${z.y})`
  if (z.type === 'rect')
    return <rect className={cls} x={z.x - z.rx} y={z.y - z.ry} width={z.rx * 2} height={z.ry * 2} rx="6" transform={turn} {...paint} />
  return <ellipse className={cls} cx={z.x} cy={z.y} rx={z.rx} ry={z.ry} transform={turn} {...paint} />
}

function ZoneTag({ z }) {
  const spell = SPELLS[z.spell]
  const text = z.label || ''
  if (!spell && !text) return null
  const p = zoneAnchor(z)
  return (
    <g className="rp-zone-tag" transform={`translate(${p.x} ${p.y})`}>
      {spell && <image href={spellIconUrl(spell.icon)} x="-18" y={text ? -28 : -18} width="36" height="36" />}
      {text && (
        <text y={spell ? 24 : 5} textAnchor="middle">
          {text}
        </text>
      )}
    </g>
  )
}

// An insect: small while it crawls, fatter and redder the closer it is to bursting.
function Bug({ x, y, op, swell, selected, part, id }) {
  const k = 1 + swell * 0.9
  return (
    <g className={`rp-token rp-bug ${swell ? 'swollen' : ''}`} transform={`translate(${x} ${y})`} opacity={op} data-token={id}>
      <title>Bug</title>
      <circle className="rp-bug-hit" r="14" />
      {selected && <circle className="rp-sel" r="17" />}
      <g transform={`scale(${k})`}>
        <path className="legs" d="M -8 -6 L 8 6 M -8 6 L 8 -6 M -9 0 L 9 0" />
        <ellipse className="shell" rx="4.6" ry="6.6" />
        <circle className="head" cy="-7" r="2.6" />
      </g>
      {part && (
        <g className="rp-part-tag" transform="translate(-10 10)">
          <circle r="8" />
          <text textAnchor="middle" dy="0.35em">
            {part}
          </text>
        </g>
      )}
    </g>
  )
}

function Token({ f, slug, selected, dim, part, named, hit, mine, crowded }) {
  const { token, x, y, dir, debuff, op, mark } = f
  const kind = KINDS[token.kind]
  const r = token.size
  const icon = crowded ? r * 1.15 : Math.max(28, r * 1.75)
  const spell = debuff && SPELLS[debuff.spell]
  const clip = `rp-${useId().replace(/:/g, '')}`
  const text = token.label || kind.short
  // Long labels go under the circle, short ones inside it.
  const inside = token.kind !== 'boss' && text.length <= 3
  return (
    <g
      className={`rp-token ${token.kind} ${selected ? 'sel' : ''} ${named ? 'named' : ''} ${hit ? 'caught' : ''} ${mine ? 'mine' : ''}`}
      transform={`translate(${x} ${y})`}
      opacity={op * (dim ? 0.25 : 1)}
      data-token={token.id}
      style={{ '--tk': named ? classColor(token.cls) : kind.color, '--db': debuff?.color }}
    >
      <title>{[text, token.count > 1 ? `×${token.count}` : '', token.cls || kind.label, spell && `has ${spell.name}`].filter(Boolean).join(' · ')}</title>
      {selected && <circle className="rp-sel" r={r + 6} />}
      {named && <circle className="rp-named" r={r + 6} />}
      {hit && <circle className="rp-caught" r={r + 9} />}
      {debuff && <circle className="rp-halo" r={r + 7} />}
      {token.kind === 'boss' ? (
        <>
          <clipPath id={clip}>
            <circle r={r - 2} />
          </clipPath>
          <circle className="rp-boss-bg" r={r} />
          <image href={portraitUrl(slug)} x={-r * 1.9} y={-r * 0.95} width={r * 3.8} height={r * 1.9} clipPath={`url(#${clip})`} />
          <circle className="rp-boss-ring" r={r} />
        </>
      ) : (
        <circle className={`rp-body ${debuff ? 'hit' : ''}`} r={r} />
      )}
      {dir != null && (
        <g transform={`rotate(${dir})`}>
          <path className="rp-facing" d={`M ${r + 22} 0 L ${r + 4} -12 L ${r + 4} 12 Z`} />
        </g>
      )}
      {inside ? (
        <text className={`rp-text ${debuff ? 'hit' : ''}`} textAnchor="middle" dy="0.35em" fontSize={r * (text.length > 2 ? 0.72 : 0.88)}>
          {text}
        </text>
      ) : (
        <text className="rp-under" textAnchor="middle" y={token.kind === 'boss' ? -r - 8 : r + 16}>
          {text}
        </text>
      )}
      {token.count > 1 && (
        <g transform={`translate(${r * 0.85} ${r * 0.75})`}>
          <rect className="rp-count-bg" x="-13" y="-9" width="26" height="18" rx="9" />
          <text className="rp-count" textAnchor="middle" dy="0.35em">
            ×{token.count}
          </text>
        </g>
      )}
      {part && (
        <g className="rp-part-tag" transform={`translate(${-r * 0.85} ${r * 0.8})`}>
          <circle r="9" />
          <text textAnchor="middle" dy="0.35em">
            {part}
          </text>
        </g>
      )}
      {spell && <image className="rp-debuff" href={spellIconUrl(spell.icon)} x={r * 0.45} y={-r * 0.55 - icon} width={icon} height={icon} />}
      {spell && <rect className="rp-debuff-ring" x={r * 0.45} y={-r * 0.55 - icon} width={icon} height={icon} rx="3" />}
      {mark && (
        <g className={`rp-mark ${mark}`} transform={`translate(${-r * 0.95} ${-r * 0.95})`}>
          <circle r="11" />
          <path d={mark === 'good' ? 'M -5 0 L -1.5 4 L 5 -4' : 'M -4 -4 L 4 4 M 4 -4 L -4 4'} />
        </g>
      )}
    </g>
  )
}

// The few words beside a circle. Kept inside the stage, so a note at the edge isn't cut.
const NOTE_H = 24
function Note({ f, crop }) {
  const { token, x, y, note, op, dir } = f
  const w = note.length * 7.9 + 18
  const under = y + token.size + 12 + (token.kind === 'boss' && dir > 45 && dir < 135 ? 18 : 0)
  const top = under + NOTE_H > STAGE_H - 4 ? y - token.size - NOTE_H - 14 : under
  const left = Math.max(crop + 4, Math.min(STAGE_W - crop - w - 4, x - w / 2))
  return (
    <g className="rp-note-tag" transform={`translate(${left} ${top})`} opacity={op} style={{ '--tk': KINDS[token.kind].color }}>
      <rect width={w} height={NOTE_H} rx="6" />
      <text x={w / 2} y={NOTE_H / 2} dy="0.35em" textAnchor="middle">
        {note}
      </text>
    </g>
  )
}

// A countdown over someone's head (or on a zone), then a fast ring out to its real reach.
function Blast({ b }) {
  const done = b.boom >= 1
  const grow = 1 - (1 - b.boom) ** 3
  const turn = `translate(${b.x} ${b.y}) rotate(${b.rot})`
  return (
    <g className="rp-blast" style={{ '--db': b.color }}>
      <ellipse className="reach" rx={b.rx} ry={b.ry} transform={turn} />
      {b.boom > 0 && !done && <ellipse className="wave" rx={b.rx * grow} ry={b.ry * grow} transform={turn} opacity={1 - b.boom * 0.7} />}
      {b.yards && (
        <text className="yards" x={b.x} y={b.y + b.ry - 8} textAnchor="middle">
          {b.yards} yd
        </text>
      )}
      {b.boom === 0 && b.count > 0 && (
        <g transform={`translate(${b.x} ${b.y - b.top})`}>
          <circle className="clock" r="16" />
          <circle className="hand" r="16" pathLength="1" strokeDasharray={`${clamp(b.left / b.count, 0, 1)} 1`} transform="rotate(-90)" />
          <text className="count" textAnchor="middle" dy="0.36em">
            {Math.max(1, Math.ceil(b.left))}
          </text>
        </g>
      )}
    </g>
  )
}

function Entrance({ x, y }) {
  const dir = (Math.atan2(STAGE_H / 2 - y, STAGE_W / 2 - x) * 180) / Math.PI
  const right = x < STAGE_W - 130
  return (
    <g className="rp-entrance" transform={`translate(${x} ${y})`} data-entrance="">
      <title>Entrance</title>
      <circle r="16" />
      <path d="M -8 -8 L 9 0 L -8 8 Z" transform={`rotate(${dir})`} />
      <text x={right ? 24 : -24} dy="0.35em" textAnchor={right ? 'start' : 'end'}>
        Entrance
      </text>
    </g>
  )
}

function Path({ p, dim }) {
  const a = p.via || p.a
  const dx = p.b.x - a.x
  const dy = p.b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  // Stop at the circle's edge so the arrowhead stays visible.
  const gap = Math.min(p.token.size + 3, len * 0.6)
  const end = { x: p.b.x - (dx / len) * gap, y: p.b.y - (dy / len) * gap }
  const color = KINDS[p.token.kind].color
  return (
    <g className="rp-path" opacity={dim ? 0.15 : 0.85}>
      <circle cx={p.a.x} cy={p.a.y} r="4" fill={color} />
      <path d={p.via ? `M ${p.a.x} ${p.a.y} Q ${p.via.x} ${p.via.y} ${end.x} ${end.y}` : `M ${p.a.x} ${p.a.y} L ${end.x} ${end.y}`} stroke={color} />
      <ArrowHead x={end.x} y={end.y} dir={(Math.atan2(dy, dx) * 180) / Math.PI} fill={color} />
    </g>
  )
}

function isDim(kind, filter) {
  if (!filter || kind === filter || !isRaider(kind)) return false
  return !(kind === 'dps' && (filter === 'melee' || filter === 'ranged'))
}

// The top-down picture: arena, zones, walked paths, circles. Draws exactly what it's
// given (see frameAt / pathsBetween); the viewer animates it, the editor puts its own
// handles on top through `children`. `focus` / `lit` = the circles and zones this part is
// about (everything else goes dark), `blasts` = see blastsAt, `named` = classes the line names; `parts` = line numbers to show on the circles, for the editor.
const RaidStage = forwardRef(function RaidStage(
  { arena, slug, frame, paths = [], filter = null, focus = null, lit = null, blasts = null, named = null, role = null, parts = null, selection, underlay, children, crop = false, showMap = false, className = '', label, ...rest },
  ref,
) {
  // On a phone the empty sides are cut off, so the circles stay readable.
  const w = crop ? Math.min(STAGE_W, arena.rx * 2 + 30) : STAGE_W
  const cut = (STAGE_W - w) / 2
  const map = arena.map || DEFAULT_MAP
  const viewBox = `${(STAGE_W - w) / 2} 0 ${w} ${STAGE_H}`
  const inFocus = (f) => !focus || focus.has(f.token.id) || !!blasts?.hit.has(f.token.id)
  const swell = new Map(blasts?.blasts.map((b) => [b.id, b.boom ? 1 : b.count ? 1 - b.left / b.count : 1]))
  // Drawn twice: who the part is about above the dark layer, everyone else below it.
  const layer = (front) => (
    <g>
      {frame.tokens.map(
        (f) =>
          inFocus(f) === front &&
          (f.token.kind === 'bug' ? (
            <Bug key={f.token.id} id={f.token.id} x={f.x} y={f.y} op={f.op} swell={swell.get(f.token.id) || 0} selected={selection?.has(f.token.id)} part={parts?.get(f.token.id)} />
          ) : (
            <Token
              key={f.token.id}
              f={f}
              slug={slug}
              selected={selection?.has(f.token.id)}
              dim={isDim(f.token.kind, filter)}
              part={parts?.get(f.token.id)}
              named={!!f.token.cls && !!named?.includes(f.token.cls)}
              hit={!!blasts?.hit.has(f.token.id)}
              crowded={!!f.debuff && frame.tokens.some((o) => o !== f && Math.hypot(o.x - f.x, o.y - f.y) < 46)}
              mine={!!role && f.token.kind === role}
            />
          )),
      )}
    </g>
  )
  const drawZone = ({ zone, op }) => (
    <g key={zone.id} className="rp-zone" data-zone={zone.id} opacity={op}>
      <ZoneShape z={zone} selected={selection?.has(zone.id)} />
      <ZoneTag z={zone} />
    </g>
  )
  return (
    <svg ref={ref} className={`rp-stage ${showMap ? 'with-map' : ''} ${className}`} viewBox={viewBox} role="img" aria-label={label} {...rest}>
      {showMap && (
        <image
          className="rp-map"
          href={mapUrl(slug)}
          x={map.x - map.size / 2}
          y={map.y - map.size / 2}
          width={map.size}
          height={map.size}
          transform={`rotate(${map.rot} ${map.x} ${map.y})`}
        />
      )}
      {arena.shape === 'rect' ? (
        <rect className="rp-arena" x={STAGE_W / 2 - arena.rx} y={STAGE_H / 2 - arena.ry} width={arena.rx * 2} height={arena.ry * 2} rx="14" />
      ) : (
        <ellipse className="rp-arena" cx={STAGE_W / 2} cy={STAGE_H / 2} rx={arena.rx} ry={arena.ry} />
      )}
      {underlay}
      {arena.entrance && <Entrance {...arena.entrance} />}
      {frame.zones.map((z) => !lit?.has(z.zone.id) && drawZone(z))}
      {layer(false)}
      <rect className={`rp-veil ${focus ? 'on' : ''}`} x={-STAGE_W} y="0" width={STAGE_W * 3} height={STAGE_H} />
      {frame.zones.map((z) => lit?.has(z.zone.id) && drawZone(z))}
      {blasts?.blasts.map((b) => <Blast key={b.id} b={{ ...b, top: 0, count: 0 }} />)}
      {paths.map((p) => (
        <Path key={p.token.id} p={p} dim={isDim(p.token.kind, filter)} />
      ))}
      {layer(true)}
      {blasts?.blasts.map((b) => b.boom === 0 && <Blast key={b.id} b={{ ...b, rx: 0, ry: 0, yards: 0 }} />)}
      {frame.tokens.map((f) => f.note && inFocus(f) && !isDim(f.token.kind, filter) && <Note key={f.token.id} f={f} crop={cut} />)}
      {children}
    </svg>
  )
})
export default RaidStage
