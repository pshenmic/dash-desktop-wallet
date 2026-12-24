import type { MyProposalStatus, Network, VoteOutcome } from '@renderer/api/types'
import { ProposalSegment, ProposalSort, ProposalStatus } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { VoteOutcomeOption, VoteOutcomeOptionStyle } from '@renderer/types/GovernanceProposals'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import { ICON_CHIP } from './surfaces'
import { DAY_MS, HOUR_MS } from './timeLeft'

export const PROPOSALS_PAGE_SIZE = 50
export const GOVERNANCE_PROPOSALS_NAMESPACE = 'governance-proposals'
export const GOVERNANCE_TALLY_NAMESPACE = 'governance-tally'
export const GOVERNANCE_CLOCK_NAMESPACE = 'governance-clock'
export const MY_PROPOSALS_NAMESPACE = 'my-proposals'
export const GOVERNANCE_LOAD_ERROR = 'Failed to load governance proposals'
export const GOVERNANCE_TALLY_ERROR = 'Failed to load proposal vote tally'
export const GOVERNANCE_CLOCK_ERROR = 'Failed to load governance clock'
export const MY_PROPOSALS_ERROR = 'Failed to load your proposals'
export const GOVERNANCE_REFRESH_MS = 30_000

export const PROPOSAL_ENDING_SOON_MS: Record<Network, number> = {
  mainnet: 3 * DAY_MS,
  testnet: 2 * HOUR_MS,
}

export const PROPOSAL_TABLE_GRID = 'grid-cols-[minmax(0,1.5fr)_minmax(0,0.9fr)_minmax(0,1fr)_7.5rem_1rem]'
export const PROPOSAL_TABLE_HEADINGS = ['Proposal', 'Amount', 'Window', 'Status'] as const

export const PROPOSAL_STATUS_PILLS = {
  [ProposalStatus.Active]: { tone: StatusPillTone.Success, label: 'Active' },
  [ProposalStatus.Upcoming]: { tone: StatusPillTone.Accent, label: 'Upcoming' },
  [ProposalStatus.Ended]: { tone: StatusPillTone.Inactive, label: 'Ended' },
} as const

export const PROPOSAL_SEGMENT_LABELS: Record<ProposalSegment, string> = {
  [ProposalSegment.Active]: 'Active',
  [ProposalSegment.EndingSoon]: 'Ending soon',
  [ProposalSegment.Upcoming]: 'Upcoming',
  [ProposalSegment.Ended]: 'Ended',
  [ProposalSegment.Mine]: 'My Proposals',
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
} as const

export const PROPOSAL_SEGMENT_EMPTY: Record<ProposalSegment, string> = {
  [ProposalSegment.Active]: 'No active governance proposals',
  [ProposalSegment.EndingSoon]: 'No proposals ending soon',
  [ProposalSegment.Upcoming]: 'No upcoming governance proposals',
  [ProposalSegment.Ended]: 'No ended governance proposals',
  [ProposalSegment.Mine]: 'No created proposals yet',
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

export const MY_PROPOSAL_STATUS_PILLS: Record<MyProposalStatus, { tone: StatusPillTone; label: string }> = {
  waiting_confirmations: { tone: StatusPillTone.Warning, label: 'Confirming' },
  ready_to_submit: { tone: StatusPillTone.Accent, label: 'Ready' },
  submitted: { tone: StatusPillTone.Accent, label: 'Submitted' },
  active: { tone: StatusPillTone.Success, label: 'Active' },
  failed: { tone: StatusPillTone.Danger, label: 'Failed' },
}

export const GOVERNANCE_CLOCK_COPY = {
  nextSuperblock: 'Next Superblock',
  blockPrefix: 'Block',
  votingOpen: 'Voting Open',
  votingClosed: 'Cutoff Passed',
  cutoffLabel: 'Voting cutoff',
  blocksLeft: 'blocks left',
  budgetLabel: 'Superblock Budget',
  committedLabel: 'Committed',
  availableLabel: 'Available',
  passingSuffix: 'passing',
  createButton: 'Create Proposal',
} as const

export const MY_PROPOSALS_COPY = {
  emptyTitle: 'No proposals yet',
  emptyHint: 'Create a proposal to track its 1 DASH collateral and network submission.',
  confirmationsSuffix: 'confirmations',
  proposalHash: 'Proposal Hash',
  collateralTxid: 'Collateral Tx',
  payoutAddress: 'Payout Address',
  submitButton: 'Submit Object',
  submittingButton: 'Submitting…',
  openButton: 'Open',
  dismissButton: 'Dismiss',
  dismissingButton: 'Removing…',
  paymentsSuffix: 'payments',
  onePayment: '1 payment',
  superblockPrefix: 'First SB #',
} as const

export const CREATE_PROPOSAL_COPY = {
  title: 'Create Proposal',
  subtitle: 'Submit a Dash treasury proposal.',
  backLabel: 'Back to DAO',
  steps: ['Details', 'Payments', 'Review'] as const,
  step1Heading: 'Proposal Details',
  step1Subtitle: 'Name and public link.',
  nameLabel: 'Name',
  namePlaceholder: 'my-proposal-2026',
  nameInvalid: '1–40 chars: letters, numbers, - or _',
  urlLabel: 'Proposal URL',
  urlPlaceholder: 'https://...',
  urlInvalid: 'Enter a valid http(s) URL (4–255 chars)',
  step2Heading: 'Payment Schedule',
  step2Subtitle: 'Superblock timing and payout.',
  firstSuperblockLabel: 'First Superblock',
  paymentCountLabel: 'Payments',
  amountLabel: 'Amount per Payment',
  totalLabel: 'Total Requested',
  payoutSourceLabel: 'Payout Address',
  payoutModeNew: 'New wallet address',
  payoutModeExisting: 'Wallet address',
  payoutModeCustom: 'Custom address',
  payoutPlaceholder: 'Dash P2PKH or P2SH address',
  payoutInvalid: 'Enter a valid address for this network',
  amountInvalid: 'Enter an amount above 0',
  cutoffNotice: 'First superblock cutoff is soon. Next cycle selected by default.',
  step3Heading: 'Review & Pay',
  step3Subtitle: 'Confirm collateral burn and submit.',
  reviewName: 'Name',
  reviewUrl: 'URL',
  reviewSchedule: 'Schedule',
  reviewPayout: 'Payout Address',
  reviewHash: 'Proposal Hash',
  reviewCollateral: 'Collateral Burn',
  reviewNetworkFee: 'Network Fee',
  reviewTotal: 'Total Due',
  burnWarningTitle: '1 DASH non-refundable burn',
  burnWarningBody: 'Collateral cannot be recovered if the proposal is rejected or expires.',
  passwordLabel: 'Wallet Password',
  submitLabel: 'Pay 1 DASH & Create',
  submittingLabel: 'Broadcasting…',
  previewLoading: 'Estimating fee…',
  doneTitle: 'Proposal Created',
  doneSubtitle: 'Collateral broadcast. Object submits once confirmed.',
  viewMineButton: 'View My Proposals',
  createAnotherButton: 'Back to DAO',
  noWalletAddress: 'No wallet address available',
} as const

export const CREATE_PROPOSAL_PAYMENTS_MAX = 12
export const CREATE_PROPOSAL_NAME_MAX_LEN = 40
export const CREATE_PROPOSAL_URL_MAX_LEN = 255
export const PROPOSAL_COLLATERAL_FEE_DUFFS = 100_000_000n

export const CREATE_PROPOSAL_INPUT_CLASS =
  'w-full rounded-[.875rem] border border-dash-primary-dark-blue/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.04] px-3.5 py-2.5 text-sm font-medium dash-text-default placeholder:text-dash-primary-dark-blue/35 dark:placeholder:text-white/35 outline-none focus:border-dash-brand dark:focus:border-dash-mint transition-colors'
export const CREATE_PROPOSAL_INPUT_ERROR_CLASS =
  'border-red-500/60 focus:border-red-500 dark:border-red-400/60 dark:focus:border-red-400'
export const CREATE_PROPOSAL_LABEL_CLASS =
  'text-xs font-semibold text-dash-primary-dark-blue/70 dark:text-white/70'
export const CREATE_PROPOSAL_FIELD_ERROR_CLASS =
  'text-[0.6875rem] font-medium text-red-600 dark:text-red-400'
export const PROPOSAL_CARD_CLASS =
  'flex flex-col gap-3 rounded-[1rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block p-4'
export const PROPOSAL_SPEC_ROW_CLASS =
  'flex items-start justify-between gap-4'
export const PROPOSAL_DIVIDER_CLASS =
  'h-px w-full bg-dash-primary-dark-blue/10 dark:bg-white/10'
export const PROPOSAL_PROGRESS_TRACK_CLASS =
  'h-2 w-full overflow-hidden rounded-full bg-dash-primary-dark-blue/10 dark:bg-white/10'
export const PROPOSAL_PROGRESS_FILL_BRAND_CLASS =
  'h-full rounded-full bg-dash-brand dark:bg-dash-mint transition-all duration-300'
export const PROPOSAL_PROGRESS_FILL_GREEN_CLASS =
  'h-full rounded-full bg-dash-green transition-all duration-300'
