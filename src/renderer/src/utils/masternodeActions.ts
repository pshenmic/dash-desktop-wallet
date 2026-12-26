import type {
  CoreSpendSource,
  ListedUtxo,
  MasternodeRegistrarUpdateDto,
  MasternodeRegistrationDto,
  MasternodeServiceUpdateDto,
  Network,
  SelectableUtxo,
} from '@renderer/api/types'
import { COLLATERAL_PREP_FEE_BUFFER_DUFFS } from '@renderer/constants/masternodeCollateralPrep'
import {
  COMBINE_COLLATERAL_SELECTION,
  KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
} from '@renderer/constants/masternodeRegistration'
import {
  EVO_MASTERNODE_TYPE,
  MAINNET_CORE_PORT,
  MAINNET_PLATFORM_HTTP_PORT,
  MAINNET_PLATFORM_P2P_PORT,
  MASTERNODE_COLLATERAL_DUFFS,
  MAX_OPERATOR_REWARD_BPS,
  NON_ROUTABLE_IPV4_PREFIXES,
  PUBLIC_IPV4_SAMPLE,
  TESTNET_DEFAULT_PLATFORM_HTTP_PORT,
  TESTNET_DEFAULT_PLATFORM_P2P_PORT,
} from '@renderer/constants/masternodes'
import { PayoutChoiceKind, RegistrarKeyChoiceKind } from '@renderer/enums/Masternodes'
import type {
  RegisterMasternodeFormInput,
  ResolveRegistrarUpdateInput,
  ResolvedRegistrarUpdateDraft,
  UpdateRegistrarFormInput,
  UpdateServiceFormInput,
} from '@renderer/types/MasternodeNodes'
import type {
  BuildKeyPreviewRegistrationInput,
  RegisterWizardDraft,
  RegisterWizardValidation,
  RegistrationBroadcastGate,
  RegistrationBroadcastGateInput,
  RegistrationCollateralSource,
  ResolvedRegistrationCollateralSource,
  ValidateRegistrationWizardOptions,
} from '@renderer/types/MasternodeRegistrationWizard'
import { isValidDashAddress, isValidDashChangeAddress } from '@renderer/utils/address'

export const NODE_ID_PATTERN = /^[0-9a-fA-F]{40}$/
export const BLS_PUBKEY_PATTERN = /^[0-9a-fA-F]{96}$/
const IPV4_PORT_PATTERN = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/

export function isValidBlsPublicKey(value: string): boolean {
  const trimmed = value.trim()
  return BLS_PUBKEY_PATTERN.test(trimmed) && !/^0+$/.test(trimmed)
}

export function isValidPlatformNodeId(value: string): boolean {
  const trimmed = value.trim()
  return NODE_ID_PATTERN.test(trimmed) && !/^0+$/.test(trimmed)
}

export function isValidPortText(value: string): boolean {
  const port = Number(value.trim())
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

function isCollateralFlagged(utxo: SelectableUtxo): boolean {
  return 'collateral' in utxo && (utxo as ListedUtxo).collateral
}

export function isConfirmingUtxo(
  utxo: Pick<SelectableUtxo, 'height'> & Partial<Pick<SelectableUtxo, 'confirmations'>>,
): boolean {
  return utxo.height <= 0 || (utxo.confirmations != null && utxo.confirmations <= 0)
}

export function isCollateralConfirmationError(message: string | null | undefined): boolean {
  return message != null && /collateral needs a confirmation first/i.test(message)
}

export function isSingleTxFundingError(message: string | null | undefined): boolean {
  return message != null && /insufficient funds|no spendable funds|selected utxo no longer available|an input needs a confirmation first/i.test(message)
}

export function shouldRetryKeyPreviewWithPlaceholderNodeId(
  dto: Pick<MasternodeRegistrationDto, 'type' | 'platformNodeId'>,
  message: string,
): boolean {
  return dto.type === EVO_MASTERNODE_TYPE && dto.platformNodeId == null && /platform node key/i.test(message)
}

export function resolveRegistrationBroadcastGate({
  selectedCoin,
  dto,
  preview,
  customFeeError,
  previewLoading,
  previewRefreshing,
  previewError,
  broadcastError,
}: RegistrationBroadcastGateInput): RegistrationBroadcastGate {
  const isInternalCollateral = (dto != null && dto.collateral == null) || preview?.internalCollateral === true
  const collateralConfirmed = isInternalCollateral || (selectedCoin != null && !isConfirmingUtxo(selectedCoin))
  const collateralConfirming = !isInternalCollateral && selectedCoin != null && isConfirmingUtxo(selectedCoin)
  const manualCollateralUnverified = !isInternalCollateral && selectedCoin == null && dto != null && preview != null
  const collateralErrorWaiting = isCollateralConfirmationError(previewError) || isCollateralConfirmationError(broadcastError)
  const awaitingCollateralConfirmation = collateralConfirming || collateralErrorWaiting || manualCollateralUnverified
  const showAuthorizeCard = collateralConfirmed
    && preview != null
    && customFeeError == null
    && !previewLoading
    && previewError == null
    && !awaitingCollateralConfirmation
  const showAuthorize = showAuthorizeCard && dto != null
  return {
    collateralConfirmed,
    collateralConfirming,
    manualCollateralUnverified,
    collateralErrorWaiting,
    awaitingCollateralConfirmation,
    showAuthorizeCard,
    showAuthorize,
    canBroadcast: showAuthorize && !previewRefreshing,
  }
}

export function eligibleCollateralUtxos(utxos: SelectableUtxo[], type: 'Regular' | 'Evo'): SelectableUtxo[] {
  const required = MASTERNODE_COLLATERAL_DUFFS[type]
  const eligible = utxos.filter(utxo => utxo.satoshis === required && !isCollateralFlagged(utxo))
  return [
    ...eligible.filter(utxo => !isConfirmingUtxo(utxo)),
    ...eligible.filter(utxo => isConfirmingUtxo(utxo)),
  ]
}

export function parseOutpoint(outpoint: string): { txid: string; vout: number } | null {
  const parts = outpoint.trim().split(':')
  if (parts.length !== 2) return null
  const [txid, voutText] = parts
  const vout = Number(voutText)
  if (!/^[0-9a-fA-F]{64}$/.test(txid) || !Number.isInteger(vout) || vout < 0) return null
  return { txid: txid.toLowerCase(), vout }
}

export function parseOperatorRewardBps(input: string): number | null {
  const trimmed = input.trim()
  if (trimmed === '') return 0
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null
  const bps = Math.round(Number(trimmed) * 100)
  if (!Number.isInteger(bps) || bps < 0 || bps > MAX_OPERATOR_REWARD_BPS) return null
  return bps
}

function ipv4ToNumber(ip: string): number {
  return ip.split('.').reduce((value, octet) => value * 256 + Number(octet), 0)
}

export function isRoutableIpv4(ip: string): boolean {
  const octets = ip.split('.').map(Number)
  if (octets.length !== 4 || octets.some(octet => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false
  }
  const value = ipv4ToNumber(ip)
  return !NON_ROUTABLE_IPV4_PREFIXES.some(([network, bits]) =>
    Math.floor(value / 2 ** (32 - bits)) === Math.floor(ipv4ToNumber(network) / 2 ** (32 - bits)))
}

export function isValidServiceIp(value: string): boolean {
  const trimmed = value.trim()
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(trimmed) && isRoutableIpv4(trimmed)
}

export function isValidServicePort(value: string, network: Network | null): boolean {
  if (!isValidPortText(value)) return false
  const port = Number(value.trim())
  if (network === 'mainnet' && port !== MAINNET_CORE_PORT) return false
  if (network === 'testnet' && port === MAINNET_CORE_PORT) return false
  return true
}

export function isPlatformPortInvalid(
  value: string,
  expectedMainnetPort: number,
  otherPlatformPort: string,
  corePortText: string | null,
  network: Network | null,
): boolean {
  const trimmed = value.trim()
  if (trimmed === '') return false
  if (!isValidPortText(trimmed)) return true
  const port = Number(trimmed)
  if (network === 'mainnet' && port !== expectedMainnetPort) return true
  if (port === MAINNET_CORE_PORT) return true
  if (isValidPortText(otherPlatformPort) && port === Number(otherPlatformPort.trim())) return true
  if (corePortText != null && isValidPortText(corePortText) && port === Number(corePortText.trim())) return true
  return false
}

export function splitIpPortInput(raw: string): { ip: string; port: string | null } {
  const match = IPV4_PORT_PATTERN.exec(raw.trim())
  if (match == null) return { ip: raw, port: null }
  return { ip: match[1], port: match[2] }
}

export function validateServiceEndpoint(serviceAddress: string, network: Network | null): { port: number; error: string | null } {
  const match = IPV4_PORT_PATTERN.exec(serviceAddress.trim())
  if (match == null) return { port: 0, error: `Enter an IPv4 address and port (e.g. ${PUBLIC_IPV4_SAMPLE}:9999)` }
  const octets = match[1].split('.').map(Number)
  const port = Number(match[2])
  if (octets.some(octet => octet > 255) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { port: 0, error: 'Enter a valid IPv4 address and port (1–65535)' }
  }
  if (!isRoutableIpv4(match[1])) {
    return { port, error: `${match[1]} is not a public routable IPv4 address` }
  }
  if (network === 'mainnet' && port !== MAINNET_CORE_PORT) {
    return { port, error: `A mainnet masternode serves on port ${MAINNET_CORE_PORT}` }
  }
  if (network === 'testnet' && port === MAINNET_CORE_PORT) {
    return { port, error: `Port ${MAINNET_CORE_PORT} is mainnet’s; use a testnet port` }
  }
  return { port, error: null }
}

function validateEvoPlatformFields(
  platformNodeId: string,
  platformP2PPortText: string,
  platformHttpPortText: string,
  corePort: number | null,
  network: Network | null,
  allowEmptyNodeId = false,
): { nodeId: string | null; p2pPort: number; httpPort: number; error: string | null } {
  const trimmedNodeId = platformNodeId.trim()
  let nodeId: string | null
  if (trimmedNodeId === '') {
    if (!allowEmptyNodeId) {
      return { nodeId: null, p2pPort: 0, httpPort: 0, error: 'Platform Node ID must be 40 hex characters (not all zeros)' }
    }
    nodeId = null
  } else if (!NODE_ID_PATTERN.test(trimmedNodeId) || /^0+$/.test(trimmedNodeId)) {
    return { nodeId: null, p2pPort: 0, httpPort: 0, error: 'Platform Node ID must be 40 hex characters (not all zeros)' }
  } else {
    nodeId = trimmedNodeId.toLowerCase()
  }
  const p2pPort = Number(platformP2PPortText.trim())
  const httpPort = Number(platformHttpPortText.trim())
  if (!Number.isInteger(p2pPort) || p2pPort < 1 || p2pPort > 65535 || !Number.isInteger(httpPort) || httpPort < 1 || httpPort > 65535) {
    return { nodeId, p2pPort: 0, httpPort: 0, error: 'Platform P2P and HTTP ports must be valid port numbers (1–65535)' }
  }
  if (network === 'mainnet' && (p2pPort !== MAINNET_PLATFORM_P2P_PORT || httpPort !== MAINNET_PLATFORM_HTTP_PORT)) {
    return {
      nodeId,
      p2pPort,
      httpPort,
      error: `Mainnet Evonodes use platform ports ${MAINNET_PLATFORM_P2P_PORT} (P2P) and ${MAINNET_PLATFORM_HTTP_PORT} (HTTP)`,
    }
  }
  if (p2pPort === MAINNET_CORE_PORT || httpPort === MAINNET_CORE_PORT) {
    return { nodeId, p2pPort, httpPort, error: `Port ${MAINNET_CORE_PORT} is the Core port and cannot be a platform port` }
  }
  if (p2pPort === httpPort || (corePort != null && (p2pPort === corePort || httpPort === corePort))) {
    return { nodeId, p2pPort, httpPort, error: 'Platform P2P, Platform HTTP and Core ports must all differ' }
  }
  return { nodeId, p2pPort, httpPort, error: null }
}

export function buildMasternodeRegistration(form: RegisterMasternodeFormInput): {
  dto: MasternodeRegistrationDto | null
  error: string | null
} {
  const collateral = parseOutpoint(form.collateralOutpoint)
  if (collateral == null) return { dto: null, error: 'Select a collateral UTXO' }

  const payoutAddress = form.payoutAddress.trim()
  if (payoutAddress === '') return { dto: null, error: 'Enter a payout address' }

  const operatorReward = parseOperatorRewardBps(form.operatorRewardPercent)
  if (operatorReward == null) return { dto: null, error: 'Operator reward must be between 0 and 100%' }

  const rawService = form.serviceAddress.trim()
  let corePort: number | null = null
  if (rawService !== '') {
    const endpoint = validateServiceEndpoint(rawService, form.network)
    if (endpoint.error != null) return { dto: null, error: endpoint.error }
    corePort = endpoint.port
  }

  if (form.type === 'Regular') {
    return {
      dto: {
        type: 'Regular',
        collateral,
        serviceAddress: rawService === '' ? null : rawService,
        payoutAddress,
        operatorReward,
        ownerAddress: form.ownerAddress ?? null,
        votingAddress: form.votingAddress ?? null,
        operatorPublicKey: form.operatorPublicKey ?? null,
        platformNodeId: null,
        platformP2PPort: null,
        platformHttpPort: null,
      },
      error: null,
    }
  }

  const evo = validateEvoPlatformFields(form.platformNodeId, form.platformP2PPort, form.platformHttpPort, corePort, form.network, true)
  if (evo.error != null) return { dto: null, error: evo.error }

  return {
    dto: {
      type: 'Evo',
      collateral,
      serviceAddress: rawService === '' ? null : rawService,
      payoutAddress,
      operatorReward,
      ownerAddress: form.ownerAddress ?? null,
      votingAddress: form.votingAddress ?? null,
      operatorPublicKey: form.operatorPublicKey ?? null,
      platformNodeId: evo.nodeId,
      platformP2PPort: evo.p2pPort,
      platformHttpPort: evo.httpPort,
    },
    error: null,
  }
}

export function buildRegistrarUpdate(form: UpdateRegistrarFormInput): {
  dto: MasternodeRegistrarUpdateDto | null
  error: string | null
} {
  const payout = form.payoutChoice === PayoutChoiceKind.Keep ? null : form.payoutAddress.trim()
  if (form.payoutChoice === PayoutChoiceKind.Keep && form.currentPayeeAddress == null) {
    return { dto: null, error: 'Current payout address is not indexed yet; enter a payout address' }
  }
  if (form.payoutChoice === PayoutChoiceKind.Custom && (payout == null || payout === '')) {
    return { dto: null, error: 'Enter a new payout address' }
  }

  let operator: MasternodeRegistrarUpdateDto['operator']
  if (form.operatorChoice === RegistrarKeyChoiceKind.Keep) {
    operator = { kind: 'keep' }
  } else if (form.operatorChoice === RegistrarKeyChoiceKind.Wallet) {
    operator = { kind: 'wallet' }
  } else {
    const publicKey = form.operatorPublicKey.trim().toLowerCase()
    if (!BLS_PUBKEY_PATTERN.test(publicKey) || /^0+$/.test(publicKey)) {
      return { dto: null, error: 'Operator public key must be 96 hex characters' }
    }
    operator = { kind: 'external', publicKey }
  }

  let voting: MasternodeRegistrarUpdateDto['voting']
  if (form.votingChoice === RegistrarKeyChoiceKind.Keep) {
    voting = { kind: 'keep' }
  } else if (form.votingChoice === RegistrarKeyChoiceKind.Wallet) {
    voting = { kind: 'wallet' }
  } else {
    const address = form.votingAddress.trim()
    if (address === '') return { dto: null, error: 'Enter an external P2PKH voting address' }
    voting = { kind: 'external', address }
  }

  return {
    dto: {
      operator,
      voting,
      payoutAddress: payout,
    },
    error: null,
  }
}

export function resolveRegistrarUpdateDraft(input: ResolveRegistrarUpdateInput): ResolvedRegistrarUpdateDraft {
  const addressNetwork = input.network ?? undefined
  const trimmedPayout = input.payoutAddress.trim()
  const trimmedOperator = input.operatorPublicKey.trim()
  const currentOperator = input.currentOperatorPublicKey.trim()
  const trimmedVoting = input.votingAddress.trim()
  const currentVoting = input.currentVotingAddress.trim()

  let operatorChoice: RegistrarKeyChoiceKind
  let operator: MasternodeRegistrarUpdateDto['operator'] | null = null
  let operatorError: string | null = null
  if (!input.customOperatorKey) {
    if (input.currentOperatorIsWalletKey) {
      operatorChoice = RegistrarKeyChoiceKind.Keep
      operator = { kind: 'keep' }
    } else {
      operatorChoice = RegistrarKeyChoiceKind.Wallet
      operator = { kind: 'wallet' }
    }
  } else if (currentOperator !== '' && trimmedOperator.toLowerCase() === currentOperator.toLowerCase()) {
    operatorChoice = RegistrarKeyChoiceKind.Keep
    operator = { kind: 'keep' }
  } else {
    operatorChoice = RegistrarKeyChoiceKind.External
    const normalizedOperator = trimmedOperator.toLowerCase()
    if (!isValidBlsPublicKey(normalizedOperator)) {
      operatorError = 'Operator public key must be 96 hex characters (non-zero)'
    } else {
      operator = { kind: 'external', publicKey: normalizedOperator }
    }
  }

  let votingChoice: RegistrarKeyChoiceKind
  let voting: MasternodeRegistrarUpdateDto['voting'] | null = null
  let votingError: string | null = null
  if (!input.customVotingAddress) {
    if (input.currentVotingIsWalletKey) {
      votingChoice = RegistrarKeyChoiceKind.Keep
      voting = { kind: 'keep' }
    } else {
      votingChoice = RegistrarKeyChoiceKind.Wallet
      voting = { kind: 'wallet' }
    }
  } else if (currentVoting !== '' && trimmedVoting === currentVoting) {
    votingChoice = RegistrarKeyChoiceKind.Keep
    voting = { kind: 'keep' }
  } else {
    votingChoice = RegistrarKeyChoiceKind.External
    if (!isValidDashChangeAddress(trimmedVoting, addressNetwork)) {
      votingError = 'Enter a valid external P2PKH voting address'
    } else if (input.collateralAddress != null && trimmedVoting === input.collateralAddress.trim()) {
      votingError = 'Voting address cannot be the same as the collateral address'
    } else {
      voting = { kind: 'external', address: trimmedVoting }
    }
  }

  let payoutChoice: PayoutChoiceKind
  let payoutAddress: string | null = null
  let payoutError: string | null = null
  if (input.currentPayeeAddress != null && trimmedPayout === input.currentPayeeAddress) {
    payoutChoice = PayoutChoiceKind.Keep
    payoutAddress = null
  } else {
    payoutChoice = PayoutChoiceKind.Custom
    const effectiveVotingAddress = !input.customVotingAddress
      ? (input.currentVotingIsWalletKey && currentVoting !== '' ? currentVoting : null)
      : trimmedVoting
    if (trimmedPayout === '') {
      payoutError = 'Enter a payout address'
    } else if (!isValidDashAddress(trimmedPayout, addressNetwork)) {
      payoutError = 'Enter a valid Dash Core payout address'
    } else if (input.ownerAddress != null && trimmedPayout === input.ownerAddress.trim()) {
      payoutError = 'Payout address cannot be the same as the owner address'
    } else if (effectiveVotingAddress != null && trimmedPayout === effectiveVotingAddress) {
      payoutError = 'Payout address cannot be the same as the voting address'
    } else {
      payoutAddress = trimmedPayout
    }
  }

  if (votingError == null && votingChoice === RegistrarKeyChoiceKind.External && trimmedPayout !== '' && trimmedVoting === trimmedPayout) {
    votingError = 'Voting address cannot be the same as the payout address'
  }

  const error = payoutError ?? operatorError ?? votingError
  if (error != null || operator == null || voting == null) {
    return { dto: null, error, payoutChoice, operatorChoice, votingChoice }
  }

  return {
    dto: {
      operator,
      voting,
      payoutAddress,
    },
    error: null,
    payoutChoice,
    operatorChoice,
    votingChoice,
  }
}

export function buildServiceUpdate(form: UpdateServiceFormInput): {
  dto: MasternodeServiceUpdateDto | null
  error: string | null
} {
  const serviceAddress = form.serviceAddress.trim()
  const endpoint = validateServiceEndpoint(serviceAddress, form.network)
  if (endpoint.error != null) return { dto: null, error: endpoint.error }

  const operatorPayout = form.operatorPayoutAddress.trim()
  if (operatorPayout !== '' && !isValidDashAddress(operatorPayout, form.network ?? undefined)) {
    return { dto: null, error: 'Enter a valid Dash operator payout address or leave it empty' }
  }
  if (form.type !== EVO_MASTERNODE_TYPE) {
    return {
      dto: {
        serviceAddress,
        operatorPayoutAddress: operatorPayout === '' ? null : operatorPayout,
        platformNodeId: null,
        platformP2PPort: null,
        platformHttpPort: null,
      },
      error: null,
    }
  }

  const evo = validateEvoPlatformFields(form.platformNodeId, form.platformP2PPort, form.platformHttpPort, endpoint.port, form.network)
  if (evo.error != null) return { dto: null, error: evo.error }

  return {
    dto: {
      serviceAddress,
      operatorPayoutAddress: operatorPayout === '' ? null : operatorPayout,
      platformNodeId: evo.nodeId,
      platformP2PPort: evo.p2pPort,
      platformHttpPort: evo.httpPort,
    },
    error: null,
  }
}

export function resolveCollateralSource(
  source: RegistrationCollateralSource,
): ResolvedRegistrationCollateralSource {
  if (source === 'manual') return 'manual'
  if (source === 'select-coins') return 'select-coins'
  if (source === 'prepare') return 'prepare'
  return 'auto'
}

export function resolveSelectedCollateralCoin<T extends Pick<SelectableUtxo, 'txid' | 'vout'>>(
  selection: string,
  collateralCoins: readonly T[],
): T | null {
  if (selection === COMBINE_COLLATERAL_SELECTION) return null
  if (selection === '') return collateralCoins[0] ?? null
  return collateralCoins.find(coin => `${coin.txid}:${coin.vout}` === selection) ?? null
}

export function resolveSelectedFundingCoins(
  selectedOutpoints: readonly string[],
  walletUtxos: readonly SelectableUtxo[],
): SelectableUtxo[] {
  const spendableByKey = new Map<string, SelectableUtxo>()
  for (const utxo of walletUtxos) {
    if (utxo.isLocked || isCollateralFlagged(utxo) || isConfirmingUtxo(utxo)) continue
    spendableByKey.set(`${utxo.txid.toLowerCase()}:${utxo.vout}`, utxo)
  }
  const seen = new Set<string>()
  const picked: SelectableUtxo[] = []
  for (const raw of selectedOutpoints) {
    const parsed = parseOutpoint(raw)
    if (parsed == null) continue
    const key = `${parsed.txid}:${parsed.vout}`
    if (seen.has(key)) continue
    const coin = spendableByKey.get(key)
    if (coin != null) {
      seen.add(key)
      picked.push(coin)
    }
  }
  return picked
}

export function validateRegistrationWizard(
  draft: RegisterWizardDraft,
  collateralCoins: readonly SelectableUtxo[],
  walletUtxos: readonly SelectableUtxo[],
  network: Network | null,
  defaultPayoutAddress: string | null = null,
  options?: ValidateRegistrationWizardOptions,
): RegisterWizardValidation {
  const addressNetwork = network ?? undefined
  const resolvedSource = resolveCollateralSource(draft.collateralSource)
  const required = MASTERNODE_COLLATERAL_DUFFS[draft.type]
  const feeEstimateDuffs = options?.feeEstimateDuffs ?? null
  const singleTxAuto = options?.singleTxAuto ?? false
  const unlockedSpendableDuffs = walletUtxos
    .filter(utxo => !utxo.isLocked && !isCollateralFlagged(utxo))
    .reduce((sum, utxo) => sum + utxo.satoshis, 0n)
  const selectedFundingCoins = resolveSelectedFundingCoins(draft.selectedFundingOutpoints ?? [], walletUtxos)
  const selectedFundingTotalDuffs = selectedFundingCoins.reduce((sum, coin) => sum + coin.satoshis, 0n)

  let collateralOutpoint = ''
  let internalCollateral = false
  let fundingSource: CoreSpendSource | null = null
  let selectedCoin: SelectableUtxo | null = null
  let manualOutpointMissingFromWallet = false
  let autoNeedsCollateralCreation = false
  let autoCollateralShortfallDuffs = 0n
  let selectedFundingShortfallDuffs = 0n
  let step1Error: string | null = null

  if (resolvedSource === 'auto') {
    if (singleTxAuto) {
      internalCollateral = true
      fundingSource = null
      const targetDuffs = required + (feeEstimateDuffs ?? 0n)
      if (unlockedSpendableDuffs < targetDuffs) {
        autoCollateralShortfallDuffs = targetDuffs - unlockedSpendableDuffs
        step1Error = 'Insufficient unlocked balance to cover collateral and network fee'
      }
    } else {
      const active = resolveSelectedCollateralCoin(draft.selectedCollateral, collateralCoins)
      if (active != null) {
        selectedCoin = active
        collateralOutpoint = `${active.txid}:${active.vout}`
      } else {
        const targetWithFee = required + COLLATERAL_PREP_FEE_BUFFER_DUFFS
        if (unlockedSpendableDuffs >= targetWithFee) {
          autoNeedsCollateralCreation = true
          step1Error = null
        } else {
          autoCollateralShortfallDuffs = unlockedSpendableDuffs < required
            ? required - unlockedSpendableDuffs
            : targetWithFee - unlockedSpendableDuffs
          step1Error = 'Create an internal collateral transfer or enter a manual outpoint'
        }
      }
    }
  } else if (resolvedSource === 'select-coins') {
    internalCollateral = true
    const targetDuffs = required + (feeEstimateDuffs ?? 0n)
    if (selectedFundingCoins.length === 0) {
      selectedFundingShortfallDuffs = required
      step1Error = 'Select unlocked confirmed coins to fund the registration'
    } else if (selectedFundingTotalDuffs < targetDuffs) {
      selectedFundingShortfallDuffs = targetDuffs - selectedFundingTotalDuffs
      step1Error = 'Selected coins do not cover collateral and network fee'
    } else {
      fundingSource = {
        kind: 'outpoints',
        outpoints: selectedFundingCoins.map(coin => ({ txid: coin.txid, vout: coin.vout })),
      }
    }
  } else if (resolvedSource === 'prepare') {
    if (draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION) {
      step1Error = 'Select an exact collateral UTXO, create an internal collateral transfer, or enter a manual outpoint'
    } else {
      const active = resolveSelectedCollateralCoin(draft.selectedCollateral, collateralCoins)
      if (active != null) {
        selectedCoin = active
        collateralOutpoint = `${active.txid}:${active.vout}`
      } else {
        step1Error = 'Create an internal collateral transfer or enter a manual outpoint'
      }
    }
  } else {
    const parsed = parseOutpoint(`${draft.manualTxid.trim()}:${draft.manualVout.trim()}`)
    if (parsed == null) {
      step1Error = 'Enter a 64-character collateral txid and non-negative output index'
    } else {
      const matched = walletUtxos.find(coin => coin.txid.toLowerCase() === parsed.txid && coin.vout === parsed.vout) ?? null
      if (matched != null && isCollateralFlagged(matched)) {
        step1Error = 'This output is already used as collateral for another masternode'
      } else if (matched != null && matched.satoshis !== required) {
        step1Error = 'Selected output does not match the required collateral amount'
      } else {
        collateralOutpoint = `${parsed.txid}:${parsed.vout}`
        selectedCoin = matched
        manualOutpointMissingFromWallet = selectedCoin == null
      }
    }
  }

  let step2Error: string | null = null
  const payout = draft.payoutMode === 'wallet'
    ? (defaultPayoutAddress ?? '').trim()
    : draft.payoutAddress.trim()
  const owner = draft.ownerAddress.trim()
  const voting = draft.votingAddress.trim()
  const operatorKey = draft.operatorPublicKey.trim().toLowerCase()
  const operatorPayout = draft.operatorPayoutAddress.trim()
  const rewardBps = parseOperatorRewardBps(draft.operatorRewardPercent)

  if (draft.payoutMode === 'wallet' && payout === '') {
    step2Error = 'No wallet receiving address available — switch Payout address to Custom address'
  } else if (payout === '' || !isValidDashAddress(payout, addressNetwork)) {
    step2Error = 'Enter a valid Dash Core owner payout address'
  } else if (draft.ownerMode === 'external' && (owner === '' || !isValidDashChangeAddress(owner, addressNetwork))) {
    step2Error = 'Enter a valid P2PKH owner key address'
  } else if (draft.votingMode === 'external' && (voting === '' || !isValidDashChangeAddress(voting, addressNetwork))) {
    step2Error = 'Enter a valid P2PKH voting key address'
  } else if (draft.ownerMode === 'external' && payout === owner) {
    step2Error = 'Payout address cannot be the same as the owner address'
  } else if (draft.votingMode === 'external' && payout === voting) {
    step2Error = 'Payout address cannot be the same as the voting address'
  }

  const trimmedServiceIp = draft.serviceIp.trim()
  const trimmedServicePort = draft.servicePort.trim()
  const serviceAddress = draft.serviceMode === 'now'
    ? `${trimmedServiceIp}:${trimmedServicePort}`
    : ''
  let step3Error: string | null = null
  let corePort: number | null = null
  if (draft.operatorMode === 'external' && (!BLS_PUBKEY_PATTERN.test(operatorKey) || /^0+$/.test(operatorKey))) {
    step3Error = 'Operator public key must be 96 hex characters (non-zero)'
  } else if (rewardBps == null) {
    step3Error = 'Operator reward must be between 0 and 100% (up to 2 decimal places)'
  } else if (rewardBps > 0 && operatorPayout !== '' && !isValidDashAddress(operatorPayout, addressNetwork)) {
    step3Error = 'Enter a valid Dash operator payout address or leave it empty'
  } else if (draft.serviceMode === 'now') {
    if (trimmedServiceIp === '' && trimmedServicePort !== '') {
      step3Error = 'Enter a public IPv4 address or clear the port'
    } else {
      const endpoint = validateServiceEndpoint(serviceAddress, network)
      if (endpoint.error != null) step3Error = endpoint.error
      else corePort = endpoint.port
    }
  }
  let evoFields: { nodeId: string | null; p2pPort: number; httpPort: number; error: string | null } | null = null
  if (step3Error == null && draft.type === EVO_MASTERNODE_TYPE) {
    evoFields = validateEvoPlatformFields(draft.platformNodeId, draft.platformP2PPort, draft.platformHttpPort, corePort, network, true)
    if (evoFields.error != null) step3Error = evoFields.error
  }

  let dto: MasternodeRegistrationDto | null = null
  if (!autoNeedsCollateralCreation && step1Error == null && step2Error == null && step3Error == null && rewardBps != null) {
    if (internalCollateral) {
      dto = {
        type: draft.type,
        collateral: null,
        fundingSource,
        serviceAddress: serviceAddress === '' ? null : serviceAddress,
        payoutAddress: payout,
        operatorReward: rewardBps,
        ownerAddress: draft.ownerMode === 'external' ? owner : null,
        votingAddress: draft.votingMode === 'external' ? voting : null,
        operatorPublicKey: draft.operatorMode === 'external' ? operatorKey : null,
        platformNodeId: draft.type === EVO_MASTERNODE_TYPE ? (evoFields?.nodeId ?? null) : null,
        platformP2PPort: draft.type === EVO_MASTERNODE_TYPE ? (evoFields?.p2pPort ?? null) : null,
        platformHttpPort: draft.type === EVO_MASTERNODE_TYPE ? (evoFields?.httpPort ?? null) : null,
      }
    } else {
      const built = buildMasternodeRegistration({
        type: draft.type,
        collateralOutpoint,
        payoutAddress: payout,
        ownerAddress: draft.ownerMode === 'external' ? owner : null,
        votingAddress: draft.votingMode === 'external' ? voting : null,
        operatorPublicKey: draft.operatorMode === 'external' ? operatorKey : null,
        serviceAddress,
        operatorRewardPercent: draft.operatorRewardPercent,
        platformNodeId: draft.platformNodeId,
        platformP2PPort: draft.platformP2PPort,
        platformHttpPort: draft.platformHttpPort,
        network,
      })
      dto = built.dto
    }
  }

  return {
    step1Error,
    step2Error,
    step3Error,
    dto,
    selectedCoin,
    manualOutpointMissingFromWallet,
    autoNeedsCollateralCreation,
    unlockedSpendableDuffs,
    autoCollateralShortfallDuffs,
    selectedFundingCoins,
    selectedFundingTotalDuffs,
    selectedFundingShortfallDuffs,
  }
}

function safePreviewPlatformPort(preferred: number, disallowed: ReadonlySet<number>): number {
  let candidate = preferred
  while (disallowed.has(candidate) || candidate === MAINNET_CORE_PORT || candidate < 1 || candidate > 65535) {
    candidate = candidate >= 65535 ? 1024 : candidate + 1
  }
  return candidate
}

export function buildKeyPreviewRegistrationDto({
  draft,
  selectedCoin,
  defaultPayoutAddress,
  network,
  fallbackPayoutAddresses = [],
  walletUtxos,
}: BuildKeyPreviewRegistrationInput): MasternodeRegistrationDto | null {
  const resolvedSource = resolveCollateralSource(draft.collateralSource)
  const required = MASTERNODE_COLLATERAL_DUFFS[draft.type]

  let collateral: { txid: string; vout: number } | null = null
  let fundingSource: CoreSpendSource | null | undefined

  if (resolvedSource === 'auto') {
    if (walletUtxos != null) {
      const spendableTotal = walletUtxos
        .filter(utxo => !utxo.isLocked && !isCollateralFlagged(utxo) && !isConfirmingUtxo(utxo))
        .reduce((sum, utxo) => sum + utxo.satoshis, 0n)
      if (spendableTotal < required) return null
    }
    collateral = null
    fundingSource = null
  } else if (resolvedSource === 'select-coins') {
    let outpoints: Array<{ txid: string; vout: number }>
    if (walletUtxos != null) {
      const coins = resolveSelectedFundingCoins(draft.selectedFundingOutpoints ?? [], walletUtxos)
      const total = coins.reduce((sum, coin) => sum + coin.satoshis, 0n)
      if (coins.length === 0 || total < required) return null
      outpoints = coins.map(coin => ({ txid: coin.txid, vout: coin.vout }))
    } else {
      const seen = new Set<string>()
      outpoints = []
      for (const raw of draft.selectedFundingOutpoints ?? []) {
        const parsed = parseOutpoint(raw)
        if (parsed == null) continue
        const key = `${parsed.txid}:${parsed.vout}`
        if (!seen.has(key)) {
          seen.add(key)
          outpoints.push(parsed)
        }
      }
      if (outpoints.length === 0) return null
    }
    collateral = null
    fundingSource = { kind: 'outpoints', outpoints }
  } else {
    if (selectedCoin == null) return null
    collateral = { txid: selectedCoin.txid, vout: selectedCoin.vout }
  }

  const addressNetwork = network ?? undefined
  const trimmedOwner = draft.ownerAddress.trim()
  const ownerAddress = draft.ownerMode === 'external' && isValidDashChangeAddress(trimmedOwner, addressNetwork)
    ? trimmedOwner
    : null
  const trimmedVoting = draft.votingAddress.trim()
  const votingAddress = draft.votingMode === 'external' && isValidDashChangeAddress(trimmedVoting, addressNetwork)
    ? trimmedVoting
    : null
  const trimmedOperator = draft.operatorPublicKey.trim().toLowerCase()
  const operatorPublicKey = draft.operatorMode === 'external' && isValidBlsPublicKey(trimmedOperator)
    ? trimmedOperator
    : null

  const payoutCandidates = [
    ...(draft.payoutMode === 'external' ? [draft.payoutAddress.trim()] : []),
    (defaultPayoutAddress ?? '').trim(),
    ...(selectedCoin != null ? [selectedCoin.address.trim()] : []),
    ...fallbackPayoutAddresses.map(address => address.trim()),
    ...(walletUtxos != null ? walletUtxos.map(utxo => utxo.address.trim()) : []),
  ]
  const payoutAddress = payoutCandidates.find(
    candidate =>
      candidate !== ''
      && isValidDashAddress(candidate, addressNetwork)
      && candidate !== ownerAddress
      && candidate !== votingAddress,
  )
  if (payoutAddress == null) return null

  const operatorReward = parseOperatorRewardBps(draft.operatorRewardPercent) ?? 0
  const candidateService = draft.serviceMode === 'now'
    ? `${draft.serviceIp.trim()}:${draft.servicePort.trim()}`
    : ''
  const serviceCheck = draft.serviceMode === 'now'
    ? validateServiceEndpoint(candidateService, network)
    : null
  const serviceAddress = serviceCheck != null && serviceCheck.error == null ? candidateService : null
  const corePort = serviceCheck != null && serviceCheck.error == null ? serviceCheck.port : null

  const base: Omit<MasternodeRegistrationDto, 'platformNodeId' | 'platformP2PPort' | 'platformHttpPort'> = {
    type: draft.type,
    collateral,
    ...(fundingSource !== undefined ? { fundingSource } : {}),
    serviceAddress,
    payoutAddress,
    operatorReward,
    ownerAddress,
    votingAddress,
    operatorPublicKey,
  }

  if (draft.type !== EVO_MASTERNODE_TYPE) {
    return {
      ...base,
      platformNodeId: null,
      platformP2PPort: null,
      platformHttpPort: null,
    }
  }

  const evoPorts = validateEvoPlatformFields(
    KEY_PREVIEW_PLACEHOLDER_PLATFORM_NODE_ID,
    draft.platformP2PPort,
    draft.platformHttpPort,
    corePort,
    network,
    true,
  )
  const isMainnet = network === 'mainnet'
  const platformP2PPort = evoPorts.error == null
    ? evoPorts.p2pPort
    : isMainnet
      ? MAINNET_PLATFORM_P2P_PORT
      : safePreviewPlatformPort(
          TESTNET_DEFAULT_PLATFORM_P2P_PORT,
          new Set(corePort == null ? [] : [corePort]),
        )
  const platformHttpPort = evoPorts.error == null
    ? evoPorts.httpPort
    : isMainnet
      ? MAINNET_PLATFORM_HTTP_PORT
      : safePreviewPlatformPort(
          TESTNET_DEFAULT_PLATFORM_HTTP_PORT,
          new Set(corePort == null ? [platformP2PPort] : [corePort, platformP2PPort]),
        )

  return {
    ...base,
    platformNodeId: null,
    platformP2PPort,
    platformHttpPort,
  }
}

export function keyPreviewRequestKey(dto: MasternodeRegistrationDto | null): string | null {
  if (dto == null) return null
  return JSON.stringify({
    type: dto.type,
    collateral: dto.collateral,
    fundingSource: dto.fundingSource ?? null,
    operatorPublicKey: dto.operatorPublicKey,
  })
}
