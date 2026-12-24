import { Text } from '@renderer/components/dash-ui-kit-extended'
import Spinner from '@renderer/components/ui/Spinner'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DEX_ORDER_STATUS_META, DEX_PROVIDER_SHORT, SWAP_COPY } from '@renderer/constants/explore'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import type { SwapOrdersCardProps } from '@renderer/types/Explore'
import { formatOrderPairTitle, formatOrderTimestamp } from '@renderer/utils/dex'
import AssetIcon from './AssetIcon'

export default function SwapOrdersCard({
  orders,
  loading,
  refreshingId,
  refreshingAll,
  onSelectOrder,
  onRefreshOrder,
  onRefreshAll,
}: SwapOrdersCardProps): React.JSX.Element {
  return (
    <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
      <div className={'flex items-center justify-between gap-2'}>
        <div className={'flex items-center gap-2'}>
          <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
            {SWAP_COPY.ordersTitle}
          </Text>
          {orders.length > 0 && (
            <span className={'rounded-full bg-dash-primary-dark-blue/8 px-2 py-0.5 text-xs font-semibold tabular-nums text-dash-primary-dark-blue/60 dark:bg-white/10 dark:text-white/60'}>
              {orders.length}
            </span>
          )}
        </div>
        {orders.length > 0 && (
          <button
            type={'button'}
            onClick={onRefreshAll}
            disabled={refreshingAll}
            className={'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-dash-brand/12 px-3 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/18 disabled:opacity-50 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
          >
            {refreshingAll && <Spinner size={12} className={'text-current'} />}
            {SWAP_COPY.refreshAll}
          </button>
        )}
      </div>

      {loading && orders.length === 0 ? (
        <div className={'flex items-center justify-center py-8'}>
          <Spinner size={20} className={'text-dash-brand dark:text-dash-mint'} />
        </div>
      ) : orders.length === 0 ? (
        <div className={'flex flex-col items-center gap-1 rounded-2xl border border-dashed border-dash-primary-dark-blue/15 py-10 text-center dark:border-white/15'}>
          <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
            {SWAP_COPY.ordersEmpty}
          </Text>
          <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
            {SWAP_COPY.ordersEmptyDesc}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col divide-y divide-dash-primary-dark-blue/8 overflow-hidden rounded-2xl border border-dash-primary-dark-blue/10 bg-white/60 dark:divide-white/8 dark:border-white/10 dark:bg-white/4'}>
          {orders.map((order) => {
            const meta = DEX_ORDER_STATUS_META[order.status]
            const assetSymbol = order.direction === 'buy' ? order.fromAsset : order.toAsset
            const assetChain = order.direction === 'buy' ? order.fromChain : order.toChain
            const isRefreshing = refreshingId === order.orderId
            return (
              <div
                key={order.orderId}
                className={'flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-dash-primary-dark-blue/4 dark:hover:bg-white/6'}
              >
                <button
                  type={'button'}
                  onClick={() => onSelectOrder(order)}
                  className={'flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left'}
                >
                  <AssetIcon symbol={assetSymbol} chain={assetChain} size={'md'} />
                  <div className={'flex min-w-0 flex-col gap-0.5'}>
                    <span className={'truncate text-sm font-bold tabular-nums dash-text-default'}>
                      {formatOrderPairTitle(order)}
                    </span>
                    <span className={'text-xs text-dash-primary-dark-blue/50 dark:text-white/50'}>
                      {DEX_PROVIDER_SHORT[order.provider]} · {order.direction === 'buy' ? SWAP_COPY.buyTab : SWAP_COPY.sellTab} · {formatOrderTimestamp(order.createdAt)}
                    </span>
                  </div>
                </button>
                <div className={'flex shrink-0 items-center gap-2'}>
                  <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
                  <button
                    type={'button'}
                    onClick={() => onRefreshOrder(order.orderId)}
                    disabled={isRefreshing}
                    aria-label={SWAP_COPY.checkStatus}
                    className={'inline-flex h-7 cursor-pointer items-center justify-center rounded-lg px-2 text-[11px] font-semibold text-dash-primary-dark-blue/60 transition-colors hover:bg-dash-primary-dark-blue/8 disabled:opacity-50 dark:text-white/60 dark:hover:bg-white/10'}
                  >
                    {isRefreshing ? <Spinner size={12} className={'text-current'} /> : SWAP_COPY.refreshButton}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
