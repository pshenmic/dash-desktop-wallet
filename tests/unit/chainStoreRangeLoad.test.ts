import {describe, it, expect, afterEach} from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {ChainStore} from '../../src/main/p2p/store/ChainStore'
import type {PersistedHeader} from '../../src/main/p2p/types/chainStore'

const hashAt = (height: number): string => height.toString(16).padStart(64, '0')
const wireAt = (height: number): Uint8Array => {
  const wire = new Uint8Array(32)
  wire[0] = height & 0xff
  return wire
}
const header = (height: number): PersistedHeader => ({
  height, hash: hashAt(height), prevHash: hashAt(height - 1),
  time: 1_760_000_000, nBits: 0x1e0fffff, raw: new Uint8Array(80),
})

describe('ChainStore batched range reads', () => {
  let dir: string | null = null

  afterEach(() => {
    if (dir != null) fs.rmSync(dir, {recursive: true, force: true})
    dir = null
  })

  it('streams complete hash and filter-header ranges across iterator batches', async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-chain-store-'))
    const store = new ChainStore(dir, 'testnet')
    await store.open()
    await store.appendHeaders(
      [2, 3, 4].map(header),
      {tipHeight: 4, tipHash: hashAt(4)},
    )
    await store.writeFilterHeaders([2, 3, 4].map(height => ({height, header: wireAt(height)})))

    const hashes: Array<[number, number]> = []
    const hashCount = await store.forEachHashInRange(2, 4, (height, wire) => {
      hashes.push([height, wire[0]!])
    })
    const filterHeaders: Array<[number, number]> = []
    const filterCount = await store.forEachFilterHeaderInRange(2, 4, (height, value) => {
      filterHeaders.push([height, value[0]!])
    })

    expect(hashCount).toBe(3)
    expect(hashes).toEqual([[2, 2], [3, 3], [4, 4]])
    expect(filterCount).toBe(3)
    expect(filterHeaders).toEqual([[2, 2], [3, 3], [4, 4]])
    await store.close()
  })
})
