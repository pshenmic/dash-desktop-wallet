export interface PlatformExplorerPage<T> {
  resultSet: T[]
  pagination: {
    page: number | null
    limit: number | null
    total: number
  }
}

// One state transition as seen through a platform address. `amount` is the net
// credit movement across every requested address the transition touched, so the
// two addresses of an internal transfer cancel; `addressesCount` says how many
// of them it was, and the address fields are null past one.
export interface PlatformExplorerAddressTransition {
  hash: string
  index: number | null
  blockHash: string | null
  blockHeight: number | null
  type: string
  batchType: string | null
  timestamp: string | null
  gasUsed: number | null
  status: string | null
  error: string | null
  incoming: boolean | null
  amount: string | null
  base58Address: string | null
  bech32mAddress: string | null
  addressesCount: number | null
}

// One state transition owned by or paid to an identity, including the ones
// that move no credits. `amount` is null for key updates, document batches and
// votes.
export interface PlatformExplorerIdentityTransaction {
  hash: string
  index: number | null
  blockHash: string | null
  blockHeight: number | null
  type: string
  batchType: string | null
  data: string | null
  timestamp: string | null
  gasUsed: number | null
  status: string | null
  error: string | null
  owner: {identifier: string | null} | null
  incoming: boolean | null
  amount: string | null
  base58Address: string | null
  bech32mAddress: string | null
}

export interface PlatformExplorerTransition {
  hash: string
  type: string
  timestamp: string | null
  blockHeight: number | null
  gasUsed: number | null
  status: string | null
  error: string | null
  data: string | null
}
