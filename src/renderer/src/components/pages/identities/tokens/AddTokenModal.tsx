import { useEffect, useId, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { PlatformTokenInfo } from '@renderer/api/types'
import { HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import { PLATFORM_TOKENS_COPY } from '@renderer/constants/platformTokens'
import { FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { AddTokenModalProps } from '@renderer/types/PlatformTokens'
import { tokenDisplayName, validateAddTokenId } from '@renderer/utils/platformTokens'

export default function AddTokenModal({
  open,
  walletId,
  existingTokenIds,
  addedCount,
  onClose,
  onAdded,
}: AddTokenModalProps): React.JSX.Element {
  const inputId = useId()
  const [tokenIdInput, setTokenIdInput] = useState('')
  const [preview, setPreview] = useState<PlatformTokenInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pendingRemovalRef = useRef<string | null>(null)
  const confirmedRef = useRef(false)

  const rollbackPreviewIfNeeded = (): void => {
    const tokenId = pendingRemovalRef.current
    if (tokenId != null && !confirmedRef.current) {
      pendingRemovalRef.current = null
      void API.removeWatchedToken(walletId, tokenId).catch(() => {})
    }
  }

  useEffect(() => {
    if (!open) {
      rollbackPreviewIfNeeded()
      return
    }
    setTokenIdInput('')
    setPreview(null)
    setChecking(false)
    setError(null)
    pendingRemovalRef.current = null
    confirmedRef.current = false
  }, [open, walletId])

  const localError = preview == null
    ? validateAddTokenId(tokenIdInput, existingTokenIds, addedCount)
    : null
  const shownError = error ?? localError

  const handleClose = (): void => {
    rollbackPreviewIfNeeded()
    onClose()
  }

  const handleInputChange = (value: string): void => {
    if (preview != null && value.trim() !== preview.tokenId) {
      rollbackPreviewIfNeeded()
      setPreview(null)
    }
    setError(null)
    setTokenIdInput(value)
  }

  const handleLookup = async (): Promise<void> => {
    const trimmed = tokenIdInput.trim()
    if (trimmed.length === 0 || localError != null || checking) return
    setChecking(true)
    setError(null)
    try {
      const info = await API.addWatchedToken(walletId, trimmed)
      pendingRemovalRef.current = info.tokenId
      confirmedRef.current = false
      setPreview(info)
    } catch (err) {
      const msg = err instanceof Error ? err.message : PLATFORM_TOKENS_COPY.addModal.failed
      if (/no token|not found/i.test(msg)) {
        setError(PLATFORM_TOKENS_COPY.addModal.notFound)
      } else if (/verify|proof/i.test(msg)) {
        setError(PLATFORM_TOKENS_COPY.addModal.unverified)
      } else {
        setError(msg)
      }
    } finally {
      setChecking(false)
    }
  }

  const handleConfirm = (): void => {
    if (preview == null) return
    confirmedRef.current = true
    pendingRemovalRef.current = null
    onAdded(preview)
    onClose()
  }

  const copy = PLATFORM_TOKENS_COPY.addModal

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size={ModalSize.Md}
      title={copy.title}
      dismissible={!checking}
    >
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={'flex flex-col gap-1.5'}>
          <label htmlFor={inputId}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.label}
            </Text>
          </label>
          <input
            id={inputId}
            type={'text'}
            value={tokenIdInput}
            onChange={e => handleInputChange(e.target.value)}
            placeholder={copy.placeholder}
            spellCheck={false}
            autoComplete={'off'}
            className={`${FIELD_COMPACT} font-mono text-xs dash-text-default outline-none placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 ${shownError != null ? FIELD_INVALID : ''}`}
          />
          {shownError != null && (
            <Text size={12} weight={'medium'} className={'text-dash-red'}>
              {shownError}
            </Text>
          )}
        </div>

        {preview != null && (
          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {copy.name}
              </Text>
              <Text size={14} weight={'bold'} color={'brand'}>
                {tokenDisplayName(preview)}
              </Text>
            </div>
            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            <div className={'flex items-start justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                {copy.contractId}
              </Text>
              <div className={'flex min-w-0 items-center gap-1'}>
                <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
                  {preview.contractId}
                </HighlightedIdentifier>
                <CopyButton text={preview.contractId} className={'shrink-0'} />
              </div>
            </div>
            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {copy.decimals}
              </Text>
              <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                {preview.decimals}
              </Text>
            </div>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {copy.position}
              </Text>
              <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                {preview.position}
              </Text>
            </div>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {copy.transferable}
              </Text>
              <CustomBadge
                variant={preview.transferable ? 'accent' : 'muted'}
                size={'xs'}
                text={preview.transferable ? copy.yes : copy.no}
              />
            </div>
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {copy.history}
              </Text>
              <CustomBadge
                variant={preview.keepsTransferHistory ? 'accent' : 'muted'}
                size={'xs'}
                text={preview.keepsTransferHistory ? copy.yes : copy.no}
              />
            </div>
          </div>
        )}
      </div>

      <ModalActions
        secondary={{
          label: copy.cancel,
          onClick: handleClose,
          disabled: checking,
        }}
        primary={preview != null
          ? {
              label: copy.confirmButton,
              onClick: handleConfirm,
            }
          : {
              label: checking ? copy.checking : copy.previewButton,
              onClick: () => { void handleLookup() },
              disabled: tokenIdInput.trim().length === 0 || localError != null || checking,
              loading: checking,
            }}
      />
    </Modal>
  )
}
