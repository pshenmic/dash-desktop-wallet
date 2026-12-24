import { useEffect, useState } from 'react'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { CheckIcon, ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import { WALLETCONNECT_COPY } from '@renderer/constants/walletConnect'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { WalletConnectProposalModalProps } from '@renderer/types/WalletConnect'
import {
  chainDisplayName,
  methodDisplayName,
  peerInitial,
  rejectIsPrimary,
  verifyBadgeMeta,
} from '@renderer/utils/walletConnect'

export default function WalletConnectProposalModal({
  open,
  proposal,
  identities,
  busy,
  error,
  onApprove,
  onReject,
  onClose,
}: WalletConnectProposalModalProps): React.JSX.Element {
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  useEffect(() => {
    setSelectedIds(identities.map(item => item.identifier))
  }, [proposal.handle, identities])

  const badge = verifyBadgeMeta(proposal.verifyStatus)
  const safePrimary = rejectIsPrimary(proposal.verifyStatus)

  const toggleIdentity = (identifier: string): void => {
    setSelectedIds(prev => (
      prev.includes(identifier)
        ? prev.filter(item => item !== identifier)
        : [...prev, identifier]
    ))
  }

  const warningAlert = proposal.verifyStatus === 'unverified'
    ? (
      <Alert
        tone={AlertTone.Warning}
        icon={<ExclamationIcon size={16} color={'currentColor'} />}
        title={WALLETCONNECT_COPY.unverifiedTitle}
        description={WALLETCONNECT_COPY.unverifiedBody}
      />
    )
    : (proposal.verifyStatus === 'domainMismatch' || proposal.verifyStatus === 'scam')
      ? (
        <Alert
          tone={AlertTone.Error}
          icon={<ExclamationIcon size={16} color={'currentColor'} />}
          title={proposal.verifyStatus === 'scam' ? WALLETCONNECT_COPY.scamTitle : WALLETCONNECT_COPY.domainMismatchTitle}
          description={proposal.verifyStatus === 'scam' ? WALLETCONNECT_COPY.scamBody : WALLETCONNECT_COPY.domainMismatchBody}
        />
      )
      : null

  const rejectButton = (
    <Button
      type={'button'}
      colorScheme={safePrimary ? 'primary' : 'primary-light'}
      disabled={busy !== null}
      onClick={onReject}
      className={'flex-1 rounded-xl'}
    >
      {busy === 'reject' ? WALLETCONNECT_COPY.rejectingButton : WALLETCONNECT_COPY.rejectButton}
    </Button>
  )

  const approveButton = (
    <Button
      type={'button'}
      colorScheme={safePrimary ? 'primary-light' : 'primary'}
      disabled={busy !== null}
      onClick={() => onApprove(selectedIds)}
      className={'flex-1 rounded-xl'}
    >
      {busy === 'approve' ? WALLETCONNECT_COPY.approvingButton : WALLETCONNECT_COPY.approveButton}
    </Button>
  )

  return (
    <Modal
      open={open}
      onClose={busy === null ? onClose : () => {}}
      title={WALLETCONNECT_COPY.proposalTitle}
      size={ModalSize.Md}
    >
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-base font-extrabold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
            {peerInitial(proposal.proposer.metadata.name)}
          </span>
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            <Text reset size={16} weight={'extrabold'} color={'brand'}>
              {proposal.proposer.metadata.name}
            </Text>
            {proposal.proposer.metadata.url && (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
                {proposal.proposer.metadata.url}
              </Text>
            )}
          </div>
          <CustomBadge variant={badge.variant} text={badge.label} />
        </div>

        {warningAlert}

        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          <div className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>
              {WALLETCONNECT_COPY.chainsLabel}
            </Text>
            <div className={'flex flex-wrap gap-1.5'}>
              {proposal.chains.map(chain => (
                <CustomBadge key={chain} variant={'accent'} text={chainDisplayName(chain)} />
              ))}
            </div>
          </div>

          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

          <div className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>
              {WALLETCONNECT_COPY.methodsLabel}
            </Text>
            {proposal.methods.length === 0 ? (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WALLETCONNECT_COPY.noMethodsLabel}
              </Text>
            ) : (
              <div className={'flex flex-wrap gap-1.5'}>
                {proposal.methods.map(method => (
                  <CustomBadge key={method} variant={'default'} text={methodDisplayName(method)} />
                ))}
              </div>
            )}
          </div>

          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

          <div className={'flex flex-col gap-2'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>
              {WALLETCONNECT_COPY.identitiesLabel}
            </Text>
            {identities.length === 0 ? (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {WALLETCONNECT_COPY.noIdentitiesHint}
              </Text>
            ) : (
              <div className={'flex flex-col gap-1.5'}>
                {identities.map(item => {
                  const active = selectedIds.includes(item.identifier)
                  return (
                    <button
                      key={item.identifier}
                      type={'button'}
                      onClick={() => toggleIdentity(item.identifier)}
                      className={`${SURFACE_ROW} flex cursor-pointer items-center gap-3 text-left transition-colors ${active ? 'border-dash-brand/40 dark:border-dash-mint/40' : ''}`}
                    >
                      <span
                        className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                          active
                            ? 'border-dash-brand bg-dash-brand text-white dark:border-dash-mint dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                            : 'border-dash-primary-dark-blue/20 dark:border-white/25'
                        }`}
                      >
                        {active && <CheckIcon size={10} color={'currentColor'} />}
                      </span>
                      <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                        {item.username && (
                          <Text reset size={12} weight={'bold'} color={'brand'}>
                            {item.username}
                          </Text>
                        )}
                        <HighlightedIdentifier className={'text-xs!'}>
                          {item.identifier}
                        </HighlightedIdentifier>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {error && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={error}
          />
        )}

        <div className={'flex items-center gap-2'}>
          {safePrimary ? (
            <>
              {approveButton}
              {rejectButton}
            </>
          ) : (
            <>
              {rejectButton}
              {approveButton}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
