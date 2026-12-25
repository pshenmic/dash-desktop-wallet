import { ChevronIcon, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  PROPOSAL_COPY_BUTTON_CLASS,
  PROPOSAL_STATUS_PILLS,
  PROPOSALS_TAB_COPY,
} from '@renderer/constants/governanceProposals'
import { LIST_ROW_CLASS } from '@renderer/constants/listToolbar'
import { CONTEST_ROW_CHEVRON_CLASS } from '@renderer/constants/nameContests'
import { ProposalStatus } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { ProposalTableRowProps } from '@renderer/types/GovernanceProposals'
import type { ContextMenuItem } from '@renderer/types/ContextMenu'
import { davToDash } from '@renderer/utils/balance'
import { formatTimestamp } from '@renderer/utils/date'
import {
  isProposalEndingSoon,
  proposalEndMs,
  proposalStartMs,
  proposalStatus,
  safeExternalProposalUrl,
} from '@renderer/utils/governanceProposals'
import { formatTimeLeft } from '@renderer/utils/timeLeft'

export default function ProposalTableRow({ proposal, now, network, onOpen }: ProposalTableRowProps): React.JSX.Element {
  const status = proposalStatus(proposal, now)
  const pill = PROPOSAL_STATUS_PILLS[status]
  const endingSoon = isProposalEndingSoon(proposal, now, network)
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
        <div className={'pointer-events-none flex min-w-0 flex-1 flex-col gap-1'}>
          <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
            <Text size={14} weight={'medium'} color={'brand'} className={'min-w-0 truncate'}>{proposal.name}</Text>
            <StatusPill tone={endingSoon ? StatusPillTone.Warning : pill.tone}>
              {endingSoon ? formatTimeLeft(endMs, now) : pill.label}
            </StatusPill>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 whitespace-nowrap tabular-nums'}>
              {windowLabel}
            </Text>
          </div>
          <div className={'flex min-w-0 items-center gap-1.5'}>
            <HighlightedIdentifier className={'min-w-0 text-[.625rem]! leading-3.5! [&>div]:leading-3.5! font-medium! break-all text-dash-primary-dark-blue/70 dark:text-white/70'}>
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
        <div className={'pointer-events-none flex shrink-0 items-center gap-3'}>
          <Text size={14} weight={'bold'} color={'brand'} className={'whitespace-nowrap tabular-nums'}>
            {`${davToDash(proposal.paymentDuffs)} ${DASH_UNIT}`}
          </Text>
          <ChevronIcon size={12} color={'currentColor'} className={CONTEST_ROW_CHEVRON_CLASS} />
        </div>
      </div>
    </ContextMenu>
  )
}
