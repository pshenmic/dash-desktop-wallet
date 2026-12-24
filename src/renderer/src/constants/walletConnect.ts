export const WALLETCONNECT_ROUTE = '/walletconnect'

export const WALLETCONNECT_REOWN_CLOUD_URL = 'https://cloud.reown.com'

export const WALLETCONNECT_POLL_INTERVAL_MS = 2500

export const WALLETCONNECT_CHAINS = {
  dashevoMainnet: 'dashevo:evo1',
  bip122Mainnet: 'bip122:00000ffd590b1485b3caadc19b22e637',
  dashevoTestnet: 'dashevo:dash-testnet-51',
  bip122Testnet: 'bip122:00000bafbc94add76cb75e2ec9289483',
} as const

export const WALLETCONNECT_METHODS = {
  getIdentities: 'dashevo_getIdentities',
  appConnect: 'dashevo_appConnect',
} as const

export const WALLETCONNECT_COPY = {
  configureButton: 'Configure',
  pairTitle: 'Pair dApp',
  uriPlaceholder: 'wc:…@2?relay-protocol=irn&symKey=…',
  pairButton: 'Pair',
  pairingButton: 'Pairing…',
  scanButton: 'Scan QR',
  setupTitle: 'Connect WalletConnect',
  setupSubtitle: 'Enable the relay and add a Reown Project ID to pair dApps.',
  enableLabel: 'Enable WalletConnect',
  projectIdLabel: 'Reown Project ID',
  projectIdPlaceholder: 'Enter project ID',
  envBadge: 'From environment',
  reownLinkLabel: 'Get Project ID',
  saveButton: 'Save',
  savingButton: 'Saving…',
  cancelButton: 'Cancel',
  disableButton: 'Disable',
  proposalsTitle: 'Pending proposals',
  requestsTitle: 'Pending requests',
  sessionsTitle: 'Active sessions',
  noSessionsTitle: 'No active sessions',
  noSessionsBody: 'Pair a dApp using a WalletConnect v2 URI or QR code.',
  reviewButton: 'Review',
  disconnectButton: 'Disconnect',
  disconnectingButton: 'Disconnecting…',
  approveButton: 'Approve',
  approvingButton: 'Approving…',
  rejectButton: 'Reject',
  rejectingButton: 'Rejecting…',
  proposalTitle: 'Session proposal',
  chainsLabel: 'Chains',
  methodsLabel: 'Methods',
  identitiesLabel: 'Identities',
  noMethodsLabel: 'Read-only (no methods)',
  noIdentitiesHint: 'No identities in this wallet yet.',
  unverifiedTitle: 'Domain unverified',
  unverifiedBody: 'Verify the app URL before approving access.',
  domainMismatchTitle: 'Domain mismatch',
  domainMismatchBody: 'This request domain does not match its claimed origin.',
  scamTitle: 'Security warning',
  scamBody: 'This dApp is flagged as potentially malicious.',
  appConnectTitle: 'App Connect request',
  passwordLabel: 'Wallet password',
  invalidUriError: 'Enter a valid WalletConnect v2 URI (wc:…@2?relay-protocol=irn&symKey=…).',
  settingsTitle: 'WalletConnect settings',
  relayLabel: 'Relay',
  networkLabel: 'Network',
  statusLabel: 'Status',
  statusConnected: 'Connected',
  statusReady: 'Ready',
  statusDisabled: 'Disabled',
  statusUnconfigured: 'Setup required',
  topicLabel: 'Topic',
  expiresLabel: 'Expires',
} as const
