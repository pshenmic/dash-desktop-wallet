import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type {
  ExploreSort,
  MerchantScope,
  MerchantSummaryDto,
  PaymentFilter,
} from '@renderer/api/types'
import { ChevronIcon, FilterIcon } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import DropdownField from '@renderer/components/ui/DropdownField'
import NoResults from '@renderer/components/ui/NoResults'
import SearchField from '@renderer/components/ui/SearchField'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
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
import { TOOLBAR_DROPDOWN_CLASS } from '@renderer/constants/listToolbar'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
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
  const scopeOptions = useMemo(() => [...MERCHANT_SCOPE_OPTIONS], [])
  const paymentOptions = useMemo(() => [...MERCHANT_PAYMENT_OPTIONS], [])
  const sortOptions = useMemo(() => [...MERCHANT_SORT_OPTIONS], [])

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
            <SearchField
              value={text}
              onChange={setText}
              placeholder={EXPLORE_COPY.searchMerchants}
              ariaLabel={EXPLORE_COPY.searchMerchants}
              className={'min-w-[240px] flex-1'}
            />

            <SegmentedControl
              ariaLabel={'Merchant scope'}
              options={scopeOptions}
              value={scope}
              onChange={setScope}
            />
          </div>

          <div className={'flex flex-wrap items-center justify-between gap-3'}>
            <SegmentedControl
              appearance={SegmentedControlAppearance.Pill}
              ariaLabel={'Payment filter'}
              options={paymentOptions}
              value={payment}
              onChange={setPayment}
            />

            <div className={'flex items-center gap-3'}>
              <span className={'text-xs font-medium tabular-nums text-dash-primary-dark-blue/50 dark:text-white/50'}>
                {total.toLocaleString()} results
              </span>
              <DropdownField
                options={sortOptions}
                value={sort}
                onChange={(value) => setSort(value as ExploreSort)}
                ariaLabel={'Sort merchants'}
                textSize={12}
                triggerClassName={TOOLBAR_DROPDOWN_CLASS}
                renderIcon={() => <FilterIcon size={12} color={'currentColor'} className={'dash-text-primary'} />}
              />
            </div>
          </div>

          <div className={'h-px w-full bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

          {loading ? (
            <div className={'flex items-center justify-center py-12'}>
              <Spinner size={24} className={'text-dash-brand dark:text-dash-mint'} />
            </div>
          ) : items.length === 0 ? (
            <NoResults tone={NoResultsTone.Neutral} title={EXPLORE_COPY.noMerchants} />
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
