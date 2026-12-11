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

export const buildMarkers = (pois: MapPoi[]): MapMarker[] =>
  pois
    .map(p => ({
      id: p.id,
      name: p.name,
      kind: (p.id.includes('.POI.') ? 'named' : 'landmark') as MarkerKind,
      ...worldToMap(p.location.x, p.location.y),
    }))
    .filter(m => m.name && m.u >= 0 && m.u <= 1 && m.v >= 0 && m.v <= 1)
    .sort((a, b) => a.name.localeCompare(b.name))

export const MARKER_GROUPS: { kind: MarkerKind; label: string }[] = [
  { kind: 'named',    label: 'Named Locations' },
  { kind: 'landmark', label: 'Landmarks'       },
]
