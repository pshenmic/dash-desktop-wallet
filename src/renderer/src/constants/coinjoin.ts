import type { CoinJoinPoolMessage, CoinJoinPoolState, CoinJoinState } from '@renderer/api/types'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'

export const COINJOIN_ROUTE = '/coinjoin'

export const COINJOIN_POLL_INTERVAL_MS = 4_000

export const COINJOIN_MIN_ROUNDS = 2
export const COINJOIN_MAX_ROUNDS = 16
export const COINJOIN_MIN_AMOUNT_DASH = 2
export const COINJOIN_MAX_AMOUNT_DASH = 21_000_000
export const COINJOIN_MIN_SESSIONS = 1
export const COINJOIN_MAX_SESSIONS = 10
export const COINJOIN_MIN_DENOMS = 10
export const COINJOIN_MAX_DENOMS = 100_000
export const COINJOIN_MIXED_INPUT_WARNING_COUNT = 10
export const COINJOIN_ESTIMATED_INPUT_FEE_DUFFS = 148n
export const COINJOIN_ESTIMATED_OUTPUT_FEE_DUFFS = 44n

export const COINJOIN_STATE_LABELS: Record<CoinJoinState, string> = {
  disabled: 'Disabled',
  idle: 'Idle',
  mixing: 'Mixing',
  waiting_confirmations: 'Waiting',
  not_enough_funds: 'Low balance',
  no_masternodes: 'No nodes',
  rpc_mode: 'RPC mode',
  locked: 'Locked',
  error: 'Error',
}

export const COINJOIN_STATE_TONES: Record<CoinJoinState, StatusPillTone> = {
  disabled: StatusPillTone.Inactive,
  idle: StatusPillTone.Inactive,
  mixing: StatusPillTone.Success,
  waiting_confirmations: StatusPillTone.Warning,
  not_enough_funds: StatusPillTone.Warning,
  no_masternodes: StatusPillTone.Warning,
  rpc_mode: StatusPillTone.Warning,
  locked: StatusPillTone.Inactive,
  error: StatusPillTone.Danger,
}

export const COINJOIN_POOL_STATE_LABELS: Record<CoinJoinPoolState, string> = {
  idle: 'Idle',
  queue: 'In queue',
  accepting_entries: 'Joining',
  signing: 'Signing',
  error: 'Error',
}

export const COINJOIN_POOL_STATE_TONES: Record<CoinJoinPoolState, StatusPillTone> = {
  idle: StatusPillTone.Inactive,
  queue: StatusPillTone.Accent,
  accepting_entries: StatusPillTone.Accent,
  signing: StatusPillTone.Warning,
  error: StatusPillTone.Danger,
}

export const COINJOIN_POOL_MESSAGE_LABELS: Record<CoinJoinPoolMessage, string> = {
  already_have: 'Already in queue',
  denom: 'Invalid denomination',
  entries_full: 'Session full',
  existing_tx: 'Duplicate transaction',
  fees: 'Invalid fee',
  invalid_collateral: 'Invalid collateral',
  invalid_input: 'Invalid input',
  invalid_script: 'Invalid script',
  invalid_tx: 'Invalid transaction',
  maximum: 'Maximum reached',
  mn_list: 'Masternode mismatch',
  mode: 'Wrong mode',
  non_standard_pubkey: 'Non-standard key',
  not_a_masternode: 'Not a masternode',
  queue_full: 'Queue full',
  recent: 'Too recent',
  session: 'Session error',
  missing_tx: 'Missing transaction',
  version: 'Incompatible version',
  no_error: 'Ready',
  success: 'Complete',
  entries_added: 'Entries added',
  size_mismatch: 'Size mismatch',
}

export const COINJOIN_COPY = {
  setupTitle: 'Enable CoinJoin',
  setupDescription: 'Mix funds into standard denominations through Dash masternodes.',
  enableCta: 'Enable CoinJoin',
  howItWorks: 'How it works',
  startMixing: 'Start Mixing',
  stopMixing: 'Stop Mixing',
  moveMixed: 'Move Mixed',
  settingsAction: 'Settings',
  rpcModeTitle: 'P2P mode required',
  rpcModeDescription: 'Switch Connection Settings to P2P to mix coins natively.',
  lowBalanceTitle: 'Minimum balance',
  lowBalanceDescription: 'Requires at least 0.00140001 DASH in spendable funds.',
  mixedLabel: 'Mixed balance',
  totalLabel: 'Total balance',
  unmixedLabel: 'Unmixed balance',
  partialLabel: 'Partially mixed',
  denominatedLabel: 'Denominated',
  avgRoundsLabel: 'Average rounds',
  targetLabel: 'Target',
  queueLabel: 'Active queues',
  sessionsTitle: 'Live Sessions',
  sessionsEmpty: 'No active mixing sessions.',
  quickTargetLabel: 'Target (DASH)',
  quickRoundsLabel: 'Rounds',
  saveQuick: 'Apply',
  moveTitle: 'Move mixed funds',
  moveDescription: 'Send mixed coins to a single address without creating linked change.',
  moveDestination: 'Destination address',
  useReceiveAddress: 'Use receive address',
  moveLeftoverWarning: 'Excess above the fee becomes miner fee instead of change.',
  movePrivacyWarning: 'Combining 10 or more mixed inputs may reduce privacy.',
  sendMixedToggle: 'Mixed coins only',
  sendMixedEmpty: 'No mixed coins available.',
  sendMixedLeftoverNote: 'No change output is created. Leftover balance goes to miner fee.',
  sendMixedPrivacyNote: 'Using 10+ mixed inputs may link coins and weaken privacy.',
  explainerTitle: 'How CoinJoin works',
  settingsSectionTitle: 'CoinJoin',
  settingsEnabled: 'Enable CoinJoin',
  settingsEnabledDesc: 'Show mixing controls and allow joining CoinJoin rounds.',
  settingsRounds: 'Mixing rounds',
  settingsRoundsDesc: 'Target rounds per coin (2–16).',
  settingsTarget: 'Target amount (DASH)',
  settingsTargetDesc: 'Maximum balance to mix (2–21,000,000 DASH).',
  settingsMultiSession: 'Multi-session',
  settingsMultiSessionDesc: 'Mix with multiple masternodes in parallel.',
  settingsParallel: 'Parallel sessions',
  settingsParallelDesc: 'Concurrent sessions when multi-session is enabled (1–10).',
  restoreDefaults: 'Restore defaults',
  startModalTitle: 'Start CoinJoin mixing',
  startModalDescription: 'Enter your wallet password to unlock for mixing.',
} as const

export const COINJOIN_SPEC_ROWS = [
  { label: 'Denominations', value: '10, 1, 0.1, 0.01, 0.001 DASH' },
  { label: 'Default rounds', value: '4 rounds' },
  { label: 'Minimum balance', value: '0.00140001 DASH' },
] as const

export const COINJOIN_EXPLAINER_ITEMS = [
  {
    title: 'Standard denominations',
    body: 'Coins split into fixed sizes so identical outputs merge across participants.',
  },
  {
    title: 'Multiple rounds',
    body: 'Higher rounds remix coins through different masternodes for stronger separation.',
  },
  {
    title: 'Collateral protection',
    body: 'A small collateral input discourages disruption; it is only spent on misbehavior.',
  },
  {
    title: 'No linked change',
    body: 'Mixed-only sends drop change outputs so leftover dust becomes miner fee.',
  },
] as const
