// The wallet has exactly two networks. Spelling it `string` on some signatures
// and the union on others let an unchecked value reach the IPC boundary.
type RescanStart = { kind: 'birth' } | { kind: 'genesis' } | { kind: 'height'; height: number }

type Network = 'mainnet' | 'testnet'

type MarketplaceBrowseQuery = {
  prefix?: string
  view?: 'forSale' | 'all'
  limit?: number
  startAfter?: string | null
}

type GiftCardProviderId = 'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill'
type GiftCardEmailProviderId = 'ctx' | 'piggy' | 'cardsrelay'
type CreateGiftCardQuoteParams = {
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  productId?: number
  discountBps?: number
  guestEmail?: string
}
type PurchaseGiftCardParams = {
  provider: GiftCardProviderId
  orderId: string
  password: string
}

type TaxCategory = 'income' | 'expense' | 'masternode_reward' | 'transfer' | 'gift' | 'mining' | 'trading'

// Mirrors MasternodeKeyChain and ImportedMasternodeKey in src/main/src/types/Masternode.
type MasternodeKeyRole = 'owner' | 'voting' | 'operator'
type ImportedMasternodeKey = { role: MasternodeKeyRole; publicKey: string; hasPrivateKey: boolean }
// Mirrors MasternodeRegistration in src/main/src/types/Masternode.
type MasternodeRegistration = {
  type: 'Regular' | 'Evo'
  collateral: { txid: string; vout: number }
  serviceAddress: string | null
  payoutAddress: string
  operatorReward: number
  ownerAddress: string | null
  votingAddress: string | null
  operatorPublicKey: string | null
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
}
// Mirrors MasternodeRegistrarUpdate in src/main/src/types/Masternode.
type MasternodeRegistrarUpdate = {
  operator: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; publicKey: string }
  voting: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; address: string }
  payoutAddress: string | null
}
// Mirrors MasternodeServiceUpdate and RevocationReason in src/main/src/types/Masternode.
type MasternodeServiceUpdate = {
  serviceAddress: string
  operatorPayoutAddress: string | null
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
}
type RevocationReason = 'notSpecified' | 'termination' | 'compromisedKeys' | 'changeOfKeys'
// Mirrors VoteOutcome in src/main/src/types/Governance.
type VoteOutcome = 'yes' | 'no' | 'abstain'
type ProposalDraft = {
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  coins?: Array<{ txid: string; vout: number }>
}
// Mirrors ContestedResourceVoteRequest and ContestedResourceVoteChoice there.
type ContestedResourceVoteRequest = { contractId: string; documentTypeName: string; indexName: string; indexValues: string[] }
type ContestedResourceVoteChoice = { kind: 'towardsIdentity'; identifier: string } | { kind: 'lock' } | { kind: 'abstain' }

// Mirrors src/main/src/types/CoinSelection, which the bundles do not share: an
// address narrows the automatic selection, a picked outpoint list is spent whole.
type CoreSpendSource =
  | { kind: 'address'; address: string }
  | { kind: 'outpoints'; outpoints: { txid: string; vout: number }[] }

// Mirrors the CoreRecipient in src/main/src/types/CoreTransaction: one
// transaction can pay many addresses, each its own amount.
type CoreRecipient = { address: string; amountDuffs: bigint }

// Mirrors SignTransactionInput in src/main/src/types/SigningKey.
type SignTransactionInput = { inputIndex: number; address?: string }

// Mirrors IdentityKeysUpdate in src/main/src/types/IdentityKeys.
type IdentityKeysUpdate = { add: Array<{ purpose: string; securityLevel: string; contractBounds: { contractId: string; documentType: string | null } | null; totalBudget?: bigint | null; expiresAt?: number | null }>; disable: number[] }

// Mirrors src/main/src/types/ShieldedNoteSelection: an address narrows the
// automatic note selection, a picked note list is spent whole.
type ShieldedSpendSource =
  | { kind: 'address'; noteIndexes: number[] }
  | { kind: 'notes'; noteIndexes: number[] }

// Mirrors the ShieldedRecipient in the same file: one bundle pays several
// Orchard addresses, each its own amount.
type ShieldedRecipient = { address: string; amountCredits: bigint }

// Mirrors src/main/src/types/PlatformTransfer: one address to draw from, or
// every address it may draw on, how much of each, and which one is charged.
type PlatformPickedInput = { address: string; credits: bigint }
type PlatformFeeStep =
  | { kind: 'deductFromInput'; address: string }
  | { kind: 'reduceOutput'; index: number }
// Mirrors the Recipient in src/main/platform/types/messages: one transition can
// pay many addresses, each its own amount.
type PlatformRecipient = { address: string; amountCredits: bigint }
type PlatformSpendSource =
  | { kind: 'address'; address: string }
  | { kind: 'inputs'; inputs: PlatformPickedInput[]; feeStrategy: PlatformFeeStep[] }

// Mirrors src/main/src/types/PlatformToken.
type TransferPlatformTokenParams = {
  fromIdentityId: string
  tokenId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

// Mirrors src/main/src/types/Security.
type AutoLockMinutes = 0 | 1 | 5 | 15 | 30 | 60
type QuickUnlockMode = 'none' | 'os' | 'pin'
type SessionSpendPurpose = 'spend' | 'secretReveal'
type SecuritySettingsUpdate = {
  autoLockMinutes?: AutoLockMinutes
  lockOnSleep?: boolean
  spendingLimitDuffs?: bigint
  quickUnlockMode?: QuickUnlockMode
  hideBalancesOnLaunch?: boolean
}
type EnrollQuickUnlockParams =
  | { walletId: string; password: string; mode: 'pin'; pin: string }
  | { walletId: string; password: string; mode: 'os' }
type UnlockWithQuickAuthParams =
  | { walletId: string; mode: 'pin'; pin: string }
  | { walletId: string; mode: 'os' }
type DisplayUnit = 'DASH' | 'mDASH' | 'uDASH' | 'duffs'
type UpdateChannel = 'stable' | 'candidate'
type UpdateSettingsPatch = { enabled?: boolean; channel?: UpdateChannel }

type CoreExportFormat = 'dumpWallet' | 'importDescriptorsJson'
type CoreImportOptions = { label?: string | null; filePassphrase?: string | null }
type DexDirection = 'buy' | 'sell'
type DexProvider = 'near' | 'maya'
type DexQuoteRequest = {
  direction: DexDirection
  assetId: string
  amount: string
  address?: string | null
  dry?: boolean
}
type CreateDexSwapOrderParams = {
  direction: DexDirection
  provider?: DexProvider
  assetId: string
  amount: string
  address?: string | null
}
type ExecuteDexSellSwapParams = {
  assetId: string
  provider?: DexProvider
  amount: string
  destinationAddress: string
  amountInDuffs?: bigint | null
}
type ExploreCoord = { lat: number; lon: number }
type ExploreBounds = { south: number; north: number; west: number; east: number }
type ExploreMerchantQuery = {
  text: string
  scope: 'online' | 'nearby' | 'all'
  payment: 'any' | 'dash' | 'giftCard'
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  territory: string | null
  sort: 'distance' | 'name' | 'discount'
  offset: number
  limit: number
}
type ExploreAtmQuery = {
  text: string
  filter: 'any' | 'buy' | 'sell'
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  sort: 'distance' | 'name' | 'discount'
  offset: number
  limit: number
}
type ExploreRowKind = 'merchant' | 'atm'
type ExploreAction = 'website' | 'call' | 'directions'
type BuyProvider = 'topper' | 'uphold' | 'coinbase' | 'kraken' | 'faucet'
type CoinJoinSettingsPatch = {
  enabled?: boolean
  targetRounds?: number
  targetAmountDuffs?: bigint
  multiSession?: boolean
  parallelSessions?: number
  denominationCap?: number
  denominationGoal?: number
}

export const apiDefinitions = (ipcRenderer) => ({
  createWallet: (seedphrase: string, network: Network, password: string) => ipcRenderer.invoke('createWallet', seedphrase, network, password),
  deleteWallet: (walletId: string) => ipcRenderer.invoke('deleteWallet', walletId),
  verifyWalletPassword: (walletId: string, password: string) => ipcRenderer.invoke('verifyWalletPassword', walletId, password),
  exportMnemonic: (walletId: string, password: string): Promise<string> => ipcRenderer.invoke('exportMnemonic', walletId, password),
  exportKeyByAddress: (walletId: string, address: string, password: string) => ipcRenderer.invoke('exportKeyByAddress', walletId, address, password),
  verifyWalletMnemonic: (walletId: string, mnemonic: string) => ipcRenderer.invoke('verifyWalletMnemonic', walletId, mnemonic),
  resetWalletPassword: (walletId: string, mnemonic: string, newPassword: string) => ipcRenderer.invoke('resetWalletPassword', walletId, mnemonic, newPassword),
  getAddresses: (walletId: string) => ipcRenderer.invoke('getAddresses', walletId),
  addWalletAddress: (walletId: string, isChange: boolean) => ipcRenderer.invoke('addWalletAddress', walletId, isChange),
  getReceiveAddress: (walletId: string) => ipcRenderer.invoke('getReceiveAddress', walletId),
  getStatus: () => ipcRenderer.invoke('getStatus'),
  selectWallet: (walletId: string) => ipcRenderer.invoke('selectWallet', walletId),
  getAllWallets: () => ipcRenderer.invoke('getAllWallets'),
  getTransactions: (walletId: string) => ipcRenderer.invoke('getTransactions', walletId),
  getTransactionNotes: (walletId: string) => ipcRenderer.invoke('getTransactionNotes', walletId),
  setTransactionNote: (walletId: string, txid: string, note: string | null, taxCategory: TaxCategory | null) => ipcRenderer.invoke('setTransactionNote', walletId, txid, note, taxCategory),
  getTransactionByHash: (hash: string, network: Network) => ipcRenderer.invoke('getTransactionByHash', hash, network),
  getBalance: (address: string | string[], network: Network) => ipcRenderer.invoke('getBalance', address, network),
  getWalletBalance: (walletId: string) => ipcRenderer.invoke('getWalletBalance', walletId),
  getIdentities: (walletId: string) => ipcRenderer.invoke('getIdentities', walletId),
  getMasternodes: (walletId: string) => ipcRenderer.invoke('getMasternodes', walletId),
  getMasternodeIdentities: (walletId: string) => ipcRenderer.invoke('getMasternodeIdentities', walletId),
  getMasternodeCollaterals: (walletId: string) => ipcRenderer.invoke('getMasternodeCollaterals', walletId),
  getImportedMasternodeKeys: (walletId: string) => ipcRenderer.invoke('getImportedMasternodeKeys', walletId),
  getUnmatchedImportedMasternodeKeys: (walletId: string) => ipcRenderer.invoke('getUnmatchedImportedMasternodeKeys', walletId),
  checkMasternodeKey: (walletId: string, role: MasternodeKeyRole, privateKey: string) => ipcRenderer.invoke('checkMasternodeKey', walletId, role, privateKey),
  importMasternodeKey: (walletId: string, role: MasternodeKeyRole, privateKey: string, password?: string) => ipcRenderer.invoke('importMasternodeKey', walletId, role, privateKey, password),
  removeMasternodeKey: (walletId: string, key: ImportedMasternodeKey) => ipcRenderer.invoke('removeMasternodeKey', walletId, key),
  signAndBroadcastMasternodeRegistration: (walletId: string, unsignedHex: string, password: string) => ipcRenderer.invoke('signAndBroadcastMasternodeRegistration', walletId, unsignedHex, password),
  previewMasternodeRegistration: (walletId: string, registration: MasternodeRegistration) => ipcRenderer.invoke('previewMasternodeRegistration', walletId, registration),
  previewSharedMasternodeRegistration: (walletId: string, txHex: string) => ipcRenderer.invoke('previewSharedMasternodeRegistration', walletId, txHex),
  signSharedMasternodeRegistrationConsent: (walletId: string, txHex: string, password: string) => ipcRenderer.invoke('signSharedMasternodeRegistrationConsent', walletId, txHex, password),
  updateMasternodeRegistrar: (walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate, password: string) => ipcRenderer.invoke('updateMasternodeRegistrar', walletId, proTxHash, update, password),
  updateMasternodeService: (walletId: string, proTxHash: string, update: MasternodeServiceUpdate, password: string) => ipcRenderer.invoke('updateMasternodeService', walletId, proTxHash, update, password),
  revokeMasternode: (walletId: string, proTxHash: string, reason: RevocationReason, password: string) => ipcRenderer.invoke('revokeMasternode', walletId, proTxHash, reason, password),
  dissolveSharedMasternode: (walletId: string, proTxHash: string, password: string) => ipcRenderer.invoke('dissolveSharedMasternode', walletId, proTxHash, password),
  addWatchedMasternode: (walletId: string, proTxHash: string, label?: string | null) => ipcRenderer.invoke('addWatchedMasternode', walletId, proTxHash, label),
  removeWatchedMasternode: (walletId: string, proTxHash: string) => ipcRenderer.invoke('removeWatchedMasternode', walletId, proTxHash),
  getMasternodeRewardsSummary: (walletId: string) => ipcRenderer.invoke('getMasternodeRewardsSummary', walletId),
  withdrawAllMasternodeRewards: (walletId: string, items: Array<{ proTxHash: string; identityId: string; amountCredits: bigint; payoutAddress?: string | null }>, destination: { kind: 'payout' } | { kind: 'address'; address: string }, password: string) => ipcRenderer.invoke('withdrawAllMasternodeRewards', walletId, items, destination, password),
  getMasternodeWithdrawals: (walletId: string, proTxHash?: string | null) => ipcRenderer.invoke('getMasternodeWithdrawals', walletId, proTxHash),
  createSharedStandbyDissolve: (walletId: string, proTxHash: string, password: string) => ipcRenderer.invoke('createSharedStandbyDissolve', walletId, proTxHash, password),
  inspectSharedStandbyFile: (walletId: string, json: string) => ipcRenderer.invoke('inspectSharedStandbyFile', walletId, json),
  broadcastSharedStandbyDissolve: (walletId: string, json: string, variant?: 'full' | 'immediate') => ipcRenderer.invoke('broadcastSharedStandbyDissolve', walletId, json, variant),
  previewMasternodeKeyRotation: (walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate) => ipcRenderer.invoke('previewMasternodeKeyRotation', walletId, proTxHash, update),
  getGovernanceProposals: (walletId: string) => ipcRenderer.invoke('getGovernanceProposals', walletId),
  refreshGovernance: (walletId: string, proposalHash?: string) => ipcRenderer.invoke('refreshGovernance', walletId, proposalHash),
  getGovernanceClockInfo: (walletId: string) => ipcRenderer.invoke('getGovernanceClockInfo', walletId),
  getMyProposals: (walletId: string) => ipcRenderer.invoke('getMyProposals', walletId),
  previewProposal: (walletId: string, draft: ProposalDraft) => ipcRenderer.invoke('previewProposal', walletId, draft),
  createProposal: (walletId: string, draft: ProposalDraft, password: string) => ipcRenderer.invoke('createProposal', walletId, draft, password),
  submitProposalObject: (walletId: string, id: string) => ipcRenderer.invoke('submitProposalObject', walletId, id),
  dismissMyProposal: (walletId: string, id: string) => ipcRenderer.invoke('dismissMyProposal', walletId, id),
  getContestedResources: (walletId: string) => ipcRenderer.invoke('getContestedResources', walletId),
  voteContestedResource: (walletId: string, proTxHash: string, resource: ContestedResourceVoteRequest, choice: ContestedResourceVoteChoice, password: string) => ipcRenderer.invoke('voteContestedResource', walletId, proTxHash, resource, choice, password),
  getProposalTally: (walletId: string, proposalHash: string) => ipcRenderer.invoke('getProposalTally', walletId, proposalHash),
  voteProposal: (walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string) => ipcRenderer.invoke('voteProposal', walletId, proposalHash, outcome, proTxHashes, password),
  updateIdentityKeys: (walletId: string, identifier: string, update: IdentityKeysUpdate, password: string) => ipcRenderer.invoke('updateIdentityKeys', walletId, identifier, update, password),
  getIdentityPrivateKeys: (walletId: string, identifier: string, password: string) => ipcRenderer.invoke('getIdentityPrivateKeys', walletId, identifier, password),
  getUsernames: (walletId: string) => ipcRenderer.invoke('getUsernames', walletId),
  refreshDashPay: (walletId: string) => ipcRenderer.invoke('refreshDashPay', walletId),
  registerUsername: (walletId: string, identifier: string, label: string, password: string) => ipcRenderer.invoke('registerUsername', walletId, identifier, label, password),
  searchUsernames: (walletId: string, prefix: string) => ipcRenderer.invoke('searchUsernames', walletId, prefix),
  getDashPayContacts: (walletId: string) => ipcRenderer.invoke('getDashPayContacts', walletId),
  sendDashPayContactRequest: (walletId: string, identifier: string, recipient: string, password: string) => ipcRenderer.invoke('sendDashPayContactRequest', walletId, identifier, recipient, password),
  sendDashPayPayment: (walletId: string, identifier: string, contactId: string, amountDuffs: bigint, password: string) => ipcRenderer.invoke('sendDashPayPayment', walletId, identifier, contactId, amountDuffs, password),
  getDashPayPayments: (walletId: string, identifier: string, contactId: string) => ipcRenderer.invoke('getDashPayPayments', walletId, identifier, contactId),
  getDashPayProfile: (walletId: string, identifier: string) => ipcRenderer.invoke('getDashPayProfile', walletId, identifier),
  updateDashPayProfile: (walletId: string, identifier: string, update: { displayName: string | null; publicMessage: string | null; avatarUrl: string | null; avatarHash: string | null; avatarFingerprint: string | null }, password: string) => ipcRenderer.invoke('updateDashPayProfile', walletId, identifier, update, password),
  fetchAvatarPreview: (url: string) => ipcRenderer.invoke('fetchAvatarPreview', url),
  getTipAddresses: (walletId: string, identifier: string) => ipcRenderer.invoke('getTipAddresses', walletId, identifier),
  setTipAddress: (walletId: string, identifier: string, kind: 'core' | 'platform' | 'shielded', address: string | null, password: string) => ipcRenderer.invoke('setTipAddress', walletId, identifier, kind, address, password),
  getDashPayNotifications: (walletId: string) => ipcRenderer.invoke('getDashPayNotifications', walletId),
  markDashPayNotificationsRead: (walletId: string, ids?: string[]) => ipcRenderer.invoke('markDashPayNotificationsRead', walletId, ids),
  inspectAppConnectUri: (walletId: string, uri: string) => ipcRenderer.invoke('inspectAppConnectUri', walletId, uri),
  approveAppConnect: (walletId: string, identifier: string, uri: string, password: string) => ipcRenderer.invoke('approveAppConnect', walletId, identifier, uri, password),
  getConnectedApps: (walletId: string) => ipcRenderer.invoke('getConnectedApps', walletId),
  disconnectApp: (walletId: string, grantId: string, password: string) => ipcRenderer.invoke('disconnectApp', walletId, grantId, password),
  stashDashPayLink: (network: Network, uri: string) => ipcRenderer.invoke('stashDashPayLink', network, uri),
  listStashedLinks: (network: Network) => ipcRenderer.invoke('listStashedLinks', network),
  inspectInvitation: (walletId: string, input: string) => ipcRenderer.invoke('inspectInvitation', walletId, input),
  claimInvitation: (walletId: string, input: string, desiredUsername: string | null, password: string) => ipcRenderer.invoke('claimInvitation', walletId, input, desiredUsername, password),
  getIdentityBalance: (identifier: string): Promise<bigint> => ipcRenderer.invoke('getIdentityBalance', identifier),
  getIdentityNonce: (identifier: string): Promise<bigint> => ipcRenderer.invoke('getIdentityNonce', identifier),
  getIdentityTokenBalances: (walletId: string, identityId: string | null) => ipcRenderer.invoke('getIdentityTokenBalances', walletId, identityId),
  addWatchedToken: (walletId: string, tokenId: string) => ipcRenderer.invoke('addWatchedToken', walletId, tokenId),
  removeWatchedToken: (walletId: string, tokenId: string) => ipcRenderer.invoke('removeWatchedToken', walletId, tokenId),
  getTokenTransferHistory: (walletId: string, identityId: string, tokenId: string) => ipcRenderer.invoke('getTokenTransferHistory', walletId, identityId, tokenId),
  transferPlatformToken: (walletId: string, params: TransferPlatformTokenParams, password: string) => ipcRenderer.invoke('transferPlatformToken', walletId, params, password),
  getPlatformAddresses: (walletId: string) => ipcRenderer.invoke('getPlatformAddresses', walletId),
  addPlatformAddress: (walletId: string) => ipcRenderer.invoke('addPlatformAddress', walletId),
  setAddressLabel: (walletId: string, address: string, label: string) => ipcRenderer.invoke('setAddressLabel', walletId, address, label),
  setWalletLabel: (walletId: string, label: string | null) => ipcRenderer.invoke('setWalletLabel', walletId, label),
  sendTransaction: (walletId: string, recipients: CoreRecipient[], password: string, source?: CoreSpendSource, changeTo?: string) => ipcRenderer.invoke('sendTransaction', walletId, recipients, password, source, changeTo),
  signTransaction: (walletId: string, txHex: string, inputs: SignTransactionInput[], password: string) => ipcRenderer.invoke('signTransaction', walletId, txHex, inputs, password),
  signMessage: (walletId: string, address: string, message: string, password: string): Promise<string> => ipcRenderer.invoke('signMessage', walletId, address, message, password),
  verifyMessage: (address: string, message: string, signature: string, network: Network) => ipcRenderer.invoke('verifyMessage', address, message, signature, network),
  createPsbt: (walletId: string, recipients: CoreRecipient[], source?: CoreSpendSource, changeTo?: string) => ipcRenderer.invoke('createPsbt', walletId, recipients, source, changeTo),
  decodePsbt: (walletId: string | null, input: string | Uint8Array) => ipcRenderer.invoke('decodePsbt', walletId, input),
  signPsbt: (walletId: string, input: string | Uint8Array, password: string) => ipcRenderer.invoke('signPsbt', walletId, input, password),
  combinePsbts: (walletId: string | null, inputs: Array<string | Uint8Array>) => ipcRenderer.invoke('combinePsbts', walletId, inputs),
  finalizePsbt: (walletId: string | null, input: string | Uint8Array) => ipcRenderer.invoke('finalizePsbt', walletId, input),
  broadcastPsbt: (walletId: string, input: string | Uint8Array) => ipcRenderer.invoke('broadcastPsbt', walletId, input),
  openPsbtFile: () => ipcRenderer.invoke('openPsbtFile'),
  savePsbtFile: (bytes: Uint8Array, suggestedName: string) => ipcRenderer.invoke('savePsbtFile', bytes, suggestedName),
  executeConsoleCommand: (walletId: string | null, line: string, password?: string) => ipcRenderer.invoke('executeConsoleCommand', walletId, line, password),
  listConsoleCommands: () => ipcRenderer.invoke('listConsoleCommands'),
  getNodeInfo: (walletId: string) => ipcRenderer.invoke('getNodeInfo', walletId),
  getDetailedPeers: (network: Network) => ipcRenderer.invoke('getDetailedPeers', network),
  rotatePeers: (network: Network) => ipcRenderer.invoke('rotatePeers', network),
  startWalletRescan: (walletId: string, start: RescanStart) => ipcRenderer.invoke('startWalletRescan', walletId, start),
  cancelWalletRescan: (walletId: string) => ipcRenderer.invoke('cancelWalletRescan', walletId),
  getRescanState: (walletId: string) => ipcRenderer.invoke('getRescanState', walletId),
  dropUnconfirmedTransactions: (walletId: string) => ipcRenderer.invoke('dropUnconfirmedTransactions', walletId),
  abandonTransaction: (walletId: string, txid: string) => ipcRenderer.invoke('abandonTransaction', walletId, txid),
  getTxLockStatus: (walletId: string, txid: string) => ipcRenderer.invoke('getTxLockStatus', walletId, txid),
  estimateFee: (walletId: string, operation: string, params: unknown) => ipcRenderer.invoke('estimateFee', walletId, operation, params),
  previewTransaction: (walletId: string, operation: string, params: unknown) => ipcRenderer.invoke('previewTransaction', walletId, operation, params),
  sendPlatformTransfer: (walletId: string, source: PlatformSpendSource | null, recipients: PlatformRecipient[], password: string) => ipcRenderer.invoke('sendPlatformTransfer', walletId, source, recipients, password),
  topUpIdentityFromAddresses: (walletId: string, identityId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string) => ipcRenderer.invoke('topUpIdentityFromAddresses', walletId, identityId, source, amountCredits, password),
  withdrawPlatformCredits: (walletId: string, source: PlatformSpendSource | null, toCoreAddress: string, amountCredits: bigint, password: string) => ipcRenderer.invoke('withdrawPlatformCredits', walletId, source, toCoreAddress, amountCredits, password),
  sendIdentityCredits: (walletId: string, identityId: string, toAddress: string, amountCredits: bigint, password: string) => ipcRenderer.invoke('sendIdentityCredits', walletId, identityId, toAddress, amountCredits, password),
  transferIdentityCredits: (walletId: string, fromIdentityId: string, toIdentityId: string, amountCredits: bigint, password: string) => ipcRenderer.invoke('transferIdentityCredits', walletId, fromIdentityId, toIdentityId, amountCredits, password),
  withdrawIdentityCredits: (walletId: string, identityId: string, toCoreAddress: string, amountCredits: bigint, password: string) => ipcRenderer.invoke('withdrawIdentityCredits', walletId, identityId, toCoreAddress, amountCredits, password),
  createIdentityFromAddresses: (walletId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string) => ipcRenderer.invoke('createIdentityFromAddresses', walletId, source, amountCredits, password),
  startAssetLockFunding: (walletId: string, toPlatformAddress: string, amountDuffs: bigint, password: string, kind?: string, source?: CoreSpendSource) => ipcRenderer.invoke('startAssetLockFunding', walletId, toPlatformAddress, amountDuffs, password, kind, source),
  getAssetLockFundingState: (walletId: string) => ipcRenderer.invoke('getAssetLockFundingState', walletId),
  resumeAssetLockFunding: (walletId: string, password: string) => ipcRenderer.invoke('resumeAssetLockFunding', walletId, password),
  dismissAssetLockFunding: (walletId: string) => ipcRenderer.invoke('dismissAssetLockFunding', walletId),
  shieldToPool: (walletId: string, source: PlatformSpendSource | null, toAddress: string, amountCredits: bigint, password: string) => ipcRenderer.invoke('shieldToPool', walletId, source, toAddress, amountCredits, password),
  // preferencess
  getPreferences: () => ipcRenderer.invoke('getPreferences'),
  setLanguage: (language: string) => ipcRenderer.invoke('setLanguage', language),
  setDisplayUnit: (displayUnit: DisplayUnit) => ipcRenderer.invoke('setDisplayUnit', displayUnit),
  getUpdateSettings: () => ipcRenderer.invoke('getUpdateSettings'),
  setUpdateSettings: (patch: UpdateSettingsPatch) => ipcRenderer.invoke('setUpdateSettings', patch),
  checkForUpdates: (force?: boolean) => ipcRenderer.invoke('checkForUpdates', force),
  getProtocolCompatibility: (walletId?: string | null) => ipcRenderer.invoke('getProtocolCompatibility', walletId),
  setLogLevel: (level: string) => ipcRenderer.invoke('setLogLevel', level),
  setFiatCurrency: (currency: string) => ipcRenderer.invoke('setFiatCurrency', currency),
  setConnectionType: (connectionType: 'p2p' | 'rpc') => ipcRenderer.invoke('setConnectionType', connectionType),
  setPlatformFeeMultiplier: (operation: string, multiplier: number) => ipcRenderer.invoke('setPlatformFeeMultiplier', operation, multiplier),
  setCoreFeeMultiplier: (coreFeeMultiplier: number) => ipcRenderer.invoke('setCoreFeeMultiplier', coreFeeMultiplier),
  getCollectMetrics: () => ipcRenderer.invoke('getCollectMetrics'),
  setCollectMetrics: (collectMetrics: boolean) => ipcRenderer.invoke('setCollectMetrics', collectMetrics),
  getConnectedPeers: () => ipcRenderer.invoke('getConnectedPeers'),
  setPeerMode: (mode: 'dynamic' | 'static') => ipcRenderer.invoke('setPeerMode', mode),
  pushStaticPeer: (network: Network, peer: string) => ipcRenderer.invoke('pushStaticPeer', network, peer),
  removeStaticPeer: (network: Network, peer: string) => ipcRenderer.invoke('removeStaticPeer', network, peer),
  getStaticPeers: (network: Network) => ipcRenderer.invoke('getStaticPeers', network),
  setBannedPeers: (network: Network, peers: string[]) => ipcRenderer.invoke('setBannedPeers', network, peers),
  getBannedPeers: (network: Network) => ipcRenderer.invoke('getBannedPeers', network),
  setDnsSeeds: (network: Network, seeds: string[]) => ipcRenderer.invoke('setDnsSeeds', network, seeds),
  getDnsSeeds: (network: Network) => ipcRenderer.invoke('getDnsSeeds', network),
  setDynamicPeers: (network: Network, peers: string[]) => ipcRenderer.invoke('setDynamicPeers', network, peers),
  getDynamicPeers: (network: Network) => ipcRenderer.invoke('getDynamicPeers', network),
  setDapiMode: (mode: 'dynamic' | 'static') => ipcRenderer.invoke('setDapiMode', mode),
  setDapiUrls: (network: Network, dapiUrls: string[]) => ipcRenderer.invoke('setDapiUrls', network, dapiUrls),
  getDapiUrls: (network: Network) => ipcRenderer.invoke('getDapiUrls', network),
  getActiveDapiUrls: (network: Network) => ipcRenderer.invoke('getActiveDapiUrls', network),
  resetPreferences: () => ipcRenderer.invoke('resetPreferences'),

  startWalletSync: (walletId: string) => ipcRenderer.invoke('startWalletSync', walletId),
  stopWalletSync: () => ipcRenderer.invoke('stopWalletSync'),
  resetWalletSync: (network: Network) => ipcRenderer.invoke('resetWalletSync', network),
  getUtxos: (walletId: string) => ipcRenderer.invoke('getUtxos', walletId),
  setUtxoLocked: (walletId: string, txid: string, vout: number, locked: boolean) => ipcRenderer.invoke('setUtxoLocked', walletId, txid, vout, locked),
  hasSyncProgress: (walletId: string) => ipcRenderer.invoke('hasSyncProgress', walletId),
  broadcastTransaction: (txHex: string) => ipcRenderer.invoke('broadcastTransaction', txHex),

  getExchangeRates: () => ipcRenderer.invoke('getExchangeRates'),
  getDexAssets: (walletId: string) => ipcRenderer.invoke('getDexAssets', walletId),
  getDexQuote: (walletId: string, request: DexQuoteRequest) => ipcRenderer.invoke('getDexQuote', walletId, request),
  createDexSwapOrder: (walletId: string, params: CreateDexSwapOrderParams) => ipcRenderer.invoke('createDexSwapOrder', walletId, params),
  executeDexSellSwap: (walletId: string, params: ExecuteDexSellSwapParams, password: string) => ipcRenderer.invoke('executeDexSellSwap', walletId, params, password),
  getDexOrders: (walletId: string) => ipcRenderer.invoke('getDexOrders', walletId),
  refreshDexOrderStatus: (walletId: string, orderId: string) => ipcRenderer.invoke('refreshDexOrderStatus', walletId, orderId),

  saveTextFile: (defaultFileName: string, content: string) => ipcRenderer.invoke('saveTextFile', defaultFileName, content),
  listLogFiles: () => ipcRenderer.invoke('listLogFiles'),
  getLogFile: (name: string) => ipcRenderer.invoke('getLogFile', name),
  showLogFileInFolder: (name: string) => ipcRenderer.invoke('showLogFileInFolder', name),

  createWalletBackup: (walletId: string, password: string, targetPath?: string) => ipcRenderer.invoke('createWalletBackup', walletId, password, targetPath),
  inspectWalletFile: (filePath?: string) => ipcRenderer.invoke('inspectWalletFile', filePath),
  restoreWalletBackup: (filePath: string, passphrase: string, expectedNetwork?: Network) => ipcRenderer.invoke('restoreWalletBackup', filePath, passphrase, expectedNetwork),
  listAutomaticBackups: (walletId?: string) => ipcRenderer.invoke('listAutomaticBackups', walletId),
  getBackupPolicy: () => ipcRenderer.invoke('getBackupPolicy'),
  setBackupPolicy: (keep: number) => ipcRenderer.invoke('setBackupPolicy', keep),
  openBackupsFolder: () => ipcRenderer.invoke('openBackupsFolder'),
  importDashCoreWallet: (filePath: string, network: Network, password: string, options?: CoreImportOptions) => ipcRenderer.invoke('importDashCoreWallet', filePath, network, password, options),
  exportDashCoreWallet: (walletId: string, format: CoreExportFormat, password: string, targetPath?: string) => ipcRenderer.invoke('exportDashCoreWallet', walletId, format, password, targetPath),

  getContacts: (network?: Network) => ipcRenderer.invoke('getContacts', network),
  addContact: (label: string, address: string, network: Network) => ipcRenderer.invoke('addContact', label, address, network),
  deleteContact: (id: number) => ipcRenderer.invoke('deleteContact', id),

  createPaymentRequest: (walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming?: boolean) => ipcRenderer.invoke('createPaymentRequest', walletId, address, amountDuffs, label, message, lockIncoming),
  getPaymentRequests: (walletId: string) => ipcRenderer.invoke('getPaymentRequests', walletId),
  deletePaymentRequest: (walletId: string, id: number) => ipcRenderer.invoke('deletePaymentRequest', walletId, id),

  getShieldedStatus: () => ipcRenderer.invoke('getShieldedStatus'),
  getShieldedPoolInfo: (network: Network) => ipcRenderer.invoke('getShieldedPoolInfo', network),
  getShieldedNotesInfo: (walletId: string) => ipcRenderer.invoke('getShieldedNotesInfo', walletId),
  startShieldedSync: (walletId: string, password: string) => ipcRenderer.invoke('startShieldedSync', walletId, password),
  getShieldedSyncState: (walletId: string) => ipcRenderer.invoke('getShieldedSyncState', walletId),
  refreshShieldedSpentNotes: (walletId: string) => ipcRenderer.invoke('refreshShieldedSpentNotes', walletId),
  startShieldedTransfer: (walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource) => ipcRenderer.invoke('startShieldedTransfer', walletId, recipients, password, source),
  startShieldedUnshield: (walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource) => ipcRenderer.invoke('startShieldedUnshield', walletId, outputAddress, amountCredits, password, source),
  startShieldedWithdrawal: (walletId: string, coreAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource) => ipcRenderer.invoke('startShieldedWithdrawal', walletId, coreAddress, amountCredits, password, source),
  startShieldedIdentityCreate: (walletId: string, denominationCredits: bigint, password: string) => ipcRenderer.invoke('startShieldedIdentityCreate', walletId, denominationCredits, password),
  getShieldedSpendState: (walletId: string) => ipcRenderer.invoke('getShieldedSpendState', walletId),
  getShieldedAddress: (walletId: string, password?: string) => ipcRenderer.invoke('getShieldedAddress', walletId, password),
  getShieldedAddresses: (walletId: string, password?: string) => ipcRenderer.invoke('getShieldedAddresses', walletId, password),
  addShieldedAddress: (walletId: string, password: string) => ipcRenderer.invoke('addShieldedAddress', walletId, password),

  getSecuritySettings: (walletId?: string | null) => ipcRenderer.invoke('getSecuritySettings', walletId),
  setSecuritySettings: (update: SecuritySettingsUpdate, walletId?: string | null) => ipcRenderer.invoke('setSecuritySettings', update, walletId),
  enrollQuickUnlock: (params: EnrollQuickUnlockParams) => ipcRenderer.invoke('enrollQuickUnlock', params),
  disableQuickUnlock: (walletId?: string | null, mode?: 'os' | 'pin') => ipcRenderer.invoke('disableQuickUnlock', walletId, mode),
  unlockWithQuickAuth: (params: UnlockWithQuickAuthParams) => ipcRenderer.invoke('unlockWithQuickAuth', params),
  checkSessionSpendAuthorization: (walletId: string, amountDuffs: bigint, purpose?: SessionSpendPurpose, consume?: boolean) => ipcRenderer.invoke('checkSessionSpendAuthorization', walletId, amountDuffs, purpose, consume),
  clearUnlockSession: (walletId?: string | null) => ipcRenderer.invoke('clearUnlockSession', walletId),
  parsePaymentUri: (uri: string, network: Network) => ipcRenderer.invoke('parsePaymentUri', uri, network),
  openBip70Request: (walletId: string, uri: string) => ipcRenderer.invoke('openBip70Request', walletId, uri),
  submitBip70Payment: (walletId: string, requestId: string, password: string) => ipcRenderer.invoke('submitBip70Payment', walletId, requestId, password),
  scanQrFromFile: () => ipcRenderer.invoke('scanQrFromFile'),
  scanQrFromImage: (data: Uint8Array) => ipcRenderer.invoke('scanQrFromImage', data),
  captureScreenForQr: () => ipcRenderer.invoke('captureScreenForQr'),
  browseMarketplaceUsernames: (walletId: string, query?: MarketplaceBrowseQuery) => ipcRenderer.invoke('browseMarketplaceUsernames', walletId, query),
  getUsernameMarketplaceDetail: (walletId: string, normalizedLabel: string) => ipcRenderer.invoke('getUsernameMarketplaceDetail', walletId, normalizedLabel),
  setUsernamePrice: (walletId: string, identityId: string, documentId: string, priceCredits: bigint | null, password: string) => ipcRenderer.invoke('setUsernamePrice', walletId, identityId, documentId, priceCredits, password),
  purchaseUsername: (walletId: string, buyerIdentityId: string, documentId: string, priceCredits: bigint, password: string) => ipcRenderer.invoke('purchaseUsername', walletId, buyerIdentityId, documentId, priceCredits, password),
  transferUsername: (walletId: string, ownerIdentityId: string, documentId: string, recipientIdentityId: string, password: string) => ipcRenderer.invoke('transferUsername', walletId, ownerIdentityId, documentId, recipientIdentityId, password),
  getExploreStatus: (network: Network) => ipcRenderer.invoke('getExploreStatus', network),
  setExploreConsent: (agreed: boolean, network: Network) => ipcRenderer.invoke('setExploreConsent', agreed, network),
  syncExploreDirectory: (network: Network, force?: boolean) => ipcRenderer.invoke('syncExploreDirectory', network, force),
  queryExploreMerchants: (network: Network, query: ExploreMerchantQuery) => ipcRenderer.invoke('queryExploreMerchants', network, query),
  queryExploreAtms: (network: Network, query: ExploreAtmQuery) => ipcRenderer.invoke('queryExploreAtms', network, query),
  getExploreMerchantDetail: (network: Network, merchantId: string, at?: ExploreCoord | null) => ipcRenderer.invoke('getExploreMerchantDetail', network, merchantId, at),
  fetchExploreLogo: (network: Network, merchantId: string) => ipcRenderer.invoke('fetchExploreLogo', network, merchantId),
  fetchMapTile: (z: number, x: number, y: number) => ipcRenderer.invoke('fetchMapTile', z, x, y),
  openExploreAction: (network: Network, kind: ExploreRowKind, id: number, action: ExploreAction) => ipcRenderer.invoke('openExploreAction', network, kind, id, action),
  openBuyDashProvider: (provider: BuyProvider, network: Network) => ipcRenderer.invoke('openBuyDashProvider', provider, network),
  queryExplorePlaces: (network: Network, text: string) => ipcRenderer.invoke('queryExplorePlaces', network, text),
  getGiftCardProviders: (walletId: string) => ipcRenderer.invoke('getGiftCardProviders', walletId),
  setGiftCardProviderEnabled: (walletId: string, provider: GiftCardProviderId, enabled: boolean) => ipcRenderer.invoke('setGiftCardProviderEnabled', walletId, provider, enabled),
  giftCardRequestAuthCode: (walletId: string, provider: GiftCardEmailProviderId, email: string) => ipcRenderer.invoke('giftCardRequestAuthCode', walletId, provider, email),
  giftCardVerifyAuthCode: (walletId: string, provider: GiftCardEmailProviderId, email: string, code: string) => ipcRenderer.invoke('giftCardVerifyAuthCode', walletId, provider, email, code),
  giftCardStartBitrefillOAuth: (walletId: string) => ipcRenderer.invoke('giftCardStartBitrefillOAuth', walletId),
  giftCardSignOut: (walletId: string, provider: GiftCardProviderId) => ipcRenderer.invoke('giftCardSignOut', walletId, provider),
  getGiftCardCatalog: (walletId: string, query?: string) => ipcRenderer.invoke('getGiftCardCatalog', walletId, query),
  createGiftCardQuote: (walletId: string, params: CreateGiftCardQuoteParams) => ipcRenderer.invoke('createGiftCardQuote', walletId, params),
  purchaseGiftCard: (walletId: string, params: PurchaseGiftCardParams) => ipcRenderer.invoke('purchaseGiftCard', walletId, params),
  getGiftCardOrders: (walletId: string) => ipcRenderer.invoke('getGiftCardOrders', walletId),
  refreshGiftCardOrder: (walletId: string, provider: GiftCardProviderId, orderId: string) => ipcRenderer.invoke('refreshGiftCardOrder', walletId, provider, orderId),
  getCoinJoinStatus: (walletId: string) => ipcRenderer.invoke('getCoinJoinStatus', walletId),
  getCoinJoinSettings: (walletId: string) => ipcRenderer.invoke('getCoinJoinSettings', walletId),
  setCoinJoinSettings: (walletId: string, patch: CoinJoinSettingsPatch) => ipcRenderer.invoke('setCoinJoinSettings', walletId, patch),
  startCoinJoinMixing: (walletId: string, password: string) => ipcRenderer.invoke('startCoinJoinMixing', walletId, password),
  stopCoinJoinMixing: (walletId: string) => ipcRenderer.invoke('stopCoinJoinMixing', walletId),
  getMixedUtxos: (walletId: string) => ipcRenderer.invoke('getMixedUtxos', walletId),
  listConnectedTrezorDevices: () => ipcRenderer.invoke('listConnectedTrezorDevices'),
  pairTrezorWallet: (network: Network, label?: string | null) => ipcRenderer.invoke('pairTrezorWallet', network, label),
  verifyTrezorAddress: (walletId: string, addressIndex: number) => ipcRenderer.invoke('verifyTrezorAddress', walletId, addressIndex),
  signTrezorTransaction: (walletId: string, psbt: string | Uint8Array) => ipcRenderer.invoke('signTrezorTransaction', walletId, psbt),
  signTrezorMessage: (walletId: string, address: string, message: string) => ipcRenderer.invoke('signTrezorMessage', walletId, address, message),
  submitTrezorPin: (promptId: string, positions: string) => ipcRenderer.invoke('submitTrezorPin', promptId, positions),
  submitTrezorPassphrase: (promptId: string, passphrase: string, confirmation?: string | null) => ipcRenderer.invoke('submitTrezorPassphrase', promptId, passphrase, confirmation),
  cancelTrezorRequest: (promptId?: string | null) => ipcRenderer.invoke('cancelTrezorRequest', promptId),
  getTrezorPromptState: () => ipcRenderer.invoke('getTrezorPromptState'),
  onDeepLinkUri: (cb: (uri: string) => void) => {
    const listener = (_event: unknown, uri: string): void => cb(uri)
    ipcRenderer.on('deep-link-uri', listener)
    return () => {
      ipcRenderer.removeListener('deep-link-uri', listener)
    }
  },
  getWalletConnectStatus: (walletId?: string | null) => ipcRenderer.invoke('getWalletConnectStatus', walletId),
  setWalletConnectConfig: (update: { enabled?: boolean; projectId?: string | null }) => ipcRenderer.invoke('setWalletConnectConfig', update),
  pairWalletConnectUri: (walletId: string, uri: string) => ipcRenderer.invoke('pairWalletConnectUri', walletId, uri),
  approveWalletConnectProposal: (walletId: string, handle: string, identityIds?: string[]) => ipcRenderer.invoke('approveWalletConnectProposal', walletId, handle, identityIds),
  rejectWalletConnectProposal: (handle: string) => ipcRenderer.invoke('rejectWalletConnectProposal', handle),
  disconnectWalletConnectSession: (walletId: string, topic: string) => ipcRenderer.invoke('disconnectWalletConnectSession', walletId, topic),
  getWalletConnectSessions: (walletId: string) => ipcRenderer.invoke('getWalletConnectSessions', walletId),
  getPendingWalletConnectRequests: (walletId: string) => ipcRenderer.invoke('getPendingWalletConnectRequests', walletId),
  respondWalletConnectRequest: (walletId: string, params: { topic: string; id: number; approved: boolean; identityId?: string; password?: string }) => ipcRenderer.invoke('respondWalletConnectRequest', walletId, params),
})
