import {describe, it, expect, beforeEach, afterEach, vi} from 'vitest'
import {EventEmitter} from 'events'
import {CFilterSyncWorker} from '../../src/main/p2p/sync/workers/CFilterSyncWorker'
import type {ChainStore} from '../../src/main/p2p/store/ChainStore'
import type {PoolService} from '../../src/main/p2p/net/PoolService'

const TIP = 5_000
const hashAt = (height: number): string => height.toString(16).padStart(64, '0')
const wireAt = (height: number): Uint8Array => {
  const wire = new Uint8Array(32)
  wire[0] = height & 0xff
  wire[1] = (height >> 8) & 0xff
  wire[2] = (height >> 16) & 0xff
  return wire
}

class RecordingChainStore {
  readonly network = 'testnet' as const
  hashRanges: Array<{from: number; to: number}> = []
  filterRanges: Array<{from: number; to: number}> = []

  forEachHashInRange = async (from: number, to: number, cb: (h: number, w: Uint8Array) => void): Promise<number> => {
    this.hashRanges.push({from, to})
    if (to < from) return 0
    for (let h = from; h <= to; h++) cb(h, wireAt(h))
    return to - from + 1
  }
  forEachFilterHeaderInRange = async (from: number, to: number, cb: (h: number, w: Uint8Array) => void): Promise<number> => {
    this.filterRanges.push({from, to})
    if (to < from) return 0
    for (let h = from; h <= to; h++) cb(h, wireAt(h))
    return to - from + 1
  }
  writeFilterHeaders = async (): Promise<void> => undefined
  writeBackfillHashes = async (): Promise<void> => undefined
  iterateHeadersInRange = async (): Promise<Array<{height: number; raw: Uint8Array}>> => []
  deleteFilterHeadersFrom = async (): Promise<void> => undefined
}

class FakePool extends EventEmitter {
  readyPeers = new Set<object>()
  filterCapablePeers = new Set<object>()
  messages = {
    GetCFilters: () => ({command: 'getcfilters'}),
    GetCFHeaders: () => ({command: 'getcfheaders'}),
    GetCFCheckpt: () => ({command: 'getcfcheckpt'}),
    GetData: () => ({command: 'getdata'}),
  }
}

describe('cfilter startup cache loading', () => {
  let store: RecordingChainStore
  let worker: CFilterSyncWorker

  const createWorker = async (cursor: number): Promise<void> => {
    store = new RecordingChainStore()
    worker = new CFilterSyncWorker({
      network: 'testnet',
      walletId: 'wallet-1',
      chainStore: store as unknown as ChainStore,
      peerPool: new FakePool() as unknown as PoolService,
      chainTipHeight: TIP,
      chainTipHashDisplayHex: hashAt(TIP),
      watchAddresses: [],
      gapLimit: 20,
      birthdayHeight: 1,
      seedUtxos: [],
      unconfirmedInputOutpoints: [],
      cfilterCursor: cursor,
      watchedProviders: [],
      foreignBlock: () => false,
    })
    await worker.start()
  }

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })

  afterEach(() => {
    worker.stop()
    vi.restoreAllMocks()
  })

  it('loads only the cache range the scan from the cursor can need', async () => {
    await createWorker(TIP - 500)

    // Cursor 4501 -> checkpoint 4000 -> floor 4000 + 1 - reorg window.
    expect(store.hashRanges).toEqual([{from: 3_977, to: TIP}])
    expect(store.filterRanges).toEqual([{from: 3_977, to: TIP}])
  })

  it('pulls the lower cached range from chain.db when a rewind leaves the loaded window', async () => {
    await createWorker(TIP - 500)
    const resets: Array<{walletId: string; height: number}> = []
    worker.on('cursorReset', (event: {walletId: string; height: number}) => resets.push(event))
    ;(worker as unknown as {phase: string}).phase = 'cfilters'

    worker.watchProviders(['aa'.repeat(32)], 100)
    await new Promise(resolve => setImmediate(resolve))

    expect(resets).toEqual([{walletId: 'wallet-1', height: 100}])
    expect(store.hashRanges).toContainEqual({from: 2, to: 3_976})
    expect(store.filterRanges).toContainEqual({from: 0, to: 3_976})
  })
})
