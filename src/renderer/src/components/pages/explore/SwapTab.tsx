import { useCallback, useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { DexAssetDto, DexDirection, DexOrderDto, DexProvider, DexQuoteComparisonDto } from '@renderer/api/types'
import {
  CheckmarkIcon,
  ChevronIcon,
  CurrencySwapIcon,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Spinner from '@renderer/components/ui/Spinner'
import { toast } from '@renderer/components/ui/Toast'
import {
  DEX_PROVIDER_LABELS,
  DEX_QUOTE_DEBOUNCE_MS,
  SWAP_COPY,
  SWAP_INPUT_CLASS,
  SWAP_MONO_INPUT_CLASS,
} from '@renderer/constants/explore'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { refreshDexOrders, useDexAssets, useDexOrders } from '@renderer/hooks/useDex'
import { useFiat } from '@renderer/hooks/useFiat'
import { useNow } from '@renderer/hooks/useNow'
import type { SwapTabProps } from '@renderer/types/Explore'
import { dashToDuffs, davToDash } from '@renderer/utils/balance'
import {
  formatDexCountdown,
  formatDexDuration,
  formatDexRate,
  formatDexUsd,
} from '@renderer/utils/dex'
import { getErrorMessage } from '@renderer/utils/error'
import AssetIcon from './AssetIcon'
import AssetPickerModal from './AssetPickerModal'
import BuyDepositModal from './BuyDepositModal'
import SellConfirmModal from './SellConfirmModal'
import SwapOrderDetailModal from './SwapOrderDetailModal'
import SwapOrdersCard from './SwapOrdersCard'

export default function SwapTab({ walletId }: SwapTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const isMainnet = network === 'mainnet'
  const fiat = useFiat()
  const nowSecs = Math.floor(useNow() / 1000)

  const { catalog, loading: assetsLoading, err: assetsErr } = useDexAssets(walletId)
  const { orders, loading: ordersLoading } = useDexOrders(walletId)

  const [direction, setDirection] = useState<DexDirection>('sell')
  const [selectedAssetId, setSelectedAssetId] = useState<string>('BTC.BTC')
  const [amount, setAmount] = useState<string>('')
  const [address, setAddress] = useState<string>('')
  const [pickerOpen, setPickerOpen] = useState(false)

  const [quoteResult, setQuoteResult] = useState<DexQuoteComparisonDto | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<DexProvider | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [quoteNonce, setQuoteNonce] = useState(0)

  const [sellConfirmOpen, setSellConfirmOpen] = useState(false)
  const [sellSubmitting, setSellSubmitting] = useState(false)
  const [sellError, setSellError] = useState<string | null>(null)

  const [buyCreating, setBuyCreating] = useState(false)
  const [activeDepositOrder, setActiveDepositOrder] = useState<DexOrderDto | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<DexOrderDto | null>(null)

  const [refreshingOrderId, setRefreshingOrderId] = useState<string | null>(null)
  const [refreshingAll, setRefreshingAll] = useState(false)
  const [maxDuffs, setMaxDuffs] = useState<bigint | null>(null)

  const eligibleAssets = useMemo(
    () => catalog.assets.filter(a => (direction === 'buy' ? a.supportsBuy : a.supportsSell)),
    [catalog.assets, direction],
  )

  const selectedAsset: DexAssetDto | null = useMemo(
    () =>
      eligibleAssets.find(a => a.id.toLowerCase() === selectedAssetId.toLowerCase()) ??
      eligibleAssets[0] ??
      null,
    [eligibleAssets, selectedAssetId],
  )

  useEffect(() => {
    let active = true
    API.getUtxos(walletId)
      .then((utxos) => {
        if (!active) return
        const total = utxos
          .filter(u => !u.isLocked && !u.collateral)
          .reduce((sum, u) => sum + u.satoshis, 0n)
        setMaxDuffs(total)
      })
      .catch(() => {
        if (active) setMaxDuffs(null)
      })
    return () => { active = false }
  }, [walletId])

  useEffect(() => {
    const trimmedAmount = amount.trim()
    const num = Number(trimmedAmount)
    if (!selectedAsset || !trimmedAmount || !Number.isFinite(num) || num <= 0) {
      setQuoteResult(null)
      setQuoteError(null)
      setQuoteLoading(false)
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      setQuoteLoading(true)
      setQuoteError(null)
      API.getDexQuote(walletId, {
        direction,
        assetId: selectedAsset.id,
        amount: trimmedAmount,
        address: address.trim() || null,
        dry: true,
      })
        .then((res) => {
          if (cancelled) return
          setQuoteResult(res)
          setSelectedProvider(prev =>
            prev && res.quotes.some(q => q.provider === prev) ? prev : res.best.provider,
          )
        })
        .catch((err) => {
          if (cancelled) return
          setQuoteResult(null)
          setQuoteError(getErrorMessage(err))
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false)
        })
    }, DEX_QUOTE_DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [walletId, direction, selectedAsset, amount, address, quoteNonce])

  const activeQuote = useMemo(() => {
    if (!quoteResult) return null
    if (selectedProvider) {
      return quoteResult.quotes.find(q => q.provider === selectedProvider) ?? quoteResult.best
    }
    return quoteResult.best
  }, [quoteResult, selectedProvider])

  const quoteExpired = activeQuote?.expiresAt != null && nowSecs >= activeQuote.expiresAt
  const countdown = activeQuote ? formatDexCountdown(activeQuote.expiresAt, nowSecs) : null

  const amountFiatLabel = useMemo(() => {
    if (!amount.trim()) return null
    if (direction === 'sell') {
      const duffs = dashToDuffs(amount)
      if (duffs > 0n && fiat.rateReady) return fiat.format(duffs)
      return formatDexUsd(amount, catalog.dashPriceUsd)
    }
    return selectedAsset ? formatDexUsd(amount, selectedAsset.priceUsd) : null
  }, [amount, direction, fiat, catalog.dashPriceUsd, selectedAsset])

  const switchDirection = (next: DexDirection): void => {
    if (next === direction) return
    setDirection(next)
    setAmount('')
    setAddress('')
    setQuoteResult(null)
    setQuoteError(null)
    setSelectedProvider(null)
  }

  const handleMax = (): void => {
    if (direction !== 'sell' || maxDuffs == null || maxDuffs <= 0n) return
    setAmount(davToDash(maxDuffs))
  }

  const handleBuyCreate = async (): Promise<void> => {
    if (!selectedAsset || !activeQuote || !amount.trim()) return
    setBuyCreating(true)
    setQuoteError(null)
    try {
      const order = await API.createDexSwapOrder(walletId, {
        direction: 'buy',
        provider: activeQuote.provider,
        assetId: selectedAsset.id,
        amount: amount.trim(),
        address: address.trim() || null,
      })
      setActiveDepositOrder(order)
      await refreshDexOrders(walletId)
    } catch (err) {
      setQuoteError(getErrorMessage(err))
    } finally {
      setBuyCreating(false)
    }
  }

  const handleSellConfirm = async (password: string): Promise<void> => {
    if (!selectedAsset || !activeQuote || !amount.trim() || !address.trim()) return
    setSellSubmitting(true)
    setSellError(null)
    try {
      const result = await API.executeDexSellSwap(
        walletId,
        {
          assetId: selectedAsset.id,
          provider: activeQuote.provider,
          amount: amount.trim(),
          destinationAddress: address.trim(),
          amountInDuffs: activeQuote.amountInDuffs,
        },
        password,
      )
      setSellConfirmOpen(false)
      setAmount('')
      setQuoteResult(null)
      setSelectedOrder(result.order)
      toast.success(`**Swap sent** ${result.order.amountIn} DASH → ${result.order.toAsset}`)
      await refreshDexOrders(walletId)
    } catch (err) {
      setSellError(getErrorMessage(err))
    } finally {
      setSellSubmitting(false)
    }
  }

  const handleRefreshOrder = useCallback(async (orderId: string): Promise<void> => {
    setRefreshingOrderId(orderId)
    try {
      const updated = await API.refreshDexOrderStatus(walletId, orderId)
      setActiveDepositOrder(prev => (prev?.orderId === orderId ? updated : prev))
      setSelectedOrder(prev => (prev?.orderId === orderId ? updated : prev))
      await refreshDexOrders(walletId)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setRefreshingOrderId(null)
    }
  }, [walletId])

  const handleRefreshAll = useCallback(async (): Promise<void> => {
    setRefreshingAll(true)
    try {
      await Promise.allSettled(orders.map(o => API.refreshDexOrderStatus(walletId, o.orderId)))
      await refreshDexOrders(walletId)
    } finally {
      setRefreshingAll(false)
    }
  }, [walletId, orders])

  const canSubmit = Boolean(
    isMainnet &&
    selectedAsset &&
    activeQuote &&
    !quoteExpired &&
    !quoteLoading &&
    address.trim().length > 0 &&
    !buyCreating &&
    !sellSubmitting,
  )

  return (
    <div className={'flex flex-col gap-4'}>
      {!isMainnet && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={SWAP_COPY.testnetNoticeTitle}
          description={SWAP_COPY.testnetNoticeDesc}
        />
      )}

      {assetsErr && catalog.assets.length === 0 && (
        <Alert
          tone={AlertTone.Error}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={assetsErr}
        />
      )}

      <div className={'grid grid-cols-1 gap-4 xl:grid-cols-12'}>
        <div className={`flex flex-col gap-4 xl:col-span-6 ${SURFACE_SECTION}`}>
          <div className={'grid grid-cols-2 gap-1 rounded-2xl bg-dash-primary-dark-blue/6 p-1 dark:bg-white/8'}>
            {(['sell', 'buy'] as const).map((dir) => {
              const active = direction === dir
              return (
                <button
                  key={dir}
                  type={'button'}
                  onClick={() => switchDirection(dir)}
                  className={
                    active
                      ? 'h-10 cursor-pointer rounded-xl bg-white text-sm font-semibold shadow-xs dash-text-default dark:bg-[#1e2f46]'
                      : 'h-10 cursor-pointer rounded-xl text-sm font-medium text-dash-primary-dark-blue/55 transition-colors hover:text-dash-primary-dark-blue/80 dark:text-white/55 dark:hover:text-white/85'
                  }
                >
                  {dir === 'buy' ? SWAP_COPY.buyTab : SWAP_COPY.sellTab}
                </button>
              )
            })}
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
              {SWAP_COPY.assetLabel}
            </Text>
            <button
              type={'button'}
              onClick={() => setPickerOpen(true)}
              disabled={assetsLoading && eligibleAssets.length === 0}
              className={'flex h-16 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dash-primary-dark-blue/15 bg-white/60 px-4 text-left transition-colors hover:border-dash-brand disabled:opacity-50 dark:border-white/15 dark:bg-white/4 dark:hover:border-dash-mint'}
            >
              {selectedAsset ? (
                <div className={'flex min-w-0 items-center gap-3'}>
                  <AssetIcon symbol={selectedAsset.symbol} chain={selectedAsset.chain} size={'md'} />
                  <div className={'flex min-w-0 flex-col'}>
                    <span className={'text-sm font-bold dash-text-default'}>{selectedAsset.symbol}</span>
                    <span className={'truncate text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
                      {selectedAsset.chainName}
                    </span>
                  </div>
                </div>
              ) : (
                <span className={'text-sm font-medium text-dash-primary-dark-blue/45 dark:text-white/45'}>
                  {assetsLoading ? SWAP_COPY.quotingLabel : SWAP_COPY.selectAsset}
                </span>
              )}
              <ChevronIcon size={12} color={'currentColor'} className={'text-dash-primary-dark-blue/50 dark:text-white/50'} />
            </button>
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <div className={'flex items-center justify-between'}>
              <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
                {direction === 'sell' ? `${SWAP_COPY.youPay} (DASH)` : `${SWAP_COPY.youPay} (${selectedAsset?.symbol ?? 'Asset'})`}
              </Text>
              <div className={'flex items-center gap-2'}>
                {amountFiatLabel && (
                  <span className={'text-xs font-medium tabular-nums text-dash-primary-dark-blue/50 dark:text-white/50'}>
                    {amountFiatLabel}
                  </span>
                )}
                {direction === 'sell' && maxDuffs != null && maxDuffs > 0n && (
                  <button
                    type={'button'}
                    onClick={handleMax}
                    className={'cursor-pointer rounded-md bg-dash-brand/12 px-2 py-0.5 text-[11px] font-bold text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint'}
                  >
                    {SWAP_COPY.maxButton}
                  </button>
                )}
              </div>
            </div>
            <input
              type={'text'}
              inputMode={'decimal'}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder={SWAP_COPY.amountPlaceholder}
              className={`${SWAP_INPUT_CLASS} text-base font-bold tabular-nums`}
            />
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
              {direction === 'sell' ? SWAP_COPY.destinationLabel : SWAP_COPY.refundLabel}
            </Text>
            <input
              type={'text'}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={direction === 'sell' ? SWAP_COPY.destinationPlaceholder : SWAP_COPY.refundPlaceholder}
              className={SWAP_MONO_INPUT_CLASS}
            />
          </div>

          {quoteError && (
            <Alert
              tone={AlertTone.Error}
              icon={<InfoCircleIcon size={16} color={'currentColor'} />}
              title={quoteError}
            />
          )}

          <button
            type={'button'}
            disabled={!canSubmit}
            onClick={() => {
              if (direction === 'buy') {
                void handleBuyCreate()
              } else {
                setSellError(null)
                setSellConfirmOpen(true)
              }
            }}
            className={'inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-dash-brand px-4 text-sm font-bold text-white transition-colors hover:bg-dash-brand/90 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-dash-mint dark:text-dash-primary-dark-blue dark:hover:bg-dash-mint-hover'}
          >
            {(buyCreating || sellSubmitting) && <Spinner size={16} className={'text-current'} />}
            {direction === 'buy'
              ? (buyCreating ? SWAP_COPY.creatingOrder : SWAP_COPY.buyCta)
              : SWAP_COPY.reviewSellCta}
          </button>
        </div>

        <div className={`flex flex-col gap-4 xl:col-span-6 ${SURFACE_SECTION}`}>
          <div className={'flex items-center justify-between'}>
            <div className={'flex items-center gap-2'}>
              <CurrencySwapIcon size={16} color={'currentColor'} className={'text-dash-brand dark:text-dash-mint'} />
              <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
                {SWAP_COPY.quoteTitle}
              </Text>
            </div>
            <div className={'flex items-center gap-2'}>
              {countdown && !quoteExpired && (
                <span className={'rounded-lg bg-dash-primary-dark-blue/6 px-2 py-0.5 text-xs font-semibold tabular-nums text-dash-primary-dark-blue/65 dark:bg-white/8 dark:text-white/65'}>
                  {countdown}
                </span>
              )}
              {activeQuote && (
                <button
                  type={'button'}
                  onClick={() => setQuoteNonce(n => n + 1)}
                  disabled={quoteLoading}
                  className={'inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-dash-brand/12 px-2.5 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/18 disabled:opacity-50 dark:bg-dash-mint/12 dark:text-dash-mint'}
                >
                  {quoteLoading && <Spinner size={12} className={'text-current'} />}
                  {SWAP_COPY.refreshButton}
                </button>
              )}
            </div>
          </div>

          {quoteLoading && !activeQuote ? (
            <div className={'flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-dash-primary-dark-blue/15 py-12 dark:border-white/15'}>
              <Spinner size={22} className={'text-dash-brand dark:text-dash-mint'} />
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SWAP_COPY.quotingLabel}
              </Text>
            </div>
          ) : !quoteResult || !activeQuote ? (
            <div className={'flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-dash-primary-dark-blue/15 py-12 text-center dark:border-white/15'}>
              <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
                {SWAP_COPY.getQuoteButton}
              </Text>
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {selectedAsset ? `${direction === 'sell' ? 'DASH' : selectedAsset.symbol} → ${direction === 'sell' ? selectedAsset.symbol : 'DASH'}` : 'Select an asset and amount'}
              </Text>
            </div>
          ) : (
            <div className={'flex flex-col gap-3'}>
              {quoteExpired && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={16} color={'currentColor'} />}
                  title={SWAP_COPY.expiredBanner}
                  actions={(
                    <button
                      type={'button'}
                      onClick={() => setQuoteNonce(n => n + 1)}
                      className={'cursor-pointer rounded-xl bg-dash-brand px-3 py-1.5 text-xs font-semibold text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'}
                    >
                      {SWAP_COPY.refreshButton}
                    </button>
                  )}
                />
              )}

              <div className={'flex flex-col gap-2'}>
                {quoteResult.quotes.map((q) => {
                  const selected = activeQuote.provider === q.provider
                  const isBest = quoteResult.best.provider === q.provider && quoteResult.quotes.length > 1
                  return (
                    <button
                      key={q.provider}
                      type={'button'}
                      onClick={() => setSelectedProvider(q.provider)}
                      className={
                        selected
                          ? 'flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dash-brand bg-dash-brand/6 px-3.5 py-3 text-left transition-colors dark:border-dash-mint dark:bg-dash-mint/8'
                          : 'flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dash-primary-dark-blue/10 bg-white/50 px-3.5 py-3 text-left transition-colors hover:border-dash-primary-dark-blue/25 dark:border-white/10 dark:bg-white/4 dark:hover:border-white/25'
                      }
                    >
                      <div className={'flex min-w-0 items-center gap-3'}>
                        <AssetIcon symbol={q.provider === 'near' ? 'NEAR' : 'MAYA'} chain={q.provider === 'near' ? 'NEAR' : 'MAYA'} size={'md'} showChain={false} />
                        <div className={'flex flex-col gap-0.5'}>
                          <div className={'flex items-center gap-1.5'}>
                            <span className={'text-sm font-bold dash-text-default'}>
                              {DEX_PROVIDER_LABELS[q.provider]}
                            </span>
                            {isBest && <CustomBadge variant={'default'} text={SWAP_COPY.bestBadge} />}
                            {q.requiresMemo && <CustomBadge variant={'warning'} text={SWAP_COPY.memoRequired} />}
                          </div>
                          <span className={'text-xs text-dash-primary-dark-blue/50 dark:text-white/50'}>
                            {formatDexDuration(q.estimatedSeconds)}
                            {q.feeSummary ? ` · ${SWAP_COPY.feeLabel} ${q.feeSummary}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className={'flex shrink-0 items-center gap-2.5'}>
                        <span className={'text-sm font-extrabold tabular-nums dash-text-default'}>
                          {q.expectedToAmount} {q.toAsset}
                        </span>
                        <span
                          className={
                            selected
                              ? 'flex size-5 items-center justify-center rounded-full bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                              : 'size-5 rounded-full border border-dash-primary-dark-blue/20 dark:border-white/25'
                          }
                        >
                          {selected && <CheckmarkIcon size={10} color={'currentColor'} />}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className={'flex flex-col rounded-2xl border border-dash-primary-dark-blue/10 bg-white/50 px-4 py-2 dark:border-white/10 dark:bg-white/4'}>
                <div className={'flex items-center justify-between py-1.5 text-xs'}>
                  <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.rateLabel}</span>
                  <span className={'font-semibold tabular-nums dash-text-default'}>{formatDexRate(activeQuote)}</span>
                </div>
                {activeQuote.minToAmount && (
                  <>
                    <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
                    <div className={'flex items-center justify-between py-1.5 text-xs'}>
                      <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.minReceiveLabel}</span>
                      <span className={'font-semibold tabular-nums dash-text-default'}>
                        {activeQuote.minToAmount} {activeQuote.toAsset}
                      </span>
                    </div>
                  </>
                )}
                {activeQuote.feeSummary && (
                  <>
                    <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
                    <div className={'flex items-center justify-between py-1.5 text-xs'}>
                      <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.feeLabel}</span>
                      <span className={'font-semibold tabular-nums dash-text-default'}>{activeQuote.feeSummary}</span>
                    </div>
                  </>
                )}
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
                <div className={'flex items-center justify-between py-1.5 text-xs'}>
                  <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.estTimeLabel}</span>
                  <span className={'font-semibold tabular-nums dash-text-default'}>{formatDexDuration(activeQuote.estimatedSeconds)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <SwapOrdersCard
        orders={orders}
        loading={ordersLoading}
        refreshingId={refreshingOrderId}
        refreshingAll={refreshingAll}
        onSelectOrder={setSelectedOrder}
        onRefreshOrder={(orderId) => { void handleRefreshOrder(orderId) }}
        onRefreshAll={() => { void handleRefreshAll() }}
      />

      {pickerOpen && (
        <AssetPickerModal
          open={pickerOpen}
          assets={catalog.assets}
          selectedId={selectedAsset?.id ?? null}
          direction={direction}
          onSelect={(asset) => {
            setSelectedAssetId(asset.id)
            setAddress('')
            setQuoteResult(null)
            setQuoteError(null)
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {sellConfirmOpen && activeQuote && selectedAsset && (
        <SellConfirmModal
          open={sellConfirmOpen}
          quote={activeQuote}
          asset={selectedAsset}
          destinationAddress={address.trim()}
          submitting={sellSubmitting}
          error={sellError}
          onConfirm={(password) => { void handleSellConfirm(password) }}
          onClose={() => setSellConfirmOpen(false)}
        />
      )}

      {activeDepositOrder && (
        <BuyDepositModal
          open={true}
          order={activeDepositOrder}
          refreshing={refreshingOrderId === activeDepositOrder.orderId}
          onRefresh={() => { void handleRefreshOrder(activeDepositOrder.orderId) }}
          onClose={() => setActiveDepositOrder(null)}
        />
      )}

      {selectedOrder && (
        <SwapOrderDetailModal
          open={true}
          order={selectedOrder}
          refreshing={refreshingOrderId === selectedOrder.orderId}
          onRefresh={() => { void handleRefreshOrder(selectedOrder.orderId) }}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  )
}
