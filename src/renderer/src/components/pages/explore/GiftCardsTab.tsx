import { useCallback, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type {
  GiftCardCatalogItemDto,
  GiftCardOrderDto,
  GiftCardProviderId,
  GiftCardProviderStatusDto,
} from '@renderer/api/types'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { RefreshIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import NoResults from '@renderer/components/ui/NoResults'
import SearchField from '@renderer/components/ui/SearchField'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import {
  GIFT_CARD_CATEGORIES,
  GIFT_CARD_COPY,
  GIFT_CARD_PROVIDER_META,
  GIFT_CARD_STATUS_META,
  type GiftCardCategory,
} from '@renderer/constants/giftCards'
import { SEGMENTED_CONTROL_APPEARANCE_STYLES } from '@renderer/constants/segmentedControl'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import type { GiftCardsTabProps } from '@renderer/types/GiftCards'
import { davToDash } from '@renderer/utils/balance'
import {
  formatGiftCardMoney,
  inferMerchantCategory,
  loadGiftCardFavorites,
  merchantInitials,
  monogramToneClass,
  saveGiftCardFavorites,
} from '@renderer/utils/giftCards'
import GiftCardCheckoutModal from './giftCards/GiftCardCheckoutModal'
import GiftCardMerchantCard from './giftCards/GiftCardMerchantCard'
import GiftCardRedeemModal from './giftCards/GiftCardRedeemModal'
import ProviderAuthModal from './giftCards/ProviderAuthModal'
import ProviderSetupCard from './giftCards/ProviderSetupCard'

type SubView = 'catalog' | 'orders' | 'providers'

export default function GiftCardsTab({ walletId }: GiftCardsTabProps): React.JSX.Element {
  const [subView, setSubView] = useState<SubView>('catalog')
  const [providers, setProviders] = useState<GiftCardProviderStatusDto[]>([])
  const [catalog, setCatalog] = useState<GiftCardCatalogItemDto[]>([])
  const [catalogErrors, setCatalogErrors] = useState<Array<{ provider: GiftCardProviderId; message: string }>>([])
  const [orders, setOrders] = useState<GiftCardOrderDto[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyProvider, setBusyProvider] = useState<GiftCardProviderId | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<GiftCardCategory>('All')
  const [favorites, setFavorites] = useState<Set<string>>(() => loadGiftCardFavorites(walletId))
  const [authTarget, setAuthTarget] = useState<GiftCardProviderStatusDto | null>(null)
  const [checkoutTarget, setCheckoutTarget] = useState<GiftCardCatalogItemDto | null>(null)
  const [redeemTarget, setRedeemTarget] = useState<GiftCardOrderDto | null>(null)

  useEffect(() => {
    setFavorites(loadGiftCardFavorites(walletId))
  }, [walletId])

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const [nextProviders, nextOrders] = await Promise.all([
        API.getGiftCardProviders(walletId),
        API.getGiftCardOrders(walletId),
      ])
      setProviders(nextProviders)
      setOrders(nextOrders)

      const hasActive = nextProviders.some(p => p.enabled && p.supportedOnNetwork)
      if (hasActive) {
        const res = await API.getGiftCardCatalog(walletId)
        setCatalog(res.merchants)
        setCatalogErrors(res.errors)
      } else {
        setCatalog([])
        setCatalogErrors([])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load gift cards.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [walletId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const anyEnabled = useMemo(
    () => providers.some(p => p.enabled && p.supportedOnNetwork),
    [providers],
  )

  const handleToggleProvider = async (provider: GiftCardProviderId, enabled: boolean): Promise<void> => {
    setBusyProvider(provider)
    setError(null)
    try {
      const next = await API.setGiftCardProviderEnabled(walletId, provider, enabled)
      setProviders(next)
      await loadAll(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update provider.')
    } finally {
      setBusyProvider(null)
    }
  }

  const handleSignOut = async (provider: GiftCardProviderId): Promise<void> => {
    setBusyProvider(provider)
    setError(null)
    try {
      await API.giftCardSignOut(walletId, provider)
      await loadAll(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out.')
    } finally {
      setBusyProvider(null)
    }
  }

  const toggleFavorite = (key: string): void => {
    setFavorites(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      saveGiftCardFavorites(walletId, next)
      return next
    })
  }

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase()
    return catalog.filter(item => {
      if (q && !item.name.toLowerCase().includes(q)) return false
      if (category === 'Favorites') return favorites.has(item.key)
      if (category !== 'All') return inferMerchantCategory(item.name) === category
      return true
    })
  }, [catalog, search, category, favorites])

  const handleOrderCreated = (order: GiftCardOrderDto): void => {
    setOrders(prev => [order, ...prev.filter(o => !(o.provider === order.provider && o.orderId === order.orderId))])
    setSubView('orders')
    setRedeemTarget(order)
  }

  const handleOrderUpdated = (order: GiftCardOrderDto): void => {
    setOrders(prev => prev.map(o => (o.provider === order.provider && o.orderId === order.orderId ? order : o)))
    setRedeemTarget(order)
  }

  const segStyles = SEGMENTED_CONTROL_APPEARANCE_STYLES[SegmentedControlAppearance.Boxed]

  if (loading) {
    return <ListSkeleton rows={4} />
  }

  return (
    <div className={'flex flex-col gap-5'}>
      {error && <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={16} color={'currentColor'} />} title={error} />}

      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div role={'group'} className={`inline-flex items-center ${segStyles.group}`}>
          {([
            { id: 'catalog' as const, label: GIFT_CARD_COPY.catalogTab, count: catalog.length },
            { id: 'orders' as const, label: GIFT_CARD_COPY.ordersTab, count: orders.length },
            { id: 'providers' as const, label: GIFT_CARD_COPY.providersTitle, count: providers.filter(p => p.enabled).length },
          ]).map(item => {
            const active = subView === item.id
            return (
              <button
                key={item.id}
                type={'button'}
                aria-pressed={active}
                onClick={() => setSubView(item.id)}
                className={`inline-flex cursor-pointer items-center gap-2 text-xs font-medium ${segStyles.option} ${active ? `${segStyles.active} ${segStyles.activeText}` : `${segStyles.inactive} ${segStyles.inactiveText}`}`}
              >
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white dark:bg-dash-mint/20 dark:text-dash-mint'
                        : 'bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <button
          type={'button'}
          onClick={() => void loadAll(true)}
          disabled={refreshing}
          aria-label={'Refresh gift cards'}
          title={'Refresh gift cards'}
          className={'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-dash-primary-dark-blue/6 dash-text-default transition-colors hover:bg-dash-primary-dark-blue/12 disabled:opacity-50 dark:bg-white/8 dark:hover:bg-white/14'}
        >
          <RefreshIcon size={16} color={'currentColor'} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {subView === 'providers' ? (
        <ProviderSetupCard
          providers={providers}
          busyProvider={busyProvider}
          onToggle={(p, enabled) => void handleToggleProvider(p, enabled)}
          onSignIn={p => setAuthTarget(p)}
          onSignOut={p => void handleSignOut(p)}
        />
      ) : subView === 'orders' ? (
        orders.length === 0 ? (
          <NoResults tone={NoResultsTone.Neutral} title={GIFT_CARD_COPY.noOrders} />
        ) : (
          <div className={'flex flex-col gap-2.5'}>
            {orders.map(order => {
              const meta = GIFT_CARD_PROVIDER_META[order.provider]
              const status = GIFT_CARD_STATUS_META[order.status]
              return (
                <button
                  key={`${order.provider}:${order.orderId}`}
                  type={'button'}
                  onClick={() => setRedeemTarget(order)}
                  className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 text-left transition-colors hover:border-dash-brand/35 dark:hover:border-dash-mint/35 border border-transparent ${SURFACE_ROW}`}
                >
                  <div className={'flex min-w-0 items-center gap-3'}>
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${monogramToneClass(order.merchantName)}`}>
                      {merchantInitials(order.merchantName)}
                    </span>
                    <div className={'flex min-w-0 flex-col gap-0.5'}>
                      <div className={'flex flex-wrap items-center gap-2'}>
                        <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
                          {order.merchantName}
                        </Text>
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.badge}
                        </span>
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${status.toneClass}`}>
                          {status.label}
                        </span>
                      </div>
                      <HighlightedIdentifier className={'text-[11px] opacity-60 break-all'}>
                        {order.orderId}
                      </HighlightedIdentifier>
                    </div>
                  </div>
                  <div className={'flex flex-col items-end'}>
                    <Text reset size={14} weight={'bold'} className={'dash-text-default tabular-nums'}>
                      {formatGiftCardMoney(order.faceCents, order.currency)}
                    </Text>
                    <Text reset size={12} weight={'medium'} className={'text-dash-primary-dark-blue/48 dark:text-white/48 tabular-nums'}>
                      {davToDash(order.dashDuffs)} DASH
                    </Text>
                  </div>
                </button>
              )
            })}
          </div>
        )
      ) : !anyEnabled && catalog.length === 0 ? (
        <div className={'flex flex-col gap-4'}>
          <div className={'flex flex-col gap-1'}>
            <Text reset size={18} weight={'bold'} className={'dash-text-default'}>
              {GIFT_CARD_COPY.emptyTitle}
            </Text>
            <Text reset size={14} weight={'medium'} className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>
              {GIFT_CARD_COPY.emptySubtitle}
            </Text>
          </div>
          <ProviderSetupCard
            providers={providers}
            busyProvider={busyProvider}
            onToggle={(p, enabled) => void handleToggleProvider(p, enabled)}
            onSignIn={p => setAuthTarget(p)}
            onSignOut={p => void handleSignOut(p)}
          />
        </div>
      ) : (
        <div className={'flex flex-col gap-4'}>
          {catalogErrors.map(err => (
            <Alert
              key={err.provider}
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={16} color={'currentColor'} />}
              title={`${GIFT_CARD_PROVIDER_META[err.provider].name}: ${err.message}`}
            />
          ))}

          <div className={'flex flex-wrap items-center justify-between gap-3'}>
            <div className={'w-full sm:w-72'}>
              <SearchField
                value={search}
                onChange={setSearch}
                ariaLabel={GIFT_CARD_COPY.searchPlaceholder}
                placeholder={GIFT_CARD_COPY.searchPlaceholder}
              />
            </div>

            <div className={'flex flex-wrap items-center gap-1.5'}>
              {GIFT_CARD_CATEGORIES.map(cat => {
                const active = category === cat
                return (
                  <button
                    key={cat}
                    type={'button'}
                    onClick={() => setCategory(cat)}
                    className={`h-7 cursor-pointer rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                        : 'bg-dash-primary-dark-blue/5 text-dash-primary-dark-blue/60 hover:bg-dash-primary-dark-blue/10 dark:bg-white/6 dark:text-white/60 dark:hover:bg-white/12'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>
          </div>

          {filteredCatalog.length === 0 ? (
            <NoResults tone={NoResultsTone.Neutral} title={GIFT_CARD_COPY.noCatalog} />
          ) : (
            <div className={'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'}>
              {filteredCatalog.map(merchant => (
                <GiftCardMerchantCard
                  key={merchant.key}
                  merchant={merchant}
                  isFavorite={favorites.has(merchant.key)}
                  onToggleFavorite={toggleFavorite}
                  onSelect={setCheckoutTarget}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <ProviderAuthModal
        walletId={walletId}
        provider={authTarget}
        onClose={() => setAuthTarget(null)}
        onAuthenticated={() => void loadAll(true)}
      />

      <GiftCardCheckoutModal
        walletId={walletId}
        merchant={checkoutTarget}
        providers={providers}
        onClose={() => setCheckoutTarget(null)}
        onOrderCreated={handleOrderCreated}
        onRequireSignIn={provider => {
          setCheckoutTarget(null)
          setAuthTarget(provider)
        }}
      />

      <GiftCardRedeemModal
        walletId={walletId}
        order={redeemTarget}
        onClose={() => setRedeemTarget(null)}
        onUpdated={handleOrderUpdated}
      />
    </div>
  )
}
