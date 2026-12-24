import { ExternalLinkIcon, HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DEX_ORDER_STATUS_META, DEX_PROVIDER_LABELS, SWAP_COPY } from '@renderer/constants/explore'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { SwapOrderDetailModalProps } from '@renderer/types/Explore'
import { openExternal } from '@renderer/utils/explorer'
import { formatOrderPairTitle, formatOrderTimestamp } from '@renderer/utils/dex'
import AssetIcon from './AssetIcon'

function IdentifierRow({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <>
      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
      <div className={'flex items-start justify-between gap-2 py-2 text-xs'}>
        <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
          <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{label}</span>
          <HighlightedIdentifier className={'break-all font-mono text-xs'}>{value}</HighlightedIdentifier>
        </div>
        <CopyButton text={value} label={SWAP_COPY.copy} />
      </div>
    </>
  )
}

export default function SwapOrderDetailModal({
  open,
  order,
  refreshing,
  onRefresh,
  onClose,
}: SwapOrderDetailModalProps): React.JSX.Element {
  const statusMeta = DEX_ORDER_STATUS_META[order.status]
  const pairSymbol = order.direction === 'buy' ? order.fromAsset : order.toAsset
  const pairChain = order.direction === 'buy' ? order.fromChain : order.toChain

  return (
    <Modal open={open} onClose={onClose} title={SWAP_COPY.orderDetailTitle} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={'flex items-center justify-between gap-3 rounded-2xl bg-dash-primary-dark-blue/4 px-4 py-3 dark:bg-white/6'}>
          <div className={'flex min-w-0 items-center gap-3'}>
            <AssetIcon symbol={pairSymbol} chain={pairChain} size={'md'} />
            <div className={'flex min-w-0 flex-col gap-0.5'}>
              <span className={'truncate text-sm font-bold tabular-nums dash-text-default'}>
                {formatOrderPairTitle(order)}
              </span>
              <span className={'text-xs text-dash-primary-dark-blue/50 dark:text-white/50'}>
                {DEX_PROVIDER_LABELS[order.provider]} · {formatOrderTimestamp(order.createdAt)}
              </span>
            </div>
          </div>
          <StatusPill tone={statusMeta.tone}>{statusMeta.label}</StatusPill>
        </div>

        <div className={'flex flex-col rounded-2xl border border-dash-primary-dark-blue/10 px-4 py-2 dark:border-white/10'}>
          <div className={'flex items-center justify-between py-2 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.sentLabel}</span>
            <span className={'font-semibold tabular-nums dash-text-default'}>
              {order.amountIn} {order.fromAsset} ({order.fromChain})
            </span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-center justify-between py-2 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>
              {order.actualOut ? SWAP_COPY.receivedLabel : SWAP_COPY.expectedLabel}
            </span>
            <span className={'font-semibold tabular-nums dash-text-default'}>
              {order.actualOut ?? order.expectedOut} {order.toAsset} ({order.toChain})
            </span>
          </div>

          <IdentifierRow label={SWAP_COPY.depositAddressLabel} value={order.depositAddress} />
          {order.depositMemo && <IdentifierRow label={SWAP_COPY.depositMemoLabel} value={order.depositMemo} />}
          <IdentifierRow label={SWAP_COPY.recipientLabel} value={order.recipientAddress} />
          {order.refundAddress && <IdentifierRow label={SWAP_COPY.refundLabel} value={order.refundAddress} />}
          {order.txid && <IdentifierRow label={SWAP_COPY.dashTxidLabel} value={order.txid} />}
          {order.outboundTxHash && <IdentifierRow label={SWAP_COPY.outboundTxLabel} value={order.outboundTxHash} />}

          {order.refundReason && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
              <div className={'flex flex-col gap-1 py-2 text-xs'}>
                <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.refundReasonLabel}</span>
                <span className={'font-medium dash-text-default'}>{order.refundReason}</span>
              </div>
            </>
          )}
        </div>

        {order.explorerUrl && (
          <button
            type={'button'}
            onClick={() => openExternal(order.explorerUrl!)}
            className={'inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dash-primary-dark-blue/15 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/6 dark:border-white/15 dark:text-dash-mint dark:hover:bg-dash-mint/8'}
          >
            <ExternalLinkIcon size={12} color={'currentColor'} />
            {SWAP_COPY.openExplorer}
          </button>
        )}
      </div>

      <ModalActions
        secondary={{ label: SWAP_COPY.close, onClick: onClose }}
        primary={{
          label: refreshing ? SWAP_COPY.checkingStatus : SWAP_COPY.checkStatus,
          onClick: onRefresh,
          loading: refreshing,
        }}
      />
    </Modal>
  )
}
