import QRCode from 'react-qr-code'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DEX_ORDER_STATUS_META, DEX_PROVIDER_LABELS, SWAP_COPY } from '@renderer/constants/explore'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useNow } from '@renderer/hooks/useNow'
import type { BuyDepositModalProps } from '@renderer/types/Explore'
import { formatDexCountdown } from '@renderer/utils/dex'

export default function BuyDepositModal({
  open,
  order,
  refreshing,
  onRefresh,
  onClose,
}: BuyDepositModalProps): React.JSX.Element {
  const nowSecs = Math.floor(useNow() / 1000)
  const countdown = formatDexCountdown(order.expiresAt, nowSecs)
  const statusMeta = DEX_ORDER_STATUS_META[order.status]

  return (
    <Modal open={open} onClose={onClose} title={SWAP_COPY.depositTitle} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={'flex items-center justify-between'}>
          <StatusPill tone={statusMeta.tone}>{statusMeta.label}</StatusPill>
          {countdown && (
            <div className={'flex items-center gap-1.5 text-xs'}>
              <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.depositTimeLeft}</span>
              <span className={'font-bold tabular-nums dash-text-default'}>{countdown}</span>
            </div>
          )}
        </div>

        <div className={'flex justify-center rounded-2xl bg-white p-4 ring-1 ring-dash-primary-dark-blue/8 dark:ring-white/10'}>
          <QRCode value={order.depositAddress} size={168} level={'M'} />
        </div>

        <div className={'flex flex-col rounded-2xl border border-dash-primary-dark-blue/10 px-4 py-3 dark:border-white/10'}>
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.depositAmountLabel}</span>
            <span className={'font-bold tabular-nums dash-text-default'}>
              {order.amountIn} {order.fromAsset} ({order.fromChain})
            </span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.expectedLabel}</span>
            <span className={'font-bold tabular-nums dash-text-default'}>
              {order.expectedOut} {order.toAsset}
            </span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.providerLabel}</span>
            <span className={'font-semibold dash-text-default'}>{DEX_PROVIDER_LABELS[order.provider]}</span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-start justify-between gap-2 py-2 text-xs'}>
            <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
              <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.depositAddressLabel}</span>
              <HighlightedIdentifier className={'break-all font-mono text-xs'}>{order.depositAddress}</HighlightedIdentifier>
            </div>
            <CopyButton text={order.depositAddress} label={SWAP_COPY.copy} />
          </div>
          {order.depositMemo && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
              <div className={'flex items-start justify-between gap-2 py-2 text-xs'}>
                <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                  <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.depositMemoLabel}</span>
                  <Text reset size={12} weight={'bold'} className={'break-all font-mono dash-text-default'}>
                    {order.depositMemo}
                  </Text>
                </div>
                <CopyButton text={order.depositMemo} label={SWAP_COPY.copy} />
              </div>
            </>
          )}
        </div>

        {order.depositMemo && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={SWAP_COPY.memoNotice}
          />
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
