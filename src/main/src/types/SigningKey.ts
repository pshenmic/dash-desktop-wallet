export type DerivedSigningKeyRole = 'wallet' | 'owner' | 'voting' | 'collateral'
export type ImportedSigningKeyRole = 'owner' | 'voting'

// One key the wallet can sign with. An imported key has no derivation path and
// is identified by its role and address.
export type SigningKey =
  | {kind: 'derived'; address: string; path: string; role: DerivedSigningKeyRole}
  | {kind: 'imported'; address: string; path: null; role: ImportedSigningKeyRole}

// One input the caller asks to sign. The address is optional: it is read from
// the output the input spends when the wallet has that output stored, and a
// given one must match it.
export interface SignTransactionInput {
  inputIndex: number
  address?: string
}
