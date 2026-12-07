import {createHash} from 'node:crypto'
import {describe, expect, it} from 'vitest'
import {dpnsNameHash, dpnsOwnerNameHash} from '../../src/main/src/utils/username'

const sha256d = (data: Uint8Array): Uint8Array =>
  new Uint8Array(createHash('sha256').update(createHash('sha256').update(data).digest()).digest())

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')

describe('DPNS v3 preorder hashes', () => {
  const owner = new Uint8Array(32).fill(7)
  const name = 'test-1dent1ty-050.dash'

  it('hashes the normalized name twice', () => {
    expect(hex(dpnsNameHash(name))).toBe(hex(sha256d(new TextEncoder().encode(name))))
  })

  it('binds the owner into its own hash', () => {
    expect(hex(dpnsOwnerNameHash(owner, name)))
      .toBe(hex(sha256d(new Uint8Array([...owner, ...new TextEncoder().encode(name)]))))
  })
})
