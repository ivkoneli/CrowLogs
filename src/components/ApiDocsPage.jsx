import { useState } from 'react'
import { API_BASE } from '../lib/publicApi.js'
import { EXAMPLES } from '../lib/apiExamples.js'

// The public API's docs (#/api): what each endpoint returns, how to call it from
// JavaScript, Python or a terminal, real (trimmed) answers, and a live "try it" box.

const LANGS = [
  { id: 'js', label: 'JavaScript' },
  { id: 'py', label: 'Python' },
  { id: 'curl', label: 'curl' },
]

// Light syntax colouring for JSON and the code samples: strings, keys, numbers, keywords,
// comments. Built as React elements (no innerHTML).
const TOKEN = /(\/\/.*$|#(?!\/).*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)(\s*:)?|\b(-?\d+(?:\.\d+)?)\b|\b(true|false|null|None|True|False|const|await|async|function|import|from|for|of|if|print|return|in)\b/gm
function highlight(text) {
  const out = []
  let last = 0
  let m
  let i = 0
  TOKEN.lastIndex = 0
  while ((m = TOKEN.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const [all, comment, str, colon, num, word] = m
    const cls = comment ? 'c' : str ? (colon ? 'k' : 's') : num ? 'n' : word ? 'w' : null
    out.push(
      <span key={i++} className={`hl-${cls}`}>
        {str || all}
      </span>,
    )
    if (colon) out.push(colon)
    last = m.index + all.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="api-copy"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        })
      }}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

function Code({ text, className = '' }) {
  return (
    <div className={`api-code ${className}`}>
      <CopyButton text={text} />
      <pre>
        <code>{highlight(text)}</code>
      </pre>
    </div>
  )
}

// One sample in three languages, with tabs. The chosen language is shared by every block.
function CodeTabs({ samples, lang, setLang }) {
  return (
    <div className="api-tabs">
      <div className="api-tabbar" role="tablist">
        {LANGS.map((l) => (
          <button key={l.id} role="tab" aria-selected={lang === l.id} className={lang === l.id ? 'on' : ''} onClick={() => setLang(l.id)}>
            {l.label}
          </button>
        ))}
      </div>
      <Code text={samples[lang]} />
    </div>
  )
}

function Response({ title = 'Example response', json, open = false }) {
  return (
    <details className="api-response" open={open}>
      <summary>
        <span className="api-status ok">200</span> {title}
      </summary>
      <Code text={json} className="json" />
    </details>
  )
}

// Same call in each language.
function samplesFor(path, query = '') {
  const url = `${API_BASE}${path}${query}`
  const pyParams = query
    ? `, params={${query
        .slice(1)
        .split('&')
        .map((kv) => kv.split('='))
        .map(([k, v]) => `"${k}": "${decodeURIComponent(v)}"`)
        .join(', ')}}`
    : ''
  return {
    js: `const res = await fetch('${url}')\nconst data = await res.json()\nconsole.log(data)`,
    py: `import requests\n\ndata = requests.get("${API_BASE}${path}"${pyParams}).json()\nprint(data)`,
    curl: `curl "${url}"`,
  }
}

const QUICK = {
  js: `const API = '${API_BASE}'

// 1. A player's raid history
const player = await (await fetch(\`\${API}/player/Amserau?difficulty=Mythic\`)).json()
console.log(player.totals)          // { raid_nights: 13, pulls: 230, kills: 27, wipes: 203 }

// 2. Every history entry carries its log id: open that night's log
const latest = player.history[0]    // newest kill first
const night = await (await fetch(\`\${API}/log/\${latest.log}\`)).json()

for (const pull of night.encounters) {
  if (pull.result !== 'kill') continue
  const top = pull.players[0]       // players come sorted by DPS
  console.log(\`\${pull.boss}: \${top.name} \${top.dps} DPS\`)
}`,
  py: `import requests

API = "${API_BASE}"

# 1. A player's raid history
player = requests.get(f"{API}/player/Amserau", params={"difficulty": "Mythic"}).json()
print(player["totals"])             # {'raid_nights': 13, 'pulls': 230, 'kills': 27, 'wipes': 203}

# 2. Every history entry carries its log id: open that night's log
latest = player["history"][0]       # newest kill first
night = requests.get(f"{API}/log/{latest['log']}").json()

for pull in night["encounters"]:
    if pull["result"] == "kill":
        top = pull["players"][0]    # players come sorted by DPS
        print(pull["boss"], top["name"], top["dps"], "DPS")`,
  curl: `# 1. A player's raid history
curl "${API_BASE}/player/Amserau?difficulty=Mythic"

# 2. Take a "log" id from the answer and open that night
curl "${API_BASE}/log/log_19b21ebb"`,
}

const ENDPOINTS = [
  {
    id: 'player',
    path: '/player/{name}',
    title: 'Player history',
    blurb: 'Everything one character did in raids: their profile, totals, best DPS and HPS per boss, and their pulls newest first. Kills only unless you ask for wipes.',
    params: [
      ['name', 'path', 'Character name. Not case sensitive.', 'Amserau'],
      ['difficulty', 'query', 'Only this difficulty: Mythic, Heroic, Normal.', 'Mythic'],
      ['raid', 'query', 'Only this raid.', 'The Emerald Nightmare'],
      ['wipes', 'query', 'true to include wipes in history.', 'true'],
      ['realm', 'query', 'Needed only when the name exists on more than one realm.', 'evermoon'],
      ['limit', 'query', 'How many history entries (1-1000, default 200).', '50'],
    ],
    call: ['/player/Amserau', '?difficulty=Mythic'],
    response: EXAMPLES.player,
    extra: { title: 'A wipe in history (with ?wipes=true)', json: EXAMPLES.playerWipe },
    fields: [
      ['totals', 'Raid nights, pulls, kills and wipes. A night uploaded by two raiders counts once.'],
      ['bests', 'Per boss and difficulty: kill count and the best DPS / HPS, each with its date, spec and log.'],
      ['history[].log', 'The log id of that night. Pass it to /log/{logid}.'],
      ['history[].link', 'Opens that exact pull on the CrowLogs site.'],
      ['history[].boss_hp_left', 'Wipes only: boss health left when the raid died, in %.'],
      ['history[].unranked', 'Present when the result was taken off the rankings (a game bug inflated it).'],
    ],
  },
  {
    id: 'log',
    path: '/log/{logid}',
    title: 'Raid log (one night)',
    blurb: 'One uploaded combat log: every pull in order, kills and wipes, with each player’s numbers. Get log ids from a player’s history or a week.',
    params: [['logid', 'path', 'The log id, e.g. from history[].log.', 'log_19b21ebb']],
    call: ['/log/log_19b21ebb', ''],
    response: EXAMPLES.log,
    fields: [
      ['encounters[]', 'Every pull, numbered in order, with result, duration and boss_hp_left on wipes.'],
      ['encounters[].players[]', 'Everyone in the pull, highest DPS first: class, spec, ilvl, dps, hps, damage, healing, deaths.'],
      ['label', 'How the site names the log: raid and the time the first pull started.'],
    ],
  },
  {
    id: 'weeks',
    path: '/weeks',
    title: 'Guild raid weeks',
    blurb: 'The guild’s own raids, one entry per lockout week (reset Wednesday 09:00). Two raiders’ uploads of the same night are merged. Same numbers as the Raids page.',
    params: [
      ['difficulty', 'query', 'Mythic (default), Heroic or Normal.', 'Heroic'],
      ['raid', 'query', 'Only this raid.', 'The Emerald Nightmare'],
    ],
    call: ['/weeks', '?difficulty=Mythic'],
    response: EXAMPLES.weeks,
    fields: [
      ['weeks[].first_kills', 'Bosses the guild killed for the first time that week.'],
      ['weeks[].logs', 'The uploads that make up the week (log ids).'],
      ['weeks[].nights', 'The raid evenings in that week.'],
    ],
  },
  {
    id: 'week',
    path: '/weeks/{n}',
    title: 'One raid week',
    blurb: 'A single week from /weeks with all its pulls across both nights, each with the players in it.',
    params: [
      ['n', 'path', 'Week number from /weeks.', '6'],
      ['difficulty', 'query', 'Same as /weeks.', 'Mythic'],
    ],
    call: ['/weeks/6', ''],
    response: EXAMPLES.week,
    fields: [['encounters[].night', 'Which evening of the week the pull belongs to.']],
  },
]

const ERRORS = [
  ['400', 'The request is malformed, e.g. an empty name.'],
  ['404', 'Nothing found: unknown player, log or week.'],
  ['409', 'The name exists on several realms: the answer lists them in "matches"; add ?realm=.'],
  ['429', 'Too many requests: over 60 a minute from your IP. Wait a minute.'],
  ['500', 'Something broke on our side.'],
]

const PRESETS = ['/player/Amserau?difficulty=Mythic', '/log/log_19b21ebb', '/weeks', '/weeks/10']

function TryIt() {
  const [path, setPath] = useState(PRESETS[0])
  const [state, setState] = useState(null) // { busy } | { status, text, ms }
  const send = async (p = path) => {
    setState({ busy: true })
    const t = performance.now()
    try {
      const res = await fetch(`${API_BASE}${p.startsWith('/') ? p : `/${p}`}`)
      const body = await res.json()
      setState({ status: res.status, text: JSON.stringify(body, null, 2), ms: Math.round(performance.now() - t) })
    } catch (e) {
      setState({ status: 0, text: e.message, ms: 0 })
    }
  }
  return (
    <section className="api-card api-try" id="try">
      <h2>Try it live</h2>
      <p className="api-muted">Sends a real request from your browser.</p>
      <form
        className="api-try-row"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <span className="api-method">GET</span>
        <span className="api-try-base">…/api</span>
        <input value={path} onChange={(e) => setPath(e.target.value)} spellCheck={false} aria-label="Path" />
        <button type="submit" disabled={state?.busy}>
          {state?.busy ? 'Sending…' : 'Send'}
        </button>
      </form>
      <div className="api-presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => {
              setPath(p)
              send(p)
            }}
          >
            {p}
          </button>
        ))}
      </div>
      {state && !state.busy && (
        <div className="api-try-out">
          <div className="api-try-meta">
            <span className={`api-status ${state.status >= 200 && state.status < 300 ? 'ok' : 'bad'}`}>{state.status || 'Error'}</span>
            {state.ms > 0 && <span className="api-muted">{state.ms} ms</span>}
          </div>
          <Code text={state.text} className="json tall" />
        </div>
      )}
    </section>
  )
}

export default function ApiDocsPage() {
  const [lang, setLang] = useState('js')
  return (
    <div className="api-page">
      <header className="api-hero">
        <h1>CrowLogs API</h1>
        <p>Raid data from CrowLogs for your own scripts, bots and sites: player histories, raid logs and the guild’s raid weeks.</p>
        <div className="api-badges">
          <span>Free</span>
          <span>No key needed</span>
          <span>Read-only</span>
          <span>JSON</span>
        </div>
        <div className="api-base">
          <span className="api-base-label">Base URL</span>
          <code>{API_BASE}</code>
          <CopyButton text={API_BASE} />
        </div>
      </header>

      <nav className="api-toc" aria-label="On this page">
        <a href="#/api" onClick={(e) => (e.preventDefault(), document.getElementById('quick')?.scrollIntoView({ behavior: 'smooth' }))}>
          Quick start
        </a>
        {ENDPOINTS.map((ep) => (
          <a key={ep.id} href="#/api" onClick={(e) => (e.preventDefault(), document.getElementById(ep.id)?.scrollIntoView({ behavior: 'smooth' }))}>
            {ep.title}
          </a>
        ))}
        <a href="#/api" onClick={(e) => (e.preventDefault(), document.getElementById('try')?.scrollIntoView({ behavior: 'smooth' }))}>
          Try it
        </a>
        <a href="#/api" onClick={(e) => (e.preventDefault(), document.getElementById('notes')?.scrollIntoView({ behavior: 'smooth' }))}>
          Errors & limits
        </a>
      </nav>

      <section className="api-card" id="quick">
        <h2>Quick start</h2>
        <p>
          Get a player’s history, then use a <code>log</code> id from it to open that whole raid night. That’s the pattern for most
          things: every answer carries the ids you need for the next call.
        </p>
        <CodeTabs samples={QUICK} lang={lang} setLang={setLang} />
        <p className="api-muted small">
          Python needs <code>pip install requests</code>. In Node, top-level <code>await</code> works in a <code>.mjs</code> file (Node 18+).
        </p>
      </section>

      {ENDPOINTS.map((ep) => (
        <section className="api-card" id={ep.id} key={ep.id}>
          <div className="api-ep-head">
            <span className="api-method">GET</span>
            <code className="api-path">{ep.path}</code>
          </div>
          <h2>{ep.title}</h2>
          <p>{ep.blurb}</p>
          <table className="api-params">
            <thead>
              <tr>
                <th>Parameter</th>
                <th>In</th>
                <th>What it does</th>
                <th>Example</th>
              </tr>
            </thead>
            <tbody>
              {ep.params.map(([n, where, what, ex]) => (
                <tr key={n}>
                  <td>
                    <code>{n}</code>
                  </td>
                  <td className={`api-in ${where}`}>{where}</td>
                  <td>{what}</td>
                  <td>
                    <code>{ex}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Call it</h3>
          <CodeTabs samples={samplesFor(...ep.call)} lang={lang} setLang={setLang} />
          <h3>What comes back</h3>
          <Response json={ep.response} open={ep.id === 'player'} />
          {ep.extra && <Response title={ep.extra.title} json={ep.extra.json} />}
          {ep.fields?.length > 0 && (
            <dl className="api-fields">
              {ep.fields.map(([k, v]) => (
                <div key={k}>
                  <dt>
                    <code>{k}</code>
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}

      <TryIt />

      <section className="api-card" id="notes">
        <h2>Good to know</h2>
        <ul className="api-notes">
          <li>
            <b>Dates</b> are the raid’s own clock as it was logged (server time), written <code>2026-12-15 22:18</code>.
          </li>
          <li>
            <b>Numbers</b>: on boss kills, damage and healing come from Tauri’s own record of the kill; wipes use the combat log.
          </li>
          <li>
            <b>Ids chain</b>: a <code>log</code> from a history or a week opens with <code>/log/{'{logid}'}</code>; every pull also has a{' '}
            <code>link</code> to its page on the site.
          </li>
          <li>
            <b>Limits</b>: 60 requests a minute per IP. Answers are cached for a minute, so polling faster gets nothing new.
          </li>
          <li>
            <b>Browsers</b>: CORS is open, so you can call it straight from a web page.
          </li>
        </ul>
        <h3>Errors</h3>
        <p>An error answers with its status code and a message:</p>
        <Code text={EXAMPLES.error} className="json" />
        <table className="api-params api-errors">
          <tbody>
            {ERRORS.map(([code, what]) => (
              <tr key={code}>
                <td>
                  <span className={`api-status ${code === '200' ? 'ok' : 'bad'}`}>{code}</span>
                </td>
                <td>{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
