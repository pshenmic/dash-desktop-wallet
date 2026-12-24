import { useEffect, useState } from 'react'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { ErrorIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import QrScanModal from '@renderer/components/modal/QrScanModal'
import { API } from '@renderer/api'
import type { PaymentUriParseResult } from '@renderer/api/types'
import { DASH_UNIT } from '@renderer/constants/balance'
import { FIELD_COMPACT, SURFACE_ROW } from '@renderer/constants/surfaces'
import { OPEN_URI_MODAL_COPY } from '@renderer/constants/uri'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useAuth } from '@renderer/contexts/AuthContext'
import type { OpenUriModalProps } from '@renderer/types/Uri'
import { davToDash } from '@renderer/utils/balance'
import { uriRejectionMessage } from '@renderer/utils/uriRouting'

export default function OpenUriModal({
  open,
  onClose,
  onOpenUri,
}: OpenUriModalProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? null
  const [value, setValue] = useState('')
  const [parsed, setParsed] = useState<PaymentUriParseResult | null>(null)
  const [qrOpen, setQrOpen] = useState(false)

  useEffect(() => {
    if (!open) {
      setValue('')
      setParsed(null)
      setQrOpen(false)
    }
  }, [open])

  useEffect(() => {
    const trimmed = value.trim()
    if (!open || !network || trimmed.length === 0) {
      setParsed(null)
      return
    }
    let cancelled = false
    API.parsePaymentUri(trimmed, network)
      .then((res) => {
        if (!cancelled) setParsed(res)
      })
      .catch(() => {
        if (!cancelled) setParsed(null)
      })
    return () => { cancelled = true }
  }, [open, network, value])

  const canOpen = parsed?.kind === 'accepted' || parsed?.kind === 'paymentRequest'

  const handleSubmit = (): void => {
    const trimmed = value.trim()
    if (!trimmed || !canOpen) return
    onOpenUri(trimmed)
    onClose()
  }

  return (
    <>
      <Modal
        open={open && !qrOpen}
        onClose={onClose}
        title={OPEN_URI_MODAL_COPY.title}
        description={OPEN_URI_MODAL_COPY.description}
        size={ModalSize.Md}
      >
        <div className="mt-4 flex flex-col gap-3">
          <div className={`flex items-center gap-2 ${FIELD_COMPACT}`}>
            <input
              type="text"
              autoFocus
              aria-label="Payment URI"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canOpen) {
                  e.preventDefault()
                  handleSubmit()
                }
              }}
              placeholder={OPEN_URI_MODAL_COPY.placeholder}
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-sm dash-text-default outline-none placeholder:opacity-45 font-mono"
            />
            <Button
              type="button"
              variant="outline"
              colorScheme="primary-light"
              size="compact"
              onClick={() => setQrOpen(true)}
              className="shrink-0 rounded-lg"
            >
              {OPEN_URI_MODAL_COPY.scanQr}
            </Button>
          </div>

          {parsed?.kind === 'rejected' && (
            <Alert
              tone={AlertTone.Warning}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={uriRejectionMessage(parsed.reason, parsed.detail)}
            />
          )}

          {parsed?.kind === 'accepted' && (
            <div className={`${SURFACE_ROW} flex flex-col gap-1.5`}>
              <Text size={10} weight="medium" color="brand" opacity={50}>
                Recipient ({parsed.uri.addressClass})
              </Text>
              <HighlightedIdentifier className="break-all font-mono text-xs dash-text-default">
                {parsed.uri.address}
              </HighlightedIdentifier>
              {parsed.uri.amountDuffs !== null && (
                <Text size={12} weight="extrabold" color="brand" className="tabular-nums">
                  {davToDash(parsed.uri.amountDuffs)} {DASH_UNIT}
                </Text>
              )}
              {parsed.uri.label && (
                <Text size={12} weight="medium" color="brand" opacity={60}>
                  {parsed.uri.label}
                </Text>
              )}
            </div>
          )}

          {parsed?.kind === 'paymentRequest' && (
            <div className={`${SURFACE_ROW} flex flex-col gap-1`}>
              <Text size={12} weight="extrabold" color="brand">
                BIP-70 payment request detected
              </Text>
              <Text size={12} weight="medium" color="brand" opacity={60} className="break-all font-mono">
                {parsed.host ?? 'Unknown host'}
              </Text>
            </div>
          )}

          <ModalActions
            secondary={{ label: OPEN_URI_MODAL_COPY.cancel, onClick: onClose }}
            primary={{
              label: OPEN_URI_MODAL_COPY.open,
              onClick: handleSubmit,
              disabled: !canOpen,
            }}
          />
        </div>
      </Modal>

      <QrScanModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onResult={(text) => {
          setQrOpen(false)
          setValue(text)
        }}
      />
    </>
  )
}
