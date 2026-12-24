import {describe, expect, it} from 'vitest'
import {coreTransactionType} from '../../src/main/src/utils/transactionType'

function header(version: number, type: number): Uint8Array {
  const bytes = new Uint8Array(4)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, version, true)
  view.setUint16(2, type, true)
  return bytes
}

describe('coreTransactionType', () => {
  it('maps the high 16 bits of the header to the Dashscan type name', () => {
    expect(coreTransactionType(header(3, 0))).toBe('CLASSIC')
    expect(coreTransactionType(header(3, 5))).toBe('COINBASE')
    expect(coreTransactionType(header(3, 9))).toBe('ASSET_UNLOCK')
    expect(coreTransactionType(header(3, 12))).toBe('PROVIDER_UPDATE_SHARED_REGISTRAR')
  })

  it('respects the view offset of a sliced byte array', () => {
    const backing = new Uint8Array(8)
    backing.set(header(3, 5), 4)

    expect(coreTransactionType(backing.subarray(4))).toBe('COINBASE')
  })

  it('returns null for an unknown type or a header shorter than four bytes', () => {
    expect(coreTransactionType(header(3, 13))).toBeNull()
    expect(coreTransactionType(new Uint8Array([3, 0, 5]))).toBeNull()
    expect(coreTransactionType(null)).toBeNull()
    expect(coreTransactionType(undefined)).toBeNull()
  })
})
