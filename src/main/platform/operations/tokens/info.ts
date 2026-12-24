import type { DataContractWASM } from 'pshenmic-dpp'
import { TokenConfigurationWASM } from 'pshenmic-dpp'
import type { DashPlatformSDK } from 'dash-platform-sdk'
import {
  MAX_TOKEN_DECIMALS,
} from '../../../src/constants/tokens'
import type {
  PlatformTokenInfo,
  TokenSource,
  TokenUnreadableReason,
} from '../../../src/types/PlatformToken'
import { extractTokenLocalization } from '../../../src/utils/platformTokens'
import { PlatformOperations } from '../../types/messages'
import { OperationContext } from '../types'

type Payload = PlatformOperations['tokenInfo']['payload']
type Result = PlatformOperations['tokenInfo']['result']

export interface ResolveTokenOutcome {
  token: PlatformTokenInfo | null
  unreadable: TokenUnreadableReason | null
}

function isNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /not found|contractinfo not found|unknown token|no such token/i.test(msg)
}

function isProofError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /proof|verify|verification/i.test(msg)
}

export async function resolveTokenInfo(
  sdk: DashPlatformSDK,
  tokenId: string,
  source: TokenSource,
  contractCache?: Map<string, DataContractWASM>,
  includeTotalSupply: boolean = true,
): Promise<ResolveTokenOutcome> {
  let contractId: string
  let position: number
  try {
    const info = await sdk.tokens.getTokenContractInfo(tokenId)
    contractId = info.dataContractId.base58()
    position = info.tokenContractPosition
  } catch (err) {
    if (isNotFoundError(err)) return { token: null, unreadable: 'notFound' }
    if (isProofError(err)) return { token: null, unreadable: 'unverified' }
    throw err
  }

  const derivedId = TokenConfigurationWASM.calculateTokenId(contractId, position).base58()
  if (derivedId !== tokenId) {
    return { token: null, unreadable: 'unverified' }
  }

  let contract = contractCache?.get(contractId)
  if (contract == null) {
    try {
      contract = await sdk.dataContracts.getDataContractByIdentifier(contractId)
      contractCache?.set(contractId, contract)
    } catch (err) {
      if (isNotFoundError(err)) return { token: null, unreadable: 'notFound' }
      if (isProofError(err)) return { token: null, unreadable: 'unverified' }
      throw err
    }
  }

  const entry = contract.tokens.find(t => t.position === position)
  if (entry == null) {
    return { token: null, unreadable: 'notFound' }
  }

  const cfg = entry.tokenConfiguration
  const { name, pluralName } = extractTokenLocalization(cfg.conventions.localizations)
  const decimals = Math.min(Math.max(0, cfg.conventions.decimals), MAX_TOKEN_DECIMALS)

  let totalSupply: bigint | null = null
  if (includeTotalSupply) {
    try {
      const supply = await sdk.tokens.getTokenTotalSupply(tokenId)
      totalSupply = supply.totalSystemAmount
    } catch {
      totalSupply = null
    }
  }

  return {
    token: {
      tokenId,
      contractId,
      position,
      name,
      pluralName,
      decimals,
      keepsTransferHistory: cfg.keepsHistory.keepsTransferHistory,
      transferable: cfg.isTransferable,
      totalSupply,
      source,
    },
    unreadable: null,
  }
}

export async function tokenInfo(payload: Payload, ctx: OperationContext): Promise<Result> {
  return resolveTokenInfo(ctx.sdk, payload.tokenId, payload.source, undefined, true)
}
