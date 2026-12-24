import {describe, it, expect, vi} from 'vitest'
import {IdentifierWASM} from 'pshenmic-dpp'
import {DPNS_DATA_CONTRACT_ID} from 'dash-platform-sdk/src/constants.js'
import {usernameListings} from '../../src/main/platform/operations/username/listings'
import {OperationContext} from '../../src/main/platform/operations/types'
import {
  DOCUMENT_HISTORY_CONTRACT_ID,
  DOCUMENT_HISTORY_PRICE_UPDATE,
  PROVED_QUERY_LIMIT,
} from '../../src/main/platform/constants'

const bytesOf = (n: number): Uint8Array => new Uint8Array(32).fill(n)
const base58Of = (bytes: Uint8Array): string => new IdentifierWASM(bytes).base58()

function priceUpdate(documentId: Uint8Array, documentTypeName = 'domain') {
  return {id: {marker: `history-${base58Of(documentId)}`}, properties: {documentId, documentTypeName}}
}

function domain(id: Uint8Array, owner: Uint8Array, properties: Record<string, unknown>) {
  return {id: {base58: () => base58Of(id)}, ownerId: {base58: () => base58Of(owner)}, properties}
}

function context(query: ReturnType<typeof vi.fn>): OperationContext {
  return {
    sdk: {documents: {query}},
    network: 'mainnet',
    signal: new AbortController().signal,
    progress: () => undefined,
    notesSpent: () => undefined,
  } as unknown as OperationContext
}

describe('usernameListings', () => {
  it('walks price history, hydrates current domain documents, and sorts active listings by price', async () => {
    const pageOne = Array.from({length: PROVED_QUERY_LIMIT}, (_, index) => priceUpdate(bytesOf(index + 1)))
    const pageTwo = [priceUpdate(bytesOf(1)), priceUpdate(bytesOf(101)), priceUpdate(bytesOf(102), 'preorder'), priceUpdate(bytesOf(103))]
    const domains = new Map([
      [base58Of(bytesOf(1)), domain(bytesOf(1), bytesOf(200), {
        label: 'beta', normalizedLabel: 'beta', parentDomainName: 'dash', '$price': 100_000_000_000,
      })],
      [base58Of(bytesOf(2)), domain(bytesOf(2), bytesOf(201), {
        label: 'sold', normalizedLabel: 's01d', parentDomainName: 'dash',
      })],
      [base58Of(bytesOf(3)), domain(bytesOf(3), bytesOf(202), {
        label: 'zed', normalizedLabel: 'zed', parentDomainName: 'dash', '$price': 500_000_000_000n,
      })],
      [base58Of(bytesOf(4)), domain(bytesOf(4), bytesOf(203), {
        label: 'alpha', normalizedLabel: 'a1pha', parentDomainName: 'dash', '$price': 100_000_000_000n,
      })],
      [base58Of(bytesOf(101)), domain(bytesOf(101), bytesOf(204), {
        label: 'owl', normalizedLabel: '0w1', parentDomainName: 'dash', '$price': 20_000_000_000,
      })],
      [base58Of(bytesOf(103)), domain(bytesOf(103), bytesOf(205), {
        label: 'free', normalizedLabel: 'free', parentDomainName: 'dash', '$price': 0,
      })],
    ])
    const historyPages = [pageOne, pageTwo]
    const query = vi.fn(async (contract: string, ...args: unknown[]) => {
      if (contract === DOCUMENT_HISTORY_CONTRACT_ID) return historyPages.shift() ?? []
      const where = args[1] as Array<[string, string, Uint8Array[]]>
      return where[0]![2].flatMap(bytes => domains.get(base58Of(bytes)) ?? [])
    })

    const result = await usernameListings({}, context(query))

    expect(result.listings.map(listing => [listing.name, listing.price])).toEqual([
      ['owl.dash', 20_000_000_000n],
      ['alpha.dash', 100_000_000_000n],
      ['beta.dash', 100_000_000_000n],
      ['zed.dash', 500_000_000_000n],
    ])
    expect(result.listings[0]).toEqual({
      identifier: base58Of(bytesOf(204)),
      documentId: base58Of(bytesOf(101)),
      name: 'owl.dash',
      label: 'owl',
      normalizedLabel: '0w1',
      price: 20_000_000_000n,
    })
    expect(result.listings.every(listing => typeof listing.price === 'bigint')).toBe(true)

    const historyCalls = query.mock.calls.filter(([contract]) => contract === DOCUMENT_HISTORY_CONTRACT_ID)
    expect(historyCalls).toHaveLength(2)
    expect(historyCalls[0]).toEqual([
      DOCUMENT_HISTORY_CONTRACT_ID,
      DOCUMENT_HISTORY_PRICE_UPDATE,
      [['dataContractId', '==', new IdentifierWASM(DPNS_DATA_CONTRACT_ID).bytes()]],
      [['$createdAt', 'desc']],
      PROVED_QUERY_LIMIT,
      undefined,
      undefined,
    ])
    expect(historyCalls[1]![6]).toBe(pageOne.at(-1)!.id)

    const domainCalls = query.mock.calls.filter(([contract]) => contract === DPNS_DATA_CONTRACT_ID)
    expect(domainCalls).toHaveLength(2)
    expect((domainCalls[0]![2] as Array<[string, string, Uint8Array[]]>)[0]![2]).toHaveLength(PROVED_QUERY_LIMIT)
    expect((domainCalls[1]![2] as Array<[string, string, Uint8Array[]]>)[0]![2]).toHaveLength(2)
  })

  it('asks for no documents when no name has ever been priced', async () => {
    const query = vi.fn(async () => [])

    expect(await usernameListings({}, context(query))).toEqual({listings: []})
    expect(query).toHaveBeenCalledTimes(1)
  })
})
