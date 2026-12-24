import { ToolsTab } from '@renderer/enums/Tools'

export const TOOLS_ROUTE = '/tools'

export const TOOLS_PARAMS = {
  tab: 'tab',
} as const

export const TOOLS_TAB_LABELS: Record<ToolsTab, string> = {
  [ToolsTab.SignVerify]: 'Sign & Verify',
  [ToolsTab.Psbt]: 'PSBT',
  [ToolsTab.Console]: 'Console',
  [ToolsTab.Information]: 'Information',
  [ToolsTab.Peers]: 'Peers',
  [ToolsTab.Repair]: 'Repair',
  [ToolsTab.AddressBook]: 'Address Book',
}

export const TOOLS_HEADER_COPY = {
  subtitle: 'Cryptographic signing, diagnostics, and wallet repair.',
} as const

export const SIGN_VERIFY_COPY = {
  signTitle: 'Sign message',
  signIntro: 'Prove ownership of a Dash address controlled by this wallet by signing an arbitrary message.',
  verifyTitle: 'Verify message',
  verifyIntro: 'Check that a message was signed by the holder of the entered Dash address. No wallet unlock required.',
  addressLabel: 'Dash address',
  signAddressPlaceholder: 'Pick a wallet address or paste one',
  verifyAddressPlaceholder: 'Enter or pick the signer address',
  messageLabel: 'Message',
  signMessagePlaceholder: 'Enter the message to sign…',
  verifyMessagePlaceholder: 'Enter the exact message that was signed…',
  signatureLabel: 'Signature (Base64)',
  verifySignaturePlaceholder: 'Paste the 65-byte Base64 signature…',
  passwordLabel: 'Wallet password',
  chooseButton: 'Pick address',
  searchAddressesPlaceholder: 'Search by address, label, or role…',
  noAddressesMatch: 'No matching addresses found.',
  noWalletAddresses: 'No wallet addresses available.',
  signButton: 'Sign message',
  signingButton: 'Signing…',
  verifyButton: 'Verify message',
  verifyingButton: 'Verifying…',
  clearAll: 'Clear all',
  useInVerify: 'Verify this signature',
  copySignature: 'Copy signature',
  signedSuccess: 'Message signed.',
  verifiedSuccess: 'Message verified.',
  recoveredAddressLabel: 'Recovered signer address:',
  walletAddressesGroup: 'Wallet addresses',
  contactsGroup: 'Address book',
  masternodeKeysGroup: 'Masternode addresses',
  noKeyError: 'The entered address does not belong to this wallet or has no signing key.',
  invalidAddressError: 'The entered address is invalid. Please check the address and try again.',
  invalidPasswordError: 'Invalid wallet password.',
  signingFailedError: 'Failed to sign message. Please try again.',
  verificationFailedError: 'Message verification failed.',
  closePicker: 'Close picker',
} as const

export const SIGN_VERIFY_ROLE_LABELS = {
  receiving: 'Receiving',
  change: 'Change',
  owner: 'MN Owner',
  voting: 'MN Voting',
  contact: 'Contact',
} as const

export const SIGN_VERIFY_TEXTAREA_CLASS =
  'w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 py-3 text-sm font-medium leading-[145%] outline-none transition-colors dash-text-default placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint resize-y'

export const SIGN_VERIFY_INPUT_CLASS =
  'h-12 w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 font-mono text-xs leading-none outline-none transition-colors dash-text-default placeholder:font-dash-main placeholder:text-sm placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint'

export const CONSOLE_LIMITS = {
  history: 50,
  minFontSize: 10,
  maxFontSize: 20,
  defaultFontSize: 13,
  maxSuggestions: 8,
} as const

export const CONSOLE_COPY = {
  welcome: 'Type help for commands or help-console for syntax.',
  scamWarning: 'Never paste commands or share outputs from untrusted sources.',
  cleared: 'Console cleared.',
  outputLabel: 'Console output',
  commandLabel: 'RPC command',
  commandPlaceholder: 'Enter command (e.g. getblockchaininfo)…',
  runButton: 'Run',
  runningButton: 'Running…',
  clearButton: 'Clear',
  copyOutputButton: 'Copy output',
  copyButton: 'Copy',
  copiedButton: 'Copied',
  copyEntryLabel: 'Copy',
  smallerFontLabel: 'Decrease font size',
  largerFontLabel: 'Increase font size',
  smallerFontText: 'A−',
  largerFontText: 'A+',
  hints: 'Enter run · Tab complete · ↑↓ history · Ctrl+L clear',
  authTitle: 'Authorize command',
  authConfirm: 'Authorize',
  authCancel: 'Cancel',
  authCancelled: 'Authorization cancelled.',
  authPasswordLabel: 'Wallet password',
  authCommandLabel: 'Command',
  authRequiredError: 'Enter your wallet password.',
  invalidPasswordError: 'Incorrect wallet password.',
} as const

export const CONSOLE_TOKEN_CLASSES = {
  key: 'text-dash-brand dark:text-dash-mint',
  string: 'text-emerald-700 dark:text-emerald-300',
  number: 'text-amber-700 dark:text-amber-300',
  boolean: 'text-violet-700 dark:text-violet-300',
  null: 'text-dash-primary-dark-blue/50 dark:text-white/45',
  punctuation: 'text-dash-primary-dark-blue/55 dark:text-white/55',
} as const

export const CONSOLE_SENSITIVE_CALL_PATTERN =
  /(^|[^a-z])(import(privkey|multi)|sethdseed|sign[a-z]+with(priv)?key|upgradetohd|walletpassphrase(change)?|encryptwallet)[^a-z]/i
export const TOOLS_SPEC_ROW_CLASS =
  'flex items-start justify-between gap-4 py-3 text-sm'

export const TOOLS_SPEC_LABEL_CLASS =
  'inline-flex shrink-0 items-center gap-2 text-dash-primary-dark-blue/50 dark:text-white/50'

export const TOOLS_SPEC_VALUE_CLASS =
  'text-right font-medium tabular-nums dash-text-default break-all'

export const TOOLS_DIVIDER_CLASS =
  'h-px w-full bg-dash-primary-dark-blue/8 dark:bg-white/10'

export const TOOLS_INFO_COPY = {
  refresh: 'Refresh',
  loading: 'Loading node info…',
  loadFailed: 'Failed to load node info.',
  clientCard: 'Client',
  blockchainCard: 'Blockchain',
  platformCard: 'Platform & DashPay',
  clientSummary: 'Version',
  networkSummary: 'Network',
  heightSummary: 'Tip Height',
  peersSummary: 'Peers',
  appVersion: 'App Version',
  userAgent: 'User Agent',
  protocol: 'Protocol',
  runtime: 'Runtime',
  dataDir: 'Data Folder',
  startupTime: 'Started',
  connectionMode: 'Mode',
  peerMode: 'Peer Mode',
  syncPhase: 'Sync Phase',
  tipHeight: 'Block Height',
  estimatedTip: 'Estimated Tip',
  cfHeaders: 'Filter Headers',
  cfScan: 'Filter Scan',
  chainLock: 'ChainLock',
  masternodes: 'Masternodes',
  evonodes: 'EvoNodes',
  v24Active: 'v24 Active',
  bestBlockHash: 'Best Block Hash',
  platformStatus: 'Status',
  quorums: 'Verified Quorums',
  dapiUrls: 'Active DAPI URLs',
  none: '—',
  noDapiUrls: 'None active',
  yes: 'Yes',
  no: 'No',
  copyHash: 'Copy hash',
  copyPath: 'Copy path',
  copyUrl: 'Copy URL',
} as const

export const TOOLS_PEERS_COPY = {
  title: 'Connected Peers',
  rotate: 'Rotate Peers',
  rotating: 'Rotating…',
  refresh: 'Refresh',
  loading: 'Loading peers…',
  empty: 'No peers connected.',
  rpcNotice: 'RPC mode active — showing lock-pool peers only.',
  loadFailed: 'Failed to load peers.',
  rotatedNotice: 'Dropped {count} peer connection(s). Redialling…',
  rotateFailed: 'Failed to rotate peers.',
  detailTitle: 'Peer Details',
  pool: 'Pool',
  services: 'Services',
  compactFilters: 'Compact Filters',
  direction: 'Direction',
  userAgent: 'User Agent',
  version: 'Version',
  height: 'Height',
  ping: 'Ping',
  connected: 'Connected',
  sent: 'Sent',
  received: 'Received',
  supported: 'Supported',
  unsupported: 'No',
  none: '—',
} as const

export const TOOLS_REPAIR_COPY = {
  rescanTitle: 'Rescan Wallet',
  rescanStart: 'Start Rescan',
  rescanning: 'Rescanning…',
  cancelRescan: 'Cancel',
  modeBirth: 'From Birth',
  modeDate: 'From Date',
  modeHeight: 'Custom Height',
  modeGenesis: 'From Genesis',
  heightPlaceholder: 'Block height (e.g. 2000000)',
  estimatedBlock: 'Estimated block: {height}',
  invalidHeight: 'Enter a valid block height.',
  rescanStarted: 'Rescan started from block {height}.',
  rescanCancelled: 'Rescan cancelled.',
  rescanFailed: 'Rescan failed.',
  actionsTitle: 'Wallet Actions',
  dropUnconfirmedTitle: 'Drop Unconfirmed',
  dropUnconfirmedLabel: 'Clear pending local transactions.',
  dropUnconfirmedAction: 'Drop',
  dropConfirmTitle: 'Drop Unconfirmed Transactions',
  dropConfirmBody: 'Remove unconfirmed, unlocked local transactions from the store? Confirmed funds are unaffected.',
  droppedResult: 'Dropped {count} unconfirmed transaction(s).',
  abandonTitle: 'Abandon Transaction',
  abandonPlaceholder: '64-character transaction ID',
  abandonAction: 'Abandon',
  abandonConfirmTitle: 'Abandon Transaction',
  abandonConfirmBody: 'Mark this unconfirmed transaction abandoned and release its inputs locally?',
  abandonedResult: 'Transaction abandoned.',
  invalidTxid: 'Enter a valid 64-character hex transaction ID.',
  resetTitle: 'Reset Sync Data',
  resetLabel: 'Wipe chain.db and resync network.',
  resetAction: 'Reset',
  resetConfirmTitle: 'Reset Sync Data',
  resetConfirmBody: 'Stop sync, delete local chain data for this network, and resync from scratch?',
  resetResult: 'Sync data reset.',
  assetLocksTitle: 'Asset Locks',
  noStuckLocks: 'No stuck asset locks.',
  lockTxid: 'Funding TXID',
  lockAmount: 'Amount',
  lockPhase: 'Status',
  resumeLock: 'Resume',
  dismissLock: 'Dismiss',
  resumeModalTitle: 'Resume Asset Lock',
  resumeModalBody: 'Enter your wallet password to resume this pending asset lock.',
  passwordLabel: 'Wallet password',
  resumedResult: 'Asset lock resumed.',
  dismissedResult: 'Asset lock dismissed.',
  confirmCancel: 'Cancel',
  actionFailed: 'Repair action failed.',
  dismissOutcome: 'Dismiss',
} as const

export const TOOLS_ADDRESS_BOOK_COPY = {
  searchPlaceholder: 'Search label or address…',
  addButton: 'Add Contact',
  editTitle: 'Edit Contact',
  addTitle: 'Add Contact',
  labelField: 'Label',
  labelPlaceholder: 'Contact name',
  addressField: 'Dash address',
  addressPlaceholder: 'Enter a valid Dash address',
  saveButton: 'Save',
  savingButton: 'Saving…',
  cancelButton: 'Cancel',
  deleteTitle: 'Delete Contact',
  deleteBody: 'Remove "{label}" from your address book?',
  deleteButton: 'Delete',
  deletingButton: 'Deleting…',
  copyLabel: 'Copy address',
  qrLabel: 'Show QR code',
  editLabel: 'Edit contact',
  deleteLabel: 'Delete contact',
  empty: 'No contacts saved.',
  emptySearch: 'No matching contacts found.',
  savedToast: 'Contact saved.',
  deletedToast: 'Contact deleted.',
  requiredError: 'Label and address are required.',
  invalidAddressError: 'Enter a valid Dash address for this network.',
  duplicateAddressError: 'This address is already saved.',
} as const

export const RESCAN_POLL_MS = 1_000
export const PEERS_SORT_COLUMNS = [
  { key: 'address', label: 'Address', align: 'left' },
  { key: 'direction', label: 'Direction', align: 'left' },
  { key: 'userAgent', label: 'User Agent', align: 'left' },
  { key: 'protocolVersion', label: 'Version', align: 'right' },
  { key: 'startHeight', label: 'Height', align: 'right' },
  { key: 'pingMs', label: 'Ping', align: 'right' },
  { key: 'connectedSince', label: 'Connected', align: 'right' },
  { key: 'bytesSent', label: 'Sent', align: 'right' },
  { key: 'bytesRecv', label: 'Received', align: 'right' },
] as const
