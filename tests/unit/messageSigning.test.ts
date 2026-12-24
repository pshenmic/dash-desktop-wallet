import { describe, expect, it } from 'vitest'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js'
import { Base58Check } from 'dash-core-sdk/src/base58check.js'
import { ADDRESS_PREFIX } from '../../src/main/src/constants/addresses'
import { MESSAGE_MAGIC, VERIFY_MESSAGE_TEXT } from '../../src/main/src/constants/messageSigning'
import {
  decodeBase64Strict,
  decodeDestination,
  encodeBase64,
  encodeP2pkhAddress,
  hash160,
  messageHash,
  recoverMessagePubkey,
  sha256d,
  signMessageHash,
  verifyMessage,
  writeCompactSize,
} from '../../src/main/src/utils/messageSigning'

// Well-known deterministic private key scalar = 1 (never used for real funds).
const TEST_PRIVKEY = hexToBytes('0000000000000000000000000000000000000000000000000000000000000001')
const TEST_PUB_COMPRESSED = secp256k1.getPublicKey(TEST_PRIVKEY, true)
const TEST_PUB_UNCOMPRESSED = secp256k1.getPublicKey(TEST_PRIVKEY, false)

const MAINNET_COMPRESSED_ADDR = encodeP2pkhAddress(hash160(TEST_PUB_COMPRESSED), 'mainnet')
const MAINNET_UNCOMPRESSED_ADDR = encodeP2pkhAddress(hash160(TEST_PUB_UNCOMPRESSED), 'mainnet')
const TESTNET_COMPRESSED_ADDR = encodeP2pkhAddress(hash160(TEST_PUB_COMPRESSED), 'testnet')
const MAINNET_P2SH_ADDR = Base58Check.encode(
  concatBytes(Uint8Array.of(ADDRESS_PREFIX.mainnet.p2sh), new Uint8Array(20).fill(0x11)),
)

describe('writeCompactSize & messageHash', () => {
  it('encodes compact sizes across boundaries', () => {
    expect(Array.from(writeCompactSize(0))).toEqual([0])
    expect(Array.from(writeCompactSize(252))).toEqual([252])
    expect(Array.from(writeCompactSize(253))).toEqual([0xfd, 0xfd, 0x00])
    expect(Array.from(writeCompactSize(0x1234))).toEqual([0xfd, 0x34, 0x12])
    expect(Array.from(writeCompactSize(0x10000))).toEqual([0xfe, 0x00, 0x00, 0x01, 0x00])
  })

  it('matches Dash Core util_tests.cpp message_hash', () => {
    const magic = new TextEncoder().encode(MESSAGE_MAGIC)
    const msg = new TextEncoder().encode('...')
    const expected = sha256d(concatBytes(Uint8Array.of(magic.length), magic, Uint8Array.of(msg.length), msg))
    expect(bytesToHex(messageHash('...'))).toBe(bytesToHex(expected))
    expect(bytesToHex(messageHash('...'))).not.toBe(bytesToHex(sha256d(msg)))
  })

  it('encodes multi-byte UTF-8 messages cleanly', () => {
    const text = 'Dash — Привет 🚀'
    const encoded = new TextEncoder().encode(text)
    expect(bytesToHex(messageHash(text))).toBe(bytesToHex(messageHash(encoded)))
  })
})

describe('strict base64', () => {
  it('round-trips arbitrary byte lengths', () => {
    for (let len = 0; len < 12; len++) {
      const data = Uint8Array.from({ length: len }, (_, i) => (i * 37) & 0xff)
      const encoded = encodeBase64(data)
      expect(decodeBase64Strict(encoded)).toEqual(data)
    }
  })

  it('matches Dash Core DecodeBase64 strictness', () => {
    expect(decodeBase64Strict('QQ==')).toEqual(Uint8Array.of(0x41))
    expect(decodeBase64Strict('QQ')).toBeNull()
    expect(decodeBase64Strict('QR==')).toBeNull()
    expect(decodeBase64Strict('Q===')).toBeNull()
    expect(decodeBase64Strict('Q$==')).toBeNull()
    expect(decodeBase64Strict('QQ=A')).toBeNull()
  })
})

describe('signMessageHash & verifyMessage', () => {
  it('produces deterministic 65-byte compact signatures for mainnet and testnet', () => {
    const sig1 = signMessageHash(TEST_PRIVKEY, 'Hello Dash', true)
    const sig2 = signMessageHash(TEST_PRIVKEY, 'Hello Dash', true)
    expect(sig1).toBe(sig2)

    const raw = decodeBase64Strict(sig1)
    expect(raw).not.toBeNull()
    expect(raw!.length).toBe(65)
    expect(raw![0]).toBeGreaterThanOrEqual(31)
    expect(raw![0]).toBeLessThanOrEqual(34)

    expect(verifyMessage(MAINNET_COMPRESSED_ADDR, 'Hello Dash', sig1, 'mainnet')).toEqual({
      outcome: 'verified',
      valid: true,
      recoveredAddress: MAINNET_COMPRESSED_ADDR,
      message: VERIFY_MESSAGE_TEXT.verified,
    })

    expect(verifyMessage(TESTNET_COMPRESSED_ADDR, 'Hello Dash', sig1, 'testnet')).toEqual({
      outcome: 'verified',
      valid: true,
      recoveredAddress: TESTNET_COMPRESSED_ADDR,
      message: VERIFY_MESSAGE_TEXT.verified,
    })
  })

  it('supports uncompressed keys and header flags 27..30', () => {
    const sig = signMessageHash(TEST_PRIVKEY, 'uncompressed check', false)
    const raw = decodeBase64Strict(sig)!
    expect(raw[0]).toBeGreaterThanOrEqual(27)
    expect(raw[0]).toBeLessThanOrEqual(30)

    const recovered = recoverMessagePubkey(raw, 'uncompressed check')
    expect(recovered?.compressed).toBe(false)
    expect(recovered?.pubkey.length).toBe(65)

    expect(verifyMessage(MAINNET_UNCOMPRESSED_ADDR, 'uncompressed check', sig, 'mainnet')).toEqual({
      outcome: 'verified',
      valid: true,
      recoveredAddress: MAINNET_UNCOMPRESSED_ADDR,
      message: VERIFY_MESSAGE_TEXT.verified,
    })
    expect(verifyMessage(MAINNET_COMPRESSED_ADDR, 'uncompressed check', sig, 'mainnet').outcome).toBe('notSigned')
  })

  it('supports empty messages and preserves leading/trailing whitespace', () => {
    const emptySig = signMessageHash(TEST_PRIVKEY, '', true)
    expect(verifyMessage(MAINNET_COMPRESSED_ADDR, '', emptySig, 'mainnet').valid).toBe(true)

    const paddedMessage = '  hello\nworld  '
    const paddedSig = signMessageHash(TEST_PRIVKEY, paddedMessage, true)
    expect(verifyMessage(`  ${MAINNET_COMPRESSED_ADDR}  `, paddedMessage, `  ${paddedSig}  `, 'mainnet').valid).toBe(true)
    expect(verifyMessage(MAINNET_COMPRESSED_ADDR, paddedMessage.trim(), paddedSig, 'mainnet').outcome).toBe('notSigned')
  })

  it('rejects tampered message, tampered signature, wrong network, P2SH, and invalid inputs', () => {
    const sig = signMessageHash(TEST_PRIVKEY, 'original message', true)
    const raw = decodeBase64Strict(sig)!
    const tampered = Uint8Array.from(raw)
    tampered[40] ^= 0x01
    const tamperedSig = encodeBase64(tampered)

    const wrongMessage = verifyMessage(MAINNET_COMPRESSED_ADDR, 'tampered message', sig, 'mainnet')
    expect(wrongMessage.valid).toBe(false)
    expect(wrongMessage.outcome).toBe('notSigned')
    expect(wrongMessage.recoveredAddress).toBeTruthy()
    expect(wrongMessage.recoveredAddress).not.toBe(MAINNET_COMPRESSED_ADDR)
    expect(wrongMessage.message).toBe(VERIFY_MESSAGE_TEXT.notSigned)

    const wrongSig = verifyMessage(MAINNET_COMPRESSED_ADDR, 'original message', tamperedSig, 'mainnet')
    expect(wrongSig.valid).toBe(false)
    expect(['notSigned', 'pubkeyNotRecovered']).toContain(wrongSig.outcome)

    const wrongNet = verifyMessage(MAINNET_COMPRESSED_ADDR, 'original message', sig, 'testnet')
    expect(wrongNet.outcome).toBe('invalidAddress')
    expect(wrongNet.valid).toBe(false)

    const p2sh = verifyMessage(MAINNET_P2SH_ADDR, 'original message', sig, 'mainnet')
    expect(p2sh.outcome).toBe('addressNoKey')
    expect(p2sh.message).toBe(VERIFY_MESSAGE_TEXT.addressNoKey)

    const malformed = verifyMessage(MAINNET_COMPRESSED_ADDR, 'original message', 'not-valid-base64!', 'mainnet')
    expect(malformed.outcome).toBe('malformedSignature')
    expect(malformed.message).toBe(VERIFY_MESSAGE_TEXT.malformedSignature)

    const shortSig = verifyMessage(MAINNET_COMPRESSED_ADDR, 'original message', encodeBase64(new Uint8Array(64)), 'mainnet')
    expect(shortSig.outcome).toBe('pubkeyNotRecovered')
    expect(shortSig.message).toBe(VERIFY_MESSAGE_TEXT.pubkeyNotRecovered)

    expect(decodeDestination('not-an-address', 'mainnet')).toEqual({ kind: 'invalid' })
  })
})
