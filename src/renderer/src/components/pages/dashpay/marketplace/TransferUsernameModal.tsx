import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MarketplaceTradeResultDto } from '@renderer/api/types'
import { CheckIcon, HighlightedIdentifier, InfoCircleIcon, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import Alert from '@renderer/components/ui/Alert'
import IdentityAvatar from '@renderer/components/ui/IdentityAvatar'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MARKETPLACE_COPY,
  MARKETPLACE_FEE_RESERVE_CREDITS,
  MARKETPLACE_ROW_BUTTON_CLASS,
} from '@renderer/constants/dashPayMarketplace'
import { HIGHLIGHTED_IDENTIFIER_CLASS } from '@renderer/constants/identifier'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { IdentityAvatarSize } from '@renderer/enums/IdentityAvatarSize'
import { useAuth } from '@renderer/contexts/AuthContext'
import { refreshDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { refreshIdentities } from '@renderer/hooks/useIdentities'
import type { TransferUsernameModalProps } from '@renderer/types/DashPayMarketplace'
import { creditsToDash } from '@renderer/utils/balance'
import { isValidBase58IdentityId } from '@renderer/utils/dashPayMarketplace'
import { platformTransactionUrl } from '@renderer/utils/explorer'
import { identityLabel } from '@renderer/utils/identifierFormat'

export default function TransferUsernameModal({
  open,
  onClose,
  walletId,
  ownerIdentity,
  identities,
  documentId,
  fullName,
  onUpdated,
}: TransferUsernameModalProps): React.JSX.Element | null {
  const { status } = useAuth()
  const network = status?.network ?? null
  const [recipientInput, setRecipientInput] = useState('')
  const [seenOpen, setSeenOpen] = useState(false)

  if (open !== seenOpen) {
    setSeenOpen(open)
    if (open) {
      setRecipientInput('')
    }
  }

  const ownRecipients = useMemo(
    () => identities.filter(entry => entry.identifier !== ownerIdentity.identifier),
    [identities, ownerIdentity.identifier],
  )

  const trimmedRecipient = recipientInput.trim()
  const isSameIdentity = trimmedRecipient === ownerIdentity.identifier
  const isValidRecipient = trimmedRecipient.length > 0 && !isSameIdentity && isValidBase58IdentityId(trimmedRecipient)
  const recipientError = trimmedRecipient.length === 0
    ? null
    : isSameIdentity
      ? MARKETPLACE_COPY.sameIdentityError
      : !isValidRecipient
        ? MARKETPLACE_COPY.invalidIdentityError
        : null

  if (!open) return null

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3'}>
      {ownRecipients.length > 0 && (
        <div className={'flex flex-col gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {MARKETPLACE_COPY.myIdentities}
          </Text>
          <div className={'flex flex-col gap-2'}>
            {ownRecipients.map(entry => {
              const selected = trimmedRecipient === entry.identifier
              return (
                <button
                  key={entry.identifier}
                  type={'button'}
                  className={`${MARKETPLACE_ROW_BUTTON_CLASS} ${selected ? 'ring-1 ring-dash-brand dark:ring-dash-mint' : ''}`}
                  onClick={() => setRecipientInput(entry.identifier)}
                >
                  <IdentityAvatar identifier={entry.identifier} size={IdentityAvatarSize.Sm} />
                  <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                    <Text reset size={12} weight={'medium'} color={'brand'} className={'truncate'}>
                      {identityLabel(entry)}
                    </Text>
                    <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                      {entry.identifier}
                    </Text>
                  </div>
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-dash-brand bg-dash-brand text-white dark:border-dash-mint dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                        : 'border-dash-primary-dark-blue/20 dark:border-white/25'
                    }`}
                  >
                    {selected && <CheckIcon size={10} color={'currentColor'} />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className={'flex flex-col gap-1.5'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {MARKETPLACE_COPY.recipientId}
        </Text>
        <Input
          type={'text'}
          colorScheme={'primary'}
          value={recipientInput}
          onChange={(event) => setRecipientInput(event.target.value)}
          placeholder={MARKETPLACE_COPY.recipientPlaceholder}
          aria-label={MARKETPLACE_COPY.recipientId}
          spellCheck={false}
          autoComplete={'off'}
          className={'h-12 rounded-2xl bg-transparent! dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40'}
        />
        {recipientError != null && (
          <Text size={10} weight={'medium'} color={'red'} className={'px-1'}>
            {recipientError}
          </Text>
        )}
      </div>

      <Alert
        tone={AlertTone.Warning}
        icon={<InfoCircleIcon size={16} color={'currentColor'} />}
        title={MARKETPLACE_COPY.transferWarningTitle}
        description={MARKETPLACE_COPY.transferWarningBody}
      />
    </div>
  )

  const summary = (
    <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.transferTitle}</Text>
        <Text size={12} weight={'bold'} color={'brand'}>{fullName}</Text>
      </div>
      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
      <div className={'flex items-start justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
          {MARKETPLACE_COPY.recipient}
        </Text>
        <HighlightedIdentifier className={`min-w-0 text-right text-xs! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>
          {trimmedRecipient}
        </HighlightedIdentifier>
      </div>
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.feeReserve}</Text>
        <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
          {`${creditsToDash(MARKETPLACE_FEE_RESERVE_CREDITS)} ${DASH_UNIT}`}
        </Text>
      </div>
    </div>
  )

  const run = async (password: string): Promise<MarketplaceTradeResultDto> => {
    const result = await API.transferUsername(walletId, ownerIdentity.identifier, documentId, trimmedRecipient, password)
    void refreshDashPayUsernames(walletId)
    void refreshIdentities(walletId)
    return result
  }

  return (
    <SignedActionModal<MarketplaceTradeResultDto>
      open={open}
      onClose={onClose}
      title={MARKETPLACE_COPY.transferTitle}
      edit={{
        content: editContent,
        continueLabel: MARKETPLACE_COPY.review,
        canContinue: isValidRecipient,
      }}
      summary={summary}
      confirmLabel={MARKETPLACE_COPY.confirmTransfer}
      confirmDisabled={!isValidRecipient}
      pendingLabel={MARKETPLACE_COPY.transferPending}
      run={run}
      onDone={(result) => onUpdated(result.name)}
      renderDone={(result) => ({
        headline: MARKETPLACE_COPY.transferDone,
        note: result.name.fullName,
        hash: {
          value: result.stHash,
          label: MARKETPLACE_COPY.hashLabel,
          explorerUrl: network ? platformTransactionUrl(result.stHash, network) : null,
        },
      })}
    />
  )
}
