import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { GiftCardProviderId, GiftCardQuoteDto } from '@renderer/api/types'
import { HighlightedIdentifier, InfoCircleIcon, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import { GIFT_CARD_COPY, GIFT_CARD_PROVIDER_META } from '@renderer/constants/giftCards'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useFiat } from '@renderer/hooks/useFiat'
import type { GiftCardCheckoutModalProps } from '@renderer/types/GiftCards'
import { davToDash } from '@renderer/utils/balance'
import {
  formatDiscountPercent,
  formatGiftCardMoney,
  formatRemainingSeconds,
  parseUsdInputToCents,
  pickBestOfferClient,
} from '@renderer/utils/giftCards'

const PRESET_AMOUNTS_CENTS = [1000, 2500, 5000, 10000]

export default function GiftCardCheckoutModal({
  walletId,
  merchant,
  providers,
  onClose,
  onOrderCreated,
  onRequireSignIn,
}: GiftCardCheckoutModalProps): React.JSX.Element {
  const fiat = useFiat()
  const [selectedCents, setSelectedCents] = useState<number>(2500)
  const [customAmount, setCustomAmount] = useState('')
  const [preferredProvider, setPreferredProvider] = useState<GiftCardProviderId | null>(null)
  const [guestEmail, setGuestEmail] = useState('')
  const [quote, setQuote] = useState<GiftCardQuoteDto | null>(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!merchant) return
    const first = merchant.fixedValuesCents[0] ?? merchant.minCents ?? PRESET_AMOUNTS_CENTS[1]
    setSelectedCents(first)
    setCustomAmount('')
    setPreferredProvider(null)
    setGuestEmail('')
    setQuote(null)
    setPassword('')
    setError(null)
    setBusy(false)
  }, [merchant])

  useEffect(() => {
    if (!quote) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [quote])

  const effectiveCents = useMemo(() => {
    if (customAmount.trim().length > 0) {
      return parseUsdInputToCents(customAmount)
    }
    return selectedCents
  }, [customAmount, selectedCents])

  const quickChips = useMemo(() => {
    if (!merchant) return []
    if (merchant.fixedValuesCents.length > 0) {
      return merchant.fixedValuesCents.slice(0, 8)
    }
    return PRESET_AMOUNTS_CENTS.filter(cents => {
      if (merchant.minCents !== null && cents < merchant.minCents) return false
      if (merchant.maxCents !== null && cents > merchant.maxCents) return false
      return true
    })
  }, [merchant])

  const selectedOffer = useMemo(() => {
    if (!merchant || !effectiveCents) return null
    if (preferredProvider) {
      const explicit = merchant.offers.find(o => o.provider === preferredProvider)
      if (explicit) return explicit
    }
    return pickBestOfferClient(merchant.offers, effectiveCents)
  }, [merchant, effectiveCents, preferredProvider])

  const providerStatus = useMemo(
    () => (selectedOffer ? providers.find(p => p.provider === selectedOffer.provider) ?? null : null),
    [providers, selectedOffer],
  )

  const needsSignIn = Boolean(
    selectedOffer &&
    providerStatus &&
    providerStatus.authKind !== 'signedIn' &&
    !providerStatus.supportsGuestCheckout,
  )

  const needsGuestEmail = Boolean(
    selectedOffer &&
    providerStatus &&
    providerStatus.supportsGuestCheckout &&
    providerStatus.authKind !== 'signedIn',
  )

  const remaining = quote ? formatRemainingSeconds(quote.expiresAt, nowMs) : null
  const quoteExpired = Boolean(quote && quote.expiresAt * 1000 <= nowMs)

  const handleGetQuote = async (): Promise<void> => {
    if (!merchant || !effectiveCents || !selectedOffer) return
    if (needsSignIn && providerStatus) {
      onRequireSignIn(providerStatus)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const next = await API.createGiftCardQuote(walletId, {
        provider: selectedOffer.provider,
        merchantId: selectedOffer.merchantId,
        merchantName: merchant.name,
        faceCents: effectiveCents,
        currency: merchant.currency,
        productId: selectedOffer.productId,
        discountBps: selectedOffer.discountBps ?? 0,
        guestEmail: needsGuestEmail ? guestEmail.trim() : undefined,
      })
      setQuote(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create quote.')
    } finally {
      setBusy(false)
    }
  }

  const handlePay = async (): Promise<void> => {
    if (!quote || !password) return
    setBusy(true)
    setError(null)
    try {
      const order = await API.purchaseGiftCard(walletId, {
        provider: quote.provider,
        orderId: quote.orderId,
        password,
      })
      onOrderCreated(order)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.')
    } finally {
      setBusy(false)
    }
  }

  const paymentCents = useMemo(() => {
    if (!effectiveCents || !selectedOffer || selectedOffer.discountBps === null) return effectiveCents
    return Math.max(1, Math.round((effectiveCents * (10_000 - selectedOffer.discountBps)) / 10_000))
  }, [effectiveCents, selectedOffer])

  return (
    <Modal
      open={merchant !== null}
      onClose={onClose}
      title={merchant ? merchant.name : 'Gift Card'}
      size={ModalSize.Md}
    >
      {merchant && (
        <div className={'mt-4 flex flex-col gap-4'}>
          {error && <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={16} color={'currentColor'} />} title={error} />}

          {!quote ? (
            <>
              <div className={'flex flex-col gap-2'}>
                <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                  Amount ({merchant.currency})
                </Text>
                {quickChips.length > 0 && (
                  <div className={'flex flex-wrap gap-2'}>
                    {quickChips.map(cents => {
                      const active = customAmount.trim() === '' && selectedCents === cents
                      return (
                        <button
                          key={cents}
                          type={'button'}
                          onClick={() => {
                            setSelectedCents(cents)
                            setCustomAmount('')
                          }}
                          className={`h-9 cursor-pointer rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                            active
                              ? 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                              : 'bg-dash-primary-dark-blue/5 dash-text-default hover:bg-dash-primary-dark-blue/10 dark:bg-white/8 dark:hover:bg-white/14'
                          }`}
                        >
                          {formatGiftCardMoney(cents, merchant.currency)}
                        </button>
                      )
                    })}
                  </div>
                )}
                {(merchant.hasRange || merchant.fixedValuesCents.length === 0) && (
                  <Input
                    type={'text'}
                    inputMode={'decimal'}
                    variant={'outlined'}
                    colorScheme={'primary'}
                    className={'h-12 rounded-2xl bg-transparent!'}
                    value={customAmount}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCustomAmount(e.target.value)}
                    placeholder={
                      merchant.minCents && merchant.maxCents
                        ? `${formatGiftCardMoney(merchant.minCents, merchant.currency)} – ${formatGiftCardMoney(merchant.maxCents, merchant.currency)}`
                        : 'Custom amount'
                    }
                  />
                )}
              </div>

              {merchant.offers.length > 0 && (
                <div className={'flex flex-col gap-2'}>
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {GIFT_CARD_COPY.providerLabel}
                  </Text>
                  <div className={'flex flex-col gap-2'}>
                    {merchant.offers.map(offer => {
                      const meta = GIFT_CARD_PROVIDER_META[offer.provider]
                      const selected = selectedOffer?.provider === offer.provider && selectedOffer.merchantId === offer.merchantId
                      const discountLabel = formatDiscountPercent(offer.discountBps)
                      return (
                        <button
                          key={`${offer.provider}-${offer.merchantId}-${offer.productId ?? 0}`}
                          type={'button'}
                          onClick={() => setPreferredProvider(offer.provider)}
                          className={`flex cursor-pointer items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                            selected
                              ? 'border-dash-brand bg-dash-brand/8 dark:border-dash-mint dark:bg-dash-mint/8'
                              : 'border-dash-primary-dark-blue/10 hover:border-dash-primary-dark-blue/25 dark:border-white/12 dark:hover:border-white/25'
                          }`}
                        >
                          <div className={'flex items-center gap-2.5'}>
                            <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                              {meta.badge}
                            </span>
                            <Text reset size={14} weight={'medium'} className={'dash-text-default'}>
                              {meta.name}
                            </Text>
                          </div>
                          {discountLabel && (
                            <span className={'text-xs font-semibold text-emerald-600 dark:text-emerald-300'}>
                              {discountLabel}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {needsGuestEmail && (
                <div className={'flex flex-col gap-1.5'}>
                  <label htmlFor={'gc-guest-email'}>
                    <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                      Receipt email
                    </Text>
                  </label>
                  <Input
                    id={'gc-guest-email'}
                    type={'email'}
                    variant={'outlined'}
                    colorScheme={'primary'}
                    className={'h-12 rounded-2xl bg-transparent!'}
                    value={guestEmail}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setGuestEmail(e.target.value)}
                    placeholder={'you@example.com'}
                  />
                </div>
              )}

              {effectiveCents && selectedOffer && (
                <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
                  <div className={'flex items-center justify-between text-xs'}>
                    <span className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>Face value</span>
                    <span className={'font-semibold dash-text-default tabular-nums'}>
                      {formatGiftCardMoney(effectiveCents, merchant.currency)}
                    </span>
                  </div>
                  {selectedOffer.discountBps !== null && selectedOffer.discountBps !== 0 && (
                    <div className={'flex items-center justify-between text-xs'}>
                      <span className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>{GIFT_CARD_COPY.discountLabel}</span>
                      <span className={'font-semibold text-emerald-600 dark:text-emerald-300'}>
                        {formatDiscountPercent(selectedOffer.discountBps)}
                      </span>
                    </div>
                  )}
                  <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                  <div className={'flex items-center justify-between text-sm'}>
                    <span className={'font-medium dash-text-default'}>{GIFT_CARD_COPY.totalLabel}</span>
                    <span className={'font-bold dash-text-default tabular-nums'}>
                      {formatGiftCardMoney(paymentCents ?? effectiveCents, merchant.currency)}
                    </span>
                  </div>
                </div>
              )}

              <ModalActions
                secondary={{ label: 'Cancel', onClick: onClose, disabled: busy }}
                primary={{
                  label: needsSignIn ? `Sign in · ${providerStatus?.name ?? ''}` : GIFT_CARD_COPY.getQuote,
                  onClick: () => void handleGetQuote(),
                  disabled: !effectiveCents || !selectedOffer || (needsGuestEmail && !guestEmail.trim()),
                  loading: busy,
                }}
              />
            </>
          ) : (
            <>
              <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
                <div className={'flex items-center justify-between text-xs'}>
                  <span className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>{GIFT_CARD_COPY.providerLabel}</span>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${GIFT_CARD_PROVIDER_META[quote.provider].badgeClass}`}>
                    {GIFT_CARD_PROVIDER_META[quote.provider].name}
                  </span>
                </div>
                <div className={'flex items-center justify-between text-xs'}>
                  <span className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>Amount due</span>
                  <div className={'flex flex-col items-end'}>
                    <span className={'text-sm font-bold dash-text-default tabular-nums'}>
                      {davToDash(quote.dashDuffs)} DASH
                    </span>
                    {fiat.rateReady && (
                      <span className={'text-[11px] text-dash-primary-dark-blue/48 dark:text-white/48 tabular-nums'}>
                        {fiat.format(quote.dashDuffs)}
                      </span>
                    )}
                  </div>
                </div>
                {remaining && (
                  <div className={'flex items-center justify-between text-xs'}>
                    <span className={'text-dash-primary-dark-blue/56 dark:text-white/56'}>{GIFT_CARD_COPY.expiresLabel}</span>
                    <span className={`font-semibold tabular-nums ${quoteExpired ? 'text-rose-500' : 'dash-text-default'}`}>
                      {quoteExpired ? 'Expired' : remaining}
                    </span>
                  </div>
                )}
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-1'}>
                  <div className={'flex items-center justify-between'}>
                    <span className={'text-xs text-dash-primary-dark-blue/56 dark:text-white/56'}>{GIFT_CARD_COPY.invoiceLabel}</span>
                    <CopyButton text={quote.invoiceAddress} label={'Copy invoice address'} />
                  </div>
                  <HighlightedIdentifier className={'text-xs break-all'}>
                    {quote.invoiceAddress}
                  </HighlightedIdentifier>
                </div>
                <div className={'flex flex-col gap-1'}>
                  <div className={'flex items-center justify-between'}>
                    <span className={'text-xs text-dash-primary-dark-blue/56 dark:text-white/56'}>{GIFT_CARD_COPY.orderIdLabel}</span>
                    <CopyButton text={quote.orderId} label={'Copy order ID'} />
                  </div>
                  <HighlightedIdentifier className={'text-xs break-all'}>
                    {quote.orderId}
                  </HighlightedIdentifier>
                </div>
              </div>

              <PasswordField
                id={'gc-pay-password'}
                value={password}
                onChange={setPassword}
                onSubmit={() => void handlePay()}
                disabled={busy || quoteExpired}
              />

              <ModalActions
                secondary={{ label: 'Back', onClick: () => setQuote(null), disabled: busy }}
                primary={{
                  label: GIFT_CARD_COPY.payNow,
                  onClick: () => void handlePay(),
                  disabled: !password || quoteExpired,
                  loading: busy,
                }}
              />
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
