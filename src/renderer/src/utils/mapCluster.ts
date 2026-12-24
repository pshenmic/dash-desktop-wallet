import type { ExploreBounds, ExploreCoord } from '@renderer/api/types'
import { MAP_TILE_SIZE } from '@renderer/constants/explore'
import type { PinGroup, ScreenPoint } from '@renderer/types/Explore'

const MAX_LAT = 85.05112878

export function clampLat(lat: number): number {
  return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
}

export function wrapLon(lon: number): number {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 && lon > 0 ? 180 : wrapped
}

export function latLonToWorldPx(coord: ExploreCoord, zoom: number, tileSize = MAP_TILE_SIZE): { x: number; y: number } {
  const scale = tileSize * 2 ** zoom
  const lat = clampLat(coord.lat)
  const rad = (lat * Math.PI) / 180
  const x = ((coord.lon + 180) / 360) * scale
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale
  return { x, y }
}

export function worldPxToLatLon(x: number, y: number, zoom: number, tileSize = MAP_TILE_SIZE): ExploreCoord {
  const scale = tileSize * 2 ** zoom
  const lon = wrapLon((x / scale) * 360 - 180)
  const n = Math.PI - (2 * Math.PI * y) / scale
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))))
  return { lat, lon }
}

export function viewportBounds(
  center: ExploreCoord,
  zoom: number,
  width: number,
  height: number,
  tileSize = MAP_TILE_SIZE,
): ExploreBounds {
  const c = latLonToWorldPx(center, zoom, tileSize)
  const scale = tileSize * 2 ** zoom
  const halfW = width / 2
  const halfH = height / 2
  const sw = worldPxToLatLon(c.x - halfW, c.y + halfH, zoom, tileSize)
  const ne = worldPxToLatLon(c.x + halfW, c.y - halfH, zoom, tileSize)
  const wide = width >= scale * 0.99
  const round5 = (v: number): number => Math.round(v * 1e5) / 1e5
  return {
    south: round5(Math.max(-90, sw.lat)),
    north: round5(Math.min(90, ne.lat)),
    west: wide ? -180 : round5(sw.lon),
    east: wide ? 180 : round5(ne.lon),
  }
}

export function groupPins(
  points: readonly ScreenPoint[],
  radius: number,
  keepId: string | null = null,
): PinGroup[] {
  const groups: Array<PinGroup & { sx: number; sy: number }> = []
  const r2 = radius * radius

  for (const p of points) {
    if (p.id === keepId) {
      groups.push({ ids: [p.id], x: p.x, y: p.y, sx: p.x, sy: p.y })
      continue
    }
    const near = groups.find(
      (g) => g.ids[0] !== keepId && (g.x - p.x) ** 2 + (g.y - p.y) ** 2 <= r2,
    )
    if (!near) {
      groups.push({ ids: [p.id], x: p.x, y: p.y, sx: p.x, sy: p.y })
      continue
    }
    near.ids.push(p.id)
    near.sx += p.x
    near.sy += p.y
    near.x = near.sx / near.ids.length
    near.y = near.sy / near.ids.length
  }

  return groups.map(({ ids, x, y }) => ({ ids, x, y }))
}

export function boundsOf(points: readonly ExploreCoord[]): ExploreBounds | null {
  if (points.length === 0) return null
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const p of points) {
    west = Math.min(west, p.lon)
    east = Math.max(east, p.lon)
    south = Math.min(south, p.lat)
    north = Math.max(north, p.lat)
  }
  return { south, north, west, east }
}

export function kmApart(a: ExploreCoord, b: ExploreCoord): number {
  const rad = Math.PI / 180
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * rad)
  const y = b.lat - a.lat
  return Math.sqrt(x * x + y * y) * 111.32
}

export function normalizeBounds(
  sw: { lat: number; lng: number },
  ne: { lat: number; lng: number },
): ExploreBounds {
  const south = Math.max(-90, Math.min(90, sw.lat))
  const north = Math.max(south, Math.min(90, ne.lat))
  const wide = ne.lng - sw.lng >= 359.99
  const round5 = (v: number): number => Math.round(v * 1e5) / 1e5
  return {
    south: round5(south),
    north: round5(north),
    west: wide ? -180 : round5(wrapLon(sw.lng)),
    east: wide ? 180 : round5(wrapLon(ne.lng)),
  }
}
