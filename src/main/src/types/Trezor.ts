import type { Network } from './Network'

export type HardwareDeviceType = 'trezor_one' | 'trezor_t'

export interface TrezorFeatures {
  vendor: string | null
  majorVersion: number
  minorVersion: number
  patchVersion: number
  bootloaderMode: boolean
  pinProtection: boolean
  passphraseProtection: boolean
  initialized: boolean
  unlocked: boolean
  backupAvailability: number | null
  model: string | null
  fwVendor: string | null
  unfinishedBackup: boolean | null
  noBackup: boolean | null
  recoveryStatus: number
  capabilities: number[]
  sessionId: Uint8Array | null
  safetyChecks: number | null
  internalModel: string | null
  firmwareCorrupted: boolean
}

export interface TrezorFailure {
  code: number | null
  message: string | null
}

export interface TrezorGetPublicKey {
  addressN: number[]
  coinName: string
  ignoreXpubMagic: boolean
}

export interface TrezorPublicKey {
  xpub: string
  rootFingerprint: number | null
}

export interface TrezorGetAddress {
  addressN: number[]
  coinName: string
  showDisplay: boolean
}

export interface TrezorAddress {
  address: string
}

export interface TrezorSignMessage {
  addressN: number[]
  message: Uint8Array
  coinName: string
}

export interface TrezorMessageSignature {
  address: string
  signature: Uint8Array
}

export interface TrezorSignTx {
  outputsCount: number
  inputsCount: number
  coinName: string
  version: number
  lockTime: number
}

export interface TrezorTxInput {
  addressN: number[]
  prevHash: Uint8Array
  prevIndex: number
  scriptSig?: Uint8Array
  sequence: number
  amount?: bigint
}

export interface TrezorBinaryOutput {
  amount: bigint
  scriptPubKey: Uint8Array
}

export interface TrezorTxOutput {
  address?: string
  addressN: number[]
  amount: bigint
  scriptType: number
}

export interface TrezorTxDetails {
  requestIndex: number | null
  txHash: Uint8Array | null
  extraDataLen: number | null
  extraDataOffset: number | null
}

export interface TrezorTxSerialized {
  signatureIndex: number | null
  signature: Uint8Array | null
  serializedTx: Uint8Array | null
}

export interface TrezorTxRequest {
  requestType: number | null
  details: TrezorTxDetails | null
  serialized: TrezorTxSerialized | null
}

export interface TrezorTxAckBody {
  version?: number
  inputs?: TrezorTxInput[]
  binOutputs?: TrezorBinaryOutput[]
  lockTime?: number
  outputs?: TrezorTxOutput[]
  inputsCnt?: number
  outputsCnt?: number
  extraData?: Uint8Array
  extraDataLen?: number
}

export interface TrezorPreviousTxStream {
  version: number
  lockTime: number
  inputs: TrezorTxInput[]
  outputs: TrezorBinaryOutput[]
  extraData: Uint8Array
}

export interface TrezorSignTxPlan {
  request: TrezorSignTx
  inputs: TrezorTxInput[]
  outputs: TrezorTxOutput[]
  previous: Map<string, TrezorPreviousTxStream>
  inputPubkeys: Uint8Array[]
}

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

export interface TrezorLink {
  send(packet: Uint8Array, timeoutMs: number): Promise<void>
  receive(timeoutMs: number): Promise<Uint8Array>
  close(): Promise<void>
}

export interface TrezorTransport {
  readonly kind: 'usb' | 'emulator' | 'mock'
  readonly usbDriverAvailable: boolean
  readonly notice: string | null
  listDevices(): Promise<TrezorDeviceInfo[]>
  open(deviceId?: string): Promise<TrezorLink>
}

export type TrezorErrorCode =
  | 'missing'
  | 'multiple'
  | 'busy'
  | 'usb'
  | 'transport'
  | 'firmware'
  | 'model'
  | 'version'
  | 'backup'
  | 'safety'
  | 'universal'
  | 'not_ready'
  | 'wrong_pin'
  | 'pin_timeout'
  | 'passphrase_mismatch'
  | 'invalid_input'
  | 'refused'
  | 'cancelled'
  | 'protocol'
  | 'mismatch'
  | 'unsupported'
