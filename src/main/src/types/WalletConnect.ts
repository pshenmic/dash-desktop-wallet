import type { Network } from './Network'

export type WalletConnectVerifyStatus = 'unverified' | 'verified' | 'domainMismatch' | 'scam'

export type WalletConnectConfigSource = 'preference' | 'env' | 'none'

export interface WalletConnectMetadata {
  name: string
  description: string
  url: string
  icons: string[]
}

export interface WalletConnectProposer {
  publicKey: string
  metadata: WalletConnectMetadata
}

export interface WalletConnectRelayProtocol {
  protocol: string
  data?: string
}

export interface WalletConnectNamespaceProposal {
  chains?: string[]
  methods?: string[]
  events?: string[]
}

export interface WalletConnectApprovedNamespace {
  chains?: string[]
  accounts: string[]
  methods: string[]
  events: string[]
}

export interface WalletConnectApprovedPlan {
  network: Network
  dashevoMethods: string[] | null
  includeBip122: boolean
}

export interface WalletConnectPairingUri {
  topic: string
  version: number
  relayProtocol: string
  symKey: Uint8Array
  expiryTimestamp: number | null
  methods: string[]
}

export interface WalletConnectProposal {
  handle: string
  id: number
  pairingTopic: string
  requiredNamespaces: Record<string, WalletConnectNamespaceProposal>
  optionalNamespaces: Record<string, WalletConnectNamespaceProposal>
  relays: WalletConnectRelayProtocol[]
  proposer: WalletConnectProposer
  chains: string[]
  methods: string[]
  expiryTimestamp: number
  verifyStatus: WalletConnectVerifyStatus
}

export interface WalletConnectSessionRow {
  wallet_id: string
  topic: string
  peer_name: string
  peer_url: string
  peer_description: string
  peer_icon: string | null
  chains_json: string
  methods_json: string
  encrypted_session_blob: string
  expiry: number
  created_at: number
}

export interface WalletConnectSession {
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

export interface WalletConnectSessionSecret {
  symKeyHex: string
  peerPublicKeyHex: string
  selfPublicKeyHex: string
  namespaces: Record<string, WalletConnectApprovedNamespace>
}

export interface WalletConnectPendingRequest {
  id: number
  topic: string
  walletId: string
  chainId: string
  method: string
  params: unknown
  appConnectUri: string | null
  peer: WalletConnectMetadata
  expiresAt: number
}

export interface WalletConnectStatus {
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
  pendingProposals: WalletConnectProposal[]
  pendingRequests: WalletConnectPendingRequest[]
  lastError: string | null
}

export interface WalletConnectConfigUpdate {
  enabled?: boolean
  projectId?: string | null
}

export interface WalletConnectRespondParams {
  topic: string
  id: number
  approved: boolean
  identityId?: string
  password?: string
}

export interface WalletConnectPairResult {
  topic: string
  proposal: WalletConnectProposal | null
}

export interface WalletConnectError {
  code: number
  message: string
}

export type WalletConnectJsonRpcMessage =
  | { kind: 'request'; id: number; method: string; params: unknown }
  | { kind: 'result'; id: number; result: unknown }
  | { kind: 'error'; id: number; error: WalletConnectError }

export interface WalletConnectRelaySubscriptionData {
  topic: string
  message: string
  publishedAt: number
  tag: number
}

export interface WalletConnectX25519KeyPair {
  secretKey: Uint8Array
  publicKey: Uint8Array
}

export interface WalletConnectRelayAuthKey {
  seed: Uint8Array
  publicKey: Uint8Array
  didKey: string
}

export interface WalletConnectValidationError {
  ok: false
  code: number
  message: string
}

export type WalletConnectProposalValidation =
  | { ok: true; plan: WalletConnectApprovedPlan }
  | WalletConnectValidationError

export type WalletConnectRequestValidation =
  | { ok: true }
  | WalletConnectValidationError

export interface WalletConnectAppConnectResult {
  status: 'ok'
  identity: string
  keysAdded: number[]
}

export interface WalletConnectGetIdentitiesResult {
  identities: Array<{ identityId: string; username?: string }>
}
