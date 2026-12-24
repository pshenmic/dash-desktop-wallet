import type { DataContractWASM } from 'pshenmic-dpp'
import { TOKEN_RESOLVE_CONCURRENCY } from '../../../src/constants/tokens'
import type { PlatformTokenBalance } from '../../../src/types/PlatformToken'
import { PlatformOperations } from '../../types/messages'
import { OperationContext } from '../types'
import { resolveTokenInfo, type ResolveTokenOutcome } from './info'

type Payload = PlatformOperations['tokenBalances']['payload']
type Result = PlatformOperations['tokenBalances']['result']

export async function tokenBalances(payload: Payload, ctx: OperationContext): Promise<Result> {
  const { sdk } = ctx
  const { identityId, tokens } = payload
  if (tokens.length === 0) return { balances: [] }

  const contractCache = new Map<string, DataContractWASM>()
  const resolved: ResolveTokenOutcome[] = new Array(tokens.length)

  for (let i = 0; i < tokens.length; i += TOKEN_RESOLVE_CONCURRENCY) {
    const batch = tokens.slice(i, i + TOKEN_RESOLVE_CONCURRENCY)
    const outcomes = await Promise.all(
      batch.map(item => resolveTokenInfo(sdk, item.tokenId, item.source, contractCache, true)),
    )
    for (let j = 0; j < outcomes.length; j++) {
      resolved[i + j] = outcomes[j]
    }
  }

  const readableIds = tokens
    .filter((_, index) => resolved[index].token !== null)
    .map(item => item.tokenId)

  const balanceByTokenId = new Map<string, bigint>()
  if (identityId != null && readableIds.length > 0) {
    const entries = await sdk.tokens.getIdentityTokensBalances(identityId, readableIds)
    for (const entry of entries) {
      const id = entry.tokenId.base58()
      balanceByTokenId.set(id, entry.balance ?? 0n)
    }
  }

  const balances: PlatformTokenBalance[] = tokens.map((item, index) => {
    const outcome = resolved[index]
    const hasBalance = identityId != null && outcome.token !== null && balanceByTokenId.has(item.tokenId)
    return {
      tokenId: item.tokenId,
      source: item.source,
      token: outcome.token,
      unreadable: outcome.unreadable,
      balance: hasBalance ? balanceByTokenId.get(item.tokenId) ?? 0n : null,
    }
  })

  return { balances }
}
