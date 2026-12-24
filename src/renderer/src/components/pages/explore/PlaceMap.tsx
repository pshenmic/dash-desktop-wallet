import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import {
  EXPLORE_COPY,
  MAP_CLUSTER_RADIUS_PX,
  MAP_TILE_SIZE,
  MAX_MAP_ZOOM,
  MAX_TILE_CACHE_ENTRIES,
  MIN_MAP_ZOOM,
} from '@renderer/constants/explore'
import type { PlaceMapProps } from '@renderer/types/Explore'
import {
  groupPins,
  latLonToWorldPx,
  viewportBounds,
  worldPxToLatLon,
} from '@renderer/utils/mapCluster'

const tileMemoryCache = new Map<string, string | null>()

function rememberTile(key: string, dataUrl: string | null): void {
  if (tileMemoryCache.has(key)) {
    tileMemoryCache.delete(key)
  } else if (tileMemoryCache.size >= MAX_TILE_CACHE_ENTRIES) {
    const oldest = tileMemoryCache.keys().next().value
    if (oldest !== undefined) tileMemoryCache.delete(oldest)
  }
  tileMemoryCache.set(key, dataUrl)
}

interface VisibleTile {
  key: string
  z: number
  x: number
  y: number
  left: number
  top: number
}

export default function PlaceMap({
  points,
  center,
  zoom,
  selectedId,
  onSelect,
  onViewChange,
}: PlaceMapProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 520, height: 340 })
  const [tileMap, setTileMap] = useState<Record<string, string | null>>({})
  const [dragState, setDragState] = useState<{
    startX: number
    startY: number
    originWorldX: number
    originWorldY: number
  } | null>(null)
  const [anyTileLoaded, setAnyTileLoaded] = useState(false)
  const [anyTileFailed, setAnyTileFailed] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = (): void => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
      }
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const centerWorld = useMemo(() => latLonToWorldPx(center, zoom, MAP_TILE_SIZE), [center, zoom])

  const visibleTiles = useMemo<VisibleTile[]>(() => {
    const count = 2 ** zoom
    const minTileX = Math.floor((centerWorld.x - size.width / 2) / MAP_TILE_SIZE)
    const maxTileX = Math.floor((centerWorld.x + size.width / 2) / MAP_TILE_SIZE)
    const minTileY = Math.max(0, Math.floor((centerWorld.y - size.height / 2) / MAP_TILE_SIZE))
    const maxTileY = Math.min(count - 1, Math.floor((centerWorld.y + size.height / 2) / MAP_TILE_SIZE))
    const out: VisibleTile[] = []
    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        const wrappedX = ((tx % count) + count) % count
        out.push({
          key: `${zoom}_${wrappedX}_${ty}`,
          z: zoom,
          x: wrappedX,
          y: ty,
          left: tx * MAP_TILE_SIZE - centerWorld.x + size.width / 2,
          top: ty * MAP_TILE_SIZE - centerWorld.y + size.height / 2,
        })
      }
    }
    return out
  }, [centerWorld, size, zoom])

  useEffect(() => {
    let cancelled = false
    const pending: VisibleTile[] = []
    const immediate: Record<string, string | null> = {}

    for (const tile of visibleTiles) {
      if (tileMemoryCache.has(tile.key)) {
        const cached = tileMemoryCache.get(tile.key) ?? null
        immediate[tile.key] = cached
        if (cached) setAnyTileLoaded(true)
      } else {
        pending.push(tile)
      }
    }

    if (Object.keys(immediate).length > 0) {
      setTileMap((prev) => ({ ...prev, ...immediate }))
    }

    for (const tile of pending) {
      void API.fetchMapTile(tile.z, tile.x, tile.y)
        .then((res) => {
          const url = res?.dataUrl ?? null
          rememberTile(tile.key, url)
          if (cancelled) return
          if (url) setAnyTileLoaded(true)
          else setAnyTileFailed(true)
          setTileMap((prev) => ({ ...prev, [tile.key]: url }))
        })
        .catch(() => {
          rememberTile(tile.key, null)
          if (!cancelled) {
            setAnyTileFailed(true)
            setTileMap((prev) => ({ ...prev, [tile.key]: null }))
          }
        })
    }

    return () => {
      cancelled = true
    }
  }, [visibleTiles])

  const emitView = useCallback(
    (nextCenter: { lat: number; lon: number }, nextZoom: number): void => {
      const clampedZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, nextZoom))
      const bounds = viewportBounds(nextCenter, clampedZoom, size.width, size.height, MAP_TILE_SIZE)
      onViewChange(nextCenter, clampedZoom, bounds)
    },
    [onViewChange, size.height, size.width],
  )

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragState({
      startX: e.clientX,
      startY: e.clientY,
      originWorldX: centerWorld.x,
      originWorldY: centerWorld.y,
    })
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragState) return
    const dx = e.clientX - dragState.startX
    const dy = e.clientY - dragState.startY
    const nextCenter = worldPxToLatLon(
      dragState.originWorldX - dx,
      dragState.originWorldY - dy,
      zoom,
      MAP_TILE_SIZE,
    )
    emitView(nextCenter, zoom)
  }

  const handlePointerUp = (): void => {
    setDragState(null)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const delta = e.deltaY < 0 ? 1 : -1
    const nextZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom + delta))
    if (nextZoom !== zoom) emitView(center, nextZoom)
  }

  const screenPoints = useMemo(() => {
    return points
      .map((p) => {
        const w = latLonToWorldPx(p.coord, zoom, MAP_TILE_SIZE)
        return {
          id: p.id,
          x: w.x - centerWorld.x + size.width / 2,
          y: w.y - centerWorld.y + size.height / 2,
        }
      })
      .filter((p) => p.x >= -32 && p.x <= size.width + 32 && p.y >= -32 && p.y <= size.height + 32)
  }, [centerWorld, points, size, zoom])

  const clusters = useMemo(
    () => groupPins(screenPoints, MAP_CLUSTER_RADIUS_PX, selectedId),
    [screenPoints, selectedId],
  )

  const pointById = useMemo(() => new Map(points.map((p) => [p.id, p])), [points])

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className={`relative h-[340px] w-full overflow-hidden rounded-2xl border border-dash-primary-dark-blue/10 bg-[#e9eff6] select-none dark:border-white/12 dark:bg-[#0f1f36] ${dragState ? 'cursor-grabbing' : 'cursor-grab'}`}
    >
      {/* Subtle coordinate grid visible when offline or before tiles paint */}
      <div
        aria-hidden={'true'}
        className={'pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(12,28,51,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(12,28,51,0.06)_1px,transparent_1px)] bg-[size:32px_32px] dark:bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)]'}
      />

      {/* Cached OSM raster tiles (data: URLs from main process) */}
      {visibleTiles.map((tile) => {
        const src = tileMap[tile.key]
        if (!src) return null
        return (
          <img
            key={`${tile.key}-${Math.round(tile.left)}-${Math.round(tile.top)}`}
            src={src}
            alt={''}
            draggable={false}
            className={'pointer-events-none absolute size-[256px] max-w-none dark:brightness-[0.82] dark:contrast-[1.05] dark:invert-[0.88] dark:hue-rotate-180'}
            style={{ left: `${tile.left}px`, top: `${tile.top}px` }}
          />
        )
      })}

      {/* Clustered & individual pins */}
      {clusters.map((group) => {
        const isCluster = group.ids.length > 1
        const single = !isCluster ? pointById.get(group.ids[0]) : undefined
        const isSelected = !isCluster && group.ids[0] === selectedId

        if (isCluster) {
          return (
            <button
              key={`c-${group.ids.join(',')}`}
              type={'button'}
              onClick={() => {
                const first = pointById.get(group.ids[0])
                if (first) emitView(first.coord, Math.min(MAX_MAP_ZOOM, zoom + 2))
              }}
              aria-label={`${group.ids.length} ATMs`}
              className={'absolute -translate-x-1/2 -translate-y-1/2 flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-dash-brand text-xs font-bold tabular-nums text-white shadow-md transition-transform hover:scale-110 dark:border-dash-primary-dark-blue dark:bg-dash-mint dark:text-dash-primary-dark-blue'}
              style={{ left: `${group.x}px`, top: `${group.y}px` }}
            >
              {group.ids.length}
            </button>
          )
        }

        return (
          <button
            key={group.ids[0]}
            type={'button'}
            onClick={() => onSelect(group.ids[0])}
            title={single?.label}
            aria-label={single?.label ?? 'ATM'}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex cursor-pointer items-center justify-center rounded-full border-2 shadow-md transition-transform ${
              isSelected
                ? 'z-20 size-8 scale-110 border-white bg-dash-brand text-[10px] font-extrabold text-white dark:border-dash-primary-dark-blue dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                : 'z-10 size-6 border-white bg-dash-brand/90 text-[9px] font-bold text-white hover:scale-110 dark:border-dash-primary-dark-blue dark:bg-dash-mint/90 dark:text-dash-primary-dark-blue'
            }`}
            style={{ left: `${group.x}px`, top: `${group.y}px` }}
          >
            D
          </button>
        )
      })}

      {/* Map zoom controls */}
      <div className={'absolute top-3 right-3 z-30 flex flex-col gap-1.5'}>
        <button
          type={'button'}
          aria-label={'Zoom in'}
          disabled={zoom >= MAX_MAP_ZOOM}
          onClick={() => emitView(center, zoom + 1)}
          className={'flex size-8 cursor-pointer items-center justify-center rounded-xl border border-dash-primary-dark-blue/12 bg-white/95 text-base font-semibold dash-text-default shadow-sm transition-colors hover:bg-white disabled:opacity-40 dark:border-white/15 dark:bg-dash-primary-dark-blue/90 dark:hover:bg-dash-primary-dark-blue'}
        >
          +
        </button>
        <button
          type={'button'}
          aria-label={'Zoom out'}
          disabled={zoom <= MIN_MAP_ZOOM}
          onClick={() => emitView(center, zoom - 1)}
          className={'flex size-8 cursor-pointer items-center justify-center rounded-xl border border-dash-primary-dark-blue/12 bg-white/95 text-base font-semibold dash-text-default shadow-sm transition-colors hover:bg-white disabled:opacity-40 dark:border-white/15 dark:bg-dash-primary-dark-blue/90 dark:hover:bg-dash-primary-dark-blue'}
        >
          −
        </button>
      </div>

      {/* Status pill / Attribution */}
      <div className={'pointer-events-none absolute bottom-2 left-2.5 z-30 flex items-center gap-2 rounded-lg bg-white/85 px-2 py-0.5 text-[10px] font-medium text-dash-primary-dark-blue/65 backdrop-blur-sm dark:bg-dash-primary-dark-blue/80 dark:text-white/65'}>
        {!anyTileLoaded && anyTileFailed ? (
          <span>{EXPLORE_COPY.offlineMapNote}</span>
        ) : (
          <span>© OpenStreetMap</span>
        )}
        <span className={'tabular-nums'}>z{zoom}</span>
      </div>
    </div>
  )
}
