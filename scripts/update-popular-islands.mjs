// Refreshes the list of islands shown under "Top islands right now".
//
//   npm run islands:update
//
// It also runs by itself every Monday on GitHub (.github/workflows/update-islands.yml),
// which commits the new list so Vercel redeploys.
//
// Epic's Ecosystem API has no "most played" ranking, so this script:
//   1. downloads the list of every published island (~285,000, about 2 minutes),
//   2. picks candidates: everything by well-known creators, everything by the
//      creators already on the list, and exact matches for popular map names,
//   3. checks each candidate's player numbers for the last 24 hours (gently, so
//      Epic doesn't refuse requests),
//   4. keeps the TOP_N busiest and writes them to api/_popularIslands.ts,
//   5. does the same for Epic's own modes (Battle Royale, Reload, LEGO…).
// The site's /api/live endpoint then ranks those live every 10 minutes.
//
// To track a creator or map that isn't being picked up, add it below.

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const API = 'https://api.fortnite.com/ecosystem/v1'
const OUT = fileURLToPath(new URL('../api/_popularIslands.ts', import.meta.url))
const TOP_N = 40
const CONCURRENCY = 3

// Well-known creators (lower case). Epic's own modes are handled separately below.
const SEED_CREATORS = [
  'ferins', 'hive', 'rvb', 'bullseye', 'moussamaps', 'heavyblue', 'goodgamers',
  'thepitland', 'foad', 'smuti', '3dh', 'jesgran', 'geerzy', 'nokit',
]

// Popular map names, matched exactly (lower case), to catch other creators.
const SEED_TITLES = [
  'steal the brainrot', 'pillars', '1v1 with every gun', 'mega red vs blue',
  'box pvp', 'piece control 2v2', 'only up', 'red vs blue', 'zone wars',
]

const sleep = ms => new Promise(r => setTimeout(r, ms))

const getJson = async (url, tries = 4) => {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'fnhub-popular-islands' } })
      if (res.status === 404) return null
      if (res.ok) return await res.json()
    } catch { /* retry */ }
    await sleep(800 * (i + 1))
  }
  return null
}

const readCurrentCreators = () => {
  try {
    const text = readFileSync(OUT, 'utf8')
    return [...text.matchAll(/creator: '([^']*)'/g)].map(m => m[1].toLowerCase())
  } catch {
    return []
  }
}

// 1. Every published island.
console.log('Downloading the island list…')
const all = []
let next = `${API}/islands?size=1000`
while (next) {
  const page = await getJson(next)
  if (!page) throw new Error('Could not download the island list. Try again later.')
  for (const it of page.data ?? []) all.push({ code: it.code, title: it.title ?? '', creator: it.creatorCode ?? '' })
  next = page.links?.next ? `https://api.fortnite.com${page.links.next}` : null
  if (all.length % 50000 < 1000) console.log(`  ${all.length.toLocaleString()} islands…`)
}
console.log(`  ${all.length.toLocaleString()} islands in total`)

// 2. Candidates.
const creators = new Set([...SEED_CREATORS, ...readCurrentCreators()])
const titles = new Set(SEED_TITLES)
const candidates = all.filter(
  i => creators.has(i.creator.toLowerCase()) || titles.has(i.title.trim().toLowerCase()),
)
console.log(`Checking ${candidates.length} candidate islands…`)

// 3. 24-hour numbers, a few at a time.
const withPeaks = async list => {
  const out = []
  for (let i = 0; i < list.length; i += CONCURRENCY) {
    const batch = list.slice(i, i + CONCURRENCY)
    const metrics = await Promise.all(batch.map(c => getJson(`${API}/islands/${c.code}/metrics/hour`)))
    batch.forEach((c, j) => {
      const peaks = (metrics[j]?.peakCCU ?? []).map(p => p.value).filter(v => v != null)
      if (peaks.length) out.push({ ...c, peak24: Math.max(...peaks) })
    })
    await sleep(150)
  }
  return out
}
const results = await withPeaks(candidates)

// Epic's own modes: Epic-made entries that aren't one of the ~14,000 tournament sessions.
const epicCandidates = all.filter(
  i => i.creator.toLowerCase() === 'epic' &&
    !/^(tournament_|set_showdown|playlist_showdown)/.test(i.code),
)
console.log(`Checking ${epicCandidates.length} Epic modes…`)
const epicModes = (await withPeaks(epicCandidates)).sort((a, b) => b.peak24 - a.peak24)

// Safety check: if Epic had a bad day (list cut short, most checks refused),
// stop without touching the saved list rather than replace it with a poor one.
if (all.length < 100_000 || results.length < 20 || !epicModes.some(m => m.code === 'experience_br')) {
  console.error(
    `\nNot saving: only ${all.length.toLocaleString()} islands listed, ${results.length} with data, ` +
    `Battle Royale ${epicModes.some(m => m.code === 'experience_br') ? 'found' : 'missing'}. The current list is unchanged.`,
  )
  process.exit(1)
}

// 4. Keep the busiest and write the list.
results.sort((a, b) => b.peak24 - a.peak24)
const top = results.slice(0, TOP_N)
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
${lines(top)}
]
`,
)

console.log(`\nSaved ${epicModes.length} Epic modes and ${top.length} islands to api/_popularIslands.ts.`)
console.log('Epic modes:', epicModes.map(m => m.title).join(', '))
console.log('Busiest islands in the last 24 hours:')
for (const i of top.slice(0, 10)) console.log(`  ${i.peak24.toLocaleString().padStart(9)}  ${i.title} (${i.creator})`)
