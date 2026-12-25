import { DocumentIcon, HighlightedIdentifier } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import {
  DAO_ROW_ICON_CIRCLE_CLASS,
  DAO_ROW_IDENTIFIER_CLASS,
  DAO_ROW_PILL_BASE_CLASS,
} from '@renderer/constants/dao'
import {
  PROPOSAL_COPY_BUTTON_CLASS,
  PROPOSAL_STATUS_PILL_CLASSES,
  PROPOSAL_STATUS_PILLS,
  PROPOSALS_TAB_COPY,
} from '@renderer/constants/governanceProposals'
import { LIST_ROW_CLASS } from '@renderer/constants/listToolbar'
import { ProposalStatus } from '@renderer/enums/Masternodes'
import type { ContextMenuItem } from '@renderer/types/ContextMenu'
import type { ProposalTableRowProps } from '@renderer/types/GovernanceProposals'
import { formatTimestamp } from '@renderer/utils/date'
import {
  isProposalEndingSoon,
  proposalEndMs,
  proposalStartMs,
  proposalStatus,
  safeExternalProposalUrl,
} from '@renderer/utils/governanceProposals'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import { formatTimeLeft } from '@renderer/utils/timeLeft'

export default function ProposalTableRow({ proposal, now, network, onOpen }: ProposalTableRowProps): React.JSX.Element {
  const status = proposalStatus(proposal, now)
  const pill = PROPOSAL_STATUS_PILLS[status]
  const endingSoon = isProposalEndingSoon(proposal, now, network)
  const pillClass = endingSoon ? PROPOSAL_STATUS_PILL_CLASSES.endingSoon : PROPOSAL_STATUS_PILL_CLASSES[status]
  const startMs = proposalStartMs(proposal)
  const endMs = proposalEndMs(proposal)
  const safeUrl = safeExternalProposalUrl(proposal.url)

  const menuItems: ContextMenuItem[] = [
    {
      id: 'open',
      label: PROPOSALS_TAB_COPY.open,
      icon: <ExternalLinkIcon size={10} color={'currentColor'} />,
      onSelect: () => onOpen(proposal.hash),
    },
    {
      id: 'copy',
      label: PROPOSALS_TAB_COPY.copyHash,
      icon: <CopyIcon2 size={10} color={'currentColor'} />,
      onSelect: () => { void navigator.clipboard.writeText(proposal.hash) },
    },
  ]

  if (safeUrl != null) {
    menuItems.push({
      id: 'url',
      label: PROPOSALS_TAB_COPY.openUrl,
      icon: <WebIcon size={10} color={'currentColor'} />,
      onSelect: () => { window.open(safeUrl, '_blank', 'noopener,noreferrer') },
    })
  }

  let windowLabel: string
  if (status === ProposalStatus.Active) {
    windowLabel = `${PROPOSALS_TAB_COPY.endsIn} ${formatTimeLeft(endMs, now)}`
  } else if (status === ProposalStatus.Upcoming) {
    windowLabel = `${PROPOSALS_TAB_COPY.startsIn} ${formatTimeLeft(startMs, now)}`
  } else {
    windowLabel = formatTimestamp(new Date(endMs))
  }

  return (
    <ContextMenu title={PROPOSALS_TAB_COPY.menuTitle} items={menuItems}>
      <div className={`relative flex cursor-pointer items-center justify-between gap-3 ${LIST_ROW_CLASS}`}>
        <button
          type={'button'}
          onClick={() => onOpen(proposal.hash)}
          aria-label={`${PROPOSALS_TAB_COPY.open} ${proposal.name}`}
          className={'absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex min-w-0 flex-1 items-center gap-2'}>
          <span aria-hidden={'true'} className={DAO_ROW_ICON_CIRCLE_CLASS}>
            <DocumentIcon size={15} color={'currentColor'} />
          </span>

          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
              <span className={'min-w-0 truncate text-xs font-extrabold leading-[1.2] dash-text-default'}>
                {proposal.name}
              </span>
              <span className={`${DAO_ROW_PILL_BASE_CLASS} ${pillClass}`}>
                {status === ProposalStatus.Active && !endingSoon && (
                  <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />
                )}
                <span>{endingSoon ? PROPOSALS_TAB_COPY.endingSoon : pill.label}</span>
              </span>
              <span className={'shrink-0 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap tabular-nums text-dash-primary-dark-blue/64 dark:text-white/48'}>
                {windowLabel}
              </span>
            </div>

            <div className={'flex min-w-0 items-center gap-1.5'}>
              <HighlightedIdentifier className={DAO_ROW_IDENTIFIER_CLASS}>
                {proposal.hash}
              </HighlightedIdentifier>
              <span className={'pointer-events-auto relative z-10 inline-flex shrink-0'}>
                <CopyButton
                  text={proposal.hash}
                  label={PROPOSALS_TAB_COPY.copyHash}
                  className={PROPOSAL_COPY_BUTTON_CLASS}
                />
              </span>
            </div>
          </div>
        </div>

        <div className={'pointer-events-none flex shrink-0 items-center justify-end'}>
          <span className={'text-sm font-extrabold leading-[1.2] whitespace-nowrap tabular-nums dash-text-default'}>
            {formatStakeDashLabel(proposal.paymentDuffs)}
          </span>
        </div>
      </div>
    </ContextMenu>
  )
}
