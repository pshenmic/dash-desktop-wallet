import type { MasternodeKeyRole, Network, NetworkMasternodeDto } from '@renderer/api/types'

export type DetectedMasternodeKey =
  | { kind: 'empty' }
  | {
      kind: 'bls'
      normalizedKey: string
      role: 'operator'
      publicKey: string
      hasSecret: true
    }
  | {
      kind: 'bls-pub'
      normalizedKey: string
      role: 'operator'
      publicKey: string
      hasSecret: false
    }
  | {
      kind: 'wif'
      normalizedKey: string
      keyNetwork: Network
      address: string
      networkMismatch: boolean
      hasSecret: true
    }
  | {
      kind: 'address'
      normalizedKey: string
      keyNetwork: Network
      address: string
      networkMismatch: boolean
      hasSecret: false
    }
  | {
      kind: 'pubkey'
      normalizedKey: string
      keyNetwork: Network | null
      address: string | null
      networkMismatch: false
      hasSecret: false
    }
  | { kind: 'invalid'; message: string }

export type ValidDetectedMasternodeKey = Exclude<DetectedMasternodeKey, { kind: 'empty' | 'invalid' }>

export type OwnerOrVotingKeyDetection = Extract<DetectedMasternodeKey, { kind: 'wif' | 'address' | 'pubkey' }>

export type OperatorKeyDetection = Extract<DetectedMasternodeKey, { kind: 'bls' | 'bls-pub' }>

export type ManageKeysModalTab = 'import' | 'imported'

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
  hasSecret: boolean
}

export interface DraftKeyInputUpdate {
  tokensToCommit: string[]
  draftInput: string
}
