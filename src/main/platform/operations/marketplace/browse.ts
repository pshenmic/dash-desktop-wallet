import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {DocumentWASM, IdentifierWASM} from 'pshenmic-dpp'
import type {WhereClause} from 'pshenmic-dpp'
import {DPNS_PARENT_DOMAIN} from '../../constants'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, OperationError} from '../types'
import {MARKETPLACE_PAGE_LIMIT} from '../../../src/constants/usernameMarketplace'
import type {MarketplaceName} from '../../../src/types/UsernameMarketplace'
import {
  buildMarketplaceHistory,
  extractDomainPriceCredits,
  validateBase58Identifier,
} from '../../../src/utils/usernameMarketplace'

type BrowsePayload = PlatformOperations['marketplaceBrowse']['payload']
type BrowseResult = PlatformOperations['marketplaceBrowse']['result']
type DetailPayload = PlatformOperations['marketplaceDetail']['payload']
type DetailResult = PlatformOperations['marketplaceDetail']['result']

export function domainToMarketplaceName(domain: DocumentWASM): MarketplaceName {
  const properties = (domain.properties ?? {}) as Record<string, unknown>
  const label = typeof properties.label === 'string' ? properties.label : ''
  const normalizedLabel = typeof properties.normalizedLabel === 'string'
    ? properties.normalizedLabel
    : label.toLowerCase()
  const parentDomainName = typeof properties.parentDomainName === 'string'
    ? properties.parentDomainName
    : DPNS_PARENT_DOMAIN
  return {
    documentId: domain.id.base58(),
    label,
    normalizedLabel,
    fullName: `${label}.${parentDomainName}`,
    ownerId: domain.ownerId.base58(),
    creatorId: domain.creatorId?.base58() ?? null,
    priceCredits: extractDomainPriceCredits(properties),
    createdAtMs: domain.createdAt != null ? Number(domain.createdAt) : null,
    updatedAtMs: domain.updatedAt != null ? Number(domain.updatedAt) : null,
    transferredAtMs: domain.transferredAt != null ? Number(domain.transferredAt) : null,
  }
}

export async function marketplaceBrowse(payload: BrowsePayload, {sdk}: OperationContext): Promise<BrowseResult> {
  const limit = Math.min(Math.max(1, payload.limit ?? MARKETPLACE_PAGE_LIMIT), MARKETPLACE_PAGE_LIMIT)
  const trimmedPrefix = (payload.prefix ?? '').trim().replace(/^\@/, '').replace(/\.dash$/i, '')
  const where: WhereClause[] = [['normalizedParentDomainName', '==', DPNS_PARENT_DOMAIN]]
  if (trimmedPrefix.length > 0) {
    where.push(['normalizedLabel', 'startsWith', sdk.names.normalizeLabel(trimmedPrefix)])
  }

  let startAfterId: IdentifierWASM | undefined
  if (payload.startAfter != null && payload.startAfter.trim() !== '') {
    if (!validateBase58Identifier(payload.startAfter)) {
      throw new OperationError('Invalid pagination cursor', 'internal')
    }
    startAfterId = new IdentifierWASM(payload.startAfter.trim())
  }

  const domains = await sdk.documents.query(
    DPNS_DATA_CONTRACT_ID,
    'domain',
    where,
    [['normalizedLabel', 'asc']],
    limit,
    undefined,
    startAfterId,
  )

  const items = domains.map(domainToMarketplaceName)
  const nextCursor = domains.length >= limit ? items[items.length - 1]?.documentId ?? null : null
  return {items, nextCursor, scannedCount: items.length}
}

export async function marketplaceDetail(payload: DetailPayload, {sdk}: OperationContext): Promise<DetailResult> {
  const raw = payload.normalizedLabel.trim().replace(/^@/, '').replace(/\.dash$/i, '')
  if (raw.length === 0) return null
  const normalizedLabel = sdk.names.normalizeLabel(raw)

  const [domain] = await sdk.documents.query(
    DPNS_DATA_CONTRACT_ID,
    'domain',
    [
      ['normalizedParentDomainName', '==', DPNS_PARENT_DOMAIN],
      ['normalizedLabel', '==', normalizedLabel],
    ],
    [],
    1,
  )
  if (domain == null) return null

  const name = domainToMarketplaceName(domain)
  return {name, history: buildMarketplaceHistory(name)}
}
