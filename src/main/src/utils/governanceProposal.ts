import {GovernanceObject, GovernanceObjectType, OutPoint, Script} from 'dash-core-sdk'
import {hash32Bytes} from 'dash-core-sdk/src/types/Governance/GovernanceObject.js'
import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {ADDRESS_DECODED_LENGTH, ADDRESS_PREFIX} from '../constants/addresses'
import {DUFFS_PER_DASH} from '../constants/chain'
import {
  GOVERNANCE_PARAMS,
  MAX_MONEY_DUFFS,
  PROPOSAL_FEE_CONFIRMATIONS,
  PROPOSAL_MAX_DATA_BYTES,
  PROPOSAL_MAX_PAYMENTS,
  PROPOSAL_MIN_SUBMIT_CONFIRMATIONS,
  PROPOSAL_NAME_MAX_LEN,
  PROPOSAL_OBJECT_TYPE,
  PROPOSAL_PARENT_VOUT,
  PROPOSAL_PAYMENT_DATE_CHOICES,
  PROPOSAL_REVISION,
  PROPOSAL_URL_MAX_LEN,
  ZERO_HASH_HEX,
} from '../constants/governance'
import type {
  GovernanceParams,
  MyProposalStatus,
  ProposalDraft,
  ProposalField,
} from '../types/Governance'
import type {Network} from '../types/Network'
import {upcomingSuperblocks} from './governanceClock'

const NAME_REGEX = /^[a-z0-9_-]+$/i
const WHITESPACE_REGEX = /[\s\x0b\x0c]/

// Core FormatMoney: at least 2 decimals, trailing zeros trimmed up to 8 decimals.
export function formatDashMoney(duffs: bigint): string {
  const negative = duffs < 0n
  const abs = negative ? -duffs : duffs
  const whole = abs / DUFFS_PER_DASH
  const fracRaw = (abs % DUFFS_PER_DASH).toString().padStart(8, '0')
  let frac = fracRaw
  while (frac.length > 2 && frac.endsWith('0')) {
    frac = frac.slice(0, -1)
  }
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`
}

export function isProposalNameValid(name: string): boolean {
  return name.length > 0 && name.length <= PROPOSAL_NAME_MAX_LEN && NAME_REGEX.test(name)
}

export function isProposalUrlValid(url: string): boolean {
  if (url.length < 4 || url.length > PROPOSAL_URL_MAX_LEN) return false
  if (WHITESPACE_REGEX.test(url)) return false
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
  const colonIdx = url.indexOf(':')
  const rest = colonIdx >= 0 ? url.slice(colonIdx + 1) : url
  if (rest.startsWith('//')) {
    const after = rest.slice(2)
    const end = after.search(/[/?#]/)
    const netloc = end >= 0 ? after.slice(0, end) : after
    if (netloc.includes('[') !== netloc.includes(']')) return false
  }
  return true
}

export function isProposalPaymentAddressValid(address: string, network: Network): boolean {
  if (address.length === 0 || WHITESPACE_REGEX.test(address)) return false
  let decoded: Uint8Array
  try {
    decoded = Base58Check.decode(address)
  } catch {
    return false
  }
  if (decoded.length !== ADDRESS_DECODED_LENGTH) return false
  const prefixes = ADDRESS_PREFIX[network]
  return decoded[0] === prefixes.p2pkh || decoded[0] === prefixes.p2sh
}

// Epochs use consensus target spacing (150s), matching dash-qt's proposalcreate.cpp
// so that `paymentsRequested = ceil((end - start) / cycleSecs)` equals `paymentCount`.
export function computeProposalEpochs(
  params: GovernanceParams,
  firstSuperblockHeight: number,
  paymentCount: number,
  tipHeight: number,
  tipTime: number,
): [number, number] {
  const spacing = params.targetSpacingSecs
  const cycleSecs = params.superblockCycle * spacing
  const timeOf = (height: number): number => tipTime + (height - tipHeight) * spacing
  const last = firstSuperblockHeight + Math.max(0, paymentCount - 1) * params.superblockCycle
  const startEpoch = timeOf(firstSuperblockHeight) - Math.trunc(cycleSecs / 2)
  const endEpoch = timeOf(last) + Math.trunc(cycleSecs / 2)
  return [startEpoch, endEpoch]
}

// Canonical dash-qt key order: name, payment_address, payment_amount, url, start_epoch, end_epoch, type.
export function buildProposalDataJson(
  network: Network,
  draft: ProposalDraft,
  tipHeight: number,
  tipTime: number,
): string {
  const params = GOVERNANCE_PARAMS[network]
  const [startEpoch, endEpoch] = computeProposalEpochs(
    params,
    draft.firstSuperblockHeight,
    draft.paymentCount,
    tipHeight,
    tipTime,
  )
  const parts: string[] = [
    `"name":${JSON.stringify(draft.name)}`,
    `"payment_address":${JSON.stringify(draft.paymentAddress)}`,
    `"payment_amount":${formatDashMoney(draft.paymentAmountDuffs)}`,
    `"url":${JSON.stringify(draft.url)}`,
  ]
  if (startEpoch > 0) parts.push(`"start_epoch":${startEpoch}`)
  if (endEpoch > 0) parts.push(`"end_epoch":${endEpoch}`)
  parts.push(`"type":${PROPOSAL_OBJECT_TYPE}`)
  return `{${parts.join(',')}}`
}

export function validateProposalDraft(
  network: Network,
  draft: ProposalDraft,
  tipHeight: number,
  tipTime: number,
): ProposalField[] {
  const errors: ProposalField[] = []
  if (!isProposalNameValid(draft.name)) errors.push('name')
  if (!isProposalUrlValid(draft.url)) errors.push('url')
  if (!isProposalPaymentAddressValid(draft.paymentAddress, network)) errors.push('paymentAddress')
  if (draft.paymentAmountDuffs <= 0n || draft.paymentAmountDuffs > MAX_MONEY_DUFFS) {
    errors.push('paymentAmount')
  }
  if (!Number.isInteger(draft.paymentCount) || draft.paymentCount < 1 || draft.paymentCount > PROPOSAL_MAX_PAYMENTS) {
    errors.push('paymentCount')
  }
  const choices = upcomingSuperblocks(network, tipHeight, tipTime, PROPOSAL_PAYMENT_DATE_CHOICES)
  if (!choices.some(choice => choice.height === draft.firstSuperblockHeight)) {
    errors.push('firstSuperblockHeight')
  }
  const jsonBytes = Buffer.byteLength(buildProposalDataJson(network, draft, tipHeight, tipTime), 'utf8')
  if (jsonBytes > PROPOSAL_MAX_DATA_BYTES) {
    errors.push('payload')
  }
  return errors
}

export function buildProposalGovObject(
  network: Network,
  draft: ProposalDraft,
  tipHeight: number,
  tipTime: number,
  createdAt: number,
  collateralHash: string = ZERO_HASH_HEX,
): GovernanceObject {
  const dataJson = buildProposalDataJson(network, draft, tipHeight, tipTime)
  const dataHex = Buffer.from(dataJson, 'utf8').toString('hex')
  return new GovernanceObject(
    ZERO_HASH_HEX,
    PROPOSAL_REVISION,
    createdAt,
    collateralHash,
    dataHex,
    GovernanceObjectType.PROPOSAL,
    new OutPoint(ZERO_HASH_HEX, PROPOSAL_PARENT_VOUT),
    '',
  )
}

// Dash Core GenBudgetSystemCollateralTx: OP_RETURN <32-byte proposalHash in uint256 wire order>.
export function buildProposalCollateralScript(proposalHashHex: string): Script {
  const script = new Script()
  script.pushOpCode('OP_RETURN')
  script.pushOpCode('OP_PUSHBYTES_32', hash32Bytes(proposalHashHex))
  return script
}

export function deriveProposalStatus(
  currentStatus: MyProposalStatus,
  confirmations: number,
  isPublic: boolean,
): MyProposalStatus {
  if (isPublic) return 'active'
  if (currentStatus === 'failed') return 'failed'
  if (currentStatus === 'submitted' || currentStatus === 'active') return currentStatus
  if (confirmations >= PROPOSAL_MIN_SUBMIT_CONFIRMATIONS) return 'ready_to_submit'
  return 'waiting_confirmations'
}

export function proposalHasFullConfirmations(confirmations: number): boolean {
  return confirmations >= PROPOSAL_FEE_CONFIRMATIONS
}
