import { useState } from 'react'
import { API } from '@renderer/api'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import {
  MASTERNODE_PROTX_HEX_REGEX,
  MASTERNODE_WATCH_LABEL_MAX_CHARS,
  WATCH_MASTERNODE_COPY,
} from '@renderer/constants/masternodeEnhancements'
import { ModalSize } from '@renderer/enums/ModalSize'
import { refreshMasternodes } from '@renderer/hooks/useMasternodes'
import { refreshMasternodeRewards } from '@renderer/hooks/useMasternodeRewards'
import type { WatchMasternodeModalProps } from '@renderer/types/MasternodeEnhancements'
import { getErrorMessage } from '@renderer/utils/error'
import MasternodeFieldInput from './MasternodeFieldInput'

export default function WatchMasternodeModal({
  walletId,
  open,
  onClose,
  onAdded,
}: WatchMasternodeModalProps): React.JSX.Element {
  const [proTxHash, setProTxHash] = useState('')
  const [label, setLabel] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const trimmedHash = proTxHash.trim()
  const hashValid = MASTERNODE_PROTX_HEX_REGEX.test(trimmedHash)
  const hashInvalid = trimmedHash !== '' && !hashValid

  const handleClose = (): void => {
    if (submitting) return
    setProTxHash('')
    setLabel('')
    setError(null)
    onClose()
  }

  const handleSubmit = async (): Promise<void> => {
    if (!hashValid || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const saved = await API.addWatchedMasternode(walletId, trimmedHash, label.trim() || null)
      void refreshMasternodes(walletId)
      void refreshMasternodeRewards(walletId)
      onAdded?.(saved.proTxHash)
      setProTxHash('')
      setLabel('')
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={WATCH_MASTERNODE_COPY.title}
      description={WATCH_MASTERNODE_COPY.description}
      size={ModalSize.Md}
      dismissible={!submitting}
    >
      <div className={'mt-4 flex flex-col gap-3'}>
        <div className={'flex flex-col gap-1.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {WATCH_MASTERNODE_COPY.proTxHashLabel}
          </Text>
          <MasternodeFieldInput
            value={proTxHash}
            onChange={(next) => { setProTxHash(next); setError(null) }}
            ariaLabel={WATCH_MASTERNODE_COPY.proTxHashLabel}
            placeholder={WATCH_MASTERNODE_COPY.proTxHashPlaceholder}
            maxLength={64}
            invalid={hashInvalid}
            tabular
          />
          {hashInvalid && (
            <Text size={12} weight={'medium'} color={'red'}>
              {WATCH_MASTERNODE_COPY.invalidProTxHash}
            </Text>
          )}
        </div>

        <div className={'flex flex-col gap-1.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {WATCH_MASTERNODE_COPY.labelField}
          </Text>
          <MasternodeFieldInput
            value={label}
            onChange={setLabel}
            ariaLabel={WATCH_MASTERNODE_COPY.labelField}
            placeholder={WATCH_MASTERNODE_COPY.labelPlaceholder}
            maxLength={MASTERNODE_WATCH_LABEL_MAX_CHARS}
          />
        </div>

        {error != null && (
          <Text size={12} weight={'medium'} color={'red'}>
            {error}
          </Text>
        )}
      </div>

      <ModalActions
        secondary={{
          label: WATCH_MASTERNODE_COPY.cancel,
          onClick: handleClose,
          disabled: submitting,
        }}
        primary={{
          label: submitting ? WATCH_MASTERNODE_COPY.submitting : WATCH_MASTERNODE_COPY.submit,
          onClick: () => { void handleSubmit() },
          disabled: !hashValid,
          loading: submitting,
        }}
      />
    </Modal>
  )
}
