import { useState } from 'react'
import { HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { DEX_PROVIDER_LABELS, SWAP_COPY, SWAP_INPUT_CLASS } from '@renderer/constants/explore'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { SellConfirmModalProps } from '@renderer/types/Explore'
import { formatDexDuration, formatDexRate } from '@renderer/utils/dex'
import AssetIcon from './AssetIcon'

export default function SellConfirmModal({
  open,
  quote,
  asset,
  destinationAddress,
  submitting,
  error,
  onConfirm,
  onClose,
}: SellConfirmModalProps): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const handleSubmit = (): void => {
    if (!password) {
      setLocalError(SWAP_COPY.passwordRequired)
      return
    }
    setLocalError(null)
    onConfirm(password)
  }

  const displayError = error ?? localError

  return (
    <Modal open={open} onClose={onClose} title={SWAP_COPY.confirmTitle} size={ModalSize.Md} dismissible={!submitting}>
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={'flex items-center justify-between gap-3 rounded-2xl bg-dash-primary-dark-blue/4 px-4 py-3 dark:bg-white/6'}>
          <div className={'flex items-center gap-3'}>
            <AssetIcon symbol={'DASH'} chain={'DASH'} size={'md'} showChain={false} />
            <div className={'flex flex-col'}>
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>{SWAP_COPY.youPay}</Text>
              <Text reset size={16} weight={'extrabold'} className={'tabular-nums dash-text-default'}>
                {quote.fromAmount} DASH
              </Text>
            </div>
          </div>
          <span className={'text-sm font-bold text-dash-primary-dark-blue/40 dark:text-white/40'}>→</span>
          <div className={'flex items-center gap-3'}>
            <div className={'flex flex-col items-end'}>
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>{SWAP_COPY.youReceive}</Text>
              <Text reset size={16} weight={'extrabold'} className={'tabular-nums dash-text-default'}>
                {quote.expectedToAmount} {asset.symbol}
              </Text>
            </div>
            <AssetIcon symbol={asset.symbol} chain={asset.chain} size={'md'} />
          </div>
        </div>

        <div className={'flex flex-col rounded-2xl border border-dash-primary-dark-blue/10 px-4 py-3 dark:border-white/10'}>
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.providerLabel}</span>
            <span className={'font-semibold dash-text-default'}>{DEX_PROVIDER_LABELS[quote.provider]}</span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.rateLabel}</span>
            <span className={'font-semibold tabular-nums dash-text-default'}>{formatDexRate(quote)}</span>
          </div>
          {quote.minToAmount && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
              <div className={'flex items-center justify-between py-1.5 text-xs'}>
                <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.minReceiveLabel}</span>
                <span className={'font-semibold tabular-nums dash-text-default'}>
                  {quote.minToAmount} {asset.symbol}
                </span>
              </div>
            </>
          )}
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex items-center justify-between py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.estTimeLabel}</span>
            <span className={'font-semibold tabular-nums dash-text-default'}>{formatDexDuration(quote.estimatedSeconds)}</span>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
          <div className={'flex flex-col gap-1 py-1.5 text-xs'}>
            <span className={'text-dash-primary-dark-blue/50 dark:text-white/50'}>{SWAP_COPY.destinationLabel}</span>
            <div className={'font-mono text-xs break-all'}>
              <HighlightedIdentifier className={'break-all font-mono text-xs'}>{destinationAddress}</HighlightedIdentifier>
            </div>
          </div>
        </div>

        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={SWAP_COPY.warningNonRefundable}
        />

        <div className={'flex flex-col gap-1.5'}>
          <label htmlFor={'dex-sell-password'} className={'text-xs font-semibold text-dash-primary-dark-blue/70 dark:text-white/70'}>
            {SWAP_COPY.passwordLabel}
          </label>
          <input
            id={'dex-sell-password'}
            type={'password'}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setLocalError(null) }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !submitting) handleSubmit() }}
            placeholder={SWAP_COPY.passwordPlaceholder}
            disabled={submitting}
            className={SWAP_INPUT_CLASS}
            autoFocus
          />
          {displayError && (
            <Text reset size={12} weight={'medium'} className={'text-dash-red!'}>
              {displayError}
            </Text>
          )}
        </div>
      </div>

      <ModalActions
        secondary={{ label: SWAP_COPY.cancel, onClick: onClose, disabled: submitting }}
        primary={{
          label: submitting ? SWAP_COPY.confirming : SWAP_COPY.confirmAction,
          onClick: handleSubmit,
          loading: submitting,
          disabled: submitting,
        }}
      />
    </Modal>
  )
}
