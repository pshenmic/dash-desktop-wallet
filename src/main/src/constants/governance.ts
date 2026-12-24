import {DUFFS_PER_DASH} from './chain'
import type {Network} from '../types/Network'
import type {GovernanceParams, SubsidyParams} from '../types/Governance'

export const PROPOSAL_FEE_DUFFS = DUFFS_PER_DASH
export const PROPOSAL_FEE_CONFIRMATIONS = 6
export const PROPOSAL_MIN_SUBMIT_CONFIRMATIONS = 1
export const PROPOSAL_NAME_MAX_LEN = 40
export const PROPOSAL_URL_MAX_LEN = 255
export const PROPOSAL_MAX_DATA_BYTES = 512
export const PROPOSAL_MAX_PAYMENTS = 12
export const PROPOSAL_PAYMENT_DATE_CHOICES = 12
export const MAX_MONEY_DUFFS = 21_000_000n * DUFFS_PER_DASH

// Core's trigger builder estimates superblock time as 2.62 min/block (157.2s).
// Epochs keep the consensus target spacing (150s), matching dash-qt.
export const ETA_BLOCK_TENTHS = 1_572
export const TARGET_BLOCK_SPACING_SECS = 150

// Cutoff warning window for default first superblock selection.
export const CUTOFF_SOON_SECS: Record<Network, number> = {
  mainnet: 2 * 24 * 60 * 60,
  testnet: 60 * 60,
}

export const GOVERNANCE_PARAMS: Record<Network, GovernanceParams> = {
  mainnet: {
    superblockStartHeight: 614_820,
    superblockCycle: 16_616,
    maturityWindow: 1_662,
    minQuorum: 10,
    proposalFeeDuffs: PROPOSAL_FEE_DUFFS,
    targetSpacingSecs: TARGET_BLOCK_SPACING_SECS,
  },
  testnet: {
    superblockStartHeight: 4_200,
    superblockCycle: 24,
    maturityWindow: 8,
    minQuorum: 1,
    proposalFeeDuffs: PROPOSAL_FEE_DUFFS,
    targetSpacingSecs: TARGET_BLOCK_SPACING_SECS,
  },
}

// Subsidy parameters from Dash Core chainparams.cpp for CSuperblock::GetPaymentsLimit.
export const SUBSIDY_PARAMS: Record<Network, SubsidyParams> = {
  mainnet: {
    halvingInterval: 210_240,
    budgetPaymentsStart: 328_008,
    v20Height: 1_987_776,
    minDifficultyBits: null,
  },
  testnet: {
    halvingInterval: 210_240,
    budgetPaymentsStart: 4_100,
    v20Height: 905_100,
    minDifficultyBits: 0x1e0fffff,
  },
}

export const ZERO_HASH_HEX = '0'.repeat(64)
export const PROPOSAL_OBJECT_TYPE = 1
export const PROPOSAL_REVISION = 1
export const PROPOSAL_PARENT_VOUT = 0xffffffff

// Approximate tip heights used only as a last resort when neither P2P nor RPC reports a height.
export const FALLBACK_TIP_HEIGHT: Record<Network, number> = {
  mainnet: 2_210_000,
  testnet: 1_200_000,
}
