import {IdentifierWASM} from 'pshenmic-dpp'
import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {PlatformOperations} from '../../types/messages'
import {OperationContext, throwIfAborted} from '../types'
import {DOCUMENT_HISTORY_CONTRACT_ID, DOCUMENT_HISTORY_PRICE_UPDATE, PROVED_QUERY_LIMIT} from '../../constants'
import {UsernameListing} from '../../../src/types/Username'

type Payload = PlatformOperations['usernameListings']['payload']
type Result = PlatformOperations['usernameListings']['result']

// Drive has no price index on domain documents, so the system history contract
// finds every name ever priced and current domain documents confirm which are
// still listed.
export async function usernameListings(_payload: Payload, ctx: OperationContext): Promise<Result> {
  const {sdk} = ctx
  const dpnsContractId = new IdentifierWASM(DPNS_DATA_CONTRACT_ID).bytes()
  const documentIds = new Map<string, Uint8Array>()
  let cursor: IdentifierWASM | undefined

  for (;;) {
    throwIfAborted(ctx.signal)
    const events = await sdk.documents.query(
      DOCUMENT_HISTORY_CONTRACT_ID,
      DOCUMENT_HISTORY_PRICE_UPDATE,
      [['dataContractId', '==', dpnsContractId]],
      [['$createdAt', 'desc']],
      PROVED_QUERY_LIMIT,
      undefined,
      cursor,
    )
    for (const event of events) {
      if (event.properties.documentTypeName !== 'domain') continue
      const documentId = event.properties.documentId as Uint8Array
      const key = new IdentifierWASM(documentId).base58()
      if (!documentIds.has(key)) documentIds.set(key, documentId)
    }
    if (events.length < PROVED_QUERY_LIMIT) break
    cursor = events[events.length - 1].id
  }

  const listings: UsernameListing[] = []
  const ids = [...documentIds.values()]
  for (let start = 0; start < ids.length; start += PROVED_QUERY_LIMIT) {
    throwIfAborted(ctx.signal)
    const domains = await sdk.documents.query(
      DPNS_DATA_CONTRACT_ID,
      'domain',
      [['$id', 'in', ids.slice(start, start + PROVED_QUERY_LIMIT)]],
      undefined,
      PROVED_QUERY_LIMIT,
    )
    for (const domain of domains) {
      const price = domain.properties['$price']
      if (price == null) continue
      const credits = BigInt(price)
      // Platform's dry-run rejects removing 0 from the MAX_CREDITS sentinel, so 0-price names cannot be bought.
      if (credits <= 0n) continue
      const label = domain.properties.label as string
      const parentDomainName = domain.properties.parentDomainName as string
      listings.push({
        identifier: domain.ownerId.base58(),
        documentId: domain.id.base58(),
        name: `${label}.${parentDomainName}`,
        label,
        normalizedLabel: domain.properties.normalizedLabel as string,
        price: credits,
      })
    }
  }

  listings.sort((a, b) => {
    if (a.price !== b.price) return a.price < b.price ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return {listings}
}
