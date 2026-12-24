import {
  MAX_WATCH_LABEL_CHARS,
  MIN_MASTERNODE_WITHDRAWAL_CREDITS,
  STANDBY_BUNDLE_KIND,
  STANDBY_BUNDLE_VERSION,
} from '../constants/masternodeEnhancements'
import type {Masternode, MasternodeRegistrarUpdate} from '../types/Masternode'
import type {
  MasternodeRewardItem,
  MasternodeRewardSkipReason,
  MasternodeRewardsSummary,
  SharedStandbyBundle,
  StandbyDissolveVariant,
  WithdrawAllDestination,
  WithdrawAllItemRequest,
  WithdrawAllItemResult,
  WithdrawAllResult,
} from '../types/MasternodeEnhancements'
import type {MasternodeIdentityInfo} from '../types/MasternodeIdentity'
import type {Network} from '../types/Network'
import {isHash} from './providerTx'

export function isValidProTxHash(value: string): boolean {
  return isHash(value.trim())
}

export function normalizeProTxHash(value: string): string {
  const trimmed = value.trim().toLowerCase()
  if (!isHash(trimmed)) {
    throw new Error('ProTxHash must be 64 hexadecimal characters')
  }
  return trimmed
}

export function normalizeWatchLabel(label?: string | null): string | null {
  if (label == null) return null
  const trimmed = label.trim()
  if (trimmed.length === 0) return null
  if ([...trimmed].length > MAX_WATCH_LABEL_CHARS) {
    throw new Error(`Label exceeds maximum length of ${MAX_WATCH_LABEL_CHARS} characters`)
  }
  return trimmed
}

export function totalRewardCredits(items: ReadonlyArray<Pick<MasternodeRewardItem, 'balanceCredits'>>): bigint {
  return items.reduce((sum, item) => sum + item.balanceCredits, 0n)
}

export function buildMasternodeRewardsSummary(
  nodes: ReadonlyArray<Masternode>,
  identities: ReadonlyArray<MasternodeIdentityInfo>,
  feeCredits: bigint | null = null,
  minCredits: bigint = MIN_MASTERNODE_WITHDRAWAL_CREDITS,
): MasternodeRewardsSummary {
  const ownerByProTx = new Map<string, MasternodeIdentityInfo>()
  for (const entry of identities) {
    if (entry.role === 'owner') ownerByProTx.set(entry.proTxHash.toLowerCase(), entry)
  }

  const effectiveFee = feeCredits ?? 0n
  const items: MasternodeRewardItem[] = nodes
    .filter(node => node.type === 'Evo')
    .map(node => {
      const identity = ownerByProTx.get(node.proTxHash.toLowerCase()) ?? null
      const shared = node.isShared === true || (node.shares != null && node.shares.length > 0)
      const balanceCredits = identity?.balance.amount ?? 0n
      const transferKeyActive = identity?.keys.some(k => k.purpose === 'TRANSFER' && k.disabledAt == null) ?? false
      const claimableCredits = balanceCredits > effectiveFee ? balanceCredits - effectiveFee : 0n

      let skipReason: MasternodeRewardSkipReason | null = null
      if (shared) {
        skipReason = 'shared'
      } else if (identity == null) {
        skipReason = 'no_identity'
      } else if (!transferKeyActive) {
        skipReason = 'no_transfer_key'
      } else if (node.payeeAddress == null || node.payeeAddress.trim() === '') {
        skipReason = 'no_payout_address'
      } else if (balanceCredits < minCredits || balanceCredits <= 0n) {
        skipReason = 'below_minimum'
      } else if (feeCredits != null && balanceCredits <= feeCredits) {
        skipReason = 'insufficient_for_fee'
      }

      return {
        proTxHash: node.proTxHash,
        identityId: identity?.identifier ?? null,
        serviceAddress: node.serviceAddress,
        balanceCredits,
        feeCredits,
        claimableCredits: skipReason == null ? claimableCredits : 0n,
        payoutAddress: node.payeeAddress,
        transferKeyActive,
        canWithdraw: skipReason == null,
        skipReason,
      }
    })

  return {
    items,
    totalCredits: totalRewardCredits(items),
    totalClaimableCredits: items.reduce((sum, item) => sum + item.claimableCredits, 0n),
    withdrawableCount: items.filter(item => item.canWithdraw).length,
  }
}

export function resolveWithdrawalDestination(
  item: Pick<WithdrawAllItemRequest, 'payoutAddress'>,
  destination: WithdrawAllDestination,
): string {
  if (destination.kind === 'address') {
    const trimmed = destination.address.trim()
    if (trimmed === '') throw new Error('Destination address is required')
    return trimmed
  }
  const payout = item.payoutAddress?.trim() ?? ''
  if (payout === '') throw new Error('Payout address is not available for this masternode')
  return payout
}

export function summarizeWithdrawAllResults(results: ReadonlyArray<WithdrawAllItemResult>): WithdrawAllResult {
  let sentCount = 0
  let failedCount = 0
  let skippedCount = 0
  let totalWithdrawnCredits = 0n

  for (const row of results) {
    if (row.status === 'sent') {
      sentCount++
      totalWithdrawnCredits += row.amountCredits
    } else if (row.status === 'failed') {
      failedCount++
    } else {
      skippedCount++
    }
  }

  return {
    results: [...results],
    sentCount,
    failedCount,
    skippedCount,
    totalWithdrawnCredits,
  }
}

export async function runWithConcurrency<T, R>(
  inputs: ReadonlyArray<T>,
  limit: number,
  worker: (input: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (inputs.length === 0) return []
  const maxWorkers = Math.max(1, Math.min(Math.floor(limit) || 1, inputs.length))
  const outputs = new Array<R>(inputs.length)
  let nextIndex = 0

  const run = async (): Promise<void> => {
    while (nextIndex < inputs.length) {
      const current = nextIndex++
      outputs[current] = await worker(inputs[current], current)
    }
  }

  await Promise.all(Array.from({length: maxWorkers}, () => run()))
  return outputs
}

export function serializeStandbyBundle(bundle: SharedStandbyBundle): string {
  return JSON.stringify({
    kind: bundle.kind,
    version: bundle.version,
    network: bundle.network,
    proTxHash: bundle.proTxHash,
    shareIndex: bundle.shareIndex,
    shareCount: bundle.shareCount,
    earlyPeriodBlocks: bundle.earlyPeriodBlocks,
    earlyPenaltyDuffs: bundle.earlyPenaltyDuffs.toString(),
    feeDuffs: bundle.feeDuffs.toString(),
    fullValidFrom: bundle.fullValidFrom,
    createdAt: bundle.createdAt,
    fullTxHex: bundle.fullTxHex,
    immediateTxHex: bundle.immediateTxHex,
  }, null, 2)
}

function isHexString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(value)
}

function parseNonNegativeBigInt(value: unknown, field: string): bigint {
  if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value)
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return BigInt(value)
  throw new Error(`Invalid standby bundle ${field}`)
}

export function parseStandbyBundle(rawJson: string, expectedNetwork?: Network): SharedStandbyBundle {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    throw new Error('Standby dissolve file is not valid JSON')
  }
  if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Standby dissolve file must be a JSON object')
  }
  const obj = parsed as Record<string, unknown>
  if (obj.kind !== STANDBY_BUNDLE_KIND || obj.version !== STANDBY_BUNDLE_VERSION) {
    throw new Error('Unsupported standby dissolve file format or version')
  }
  if (obj.network !== 'mainnet' && obj.network !== 'testnet') {
    throw new Error('Invalid network in standby dissolve file')
  }
  if (expectedNetwork != null && obj.network !== expectedNetwork) {
    throw new Error(`Standby file is for ${obj.network}, but this wallet is on ${expectedNetwork}`)
  }
  if (typeof obj.proTxHash !== 'string' || !isHash(obj.proTxHash)) {
    throw new Error('Invalid proTxHash in standby dissolve file')
  }
  if (typeof obj.shareIndex !== 'number' || !Number.isInteger(obj.shareIndex) || obj.shareIndex < 0) {
    throw new Error('Invalid shareIndex in standby dissolve file')
  }
  if (typeof obj.shareCount !== 'number' || !Number.isInteger(obj.shareCount) || obj.shareCount < 1 || obj.shareIndex >= obj.shareCount) {
    throw new Error('Invalid shareCount in standby dissolve file')
  }
  if (typeof obj.earlyPeriodBlocks !== 'number' || !Number.isInteger(obj.earlyPeriodBlocks) || obj.earlyPeriodBlocks < 0) {
    throw new Error('Invalid earlyPeriodBlocks in standby dissolve file')
  }
  if (typeof obj.fullValidFrom !== 'number' || !Number.isInteger(obj.fullValidFrom) || obj.fullValidFrom < 0) {
    throw new Error('Invalid fullValidFrom in standby dissolve file')
  }
  if (typeof obj.createdAt !== 'number' || !Number.isFinite(obj.createdAt) || obj.createdAt < 0) {
    throw new Error('Invalid createdAt in standby dissolve file')
  }
  if (!isHexString(obj.fullTxHex)) {
    throw new Error('Missing or invalid full dissolve transaction hex')
  }
  if (obj.immediateTxHex != null && !isHexString(obj.immediateTxHex)) {
    throw new Error('Invalid immediate dissolve transaction hex')
  }
  return {
    kind: STANDBY_BUNDLE_KIND,
    version: STANDBY_BUNDLE_VERSION,
    network: obj.network,
    proTxHash: obj.proTxHash.toLowerCase(),
    shareIndex: obj.shareIndex,
    shareCount: obj.shareCount,
    earlyPeriodBlocks: obj.earlyPeriodBlocks,
    earlyPenaltyDuffs: parseNonNegativeBigInt(obj.earlyPenaltyDuffs, 'earlyPenaltyDuffs'),
    feeDuffs: parseNonNegativeBigInt(obj.feeDuffs, 'feeDuffs'),
    fullValidFrom: obj.fullValidFrom,
    createdAt: obj.createdAt,
    fullTxHex: obj.fullTxHex.toLowerCase(),
    immediateTxHex: typeof obj.immediateTxHex === 'string' ? obj.immediateTxHex.toLowerCase() : null,
  }
}

export function chooseStandbyVariant(
  bundle: Pick<SharedStandbyBundle, 'fullValidFrom' | 'immediateTxHex'>,
  currentHeight: number | null,
  requested?: StandbyDissolveVariant,
): StandbyDissolveVariant {
  const fullValidNow = currentHeight != null && currentHeight + 1 >= bundle.fullValidFrom
  if (requested === 'immediate') {
    return bundle.immediateTxHex != null ? 'immediate' : 'full'
  }
  if (requested === 'full') return 'full'
  if (fullValidNow || bundle.immediateTxHex == null) return 'full'
  return 'immediate'
}

export function standbyBundleFileName(proTxHash: string, shareIndex: number): string {
  return `standby-dissolve-${proTxHash.slice(0, 8).toLowerCase()}-share${shareIndex + 1}.json`
}

export function computeKeyRotationDiff(
  current: Pick<Masternode, 'payeeAddress' | 'operatorPublicKey' | 'votingAddress'>,
  update: MasternodeRegistrarUpdate,
  resolved: {nextPayoutAddress: string; nextOperatorPublicKey: string; nextVotingAddress: string},
): {
  operatorChanges: boolean
  votingChanges: boolean
  payoutChanges: boolean
  causesPoseBan: boolean
} {
  const operatorChanges = update.operator.kind !== 'keep'
    && resolved.nextOperatorPublicKey.toLowerCase() !== current.operatorPublicKey.toLowerCase()
  const votingChanges = update.voting.kind !== 'keep'
    && resolved.nextVotingAddress !== current.votingAddress
  const payoutChanges = resolved.nextPayoutAddress !== (current.payeeAddress ?? '')
  return {
    operatorChanges,
    votingChanges,
    payoutChanges,
    causesPoseBan: operatorChanges,
  }
}
