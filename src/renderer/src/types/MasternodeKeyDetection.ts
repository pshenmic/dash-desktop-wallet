import type { MasternodeKeyRole, Network, NetworkMasternodeDto } from '@renderer/api/types'

export type DetectedMasternodeKey =
  | { kind: 'empty' }
  | {
      kind: 'bls'
      normalizedKey: string
      role: 'operator'
      publicKey: string
    }
  | {
      kind: 'wif'
      normalizedKey: string
      keyNetwork: Network
      address: string
      networkMismatch: boolean
    }
  | { kind: 'invalid'; message: string }

export interface DetectedMasternodeKeyItem {
  id: string
  rawToken: string
  detection: Exclude<DetectedMasternodeKey, { kind: 'empty' }>
}

export interface VerifiedMasternodeMatch {
  node: NetworkMasternodeDto
  roles: MasternodeKeyRole[]
}

export type KeyVerificationStatus =
  | { status: 'checking' }
  | { status: 'syncing' }
  | { status: 'unmatched' }
  | { status: 'pending-share'; shareIndices: number[]; roles: ['owner'] }
  | { status: 'matched'; nodes: VerifiedMasternodeMatch[]; roles: MasternodeKeyRole[] }
  | { status: 'error'; message: string }

export type UnmatchedWifRoleMap = Readonly<Record<string, 'owner' | 'voting'>>

export interface PendingShareKeyTarget {
  index: number
  ownerAddress: string
}

export interface ImportableKeyEntry {
  keyId: string
  role: MasternodeKeyRole
  normalizedKey: string
}

export interface DraftKeyInputUpdate {
  tokensToCommit: string[]
  draftInput: string
}
