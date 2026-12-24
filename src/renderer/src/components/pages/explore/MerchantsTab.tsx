import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type {
  ExploreSort,
  MerchantScope,
  MerchantSummaryDto,
  PaymentFilter,
} from '@renderer/api/types'
import { ChevronIcon, SearchIcon } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Spinner from '@renderer/components/ui/Spinner'
import {
  DEFAULT_MAP_CENTER,
  EXPLORE_COPY,
  EXPLORE_PAGE_SIZE,
  MERCHANT_PAYMENT_OPTIONS,
  MERCHANT_SCOPE_OPTIONS,
  MERCHANT_SORT_OPTIONS,
  MONOGRAM_TONE_CLASSES,
} from '@renderer/constants/explore'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import type { MerchantsTabProps } from '@renderer/types/Explore'
import {
  buildMerchantQuery,
  detectDistanceUnit,
  formatDiscountBps,
  formatDistance,
  merchantMonogram,
  merchantSubtitle,
  monogramToneIndex,
} from '@renderer/utils/exploreDirectory'
import DirectoryGateCard from './DirectoryGateCard'
import MerchantDetailModal from './MerchantDetailModal'

export default function MerchantsTab({
  status,
  syncing,
  onEnableAndSync,
  onSync,
  onRemoveData,
}: MerchantsTabProps): React.JSX.Element {
  const { status: appStatus } = useAuth()
  const network = appStatus?.network ?? 'mainnet'
  const installed = status?.installed != null

  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  const [scope, setScope] = useState<MerchantScope>('all')
  const [payment, setPayment] = useState<PaymentFilter>('any')
  const [sort, setSort] = useState<ExploreSort>('name')
  const [items, setItems] = useState<MerchantSummaryDto[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [selected, setSelected] = useState<MerchantSummaryDto | null>(null)
  const [logos, setLogos] = useState<Record<string, string | null>>({})
  const unit = useMemo(() => detectDistanceUnit(), [])
  const anchor = scope === 'nearby' ? DEFAULT_MAP_CENTER : null

  useEffect(() => {
    if (!installed) {
      setItems([])
      setTotal(0)
      return
    }
    let cancelled = false
    setLoading(true)
    const req = buildMerchantQuery({
      text: query,
      scope,
      payment,
      sort,
      at: anchor,
      offset: 0,
      limit: EXPLORE_PAGE_SIZE,
    })
    void API.queryExploreMerchants(network, req)
      .then((page) => {
        if (cancelled) return
        setItems(page.items)
        setTotal(page.total)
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
  }, [installed, network, query, scope, payment, sort, anchor, status?.installed?.timestamp])

  useEffect(() => {
    if (!installed || items.length === 0) return
    let cancelled = false
    const missing = items.filter((m) => m.hasLogo && !(m.merchantId in logos)).slice(0, 12)
    for (const m of missing) {
      void API.fetchExploreLogo(network, m.merchantId)
        .then((url) => {
          if (!cancelled) {
            setLogos((prev) => ({ ...prev, [m.merchantId]: url }))
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLogos((prev) => ({ ...prev, [m.merchantId]: null }))
          }
        })
    }
    return () => {
      cancelled = true
    }
  }, [installed, items, network, logos])

  const loadMore = async (): Promise<void> => {
    if (loadingMore || items.length >= total) return
    setLoadingMore(true)
    try {
      const req = buildMerchantQuery({
        text: query,
        scope,
        payment,
        sort,
        at: anchor,
        offset: items.length,
        limit: EXPLORE_PAGE_SIZE,
      })
      const page = await API.queryExploreMerchants(network, req)
      setItems((prev) => [...prev, ...page.items])
      setTotal(page.total)
    } catch {
      // keep existing items on transient failure
    } finally {
      setLoadingMore(false)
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
            <div className={'flex h-10 min-w-[240px] flex-1 items-center gap-2.5 rounded-xl border border-dash-primary-dark-blue/12 bg-transparent px-3 focus-within:border-dash-brand dark:border-white/15 dark:focus-within:border-dash-mint'}>
              <SearchIcon size={14} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/40 dark:text-white/40'} />
              <input
                type={'text'}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={EXPLORE_COPY.searchMerchants}
                className={'w-full bg-transparent text-sm outline-none dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40'}
              />
            </div>

            <div className={'inline-flex rounded-xl bg-dash-primary-dark-blue/5 p-1 dark:bg-white/6'} role={'group'}>
              {MERCHANT_SCOPE_OPTIONS.map((opt) => {
                const active = scope === opt.value
                return (
                  <button
                    key={opt.value}
                    type={'button'}
                    aria-pressed={active}
                    onClick={() => setScope(opt.value)}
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

          <div className={'flex flex-wrap items-center justify-between gap-3'}>
            <div className={'flex items-center gap-1.5'} role={'group'}>
              {MERCHANT_PAYMENT_OPTIONS.map((opt) => {
                const active = payment === opt.value
                return (
                  <button
                    key={opt.value}
                    type={'button'}
                    aria-pressed={active}
                    onClick={() => setPayment(opt.value)}
                    className={`h-7 cursor-pointer rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-dash-brand/14 text-dash-brand dark:bg-dash-mint/14 dark:text-dash-mint'
                        : 'bg-dash-primary-dark-blue/4 text-dash-primary-dark-blue/55 hover:text-dash-primary-dark-blue dark:bg-white/6 dark:text-white/55 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            <div className={'flex items-center gap-3'}>
              <span className={'text-xs font-medium tabular-nums text-dash-primary-dark-blue/50 dark:text-white/50'}>
                {total.toLocaleString()} results
              </span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as ExploreSort)}
                aria-label={'Sort merchants'}
                className={'h-7 cursor-pointer rounded-lg border border-dash-primary-dark-blue/12 bg-white px-2 text-xs font-medium dash-text-default outline-none dark:border-white/15 dark:bg-[#1a2b42]'}
              >
                {MERCHANT_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className={'h-px w-full bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

          {loading ? (
            <div className={'flex items-center justify-center py-12'}>
              <Spinner size={24} className={'text-dash-brand dark:text-dash-mint'} />
            </div>
          ) : items.length === 0 ? (
            <div className={'flex flex-col items-center justify-center py-12 text-center'}>
              <p className={'text-sm font-medium text-dash-primary-dark-blue/55 dark:text-white/55'}>
                {EXPLORE_COPY.noMerchants}
              </p>
            </div>
          ) : (
            <div className={'flex flex-col gap-2'}>
              {items.map((m) => {
                const logoUrl = logos[m.merchantId]
                const discountLabel = formatDiscountBps(m.discountBps)
                const distLabel = formatDistance(m.nearest?.distanceKm, unit)
                return (
                  <button
                    key={`${m.merchantId}-${m.rowId}`}
                    type={'button'}
                    onClick={() => setSelected(m)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/6 ${SURFACE_ROW}`}
                  >
                    <div className={'flex min-w-0 items-center gap-3'}>
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={m.name}
                          className={'size-10 shrink-0 rounded-xl border border-dash-primary-dark-blue/10 bg-white object-contain p-1 dark:border-white/12'}
                        />
                      ) : (
                        <span
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${MONOGRAM_TONE_CLASSES[monogramToneIndex(m.name, MONOGRAM_TONE_CLASSES.length)]}`}
                        >
                          {merchantMonogram(m.name)}
                        </span>
                      )}
                      <div className={'flex min-w-0 flex-col gap-0.5'}>
                        <span className={'truncate text-sm font-semibold dash-text-default'}>
                          {m.name}
                        </span>
                        <span className={'truncate text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
                          {merchantSubtitle(m)}
                        </span>
                      </div>
                    </div>

                    <div className={'flex shrink-0 items-center gap-2'}>
                      <CustomBadge
                        variant={m.payment === 'dash' ? 'accent' : 'muted'}
                        text={m.payment === 'dash' ? 'Dash' : 'Gift Card'}
                      />
                      {discountLabel && <CustomBadge variant={'premium'} text={discountLabel} />}
                      {distLabel && (
                        <span className={'min-w-14 text-right text-xs font-medium tabular-nums text-dash-primary-dark-blue/55 dark:text-white/55'}>
                          {distLabel}
                        </span>
                      )}
                      <ChevronIcon size={12} color={'currentColor'} className={'-rotate-90 text-dash-primary-dark-blue/35 dark:text-white/35'} />
                    </div>
                  </button>
                )
              })}

              {items.length < total && (
                <button
                  type={'button'}
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                  className={'mt-2 h-10 w-full cursor-pointer rounded-xl bg-dash-primary-dark-blue/5 text-sm font-medium dash-text-default transition-colors hover:bg-dash-primary-dark-blue/10 disabled:opacity-50 dark:bg-white/6 dark:hover:bg-white/10'}
                >
                  {loadingMore ? EXPLORE_COPY.loading : EXPLORE_COPY.showMore}
                </button>
              )}
            </div>
          )}
        </>
      )}

      <MerchantDetailModal
        merchant={selected}
        at={anchor}
        onClose={() => setSelected(null)}
      />
    </div>
  )
}
