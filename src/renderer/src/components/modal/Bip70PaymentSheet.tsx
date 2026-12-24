import { useEffect, useState } from 'react'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { ErrorIcon, SuccessIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { API } from '@renderer/api'
import type { Bip70OpenResult, Bip70PaymentResult } from '@renderer/api/types'
import { DASH_UNIT } from '@renderer/constants/balance'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useFiat } from '@renderer/hooks/useFiat'
import type { Bip70PaymentSheetProps } from '@renderer/types/Uri'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { bip70FailureMessage, formatBip70Expiry } from '@renderer/utils/uriRouting'

export default function Bip70PaymentSheet({
  open,
  walletId,
  uri,
  onClose,
  onFallbackAddress,
  onPaid,
}: Bip70PaymentSheetProps): React.JSX.Element {
  const { format: formatFiat, rateReady } = useFiat()
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Bip70OpenResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [payment, setPayment] = useState<Bip70PaymentResult | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!open || !walletId || !uri) {
      setResult(null)
      setError(null)
      setPayment(null)
      setPassword('')
      setPasswordError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    setPayment(null)
    setPassword('')
    setPasswordError(null)
    API.openBip70Request(walletId, uri)
      .then((res) => {
        if (cancelled) return
        setResult(res)
      })
      .catch((err) => {
        if (cancelled) return
        setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [open, walletId, uri, attempt])

  const request = result?.kind === 'ready' ? result.request : null
  const expiresAt = request?.expiresAt ?? null

  useEffect(() => {
    if (!open || expiresAt === null) return
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open, expiresAt])

  const isExpired = expiresAt !== null && Math.floor(nowMs / 1000) >= expiresAt

  const handlePay = async (): Promise<void> => {
    if (!walletId || !request || submitting || isExpired || request.paidTxid) return
    if (!password.trim()) {
      setPasswordError('Enter your wallet password to authorize payment.')
      return
    }
    setSubmitting(true)
    setPasswordError(null)
    try {
      const outcome = await API.submitBip70Payment(walletId, request.id, password)
      setPayment(outcome)
      setPassword('')
      onPaid?.()
    } catch (err) {
      setPasswordError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Payment Request"
      description="Review merchant details and exact outputs before authorizing payment."
      size={ModalSize.Md}
      dismissible={!submitting}
    >
      <div className="mt-4 flex flex-col gap-4">
        {loading && (
          <div className={`${SURFACE_SECTION} flex items-center justify-center gap-3 py-10`}>
            <Spinner size={18} className="dash-text-primary" />
            <Text size={12} weight="medium" color="brand" opacity={60}>
              Fetching and verifying payment request…
            </Text>
          </div>
        )}

        {!loading && error && (
          <>
            <Alert
              tone={AlertTone.Warning}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title="Could not open payment request"
              description={error}
            />
            <ModalActions
              secondary={{ label: 'Close', onClick: onClose }}
              primary={{ label: 'Retry', onClick: () => setAttempt((n) => n + 1) }}
            />
          </>
        )}

        {!loading && !error && result?.kind === 'failed' && (
          <>
            <Alert
              tone={AlertTone.Warning}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title="Payment request unavailable"
              description={bip70FailureMessage(result.reason, result.expired, result.detail)}
            />
            {result.fallback && (
              <div className={`${SURFACE_ROW} flex flex-col gap-1.5`}>
                <Text size={12} weight="medium" color="brand" opacity={50}>
                  Fallback address from URI
                </Text>
                <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                  {result.fallback.address}
                </HighlightedIdentifier>
                <Text size={10} weight="medium" color="brand" opacity={50}>
                  Only pay this fallback address if you trust the merchant and have not already paid this order.
                </Text>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" colorScheme="primary-light" size="sm" onClick={onClose} className="rounded-xl">
                Close
              </Button>
              {result.fallback && onFallbackAddress && (
                <Button
                  type="button"
                  variant="outline"
                  colorScheme="primary-light"
                  size="sm"
                  onClick={() => {
                    if (result.fallback) onFallbackAddress(result.fallback)
                    onClose()
                  }}
                  className="rounded-xl"
                >
                  Pay Address Directly
                </Button>
              )}
              <Button type="button" colorScheme="primary" size="sm" onClick={() => setAttempt((n) => n + 1)} className="rounded-xl">
                Retry
              </Button>
            </div>
          </>
        )}

        {!loading && !error && payment && request && (
          <div className="flex flex-col gap-3">
            <Alert
              tone={AlertTone.Success}
              icon={<SuccessIcon size={16} color="currentColor" />}
              title="Payment broadcast"
              description={
                payment.ack.kind === 'acknowledged'
                  ? (payment.ack.memo ? `Merchant acknowledged: ${payment.ack.memo}` : 'Merchant acknowledged your payment.')
                  : payment.ack.kind === 'notAcknowledged'
                    ? 'Transaction was broadcast, though the merchant did not return an acknowledgement.'
                    : 'Transaction was broadcast to the network.'
              }
            />
            <div className={`${SURFACE_ROW} flex flex-col gap-2`}>
              <div className="flex items-center justify-between gap-2">
                <Text size={12} weight="medium" color="brand" opacity={50}>Transaction ID</Text>
                <CustomBadge
                  variant={payment.ack.kind === 'acknowledged' ? 'default' : 'muted'}
                  text={
                    payment.ack.kind === 'acknowledged'
                      ? 'Merchant ACK'
                      : payment.ack.kind === 'notAcknowledged'
                        ? 'No ACK'
                        : 'Sent'
                  }
                />
              </div>
              <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                {payment.txid}
              </HighlightedIdentifier>
              <div className="flex items-center justify-between pt-1 text-xs">
                <Text size={12} weight="medium" color="brand" opacity={50}>Amount</Text>
                <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                  {davToDash(payment.amount)} {DASH_UNIT}
                </Text>
              </div>
              <div className="flex items-center justify-between text-xs">
                <Text size={12} weight="medium" color="brand" opacity={50}>Network fee</Text>
                <Text size={12} weight="medium" color="brand" className="tabular-nums">
                  {davToDash(payment.fee)} {DASH_UNIT}
                </Text>
              </div>
            </div>
            <ModalActions primary={{ label: 'Done', onClick: onClose }} />
          </div>
        )}

        {!loading && !error && !payment && request && (
          <div className="flex flex-col gap-3">
            {request.merchant.kind === 'unverified' && (
              <Alert
                tone={AlertTone.Warning}
                icon={<ErrorIcon size={16} color="currentColor" />}
                title="Unverified payment request"
                description={`This request from ${request.requestHost} is not signed with a trusted certificate. Verify the merchant before paying.`}
              />
            )}

            <div className={`${SURFACE_SECTION} flex flex-col gap-2.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Text size={12} weight="medium" color="brand" opacity={50}>Merchant</Text>
                <div className="flex flex-wrap items-center gap-2">
                  <Text size={12} weight="extrabold" color="brand">
                    {request.merchant.kind === 'verified' ? request.merchant.name : request.requestHost}
                  </Text>
                  <CustomBadge
                    variant={request.merchant.kind === 'verified' ? 'default' : 'warning'}
                    text={request.merchant.kind === 'verified' ? 'Verified' : 'Unverified'}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Text size={12} weight="medium" color="brand" opacity={50}>Requested from</Text>
                <Text size={12} weight="medium" color="brand" className="break-all font-mono">
                  {request.requestHost}
                </Text>
              </div>
              {request.memo && (
                <div className="flex flex-col gap-1 border-t border-dash-primary-dark-blue/8 pt-2 dark:border-white/8">
                  <Text size={12} weight="medium" color="brand" opacity={50}>Memo</Text>
                  <Text size={12} weight="medium" color="brand" className="whitespace-pre-wrap break-words leading-[140%]">
                    {request.memo}
                  </Text>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dash-primary-dark-blue/8 pt-2 dark:border-white/8">
                <Text size={12} weight="medium" color="brand" opacity={50}>Expires</Text>
                <Text
                  size={12}
                  weight="medium"
                  color={isExpired ? 'red' : 'brand'}
                  className="tabular-nums"
                >
                  {formatBip70Expiry(request.expiresAt, nowMs)}
                </Text>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Text size={12} weight="medium" color="brand" opacity={50}>
                Outputs ({request.outputs.length})
              </Text>
              {request.outputs.map((output, index) => (
                <div key={`${output.address}-${index}`} className={`${SURFACE_ROW} flex flex-col gap-1.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <Text size={10} weight="medium" color="brand" opacity={50}>
                      Output {index + 1}
                    </Text>
                    <div className="flex items-center gap-2 tabular-nums">
                      <Text size={12} weight="extrabold" color="brand">
                        {davToDash(output.amountDuffs)} {DASH_UNIT}
                      </Text>
                      {rateReady && (
                        <Text size={10} weight="medium" color="blue-mint">
                          {formatApproxFiat(formatFiat(output.amountDuffs))}
                        </Text>
                      )}
                    </div>
                  </div>
                  <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                    {output.address}
                  </HighlightedIdentifier>
                </div>
              ))}
            </div>

            <div className={`${SURFACE_ROW} flex items-center justify-between gap-2`}>
              <Text size={12} weight="extrabold" color="brand">Total (+ network fee)</Text>
              <div className="flex items-center gap-2 tabular-nums">
                <Text size={14} weight="extrabold" color="brand">
                  {davToDash(request.totalDuffs)} {DASH_UNIT}
                </Text>
                {rateReady && (
                  <Text size={12} weight="medium" color="blue-mint">
                    {formatApproxFiat(formatFiat(request.totalDuffs))}
                  </Text>
                )}
              </div>
            </div>

            {request.paidTxid ? (
              <>
                <Alert
                  tone={AlertTone.Info}
                  icon={<SuccessIcon size={16} color="currentColor" />}
                  title="Already paid"
                  description="This payment request already has a broadcast transaction recorded in this session."
                />
                <div className={`${SURFACE_ROW} flex flex-col gap-1`}>
                  <Text size={10} weight="medium" color="brand" opacity={50}>Transaction ID</Text>
                  <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                    {request.paidTxid}
                  </HighlightedIdentifier>
                </div>
                <ModalActions primary={{ label: 'Close', onClick: onClose }} />
              </>
            ) : isExpired ? (
              <>
                <Alert
                  tone={AlertTone.Warning}
                  icon={<ErrorIcon size={16} color="currentColor" />}
                  title="Payment request expired"
                  description="Request a fresh payment link from the merchant."
                />
                <ModalActions primary={{ label: 'Close', onClick: onClose }} />
              </>
            ) : (
              <>
                <PasswordField
                  id="bip70-pay-password"
                  value={password}
                  onChange={(value) => {
                    setPasswordError(null)
                    setPassword(value)
                  }}
                  onSubmit={() => { void handlePay() }}
                  error={passwordError}
                />
                <ModalActions
                  secondary={{ label: 'Cancel', onClick: onClose, disabled: submitting }}
                  primary={{
                    label: submitting ? 'Sending…' : 'Pay Request',
                    onClick: () => { void handlePay() },
                    loading: submitting,
                    disabled: submitting || !password,
                  }}
                />
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
