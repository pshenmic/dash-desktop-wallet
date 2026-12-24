export type VoteOutcome = 'yes' | 'no' | 'abstain'

// A governance proposal as its object's data states it. Epochs and createdAt
// are unix seconds.
export interface Proposal {
  hash: string
  name: string
  url: string
  paymentAddress: string
  paymentDuffs: bigint
  startEpoch: number
  endEpoch: number
  createdAt: number
  collateralHash: string
}

// A vote as a peer relayed it, with Core's codes. voter is the address its signature
// recovers to (null for none); it counts only as the collateral's node's voting key.
export interface GovernanceVote {
  hash: string
  collateralTxid: string
  collateralVout: number
  parentHash: string
  outcome: number
  signal: number
  time: number
  voter: string | null
}

// The voting key of one of this wallet's nodes. votingKeyIndex is null when an
// imported key signs instead.
export interface VotingKeyNode {
  proTxHash: string
  votingKeyIndex: number | null
  votingAddress: string
}

// What signing a node's vote needs, once the node passed the checks before relaying.
export interface VotingNode extends VotingKeyNode {
  collateralTxid: string
  collateralVout: number
}

// Funding votes, weighted as Core counts them: an evonode's counts four times.
export interface ProposalTally {
  yes: number
  no: number
  abstain: number
}

// Platform's ContestedDocumentVotePollWinnerInfo variants.
export type ContestedResourceOutcome = 'WonByIdentity' | 'Locked' | 'NoWinner'

// The tally of one Platform vote poll. A contender is an identity that has a
// document contending for the resource; lock and abstain are the two other choices.
export interface ContestedResourceVote {
  contenders: Array<{identifier: string; votes: number}>
  lockVotes: number
  abstainVotes: number
  outcome: ContestedResourceOutcome | null
  winner: string | null
}

// One open Platform vote poll. Index values stay base64 of their serialized
// form because that is what a vote transition carries; only the contract knows
// how to read them as a label or a number. Text values are also decoded, which
// covers the DPNS names wallets can vote on.
export interface ContestedResource {
  contractId: string
  documentTypeName: string
  indexName: string
  indexValues: string[]
  indexValuesText: Array<string | null>
  endsAt: number
  vote: ContestedResourceVote
}

// What a vote names: the poll as listed. Index values stay in their base64 form
// so a caller can pass what getContestedResources answered unchanged.
export interface ContestedResourceVoteRequest {
  contractId: string
  documentTypeName: string
  indexName: string
  indexValues: string[]
}

export type ContestedResourceVoteChoice =
  | {kind: 'towardsIdentity'; identifier: string}
  | {kind: 'lock'}
  | {kind: 'abstain'}

// peers asked for the vote after its announcement; accepted is how many of them
// then served it back, which Core does only for a vote it kept.
export interface VoteRelay {
  peers: number
  accepted: number
}

export interface VoteResult extends VoteRelay {
  proTxHash: string
}

export type MyProposalStatus =
  | 'waiting_confirmations'
  | 'ready_to_submit'
  | 'submitted'
  | 'active'
  | 'failed'

export type ProposalField =
  | 'name'
  | 'url'
  | 'paymentAddress'
  | 'paymentAmount'
  | 'paymentCount'
  | 'firstSuperblockHeight'
  | 'payload'

export interface GovernanceParams {
  superblockStartHeight: number
  superblockCycle: number
  maturityWindow: number
  minQuorum: number
  proposalFeeDuffs: bigint
  targetSpacingSecs: number
}

export interface SubsidyParams {
  halvingInterval: number
  budgetPaymentsStart: number
  v20Height: number
  minDifficultyBits: number | null
}

export interface SuperblockDate {
  height: number
  estimatedTime: number
  votingCutoffHeight: number
  votingCutoffEstimate: number
  cutoffSoon: boolean
  budgetDuffs: bigint
}

export interface GovernanceClockInfo {
  network: 'mainnet' | 'testnet'
  tipHeight: number
  tipTime: number
  superblockCycle: number
  maturityWindow: number
  cycleProgress: number
  lastSuperblock: number
  nextSuperblock: number
  blocksToSuperblock: number
  superblockEta: number
  votingCutoffHeight: number
  votingCutoffEstimate: number
  votingOpen: boolean
  budgetDuffs: bigint
  committedDuffs: bigint
  availableDuffs: bigint
  passingCount: number
  upcomingSuperblocks: SuperblockDate[]
}

export interface ProposalDraft {
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  coins?: Array<{txid: string; vout: number}>
}

export interface ProposalPreview {
  proposalHash: string
  dataJson: string
  dataHex: string
  govObjHex: string
  startEpoch: number
  endEpoch: number
  collateralFeeDuffs: bigint
  networkFeeDuffs: bigint
  totalDuffs: bigint
  createdAt: number
}

export interface MyProposalRow {
  wallet_id: string
  id: string
  proposal_hash: string
  name: string
  url: string
  payment_address: string
  payment_amount_duffs: string
  payment_count: number
  first_superblock_height: number
  start_epoch: number
  end_epoch: number
  collateral_txid: string | null
  govobj_hex: string | null
  status: MyProposalStatus
  error: string | null
  created_at: number
  updated_at: number
}

export interface MyProposal {
  walletId: string
  id: string
  proposalHash: string
  name: string
  url: string
  paymentAddress: string
  paymentAmountDuffs: bigint
  paymentCount: number
  firstSuperblockHeight: number
  startEpoch: number
  endEpoch: number
  collateralTxid: string | null
  govobjHex: string | null
  status: MyProposalStatus
  error: string | null
  confirmations: number
  requiredConfirmations: number
  createdAt: number
  updatedAt: number
}

export interface MyProposalUpdatePatch {
  status?: MyProposalStatus
  collateralTxid?: string | null
  govobjHex?: string | null
  error?: string | null
  updatedAt?: number
}

export interface GovObjRelayResult {
  peers: number
  accepted: number
}

