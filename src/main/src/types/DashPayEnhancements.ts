import type {Network} from './Network'

export type TipAddressKind = 'core' | 'platform' | 'shielded'

export interface TipAddresses {
  core: string | null
  platform: string | null
  shielded: string | null
  updatedAt: number | null
}

export interface DashPayProfile {
  identifier: string
  documentId: string | null
  revision: number | null
  displayName: string | null
  publicMessage: string | null
  avatarUrl: string | null
  avatarHash: string | null
  avatarFingerprint: string | null
  avatarDataUrl: string | null
  tipAddresses: TipAddresses
  updatedAt: number | null
}

export interface DashPayProfileUpdate {
  displayName: string | null
  publicMessage: string | null
  avatarUrl: string | null
  avatarHash: string | null
  avatarFingerprint: string | null
}

export interface AvatarPreview {
  url: string
  dataUrl: string
  mimeType: string
  byteLength: number
  avatarHash: string
  avatarFingerprint: string
  width: number | null
  height: number | null
}

export type DashPayNotificationKind =
  | 'contact_request'
  | 'contact_accepted'
  | 'payment_received'
  | 'invitation'
  | 'app_connect'

export interface DashPayNotification {
  id: string
  walletId: string
  identityId: string
  kind: DashPayNotificationKind
  title: string
  body: string
  counterpartyId: string | null
  txid: string | null
  readAt: number | null
  createdAt: number
}

export interface DashPayNotificationRow {
  wallet_id: string
  id: string
  identity_id: string
  kind: string
  title: string
  body: string
  counterparty_id: string | null
  txid: string | null
  read_at: number | null
  created_at: number
}

export interface AppConnectKeySpec {
  purpose: 'AUTHENTICATION' | 'ENCRYPTION' | 'DECRYPTION' | 'TRANSFER'
  securityLevel: 'MASTER' | 'CRITICAL' | 'HIGH' | 'MEDIUM'
  contractId: string | null
  documentType: string | null
}

export type AppConnectGrantStatus = 'active' | 'revoked'

export interface AppConnectGrant {
  id: string
  walletId: string
  identityId: string
  appName: string
  origin: string | null
  contractId: string | null
  keyIds: number[]
  status: AppConnectGrantStatus
  createdAt: number
  revokedAt: number | null
}

export interface AppConnectGrantRow {
  wallet_id: string
  id: string
  identity_id: string
  app_name: string
  origin: string | null
  contract_id: string | null
  key_ids_json: string
  status: string
  created_at: number
  revoked_at: number | null
}

export interface AppConnectInspection {
  kind: 'connect' | 'sign'
  valid: boolean
  error: string | null
  network: Network | null
  appName: string | null
  origin: string | null
  contractId: string | null
  contractFound: boolean | null
  contractOwnerId: string | null
  callbackUrl: string | null
  requestedKeys: AppConnectKeySpec[]
  expiresAt: number | null
  expired: boolean
  transitionBytes: number | null
  transitionHash: string | null
  summary: string
}

export interface AppConnectApprovalResult {
  grant: AppConnectGrant
  stHash: string | null
}

export type StashedLinkKind = 'payment' | 'contact' | 'invitation'

export interface StashedLink {
  id: string
  network: Network
  kind: StashedLinkKind
  stashedAt: number
  expiresAt: number
}

export interface StashedLinkRow {
  network: string
  id: string
  kind: string
  encrypted_uri: string
  stashed_at: number
  expires_at: number
}

export interface InvitationInspection {
  status: 'valid' | 'claimed' | 'expired' | 'invalid'
  reason: string | null
  network: Network | null
  inviterId: string | null
  inviterUsername: string | null
  fundingDuffs: bigint | null
  contestedAllowed: boolean
  expiresAt: number | null
  stashedId: string | null
}

export interface InvitationClaimResult {
  identifier: string
  username: string | null
  stHash: string | null
}

export function notificationFromRow(row: DashPayNotificationRow): DashPayNotification {
  return {
    id: row.id,
    walletId: row.wallet_id,
    identityId: row.identity_id,
    kind: row.kind as DashPayNotificationKind,
    title: row.title,
    body: row.body,
    counterpartyId: row.counterparty_id,
    txid: row.txid,
    readAt: row.read_at,
    createdAt: row.created_at,
  }
}

export function appConnectGrantFromRow(row: AppConnectGrantRow): AppConnectGrant {
  let keyIds: number[] = []
  try {
    const parsed = JSON.parse(row.key_ids_json)
    if (Array.isArray(parsed)) keyIds = parsed.filter((value): value is number => typeof value === 'number')
  } catch {
    keyIds = []
  }
  return {
    id: row.id,
    walletId: row.wallet_id,
    identityId: row.identity_id,
    appName: row.app_name,
    origin: row.origin,
    contractId: row.contract_id,
    keyIds,
    status: row.status === 'revoked' ? 'revoked' : 'active',
    createdAt: row.created_at,
    revokedAt: row.revoked_at,
  }
}

export function stashedLinkFromRow(row: StashedLinkRow): StashedLink {
  return {
    id: row.id,
    network: row.network as Network,
    kind: row.kind as StashedLinkKind,
    stashedAt: row.stashed_at,
    expiresAt: row.expires_at,
  }
}
