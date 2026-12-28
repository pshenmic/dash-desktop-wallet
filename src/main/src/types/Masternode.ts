import type {Transaction} from 'dash-core-sdk'
import type {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import type {WalletProvider} from '../providers/WalletProvider'
import type {CoreSpendSource} from './CoinSelection'
import type {ProviderPayload, ProviderTxSigner, TransferInput} from './CoreTransaction'
import type {GroupedAddresses} from './GroupedAddresses'
import type {Network} from './Network'
import type {PreviewEntry} from './TransactionPreview'
import type {UTXO} from './UTXO'

export type MasternodeKeyRole = 'collateral' | 'voting' | 'owner' | 'operator' | 'platformNode'
// The roles a masternode list can be searched by, each walked as a key chain.
export type MasternodeKeyChain = 'owner' | 'voting' | 'operator'
export type MasternodeKeyFilter = MasternodeKeyChain | 'collateral'
export type MasternodeType = 'Regular' | 'Evo'

// An Evo's alone, null on a Regular node. A null platformNodeId takes the
// wallet's next unused platform key; a supplied one is checked against the
// network's history.
export interface MasternodePlatformFields {
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
}

// operatorReward is in hundredths of a percent, as ProRegTx carries it. A null
// serviceAddress registers without one, left to the operator's ProUpServTx.
// A null collateral is one this registration creates itself, as an output; the
// caller does not name an outpoint. A null owner, voting or operator key takes
// the wallet's next unused key; owner and voting are P2PKH addresses, operator
// is a BLS basic public key.
export interface MasternodeRegistration extends MasternodePlatformFields {
  type: MasternodeType
  collateral: {txid: string; vout: number} | null
  // Which coins the preview may draw on: an address narrows the pool, an
  // outpoint list is the set itself. Null lets the wallet choose.
  fundingSource?: CoreSpendSource | null
  serviceAddress: string | null
  payoutAddress: string
  operatorReward: number
  ownerAddress: string | null
  votingAddress: string | null
  operatorPublicKey: string | null
}

// A ProUpServTx restates the whole service, so every field is the new value.
// operatorPayoutAddress must stay null on a node registered with no operator reward.
export interface MasternodeServiceUpdate extends MasternodePlatformFields {
  serviceAddress: string
  operatorPayoutAddress: string | null
}

export type RevocationReason = 'notSpecified' | 'termination' | 'compromisedKeys' | 'changeOfKeys'

// The wallet's provider keys at the indexes a registration takes, in the form
// ProRegTx carries them.
export interface ProviderKeyIds {
  ownerKeyId: string
  votingKeyId: string
  operatorPublicKey: string
}

// wallet is the chain's lowest index no listed node carries. A new operator key
// PoSe-bans the node until that operator's ProUpServTx; a null payoutAddress keeps the payout.
export type OperatorKeyChoice = {kind: 'keep'} | {kind: 'wallet'} | {kind: 'external'; publicKey: string}
export type VotingKeyChoice = {kind: 'keep'} | {kind: 'wallet'} | {kind: 'external'; address: string}

export interface MasternodeRegistrarUpdate {
  operator: OperatorKeyChoice
  voting: VotingKeyChoice
  payoutAddress: string | null
}

// What a provider transaction is planned from, once the wallet is unlocked.
export interface ProviderTxContext {
  network: Network
  keys: MasternodeKeys
  owned: Masternode[]
  imported: ImportedMasternodeKey[]
  provider: WalletProvider
  grouped: GroupedAddresses
  utxos: UTXO[]
  collaterals: MasternodeCollateral[]
  // Locally broadcast registrations still claiming the mempool. Their keys,
  // service, platform id and collateral are already taken there.
  pending: PendingMasternodeRegistration[]
}

export interface MasternodeUpdateContext extends ProviderTxContext {
  walletId: string
  list: ListedMasternodes | null
}

// spendable is what the fee may come from, before the stored collaterals are taken out.
// collateralDuffs is what the inputs must also cover when the transaction pays its
// own collateral; 0n or undefined when it does not.
export interface ProviderTxPlan {
  payload: ProviderPayload
  signer: ProviderTxSigner
  spendable: UTXO[]
  collateralDuffs?: bigint
}

export type PreparedProviderSigner =
  | ProviderTxSigner
  | {kind: 'encryptedOperatorSecret'; secret: string}

export interface PreparedProviderTx<P extends ProviderPayload = ProviderPayload> {
  network: Network
  payload: P
  signer: PreparedProviderSigner
  inputs: TransferInput[]
  changeAddress: string
  inputTotal: bigint
  feeDuffs: bigint
  collateral?: {address: string; duffs: bigint}
}

export interface SignedProviderTx {
  txHex: string
  fee: bigint
}

// A registration plan plus the keys it resolved: null indexes are keys the
// caller supplied rather than ones the wallet derives.
export interface MasternodeRegistrationPlan extends ProviderTxPlan {
  payload: ProRegTX
  collateralDuffs: bigint
  ownerAddress: string
  votingAddress: string
  operatorPublicKey: string
  ownerKeyIndex: number | null
  votingKeyIndex: number | null
  operatorKeyIndex: number | null
}

// The network's own list, which carries a node exactly while its collateral is
// unspent; askedAt is when the lock pool asked for it, 0 for one it did not ask for.
export interface ListedMasternodes {
  proTxHashes: Set<string>
  askedAt: number
  v24Active: boolean
}

export interface MasternodeScan {
  network: Network
  provider: WalletProvider
  candidates: Masternode[]
}

export interface MasternodeWatch {
  owned: Masternode[]
  fresh: Masternode[]
  stored: MasternodeCollateral[]
}

export class MasternodeNotListedError extends Error {
  constructor() {
    super("The network's masternode list does not carry this node: its collateral was spent, or the list is still arriving")
  }
}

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

// A registration read back from a ProRegTx: the payload always carries all three
// keys, unlike the caller's request where a null one means "the wallet's next".
// An internal collateral carries a zero txid and the output index; the pending
// parser fills in the signed transaction's hash as the final outpoint.
export interface ParsedMasternodeRegistration extends Omit<MasternodeRegistration, 'collateral' | 'fundingSource'> {
  collateral: {txid: string; vout: number}
  internalCollateral: boolean
  ownerAddress: string
  votingAddress: string
  operatorPublicKey: string
}

// A registration read back from the wallet's own unconfirmed broadcast.
export interface PendingMasternodeRegistration extends ParsedMasternodeRegistration {
  proTxHash: string
}

// The fields Core treats as unique to one registration; voting and payout are not.
// A null collateral is one this registration creates, so it claims no outpoint yet.
export type MasternodeRegistrationClaim = Pick<
  ParsedMasternodeRegistration,
  'serviceAddress' | 'platformNodeId' | 'ownerAddress' | 'operatorPublicKey'
> & {
  collateral: {txid: string; vout: number} | null
}

export interface MasternodeRegistrationPreview extends ParsedMasternodeRegistration {
  // The wallet address the registration itself pays the collateral to, if any.
  collateralAddress: string | null
  ownerKeyIndex: number | null
  votingKeyIndex: number | null
  operatorKeyIndex: number | null
  inputs: PreviewEntry[]
  outputs: PreviewEntry[]
  feeDuffs: bigint
  unsignedHex: string
}

// One entry of the network's masternode list. Times are unix seconds, 0 = never.
// Null is a field the source cannot give: the p2p list carries no PoSe score or
// payments, and the ProRegTx fields stay null until the registration is indexed.
export interface NetworkMasternode {
  proTxHash: string
  type: string
  status: string
  posePenaltyScore: number | null
  collateralTxid: string | null
  collateralVout: number | null
  collateralAddress: string | null
  serviceAddress: string | null
  countryCode: string | null
  payeeAddress: string | null
  ownerAddress: string | null
  votingAddress: string
  operatorPublicKey: string
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHttpPort: number | null
  lastPaidBlock: number | null
  lastPaidTime: number | null
  // Known only to the p2p index, which read the ProRegTx at this height.
  registeredHeight: number | null
  isShared: boolean | null
  shares: MasternodeShare[] | null
}

// One participant's contribution to a shared masternode's collateral.
export interface MasternodeShare {
  ownerAddress: string
  amountDuffs: bigint
}

// The fields a key-chain search reads from a listed node or a parsed registration.
export type MasternodeKeyFields = Pick<NetworkMasternode, 'ownerAddress' | 'votingAddress' | 'operatorPublicKey'> & {
  collateralAddress?: string | null
  shares?: MasternodeShare[] | null
}

// A share with the wallet's marks: keyIndex is the owner-chain index holding it,
// null when the seed does not derive it; imported is an imported owner key, and
// canSign says its secret is stored, so it can consent and fund.
export interface OwnedMasternodeShare extends MasternodeShare {
  keyIndex: number | null
  imported: boolean
  canSign: boolean
}

// A masternode this wallet holds a key or the collateral of. A null index is a
// key the seed does not derive; importedRoles are the ones held by an imported key,
// importedSigningRoles the subset whose secret is stored.
export interface Masternode extends NetworkMasternode {
  ownerKeyIndex: number | null
  votingKeyIndex: number | null
  operatorKeyIndex: number | null
  importedRoles: MasternodeKeyChain[]
  importedSigningRoles: MasternodeKeyChain[]
  shares: OwnedMasternodeShare[] | null
}

export interface MasternodeChainStats {
  blockTimeMs: number | null
  masternodeRewardDuffs: bigint | null
  platformRewardDuffs: bigint | null
}

export interface MasternodeNetworkSnapshot extends MasternodeChainStats {
  total: number
  regular: number
  evo: number
  regularEnabled: number
  evoEnabled: number
}

export interface MasternodeStats {
  total: number
  regular: number
  evo: number
  enabled: number
  banned: number
  regularApyPercent: number | null
  evoApyPercent: number | null
  payoutIntervalBlocks: number | null
  payoutIntervalSeconds: number | null
  walletRewardsDuffs: bigint
  walletRewardCount: number
  walletLastRewardTime: number | null
  walletLastRewardBlock: number | null
}

export interface MasternodeHistory {
  proTxHash: string
  payouts: {txid: string; blockHeight: number; time: number; amountDuffs: bigint}[]
  providerTransactions: {txid: string; type: string; blockHeight: number; time: number}[]
}

// publicKey is what the list carries for the role: the address for owner and
// voting, the hex public key for operator. hasPrivateKey is true when the
// secret is stored, which is what lets a key sign.
export interface ImportedMasternodeKey {
  role: MasternodeKeyChain
  publicKey: string
  hasPrivateKey: boolean
}

// One row of a shared registration's share table, already resolved for display.
export interface SharedRegistrationShare {
  index: number
  amountDuffs: bigint
  ownerAddress: string
  refundAddress: string | null
  rewardAddress: string | null
}

// A funding input of the prepared registration that this wallet can sign.
export interface SharedRegistrationFundingInput {
  index: number
  address: string
  amountDuffs: bigint
}

// One output of a prepared registration, so a participant sees where the coins
// go: the collateral output has no address and is flagged.
export interface SharedRegistrationOutput {
  address: string | null
  amountDuffs: bigint
  collateral: boolean
}

// One owner payout entry of a shared registration: where that part of the
// reward goes, in basis points of the owner reward.
export interface SharedRegistrationPayout {
  address: string | null
  reward: number
}

// What any shared registration step shows before signing. A shared
// registration has no top-level owner key; its owners are the shares'.
export interface SharedRegistrationPreview extends MasternodePlatformFields {
  consentHash: string
  type: MasternodeType
  collateral: {txid: string; vout: number}
  serviceAddress: string | null
  operatorPublicKey: string
  operatorReward: number
  votingAddress: string
  payouts: SharedRegistrationPayout[]
  shares: SharedRegistrationShare[]
  signableShares: number[]
  outputs: SharedRegistrationOutput[]
  collateralDuffs: bigint
  warning: string | null
}

// The preview plus this wallet's funding side: the inputs it can sign and the
// ones it could not match to a coin or key it holds.
export interface SharedRegistrationFundingPreview extends SharedRegistrationPreview {
  fundingInputs: SharedRegistrationFundingInput[]
  fundingTotalDuffs: bigint
  unresolvedInputs: number
}

// One share owner's consent, base64 compact signature as shared_combine expects.
export interface SharedRegistrationSignature {
  shareIndex: number
  signature: string
}

export interface SharedRegistrationConsentResult {
  preview: SharedRegistrationPreview
  signatures: SharedRegistrationSignature[]
}

// A shared registration read back before either side signs: its shares, the keys
// this wallet holds for them, and which of those keys have a stored secret.
export interface SharedRegistrationBase {
  tx: Transaction
  network: Network
  shares: SharedRegistrationShare[]
  keys: MasternodeKeys | null
  imported: ImportedMasternodeKey[]
  ownerIndexes: Map<string, number>
  ownedPaths: Map<string, string>
  importedOwners: Set<string>
  signableShares: number[]
}

export interface PreparedSharedDissolve {
  hash: string
  base: SharedRegistrationBase
  transaction: Transaction
  actorIndex: number
  imported: boolean
  encryptedOwnerSecret: string | null
  collateralDuffs: bigint
  feeDuffs: bigint
}

// What outlives the list: the coin a send must not spend, and whether the p2p
// scan already covers the node's payout changes from its registration.
export interface MasternodeCollateral {
  proTxHash: string
  txid: string
  vout: number
  followed: boolean
  type: string | null
  isShared: boolean | null
  shares: OwnedMasternodeShare[] | null
  platformNodeId: string | null
}

export interface OwnedCollateral {
  proTxHash: string
  txid: string
  vout: number
  address: string | null
}

// What a wallet persists to derive its provider keys without the seed. The
// operator node is BLS, which has no xpub encoding; its public key is the
// standard compressed G1 point.
export interface MasternodeKeys {
  collateralXpub: string
  votingXpub: string
  ownerXpub: string
  operatorPublicKey: Uint8Array
  operatorChainCode: Uint8Array
}

export interface ExtendedSecretKey {
  privateKey: Uint8Array
  chainCode: Uint8Array
}

// One derived platform P2P key. The secret is encrypted under the seed; the
// public key alone derives the Tenderdash node id previews need.
export interface PlatformNodeKey {
  keyIndex: number
  publicKey: Uint8Array
  encryptedPrivateKey: string
  used: boolean
}
