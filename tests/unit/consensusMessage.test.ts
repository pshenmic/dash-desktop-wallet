import {describe, expect, it} from 'vitest'
import {encode} from 'cbor2'
import {consensusMessage} from '../../src/main/platform/operations/consensusMessage'

const OVERFLOW_ENCODED = 'oWdtZXNzYWdleG9zdG9yYWdlOiBpZGVudGl0eTogY3JpdGljYWwgYmFsYW5jZSBvdmVyZmxvdyBlcnJvcjogdHJ5aW5nIHRvIHNldCBiYWxhbmNlIHRvIG92ZXIgbWF4IGNyZWRpdHMgYW1vdW50IChpNjQ6Ok1BWCk='
const OVERFLOW_MESSAGE = 'storage: identity: critical balance overflow error: trying to set balance to over max credits amount (i64::MAX)'

describe('consensusMessage', () => {
  it('decodes a bare base64 CBOR platform error message', () => {
    expect(consensusMessage(new Error(OVERFLOW_ENCODED))).toBe(OVERFLOW_MESSAGE)
  })

  it('decodes a CBOR message after a data: prefix', () => {
    expect(consensusMessage(new Error(`something failed, data: ${OVERFLOW_ENCODED}`))).toBe(OVERFLOW_MESSAGE)
  })

  it('decodes an unpadded base64 CBOR message', () => {
    const message = 'purchase failed'
    const encoded = Buffer.from(encode({message})).toString('base64').replace(/=+$/, '')
    expect(consensusMessage(new Error(encoded))).toBe(message)
  })

  it('leaves ordinary errors untouched', () => {
    expect(consensusMessage(new Error('DAPI nodes are temporarily banned'))).toBe('DAPI nodes are temporarily banned')
    expect(consensusMessage('plain')).toBe('plain')
  })

  it('returns the original text when the payload cannot be decoded', () => {
    const raw = 'abcdefghijklmnop'
    expect(consensusMessage(new Error(raw))).toBe(raw)
  })
})
