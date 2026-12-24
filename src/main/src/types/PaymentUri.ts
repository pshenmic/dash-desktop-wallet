import type { Network } from './Network'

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

export interface Bip70RawOutput {
  amount: bigint | null
  script: Uint8Array
}

export interface Bip70PaymentDetailsMessage {
  network: string | null
  outputs: Bip70RawOutput[]
  time: bigint
  expires: bigint | null
  memo: string | null
  paymentUrl: string | null
  merchantData: Uint8Array | null
}

export interface Bip70PaymentRequestMessage {
  paymentDetailsVersion: number | null
  pkiType: string | null
  pkiData: Uint8Array | null
  serializedPaymentDetails: Uint8Array
  signature: Uint8Array | null
}

export interface Bip70PaymentMessage {
  merchantData: Uint8Array | null
  transactions: Uint8Array[]
  refundTo: Bip70RawOutput[]
  memo: string | null
}

export interface Bip70PaymentAckMessage {
  payment: Bip70PaymentMessage
  memo: string | null
}

export interface VerifiedBip70Request {
  merchant: Bip70Merchant
  memo: string | null
  outputs: Bip70Output[]
  totalDuffs: bigint
  time: number
  expiresAt: number | null
  paymentUrl: string | null
  merchantData: Uint8Array | null
}

export interface Bip70VerifyOptions {
  trustedRootsPem?: string[]
  allowHttpLoopback?: boolean
}

export type Bip70VerifyResult =
  | { ok: true; request: VerifiedBip70Request }
  | { ok: false; reason: Bip70FailureReason; expired?: boolean; detail?: string }

export interface QrScanResult {
  texts: string[]
}

export interface ScreenCaptureResult {
  dataUrl: string
  width: number
  height: number
}

export interface Bip70OpenRequestEntry {
  id: string
  orderKey: string
  walletId: string
  network: Network
  requestHost: string
  verified: VerifiedBip70Request
}
