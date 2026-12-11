// Battle Royale map helpers: turns /v1/map POIs into markers we can draw on the
// blank map image ourselves (instead of using the image with baked-in labels).

export interface MapPoi {
  id: string
  name: string
  location: { x: number; y: number; z: number }
}

export interface MapData {
  images: { blank: string; pois: string }
  pois: MapPoi[]
}

export type MarkerKind = 'named' | 'landmark'

export interface MapMarker {
  id: string
  name: string
  kind: MarkerKind
  // Position on the map image, 0–1 from the left / top edge.
  u: number
  v: number
  heightMeters: number
}

// Game world → map image. Measured against the labels fortnite-api draws on
// its own map_en.png (14 named locations matched within ~0.3% of the image).
// Game x runs left→right and y runs top→bottom on the 2048 px image.
// If a new season moves the map, re-measure these three numbers.
const IMAGE_SIZE = 2048
const SCALE = 0.00655866
const OFFSET_X = 976.5
const OFFSET_Y = 1015.4

export const worldToMap = (x: number, y: number) => ({
  u: (SCALE * x + OFFSET_X) / IMAGE_SIZE,
  v: (SCALE * y + OFFSET_Y) / IMAGE_SIZE,
})

// Map image → game world (inverse of worldToMap).
export const mapToWorld = (u: number, v: number) => ({
  x: (u * IMAGE_SIZE - OFFSET_X) / SCALE,
  y: (v * IMAGE_SIZE - OFFSET_Y) / SCALE,
})

// Game units are centimetres.
export const distanceMeters = (a: { u: number; v: number }, b: { u: number; v: number }) => {
  const wa = mapToWorld(a.u, a.v)
  const wb = mapToWorld(b.u, b.v)
  return Math.hypot(wa.x - wb.x, wa.y - wb.y) / 100
}

// The in-game map grid: 10 × 10 over the whole map, columns A–J, rows 1–10.
export const GRID_SIZE = 10
export const GRID_COLUMNS = 'ABCDEFGHIJ'.split('')
export const gridCell = (u: number, v: number) => {
  const col = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(u * GRID_SIZE)))
  const row = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(v * GRID_SIZE)))
  return `${GRID_COLUMNS[col]}${row + 1}`
}

export const nearestMarker = (markers: MapMarker[], u: number, v: number) => {
  let best: MapMarker | null = null
  let bestD = Infinity
  for (const m of markers) {
    const d = (m.u - u) ** 2 + (m.v - v) ** 2
    if (d < bestD) { bestD = d; best = m }
  }
  return best
}

export const buildMarkers = (pois: MapPoi[]): MapMarker[] =>
  pois
    .map(p => ({
      id: p.id,
      name: p.name,
      kind: (p.id.includes('.POI.') ? 'named' : 'landmark') as MarkerKind,
      ...worldToMap(p.location.x, p.location.y),
      heightMeters: Math.round(p.location.z / 100),
    }))
    .filter(m => m.name && m.u >= 0 && m.u <= 1 && m.v >= 0 && m.v <= 1)
    .sort((a, b) => a.name.localeCompare(b.name))

export const MARKER_GROUPS: { kind: MarkerKind; label: string }[] = [
  { kind: 'named',    label: 'Named Locations' },
  { kind: 'landmark', label: 'Landmarks'       },
]
