import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import { ExternalLinkIcon, HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { GIFT_CARD_COPY, GIFT_CARD_PROVIDER_META, GIFT_CARD_STATUS_META } from '@renderer/constants/giftCards'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { GiftCardRedeemModalProps } from '@renderer/types/GiftCards'
import { davToDash } from '@renderer/utils/balance'
import { formatGiftCardMoney } from '@renderer/utils/giftCards'
import LinearBarcodeSvg from './LinearBarcodeSvg'

export default function GiftCardRedeemModal({
  walletId,
  order,
  onClose,
  onUpdated,
}: GiftCardRedeemModalProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'barcode' | 'qr'>('barcode')

  useEffect(() => {
    setError(null)
    setBusy(false)
    if (order?.redemption?.barcode?.format === 'qr') {
      setMode('qr')
    } else {
      setMode('barcode')
    }
  }, [order])

  const handleRefresh = async (): Promise<void> => {
    if (!order) return
    setBusy(true)
    setError(null)
    try {
      const updated = await API.refreshGiftCardOrder(walletId, order.provider, order.orderId)
      onUpdated(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh order.')
    } finally {
      setBusy(false)
    }
  }

  const redemption = order?.redemption ?? null
  const barcodeContent = redemption?.barcode?.content ?? redemption?.code ?? null
  const barcodeFormat = mode === 'qr' ? 'qr' : (redemption?.barcode?.format ?? 'code128')

  return (
    <Modal
      open={order !== null}
      onClose={onClose}
      title={order ? order.merchantName : 'Gift Card'}
      size={ModalSize.Md}
    >
      {order && (
        <div className={'mt-4 flex flex-col gap-4'}>
          {error && <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={16} color={'currentColor'} />} title={error} />}

          <div className={'flex flex-wrap items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2'}>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${GIFT_CARD_PROVIDER_META[order.provider].badgeClass}`}>
                {GIFT_CARD_PROVIDER_META[order.provider].name}
              </span>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${GIFT_CARD_STATUS_META[order.status].toneClass}`}>
                {GIFT_CARD_STATUS_META[order.status].label}
              </span>
            </div>
            <div className={'text-right'}>
              <Text reset size={16} weight={'bold'} className={'dash-text-default tabular-nums'}>
                {formatGiftCardMoney(order.faceCents, order.currency)}
              </Text>
              <Text reset size={12} weight={'medium'} className={'block text-dash-primary-dark-blue/48 dark:text-white/48 tabular-nums'}>
                {davToDash(order.dashDuffs)} DASH
              </Text>
            </div>
          </div>

          {barcodeContent && (
            <div className={'flex flex-col items-center gap-3'}>
              <LinearBarcodeSvg format={barcodeFormat} content={barcodeContent} />
              <div className={'inline-flex rounded-xl bg-dash-primary-dark-blue/6 p-1 dark:bg-white/8'}>
                {(['barcode', 'qr'] as const).map(next => {
                  const active = mode === next
                  return (
                    <button
                      key={next}
                      type={'button'}
                      onClick={() => setMode(next)}
                      className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-white dash-text-default shadow-sm dark:bg-dash-primary-dark-blue'
                          : 'text-dash-primary-dark-blue/56 hover:dash-text-default dark:text-white/56'
                      }`}
                    >
                      {next === 'barcode' ? 'Barcode' : 'QR Code'}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {redemption && (
            <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
              {redemption.code && (
                <div className={'flex items-center justify-between gap-2'}>
                  <div className={'flex min-w-0 flex-col'}>
                    <span className={'text-[11px] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {GIFT_CARD_COPY.codeLabel}
                    </span>
                    <span className={'font-mono text-sm font-semibold dash-text-default break-all select-all'}>
                      {redemption.code}
                    </span>
                  </div>
                  <CopyButton text={redemption.code} label={'Copy card code'} />
                </div>
              )}

              {redemption.pin && (
                <>
                  <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                  <div className={'flex items-center justify-between gap-2'}>
                    <div className={'flex min-w-0 flex-col'}>
                      <span className={'text-[11px] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                        {GIFT_CARD_COPY.pinLabel}
                      </span>
                      <span className={'font-mono text-sm font-semibold dash-text-default break-all select-all'}>
                        {redemption.pin}
                      </span>
                    </div>
                    <CopyButton text={redemption.pin} label={'Copy PIN'} />
                  </div>
                </>
              )}

              {redemption.extras.map((field, idx) => (
                <div key={`${field.label}-${idx}`} className={'flex flex-col gap-2'}>
                  <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                  <div className={'flex items-center justify-between gap-2'}>
                    <div className={'flex min-w-0 flex-col'}>
                      <span className={'text-[11px] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                        {field.label}
                      </span>
                      <span className={'font-mono text-xs dash-text-default break-all select-all'}>
                        {field.value}
                      </span>
                    </div>
                    <CopyButton text={field.value} label={`Copy ${field.label}`} />
                  </div>
                </div>
              ))}

              {redemption.instructions && (
                <>
                  <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                  <Text reset size={12} weight={'medium'} className={'text-dash-primary-dark-blue/68 dark:text-white/68'}>
                    {redemption.instructions}
                  </Text>
                </>
              )}

              {redemption.claimLink && (
                <>
                  <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                  <button
                    type={'button'}
                    onClick={() => window.open(redemption.claimLink!, '_blank', 'noopener,noreferrer')}
                    className={'inline-flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-xl bg-dash-brand/12 px-3 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
                  >
                    <ExternalLinkIcon size={12} color={'currentColor'} />
                    {GIFT_CARD_COPY.openLink}
                  </button>
                </>
              )}
            </div>
          )}

          <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
            <div className={'flex flex-col gap-0.5'}>
              <div className={'flex items-center justify-between'}>
                <span className={'text-[11px] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                  {GIFT_CARD_COPY.orderIdLabel}
                </span>
                <CopyButton text={order.orderId} label={'Copy order ID'} />
              </div>
              <HighlightedIdentifier className={'text-xs break-all'}>
                {order.orderId}
              </HighlightedIdentifier>
            </div>

            {order.txid && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-0.5'}>
                  <div className={'flex items-center justify-between'}>
                    <span className={'text-[11px] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {GIFT_CARD_COPY.txidLabel}
                    </span>
                    <CopyButton text={order.txid} label={'Copy transaction ID'} />
                  </div>
                  <HighlightedIdentifier className={'text-xs break-all'}>
                    {order.txid}
                  </HighlightedIdentifier>
                </div>
              </>
            )}

            {order.invoiceAddress && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-0.5'}>
                  <div className={'flex items-center justify-between'}>
                    <span className={'text-[11px] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {GIFT_CARD_COPY.invoiceLabel}
                    </span>
                    <CopyButton text={order.invoiceAddress} label={'Copy invoice address'} />
                  </div>
                  <HighlightedIdentifier className={'text-xs break-all'}>
                    {order.invoiceAddress}
                  </HighlightedIdentifier>
                </div>
              </>
            )}
          </div>

          <ModalActions
            secondary={{ label: 'Close', onClick: onClose, disabled: busy }}
            primary={{
              label: GIFT_CARD_COPY.refresh,
              onClick: () => void handleRefresh(),
              loading: busy,
            }}
          />
        </div>
      )}
    </Modal>
  )
}
