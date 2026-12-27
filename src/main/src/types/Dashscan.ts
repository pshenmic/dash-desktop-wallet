export interface DashscanPage<T> {
  resultSet: T[]
  pagination: {
    page: number
    limit: number
    // -1 when the result set is empty.
    total: number
  }
}

// No total: the cursor is the only position marker, and null ends the walk.
export interface DashscanCursorPage<T> {
  resultSet: T[]
  pagination: {
    limit: number
    nextCursor: string | null
  }
}

export interface DashscanVIn {
  prevTxHash: string | null
  vOutIndex: number | null
  address: string | null
  amount: string | null
  sequence: number | null
  scriptSigASM: string | null
}

export interface DashscanVOut {
  // Duffs. Documented as a string, served as a number.
  value: number | string | null
  number: number | null
  scriptPubKeyASM: string | null
  scriptPubKeyHex: string | null
  scriptPubKeyType: string | null
  address: string | null
  addresses: string[] | null
  spentTxId: string | null
  spentIndex: number | null
  spentHeight: number | null
}

export interface DashscanTransaction {
  hash: string
  type: string | null
  blockHeight: number | null
  blockHash: string | null
  timestamp: string | null
  amount: string | null
  version: number | null
  size: number | null
  vIn: DashscanVIn[] | null
  vOut: DashscanVOut[] | null
  confirmations: number | null
  instantLock: string | null
  chainLocked: boolean
  coinjoin: boolean
  multisig: boolean
  // The decoded special-transaction payload; a regular transaction carries null.
  extraPayload?: { platformNodeID?: string; proTxHash?: string } | null
}

export interface DashscanUTXO {
  prevTxHash: string | null
  vOutIndex: number | null
  address: string | null
  amount: string | null
  scriptPubKeyHex: string | null
  blockHeight: number | null
  confirmations: number | null
  timestamp?: string | null
}

// Only the field we trust. The same response carries `received` and `sent`,
// which count every change output on both sides and so overstate both.
export interface DashscanXpubSummary {
  balance: string
}

export interface DashscanXpubAddress {
  address: string
  // 0 external (receive), 1 internal (change).
  branch: number
  index: number
  used: boolean
}

export interface DashscanAddressInfo {
  address: string
  balance: string
  txCount: number
}

// One participant's collateral contribution, in duffs. refundAddress is the
// immutable principal refund; rewardAddress falls back to it.
export interface DashscanMasternodeShare {
  ownerAddress: string
  amountDuffs: number
  refundAddress: string | null
  rewardAddress: string | null
}

// /masternodes, straight from Core's `masternodelist json`. `outpoint` is the
// collateral as `txid-vout`; `lastPaidTime` is an ISO date, the epoch for never.
export interface DashscanMasternode {
  proTxHash: string
  address: string
  payee: string
  status: string
  type: string
  posPenaltyScore: number
  lastPaidTime: string
  lastPaidBlock: number
  // An array when a shared node has several owners; an indexer without the
  // share table serves them comma-joined instead.
  ownerAddress: string | string[] | null
  votingAddress: string
  collateralAddress: string
  pubKeyOperator: string
  outpoint: string | null
  platformNodeId: string | null
  platformP2PPort: number | null
  platformHTTPPort: number | null
  geoIpInfo?: {countryCode: string | null} | null
  // Absent until the shared-masternode index is deployed; empty for a regular node.
  shares?: DashscanMasternodeShare[] | null
}

// /chain/deployments, the fields rpc mode reads.
export interface DashscanDeployment {
  id: string | null
  active: boolean | null
  status: string | null
}

export interface DashscanDeployments {
  deployments: DashscanDeployment[]
}

export interface DashscanBroadcastResponse {
  txid: string
}

export interface DashscanVoteBody {
  collateralTxId: string
  collateralIndex: number
  outcome: 'yes' | 'no' | 'abstain'
  time: number
  signature: string
}

export interface DashscanVoteResponse {
  result: unknown
}

export interface DashscanMasternodeStats {
  evo: number
  regular: number
  evoEnabled: number
  regularEnabled: number
}

export interface DashscanChainStats {
  latestHeight: number | null
  blockTime: number | null
}

export interface DashscanBlockReward {
  masternode: number | null
  platform: number | null
}

// /governance/proposals, every governance object Core holds, unpaged. Counts are
// funding votes, weighted; creationTime is an ISO date.
export interface DashscanProposal {
  hash: string
  objectType: string
  name: string
  url: string
  paymentAddress: string
  paymentAmount: number
  startEpoch: number
  endEpoch: number
  creationTime: string
  collateralHash: string
  yesCount: number
  noCount: number
  abstainCount: number
}
