import type {
  MasternodeDto,
  MasternodeUpdateResult,
  SharedRegistrationSignatureDto,
} from '@renderer/api/types'
import type { SharedDissolveMode } from '@renderer/enums/Masternodes'

export interface SharedDissolveActorOption {
  actorIndex: number
  ownerAddress: string
  amountDuffs: bigint
  ratio: number
  origin: 'wallet' | 'imported'
}

export interface SharedDissolveDecodedInput {
  index: number
  txId: string
  vOut: number
  matchesCollateral: boolean
}

export interface SharedDissolveDecodedOutput {
  index: number
  address: string | null
  amountDuffs: bigint
  scriptLabel: string
  scriptHex: string
}

export interface DecodedSharedDissolveTx {
  txid: string
  hex: string
  version: number
  proTxHash: string
  actorIndex: number
  sigCount: number
  signedSigCount: number
  sigs: string[]
  inferredMode: SharedDissolveMode
  dissolveSignHash: string
  inputs: SharedDissolveDecodedInput[]
  outputs: SharedDissolveDecodedOutput[]
  totalOutputDuffs: bigint
  matchesNodeProTxHash: boolean
  spendsNodeCollateral: boolean | null
}

export interface SharedDissolveOutputDto {
  address: string | null
  amountDuffs: bigint
  shareIndex: number | null
  penaltyDeltaDuffs: bigint
}

export interface SharedDissolvePreviewDto {
  proTxHash: string
  actorIndex: number
  mode: SharedDissolveMode
  dissolveSignHash: string
  collateralOutpoint: string
  earlyPeriodBlocks: number
  blocksRemainingInEarlyPeriod: number
  earlyPenaltyDuffs: bigint
  feeDuffs: bigint
  outputs: SharedDissolveOutputDto[]
  unsignedHex: string
}

export interface SharedDissolveConsentResultDto {
  proTxHash: string
  dissolveSignHash: string
  signatures: SharedRegistrationSignatureDto[]
  updatedTxHex?: string | null
}

export interface SharedDissolveApiContract {
  previewDissolveSharedMasternode: (
    walletId: string,
    proTxHash: string,
    actorIndex: number,
  ) => Promise<SharedDissolvePreviewDto>
  dissolveSharedMasternode: (
    walletId: string,
    proTxHash: string,
    actorIndex: number,
    password: string,
  ) => Promise<MasternodeUpdateResult>
  signSharedMasternodeDissolve: (
    walletId: string,
    txHex: string,
    password: string,
  ) => Promise<SharedDissolveConsentResultDto>
}

export type SharedDissolveActionResult =
  | { mode: SharedDissolveMode.Unilateral; result: MasternodeUpdateResult }
  | { mode: SharedDissolveMode.Cooperative; result: SharedDissolveConsentResultDto }

export interface DissolveSharedMasternodeModalProps {
  walletId: string
  node: MasternodeDto
  walletAddresses?: ReadonlySet<string>
  open: boolean
  onClose: () => void
}
