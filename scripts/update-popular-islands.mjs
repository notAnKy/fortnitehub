// Refreshes the list of islands shown under "Top islands right now".
//
//   npm run islands:update
//
// It also runs by itself every Monday on GitHub (.github/workflows/update-islands.yml),
// which commits the new list so Vercel redeploys.
//
// Epic's Ecosystem API has no "most played" list, so this script:
//   1. finds candidates in Epic's hourly genre rankings (the top islands of
//      each of the 13 genres: about 13 requests), plus the islands already
//      on the list,
//   2. checks each candidate's peak players over the last 24 hours,
//   3. keeps the TOP_N busiest, looks up their names and creators, and writes
//      them to api/_popularIslands.ts,
//   4. re-checks Epic's own modes (Battle Royale, Reload, LEGO…) already on
//      the list.
// Usually takes a few minutes. The site's /api/live endpoint then ranks those
// islands live every 10 minutes.

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const API = 'https://api.fortnite.com/ecosystem/v1'
const OUT = fileURLToPath(new URL('../api/_popularIslands.ts', import.meta.url))
const TOP_N = 40
const PER_GENRE = 40 // how deep to look in each genre's ranking
const CONCURRENCY = 3
const REQUEST_TIMEOUT_MS = 15_000

// Epic modes we always want checked, even if missing from the current file.
const BASE_EPIC_MODES = ['experience_br', 'experience_reload', 'experience_blitz', 'campaign']

const sleep = ms => new Promise(r => setTimeout(r, ms))
const started = Date.now()
const elapsed = () => `${Math.round((Date.now() - started) / 1000)}s`

// GET JSON from Epic: null for 404, and null after 4 failed tries. Each try
// gives up after 15 seconds so one stuck request can't stall the whole run.
const getJson = async (url, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'fnhub-popular-islands' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (res.status === 404) return null
      if (res.ok) return await res.json()
    } catch { /* timed out or network error: retry */ }
    await sleep(800 * (i + 1))
  }
  return null
}

// Runs fn over items a few at a time, keeping the order.
const mapLimited = async (items, fn) => {
  const out = []
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    out.push(...await Promise.all(items.slice(i, i + CONCURRENCY).map(fn)))
    await sleep(100)
  }
  return out
}

// The current file: { epic: [...], islands: [...] } with code, title, creator.
const readCurrent = () => {
  try {
    const text = readFileSync(OUT, 'utf8')
    const split = text.indexOf('export const POPULAR_ISLANDS')
    const parse = part => [...part.matchAll(/\{ code: '([^']*)', title: '((?:\\'|[^'])*)', creator: '([^']*)' \}/g)]
      .map(m => ({ code: m[1], title: m[2].replace(/\\'/g, "'").replace(/\\\\/g, '\\'), creator: m[3] }))
    return { epic: parse(text.slice(0, split)), islands: parse(text.slice(split)) }
  } catch {
    return { epic: [], islands: [] }
  }
}

// Highest player count in the last 24 hours, or null if Epic has no data.
const peak24 = async code => {
  const data = await getJson(`${API}/islands/${encodeURIComponent(code)}/metrics/hour?metrics=peakCCU`)
  const values = (data?.peakCCU ?? []).map(p => p.value).filter(v => v != null)
  return values.length ? Math.max(...values) : null
}

const current = readCurrent()

// 1. Candidates from every genre's ranking.
console.log('Reading Epic\'s genre rankings…')
const genres = (await getJson(`${API}/genres`))?.data ?? []
const fromGenres = new Set()
for (const g of genres) {
  const page = await getJson(`${API}/genres/${g.slug}/rankings?size=${PER_GENRE}`)
  for (const item of page?.data ?? []) fromGenres.add(item.islandCode)
  console.log(`  ${g.displayName}: ${page?.data?.length ?? 0}`)
}
const known = new Map(current.islands.map(i => [i.code, i]))
const candidates = [...new Set([...fromGenres, ...known.keys()])]
console.log(`Checking ${candidates.length} candidate islands… (${elapsed()})`)

// 2. Their 24-hour peaks.
const checked = await mapLimited(candidates, async code => ({ code, peak24: await peak24(code) }))
const withData = checked.filter(c => c.peak24 != null).sort((a, b) => b.peak24 - a.peak24)

// 3. The busiest, with names and creators (looked up only for new ones).
const top = await mapLimited(withData.slice(0, TOP_N), async c => {
  if (known.has(c.code)) return { ...known.get(c.code), peak24: c.peak24 }
  const info = await getJson(`${API}/islands/${encodeURIComponent(c.code)}`)
  return info ? { code: c.code, title: info.title ?? c.code, creator: info.creatorCode ?? '', peak24: c.peak24 } : null
})
const islands = top.filter(Boolean)

// 4. Epic's own modes.
console.log(`Checking Epic modes… (${elapsed()})`)
const epicCodes = [...new Set([...current.epic.map(m => m.code), ...BASE_EPIC_MODES])]
const epicChecked = await mapLimited(epicCodes, async code => {
  const peak = await peak24(code)
  if (peak == null) return null
  const known = current.epic.find(m => m.code === code)
  const info = known ?? await getJson(`${API}/islands/${encodeURIComponent(code)}`)
  return info ? { code, title: info.title ?? code, creator: 'epic', peak24: peak } : null
})
const epicModes = epicChecked.filter(Boolean).sort((a, b) => b.peak24 - a.peak24)

// Safety check: if Epic had a bad day (rankings missing, most checks refused),
// stop without touching the saved list rather than replace it with a poor one.
if (fromGenres.size < 50 || islands.length < 20 || !epicModes.some(m => m.code === 'experience_br')) {
  console.error(
    `\nNot saving: ${fromGenres.size} islands from genre rankings, ${islands.length} with data, ` +
    `Battle Royale ${epicModes.some(m => m.code === 'experience_br') ? 'found' : 'missing'}. The current list is unchanged.`,
  )
  process.exit(1)
}

// 5. Write the list.
const esc = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
const lines = list => list
  .map(i => `  { code: '${i.code}', title: '${esc(i.title)}', creator: '${esc(i.creator)}' },`)
  .join('\n')

writeFileSync(
  OUT,
  `// Generated by scripts/update-popular-islands.mjs on ${new Date().toISOString().slice(0, 10)}.
// Ranked live by /api/live. Re-run \`npm run islands:update\` to refresh.

export interface TrackedIsland {
  code: string
  title: string
  creator: string
}

// Epic's own modes (Battle Royale, Reload, LEGO Fortnite…).
export const EPIC_MODES: TrackedIsland[] = [
${lines(epicModes)}
]

// The most played Creative / UEFN islands we found.
export const POPULAR_ISLANDS: TrackedIsland[] = [
${lines(islands)}
]
`,
)

const newOnes = islands.filter(i => !known.has(i.code))
console.log(`\nSaved ${epicModes.length} Epic modes and ${islands.length} islands to api/_popularIslands.ts in ${elapsed()}.`)
console.log(`New on the list: ${newOnes.length ? newOnes.map(i => i.title).join(', ') : 'none'}`)
console.log('Busiest islands in the last 24 hours:')
for (const i of islands.slice(0, 10)) console.log(`  ${i.peak24.toLocaleString().padStart(9)}  ${i.title} (${i.creator})`)
