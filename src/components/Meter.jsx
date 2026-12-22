// Shared meter table (the DPS-bar leaderboard look) used by both the boss
// rankings and a player's history, so they stay visually identical. The `metric`
// prop swaps the rate column between DPS and HPS (healing).
import { classColor } from '../lib/classes.js'
import { formatDps, formatDuration } from '../parser.js'
import TalentStrip from './TalentStrip.jsx'
import FactionIcon from './FactionIcon.jsx'
import { SpecRaceSlots, TrinketSlots, LegendarySlots } from './IconSlots.jsx'
import { SpellPanel } from './SpellBreakdown.jsx'
import DeathMarks from './DeathMarks.jsx'
import { useSpellHover } from '../lib/useSpellHover.js'
import { RankBauble, TopGift } from './Festive.jsx'

// A column header with a shorter wording for phones, where the columns are narrow.
function Label({ full, short }) {
  return (
    <>
      <span className="lbl-full">{full}</span>
      <span className="lbl-short">{short}</span>
    </>
  )
}

// `showTime` false drops Duration / When (the log page: every row would repeat the same pull).
export function MeterHead({ nameLabel = 'Player', metric = 'dps', showTime = true }) {
  return (
    <thead>
      <tr>
        <th className="rank">#</th>
        <th>{nameLabel}</th>
        <th className="num">{metric === 'hps' ? 'HPS' : 'DPS'}</th>
        <th className="num" title="Combat potions used">Pots</th>
        <th className="num">ilvl</th>
        <th className="talents-col">Talents</th>
        <th className="talents-col">
          <Label full="Trinkets" short="Trinket" />
        </th>
        <th className="talents-col">
          <Label full="Legendaries" short="Legendary" />
        </th>
        {showTime && (
          <th className="num">
            <Label full="Duration" short="Time" />
          </th>
        )}
        {showTime && <th className="num">When</th>}
      </tr>
    </thead>
  )
}

// "Name-realm" with the realm in its own span, so a phone can drop it and keep the name
// on one line.
function PlayerName({ name }) {
  const cut = (name || '').indexOf('-')
  if (cut <= 0) return name
  return (
    <>
      {name.slice(0, cut)}
      <span className="realm-sfx">{name.slice(cut)}</span>
    </>
  )
}

// `klass` colors the name + bar; `subLabel` is the small grey tag after the name
// (e.g. "Fury Warrior" in rankings, "Heroic" in history). `value`/`maxValue` are
// the rate (DPS or HPS) and the group max used to size the bar. `onRowClick`
// (optional) makes the whole row clickable (e.g. rankings → that parse's log);
// the name button still fires its own `onClick` without triggering the row's.
export function MeterRow({
  rank,
  value,
  maxValue,
  name,
  klass,
  spec,
  specIcon,
  race,
  gender,
  faction,
  subLabel,
  pet,
  potions,
  ilvl,
  // The ilvl is the player's current armory value, not one captured on this pull.
  ilvlIsLive = false,
  talents,
  trinkets,
  legendaries,
  duration,
  when,
  onClick,
  onRowClick,
  // 'inspect' | 'armory' — provenance tag (admin-only; caller passes null otherwise).
  // 'addon'/unset shows nothing, matching the "addon users are unmarked" convention.
  source = null,
  // Hover breakdown: the fight row's id (fetches its per-spell data), the active metric,
  // and the player's total damage/healing (the 100% the spell shares are taken of).
  fightId = null,
  metric = 'dps',
  total = 0,
  // Extra control rendered after the name's tags (the log page's admin-only toggle).
  action = null,
  showTime = true,
  // Deaths on the pull (log page): skulls right after the name. See DeathMarks.
  deaths = null,
  // A leaderboard (not a log's meter): top three get the Christmas baubles.
  leaderboard = false,
}) {
  const hover = useSpellHover(!!fightId)
  return (
    <tr className={onRowClick ? 'log-row' : undefined} onClick={onRowClick || undefined}>
      <td className="rank">{leaderboard ? <RankBauble rank={rank} /> : rank}</td>
      <td className={`name-cell${fightId ? ' has-spells' : ''}`} {...hover.handlers}>
        {hover.anchor && (
          <SpellPanel
            fightId={fightId}
            metric={metric}
            total={total}
            durationMs={duration}
            name={name}
            color={klass ? classColor(klass) : null}
            anchor={hover.anchor}
          />
        )}
        <div className="bar-wrap">
          <div
            className="bar"
            style={{
              width: `${(value / maxValue) * 100}%`,
              background: klass
                ? `linear-gradient(90deg, ${classColor(klass)}33, ${classColor(klass)}cc)`
                : undefined,
            }}
          />
          <button
            className="name link"
            onClick={(e) => {
              e.stopPropagation()
              onClick?.(e)
            }}
            style={klass ? { color: classColor(klass) } : undefined}
          >
            {faction && <FactionIcon faction={faction} size={14} />}
            <SpecRaceSlots klass={klass} spec={spec} specIcon={specIcon} race={race} gender={gender} />
            <PlayerName name={name} />
          </button>
          {leaderboard && rank === 1 && <TopGift />}
          <DeathMarks deaths={deaths} />
          {subLabel && <span className="spec-tag">{subLabel}</span>}
          {pet && <span className="pet-tag">pet</span>}
          {source === 'inspect' && (
            <span
              className="src-tag inspect"
              title="Build captured by the raid leader inspecting them in-game on this pull. Accurate to this kill — they may or may not be running the addon."
            >
              inspect
            </span>
          )}
          {source === 'untrusted' && (
            <span
              className="src-tag untrusted"
              title="Tauri's own record of this kill, not an uploaded log. On this boss Tauri over-credits Shimmering Feather users, so it doesn't count for ranks."
            >
              tauri
            </span>
          )}
          {source === 'armory' && (
            <span
              className="src-tag armory"
              title="No addon snapshot for this pull — gear/talents are from the armory and may have changed since this kill."
            >
              armory
            </span>
          )}
          {action}
        </div>
      </td>
      <td className="num strong">
        <span className="rate-val">{formatDps(value)}</span>
      </td>
      <td className={`num pots${potions ? '' : ' zero'}`}>{potions ?? 0}</td>
      <td className="num ilvl">
        {ilvl == null ? (
          '—'
        ) : ilvlIsLive ? (
          // Not captured on this pull, so shown muted with a '~': a drifting current
          // value must never be mistaken for the gear they actually wore.
          <span className="ilvl-live" title="Live data, not captured at pull">
            ~{ilvl}
          </span>
        ) : (
          ilvl
        )}
      </td>
      <td className="talents-col">
        <TalentStrip talents={talents} klass={klass} spec={spec} />
      </td>
      <td className="talents-col">
        <TrinketSlots trinkets={trinkets} />
      </td>
      <td className="talents-col">
        <LegendarySlots legendaries={legendaries} />
      </td>
      {showTime && <td className="num muted">{formatDuration(duration)}</td>}
      {showTime && <td className="num muted">{when}</td>}
    </tr>
  )
}

// Shimmering stand-in rows while a leaderboard loads: the MeterRow columns at its height,
// so the table is already its final size when the real rows land.
const SK_NAME = ['62%', '78%', '55%', '70%', '84%']
export function SkeletonMeterRows({ rows = 10, showTime = true }) {
  return Array.from({ length: rows }, (_, i) => (
    <tr key={i} className="meter-sk-row" aria-hidden="true">
      <td className="rank">
        <span className="sk sk-cell sk-xs" />
      </td>
      <td className="name-cell">
        <span className="sk sk-cell sk-meter-name" style={{ width: SK_NAME[i % SK_NAME.length] }} />
      </td>
      <td className="num">
        <span className="sk sk-cell sk-sm" />
      </td>
      <td className="num">
        <span className="sk sk-cell sk-xs" />
      </td>
      <td className="num">
        <span className="sk sk-cell sk-xs" />
      </td>
      <td className="talents-col">
        <span className="sk sk-cell sk-talents" />
      </td>
      <td className="talents-col">
        <span className="sk sk-cell sk-icons2" />
      </td>
      <td className="talents-col">
        <span className="sk sk-cell sk-icons2" />
      </td>
      {showTime && (
        <td className="num">
          <span className="sk sk-cell sk-xs" />
        </td>
      )}
      {showTime && (
        <td className="num">
          <span className="sk sk-cell sk-sm" />
        </td>
      )}
    </tr>
  ))
}

// Segmented Damage / Healing toggle shared across pages. `healLabel` lets a page
// rename the healing side (e.g. "Absorbs" on a tank's profile, "Heals" on a healer's).
export function MetricToggle({ metric, onChange, healLabel = 'Healing' }) {
  return (
    <div className="view-toggle metric-toggle">
      <button className={`seg ${metric === 'dps' ? 'on' : ''}`} onClick={() => onChange('dps')}>
        ⚔ Damage
      </button>
      <button className={`seg ${metric === 'hps' ? 'on' : ''}`} onClick={() => onChange('hps')}>
        ✚ {healLabel}
      </button>
    </div>
  )
}
