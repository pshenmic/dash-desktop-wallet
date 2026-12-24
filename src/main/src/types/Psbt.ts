export interface PsbtKeyValue {
  key: Uint8Array
  value: Uint8Array
}

export interface PsbtBip32Derivation {
  pubkey: Uint8Array
  fingerprint: Uint8Array
  path: number[]
}

export interface PsbtInputMap {
  nonWitnessUtxo: Uint8Array | null
  witnessUtxo: Uint8Array | null
  partialSigs: PsbtKeyValue[]
  sighashType: number | null
  redeemScript: Uint8Array | null
  witnessScript: Uint8Array | null
  bip32Derivations: PsbtBip32Derivation[]
  finalScriptSig: Uint8Array | null
  unknowns: PsbtKeyValue[]
}

export interface PsbtOutputMap {
  redeemScript: Uint8Array | null
  witnessScript: Uint8Array | null
  bip32Derivations: PsbtBip32Derivation[]
  unknowns: PsbtKeyValue[]
}

export interface Psbt {
  unsignedTx: Uint8Array
  xpubs: PsbtKeyValue[]
  version: number | null
  globalUnknowns: PsbtKeyValue[]
  inputs: PsbtInputMap[]
  outputs: PsbtOutputMap[]
}

export interface ParsedTxIn {
  prevTxidBytes: Uint8Array
  prevTxid: string
  vout: number
  scriptSig: Uint8Array
  sequence: number
}

export interface ParsedTxOut {
  value: bigint
  scriptPubKey: Uint8Array
}

export interface ParsedTx {
  version: number
  type: number
  inputs: ParsedTxIn[]
  outputs: ParsedTxOut[]
  lockTime: number
  extraPayload: Uint8Array | null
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

export interface CreatePsbtInputData {
  prevTxBytes: Uint8Array
  derivation?: PsbtBip32Derivation
}
