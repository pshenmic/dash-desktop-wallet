import type { MasternodeRewardSkipReason, MasternodeWithdrawalStatus } from '@renderer/api/types'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'

export const MASTERNODE_REWARDS_NAMESPACE = 'masternode-rewards'
export const MASTERNODE_WITHDRAWALS_NAMESPACE = 'masternode-withdrawals'
export const MASTERNODE_REWARDS_ERROR = 'Failed to load EvoNode rewards'
export const MASTERNODE_WITHDRAWALS_ERROR = 'Failed to load withdrawal history'
export const MASTERNODE_PROTX_HEX_REGEX = /^[0-9a-fA-F]{64}$/
export const MASTERNODE_WATCH_LABEL_MAX_CHARS = 64

export const MASTERNODE_ENHANCEMENTS_HEADER_COPY = {
  watchButton: 'Watch',
  withdrawAllButton: 'Withdraw All',
  rewardsPillLabel: 'Rewards:',
} as const

export const WATCH_MASTERNODE_COPY = {
  badge: 'Watched',
  removeButton: 'Stop watching',
  removingButton: 'Removing…',
  title: 'Watch ProTxHash',
  description: 'Track any masternode by its 64-character ProTxHash without importing keys.',
  proTxHashLabel: 'ProTxHash',
  proTxHashPlaceholder: '64 hex characters',
  invalidProTxHash: 'Enter a valid 64-character hexadecimal ProTxHash',
  labelField: 'Label (optional)',
  labelPlaceholder: 'e.g. Hosting node #2',
  cancel: 'Cancel',
  submit: 'Watch node',
  submitting: 'Adding…',
} as const

export const REWARDS_CHIP_COPY = {
  prefix: 'Rewards',
} as const

export const REWARD_SKIP_REASON_LABELS: Record<MasternodeRewardSkipReason, string> = {
  not_evonode: 'Not an EvoNode',
  shared: 'Shared node',
  no_identity: 'No identity',
  no_transfer_key: 'No transfer key',
  no_payout_address: 'No payout address',
  below_minimum: 'Below minimum',
  insufficient_for_fee: 'Insufficient for fee',
}

export const WITHDRAWAL_STATUS_PILLS: Record<MasternodeWithdrawalStatus, { tone: StatusPillTone; label: string }> = {
  pending: { tone: StatusPillTone.Warning, label: 'Pending' },
  sent: { tone: StatusPillTone.Success, label: 'Sent' },
  failed: { tone: StatusPillTone.Danger, label: 'Failed' },
}

export const WITHDRAW_ALL_COPY = {
  title: 'Withdraw Rewards',
  singleTitle: 'Withdraw Rewards',
  description: 'Withdraw EvoNode Platform credit rewards to Dash Core.',
  selectAll: 'Select all',
  clearAll: 'Clear',
  nodesLabel: 'EvoNodes',
  emptyEligible: 'No eligible EvoNodes with withdrawable rewards.',
  destinationLabel: 'Destination',
  destinationPayout: 'Node payout',
  destinationCustom: 'Custom address',
  customAddressPlaceholder: 'Dash Core payout address',
  invalidAddress: 'Enter a valid Dash Core address',
  totalLabel: 'Selected total',
  countLabel: 'Nodes',
  feeLabel: 'Est. fee',
  review: 'Review',
  back: 'Back',
  passwordLabel: 'Wallet password',
  passwordPlaceholder: 'Enter wallet password',
  submit: 'Withdraw',
  submitting: 'Withdrawing…',
  doneHeadline: 'Withdrawal batch complete',
  sentLabel: 'Sent',
  failedLabel: 'Failed',
  skippedLabel: 'Skipped',
  totalWithdrawnLabel: 'Withdrawn',
  transitionLabel: 'Transition',
  close: 'Done',
  cancel: 'Cancel',
} as const

export const REWARDS_HISTORY_COPY = {
  title: 'Rewards & Withdrawals',
  balanceLabel: 'Credit balance',
  claimableLabel: 'Claimable',
  feeLabel: 'Est. fee',
  withdrawButton: 'Withdraw',
  emptyHistory: 'No withdrawals recorded yet.',
  destinationLabel: 'To',
  transitionLabel: 'ST Hash',
} as const

export const KEY_ROTATION_COPY = {
  trigger: 'Rotate keys',
  title: 'Rotate Keys',
  description: 'Review current and next ProUpRegTx keys before signing with the owner key.',
  payoutLabel: 'Payout address',
  operatorLabel: 'Operator BLS key',
  votingLabel: 'Voting address',
  keepOption: 'Keep',
  walletOption: 'Wallet',
  externalOption: 'External',
  changedBadge: 'Changed',
  unchangedBadge: 'Same',
  currentColumn: 'Current',
  nextColumn: 'Next',
  walletDerivedLabel: 'New wallet key',
  feeLabel: 'Network fee',
  ownerSignerLabel: 'Signed by',
  poseBanTitle: 'Operator rotation causes PoSe ban',
  poseBanDescription: 'The node stays PoSe-banned until the new operator submits Update service.',
  noChanges: 'No keys changed.',
  reviewButton: 'Review changes',
  previewLoading: 'Preparing preview…',
  confirmButton: 'Sign & rotate',
  pendingLabel: 'Broadcasting ProUpRegTx…',
  doneHeadline: 'Keys rotated',
  txidLabel: 'Transaction ID',
  back: 'Back',
} as const

export const SHARED_MAINTENANCE_COPY = {
  title: 'Shared Maintenance',
  standbyTitle: 'Standby Dissolve',
  standbyDescription: 'Create an offline signed ProDisTx bundle or verify and broadcast an existing file.',
  createButton: 'Create standby',
  creatingLabel: 'Signing standby…',
  downloadButton: 'Save JSON',
  savedLabel: 'Saved standby bundle',
  inspectLabel: 'Verify & Broadcast',
  jsonPlaceholder: 'Paste standby dissolve JSON bundle…',
  verifyButton: 'Verify file',
  verifyingLabel: 'Verifying…',
  validBadge: 'Valid',
  invalidBadge: 'Invalid',
  shareLabel: 'Share',
  penaltyLabel: 'Early penalty',
  feeLabel: 'Fee',
  validFromLabel: 'Penalty-free block',
  fullTxLabel: 'Full dissolve txid',
  immediateTxLabel: 'Immediate dissolve txid',
  variantLabel: 'Variant',
  variantFull: 'Full principal',
  variantImmediate: 'Immediate (penalty)',
  broadcastButton: 'Broadcast dissolve',
  broadcastingLabel: 'Broadcasting…',
  broadcastDone: 'Standby dissolve broadcast',
  collabTitle: 'Collaborative Key Change',
  collabDescription: 'Rotating operator or voting keys on a shared masternode requires signatures from all share owners.',
  passwordLabel: 'Wallet password',
  passwordPlaceholder: 'Enter wallet password',
  cancel: 'Cancel',
} as const
