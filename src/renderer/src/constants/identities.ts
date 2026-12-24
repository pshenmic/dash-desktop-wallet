export const IDENTITIES_ROUTES = {
  root: '/identities',
  register: '/identities/register',
  identity: '/identities/:identifier',
  addKeys: '/identities/:identifier/keys/new',
} as const

export const IDENTITY_ROUTE_PARAM = ':identifier'

export const IDENTITIES_SEARCH_COPY = {
  label: 'Search identities',
  placeholder: 'Search name or identity ID',
  noMatch: 'No matching identities',
} as const

export const IDENTITY_ROW_COPY = {
  open: 'Open',
  menuTitle: 'Identity actions',
  manageKeys: 'Manage keys',
  copyId: 'Copy identity ID',
  explorer: 'Open in explorer',
} as const

export const IDENTITIES_TABS = {
  param: 'tab',
  sourceParam: 'source',
  masternodeSource: 'masternode',
  yourIdentities: 'your-identities',
  masternodeIdentities: 'masternode-identities',
  tokens: 'tokens',
  yourLabel: 'Your Identities',
  masternodeLabel: 'Masternode Identities',
  tokensLabel: 'Tokens',
} as const

export const MASTERNODE_IDENTITIES_COPY = {
  searchPlaceholder: 'Search identity ID or ProTxHash',
  loadFailed: 'Failed to load masternode identities',
  emptyTitle: 'No masternode identities',
  emptyDescription: 'Identities derived from your wallet-owned or imported masternode owner and voting keys appear here once registered.',
  viewIdentity: 'View identity',
  proTxHashLabel: 'Linked masternode ProTxHash',
  roleLabels: {
    owner: 'Owner',
    voter: 'Voting',
  } as Record<'owner' | 'voter', string>,
} as const

export const IDENTITY_DETAIL_COPY = {
  title: 'Identity',
  balance: 'Balance',
  usernames: 'Usernames',
  votingUsernames: 'Usernames in vote',
  keys: 'Keys',
  active: 'active',
  explorer: 'Open in explorer',
  missing: 'This identity is no longer in this wallet',
  backToIdentities: 'Back to identities',
  loadFailed: 'Failed to load identities',
} as const

export const IDENTITY_DETAIL_SKELETON_ROWS = 4

export const IDENTITY_DETAIL_ROOT_CLASS = 'flex flex-col px-12 pb-12'

export const IDENTITY_TOKEN_ICON_CLASS = 'dash-text-primary'

export const MASTERNODE_WITHDRAWAL_COPY = {
  button: 'Withdraw',
  modalTitle: 'Withdraw from masternode identity',
  modalDescription: 'Transfer credits from this masternode identity back to a Dash Core address.',
  availableBalanceLabel: 'Available balance',
  identityIdLabel: 'Masternode identity',
  destinationLabel: 'Destination Core address',
  amountLabel: 'Amount',
  amountPlaceholder: '0.00000000',
  maxButton: 'Max',
  estimatedFeeLabel: 'Estimated fee',
  minimumWithdrawalPrefix: 'Min:',
  feePendingLabel: 'Waiting for fee estimate…',
  zeroBalanceHint: 'Balance is 0 Dash',
  belowMinBalanceHint: 'Balance is below the minimum withdrawal ({min} Dash)',
  invalidAddressError: 'Enter a valid Dash Core address',
  invalidAmountError: 'Enter an amount greater than 0',
  tooManyDecimalsError: 'Enter at most 8 decimal places',
  belowMinAmountError: 'Minimum withdrawal is {min} Dash',
  exceedsBalanceError: 'Amount plus network fee exceeds available balance',
  exceedsBalanceMaxHint: 'max {max}',
  reviewButton: 'Review withdrawal',
  confirmButton: 'Confirm withdrawal',
  pendingLabel: 'Submitting withdrawal…',
  summaryFromLabel: 'From identity',
  summaryToLabel: 'To Core address',
  summaryAmountLabel: 'Amount',
  summaryFeeLabel: 'Estimated fee',
  summaryTotalLabel: 'Total deducted',
  doneHeadline: 'Withdrawal submitted',
  stHashLabel: 'State transition hash',
  noticeTitle: 'Cross-chain withdrawal',
} as const
