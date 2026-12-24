import { ShieldedSyncPhase } from '../enums/ShieldedSyncPhase'
import { ShieldedSpendPhase } from '../enums/ShieldedSpendPhase'
import { ShieldedProverState } from '../enums/ShieldedProverState'
import { WalletSyncPhase } from '../enums/WalletSyncPhase'
import { AssetLockFundingPhase } from '../enums/AssetLockFundingPhase'
import { AssetLockFundingKind } from '../enums/AssetLockFundingKind'
import { LockKind } from '../enums/LockKind'
import { TransferOperation } from '../enums/TransferOperation'
import { UsernameStatus, DashPayContactRelationship, DashPayPaymentDirection, UsernameVoteOutcome } from '../enums/DashPay'

export { ShieldedSpendPhase, ShieldedProverState, WalletSyncPhase, AssetLockFundingPhase, AssetLockFundingKind, LockKind }

export interface LogFileInfo {
  name: string
  size: number
  modifiedAt: number
  rotated: boolean
}

export interface LogFileContent extends LogFileInfo {
  content: string
}

export interface TransactionNoteDto {
  walletId: string
  txid: string
  note: string | null
  taxCategory: TaxCategory | null
  updatedAt: number
}

export type TaxCategory = 'income' | 'expense' | 'masternode_reward' | 'transfer' | 'gift' | 'mining' | 'trading'

// getAddresses
export type WalletAddressDto = {
  walletId: string
  accountId: number
  address: string
  derivationPath: string
  index: number
  isChange: number
  isUsed: boolean
  balance: bigint
  txCount: number
  label: string | null
  usdBalance: string | null
}
export type GetAddressesResponse = {
  receiving: WalletAddressDto[]
  change: WalletAddressDto[]
}

// getPlatformAddresses
export interface PlatformAddressDto {
  platformAddress: string
  balanceCredits: bigint
  nonce: number
}

// getDashPayContacts, sendDashPayContactRequest. Timestamps are milliseconds.
export interface DashPayContactDto {
  identifier: string
  contactId: string
  relationship: DashPayContactRelationship
  // The contact's DPNS names, oldest first.
  usernames: string[]
  incomingCreatedAt: number | null
  outgoingCreatedAt: number | null
  paymentChannelBroken: boolean
}

// getDashPayPayments — one payment between us and a contact, newest first; date in milliseconds.
export interface DashPayPaymentDto {
  txid: string
  amountDuffs: bigint
  direction: DashPayPaymentDirection
  date: number
}

// searchUsernames — a DPNS name and the identity that owns it.
export interface UsernameSearchResultDto {
  identifier: string
  name: string
}

// getUsernames, registerUsername. The vote fields are set only for a contested name.
export interface UsernameDto {
  identifier: string
  label: string
  normalizedLabel: string
  isContested: boolean
  status: UsernameStatus
  documentId: string | null
  votesLock: number | null
  votesAbstain: number | null
  voteEndsAt: number | null
  voteOutcome: UsernameVoteOutcome | null
  voteWinner: string | null
  contenders: UsernameContenderDto[]
}

export interface UsernameContenderDto {
  identifier: string
  votes: number
}

export interface IdentityKeyBoundsDto {
  contractId: string
  documentType: string | null
}

// TRANSFER must be CRITICAL, ENCRYPTION and DECRYPTION MEDIUM; MASTER only replaces MASTER.
export interface IdentityKeyRequestDto {
  purpose: 'AUTHENTICATION' | 'ENCRYPTION' | 'DECRYPTION' | 'TRANSFER'
  securityLevel: 'MASTER' | 'CRITICAL' | 'HIGH' | 'MEDIUM'
  contractBounds: IdentityKeyBoundsDto | null
  totalBudget?: bigint | null
  expiresAt?: number | null
}

export interface IdentityKeysUpdateDto {
  add: IdentityKeyRequestDto[]
  disable: number[]
}

export interface AddressKeyInfoDto {
  address: string
  path: string
  publicKey: Uint8Array
  privateKey: Uint8Array
  wif: string
}

// getIdentityPrivateKeys: a key another wallet added is absent.
export interface IdentityPrivateKeyDto {
  keyId: number
  wif: string
  hex: string
}

// getIdentities — one key on an identity, purpose and levels by name.
export interface IdentityKeyDto {
  keyId: number
  purpose: string
  securityLevel: string
  keyType: string
  data: string
  readOnly: boolean
  disabledAt: number | null
  contractBounds: IdentityKeyBoundsDto | null
  totalBudget?: bigint | null
  expiresAt?: number | null
}

// estimateFee — the one fee endpoint. What gets priced for each operation is
export interface Outpoint {
  txid: string
  vout: number
}

// An address narrows the automatic coin selection; a picked outpoint list is
// the input set itself, spent whole.
export type CoreSpendSource =
  | { kind: 'address'; address: string }
  | { kind: 'outpoints'; outpoints: Outpoint[] }

// One output of a send. Nothing is keyed by address, so the same address twice
// is two payments.
export interface CoreRecipient {
  address: string
  amountDuffs: bigint
}

// Mirrors SigningKey in src/main/src/types/SigningKey: an imported key has no
// derivation path and is identified by its role and address.
// One input to sign; the address is optional when the spent output is stored.
export interface SignTransactionInputDto {
  inputIndex: number
  address?: string
}

export type VerifyMessageOutcome =
  | 'verified'
  | 'invalidAddress'
  | 'addressNoKey'
  | 'malformedSignature'
  | 'pubkeyNotRecovered'
  | 'notSigned'

export interface VerifyMessageResultDto {
  outcome: VerifyMessageOutcome
  valid: boolean
  recoveredAddress: string | null
  message: string
}

// An address narrows the automatic note selection; a picked note list is the
// spend set itself, spent whole.
export type ShieldedSpendSource =
  | { kind: 'address'; noteIndexes: number[] }
  | { kind: 'notes'; noteIndexes: number[] }

// One Orchard output of a pool spend. Diversified addresses mean a repeat is
// not detectable as one, so the same address twice is two notes.
export interface ShieldedRecipient {
  address: string
  amountCredits: bigint
}

// One transition can pay many addresses, each its own amount.
export interface PlatformRecipient {
  address: string
  amountCredits: bigint
}

// The most of one Platform address a transition may draw. Credits are divisible,
// so what it does not draw stays where it is.
export interface PlatformPickedInput {
  address: string
  credits: bigint
}

// Which input pays the fee, named by address: the index consensus reads is a
// position in the byte-sorted inputs, which only the main process can compute.
export type PlatformFeeStep =
  | { kind: 'deductFromInput'; address: string }
  | { kind: 'reduceOutput'; index: number }

// One address to draw from, or every address it may draw on, how much of each,
// and which one is charged.
export type PlatformSpendSource =
  | { kind: 'address'; address: string }
  | { kind: 'inputs'; inputs: PlatformPickedInput[]; feeStrategy: PlatformFeeStep[] }

// getUtxos — every coin a send can draw on, which is also everything an
// outpoints source may pick from.
export interface SelectableUtxo {
  txid: string
  vout: number
  satoshis: bigint
  address: string
  // 0 while the output is still in the mempool.
  height: number
  // Null when the source cannot date the coin.
  timestamp: Date | null
  confirmations: number
  isLocked: boolean
}

// getUtxos — a masternode collateral is listed like any coin, flagged: spending
// it drops the node.
export interface ListedUtxo extends SelectableUtxo {
  collateral: boolean
}

export type MasternodeKeyRole = 'owner' | 'voting' | 'operator'

export interface MasternodeShareDto {
  ownerAddress: string
  amountDuffs: bigint
}

export interface OwnedMasternodeShareDto extends MasternodeShareDto {
  keyIndex: number | null
  imported: boolean
  canSign: boolean
}

export interface MasternodeCollateralDto {
  proTxHash: string
  txid: string
  vout: number
  address: string | null
}

// publicKey is what the list carries for the role: the address for owner and
// voting, the hex public key for operator. hasPrivateKey is true when the
// secret is stored, which is what lets the key sign.
export interface ImportedMasternodeKeyDto {
  role: MasternodeKeyRole
  publicKey: string
  hasPrivateKey: boolean
}

// Mirrors SharedRegistrationPreview and its rows in src/main/src/types/Masternode.
export interface SharedRegistrationShareDto {
  index: number
  amountDuffs: bigint
  ownerAddress: string
  refundAddress: string | null
  rewardAddress: string | null
}

export interface SharedRegistrationFundingInputDto {
  index: number
  address: string
  amountDuffs: bigint
}

export interface SharedRegistrationOutputDto {
  address: string | null
  amountDuffs: bigint
  collateral: boolean
}

export interface SharedRegistrationPayoutDto {
  address: string | null
  reward: number
}

export interface SharedRegistrationPreviewDto {
  consentHash: string
  type: 'Regular' | 'Evo'
  collateral: { txid: string; vout: number }
  serviceAddress: string | null
  operatorPublicKey: string
  operatorReward: number
  votingAddress: string
  payouts: SharedRegistrationPayoutDto[]
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  shares: SharedRegistrationShareDto[]
  signableShares: number[]
  outputs: SharedRegistrationOutputDto[]
  collateralDuffs: bigint
  warning: string | null
}

export interface SharedRegistrationFundingPreviewDto extends SharedRegistrationPreviewDto {
  fundingInputs: SharedRegistrationFundingInputDto[]
  fundingTotalDuffs: bigint
  unresolvedInputs: number
}

export interface SharedRegistrationSignatureDto {
  shareIndex: number
  signature: string
}

export interface SharedRegistrationConsentResultDto {
  preview: SharedRegistrationPreviewDto
  signatures: SharedRegistrationSignatureDto[]
}

// checkMasternodeKey — a node as the network's list carries it, before any of
// its keys are stored; null while the source has no list. Times are unix
// seconds, 0 = never. A null field is one the connection mode cannot give.
export interface NetworkMasternodeDto {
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
  shares: MasternodeShareDto[] | null
}

// getMasternodes — a masternode this wallet holds a key or the collateral of.
// Before this run's discovery answers, the nodes a previous run stored are
// listed with an 'Unknown' type and status; null when it stored none. A null
// key index is a key the seed does not derive; importedRoles are held by an
// imported key, importedSigningRoles the subset whose stored secret can sign.
// Times are unix seconds, 0 = never. A null field is one the connection mode
// cannot give: p2p has no PoSe score (an evonode reports its own) and no
// payments, and the ProRegTx fields fill in once the registration is indexed.
export interface MasternodeDto {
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
  shares: OwnedMasternodeShareDto[] | null
  isWatchOnly?: boolean
  watchLabel?: string | null
}

export interface WatchedMasternodeDto {
  walletId: string
  proTxHash: string
  label: string | null
  addedAt: number
}

export type MasternodeWithdrawalStatus = 'pending' | 'sent' | 'failed'

export interface MasternodeWithdrawalDto {
  walletId: string
  id: string
  proTxHash: string
  identityId: string
  amountCredits: bigint
  destinationAddress: string
  status: MasternodeWithdrawalStatus
  transitionHash: string | null
  error: string | null
  createdAt: number
  updatedAt: number
}

export type MasternodeRewardSkipReason =
  | 'not_evonode'
  | 'shared'
  | 'no_identity'
  | 'no_transfer_key'
  | 'no_payout_address'
  | 'below_minimum'
  | 'insufficient_for_fee'

export interface MasternodeRewardItemDto {
  proTxHash: string
  identityId: string | null
  serviceAddress: string | null
  balanceCredits: bigint
  feeCredits: bigint | null
  claimableCredits: bigint
  payoutAddress: string | null
  transferKeyActive: boolean
  canWithdraw: boolean
  skipReason: MasternodeRewardSkipReason | null
}

export interface MasternodeRewardsSummaryDto {
  items: MasternodeRewardItemDto[]
  totalCredits: bigint
  totalClaimableCredits: bigint
  withdrawableCount: number
}

export type WithdrawAllDestination =
  | { kind: 'payout' }
  | { kind: 'address'; address: string }

export interface WithdrawAllItemRequestDto {
  proTxHash: string
  identityId: string
  amountCredits: bigint
  payoutAddress?: string | null
}

export interface WithdrawAllItemResultDto {
  proTxHash: string
  identityId: string
  status: 'sent' | 'failed' | 'skipped'
  amountCredits: bigint
  destinationAddress: string
  transitionHash: string | null
  error: string | null
  withdrawalId: string | null
}

export interface WithdrawAllResultDto {
  results: WithdrawAllItemResultDto[]
  sentCount: number
  failedCount: number
  skippedCount: number
  totalWithdrawnCredits: bigint
}

export type StandbyDissolveVariant = 'full' | 'immediate'

export interface SharedStandbyBundleDto {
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

export interface SharedStandbyCreateResultDto {
  bundle: SharedStandbyBundleDto
  json: string
  fileName: string
}

export interface SharedStandbyFileInspectionDto {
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
  recommendedVariant: StandbyDissolveVariant | null
  fullValidNow: boolean
  currentHeight: number | null
  error: string | null
}

export interface SharedStandbyBroadcastResultDto {
  proTxHash: string
  variant: StandbyDissolveVariant
  txid: string
  fee: bigint
  peersAcked: number
}

export interface MasternodeKeyRotationPreviewDto {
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

export type MasternodeIdentityRole = 'owner' | 'voter'

// Not seed-derived, so no index or derivation path; empty until Platform indexes the registration.
export interface MasternodeIdentityInfoDto {
  proTxHash: string
  role: MasternodeIdentityRole
  identifier: string
  usernames: string[]
  keys: IdentityKeyDto[]
  balance: { amount: bigint; usdAmount: string }
}

// The platform fields are an Evo's alone, null on a Regular node.
export interface MasternodePlatformFieldsDto {
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
}

// operatorReward is in hundredths of a percent. A null serviceAddress registers
// without one; a null key takes the wallet's next unused key on its chain.
export interface MasternodeRegistrationDto extends MasternodePlatformFieldsDto {
  type: 'Regular' | 'Evo'
  collateral: { txid: string; vout: number }
  serviceAddress: string | null
  payoutAddress: string
  operatorReward: number
  ownerAddress: string | null
  votingAddress: string | null
  operatorPublicKey: string | null
}

// A null key index is a caller-supplied key.
export interface MasternodeRegistrationPreviewDto {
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

// keep is the node's current key, wallet the lowest unused wallet key. A new operator
// key PoSe-bans the node until that operator's service update; a null payoutAddress keeps the payout.
export interface MasternodeRegistrarUpdateDto {
  operator: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; publicKey: string }
  voting: { kind: 'keep' } | { kind: 'wallet' } | { kind: 'external'; address: string }
  payoutAddress: string | null
}

// Restates the whole service, signed by the operator key the wallet must derive.
export interface MasternodeServiceUpdateDto extends MasternodePlatformFieldsDto {
  serviceAddress: string
  operatorPayoutAddress: string | null
}

export type RevocationReason = 'notSpecified' | 'termination' | 'compromisedKeys' | 'changeOfKeys'

export interface MasternodeUpdateResult {
  txid: string
  fee: bigint
  peersAcked: number
}

export interface MasternodeRegistrationResult {
  proTxHash: string
  fee: bigint
  peersAcked: number
}

// Epochs and createdAt are unix seconds.
export interface ProposalDto {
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

// Funding votes, an evonode's counted four times.
export interface ProposalTally {
  yes: number
  no: number
  abstain: number
}

export type MyProposalStatus = 'waiting_confirmations' | 'ready_to_submit' | 'submitted' | 'active' | 'failed'

export interface SuperblockDateDto {
  height: number
  estimatedTime: number
  votingCutoffHeight: number
  votingCutoffEstimate: number
  cutoffSoon: boolean
  budgetDuffs: bigint
}

export interface GovernanceClockInfoDto {
  network: Network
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
  upcomingSuperblocks: SuperblockDateDto[]
}

export interface ProposalDraftDto {
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  coins?: Array<{txid: string; vout: number}>
}

export interface ProposalPreviewDto {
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

export interface MyProposalDto {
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
  status: MyProposalStatus
  error: string | null
  confirmations: number
  requiredConfirmations: number
  createdAt: number
  updatedAt: number
}

// One open Platform vote poll, with the tally a vote would face. Index values
// stay base64 of their serialized form, which is what a vote transition carries.
export interface ContestedResourceDto {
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

export interface ContestedResourceVoteRequest {
  contractId: string
  documentTypeName: string
  indexName: string
  indexValues: string[]
}

export type ContestedResourceVoteChoice =
  | {kind: 'towardsIdentity'; identifier: string}
  | {kind: 'lock'}
  | {kind: 'abstain'}

export type VoteOutcome = 'yes' | 'no' | 'abstain'

// peers asked for the vote; accepted of them kept it, and 0 is a vote Core dropped.
export interface VoteResult {
  proTxHash: string
  peers: number
  accepted: number
}

// the backend's business; this carries only what the user chose.
export interface FeeParams {
  amountCredits: bigint
  // Whatever kind of address this operation pays. The transfer screens pay one,
  // so they never need the list form.
  recipient: string | string[]
  // L1 quotes only: the fee scales with the inputs the amount takes.
  amountDuffs?: bigint | null
  // L1 quotes only: narrows the funding to one Core address, or to coins the
  // user picked. Kept apart from platformSource, which names platform addresses.
  coreSource?: CoreSpendSource | null
  // Optional because most operations read none of them.
  platformSource?: PlatformSpendSource | null
  identityId?: string | null
  // identityUpdateKeys only: the keys being added, and the ids of those being disabled.
  keys?: IdentityKeyRequestDto[] | null
  keyIds?: number[] | null
  // Narrows a pool spend to one shielded address's notes, or names the notes.
  shieldedSource?: ShieldedSpendSource | null
}

// feeDuffs is what L1 charges on top of the amount, feeCredits what L2 takes
// out of it. An L1 -> L2 transfer is two transactions and carries both; every
// other operation carries one, and null means it cannot be priced yet.
// maxDuffs is the largest amount the L1 selection can fund, which is not the
// balance minus feeDuffs: the fee grows with every input it takes. maxPerTx and
// noteLimit are pool-spend facts: nothing else is capped by anything but the
// balance.
export interface OperationFee {
  feeCredits: bigint | null
  feeDuffs: bigint | null
  maxDuffs: bigint | null
  maxPerTx: bigint | null
  noteLimit: number | null
}

export interface OperationFeeParams extends FeeParams {
  destinationValid: boolean
}

// Which coin an entry is counted in. Per entry rather than per preview because
// an asset lock is two transactions and carries one of each.
export type PreviewUnit = 'duffs' | 'credits'

// What an entry is, so it can be labelled without re-deriving the operation.
// `feeInput` is the input consensus charges an address-funded transition to,
// and `credit` is the asset lock output whose key signs the proof its L2 half
// spends.
export type PreviewRole = 'input' | 'feeInput' | 'recipient' | 'change' | 'credit'

export interface PreviewEntry {
  role: PreviewRole
  // Empty where the operation creates what it pays: a new identity, or a
  // shielded change note whose diversified address the worker derives.
  address: string
  amount: bigint
  unit: PreviewUnit
  // What names the coin where the address does not: an outpoint, or a note.
  reference: string | null
}

// A send stopped one step short of signing: the coins it would spend, what it
// would pay, and the price — read off the selection the send itself runs, not
// estimated a second time here.
export interface TransactionPreview {
  inputs: PreviewEntry[]
  outputs: PreviewEntry[]
  feeDuffs: bigint | null
  feeCredits: bigint | null
  // The transaction or transition the send would submit, serialized before
  // anything signs it. Null only where those bytes cannot exist yet: creating an
  // identity carries keys the seed derives, anything the pool proves needs that
  // seed and seconds of proving, and an asset lock's L2 half spends a proof the
  // lock has not created — which is why a lock carries its L1 half here. Not a
  // txid: the missing signatures are part of what a hash covers.
  unsignedHex: string | null
}

// One output as the caller named it, in the unit that operation's send takes:
// duffs wherever L1 funds the transaction, credits everywhere else.
export interface PreviewRecipient {
  address: string
  amount: bigint
}

// What a quote does not need and a preview does: what each recipient is paid
// rather than how many there are, and the change address no price depends on.
export interface PreviewParams extends Omit<FeeParams, 'recipient'> {
  recipients: PreviewRecipient[]
  changeTo?: string | null
}

export interface AmountValidationParams {
  isCoreOperation: boolean
  amount: string
  // Null while the quote that knows it is in flight.
  coreMaxDuffs: bigint | null
  operation: TransferOperation | null
  amountDuffs: bigint
  amountCredits: bigint
  minCredits: bigint
  availableCredits: bigint | null
  feeCredits: bigint | null
  maxPerTx: bigint | null
  noteLimit: number | null
  fiatHint?: ((duffs: bigint) => string) | null
}

// getStatus
export type Network = 'mainnet' | 'testnet'
export type ConnectionStatus = 'connecting' | 'online' | 'unavailable' | 'synced' | 'syncing' | 'sync-stopped'

export interface WalletSyncStatus {
  phase: WalletSyncPhase
  network: Network | null
  walletId: string | null
  tipHeight: number
  tipHash: string | null
  estimatedChainHeight: number
  cfheadersHeight: number
  cfilterScanHeight: number
  matchedBlocksPending: number
  peerCount: number
  filterCapablePeerCount: number
  lockPeerCount: number
  peerMode: PeerMode | null
  phaseEtaMs: number | null
  lastError: string | null
  updatedAt: number
}

export interface AppStatus {
  ready: boolean
  selectedWalletId: string | null
  network: Network | null
  connectionStatus: ConnectionStatus | null
  walletDataRevision: number
  walletSync: WalletSyncStatus
}

// getAllWallets
export interface WalletDto {
  walletId: string
  network: Network
  selected: boolean
  label?: string | null
  encryptedMnemonic?: string
  deviceType?: HardwareDeviceType | null
  deviceFingerprint?: string | null
  isWatchOnly?: boolean
}

// preferences
export type ConnectionType = 'p2p' | 'rpc'
export type LogLevel = 'error' | 'warn' | 'info' | 'debug'
export type DisplayUnit = 'DASH' | 'mDASH' | 'uDASH' | 'duffs'
export type UpdateChannel = 'stable' | 'candidate'
export type UpdateCheckStatus = 'idle' | 'upToDate' | 'updateAvailable' | 'rateLimited' | 'error'

export interface UpdateReleaseInfo {
  version: string
  tagName: string
  name: string | null
  htmlUrl: string
  publishedAt: string | null
  prerelease: boolean
  notes: string | null
}

export interface UpdateSettings {
  enabled: boolean
  channel: UpdateChannel
}

export interface UpdateSettingsPatch {
  enabled?: boolean
  channel?: UpdateChannel
}

export interface UpdateCheckResult {
  status: UpdateCheckStatus
  currentVersion: string
  channel: UpdateChannel
  checkedAt: number
  latest: UpdateReleaseInfo | null
  error: string | null
}

export interface ProtocolCompatibility {
  supportedVersion: number
  networkVersion: number | null
  network: Network | null
  advisory: boolean
  releasesUrl: string
  checkedAt: number
}

export interface GeneralPreferencesJSON {
  language: string
  currency: string
  logLevel: LogLevel
  connectionType: ConnectionType
  platformFeeMultiplier: Partial<Record<TransferOperation, number>>
  coreFeeMultiplier: number
  collectMetrics: boolean
  displayUnit?: DisplayUnit
  updateCheckEnabled?: boolean
  updateChannel?: UpdateChannel
}

export type PeerMode = 'dynamic' | 'static'

// getConnectedPeers — one connected peer. pingMs is null until a round trip has been
// measured, userAgent until the peer's version message lands.
export interface PeerInfo {
  pool: string
  host: string
  port: number
  userAgent: string | null
  pingMs: number | null
}

export interface PeerOverridesJSON {
  dnsSeeds: string[]
  staticPeers: string[]
  dynamicPeers: string[]
  bannedPeers: string[]
}

export interface DapiJSON {
  mode: PeerMode
  mainnet: string[]
  testnet: string[]
}

export interface NetworkPreferencesJSON {
  mode: PeerMode
  mainnet: PeerOverridesJSON
  testnet: PeerOverridesJSON
  dapi: DapiJSON
}

// Every field but the url and `error` is null when the node did not answer
// getStatus; `error` says why.
export interface DapiUrlStatus {
  proTxHash: string | null
  dapiUrl: string
  pingMs: number | null
  driveVersion: string | null
  blockHeight: bigint | null
  error: string | null
}

export type AutoLockMinutes = 0 | 1 | 5 | 15 | 30 | 60
export type QuickUnlockMode = 'none' | 'os' | 'pin'
export type SessionSpendPurpose = 'spend' | 'secretReveal'
export type SystemPowerLockReason = 'suspend' | 'lock-screen'

export interface SecurityPreferencesJSON {
  autoLockMinutes: AutoLockMinutes
  lockOnSleep: boolean
  spendingLimitDuffs: number
  quickUnlockMode: QuickUnlockMode
  hideBalancesOnLaunch: boolean
}

export interface PreferencesJSON {
  version: number
  general: GeneralPreferencesJSON
  network: NetworkPreferencesJSON
  security?: SecurityPreferencesJSON
}

export type ExchangeRates = Record<string, number>

export interface ExchangeRatesResult {
  rates: ExchangeRates
  changes24h: ExchangeRates
  updatedAt: number | null
  stale: boolean
}

export interface AmountWithUsd {
  amount: bigint | string
  usdAmount: string
}

export interface WalletBalanceDto {
  dash: AmountWithUsd
  credits: AmountWithUsd
}

export interface Contact {
  id: number
  label: string
  address: string
  network: Network
  createdAt: number
}

export interface PaymentRequestDto {
  id: number
  walletId: string
  address: string
  amountDuffs: bigint | null
  label: string | null
  message: string | null
  lockIncoming: boolean
  createdAt: number
}

// sendTransaction
export interface SendResult {
  txid: string
  amount: bigint
  fee: bigint
  changeAddress: string | null
  peersAcked: number
}

export interface TransactionInput {
  value: string
  n: number
  addr: string
  prevTxId: string
  prevVout: number
  sequence: number
}

export interface TransactionOutput {
  value: string
  n: number
  address: string
  spentTxId: string
  spentIndex: number
  spentHeight: number
}

// getTransactions / getTransactionByHash
export interface Transaction {
  address: string
  type: string | null
  // -1 spent from this wallet, 1 received into it
  direction: number
  inAmount: bigint
  outAmount: bigint
  transferAmount: bigint
  usdAmount: string
  date: Date
  size: number
  // 0 while the tx is only in the mempool
  blockHeight: number
  status: 'Pending' | 'Locked'
  walletId: string
  confirmations: number
  txid: string
  vin: TransactionInput[]
  vout: TransactionOutput[]
  // A DIP-24 lock makes a tx final before any block carries it, so an
  // unconfirmed tx can still be irreversible.
  instantLocked: boolean
  chainlocked: boolean
  // Whether this wallet broadcast it. Only meaningful while unconfirmed, and
  // null from sources that cannot know — the chain does not record provenance.
  isLocal: boolean | null
}

// The L2 half of getTransactions. Amounts are credits, not duffs, and `hash` is
// a state transition hash — none of this is interchangeable with a Transaction.
export interface PlatformTransaction {
  walletId: string
  hash: string
  // As the explorer names it, e.g. ADDRESS_FUNDS_TRANSFER.
  type: string
  date: Date
  blockHeight: number | null
  // Null while the block carrying the transition has not been indexed.
  status: 'SUCCESS' | 'FAIL' | null
  error: string | null
  gasCredits: bigint
  // Signed net across every address and identity of this wallet the transition
  // touched, so a move between two of them leaves the fee as the only cost.
  netCredits: bigint
  // What moved between the two participants, unsigned: a move between two of this
  // wallet's own addresses nets to the fee and still moved this much.
  amountCredits: bigint
  // The participants, each an address or an identity, ours or not: one
  // transition can be paid by several and pay several. Empty where no source
  // named that participant.
  sender: PlatformTransactionPart[]
  recipient: PlatformTransactionPart[]
}

// One participant in a transition and the credits that side gained or paid.
export interface PlatformTransactionPart {
  source: string
  amount: bigint
}

// getTransactions. Two lists, not one: a state transition counts credits and is
// named by its own hash, so it shares no field with a Transaction.
export interface WalletHistory {
  core: Transaction[]
  platform: PlatformTransaction[]
  // The last refresh against the explorer failed, so `platform` may be short or
  // empty for that reason rather than for want of activity.
  platformFailed: boolean
}

export interface TxLockStatus {
  instantLocked: boolean
  chainlocked: boolean
  confirmed: boolean
}

export interface PlatformSendResult {
  stHash: string
  amountCredits: bigint
  feeCredits: bigint
  fromAddress: string
  toAddress: string
}

export interface AssetLockFundingState {
  phase: AssetLockFundingPhase
  kind: AssetLockFundingKind
  txid: string | null
  txHeight: number | null
  chainLockedHeight: number | null
  lockKind: LockKind | null
  stHash: string | null
  toPlatformAddress: string | null
  identityIdentifier: string | null
  amountDuffs: bigint | null
  error: string | null
}

export interface IdentityCreateResult {
  identifier: string
  identityIndex: number
  stHash: string
  amountCredits: bigint
  feeCredits: bigint
  fromAddress: string
}

export interface ShieldResult {
  stHash: string
  amountCredits: bigint
  fromAddress: string
}

// shielded

export interface ShieldedStatus {
  prover: ShieldedProverState
  ready: boolean
  error: string | null
}

export interface ShieldedPoolInfo {
  poolState: bigint | null
  notesCount: bigint | null
}

export interface ShieldedNotesInfo {
  undecodedCount: number
}

export interface ShieldedNoteInfo {
  index: number
  amount: bigint
  spent: boolean
  address: string
}

export { ShieldedSyncPhase }

export interface ShieldedSyncState {
  phase: ShieldedSyncPhase
  fetched: number
  total: number
  balance: bigint | null
  notes: ShieldedNoteInfo[]
  error: string | null
  syncedAt: number | null
}

export interface ShieldedSpendState {
  phase: ShieldedSpendPhase
  fetched: number
  total: number
  stHash: string | null
  identityId: string | null
  error: string | null
}

export interface SecuritySettings {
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

export interface SecuritySettingsUpdate {
  autoLockMinutes?: AutoLockMinutes
  lockOnSleep?: boolean
  spendingLimitDuffs?: bigint
  quickUnlockMode?: QuickUnlockMode
  hideBalancesOnLaunch?: boolean
}

export type EnrollQuickUnlockParams =
  | { walletId: string; password: string; mode: 'pin'; pin: string }
  | { walletId: string; password: string; mode: 'os' }

export type UnlockWithQuickAuthParams =
  | { walletId: string; mode: 'pin'; pin: string }
  | { walletId: string; mode: 'os' }

export interface QuickAuthResult {
  ok: boolean
  error?: string
  waitSecs?: number
  lockedUntilMs?: number | null
  wiped?: boolean
  failedAttempts?: number
  attemptsUntilLockout?: number
}

export interface SessionSpendAuthorization {
  authorized: boolean
  requirePassword: boolean
  remainingDuffs: bigint
  sessionSpentDuffs: bigint
  limitDuffs: bigint
  reason: 'authorized' | 'secretRevealAlwaysRequiresPassword' | 'noSession' | 'limitDisabled' | 'limitExceeded'
}

// BIP-21 URI, QR Scan & BIP-70 Payment Requests

export type PaymentUriAddressClass = 'core' | 'platform' | 'shielded' | 'invalid'

export interface ParsedPaymentUri {
  address: string
  addressClass: Exclude<PaymentUriAddressClass, 'invalid'>
  amountDuffs: bigint | null
  label: string | null
  message: string | null
  memo: string | null
  user: string | null
}

export type PaymentUriRejectionReason =
  | 'doubleSlash'
  | 'notDashUri'
  | 'unparsable'
  | 'invalidAddress'
  | 'invalidAmount'

export type PaymentUriParseResult =
  | { kind: 'accepted'; uri: ParsedPaymentUri }
  | { kind: 'paymentRequest'; uri: string; host: string | null; fallback: ParsedPaymentUri | null }
  | { kind: 'rejected'; reason: PaymentUriRejectionReason; detail?: string }

export type Bip70Merchant =
  | { kind: 'verified'; name: string }
  | { kind: 'unverified' }

export interface Bip70Output {
  address: string
  amountDuffs: bigint
}

export interface Bip70Request {
  id: string
  merchant: Bip70Merchant
  requestHost: string
  memo: string | null
  outputs: Bip70Output[]
  totalDuffs: bigint
  expiresAt: number | null
  hasPaymentUrl: boolean
  paidTxid: string | null
}

export type Bip70FailureReason =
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

export type Bip70OpenResult =
  | { kind: 'ready'; request: Bip70Request }
  | { kind: 'failed'; reason: Bip70FailureReason; detail?: string; expired?: boolean; fallback: ParsedPaymentUri | null }

export type Bip70AckResult =
  | { kind: 'acknowledged'; memo: string | null }
  | { kind: 'notAcknowledged' }
  | { kind: 'noPaymentUrl' }

export interface Bip70PaymentResult {
  txid: string
  amount: bigint
  fee: bigint
  changeAddress: string | null
  peersAcked: number
  ack: Bip70AckResult
}

export interface QrScanResult {
  texts: string[]
}

export interface ScreenCaptureResult {
  dataUrl: string
  width: number
  height: number
}

export type PsbtStatus = 'missingInputInfo' | 'needsSignatures' | 'complete'

export type PsbtSignability = 'noWallet' | 'noMatchingKeys' | 'canSign' | 'specialTransaction'

export type PsbtKeyRole = 'wallet' | 'change' | 'dashpay' | 'owner' | 'voting' | 'collateral' | 'external'

export interface PsbtInputAnalysis {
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
  keyRole: PsbtKeyRole
  isLocked: boolean
  sighashType: number | null
  bip32Paths: string[]
}

export interface PsbtOutputAnalysis {
  index: number
  valueDuffs: bigint
  address: string | null
  scriptHex: string
  isMine: boolean
  isChange: boolean
}

export interface PsbtAnalysis {
  unsignedTxid: string
  status: PsbtStatus
  signability: PsbtSignability
  isSpecial: boolean
  inputs: PsbtInputAnalysis[]
  outputs: PsbtOutputAnalysis[]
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

export interface PsbtFileResult {
  name: string
  bytes: Uint8Array
}

export interface CreatePsbtResult {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  unsignedTxid: string
  analysis: PsbtAnalysis
}

export interface DecodePsbtResult {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  analysis: PsbtAnalysis
}

export interface SignPsbtResult {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  signedCount: number
  complete: boolean
  analysis: PsbtAnalysis
}

export interface FinalizePsbtResult {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  complete: boolean
  rawTxHex: string | null
  txid: string | null
  analysis: PsbtAnalysis
}

export interface BroadcastPsbtResult {
  txid: string
  unsignedTxid: string
  peersAcked: number
}
export interface ConsoleCommandInfoDto {
  name: string
  category: string
  usage: string
  sensitive: boolean
  available: boolean
  requiresAuth: boolean
}

export type ConsoleFailureKind = 'parse' | 'rpc' | 'authRequired' | 'walletRequired'

export type ConsoleExecuteResultDto =
  | {
      ok: true
      value: string
      isJson: boolean
      redactedLine: string
      clear?: boolean
    }
  | {
      ok: false
      kind: ConsoleFailureKind
      code?: number
      message: string
      redactedLine: string
      purpose?: string
    }
export type BackupFileKind =
  | 'dwBackup'
  | 'walletDatBdb'
  | 'walletDatSqlite'
  | 'dumpWallet'
  | 'importDescriptorsJson'
  | 'psbt'
  | 'unknown'

export type CoreExportFormat = 'dumpWallet' | 'importDescriptorsJson'

export interface BackupFileInspectionDto {
  path: string
  kind: BackupFileKind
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

export interface AutomaticBackupEntryDto {
  path: string
  fileName: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
  automatic: boolean
}

export interface BackupFailureRecordDto {
  walletId: string
  failedAt: number
  reason: string
}

export interface BackupPolicyDto {
  keep: number
  failures: BackupFailureRecordDto[]
  directory: string
}

export interface BackupResultDto {
  path: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
}

export interface RestoreBackupResultDto {
  walletIds: string[]
  restoredTables: number
  restoredRows: number
  network: Network
}

export interface CoreImportOptionsDto {
  label?: string | null
  filePassphrase?: string | null
}

export interface CoreImportResultDto {
  walletId: string
  kind: BackupFileKind
  network: Network
  labelsImported: number
  keysImported: number
  keysNotImported: number
  scriptsNotImported: number
  warnings: string[]
}

export interface CoreExportResultDto {
  path: string
  walletId: string
  format: CoreExportFormat
  keyCount: number
  warnings: string[]
}
export type TipAddressKindDto = 'core' | 'platform' | 'shielded'

export interface TipAddressesDto {
  core: string | null
  platform: string | null
  shielded: string | null
  updatedAt: number | null
}

export interface DashPayProfileDto {
  identifier: string
  documentId: string | null
  revision: number | null
  displayName: string | null
  publicMessage: string | null
  avatarUrl: string | null
  avatarHash: string | null
  avatarFingerprint: string | null
  avatarDataUrl: string | null
  tipAddresses: TipAddressesDto
  updatedAt: number | null
}

export interface DashPayProfileUpdateDto {
  displayName: string | null
  publicMessage: string | null
  avatarUrl: string | null
  avatarHash: string | null
  avatarFingerprint: string | null
}

export interface AvatarPreviewDto {
  url: string
  dataUrl: string
  mimeType: string
  byteLength: number
  avatarHash: string
  avatarFingerprint: string
  width: number | null
  height: number | null
}

export type DashPayNotificationKindDto =
  | 'contact_request'
  | 'contact_accepted'
  | 'payment_received'
  | 'invitation'
  | 'app_connect'

export interface DashPayNotificationDto {
  id: string
  walletId: string
  identityId: string
  kind: DashPayNotificationKindDto
  title: string
  body: string
  counterpartyId: string | null
  txid: string | null
  readAt: number | null
  createdAt: number
}

export interface AppConnectKeySpecDto {
  purpose: 'AUTHENTICATION' | 'ENCRYPTION' | 'DECRYPTION' | 'TRANSFER'
  securityLevel: 'MASTER' | 'CRITICAL' | 'HIGH' | 'MEDIUM'
  contractId: string | null
  documentType: string | null
}

export interface AppConnectGrantDto {
  id: string
  walletId: string
  identityId: string
  appName: string
  origin: string | null
  contractId: string | null
  keyIds: number[]
  status: 'active' | 'revoked'
  createdAt: number
  revokedAt: number | null
}

export interface AppConnectInspectionDto {
  kind: 'connect' | 'sign'
  valid: boolean
  error: string | null
  network: 'mainnet' | 'testnet' | null
  appName: string | null
  origin: string | null
  contractId: string | null
  contractFound: boolean | null
  contractOwnerId: string | null
  callbackUrl: string | null
  requestedKeys: AppConnectKeySpecDto[]
  expiresAt: number | null
  expired: boolean
  transitionBytes: number | null
  transitionHash: string | null
  summary: string
}

export interface AppConnectApprovalResultDto {
  grant: AppConnectGrantDto
  stHash: string | null
}

export type StashedLinkKindDto = 'payment' | 'contact' | 'invitation'

export interface StashedLinkDto {
  id: string
  network: 'mainnet' | 'testnet'
  kind: StashedLinkKindDto
  stashedAt: number
  expiresAt: number
}

export interface InvitationInspectionDto {
  status: 'valid' | 'claimed' | 'expired' | 'invalid'
  reason: string | null
  network: 'mainnet' | 'testnet' | null
  inviterId: string | null
  inviterUsername: string | null
  fundingDuffs: bigint | null
  contestedAllowed: boolean
  expiresAt: number | null
  stashedId: string | null
}

export interface InvitationClaimResultDto {
  identifier: string
  username: string | null
  stHash: string | null
}
// Dash Platform Tokens

export type TokenSource = 'default' | 'added'
export type TokenUnreadableReason = 'notFound' | 'unverified'
export type TokenTransferDirection = 'received' | 'sent'

export interface PlatformTokenInfo {
  tokenId: string
  contractId: string
  position: number
  name: string
  pluralName: string
  decimals: number
  keepsTransferHistory: boolean
  transferable: boolean
  totalSupply: bigint | null
  source: TokenSource
}

export interface PlatformTokenBalance {
  tokenId: string
  source: TokenSource
  token: PlatformTokenInfo | null
  unreadable: TokenUnreadableReason | null
  balance: bigint | null
}

export interface PlatformTokenTransfer {
  id: string
  direction: TokenTransferDirection
  counterparty: string
  amount: bigint
  createdAtMs: number | null
  publicNote: string | null
}

export interface PlatformTokenHistory {
  token: PlatformTokenInfo
  kept: boolean
  transfers: PlatformTokenTransfer[]
}

export interface TransferPlatformTokenParams {
  fromIdentityId: string
  tokenId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}

export interface TransferPlatformTokenResult {
  stHash: string
  tokenId: string
  fromIdentityId: string
  recipientIdentityId: string
  amount: bigint
  publicNote: string | null
}
// Node Info, Detailed Peers & Wallet Repair

export type NodeWarningCode =
  | 'syncStalled'
  | 'noPeers'
  | 'platformContextUnavailable'
  | 'prereleaseBuild'

export interface NodeWarning {
  code: NodeWarningCode
  message: string
}

export interface MasternodeCounts {
  total: number
  enabled: number
}

export type RescanStart =
  | { kind: 'birth' }
  | { kind: 'genesis' }
  | { kind: 'height'; height: number }

export interface RescanState {
  walletId: string
  active: boolean
  fromHeight: number
  currentHeight: number | null
  targetHeight: number | null
  startedAt: number | null
}

export interface DetailedPeerInfo extends PeerInfo {
  address: string
  direction: 'inbound' | 'outbound'
  protocolVersion: number | null
  startHeight: number | null
  connectedSince: number | null
  bytesSent: number | null
  bytesRecv: number | null
  services: bigint | null
  supportsCompactFilters: boolean
}

export interface NodeInfo {
  appVersion: string
  electronVersion: string
  chromeVersion: string
  nodeVersion: string
  protocolVersion: number
  userAgent: string
  network: Network
  connectionType: 'p2p' | 'rpc'
  peerMode: PeerMode | null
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
  masternodes: MasternodeCounts | null
  evonodes: MasternodeCounts | null
  listedMasternodeCount: number | null
  v24Active: boolean | null
  activeDapiUrls: string[]
  platformQuorumCount: number
  platformStatus: 'ready' | 'warming' | 'unavailable'
  warnings: NodeWarning[]
  topWarning: NodeWarning | null
  lastError: string | null
}

export type MarketplaceView = 'forSale' | 'all'

export type MarketplaceHistoryKind = 'registered' | 'priceSet' | 'purchased' | 'transferred'

export interface MarketplaceNameDto {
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

export interface MarketplaceHistoryEventDto {
  kind: MarketplaceHistoryKind
  atMs: number
  priceCredits?: bigint
  seller?: string
  buyer?: string
  from?: string
  to?: string
}

export interface MarketplaceBrowseQueryDto {
  prefix?: string
  view?: MarketplaceView
  limit?: number
  startAfter?: string | null
}

export interface MarketplaceBrowseResultDto {
  items: MarketplaceNameDto[]
  nextCursor: string | null
  scannedCount: number
}

export interface MarketplaceDetailResultDto {
  name: MarketplaceNameDto
  history: MarketplaceHistoryEventDto[]
}

export interface MarketplaceTradeResultDto {
  stHash: string
  name: MarketplaceNameDto
}

export type DexDirection = 'buy' | 'sell'
export type DexProvider = 'near' | 'maya'
export type DexOrderStatus =
  | 'awaitingDeposit'
  | 'incomplete'
  | 'pending'
  | 'swapping'
  | 'completed'
  | 'refunded'
  | 'failed'
  | 'expired'

export interface DexAssetDto {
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

export interface DexCatalogDto {
  assets: DexAssetDto[]
  dashPriceUsd: number
  mayaGlobalHalt: boolean
  nearError: string | null
  mayaError: string | null
}

export interface DexQuoteRequestDto {
  direction: DexDirection
  assetId: string
  amount: string
  address?: string | null
  dry?: boolean
}

export interface DexQuoteDto {
  direction: DexDirection
  provider: DexProvider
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

export interface DexQuoteComparisonDto {
  best: DexQuoteDto
  quotes: DexQuoteDto[]
}

export interface DexOrderDto {
  walletId: string
  orderId: string
  provider: DexProvider
  direction: DexDirection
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
  status: DexOrderStatus
  expiresAt: number | null
  createdAt: number
  updatedAt: number
}

export interface CreateDexSwapOrderParamsDto {
  direction: DexDirection
  provider?: DexProvider
  assetId: string
  amount: string
  address?: string | null
}

export interface ExecuteDexSellSwapParamsDto {
  assetId: string
  provider?: DexProvider
  amount: string
  destinationAddress: string
  amountInDuffs?: bigint | null
}

export interface ExecuteDexSellSwapResultDto {
  order: DexOrderDto
  txid: string
  feeDuffs: bigint
  peersAcked: number
}

export type ExploreNet = 'mainnet' | 'testnet'
export type ExploreSyncError =
  | 'offline'
  | 'refused'
  | 'badMetadata'
  | 'tooLarge'
  | 'truncated'
  | 'corrupt'
  | 'checksum'
  | 'schema'
  | 'storage'

export interface ExploreInstalledDto {
  timestamp: number
  syncedAt: number
  merchants: number
  atms: number
  bytes: number
}

export interface ExploreStatusDto {
  consented: boolean
  installed: ExploreInstalledDto | null
  directory: ExploreNet
  sourceHost: string
  checkedAt: number | null
  lastError: ExploreSyncError | null
}

export interface ExploreCoord {
  lat: number
  lon: number
}

export interface ExploreBounds {
  south: number
  north: number
  west: number
  east: number
}

export type MerchantScope = 'online' | 'nearby' | 'all'
export type PaymentFilter = 'any' | 'dash' | 'giftCard'
export type ExploreSort = 'distance' | 'name' | 'discount'
export type MerchantKind = 'online' | 'physical' | 'both'
export type PaymentMethod = 'dash' | 'giftCard'

export interface MerchantQuery {
  text: string
  scope: MerchantScope
  payment: PaymentFilter
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  territory: string | null
  sort: ExploreSort
  offset: number
  limit: number
}

export interface ExploreLocationDto {
  id: number
  address: string[]
  city: string | null
  territory: string | null
  coord: ExploreCoord
  distanceKm: number | null
  phone: string | null
}

export interface MerchantSummaryDto {
  merchantId: string
  rowId: number
  name: string
  kind: MerchantKind
  payment: PaymentMethod
  discountBps: number
  locations: number
  nearest: ExploreLocationDto | null
  hasLogo: boolean
}

export interface MerchantPageDto {
  items: MerchantSummaryDto[]
  total: number
  offset: number
}

export interface ProviderOfferDto {
  provider: string
  discountBps: number
  denominations: string
}

export interface MerchantDetailDto {
  summary: MerchantSummaryDto
  website: string | null
  phone: string | null
  providers: ProviderOfferDto[]
  locations: ExploreLocationDto[]
}

export type AtmFilter = 'any' | 'buy' | 'sell'
export type AtmKind = 'buy' | 'sell' | 'buyAndSell'

export interface AtmQuery {
  text: string
  filter: AtmFilter
  at: ExploreCoord | null
  radiusKm: number | null
  bounds: ExploreBounds | null
  sort: ExploreSort
  offset: number
  limit: number
}

export interface AtmSummaryDto {
  id: number
  name: string
  manufacturer: string | null
  kind: AtmKind
  address: string[]
  city: string | null
  territory: string | null
  postcode: string | null
  coord: ExploreCoord
  distanceKm: number | null
  phone: string | null
  hasWebsite: boolean
}

export interface AtmPageDto {
  items: AtmSummaryDto[]
  total: number
  offset: number
}

export interface ExplorePlaceDto {
  label: string
  coord: ExploreCoord
}

export type ExploreRowKind = 'merchant' | 'atm'
export type ExploreAction = 'website' | 'call' | 'directions'
export type BuyProvider = 'topper' | 'uphold' | 'coinbase' | 'kraken' | 'faucet'

export interface MapTileResultDto {
  dataUrl: string
  cached: boolean
}

export type GiftCardProviderId = 'ctx' | 'piggy' | 'cardsrelay' | 'bitrefill'
export type GiftCardEmailProviderId = 'ctx' | 'piggy' | 'cardsrelay'
export type GiftCardAuthKind = 'signedOut' | 'codeSent' | 'signedIn'
export type GiftCardOrderStatus =
  | 'awaiting_payment'
  | 'processing'
  | 'complete'
  | 'cancelled'
  | 'refunded'
  | 'expired'
  | 'unknown'
export type GiftCardBarcodeFormat = 'code128' | 'code39' | 'ean13' | 'upca' | 'qr' | 'other'

export interface GiftCardBarcodeDto {
  format: GiftCardBarcodeFormat
  content: string
}

export interface GiftCardRedemptionDto {
  code: string | null
  pin: string | null
  claimLink: string | null
  instructions: string | null
  barcode: GiftCardBarcodeDto | null
  extras: Array<{ label: string; value: string }>
}

export interface GiftCardProviderStatusDto {
  provider: GiftCardProviderId
  name: string
  enabled: boolean
  supportedOnNetwork: boolean
  authKind: GiftCardAuthKind
  email: string | null
  supportsGuestCheckout: boolean
  requiresOAuth: boolean
  mainnetOnly: boolean
}

export interface GiftCardAuthResultDto {
  provider: GiftCardProviderId
  authKind: GiftCardAuthKind
  email: string | null
}

export interface GiftCardProviderOfferDto {
  provider: GiftCardProviderId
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

export interface GiftCardCatalogItemDto {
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
  offers: GiftCardProviderOfferDto[]
}

export interface GiftCardCatalogResultDto {
  merchants: GiftCardCatalogItemDto[]
  errors: Array<{ provider: GiftCardProviderId; message: string }>
}

export interface CreateGiftCardQuoteParamsDto {
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  productId?: number
  discountBps?: number
  guestEmail?: string
}

export interface GiftCardQuoteDto {
  orderId: string
  provider: GiftCardProviderId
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

export interface PurchaseGiftCardParamsDto {
  provider: GiftCardProviderId
  orderId: string
  password: string
}

export interface GiftCardOrderDto {
  orderId: string
  provider: GiftCardProviderId
  merchantId: string
  merchantName: string
  faceCents: number
  currency: string
  dashDuffs: bigint
  discountBps: number
  txid: string | null
  status: GiftCardOrderStatus
  invoiceAddress: string | null
  expiresAt: number | null
  redemption: GiftCardRedemptionDto | null
  createdAt: number
  updatedAt: number
}

export type CoinJoinPoolState = 'idle' | 'queue' | 'accepting_entries' | 'signing' | 'error'

export type CoinJoinPoolMessage =
  | 'already_have' | 'denom' | 'entries_full' | 'existing_tx' | 'fees'
  | 'invalid_collateral' | 'invalid_input' | 'invalid_script' | 'invalid_tx'
  | 'maximum' | 'mn_list' | 'mode' | 'non_standard_pubkey' | 'not_a_masternode'
  | 'queue_full' | 'recent' | 'session' | 'missing_tx' | 'version'
  | 'no_error' | 'success' | 'entries_added' | 'size_mismatch'

export type CoinJoinState =
  | 'disabled' | 'idle' | 'mixing' | 'waiting_confirmations'
  | 'not_enough_funds' | 'no_masternodes' | 'rpc_mode' | 'locked' | 'error'

export interface CoinJoinSettingsDto {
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

export interface CoinJoinSettingsPatchDto {
  enabled?: boolean
  targetRounds?: number
  targetAmountDuffs?: bigint
  multiSession?: boolean
  parallelSessions?: number
  denominationCap?: number
  denominationGoal?: number
}

export interface CoinJoinProgressDto {
  overallPercent: number
  denominatedPercent: number
  partiallyMixedPercent: number
  mixedPercent: number
  maxToAnonymizeDuffs: bigint
}

export interface CoinJoinSessionInfoDto {
  sessionId: number
  proTxHash: string
  service: string | null
  denominationDuffs: bigint | null
  state: CoinJoinPoolState
  entries: number
  round: number
  lastMessage: CoinJoinPoolMessage | null
  updatedAt: number
}

export interface CoinJoinBalancesDto {
  totalDuffs: bigint
  anonymizableDuffs: bigint
  mixedDuffs: bigint
  partiallyMixedDuffs: bigint
  denominatedDuffs: bigint
  unmixedDuffs: bigint
  collateralDuffs: bigint
  normalizedAnonymizedDuffs: bigint
}

export interface CoinJoinStatusDto {
  walletId: string
  state: CoinJoinState
  statusMessage: string
  connectionMode: 'p2p' | 'rpc'
  unlockedForMixing: boolean
  minimumBalanceDuffs: bigint
  minimumBalanceMet: boolean
  progress: CoinJoinProgressDto
  averageRounds: number
  balances: CoinJoinBalancesDto
  queueSize: number
  submittedDenominations: bigint[]
  sessions: CoinJoinSessionInfoDto[]
  settings: CoinJoinSettingsDto
  lastError: string | null
}

export interface MixedUtxoDto {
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

export type WalletConnectVerifyStatus = 'unverified' | 'verified' | 'domainMismatch' | 'scam'

export type WalletConnectConfigSource = 'preference' | 'env' | 'none'

export interface WalletConnectMetadataDto {
  name: string
  description: string
  url: string
  icons: string[]
}

export interface WalletConnectProposalDto {
  handle: string
  id: number
  pairingTopic: string
  requiredNamespaces: Record<string, { chains?: string[]; methods?: string[]; events?: string[] }>
  optionalNamespaces: Record<string, { chains?: string[]; methods?: string[]; events?: string[] }>
  relays: Array<{ protocol: string; data?: string }>
  proposer: { publicKey: string; metadata: WalletConnectMetadataDto }
  chains: string[]
  methods: string[]
  expiryTimestamp: number
  verifyStatus: WalletConnectVerifyStatus
}

export interface WalletConnectSessionDto {
  walletId: string
  topic: string
  peerName: string
  peerUrl: string
  peerDescription: string
  peerIcon: string | null
  chains: string[]
  methods: string[]
  expiry: number
  createdAt: number
}

export interface WalletConnectPendingRequestDto {
  id: number
  topic: string
  walletId: string
  chainId: string
  method: string
  params: unknown
  appConnectUri: string | null
  peer: WalletConnectMetadataDto
  expiresAt: number
}

export interface WalletConnectStatusDto {
  supported: boolean
  enabled: boolean
  configured: boolean
  connected: boolean
  projectIdSource: WalletConnectConfigSource
  hasProjectId: boolean
  projectIdPreview: string | null
  relayUrl: string
  activeNetwork: Network | null
  sessionCount: number
  pendingProposals: WalletConnectProposalDto[]
  pendingRequests: WalletConnectPendingRequestDto[]
  lastError: string | null
}

export interface WalletConnectConfigUpdateDto {
  enabled?: boolean
  projectId?: string | null
}

export interface WalletConnectPairResultDto {
  topic: string
  proposal: WalletConnectProposalDto | null
}

export interface WalletConnectRespondParamsDto {
  topic: string
  id: number
  approved: boolean
  identityId?: string
  password?: string
}

// Hardware wallet (Trezor)

export type HardwareDeviceType = 'trezor_one' | 'trezor_t'

export interface TrezorDeviceInfo {
  id: string
  model: HardwareDeviceType
  modelLabel: string
  transport: 'usb' | 'emulator' | 'mock'
  firmwareVersion: string | null
  initialized: boolean
  locked: boolean
  fingerprint: string | null
}

export interface TrezorDiscoveryResult {
  devices: TrezorDeviceInfo[]
  usbDriverAvailable: boolean
  notice: string | null
}

export type TrezorPromptKind =
  | 'connecting'
  | 'pin'
  | 'passphrase'
  | 'pair_passphrase'
  | 'pair_address'
  | 'confirm_device'
  | 'error'

export type TrezorOperationKind =
  | 'pair'
  | 'verify_address'
  | 'sign_tx'
  | 'sign_message'

export interface TrezorPromptState {
  active: boolean
  operationId: string | null
  operation: TrezorOperationKind | null
  promptId: string | null
  kind: TrezorPromptKind | null
  deviceModel: HardwareDeviceType | null
  deviceLabel: string | null
  address: string | null
  message: string | null
  deadlineMs: number | null
  error: string | null
}

export interface TrezorPairResult {
  walletId: string
  network: Network
  label: string
  deviceType: HardwareDeviceType
  deviceFingerprint: string
  firstAddress: string
  coreXpub: string
}

export interface TrezorVerifyAddressResult {
  address: string
  derivationPath: string
  verified: boolean
}

export interface TrezorSignTransactionResult {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  rawTxHex: string
  txid: string
  signedCount: number
}
