import type { Network, VoteOutcome } from '@renderer/api/types'
import { ProposalSegment, ProposalSort, ProposalStatus } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { VoteOutcomeOption, VoteOutcomeOptionStyle } from '@renderer/types/GovernanceProposals'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { ICON_CHIP } from './surfaces'
import { DAY_MS, HOUR_MS } from './timeLeft'

export const PROPOSALS_PAGE_SIZE = 50
export const GOVERNANCE_PROPOSALS_NAMESPACE = 'governance-proposals'
export const GOVERNANCE_TALLY_NAMESPACE = 'governance-tally'
export const GOVERNANCE_LOAD_ERROR = 'Failed to load governance proposals'
export const GOVERNANCE_TALLY_ERROR = 'Failed to load proposal vote tally'
export const GOVERNANCE_REFRESH_MS = 30_000

export const PROPOSAL_ENDING_SOON_MS: Record<Network, number> = {
  mainnet: 3 * DAY_MS,
  testnet: 2 * HOUR_MS,
}

export const PROPOSAL_COPY_BUTTON_CLASS = 'size-4! rounded-full! bg-dash-primary-dark-blue/6! hover:bg-dash-primary-dark-blue/12! dark:bg-white/8! dark:hover:bg-white/14!'

export const PROPOSAL_STATUS_PILLS = {
  [ProposalStatus.Active]: { tone: StatusPillTone.Success, label: 'Active' },
  [ProposalStatus.Upcoming]: { tone: StatusPillTone.Accent, label: 'Upcoming' },
  [ProposalStatus.Ended]: { tone: StatusPillTone.Inactive, label: 'Ended' },
} as const

export const PROPOSAL_STATUS_PILL_CLASSES = {
  [ProposalStatus.Active]: 'bg-[#4fc24f]/12 text-[#4fc24f] dark:bg-dash-mint/12 dark:text-dash-mint',
  endingSoon: 'bg-dash-orange/12 text-dash-orange',
  [ProposalStatus.Upcoming]: 'bg-dash-brand/8 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint',
  [ProposalStatus.Ended]: 'bg-dash-primary-dark-blue/8 text-dash-primary-dark-blue/65 dark:bg-white/10 dark:text-white/65',
} as const

export const PROPOSAL_SEGMENT_LABELS: Record<ProposalSegment, string> = {
  [ProposalSegment.Active]: 'Active',
  [ProposalSegment.EndingSoon]: 'Ending soon',
  [ProposalSegment.Upcoming]: 'Upcoming',
  [ProposalSegment.Ended]: 'Ended',
}

export const PROPOSAL_SORT_OPTIONS: SegmentOption<ProposalSort>[] = [
  { value: ProposalSort.EndingSoon, label: 'Ending soonest' },
  { value: ProposalSort.Newest, label: 'Newest first' },
  { value: ProposalSort.HighestAmount, label: 'Highest amount' },
  { value: ProposalSort.Name, label: 'Name A–Z' },
]

export const ENDED_PROPOSAL_SORT_OPTIONS: SegmentOption<ProposalSort>[] = [
  { value: ProposalSort.EndingSoon, label: 'Recently ended' },
  ...PROPOSAL_SORT_OPTIONS.slice(1),
]

export const PROPOSALS_TAB_COPY = {
  description: 'Dash treasury governance proposals and funding votes.',
  searchPlaceholder: 'Search proposal name, hash or address',
  searchLabel: 'Search governance proposals',
  sortLabel: 'Sort proposals',
  segmentsLabel: 'Proposal status',
  noMatch: 'No proposals match',
  clearSearch: 'Clear search',
  menuTitle: 'Proposal',
  open: 'Open',
  copyHash: 'Copy proposal hash',
  openUrl: 'Open proposal URL',
  endsIn: 'Ends in',
  startsIn: 'Starts in',
  ended: 'Ended',
  endingSoon: 'Ending soon',
} as const

export const PROPOSAL_SEGMENT_EMPTY: Record<ProposalSegment, string> = {
  [ProposalSegment.Active]: 'No active governance proposals',
  [ProposalSegment.EndingSoon]: 'No proposals ending soon',
  [ProposalSegment.Upcoming]: 'No upcoming governance proposals',
  [ProposalSegment.Ended]: 'No ended governance proposals',
}

export const PROPOSAL_DETAIL_COPY = {
  fallbackTitle: 'Governance proposal',
  backShort: 'Back',
  unknown: 'This governance proposal is not available',
  endsIn: 'Ends in',
  startsIn: 'Starts in',
  openUrl: 'Proposal URL',
  voteButton: 'Vote on proposal',
  proposalHash: 'Proposal hash',
  collateralHash: 'Collateral hash',
  paymentAddress: 'Payment address',
  paymentAmount: 'Requested amount',
  startDate: 'Start date',
  endDate: 'End date',
  createdAt: 'Created',
  tallyHeading: 'Funding votes',
  tallyLoading: 'Loading vote tally…',
  netScore: 'Net score',
  yes: 'Yes',
  no: 'No',
  abstain: 'Abstain',
} as const

export const VOTE_OUTCOME_CARD_CLASS = 'flex w-full items-center justify-between gap-3 rounded-[.875rem] border px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-dash-mint/40'
export const VOTE_OUTCOME_RADIO_BASE_CLASS = 'flex size-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors'
export const VOTE_OUTCOME_RADIO_UNSELECTED_CLASS = 'border-dash-primary-dark-blue/25 dark:border-white/25'
export const VOTE_OUTCOME_ICON_CHIP_BASE_CLASS = 'flex size-[1.875rem] shrink-0 items-center justify-center rounded-full'

export const VOTE_OUTCOME_STYLES: Record<VoteOutcome, VoteOutcomeOptionStyle> = {
  yes: {
    selectedClass: 'border-dash-green/60 bg-dash-green-15',
    unselectedClass: 'border-dash-primary-dark-blue/10 dark:border-white/10 dash-block hover:border-dash-green/35 hover:bg-dash-green-5',
    radioSelectedClass: 'border-dash-green bg-dash-green/15',
    radioDotClass: 'bg-dash-green',
    iconChipClass: `${VOTE_OUTCOME_ICON_CHIP_BASE_CLASS} bg-dash-green-15 text-dash-green`,
  },
  no: {
    selectedClass: 'border-red-500/55 bg-red-500/12',
    unselectedClass: 'border-dash-primary-dark-blue/10 dark:border-white/10 dash-block hover:border-red-500/30 hover:bg-red-500/[0.05]',
    radioSelectedClass: 'border-red-500 bg-red-500/15',
    radioDotClass: 'bg-red-500',
    iconChipClass: `${VOTE_OUTCOME_ICON_CHIP_BASE_CLASS} bg-red-500/12 text-red-600 dark:text-red-400`,
  },
  abstain: {
    selectedClass: 'border-dash-brand/55 dark:border-dash-mint/55 dash-block-accent-10',
    unselectedClass: 'border-dash-primary-dark-blue/10 dark:border-white/10 dash-block hover:dash-block-accent-5',
    radioSelectedClass: 'border-dash-brand dark:border-dash-mint bg-dash-brand/15 dark:bg-dash-mint/15',
    radioDotClass: 'bg-dash-brand dark:bg-dash-mint',
    iconChipClass: ICON_CHIP,
  },
}

export const VOTE_OUTCOME_OPTIONS: VoteOutcomeOption[] = [
  { value: 'yes', label: 'Yes', hint: 'Approve funding from the Dash treasury' },
  { value: 'no', label: 'No', hint: 'Vote against funding this proposal' },
  { value: 'abstain', label: 'Abstain', hint: 'Record participation without changing net score' },
]

export const VOTE_OUTCOME_LABELS: Record<VoteOutcome, string> = {
  yes: 'Yes',
  no: 'No',
  abstain: 'Abstain',
}

export const VOTE_PROPOSAL_COPY = {
  title: 'Vote on proposal',
  description: 'Cast funding votes with masternodes whose voting keys are stored in this wallet.',
  outcomeLabel: 'Vote outcome',
  nodesLabel: 'Voting masternodes',
  selectAll: 'Select all',
  clearSelection: 'Clear',
  noEligibleNodes: 'This wallet has no active masternodes with a stored voting key and known collateral.',
  weightSuffix: '× weight',
  totalWeightLabel: 'Total voting weight',
  ineligibleSection: 'Unavailable for voting',
  poseBannedReason: 'PoSe banned',
  pendingRegistrationReason: 'Awaiting block confirmation',
  pendingDissolutionReason: 'Awaiting dissolution confirmation',
  missingVotingKeyReason: 'Voting key outside wallet',
  watchOnlyVotingKeyReason: 'Re-import voting key with wallet password to sign',
  missingCollateralReason: 'Collateral pending index',
  review: 'Review vote',
  confirm: 'Sign & relay votes',
  pending: 'Signing and relaying votes…',
  doneHeadline: 'Votes relayed',
  partialHeadline: 'Some votes were not kept by peers',
  proposalLabel: 'Proposal',
  nodesVotedLabel: 'Masternodes voted',
  peersKeptSuffix: 'peers kept vote',
} as const
