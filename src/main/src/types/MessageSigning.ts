export type VerifyMessageOutcome =
  | 'verified'
  | 'invalidAddress'
  | 'addressNoKey'
  | 'malformedSignature'
  | 'pubkeyNotRecovered'
  | 'notSigned'

export interface VerifyMessageResult {
  outcome: VerifyMessageOutcome
  valid: boolean
  recoveredAddress: string | null
  message: string
}

export type DecodedDestination =
  | { kind: 'p2pkh'; hash: Uint8Array }
  | { kind: 'p2sh' }
  | { kind: 'invalid' }

export interface RecoveredMessageKey {
  pubkey: Uint8Array
  compressed: boolean
}
