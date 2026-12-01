import { useState } from 'react'
import {
  Button,
  CloseIcon,
  HighlightedIdentifier,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import ShareBar from '@renderer/components/ui/ShareBar'
import StatusPill from '@renderer/components/ui/StatusPill'
import {
  MASTERNODE_KEY_ROLE_LABELS,
  NODE_CARD_COPY,
  NODE_DETAIL_COPY,
  NODE_SHARES_FORMS,
} from '@renderer/constants/masternodeNodes'
import { PENDING_SHARED_CARD_COPY } from '@renderer/constants/sharedRegistration'
import { CHIP_ACTION } from '@renderer/constants/surfaces'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { MasternodeShareSummary } from '@renderer/types/MasternodeNodes'
import type { PendingSharedRegistrationCardProps } from '@renderer/types/SharedRegistration'
import {
  formatOwnedShareStake,
  formatServiceAddress,
  masternodeChainBadge,
  roleDotToneClass,
  rolePillToneClass,
  shareRatio,
  sharedOwnershipBadgeText,
} from '@renderer/utils/masternodeNodes'
import { formatConsentSignaturesForCopy } from '@renderer/utils/sharedRegistration'
import MasternodeTypeIcon from '../nodes/MasternodeTypeIcon'

function primaryOwnedOwnerAddress(entry: PendingSharedRegistrationCardProps['entry']): string | null {
  for (const idx of entry.ownedShareIndices) {
    const address = entry.shares[idx]?.ownerAddress
    if (address) return address
  }
  return null
}

function pendingCardTitle(
  entry: PendingSharedRegistrationCardProps['entry'],
  labelsByAddress?: ReadonlyMap<string, string>,
): string {
  if (labelsByAddress != null && labelsByAddress.size > 0) {
    for (const idx of entry.ownedShareIndices) {
      const address = entry.shares[idx]?.ownerAddress
      const label = address != null ? labelsByAddress.get(address)?.trim() ?? '' : ''
      if (label !== '') return label
    }
  }
  return entry.nodeType === 'Evo'
    ? PENDING_SHARED_CARD_COPY.defaultEvoTitle
    : PENDING_SHARED_CARD_COPY.defaultRegularTitle
}

export default function PendingSharedRegistrationCard({
  entry,
  labelsByAddress,
  walletAddresses,
  onContinueSigning,
  onDismiss,
}: PendingSharedRegistrationCardProps): React.JSX.Element {
  const [confirmDismiss, setConfirmDismiss] = useState(false)
  const [copiedPayload, setCopiedPayload] = useState(false)

  const chainBadge = masternodeChainBadge(entry.nodeType)
  const ratio = shareRatio(entry.ownedDuffs, entry.collateralDuffs)
  const summary: MasternodeShareSummary = {
    totalDuffs: entry.collateralDuffs,
    ownedDuffs: entry.ownedDuffs,
    ownedCount: entry.ownedShareIndices.length,
    totalCount: entry.shares.length,
    ownedRatio: ratio,
  }
  const title = pendingCardTitle(entry, labelsByAddress)
  const ownedAddress = primaryOwnedOwnerAddress(entry)
  const ownerOrigin = ownedAddress != null && (walletAddresses?.has(ownedAddress) ?? false) ? 'wallet' : 'imported'
  const serviceLabel = formatServiceAddress(entry.serviceAddress)
  const hasAssignedService = serviceLabel !== NODE_DETAIL_COPY.unassignedService
  const isConsentStage = entry.stage === 'consent_signed'
  const statusLabel = isConsentStage
    ? PENDING_SHARED_CARD_COPY.consentSignedStatus
    : PENDING_SHARED_CARD_COPY.fundingSignedStatus

  const consentCopyValue = entry.consentSignatures != null && entry.consentSignatures.length > 0
    ? formatConsentSignaturesForCopy(entry.consentSignatures)
    : null
  const fundingCopyValue = entry.signedFundingHex ?? null

  const copyPayload = (value: string): void => {
    void navigator.clipboard.writeText(value)
    setCopiedPayload(true)
    setTimeout(() => setCopiedPayload(false), 1500)
  }

  return (
    <div className={'flex flex-col justify-between gap-3 rounded-[.9375rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block-5 p-4'}>
      <div className={'flex items-start justify-between gap-3'}>
        <div className={'flex min-w-0 flex-1 items-start gap-3'}>
          <MasternodeTypeIcon type={entry.nodeType} size={'md'} />
          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <Text reset size={14} weight={'extrabold'} color={'brand'} className={'truncate'}>
              {title}
            </Text>
            <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
              <CustomBadge text={chainBadge.text} size={'s'} className={`w-11 shrink-0 ${chainBadge.className}`} />
              <CustomBadge
                variant={'accent'}
                size={'xs'}
                text={sharedOwnershipBadgeText(summary)}
                className={'shrink-0'}
              />
            </div>
          </div>
        </div>
        <div className={'flex shrink-0 items-center gap-1.5'}>
          {confirmDismiss ? (
            <div className={'flex items-center gap-1'}>
              <button
                type={'button'}
                onClick={() => onDismiss(entry.consentHash)}
                className={`${CHIP_ACTION} text-dash-red!`}
              >
                {PENDING_SHARED_CARD_COPY.confirmDismissLabel}
              </button>
              <button
                type={'button'}
                onClick={() => setConfirmDismiss(false)}
                className={CHIP_ACTION}
              >
                {PENDING_SHARED_CARD_COPY.cancelDismissLabel}
              </button>
            </div>
          ) : (
            <>
              <StatusPill tone={isConsentStage ? StatusPillTone.Warning : StatusPillTone.Accent}>
                {statusLabel}
              </StatusPill>
              <button
                type={'button'}
                onClick={() => setConfirmDismiss(true)}
                aria-label={PENDING_SHARED_CARD_COPY.dismissButton}
                title={PENDING_SHARED_CARD_COPY.dismissButton}
                className={'rounded-md p-1 opacity-50 transition-opacity hover:opacity-100 cursor-pointer'}
              >
                <CloseIcon size={12} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className={'flex min-w-0 flex-col gap-1'}>
        <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'tracking-wider'}>
          {PENDING_SHARED_CARD_COPY.consentHashLabel}
        </Text>
        <div className={'flex min-w-0 items-start gap-1.5'}>
          <HighlightedIdentifier className={'min-w-0 flex-1 font-mono text-xs! leading-[1.15rem]! break-all font-medium!'}>
            {entry.consentHash}
          </HighlightedIdentifier>
          <CopyButton text={entry.consentHash} className={'shrink-0'} />
        </div>
      </div>

      <div className={'flex flex-col gap-1.5'}>
        {ownedAddress != null && (
          <div className={'flex items-start justify-between gap-3'}>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'mt-0.5 shrink-0 tracking-wider'}>
              {MASTERNODE_KEY_ROLE_LABELS.owner}
            </Text>
            <div className={'flex min-w-0 flex-1 items-start justify-end gap-1.5'}>
              <HighlightedIdentifier className={'min-w-0 font-mono text-xs! leading-[1.15rem]! break-all text-right'}>
                {ownedAddress}
              </HighlightedIdentifier>
              <CopyButton text={ownedAddress} className={'shrink-0 mt-0.5'} />
            </div>
          </div>
        )}
        <div className={'flex items-baseline justify-between gap-3'}>
          <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'shrink-0 tracking-wider'}>
            {NODE_CARD_COPY.serviceLabel}
          </Text>
          <div className={'flex min-w-0 items-center justify-end gap-1.5'}>
            <Text reset size={12} weight={'medium'} color={'brand'} className={'tabular-nums text-right break-all'}>
              {serviceLabel}
            </Text>
            {hasAssignedService && <CopyButton text={serviceLabel} className={'shrink-0'} />}
          </div>
        </div>
        <div className={'flex items-start justify-between gap-3'}>
          <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'mt-0.5 shrink-0 tracking-wider'}>
            {NODE_CARD_COPY.payoutLabel}
          </Text>
          <Text reset size={12} weight={'medium'} color={'brand'} opacity={80} className={'text-right'}>
            {PENDING_SHARED_CARD_COPY.sharedPayoutValue}
          </Text>
        </div>
      </div>

      <div className={'rounded-[.75rem] border border-dash-primary-dark-blue/[0.07] dark:border-white/[0.08] bg-dash-primary-dark-blue/[0.025] dark:bg-white/[0.03] px-3 py-2.5'}>
        <div className={'flex flex-col gap-2'}>
          <div className={'flex min-w-0 items-baseline justify-between gap-2'}>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} transform={'uppercase'} className={'shrink-0 tracking-wider'}>
              {NODE_CARD_COPY.yourStakeLabel}
            </Text>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 tabular-nums'}>
              {`${summary.ownedCount}/${summary.totalCount} ${summary.totalCount === 1 ? NODE_SHARES_FORMS.one : NODE_SHARES_FORMS.other}`}
            </Text>
          </div>
          <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate tabular-nums'}>
            {formatOwnedShareStake(summary)}
          </Text>
          <ShareBar share={ratio} />
          <Text reset size={10} weight={'medium'} color={'brand'} opacity={60} className={'leading-[135%]'}>
            {isConsentStage
              ? PENDING_SHARED_CARD_COPY.awaitingFundingHint
              : `${PENDING_SHARED_CARD_COPY.awaitingBroadcastHint}${entry.signedInputs.length > 0 ? ` (${PENDING_SHARED_CARD_COPY.signedInputsPrefix}${entry.signedInputs.map(idx => `#${idx}`).join(', ')})` : ''}`}
          </Text>
        </div>
      </div>

      <div className={'flex flex-wrap items-center justify-between gap-2'}>
        <div className={'flex min-w-0 flex-wrap items-center gap-1.5'} aria-label={NODE_CARD_COPY.rolesLabel}>
          {entry.ownedShareIndices.length > 0 && (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${rolePillToneClass(ownerOrigin)}`}>
              <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${roleDotToneClass(ownerOrigin)}`} />
              <Text reset size={10} weight={'medium'} className={'whitespace-nowrap text-inherit!'}>
                {MASTERNODE_KEY_ROLE_LABELS.owner}
              </Text>
            </span>
          )}
        </div>

        <div className={'flex flex-wrap items-center gap-1.5'}>
          {isConsentStage ? (
            <>
              {consentCopyValue != null && (
                <button
                  type={'button'}
                  onClick={() => copyPayload(consentCopyValue)}
                  className={CHIP_ACTION}
                >
                  {copiedPayload ? PENDING_SHARED_CARD_COPY.copiedSignatureButton : PENDING_SHARED_CARD_COPY.copySignatureButton}
                </button>
              )}
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary'}
                onClick={() => onContinueSigning(SharedRegistrationStage.Funding)}
                className={'shrink-0 rounded-[.75rem]'}
              >
                {PENDING_SHARED_CARD_COPY.continueSigningButton}
              </Button>
            </>
          ) : (
            <>
              <button
                type={'button'}
                onClick={() => onContinueSigning(SharedRegistrationStage.Funding)}
                className={CHIP_ACTION}
              >
                {PENDING_SHARED_CARD_COPY.updateFundingButton}
              </button>
              {fundingCopyValue != null ? (
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'lightBlue-mint'}
                  onClick={() => copyPayload(fundingCopyValue)}
                  className={'shrink-0 rounded-[.75rem]'}
                >
                  {copiedPayload ? PENDING_SHARED_CARD_COPY.copiedSignatureButton : PENDING_SHARED_CARD_COPY.copySignedHexButton}
                </Button>
              ) : (
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'lightBlue-mint'}
                  onClick={() => onContinueSigning(SharedRegistrationStage.Funding)}
                  className={'shrink-0 rounded-[.75rem]'}
                >
                  {PENDING_SHARED_CARD_COPY.continueSigningButton}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
