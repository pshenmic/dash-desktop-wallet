import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type {
  AtmFilter,
  AtmSummaryDto,
  ExploreAction,
  ExploreBounds,
  ExploreCoord,
  ExplorePlaceDto,
} from '@renderer/api/types'
import { Button, ExternalLinkIcon, SearchIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Spinner from '@renderer/components/ui/Spinner'
import { toast } from '@renderer/components/ui/Toast'
import {
  ATM_FILTER_OPTIONS,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  EXPLORE_COPY,
  EXPLORE_PAGE_SIZE,
} from '@renderer/constants/explore'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import type { AtmsTabProps, PlaceMapPoint } from '@renderer/types/Explore'
import {
  atmKindLabel,
  buildAtmQuery,
  detectDistanceUnit,
  formatDistance,
} from '@renderer/utils/exploreDirectory'
import DirectoryGateCard from './DirectoryGateCard'
import PlaceMap from './PlaceMap'

export default function AtmsTab({
  status,
  syncing,
  onEnableAndSync,
  onSync,
  onRemoveData,
}: AtmsTabProps): React.JSX.Element {
  const { status: appStatus } = useAuth()
  const network = appStatus?.network ?? 'mainnet'
  const installed = status?.installed != null

  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  const [filter, setFilter] = useState<AtmFilter>('any')
  const [placeText, setPlaceText] = useState('')
  const [places, setPlaces] = useState<ExplorePlaceDto[]>([])
  const [center, setCenter] = useState<ExploreCoord>(DEFAULT_MAP_CENTER)
  const [zoom, setZoom] = useState(DEFAULT_MAP_ZOOM)
  const [bounds, setBounds] = useState<ExploreBounds | null>(null)
  const [items, setItems] = useState<AtmSummaryDto[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const unit = useMemo(() => detectDistanceUnit(), [])

  useEffect(() => {
    if (!installed) {
      setItems([])
      setTotal(0)
      return
    }
    let cancelled = false
    setLoading(true)
    const req = buildAtmQuery({
      text: query,
      filter,
      at: center,
      bounds,
      offset: 0,
      limit: EXPLORE_PAGE_SIZE,
    })
    void API.queryExploreAtms(network, req)
      .then((page) => {
        if (cancelled) return
        setItems(page.items)
        setTotal(page.total)
        setSelectedId((prev) =>
          prev != null && page.items.some((a) => a.id === prev)
            ? prev
            : (page.items[0]?.id ?? null),
        )
      })
      .catch(() => {
        if (cancelled) return
        setItems([])
        setTotal(0)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [installed, network, query, filter, center, bounds, status?.installed?.timestamp])

  useEffect(() => {
    if (!installed || placeText.trim().length < 2) {
      setPlaces([])
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      void API.queryExplorePlaces(network, placeText)
        .then((res) => {
          if (!cancelled) setPlaces(res)
        })
        .catch(() => {
          if (!cancelled) setPlaces([])
        })
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [installed, network, placeText])

  const handleViewChange = useCallback(
    (nextCenter: ExploreCoord, nextZoom: number, nextBounds: ExploreBounds): void => {
      setCenter(nextCenter)
      setZoom(nextZoom)
      setBounds(nextBounds)
    },
    [],
  )

  const mapPoints = useMemo<PlaceMapPoint[]>(
    () => items.map((a) => ({ id: String(a.id), coord: a.coord, label: a.name })),
    [items],
  )

  const selected = useMemo(
    () => items.find((a) => a.id === selectedId) ?? null,
    [items, selectedId],
  )

  const openAction = async (id: number, action: ExploreAction): Promise<void> => {
    setActionBusy(true)
    try {
      await API.openExploreAction(network, 'atm', id, action)
    } catch {
      toast.error('Could not open action.')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className={'flex flex-col gap-4'}>
      <DirectoryGateCard
        status={status}
        syncing={syncing}
        onEnableAndSync={onEnableAndSync}
        onSync={onSync}
        onRemoveData={onRemoveData}
      />

      {installed && (
        <>
          <div className={'flex flex-wrap items-center justify-between gap-3'}>
            <div className={'flex flex-1 flex-wrap items-center gap-2'}>
              <div className={'flex h-10 min-w-[200px] flex-1 items-center gap-2.5 rounded-xl border border-dash-primary-dark-blue/12 bg-transparent px-3 focus-within:border-dash-brand dark:border-white/15 dark:focus-within:border-dash-mint'}>
                <SearchIcon size={14} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/40 dark:text-white/40'} />
                <input
                  type={'text'}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={EXPLORE_COPY.searchAtms}
                  className={'w-full bg-transparent text-sm outline-none dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40'}
                />
              </div>

              <div className={'relative min-w-[180px]'}>
                <input
                  type={'text'}
                  value={placeText}
                  onChange={(e) => setPlaceText(e.target.value)}
                  placeholder={EXPLORE_COPY.searchLocation}
                  className={'h-10 w-full rounded-xl border border-dash-primary-dark-blue/12 bg-transparent px-3 text-sm outline-none dash-text-default placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand dark:border-white/15 dark:placeholder:text-white/40 dark:focus:border-dash-mint'}
                />
                {places.length > 0 && (
                  <div className={'absolute top-11 left-0 z-40 w-full overflow-hidden rounded-xl border border-dash-primary-dark-blue/12 bg-white shadow-lg dark:border-white/15 dark:bg-[#1a2b42]'}>
                    {places.map((p) => (
                      <button
                        key={`${p.label}-${p.coord.lat}-${p.coord.lon}`}
                        type={'button'}
                        onClick={() => {
                          setCenter(p.coord)
                          setZoom(11)
                          setBounds(null)
                          setPlaceText('')
                          setPlaces([])
                        }}
                        className={'flex w-full cursor-pointer items-center px-3 py-2 text-left text-xs font-medium dash-text-default hover:bg-dash-brand/10 dark:hover:bg-dash-mint/12'}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className={'inline-flex rounded-xl bg-dash-primary-dark-blue/5 p-1 dark:bg-white/6'} role={'group'}>
              {ATM_FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.value
                return (
                  <button
                    key={opt.value}
                    type={'button'}
                    aria-pressed={active}
                    onClick={() => setFilter(opt.value)}
                    className={`h-8 cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dash-text-default shadow-sm dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                        : 'text-dash-primary-dark-blue/55 hover:text-dash-primary-dark-blue dark:text-white/55 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className={'grid grid-cols-1 gap-4 lg:grid-cols-12'}>
            <div className={'flex flex-col gap-3 lg:col-span-7'}>
              <PlaceMap
                points={mapPoints}
                center={center}
                zoom={zoom}
                selectedId={selectedId != null ? String(selectedId) : null}
                onSelect={(id) => setSelectedId(Number(id))}
                onViewChange={handleViewChange}
              />

              {selected && (
                <div className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_SECTION}`}>
                  <div className={'flex min-w-0 flex-col gap-1'}>
                    <div className={'flex flex-wrap items-center gap-2'}>
                      <span className={'truncate text-sm font-semibold dash-text-default'}>
                        {selected.name}
                      </span>
                      <CustomBadge
                        variant={selected.kind === 'buyAndSell' ? 'accent' : 'default'}
                        text={atmKindLabel(selected.kind)}
                      />
                    </div>
                    <span className={'truncate text-xs text-dash-primary-dark-blue/60 dark:text-white/60'}>
                      {[selected.address[0], selected.city, selected.territory].filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <div className={'flex shrink-0 items-center gap-2'}>
                    {selected.hasWebsite && (
                      <Button
                        type={'button'}
                        size={'compact'}
                        variant={'outline'}
                        colorScheme={'primary-light'}
                        disabled={actionBusy}
                        onClick={() => void openAction(selected.id, 'website')}
                        className={'h-8 gap-1 rounded-lg px-2.5 text-xs'}
                      >
                        <WebIcon size={12} color={'currentColor'} />
                        {EXPLORE_COPY.website}
                      </Button>
                    )}
                    {selected.phone && (
                      <Button
                        type={'button'}
                        size={'compact'}
                        variant={'outline'}
                        colorScheme={'primary-light'}
                        disabled={actionBusy}
                        onClick={() => void openAction(selected.id, 'call')}
                        className={'h-8 rounded-lg px-2.5 text-xs'}
                      >
                        {EXPLORE_COPY.call}
                      </Button>
                    )}
                    <Button
                      type={'button'}
                      size={'compact'}
                      colorScheme={'brand'}
                      disabled={actionBusy}
                      onClick={() => void openAction(selected.id, 'directions')}
                      className={'h-8 gap-1 rounded-lg px-3 text-xs'}
                    >
                      <ExternalLinkIcon size={11} color={'currentColor'} />
                      {EXPLORE_COPY.directions}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className={'flex flex-col gap-2 lg:col-span-5'}>
              <div className={'flex items-center justify-between px-1'}>
                <span className={'text-xs font-semibold tracking-wide text-dash-primary-dark-blue/50 uppercase dark:text-white/50'}>
                  {total.toLocaleString()} ATMs
                </span>
                {bounds && (
                  <button
                    type={'button'}
                    onClick={() => {
                      setBounds(null)
                      setCenter(DEFAULT_MAP_CENTER)
                      setZoom(DEFAULT_MAP_ZOOM)
                    }}
                    className={'cursor-pointer text-xs font-medium text-dash-brand hover:underline dark:text-dash-mint'}
                  >
                    Reset view
                  </button>
                )}
              </div>

              {loading ? (
                <div className={'flex items-center justify-center py-12'}>
                  <Spinner size={22} className={'text-dash-brand dark:text-dash-mint'} />
                </div>
              ) : items.length === 0 ? (
                <div className={`flex items-center justify-center py-10 text-center ${SURFACE_SECTION}`}>
                  <p className={'text-xs font-medium text-dash-primary-dark-blue/55 dark:text-white/55'}>
                    {EXPLORE_COPY.noAtms}
                  </p>
                </div>
              ) : (
                <div className={'flex max-h-[420px] flex-col gap-1.5 overflow-y-auto pr-1'}>
                  {items.map((atm) => {
                    const active = atm.id === selectedId
                    const dist = formatDistance(atm.distanceKm, unit)
                    return (
                      <button
                        key={atm.id}
                        type={'button'}
                        onClick={() => {
                          setSelectedId(atm.id)
                          setCenter(atm.coord)
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors ${SURFACE_ROW} ${
                          active
                            ? 'ring-1 ring-dash-brand bg-dash-brand/6 dark:ring-dash-mint dark:bg-dash-mint/8'
                            : 'hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/6'
                        }`}
                      >
                        <div className={'flex min-w-0 flex-col gap-0.5'}>
                          <span className={'truncate text-sm font-semibold dash-text-default'}>
                            {atm.name}
                          </span>
                          <span className={'truncate text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
                            {[atm.city, atm.manufacturer].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                        <div className={'flex shrink-0 flex-col items-end gap-1'}>
                          <CustomBadge
                            variant={atm.kind === 'buyAndSell' ? 'accent' : 'default'}
                            text={atmKindLabel(atm.kind)}
                          />
                          {dist && (
                            <span className={'text-[11px] font-medium tabular-nums text-dash-primary-dark-blue/50 dark:text-white/50'}>
                              {dist}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
