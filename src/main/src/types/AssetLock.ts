import {Transaction as SDKTransaction} from 'dash-core-sdk'
import {AssetLockProofParams} from '../../platform/types/messages'
import {CoreSpendSource} from './CoinSelection'
import {PlatformSourceCandidate} from './PlatformTransfer'
import {AssetLockFundingStatus} from '../enums/AssetLockFundingStatus'

export type AssetLockFundingKind = 'address' | 'shielded' | 'identity' | 'identityTopUp'

// Funding inputs the orchestrator gathers so a destination service prices and
// selects over them without calling another service.
export interface FundingContext {
  feeCredits: bigint
  candidates: PlatformSourceCandidate[]
  getUsedAddresses: (addresses: string[]) => Promise<string[]>
}

export interface FundingRequest {
  kind: AssetLockFundingKind
  destination: string
  amountDuffs: bigint
  source?: CoreSpendSource
}

export type AssetLockProgressEvent =
  | {phase: 'broadcastingL1'; txid: string}
  | {phase: 'waitingChainLock'}
  | {phase: 'broadcastingST'; proof: AssetLockProofParams}

export type AssetLockProgress = (event: AssetLockProgressEvent) => void

export interface FundingResult {
  stHash: string
  identifier?: string
  shieldAmountCredits?: bigint
}

export type FundingTransition = (proof: AssetLockProofParams) => Promise<FundingResult>

export interface AssetLockFundingRow {
  id: number
  walletId: string
  txid: string
  outputIndex: number
  creditDerivationPath: string
  amountDuffs: bigint
  toPlatformAddress: string
  kind: AssetLockFundingKind
  status: AssetLockFundingStatus
  stHash: string | null
  error: string | null
  identityIndex: number | null
  txHex: string | null
  assetLockProof: AssetLockProofParams | null
  createdAt: number
}

export interface BuiltAssetLock {
  tx: SDKTransaction
  txid: string
  creditAddress: string
  creditDerivationPath: string
  inputAddresses: string[]
}

export interface AcquiredAssetLock {
  row: AssetLockFundingRow
  proof: AssetLockProofParams
}

export interface AcquireParams extends FundingRequest {
  walletId: string
  seed: Uint8Array
  credit?: {address: string; derivationPath: string}
  identityIndex?: number | null
}
