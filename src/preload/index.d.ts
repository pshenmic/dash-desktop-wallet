import { ElectronAPI } from '@electron-toolkit/preload'

// Mirrors definitions.ts, which declares the same alias: the bundles do not
// share types, so each spells the two networks out for itself.
type Network = 'mainnet' | 'testnet'

type HardwareDeviceTypeDTO = 'trezor_one' | 'trezor_t'

interface TrezorDeviceInfoDTO {
  id: string
  model: HardwareDeviceTypeDTO
  modelLabel: string
  transport: 'usb' | 'emulator' | 'mock'
  firmwareVersion: string | null
  initialized: boolean
  locked: boolean
  fingerprint: string | null
}

interface TrezorDiscoveryResultDTO {
  devices: TrezorDeviceInfoDTO[]
  usbDriverAvailable: boolean
  notice: string | null
}

type TrezorPromptKindDTO =
  | 'connecting'
  | 'pin'
  | 'passphrase'
  | 'pair_passphrase'
  | 'pair_address'
  | 'confirm_device'
  | 'error'

type TrezorOperationKindDTO =
  | 'pair'
  | 'verify_address'
  | 'sign_tx'
  | 'sign_message'

interface TrezorPromptStateDTO {
  active: boolean
  operationId: string | null
  operation: TrezorOperationKindDTO | null
  promptId: string | null
  kind: TrezorPromptKindDTO | null
  deviceModel: HardwareDeviceTypeDTO | null
  deviceLabel: string | null
  address: string | null
  message: string | null
  deadlineMs: number | null
  error: string | null
}

interface TrezorPairResultDTO {
  walletId: string
  network: Network
  label: string
  deviceType: HardwareDeviceTypeDTO
  deviceFingerprint: string
  firstAddress: string
  coreXpub: string
}

interface TrezorVerifyAddressResultDTO {
  address: string
  derivationPath: string
  verified: boolean
}

interface TrezorSignTransactionResultDTO {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  rawTxHex: string
  txid: string
  signedCount: number
}

// Mirrors src/main/src/types/TransactionNote.
type TaxCategoryDTO = 'income' | 'expense' | 'masternode_reward' | 'transfer' | 'gift' | 'mining' | 'trading'

interface TransactionNoteDTO {
  walletId: string
  txid: string
  note: string | null
  taxCategory: TaxCategoryDTO | null
  updatedAt: number
}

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

// Mirrors VerifyMessageOutcome and VerifyMessageResult in src/main/src/types/MessageSigning.
type VerifyMessageOutcome =
  | 'verified'
  | 'invalidAddress'
  | 'addressNoKey'
  | 'malformedSignature'
  | 'pubkeyNotRecovered'
  | 'notSigned'

interface VerifyMessageResultDTO {
  outcome: VerifyMessageOutcome
  valid: boolean
  recoveredAddress: string | null
  message: string
}

// Mirrors src/main/src/types/Psbt.
type PsbtStatusDTO = 'missingInputInfo' | 'needsSignatures' | 'complete'
type PsbtSignabilityDTO = 'noWallet' | 'noMatchingKeys' | 'canSign' | 'specialTransaction'
type PsbtKeyRoleDTO = 'wallet' | 'change' | 'dashpay' | 'owner' | 'voting' | 'collateral' | 'external'

interface PsbtInputAnalysisDTO {
  index: number
  txid: string
  vout: number
  valueDuffs: bigint | null
  address: string | null
  hasPrevTx: boolean
  signed: boolean
  partialSigCount: number
  canSign: boolean
  isMine: boolean
  keyRole: PsbtKeyRoleDTO
  isLocked: boolean
  sighashType: number | null
  bip32Paths: string[]
}

interface PsbtOutputAnalysisDTO {
  index: number
  valueDuffs: bigint
  address: string | null
  scriptHex: string
  isMine: boolean
  isChange: boolean
}

interface PsbtAnalysisDTO {
  unsignedTxid: string
  status: PsbtStatusDTO
  signability: PsbtSignabilityDTO
  isSpecial: boolean
  inputs: PsbtInputAnalysisDTO[]
  outputs: PsbtOutputAnalysisDTO[]
  totalInputDuffs: bigint | null
  totalOutputDuffs: bigint
  feeDuffs: bigint | null
  walletOutflowDuffs: bigint | null
  unsignedInputCount: number
  estimatedSizeBytes: number
  feeRateDuffsPerKb: bigint | null
  finalizedTxid: string | null
  finalizedHex: string | null
}

interface PsbtFileResultDTO {
  name: string
  bytes: Uint8Array
}

interface CreatePsbtResultDTO {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  unsignedTxid: string
  analysis: PsbtAnalysisDTO
}

interface DecodePsbtResultDTO {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  analysis: PsbtAnalysisDTO
}

interface SignPsbtResultDTO {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  signedCount: number
  complete: boolean
  analysis: PsbtAnalysisDTO
}

interface FinalizePsbtResultDTO {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  complete: boolean
  rawTxHex: string | null
  txid: string | null
  analysis: PsbtAnalysisDTO
}

interface BroadcastPsbtResultDTO {
  txid: string
  unsignedTxid: string
  peersAcked: number
}
// Mirrors ConsoleCommandInfo and ConsoleExecuteResult in src/main/src/types/Console.
interface ConsoleCommandInfoDTO {
  name: string
  category: string
  usage: string
  sensitive: boolean
  available: boolean
  requiresAuth: boolean
}

type ConsoleExecuteResultDTO =
  | {
      ok: true
      value: string
      isJson: boolean
      redactedLine: string
      clear?: boolean
    }
  | {
      ok: false
      kind: 'parse' | 'rpc' | 'authRequired' | 'walletRequired'
      code?: number
      message: string
      redactedLine: string
      purpose?: string
    }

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

// Mirrors src/main/src/types/TransactionPreview: one side of a send previewed
// before it is signed, counted in the unit its layer charges in.
interface PreviewEntry {
  role: 'input' | 'feeInput' | 'recipient' | 'change' | 'credit'
  address: string
  amount: bigint
  unit: 'duffs' | 'credits'
  reference: string | null
}

// Every coin a send can draw on: what getUtxos lists and what an outpoints
// source picks from.
interface SelectableUtxoDTO {
  txid: string
  vout: number
  satoshis: bigint
  address: string
  height: number
  timestamp: Date | null
  confirmations: number
  isLocked: boolean
  // A masternode collateral: spending it drops the node.
  collateral: boolean
}

type CoinJoinPoolStateDTO = 'idle' | 'queue' | 'accepting_entries' | 'signing' | 'error'
type CoinJoinPoolMessageDTO =
  | 'already_have' | 'denom' | 'entries_full' | 'existing_tx' | 'fees'
  | 'invalid_collateral' | 'invalid_input' | 'invalid_script' | 'invalid_tx'
  | 'maximum' | 'mn_list' | 'mode' | 'non_standard_pubkey' | 'not_a_masternode'
  | 'queue_full' | 'recent' | 'session' | 'missing_tx' | 'version'
  | 'no_error' | 'success' | 'entries_added' | 'size_mismatch'
type CoinJoinStateDTO =
  | 'disabled' | 'idle' | 'mixing' | 'waiting_confirmations'
  | 'not_enough_funds' | 'no_masternodes' | 'rpc_mode' | 'locked' | 'error'

interface CoinJoinSettingsDTO {
  walletId: string
  enabled: boolean
  targetRounds: number
  targetAmountDuffs: bigint
  multiSession: boolean
  parallelSessions: number
  denominationCap: number
  denominationGoal: number
  saltHex: string
  updatedAt: number
}

interface CoinJoinSettingsPatchDTO {
  enabled?: boolean
  targetRounds?: number
  targetAmountDuffs?: bigint
  multiSession?: boolean
  parallelSessions?: number
  denominationCap?: number
  denominationGoal?: number
}

interface CoinJoinProgressDTO {
  overallPercent: number
  denominatedPercent: number
  partiallyMixedPercent: number
  mixedPercent: number
  maxToAnonymizeDuffs: bigint
}

interface CoinJoinSessionInfoDTO {
  sessionId: number
  proTxHash: string
  service: string | null
  denominationDuffs: bigint | null
  state: CoinJoinPoolStateDTO
  entries: number
  round: number
  lastMessage: CoinJoinPoolMessageDTO | null
  updatedAt: number
}

interface CoinJoinBalancesDTO {
  totalDuffs: bigint
  anonymizableDuffs: bigint
  mixedDuffs: bigint
  partiallyMixedDuffs: bigint
  denominatedDuffs: bigint
  unmixedDuffs: bigint
  collateralDuffs: bigint
  normalizedAnonymizedDuffs: bigint
}

interface CoinJoinStatusDTO {
  walletId: string
  state: CoinJoinStateDTO
  statusMessage: string
  connectionMode: 'p2p' | 'rpc'
  unlockedForMixing: boolean
  minimumBalanceDuffs: bigint
  minimumBalanceMet: boolean
  progress: CoinJoinProgressDTO
  averageRounds: number
  balances: CoinJoinBalancesDTO
  queueSize: number
  submittedDenominations: bigint[]
  sessions: CoinJoinSessionInfoDTO[]
  settings: CoinJoinSettingsDTO
  lastError: string | null
}

interface MixedUtxoDTO {
  txid: string
  vout: number
  satoshis: bigint
  address: string
  height: number
  timestamp: Date | null
  confirmations: number
  isLocked: boolean
  denominationDuffs: bigint
  rounds: number
  isFullyMixed: boolean
  isCollateral: boolean
}

// Mirrors MasternodeKeyChain, ImportedMasternodeKey, Masternode,
// OwnedCollateral, MasternodeShare and OwnedMasternodeShare in
// src/main/src/types/Masternode.
type MasternodeKeyRole = 'owner' | 'voting' | 'operator'

interface MasternodeShareDTO {
  ownerAddress: string
  amountDuffs: bigint
}

interface OwnedMasternodeShareDTO extends MasternodeShareDTO {
  keyIndex: number | null
  imported: boolean
  canSign: boolean
}

interface MasternodeCollateralDTO {
  proTxHash: string
  txid: string
  vout: number
  address: string | null
}

interface ImportedMasternodeKeyDTO {
  role: MasternodeKeyRole
  publicKey: string
  hasPrivateKey: boolean
}

// Mirrors SharedRegistrationPreview and its rows in src/main/src/types/Masternode.
interface SharedRegistrationShareDTO {
  index: number
  amountDuffs: bigint
  ownerAddress: string
  refundAddress: string | null
  rewardAddress: string | null
}

interface SharedRegistrationFundingInputDTO {
  index: number
  address: string
  amountDuffs: bigint
}

interface SharedRegistrationOutputDTO {
  address: string | null
  amountDuffs: bigint
  collateral: boolean
}

interface SharedRegistrationPayoutDTO {
  address: string | null
  reward: number
}

interface SharedRegistrationPreviewDTO {
  consentHash: string
  type: 'Regular' | 'Evo'
  collateral: { txid: string; vout: number }
  serviceAddress: string | null
  operatorPublicKey: string
  operatorReward: number
  votingAddress: string
  payouts: SharedRegistrationPayoutDTO[]
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  shares: SharedRegistrationShareDTO[]
  signableShares: number[]
  outputs: SharedRegistrationOutputDTO[]
  collateralDuffs: bigint
  warning: string | null
}

interface SharedRegistrationFundingPreviewDTO extends SharedRegistrationPreviewDTO {
  fundingInputs: SharedRegistrationFundingInputDTO[]
  fundingTotalDuffs: bigint
  unresolvedInputs: number
}

interface SharedRegistrationSignatureDTO {
  shareIndex: number
  signature: string
}

interface SharedRegistrationConsentResultDTO {
  preview: SharedRegistrationPreviewDTO
  signatures: SharedRegistrationSignatureDTO[]
}

// Mirrors MasternodeIdentityInfo; empty until Platform indexes the registration.
interface MasternodeIdentityInfoDTO {
  proTxHash: string
  role: 'owner' | 'voter'
  identifier: string
  usernames: string[]
  keys: Array<{
    keyId: number
    purpose: string
    securityLevel: string
    keyType: string
    data: string
    readOnly: boolean
    disabledAt: number | null
    contractBounds: { contractId: string; documentType: string | null } | null
  }>
  balance: { amount: bigint; usdAmount: string }
}

// Mirrors NetworkMasternode in src/main/src/types/Masternode: the network's own
// entry, with none of the wallet marks a MasternodeDTO adds.
interface NetworkMasternodeDTO {
  proTxHash: string
  type: string
  status: string
  posePenaltyScore: number | null
  collateralTxid: string | null
  collateralVout: number | null
  collateralAddress: string | null
  serviceAddress: string | null
  payeeAddress: string | null
  ownerAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  lastPaidBlock: number | null
  lastPaidTime: number | null
  registeredHeight: number | null
  isShared: boolean | null
  shares: MasternodeShareDTO[] | null
}

interface MasternodeDTO {
  proTxHash: string
  type: string
  status: string
  posePenaltyScore: number | null
  collateralTxid: string | null
  collateralVout: number | null
  collateralAddress: string | null
  serviceAddress: string | null
  payeeAddress: string | null
  ownerAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  ownerKeyIndex: number | null
  votingKeyIndex: number | null
  operatorKeyIndex: number | null
  importedRoles: MasternodeKeyRole[]
  importedSigningRoles: MasternodeKeyRole[]
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  lastPaidBlock: number | null
  lastPaidTime: number | null
  registeredHeight: number | null
  isShared: boolean | null
  shares: OwnedMasternodeShareDTO[] | null
  isWatchOnly?: boolean
  watchLabel?: string | null
}

interface WatchedMasternodeDTO {
  walletId: string
  proTxHash: string
  label: string | null
  addedAt: number
}

type MasternodeWithdrawalStatusDTO = 'pending' | 'sent' | 'failed'

interface MasternodeWithdrawalDTO {
  walletId: string
  id: string
  proTxHash: string
  identityId: string
  amountCredits: bigint
  destinationAddress: string
  status: MasternodeWithdrawalStatusDTO
  transitionHash: string | null
  error: string | null
  createdAt: number
  updatedAt: number
}

type MasternodeRewardSkipReasonDTO =
  | 'not_evonode'
  | 'shared'
  | 'no_identity'
  | 'no_transfer_key'
  | 'no_payout_address'
  | 'below_minimum'
  | 'insufficient_for_fee'

interface MasternodeRewardItemDTO {
  proTxHash: string
  identityId: string | null
  serviceAddress: string | null
  balanceCredits: bigint
  feeCredits: bigint | null
  claimableCredits: bigint
  payoutAddress: string | null
  transferKeyActive: boolean
  canWithdraw: boolean
  skipReason: MasternodeRewardSkipReasonDTO | null
}

interface MasternodeRewardsSummaryDTO {
  items: MasternodeRewardItemDTO[]
  totalCredits: bigint
  totalClaimableCredits: bigint
  withdrawableCount: number
}

type WithdrawAllDestinationDTO =
  | { kind: 'payout' }
  | { kind: 'address'; address: string }

interface WithdrawAllItemRequestDTO {
  proTxHash: string
  identityId: string
  amountCredits: bigint
  payoutAddress?: string | null
}

interface WithdrawAllItemResultDTO {
  proTxHash: string
  identityId: string
  status: 'sent' | 'failed' | 'skipped'
  amountCredits: bigint
  destinationAddress: string
  transitionHash: string | null
  error: string | null
  withdrawalId: string | null
}

interface WithdrawAllResultDTO {
  results: WithdrawAllItemResultDTO[]
  sentCount: number
  failedCount: number
  skippedCount: number
  totalWithdrawnCredits: bigint
}

type StandbyDissolveVariantDTO = 'full' | 'immediate'

interface SharedStandbyBundleDTO {
  kind: string
  version: number
  network: Network
  proTxHash: string
  shareIndex: number
  shareCount: number
  earlyPeriodBlocks: number
  earlyPenaltyDuffs: bigint
  feeDuffs: bigint
  fullValidFrom: number
  createdAt: number
  fullTxHex: string
  immediateTxHex: string | null
}

interface SharedStandbyCreateResultDTO {
  bundle: SharedStandbyBundleDTO
  json: string
  fileName: string
}

interface SharedStandbyFileInspectionDTO {
  valid: boolean
  network: Network | null
  proTxHash: string | null
  shareIndex: number | null
  shareCount: number | null
  earlyPenaltyDuffs: bigint | null
  feeDuffs: bigint | null
  fullValidFrom: number | null
  createdAt: number | null
  hasFull: boolean
  hasImmediate: boolean
  fullTxid: string | null
  immediateTxid: string | null
  recommendedVariant: StandbyDissolveVariantDTO | null
  fullValidNow: boolean
  currentHeight: number | null
  error: string | null
}

interface SharedStandbyBroadcastResultDTO {
  proTxHash: string
  variant: StandbyDissolveVariantDTO
  txid: string
  fee: bigint
  peersAcked: number
}

interface MasternodeKeyRotationPreviewDTO {
  proTxHash: string
  feeDuffs: bigint
  ownerAddress: string
  currentPayoutAddress: string | null
  nextPayoutAddress: string
  currentOperatorPublicKey: string
  nextOperatorPublicKey: string
  operatorUsesWalletKey: boolean
  currentVotingAddress: string
  nextVotingAddress: string
  votingUsesWalletKey: boolean
  operatorChanges: boolean
  votingChanges: boolean
  payoutChanges: boolean
  causesPoseBan: boolean
}

type MarketplaceViewDTO = 'forSale' | 'all'
type MarketplaceHistoryKindDTO = 'registered' | 'priceSet' | 'purchased' | 'transferred'

interface MarketplaceNameDTO {
  documentId: string
  label: string
  normalizedLabel: string
  fullName: string
  ownerId: string
  creatorId: string | null
  priceCredits: bigint | null
  createdAtMs: number | null
  updatedAtMs: number | null
  transferredAtMs: number | null
}

interface MarketplaceHistoryEventDTO {
  kind: MarketplaceHistoryKindDTO
  atMs: number
  priceCredits?: bigint
  seller?: string
  buyer?: string
  from?: string
  to?: string
}

interface MarketplaceBrowseQueryDTO {
  prefix?: string
  view?: MarketplaceViewDTO
  limit?: number
  startAfter?: string | null
}

interface MarketplaceBrowseResultDTO {
  items: MarketplaceNameDTO[]
  nextCursor: string | null
  scannedCount: number
}

interface MarketplaceDetailResultDTO {
  name: MarketplaceNameDTO
  history: MarketplaceHistoryEventDTO[]
}

interface MarketplaceTradeResultDTO {
  stHash: string
  name: MarketplaceNameDTO
}

interface PaymentRequestDTO {
  id: number
  walletId: string
  address: string
  amountDuffs: bigint | null
  label: string | null
  message: string | null
  lockIncoming: boolean
  createdAt: number
}

// Mirrors MasternodeRegistration and MasternodeRegistrationResult in
// src/main/src/types/Masternode.
interface MasternodeRegistrationDTO {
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

interface MasternodeRegistrationResultDTO {
  proTxHash: string
  fee: bigint
  peersAcked: number
}

// Mirrors MasternodeRegistrationPreview; a null key index is a caller-supplied key.
interface MasternodeRegistrationPreviewDTO {
  type: 'Regular' | 'Evo'
  collateral: { txid: string; vout: number }
  ownerAddress: string
  votingAddress: string
  operatorPublicKey: string
  serviceAddress: string | null
  payoutAddress: string
  operatorReward: number
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  ownerKeyIndex: number | null
  votingKeyIndex: number | null
  operatorKeyIndex: number | null
  inputs: PreviewEntry[]
  outputs: PreviewEntry[]
  feeDuffs: bigint
  unsignedHex: string
}

// Mirrors MasternodeRegistrarUpdate and MasternodeUpdateResult in
// src/main/src/types/Masternode, which says what each choice does.
interface MasternodeRegistrarUpdateDTO {
  operator: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; publicKey: string }
  voting: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; address: string }
  payoutAddress: string | null
}

// Mirrors MasternodeServiceUpdate and RevocationReason in
// src/main/src/types/Masternode. Both are signed by the operator key.
interface MasternodeServiceUpdateDTO {
  serviceAddress: string
  operatorPayoutAddress: string | null
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
}

type RevocationReasonDTO = 'notSpecified' | 'termination' | 'compromisedKeys' | 'changeOfKeys'

interface MasternodeUpdateResultDTO {
  txid: string
  fee: bigint
  peersAcked: number
}

// Mirrors Proposal, ProposalTally, VoteOutcome and VoteResult (with VoteRelay) in
// src/main/src/types/Governance.
interface ProposalDTO {
  hash: string
  name: string
  url: string
  paymentAddress: string
  paymentDuffs: bigint
  startEpoch: number
  endEpoch: number
  createdAt: number
  collateralHash: string
}

interface ProposalTallyDTO {
  yes: number
  no: number
  abstain: number
}

type MyProposalStatusDTO = 'waiting_confirmations' | 'ready_to_submit' | 'submitted' | 'active' | 'failed'

interface SuperblockDateDTO {
  height: number
  estimatedTime: number
  votingCutoffHeight: number
  votingCutoffEstimate: number
  cutoffSoon: boolean
  budgetDuffs: bigint
}

interface GovernanceClockInfoDTO {
  network: 'mainnet' | 'testnet'
  tipHeight: number
  tipTime: number
  superblockCycle: number
  maturityWindow: number
  cycleProgress: number
  lastSuperblock: number
  nextSuperblock: number
  blocksToSuperblock: number
  superblockEta: number
  votingCutoffHeight: number
  votingCutoffEstimate: number
  votingOpen: boolean
  budgetDuffs: bigint
  committedDuffs: bigint
  availableDuffs: bigint
  passingCount: number
  upcomingSuperblocks: SuperblockDateDTO[]
}

interface ProposalDraftDTO {
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  coins?: Array<{txid: string; vout: number}>
}

interface ProposalPreviewDTO {
  proposalHash: string
  dataJson: string
  dataHex: string
  govObjHex: string
  startEpoch: number
  endEpoch: number
  collateralFeeDuffs: bigint
  networkFeeDuffs: bigint
  totalDuffs: bigint
  createdAt: number
}

interface MyProposalDTO {
  walletId: string
  id: string
  proposalHash: string
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  startEpoch: number
  endEpoch: number
  collateralTxid: string | null
  govobjHex: string | null
  status: MyProposalStatusDTO
  error: string | null
  confirmations: number
  requiredConfirmations: number
  createdAt: number
  updatedAt: number
}

// Mirrors ContestedResource in src/main/src/types/Governance. Index values stay
// base64 of their serialized form, which is what a vote transition carries.
interface ContestedResourceDTO {
  contractId: string
  documentTypeName: string
  indexName: string
  indexValues: string[]
  // Text-decoded index values, null where the value is not text.
  indexValuesText: Array<string | null>
  endsAt: number
  vote: {
    contenders: Array<{identifier: string; votes: number}>
    lockVotes: number
    abstainVotes: number
    outcome: 'WonByIdentity' | 'Locked' | 'NoWinner' | null
    winner: string | null
  }
}

interface ContestedResourceVoteRequestDTO {
  contractId: string
  documentTypeName: string
  indexName: string
  indexValues: string[]
}

type ContestedResourceVoteChoiceDTO =
  | {kind: 'towardsIdentity'; identifier: string}
  | {kind: 'lock'}
  | {kind: 'abstain'}

type VoteOutcomeDTO = 'yes' | 'no' | 'abstain'

interface VoteResultDTO {
  proTxHash: string
  peers: number
  // How many of those peers served the vote back; 0 is a vote Core dropped.
  accepted: number
}

// Hand-maintained alongside definitions.ts, and deliberately a second
// declaration of src/main/src/types/Transaction: the three bundles do not share
// types. Amounts stay bigint — structured clone carries them as themselves.
interface TransactionInputDTO {
  value: string
  n: number
  addr: string
  prevTxId: string
  prevVout: number
  sequence: number
}

interface TransactionOutputDTO {
  value: string
  n: number
  address: string
  spentTxId: string
  spentIndex: number
  spentHeight: number
}

interface TransactionDTO {
  address: string
  type: string | null
  direction: number
  inAmount: bigint
  outAmount: bigint
  transferAmount: bigint
  usdAmount: string
  date: Date
  size: number
  blockHeight: number
  status: 'Pending' | 'Locked'
  walletId: string
  confirmations: number
  txid: string
  vin: TransactionInputDTO[]
  vout: TransactionOutputDTO[]
  instantLocked: boolean
  chainlocked: boolean
  isLocal: boolean | null
}

// Mirrors src/main/src/types/WalletHistory: both chains of one wallet, kept in
// separate lists because the two shapes share no field.
interface WalletHistoryDTO {
  core: TransactionDTO[]
  platform: PlatformTransactionDTO[]
  platformFailed: boolean
}

// Mirrors src/main/src/types/PlatformTransaction: amounts are credits, `hash`
// is a state transition hash, and nothing here is a TransactionDTO.
interface PlatformTransactionDTO {
  walletId: string
  hash: string
  type: string
  date: Date
  blockHeight: number | null
  status: 'SUCCESS' | 'FAIL' | null
  error: string | null
  gasCredits: bigint
  netCredits: bigint
  amountCredits: bigint
  sender: PlatformTransactionPartDTO[]
  recipient: PlatformTransactionPartDTO[]
}

// One participant in a transition and what it moved there.
interface PlatformTransactionPartDTO {
  source: string
  amount: bigint
}

// Mirrors src/main/src/types/PlatformToken.
type TokenSourceDTO = 'default' | 'added'
type TokenUnreadableReasonDTO = 'notFound' | 'unverified'
type TokenTransferDirectionDTO = 'received' | 'sent'

interface PlatformTokenInfoDTO {
  tokenId: string
  contractId: string
  position: number
  name: string
  pluralName: string
  decimals: number
  keepsTransferHistory: boolean
  transferable: boolean
  totalSupply: bigint | null
  source: TokenSourceDTO
}

interface PlatformTokenBalanceDTO {
  tokenId: string
  source: TokenSourceDTO
  token: PlatformTokenInfoDTO | null
  unreadable: TokenUnreadableReasonDTO | null
  balance: bigint | null
}

interface PlatformTokenTransferDTO {
  id: string
  direction: TokenTransferDirectionDTO
  counterparty: string
  amount: bigint
  createdAtMs: number | null
  publicNote: string | null
}

interface PlatformTokenHistoryDTO {
  token: PlatformTokenInfoDTO
  kept: boolean
  transfers: PlatformTokenTransferDTO[]
}

interface TransferPlatformTokenParamsDTO {
  fromIdentityId: string
  tokenId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

interface TransferPlatformTokenResultDTO {
  stHash: string
  tokenId: string
  fromIdentityId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

// Mirrors src/main/src/types/Security.
type AutoLockMinutes = 0 | 1 | 5 | 15 | 30 | 60
type QuickUnlockMode = 'none' | 'os' | 'pin'
type SessionSpendPurpose = 'spend' | 'secretReveal'
type SystemPowerLockReason = 'suspend' | 'lock-screen'

interface SecuritySettingsDTO {
  autoLockMinutes: AutoLockMinutes
  lockOnSleep: boolean
  spendingLimitDuffs: bigint
  quickUnlockMode: QuickUnlockMode
  hideBalancesOnLaunch: boolean
  osAuthAvailable: boolean
  osAuthProvider: string | null
  pinEnrolled: boolean
  osEnrolled: boolean
  pinLockedUntilMs: number | null
  pinFailedAttempts: number
  pinAttemptsUntilLockout: number
  sessionActive: boolean
  sessionSpentDuffs: bigint
}

interface SecuritySettingsUpdateDTO {
  autoLockMinutes?: AutoLockMinutes
  lockOnSleep?: boolean
  spendingLimitDuffs?: bigint
  quickUnlockMode?: QuickUnlockMode
  hideBalancesOnLaunch?: boolean
}

type EnrollQuickUnlockParamsDTO =
  | { walletId: string; password: string; mode: 'pin'; pin: string }
  | { walletId: string; password: string; mode: 'os' }

type UnlockWithQuickAuthParamsDTO =
  | { walletId: string; mode: 'pin'; pin: string }
  | { walletId: string; mode: 'os' }

interface QuickAuthResultDTO {
  ok: boolean
  error?: string
  waitSecs?: number
  lockedUntilMs?: number | null
  wiped?: boolean
  failedAttempts?: number
  attemptsUntilLockout?: number
}

interface SessionSpendAuthorizationDTO {
  authorized: boolean
  requirePassword: boolean
  remainingDuffs: bigint
  sessionSpentDuffs: bigint
  limitDuffs: bigint
  reason: 'authorized' | 'secretRevealAlwaysRequiresPassword' | 'noSession' | 'limitDisabled' | 'limitExceeded'
}
// Mirrors src/main/src/types/Backup.
type BackupFileKindDTO =
  | 'dwBackup'
  | 'walletDatBdb'
  | 'walletDatSqlite'
  | 'dumpWallet'
  | 'importDescriptorsJson'
  | 'psbt'
  | 'unknown'

type CoreExportFormatDTO = 'dumpWallet' | 'importDescriptorsJson'

interface BackupFileInspectionDTO {
  path: string
  kind: BackupFileKindDTO
  network: Network | null
  walletCount: number
  walletIds: string[]
  createdAt: number | null
  automatic: boolean
  encrypted: boolean | null
  appVersion: string | null
  keyCount: number | null
  hasHd: boolean | null
  error: string | null
}

interface AutomaticBackupEntryDTO {
  path: string
  fileName: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
  automatic: boolean
}

interface BackupFailureRecordDTO {
  walletId: string
  failedAt: number
  reason: string
}

interface BackupPolicyDTO {
  keep: number
  failures: BackupFailureRecordDTO[]
  directory: string
}

interface BackupResultDTO {
  path: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
}

interface RestoreBackupResultDTO {
  walletIds: string[]
  restoredTables: number
  restoredRows: number
  network: Network
}

interface CoreImportOptionsDTO {
  label?: string | null
  filePassphrase?: string | null
}

interface CoreImportResultDTO {
  walletId: string
  kind: BackupFileKindDTO
  network: Network
  labelsImported: number
  keysImported: number
  keysNotImported: number
  scriptsNotImported: number
  warnings: string[]
}

interface CoreExportResultDTO {
  path: string
  walletId: string
  format: CoreExportFormatDTO
  keyCount: number
  warnings: string[]
}

type NodeWarningCode = 'syncStalled' | 'noPeers' | 'platformContextUnavailable' | 'prereleaseBuild'

interface NodeWarningDTO {
  code: NodeWarningCode
  message: string
}

interface MasternodeCountsDTO {
  total: number
  enabled: number
}

type RescanStartDTO =
  | { kind: 'birth' }
  | { kind: 'genesis' }
  | { kind: 'height'; height: number }

interface RescanStateDTO {
  walletId: string
  active: boolean
  fromHeight: number
  currentHeight: number | null
  targetHeight: number | null
  startedAt: number | null
}

interface DetailedPeerInfoDTO {
  pool: string
  address: string
  host: string
  port: number
  direction: 'inbound' | 'outbound'
  userAgent: string | null
  protocolVersion: number | null
  startHeight: number | null
  pingMs: number | null
  connectedSince: number | null
  bytesSent: number | null
  bytesRecv: number | null
  services: bigint | null
  supportsCompactFilters: boolean
}

interface NodeInfoDTO {
  appVersion: string
  electronVersion: string
  chromeVersion: string
  nodeVersion: string
  protocolVersion: number
  userAgent: string
  network: Network
  connectionType: 'p2p' | 'rpc'
  peerMode: 'dynamic' | 'static' | null
  dataDir: string
  startupTime: number
  connectionsIn: number
  connectionsOut: number
  lockPeerCount: number
  filterCapablePeerCount: number
  syncPhase: string
  tipHeight: number | null
  tipHash: string | null
  estimatedChainHeight: number | null
  cfheadersHeight: number | null
  cfilterScanHeight: number | null
  matchedBlocksPending: number
  chainLockHeight: number | null
  masternodes: MasternodeCountsDTO | null
  evonodes: MasternodeCountsDTO | null
  listedMasternodeCount: number | null
  v24Active: boolean | null
  activeDapiUrls: string[]
  platformQuorumCount: number
  platformStatus: 'ready' | 'warming' | 'unavailable'
  warnings: NodeWarningDTO[]
  topWarning: NodeWarningDTO | null
  lastError: string | null
}

// Mirrors src/main/src/types/Updates.
type DisplayUnitDTO = 'DASH' | 'mDASH' | 'uDASH' | 'duffs'
type UpdateChannelDTO = 'stable' | 'candidate'
type UpdateCheckStatusDTO = 'idle' | 'upToDate' | 'updateAvailable' | 'rateLimited' | 'error'

interface UpdateReleaseInfoDTO {
  version: string
  tagName: string
  name: string | null
  htmlUrl: string
  publishedAt: string | null
  prerelease: boolean
  notes: string | null
}

interface UpdateSettingsDTO {
  enabled: boolean
  channel: UpdateChannelDTO
}

interface UpdateSettingsPatchDTO {
  enabled?: boolean
  channel?: UpdateChannelDTO
}

interface UpdateCheckResultDTO {
  status: UpdateCheckStatusDTO
  currentVersion: string
  channel: UpdateChannelDTO
  checkedAt: number
  latest: UpdateReleaseInfoDTO | null
  error: string | null
}

interface ProtocolCompatibilityDTO {
  supportedVersion: number
  networkVersion: number | null
  network: Network | null
  advisory: boolean
  releasesUrl: string
  checkedAt: number
}

// Mirrors src/main/src/types/Menu, which the bundles do not share.
type AppMenuCommand =
  | 'lock-wallet' | 'open-uri' | 'load-psbt' | 'export-transactions' | 'open-settings' | 'toggle-balances' | 'toggle-discreet-mode'
  | 'theme-system' | 'theme-light' | 'theme-dark'
  | 'zoom-in' | 'zoom-out' | 'zoom-reset'
  | 'go-dashboard' | 'go-transactions' | 'go-send' | 'go-receive' | 'go-addresses'
  | 'go-identities' | 'go-dashpay' | 'go-explore' | 'go-swap' | 'go-coinjoin' | 'go-tools' | 'go-back' | 'go-forward'
  | 'tools-sign-verify' | 'tools-psbt' | 'tools-console' | 'tools-information' | 'tools-peers' | 'tools-repair' | 'tools-address-book' | 'tools-walletconnect'
  | 'connection-settings' | 'application-logs' | 'toggle-advanced-mode' | 'check-for-updates' | 'generate-support-report' | 'about'

type AppMenuState = {
  unlocked: boolean
  advancedMode: boolean
  theme: 'system' | 'light' | 'dark'
  balancesHidden: boolean
  hiddenCommands: AppMenuCommand[]
}

type AppMenuModel = {
  customTitleBar: boolean
  items: Array<{ id: 'file' | 'edit' | 'view' | 'go' | 'tools' | 'help'; label: string }>
}

interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  os: string
  arch: string
  packaged: boolean
}

// Mirrors src/main/src/types/PaymentUri, which the bundles do not share.
type PaymentUriAddressClassDTO = 'core' | 'platform' | 'shielded' | 'invalid'

interface ParsedPaymentUriDTO {
  address: string
  addressClass: Exclude<PaymentUriAddressClassDTO, 'invalid'>
  amountDuffs: bigint | null
  label: string | null
  message: string | null
  memo: string | null
  user: string | null
}

type PaymentUriRejectionReasonDTO =
  | 'doubleSlash'
  | 'notDashUri'
  | 'unparsable'
  | 'invalidAddress'
  | 'invalidAmount'

type PaymentUriParseResultDTO =
  | { kind: 'accepted'; uri: ParsedPaymentUriDTO }
  | { kind: 'paymentRequest'; uri: string; host: string | null; fallback: ParsedPaymentUriDTO | null }
  | { kind: 'rejected'; reason: PaymentUriRejectionReasonDTO; detail?: string }

type Bip70MerchantDTO =
  | { kind: 'verified'; name: string }
  | { kind: 'unverified' }

interface Bip70OutputDTO {
  address: string
  amountDuffs: bigint
}

interface Bip70RequestDTO {
  id: string
  merchant: Bip70MerchantDTO
  requestHost: string
  memo: string | null
  outputs: Bip70OutputDTO[]
  totalDuffs: bigint
  expiresAt: number | null
  hasPaymentUrl: boolean
  paidTxid: string | null
}

type Bip70FailureReasonDTO =
  | 'invalidLink'
  | 'insecureUrl'
  | 'fetchFailed'
  | 'tooLarge'
  | 'malformed'
  | 'unsupportedSignature'
  | 'badSignature'
  | 'untrustedCertificate'
  | 'expired'
  | 'wrongNetwork'
  | 'unsupportedOutput'
  | 'invalidAmount'

type Bip70OpenResultDTO =
  | { kind: 'ready'; request: Bip70RequestDTO }
  | { kind: 'failed'; reason: Bip70FailureReasonDTO; detail?: string; expired?: boolean; fallback: ParsedPaymentUriDTO | null }

type Bip70AckResultDTO =
  | { kind: 'acknowledged'; memo: string | null }
  | { kind: 'notAcknowledged' }
  | { kind: 'noPaymentUrl' }

interface Bip70PaymentResultDTO {
  txid: string
  amount: bigint
  fee: bigint
  changeAddress: string | null
  peersAcked: number
  ack: Bip70AckResultDTO
}

interface QrScanResultDTO {
  texts: string[]
}

interface ScreenCaptureResultDTO {
  dataUrl: string
  width: number
  height: number
}

type DexDirectionDTO = 'buy' | 'sell'
type DexProviderDTO = 'near' | 'maya'
type DexOrderStatusDTO =
  | 'awaitingDeposit'
  | 'incomplete'
  | 'pending'
  | 'swapping'
  | 'completed'
  | 'refunded'
  | 'failed'
  | 'expired'

interface DexAssetDTO {
  id: string
  symbol: string
  name: string
  chain: string
  chainName: string
  decimals: number
  priceUsd: number
  nearAssetId: string | null
  mayaAssetId: string | null
  supportsBuy: boolean
  supportsSell: boolean
  halted: boolean
  exampleAddress: string | null
}

interface DexCatalogDTO {
  assets: DexAssetDTO[]
  dashPriceUsd: number
  mayaGlobalHalt: boolean
  nearError: string | null
  mayaError: string | null
}

interface DexQuoteRequestDTO {
  direction: DexDirectionDTO
  assetId: string
  amount: string
  address?: string | null
  dry?: boolean
}

interface DexQuoteDTO {
  direction: DexDirectionDTO
  provider: DexProviderDTO
  assetId: string
  fromAsset: string
  fromChain: string
  toAsset: string
  toChain: string
  fromAmount: string
  expectedToAmount: string
  minToAmount: string | null
  amountInDuffs: bigint | null
  expectedOutDuffs: bigint | null
  estimatedSeconds: number | null
  feeSummary: string | null
  assetPriceUsd: number
  requiresMemo: boolean
  depositAddress: string | null
  depositMemo: string | null
  expiresAt: number | null
}

interface DexQuoteComparisonDTO {
  best: DexQuoteDTO
  quotes: DexQuoteDTO[]
}

interface DexOrderDTO {
  walletId: string
  orderId: string
  provider: DexProviderDTO
  direction: DexDirectionDTO
  fromAsset: string
  fromChain: string
  toAsset: string
  toChain: string
  depositAddress: string
  depositMemo: string | null
  refundAddress: string | null
  recipientAddress: string
  amountIn: string
  expectedOut: string
  actualOut: string | null
  txid: string | null
  outboundTxHash: string | null
  explorerUrl: string | null
  refundReason: string | null
  status: DexOrderStatusDTO
  expiresAt: number | null
  createdAt: number
  updatedAt: number
}

interface CreateDexSwapOrderParamsDTO {
  direction: DexDirectionDTO
  provider?: DexProviderDTO
  assetId: string
  amount: string
  address?: string | null
}

interface ExecuteDexSellSwapParamsDTO {
  assetId: string
  provider?: DexProviderDTO
  amount: string
  destinationAddress: string
  amountInDuffs?: bigint | null
}

interface ExecuteDexSellSwapResultDTO {
  order: DexOrderDTO
  txid: string
  feeDuffs: bigint
  peersAcked: number
}
type ExploreNetDTO = 'mainnet' | 'testnet'
type ExploreSyncErrorDTO =
  | 'offline'
  | 'refused'
  | 'badMetadata'
  | 'tooLarge'
  | 'truncated'
  | 'corrupt'
  | 'checksum'
  | 'schema'
  | 'storage'

interface ExploreInstalledDTO {
  timestamp: number
  syncedAt: number
  merchants: number
  atms: number
  bytes: number
}

interface ExploreStatusDTO {
  consented: boolean
  installed: ExploreInstalledDTO | null
  directory: ExploreNetDTO
  sourceHost: string
  checkedAt: number | null
  lastError: ExploreSyncErrorDTO | null
}

interface ExploreCoordDTO {
  lat: number
  lon: number
}

interface ExploreBoundsDTO {
  south: number
  north: number
  west: number
  east: number
}

type ExploreMerchantScopeDTO = 'online' | 'nearby' | 'all'
type ExplorePaymentFilterDTO = 'any' | 'dash' | 'giftCard'
type ExploreSortDTO = 'distance' | 'name' | 'discount'
type ExploreMerchantKindDTO = 'online' | 'physical' | 'both'
type ExplorePaymentMethodDTO = 'dash' | 'giftCard'

interface ExploreMerchantQueryDTO {
  text: string
  scope: ExploreMerchantScopeDTO
  payment: ExplorePaymentFilterDTO
  at: ExploreCoordDTO | null
  radiusKm: number | null
  bounds: ExploreBoundsDTO | null
  territory: string | null
  sort: ExploreSortDTO
  offset: number
  limit: number
}

interface ExploreLocationDTO {
  id: number
  address: string[]
  city: string | null
  territory: string | null
  coord: ExploreCoordDTO
  distanceKm: number | null
  phone: string | null
}

interface ExploreMerchantSummaryDTO {
  merchantId: string
  rowId: number
  name: string
  kind: ExploreMerchantKindDTO
  payment: ExplorePaymentMethodDTO
  discountBps: number
  locations: number
  nearest: ExploreLocationDTO | null
  hasLogo: boolean
}

interface ExploreMerchantPageDTO {
  items: ExploreMerchantSummaryDTO[]
  total: number
  offset: number
}

interface ExploreProviderOfferDTO {
  provider: string
  discountBps: number
  denominations: string
}

interface ExploreMerchantDetailDTO {
  summary: ExploreMerchantSummaryDTO
  website: string | null
  phone: string | null
  providers: ExploreProviderOfferDTO[]
  locations: ExploreLocationDTO[]
}

type ExploreAtmFilterDTO = 'any' | 'buy' | 'sell'
type ExploreAtmKindDTO = 'buy' | 'sell' | 'buyAndSell'

interface ExploreAtmQueryDTO {
  text: string
  filter: ExploreAtmFilterDTO
  at: ExploreCoordDTO | null
  radiusKm: number | null
  bounds: ExploreBoundsDTO | null
  sort: ExploreSortDTO
  offset: number
  limit: number
}

interface ExploreAtmSummaryDTO {
  id: number
  name: string
  manufacturer: string | null
  kind: ExploreAtmKindDTO
  address: string[]
  city: string | null
  territory: string | null
  postcode: string | null
  coord: ExploreCoordDTO
  distanceKm: number | null
  phone: string | null
  hasWebsite: boolean
}

interface ExploreAtmPageDTO {
  items: ExploreAtmSummaryDTO[]
  total: number
  offset: number
}

interface ExplorePlaceDTO {
  label: string
  coord: ExploreCoordDTO
}

type ExploreRowKindDTO = 'merchant' | 'atm'
type ExploreActionDTO = 'website' | 'call' | 'directions'
type BuyProviderDTO = 'topper' | 'uphold' | 'coinbase' | 'kraken' | 'faucet'

interface MapTileResultDTO {
  dataUrl: string
  cached: boolean
}

interface AppMenuBridge {
  getModel(): Promise<AppMenuModel>
  popup(id: AppMenuModel['items'][number]['id'], x: number, y: number): Promise<void>
  setState(state: AppMenuState): Promise<void>
  setTitleBarColors(c: { color: string; symbolColor: string }): Promise<void>
  getAppInfo(): Promise<AppInfo>
  onCommand(cb: (command: AppMenuCommand) => void): () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: unknown
    electronAPI: {
      createWallet: (seedphrase: string, network: Network, password: string) => Promise<string>
      verifyWalletPassword: (walletId: string, password: string) => Promise<boolean>
      exportMnemonic: (walletId: string, password: string) => Promise<string>
      exportKeyByAddress: (walletId: string, address: string, password: string) => Promise<unknown>
      verifyWalletMnemonic: (walletId: string, mnemonic: string) => Promise<boolean>
      resetWalletPassword: (walletId: string, mnemonic: string, newPassword: string) => Promise<boolean>
      getAddresses: (walletId: string) => Promise<unknown>
      addWalletAddress: (walletId: string, isChange: boolean) => Promise<string>
      getReceiveAddress: (walletId: string) => Promise<string | null>
      getStatus: () => Promise<unknown>
      getAllWallets: () => Promise<unknown>
      getTransactions: (walletId: string) => Promise<WalletHistoryDTO>
      getTransactionNotes: (walletId: string) => Promise<TransactionNoteDTO[]>
      setTransactionNote: (walletId: string, txid: string, note: string | null, taxCategory: TaxCategoryDTO | null) => Promise<TransactionNoteDTO | null>
      getTransactionByHash: (hash: string, network: Network) => Promise<TransactionDTO>
      getBalance: (address: string | string[], network: Network) => Promise<unknown>
      getIdentities: (walletId: string) => Promise<unknown>
      getMasternodes: (walletId: string) => Promise<MasternodeDTO[] | null>
      getMasternodeIdentities: (walletId: string) => Promise<MasternodeIdentityInfoDTO[]>
      getMasternodeCollaterals: (walletId: string) => Promise<MasternodeCollateralDTO[]>
      getImportedMasternodeKeys: (walletId: string) => Promise<ImportedMasternodeKeyDTO[]>
      getUnmatchedImportedMasternodeKeys: (walletId: string) => Promise<ImportedMasternodeKeyDTO[] | null>
      checkMasternodeKey: (walletId: string, role: MasternodeKeyRole, privateKey: string) => Promise<NetworkMasternodeDTO[] | null>
      importMasternodeKey: (walletId: string, role: MasternodeKeyRole, privateKey: string, password?: string) => Promise<MasternodeDTO[] | null>
      removeMasternodeKey: (walletId: string, key: ImportedMasternodeKeyDTO) => Promise<void>
      signAndBroadcastMasternodeRegistration: (walletId: string, unsignedHex: string, password: string) => Promise<MasternodeRegistrationResultDTO>
      previewMasternodeRegistration: (walletId: string, registration: MasternodeRegistrationDTO) => Promise<MasternodeRegistrationPreviewDTO>
      previewSharedMasternodeRegistration: (walletId: string, txHex: string) => Promise<SharedRegistrationFundingPreviewDTO>
      signSharedMasternodeRegistrationConsent: (walletId: string, txHex: string, password: string) => Promise<SharedRegistrationConsentResultDTO>
      updateMasternodeRegistrar: (walletId: string, proTxHash: string, update: MasternodeRegistrarUpdateDTO, password: string) => Promise<MasternodeUpdateResultDTO>
      updateMasternodeService: (walletId: string, proTxHash: string, update: MasternodeServiceUpdateDTO, password: string) => Promise<MasternodeUpdateResultDTO>
      revokeMasternode: (walletId: string, proTxHash: string, reason: RevocationReasonDTO, password: string) => Promise<MasternodeUpdateResultDTO>
      dissolveSharedMasternode: (walletId: string, proTxHash: string, password: string) => Promise<MasternodeUpdateResultDTO>
      addWatchedMasternode: (walletId: string, proTxHash: string, label?: string | null) => Promise<WatchedMasternodeDTO>
      removeWatchedMasternode: (walletId: string, proTxHash: string) => Promise<void>
      getMasternodeRewardsSummary: (walletId: string) => Promise<MasternodeRewardsSummaryDTO>
      withdrawAllMasternodeRewards: (walletId: string, items: WithdrawAllItemRequestDTO[], destination: WithdrawAllDestinationDTO, password: string) => Promise<WithdrawAllResultDTO>
      getMasternodeWithdrawals: (walletId: string, proTxHash?: string | null) => Promise<MasternodeWithdrawalDTO[]>
      createSharedStandbyDissolve: (walletId: string, proTxHash: string, password: string) => Promise<SharedStandbyCreateResultDTO>
      inspectSharedStandbyFile: (walletId: string, json: string) => Promise<SharedStandbyFileInspectionDTO>
      broadcastSharedStandbyDissolve: (walletId: string, json: string, variant?: StandbyDissolveVariantDTO) => Promise<SharedStandbyBroadcastResultDTO>
      previewMasternodeKeyRotation: (walletId: string, proTxHash: string, update: MasternodeRegistrarUpdateDTO) => Promise<MasternodeKeyRotationPreviewDTO>
      getGovernanceProposals: (walletId: string) => Promise<ProposalDTO[] | null>
      refreshGovernance: (walletId: string, proposalHash?: string) => Promise<void>
      getGovernanceClockInfo: (walletId: string) => Promise<GovernanceClockInfoDTO>
      getMyProposals: (walletId: string) => Promise<MyProposalDTO[]>
      previewProposal: (walletId: string, draft: ProposalDraftDTO) => Promise<ProposalPreviewDTO>
      createProposal: (walletId: string, draft: ProposalDraftDTO, password: string) => Promise<MyProposalDTO>
      submitProposalObject: (walletId: string, id: string) => Promise<MyProposalDTO>
      dismissMyProposal: (walletId: string, id: string) => Promise<boolean>
      getProposalTally: (walletId: string, proposalHash: string) => Promise<ProposalTallyDTO | null>
      getContestedResources: (walletId: string) => Promise<ContestedResourceDTO[]>
      voteContestedResource: (walletId: string, proTxHash: string, resource: ContestedResourceVoteRequestDTO, choice: ContestedResourceVoteChoiceDTO, password: string) => Promise<{stHash: string}>
      voteProposal: (walletId: string, proposalHash: string, outcome: VoteOutcomeDTO, proTxHashes: string[], password: string) => Promise<VoteResultDTO[]>
      getUsernames: (walletId: string) => Promise<unknown>
      refreshDashPay: (walletId: string) => Promise<void>
      registerUsername: (walletId: string, identifier: string, label: string, password: string) => Promise<unknown>
      updateIdentityKeys: (walletId: string, identifier: string, update: IdentityKeysUpdate, password: string) => Promise<string>
      getIdentityPrivateKeys: (walletId: string, identifier: string, password: string) => Promise<unknown>
      searchUsernames: (walletId: string, prefix: string) => Promise<unknown>
      getDashPayContacts: (walletId: string) => Promise<unknown>
      sendDashPayContactRequest: (walletId: string, identifier: string, recipient: string, password: string) => Promise<unknown>
      sendDashPayPayment: (walletId: string, identifier: string, contactId: string, amountDuffs: bigint, password: string) => Promise<unknown>
      getDashPayPayments: (walletId: string, identifier: string, contactId: string) => Promise<unknown>
      getIdentityBalance: (identifier: string) => Promise<bigint>
      getIdentityNonce: (identifier: string) => Promise<bigint>
      getIdentityTokenBalances: (walletId: string, identityId: string | null) => Promise<PlatformTokenBalanceDTO[]>
      addWatchedToken: (walletId: string, tokenId: string) => Promise<PlatformTokenInfoDTO>
      removeWatchedToken: (walletId: string, tokenId: string) => Promise<void>
      getTokenTransferHistory: (walletId: string, identityId: string, tokenId: string) => Promise<PlatformTokenHistoryDTO>
      transferPlatformToken: (walletId: string, params: TransferPlatformTokenParamsDTO, password: string) => Promise<TransferPlatformTokenResultDTO>
      getPlatformAddresses: (walletId: string) => Promise<unknown>
      addPlatformAddress: (walletId: string) => Promise<unknown>
      deleteWallet: (walletId: string) => Promise<void>
      selectWallet: (walletId: string) => Promise<void>
      getWalletBalance: (walletId: string) => Promise<unknown>
      setAddressLabel: (walletId: string, address: string, label: string) => Promise<void>
      setWalletLabel: (walletId: string, label: string | null) => Promise<void>
      sendTransaction: (walletId: string, recipients: CoreRecipient[], password: string, source?: CoreSpendSource, changeTo?: string) => Promise<unknown>
      signTransaction: (walletId: string, txHex: string, inputs: SignTransactionInput[], password: string) => Promise<string>
      signMessage: (walletId: string, address: string, message: string, password: string) => Promise<string>
      verifyMessage: (address: string, message: string, signature: string, network: Network) => Promise<VerifyMessageResultDTO>
      createPsbt: (walletId: string, recipients: CoreRecipient[], source?: CoreSpendSource, changeTo?: string) => Promise<CreatePsbtResultDTO>
      decodePsbt: (walletId: string | null, input: string | Uint8Array) => Promise<DecodePsbtResultDTO>
      signPsbt: (walletId: string, input: string | Uint8Array, password: string) => Promise<SignPsbtResultDTO>
      combinePsbts: (walletId: string | null, inputs: Array<string | Uint8Array>) => Promise<DecodePsbtResultDTO>
      finalizePsbt: (walletId: string | null, input: string | Uint8Array) => Promise<FinalizePsbtResultDTO>
      broadcastPsbt: (walletId: string, input: string | Uint8Array) => Promise<BroadcastPsbtResultDTO>
      openPsbtFile: () => Promise<PsbtFileResultDTO | null>
      savePsbtFile: (bytes: Uint8Array, suggestedName: string) => Promise<boolean>
      executeConsoleCommand: (walletId: string | null, line: string, password?: string) => Promise<ConsoleExecuteResultDTO>
      listConsoleCommands: () => Promise<ConsoleCommandInfoDTO[]>
      getNodeInfo: (walletId: string) => Promise<NodeInfoDTO>
      getDetailedPeers: (network: Network) => Promise<DetailedPeerInfoDTO[]>
      rotatePeers: (network: Network) => Promise<number>
      startWalletRescan: (walletId: string, start: RescanStartDTO) => Promise<RescanStateDTO>
      cancelWalletRescan: (walletId: string) => Promise<RescanStateDTO>
      getRescanState: (walletId: string) => Promise<RescanStateDTO>
      dropUnconfirmedTransactions: (walletId: string) => Promise<number>
      abandonTransaction: (walletId: string, txid: string) => Promise<boolean>
      getTxLockStatus: (walletId: string, txid: string) => Promise<unknown>
      estimateFee: (walletId: string, operation: string, params: unknown) => Promise<{ feeCredits: bigint | null; feeDuffs: bigint | null; maxDuffs: bigint | null; maxPerTx: bigint | null; noteLimit: number | null }>
      previewTransaction: (walletId: string, operation: string, params: unknown) => Promise<{ inputs: PreviewEntry[]; outputs: PreviewEntry[]; feeDuffs: bigint | null; feeCredits: bigint | null; unsignedHex: string | null }>
      sendPlatformTransfer: (walletId: string, source: PlatformSpendSource | null, recipients: PlatformRecipient[], password: string) => Promise<unknown>
      topUpIdentityFromAddresses: (walletId: string, identityId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string) => Promise<unknown>
      withdrawPlatformCredits: (walletId: string, source: PlatformSpendSource | null, toCoreAddress: string, amountCredits: bigint, password: string) => Promise<unknown>
      sendIdentityCredits: (walletId: string, identityId: string, toAddress: string, amountCredits: bigint, password: string) => Promise<unknown>
      transferIdentityCredits: (walletId: string, fromIdentityId: string, toIdentityId: string, amountCredits: bigint, password: string) => Promise<unknown>
      withdrawIdentityCredits: (walletId: string, identityId: string, toCoreAddress: string, amountCredits: bigint, password: string) => Promise<unknown>
      createIdentityFromAddresses: (walletId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string) => Promise<unknown>
      startAssetLockFunding: (walletId: string, toPlatformAddress: string, amountDuffs: bigint, password: string, kind?: string, source?: CoreSpendSource) => Promise<unknown>
      getAssetLockFundingState: (walletId: string) => Promise<unknown>
      resumeAssetLockFunding: (walletId: string, password: string) => Promise<unknown>
      dismissAssetLockFunding: (walletId: string) => Promise<unknown>
      shieldToPool: (walletId: string, source: PlatformSpendSource | null, toAddress: string, amountCredits: bigint, password: string) => Promise<{ stHash: string; amountCredits: bigint; fromAddress: string }>
      broadcastTransaction: (txHex: string) => Promise<unknown>
      getPreferences: () => Promise<unknown>
      setLanguage: (language: string) => Promise<void>
      setDisplayUnit: (displayUnit: DisplayUnitDTO) => Promise<void>
      getUpdateSettings: () => Promise<UpdateSettingsDTO>
      setUpdateSettings: (patch: UpdateSettingsPatchDTO) => Promise<UpdateSettingsDTO>
      checkForUpdates: (force?: boolean) => Promise<UpdateCheckResultDTO>
      getProtocolCompatibility: (walletId?: string | null) => Promise<ProtocolCompatibilityDTO>
      setLogLevel: (level: string) => Promise<void>
      setFiatCurrency: (currency: string) => Promise<void>
      setConnectionType: (connectionType: 'p2p' | 'rpc') => Promise<void>
      setPlatformFeeMultiplier: (operation: string, multiplier: number) => Promise<void>
      setCoreFeeMultiplier: (coreFeeMultiplier: number) => Promise<void>
      getCollectMetrics: () => Promise<boolean>
      setCollectMetrics: (collectMetrics: boolean) => Promise<void>
      getConnectedPeers: () => Promise<unknown>
      setPeerMode: (mode: 'dynamic' | 'static') => Promise<void>
      pushStaticPeer: (network: Network, peer: string) => Promise<unknown>
      removeStaticPeer: (network: Network, peer: string) => Promise<unknown>
      getStaticPeers: (network: Network) => Promise<unknown>
      setBannedPeers: (network: Network, peers: string[]) => Promise<void>
      getBannedPeers: (network: Network) => Promise<unknown>
      setDnsSeeds: (network: Network, seeds: string[]) => Promise<void>
      getDnsSeeds: (network: Network) => Promise<unknown>
      setDynamicPeers: (network: Network, peers: string[]) => Promise<void>
      getDynamicPeers: (network: Network) => Promise<unknown>
      setDapiMode: (mode: 'dynamic' | 'static') => Promise<void>
      setDapiUrls: (network: Network, dapiUrls: string[]) => Promise<void>
      getDapiUrls: (network: Network) => Promise<unknown>
      getActiveDapiUrls: (network: Network) => Promise<unknown>
      resetPreferences: () => Promise<void>
      startWalletSync: (walletId: string) => Promise<void>
      stopWalletSync: () => Promise<void>
      resetWalletSync: (network: Network) => Promise<void>
      getUtxos: (walletId: string) => Promise<SelectableUtxoDTO[]>
      setUtxoLocked: (walletId: string, txid: string, vout: number, locked: boolean) => Promise<void>
      hasSyncProgress: (walletId: string) => Promise<boolean>
      getExchangeRates: () => Promise<unknown>
      getDexAssets: (walletId: string) => Promise<DexCatalogDTO>
      getDexQuote: (walletId: string, request: DexQuoteRequestDTO) => Promise<DexQuoteComparisonDTO>
      createDexSwapOrder: (walletId: string, params: CreateDexSwapOrderParamsDTO) => Promise<DexOrderDTO>
      executeDexSellSwap: (walletId: string, params: ExecuteDexSellSwapParamsDTO, password: string) => Promise<ExecuteDexSellSwapResultDTO>
      getDexOrders: (walletId: string) => Promise<DexOrderDTO[]>
      refreshDexOrderStatus: (walletId: string, orderId: string) => Promise<DexOrderDTO>
      saveTextFile: (defaultFileName: string, content: string) => Promise<boolean>
      listLogFiles: () => Promise<{ name: string; size: number; modifiedAt: number; rotated: boolean }[]>
      getLogFile: (name: string) => Promise<{ name: string; content: string; size: number; modifiedAt: number; rotated: boolean }>
      showLogFileInFolder: (name: string) => Promise<void>
      createWalletBackup: (walletId: string, password: string, targetPath?: string) => Promise<BackupResultDTO | null>
      inspectWalletFile: (filePath?: string) => Promise<BackupFileInspectionDTO | null>
      restoreWalletBackup: (filePath: string, passphrase: string, expectedNetwork?: Network) => Promise<RestoreBackupResultDTO>
      listAutomaticBackups: (walletId?: string) => Promise<AutomaticBackupEntryDTO[]>
      getBackupPolicy: () => Promise<BackupPolicyDTO>
      setBackupPolicy: (keep: number) => Promise<BackupPolicyDTO>
      openBackupsFolder: () => Promise<string>
      importDashCoreWallet: (filePath: string, network: Network, password: string, options?: CoreImportOptionsDTO) => Promise<CoreImportResultDTO>
      exportDashCoreWallet: (walletId: string, format: CoreExportFormatDTO, password: string, targetPath?: string) => Promise<CoreExportResultDTO | null>
      getContacts: (network?: Network) => Promise<unknown>
      addContact: (label: string, address: string, network: Network) => Promise<void>
      deleteContact: (id: number) => Promise<void>
      createPaymentRequest: (walletId: string, address: string, amountDuffs: bigint | null, label: string | null, message: string | null, lockIncoming?: boolean) => Promise<void>
      getPaymentRequests: (walletId: string) => Promise<PaymentRequestDTO[]>
      deletePaymentRequest: (walletId: string, id: number) => Promise<void>
      getShieldedStatus: () => Promise<{ prover: 'idle' | 'preparing' | 'ready' | 'error'; ready: boolean; error: string | null }>
      getShieldedPoolInfo: (network: Network) => Promise<{ poolState: bigint | null; notesCount: bigint | null }>
      getShieldedNotesInfo: (walletId: string) => Promise<{ undecodedCount: number }>
      startShieldedSync: (walletId: string, password: string) => Promise<{ phase: 'idle' | 'syncing' | 'recovering' | 'done' | 'error'; fetched: number; total: number; balance: bigint | null; notes: { index: number; amount: bigint; spent: boolean }[]; error: string | null; syncedAt: number | null }>
      getShieldedSyncState: (walletId: string) => Promise<{ phase: 'idle' | 'syncing' | 'recovering' | 'done' | 'error'; fetched: number; total: number; balance: bigint | null; notes: { index: number; amount: bigint; spent: boolean }[]; error: string | null; syncedAt: number | null }>
      refreshShieldedSpentNotes: (walletId: string) => Promise<{ phase: 'idle' | 'syncing' | 'recovering' | 'done' | 'error'; fetched: number; total: number; balance: bigint | null; notes: { index: number; amount: bigint; spent: boolean }[]; error: string | null; syncedAt: number | null }>
      startShieldedTransfer: (walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource) => Promise<{ phase: 'idle' | 'syncing' | 'proving' | 'broadcasting' | 'done' | 'error'; fetched: number; total: number; stHash: string | null; error: string | null }>
      startShieldedUnshield: (walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource) => Promise<{ phase: 'idle' | 'syncing' | 'proving' | 'broadcasting' | 'done' | 'error'; fetched: number; total: number; stHash: string | null; error: string | null }>
      startShieldedWithdrawal: (walletId: string, coreAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource) => Promise<{ phase: 'idle' | 'syncing' | 'proving' | 'broadcasting' | 'done' | 'error'; fetched: number; total: number; stHash: string | null; error: string | null }>
      startShieldedIdentityCreate: (walletId: string, denominationCredits: bigint, password: string) => Promise<{ phase: 'idle' | 'syncing' | 'proving' | 'broadcasting' | 'done' | 'error'; fetched: number; total: number; stHash: string | null; identityId: string | null; error: string | null }>
      getShieldedSpendState: (walletId: string) => Promise<{ phase: 'idle' | 'syncing' | 'proving' | 'broadcasting' | 'done' | 'error'; fetched: number; total: number; stHash: string | null; identityId: string | null; error: string | null }>
      getShieldedAddress: (walletId: string, password?: string) => Promise<string | null>
      getShieldedAddresses: (walletId: string, password?: string) => Promise<string[] | null>
      addShieldedAddress: (walletId: string, password: string) => Promise<string[]>
      getSecuritySettings: (walletId?: string | null) => Promise<SecuritySettingsDTO>
      setSecuritySettings: (update: SecuritySettingsUpdateDTO, walletId?: string | null) => Promise<SecuritySettingsDTO>
      enrollQuickUnlock: (params: EnrollQuickUnlockParamsDTO) => Promise<QuickAuthResultDTO>
      disableQuickUnlock: (walletId?: string | null, mode?: 'os' | 'pin') => Promise<SecuritySettingsDTO>
      unlockWithQuickAuth: (params: UnlockWithQuickAuthParamsDTO) => Promise<QuickAuthResultDTO>
      checkSessionSpendAuthorization: (walletId: string, amountDuffs: bigint, purpose?: SessionSpendPurpose, consume?: boolean) => Promise<SessionSpendAuthorizationDTO>
      clearUnlockSession: (walletId?: string | null) => Promise<void>
      onSystemLock: (cb: (reason: SystemPowerLockReason) => void) => () => void
      parsePaymentUri: (uri: string, network: Network) => Promise<PaymentUriParseResultDTO>
      openBip70Request: (walletId: string, uri: string) => Promise<Bip70OpenResultDTO>
      submitBip70Payment: (walletId: string, requestId: string, password: string) => Promise<Bip70PaymentResultDTO>
      scanQrFromFile: () => Promise<QrScanResultDTO | null>
      scanQrFromImage: (data: Uint8Array) => Promise<QrScanResultDTO>
      captureScreenForQr: () => Promise<ScreenCaptureResultDTO | null>
      browseMarketplaceUsernames: (walletId: string, query?: MarketplaceBrowseQueryDTO) => Promise<MarketplaceBrowseResultDTO>
      getUsernameMarketplaceDetail: (walletId: string, normalizedLabel: string) => Promise<MarketplaceDetailResultDTO | null>
      setUsernamePrice: (walletId: string, identityId: string, documentId: string, priceCredits: bigint | null, password: string) => Promise<MarketplaceTradeResultDTO>
      purchaseUsername: (walletId: string, buyerIdentityId: string, documentId: string, priceCredits: bigint, password: string) => Promise<MarketplaceTradeResultDTO>
      transferUsername: (walletId: string, ownerIdentityId: string, documentId: string, recipientIdentityId: string, password: string) => Promise<MarketplaceTradeResultDTO>
      getExploreStatus: (network: Network) => Promise<ExploreStatusDTO>
      setExploreConsent: (agreed: boolean, network: Network) => Promise<ExploreStatusDTO>
      syncExploreDirectory: (network: Network, force?: boolean) => Promise<ExploreStatusDTO>
      queryExploreMerchants: (network: Network, query: ExploreMerchantQueryDTO) => Promise<ExploreMerchantPageDTO>
      queryExploreAtms: (network: Network, query: ExploreAtmQueryDTO) => Promise<ExploreAtmPageDTO>
      getExploreMerchantDetail: (network: Network, merchantId: string, at?: ExploreCoordDTO | null) => Promise<ExploreMerchantDetailDTO | null>
      fetchExploreLogo: (network: Network, merchantId: string) => Promise<string | null>
      fetchMapTile: (z: number, x: number, y: number) => Promise<MapTileResultDTO | null>
      openExploreAction: (network: Network, kind: ExploreRowKindDTO, id: number, action: ExploreActionDTO) => Promise<void>
      openBuyDashProvider: (provider: BuyProviderDTO, network: Network) => Promise<void>
      queryExplorePlaces: (network: Network, text: string) => Promise<ExplorePlaceDTO[]>
      getGiftCardProviders: (walletId: string) => Promise<GiftCardProviderStatusDTO[]>
      setGiftCardProviderEnabled: (walletId: string, provider: GiftCardProviderIdDTO, enabled: boolean) => Promise<GiftCardProviderStatusDTO[]>
      giftCardRequestAuthCode: (walletId: string, provider: GiftCardEmailProviderIdDTO, email: string) => Promise<GiftCardAuthResultDTO>
      giftCardVerifyAuthCode: (walletId: string, provider: GiftCardEmailProviderIdDTO, email: string, code: string) => Promise<GiftCardAuthResultDTO>
      giftCardStartBitrefillOAuth: (walletId: string) => Promise<GiftCardAuthResultDTO>
      giftCardSignOut: (walletId: string, provider: GiftCardProviderIdDTO) => Promise<GiftCardAuthResultDTO>
      getGiftCardCatalog: (walletId: string, query?: string) => Promise<GiftCardCatalogResultDTO>
      createGiftCardQuote: (walletId: string, params: CreateGiftCardQuoteParamsDTO) => Promise<GiftCardQuoteDTO>
      purchaseGiftCard: (walletId: string, params: PurchaseGiftCardParamsDTO) => Promise<GiftCardOrderDTO>
      getGiftCardOrders: (walletId: string) => Promise<GiftCardOrderDTO[]>
      refreshGiftCardOrder: (walletId: string, provider: GiftCardProviderIdDTO, orderId: string) => Promise<GiftCardOrderDTO>
      getCoinJoinStatus: (walletId: string) => Promise<CoinJoinStatusDTO>
      getCoinJoinSettings: (walletId: string) => Promise<CoinJoinSettingsDTO>
      setCoinJoinSettings: (walletId: string, patch: CoinJoinSettingsPatchDTO) => Promise<CoinJoinSettingsDTO>
      startCoinJoinMixing: (walletId: string, password: string) => Promise<CoinJoinStatusDTO>
      stopCoinJoinMixing: (walletId: string) => Promise<CoinJoinStatusDTO>
      getMixedUtxos: (walletId: string) => Promise<MixedUtxoDTO[]>
      onDeepLinkUri: (cb: (uri: string) => void) => () => void
      getDashPayProfile: (walletId: string, identifier: string) => Promise<unknown>
      updateDashPayProfile: (walletId: string, identifier: string, update: { displayName: string | null; publicMessage: string | null; avatarUrl: string | null; avatarHash: string | null; avatarFingerprint: string | null }, password: string) => Promise<unknown>
      fetchAvatarPreview: (url: string) => Promise<unknown>
      getTipAddresses: (walletId: string, identifier: string) => Promise<unknown>
      setTipAddress: (walletId: string, identifier: string, kind: 'core' | 'platform' | 'shielded', address: string | null, password: string) => Promise<unknown>
      getDashPayNotifications: (walletId: string) => Promise<unknown[]>
      markDashPayNotificationsRead: (walletId: string, ids?: string[]) => Promise<unknown[]>
      inspectAppConnectUri: (walletId: string, uri: string) => Promise<unknown>
      approveAppConnect: (walletId: string, identifier: string, uri: string, password: string) => Promise<unknown>
      getConnectedApps: (walletId: string) => Promise<unknown[]>
      disconnectApp: (walletId: string, grantId: string, password: string) => Promise<unknown[]>
      stashDashPayLink: (network: Network, uri: string) => Promise<unknown>
      listStashedLinks: (network: Network) => Promise<unknown[]>
      inspectInvitation: (walletId: string, input: string) => Promise<unknown>
      claimInvitation: (walletId: string, input: string, desiredUsername: string | null, password: string) => Promise<unknown>
      getWalletConnectStatus: (walletId?: string | null) => Promise<unknown>
      setWalletConnectConfig: (update: { enabled?: boolean; projectId?: string | null }) => Promise<unknown>
      pairWalletConnectUri: (walletId: string, uri: string) => Promise<unknown>
      approveWalletConnectProposal: (walletId: string, handle: string, identityIds?: string[]) => Promise<unknown>
      rejectWalletConnectProposal: (handle: string) => Promise<void>
      disconnectWalletConnectSession: (walletId: string, topic: string) => Promise<void>
      getWalletConnectSessions: (walletId: string) => Promise<unknown[]>
      getPendingWalletConnectRequests: (walletId: string) => Promise<unknown[]>
      respondWalletConnectRequest: (walletId: string, params: { topic: string; id: number; approved: boolean; identityId?: string; password?: string }) => Promise<void>
      listConnectedTrezorDevices: () => Promise<TrezorDiscoveryResultDTO>
      pairTrezorWallet: (network: Network, label?: string | null) => Promise<TrezorPairResultDTO>
      verifyTrezorAddress: (walletId: string, addressIndex: number) => Promise<TrezorVerifyAddressResultDTO>
      signTrezorTransaction: (walletId: string, psbt: string | Uint8Array) => Promise<TrezorSignTransactionResultDTO>
      signTrezorMessage: (walletId: string, address: string, message: string) => Promise<string>
      submitTrezorPin: (promptId: string, positions: string) => Promise<void>
      submitTrezorPassphrase: (promptId: string, passphrase: string, confirmation?: string | null) => Promise<void>
      cancelTrezorRequest: (promptId?: string | null) => Promise<void>
      getTrezorPromptState: () => Promise<TrezorPromptStateDTO>
    }
    darkMode: {
      get: () => Promise<boolean>
      system: () => Promise<void>
      onChange: (callback: (isDark: boolean) => void) => void
    }
    appMenu: AppMenuBridge
  }
}

type GiftCardProviderIdDTO = 'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill'
type GiftCardEmailProviderIdDTO = 'ctx' | 'piggy' | 'cardsrelay'
type GiftCardAuthKindDTO = 'signedOut' | 'codeSent' | 'signedIn'
type GiftCardOrderStatusDTO = 'awaiting_payment' | 'processing' | 'complete' | 'cancelled' | 'refunded' | 'expired' | 'unknown'
type GiftCardBarcodeFormatDTO = 'code128' | 'code39' | 'ean13' | 'upca' | 'qr' | 'other'

interface GiftCardBarcodeDTO {
  format: GiftCardBarcodeFormatDTO
  content: string
}

interface GiftCardRedemptionDTO {
  code: string | null
  pin: string | null
  claimLink: string | null
  instructions: string | null
  barcode: GiftCardBarcodeDTO | null
  extras: Array<{ label: string; value: string }>
}

interface GiftCardProviderStatusDTO {
  provider: GiftCardProviderIdDTO
  name: string
  enabled: boolean
  supportedOnNetwork: boolean
  authKind: GiftCardAuthKindDTO
  email: string | null
  supportsGuestCheckout: boolean
  requiresOAuth: boolean
  mainnetOnly: boolean
}

interface GiftCardAuthResultDTO {
  provider: GiftCardProviderIdDTO
  authKind: GiftCardAuthKindDTO
  email: string | null
}

interface GiftCardProviderOfferDTO {
  provider: GiftCardProviderIdDTO
  merchantId: string
  productId?: number
  productName?: string
  currency: string
  fixedValuesCents: number[]
  minCents: number | null
  maxCents: number | null
  wholeDollarsOnly: boolean
  discountBps: number | null
  instantDelivery: boolean
  signedIn: boolean
  logoUrl?: string | null
}

interface GiftCardCatalogItemDTO {
  key: string
  name: string
  currency: string
  bestDiscountBps: number | null
  minCents: number | null
  maxCents: number | null
  fixedValuesCents: number[]
  hasRange: boolean
  hasFixed: boolean
  wholeDollarsOnly: boolean
  logoUrl: string | null
  offers: GiftCardProviderOfferDTO[]
}

interface GiftCardCatalogResultDTO {
  merchants: GiftCardCatalogItemDTO[]
  errors: Array<{ provider: GiftCardProviderIdDTO; message: string }>
}

interface CreateGiftCardQuoteParamsDTO {
  provider: GiftCardProviderIdDTO
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  productId?: number
  discountBps?: number
  guestEmail?: string
}

interface GiftCardQuoteDTO {
  orderId: string
  provider: GiftCardProviderIdDTO
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  paymentCents: number | null
  dashDuffs: bigint
  discountBps: number
  invoiceAddress: string
  expiresAt: number
}

interface PurchaseGiftCardParamsDTO {
  provider: GiftCardProviderIdDTO
  orderId: string
  password: string
}

interface GiftCardOrderDTO {
  orderId: string
  provider: GiftCardProviderIdDTO
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  dashDuffs: bigint
  discountBps: number
  txid: string | null
  status: GiftCardOrderStatusDTO
  invoiceAddress: string | null
  expiresAt: number | null
  redemption: GiftCardRedemptionDTO | null
  createdAt: number
  updatedAt: number
}
