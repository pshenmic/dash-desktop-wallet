import { useState } from 'react'
import { API } from '@renderer/api'
import { Button, HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  CREATE_PROPOSAL_COPY,
  MY_PROPOSAL_STATUS_PILLS,
  MY_PROPOSALS_COPY,
  PROPOSAL_CARD_CLASS,
  PROPOSAL_DIVIDER_CLASS,
  PROPOSAL_PROGRESS_FILL_BRAND_CLASS,
  PROPOSAL_PROGRESS_TRACK_CLASS,
  PROPOSAL_SPEC_ROW_CLASS,
} from '@renderer/constants/governanceProposals'
import { AlertTone } from '@renderer/enums/AlertTone'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { refreshMyProposals } from '@renderer/hooks/useGovernanceProposals'
import type { MyProposalsListProps } from '@renderer/types/GovernanceProposals'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'

export default function MyProposalsList({
  walletId,
  proposals,
  loading,
  err,
  onRetry,
  onOpenProposal,
  onCreateProposal,
}: MyProposalsListProps): React.JSX.Element {
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [dismissingId, setDismissingId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const handleSubmit = async (id: string): Promise<void> => {
    setSubmittingId(id)
    setActionError(null)
    try {
      await API.submitProposalObject(walletId, id)
      await refreshMyProposals(walletId)
    } catch (error) {
      setActionError(getErrorMessage(error))
    } finally {
      setSubmittingId(null)
    }
  }

  const handleDismiss = async (id: string): Promise<void> => {
    setDismissingId(id)
    setActionError(null)
    try {
      await API.dismissMyProposal(walletId, id)
      await refreshMyProposals(walletId)
    } catch (error) {
      setActionError(getErrorMessage(error))
    } finally {
      setDismissingId(null)
    }
  }

  if (err != null && proposals.length === 0 && !loading) {
    return <NoResults tone={NoResultsTone.Error} noResults={err} action={<RetryButton onRetry={onRetry} />} />
  }

  if (loading && proposals.length === 0) {
    return <ListSkeleton rows={2} rowClassName={'h-[8.5rem] rounded-[1rem]'} />
  }

  if (proposals.length === 0) {
    return (
      <NoResults
        noResults={MY_PROPOSALS_COPY.emptyTitle}
        action={(
          <Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={onCreateProposal}>
            {CREATE_PROPOSAL_COPY.title}
          </Button>
        )}
      />
    )
  }

  return (
    <div className={'flex flex-col gap-3'}>
      {actionError != null && (
        <Alert tone={AlertTone.Warning} icon={<InfoCircleIcon size={14} />} title={actionError} />
      )}
      {proposals.map(proposal => {
        const pill = MY_PROPOSAL_STATUS_PILLS[proposal.status]
        const totalDuffs = proposal.paymentAmountDuffs * BigInt(proposal.paymentCount)
        const confirmPct = Math.min(100, Math.round((proposal.confirmations / Math.max(1, proposal.requiredConfirmations)) * 100))
        const isSubmitting = submittingId === proposal.id
        const isDismissing = dismissingId === proposal.id
        const scheduleLabel = proposal.paymentCount === 1
          ? MY_PROPOSALS_COPY.onePayment
          : `${proposal.paymentCount} ${MY_PROPOSALS_COPY.paymentsSuffix}`

        return (
          <div key={proposal.id} className={PROPOSAL_CARD_CLASS}>
            <div className={'flex flex-wrap items-start justify-between gap-3'}>
              <div className={'flex flex-col gap-1 min-w-0'}>
                <div className={'flex flex-wrap items-center gap-2'}>
                  <Text size={16} weight={'extrabold'} color={'brand'}>{proposal.name}</Text>
                  <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
                </div>
                <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
                  {`${davToDash(totalDuffs)} ${DASH_UNIT} · ${scheduleLabel} · ${MY_PROPOSALS_COPY.superblockPrefix}${proposal.firstSuperblockHeight.toLocaleString('en-US')}`}
                </Text>
              </div>
              <div className={'flex flex-wrap items-center gap-2'}>
                {proposal.status === 'ready_to_submit' && (
                  <Button
                    type={'button'}
                    size={'compact'}
                    colorScheme={'primary'}
                    disabled={isSubmitting || isDismissing}
                    onClick={() => { void handleSubmit(proposal.id) }}
                  >
                    {isSubmitting ? MY_PROPOSALS_COPY.submittingButton : MY_PROPOSALS_COPY.submitButton}
                  </Button>
                )}
                {proposal.status === 'active' && (
                  <Button
                    type={'button'}
                    size={'compact'}
                    colorScheme={'primary-light'}
                    onClick={() => onOpenProposal(proposal.proposalHash)}
                  >
                    {MY_PROPOSALS_COPY.openButton}
                  </Button>
                )}
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary-light'}
                  disabled={isSubmitting || isDismissing}
                  onClick={() => { void handleDismiss(proposal.id) }}
                >
                  {isDismissing ? MY_PROPOSALS_COPY.dismissingButton : MY_PROPOSALS_COPY.dismissButton}
                </Button>
              </div>
            </div>

            {(proposal.status === 'waiting_confirmations' || proposal.status === 'ready_to_submit') && (
              <div className={'flex flex-col gap-1.5'}>
                <div className={'flex items-center justify-between gap-2'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                    {`${proposal.confirmations} / ${proposal.requiredConfirmations} ${MY_PROPOSALS_COPY.confirmationsSuffix}`}
                  </Text>
                  <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                    {`${confirmPct}%`}
                  </Text>
                </div>
                <div className={PROPOSAL_PROGRESS_TRACK_CLASS}>
                  <div className={PROPOSAL_PROGRESS_FILL_BRAND_CLASS} style={{ width: `${confirmPct}%` }} />
                </div>
              </div>
            )}

            <div className={PROPOSAL_DIVIDER_CLASS} />

            <div className={'flex flex-col gap-2'}>
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                  {MY_PROPOSALS_COPY.proposalHash}
                </Text>
                <div className={'flex min-w-0 items-center gap-1.5'}>
                  <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                    {proposal.proposalHash}
                  </HighlightedIdentifier>
                  <CopyButton text={proposal.proposalHash} className={'shrink-0'} />
                </div>
              </div>
              {proposal.collateralTxid != null && (
                <div className={PROPOSAL_SPEC_ROW_CLASS}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                    {MY_PROPOSALS_COPY.collateralTxid}
                  </Text>
                  <div className={'flex min-w-0 items-center gap-1.5'}>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                      {proposal.collateralTxid}
                    </HighlightedIdentifier>
                    <CopyButton text={proposal.collateralTxid} className={'shrink-0'} />
                  </div>
                </div>
              )}
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                  {MY_PROPOSALS_COPY.payoutAddress}
                </Text>
                <div className={'flex min-w-0 items-center gap-1.5'}>
                  <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                    {proposal.paymentAddress}
                  </HighlightedIdentifier>
                  <CopyButton text={proposal.paymentAddress} className={'shrink-0'} />
                </div>
              </div>
            </div>

            {proposal.error != null && (
              <Alert tone={AlertTone.Warning} icon={<InfoCircleIcon size={14} />} title={proposal.error} />
            )}
          </div>
        )
      })}
    </div>
  )
}
