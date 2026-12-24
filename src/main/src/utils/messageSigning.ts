import {secp256k1} from '@noble/curves/secp256k1.js'
import {ripemd160} from '@noble/hashes/legacy.js'
import {sha256} from '@noble/hashes/sha2.js'
import {concatBytes} from '@noble/hashes/utils.js'
import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {ADDRESS_DECODED_LENGTH, ADDRESS_PREFIX} from '../constants/addresses'
import {
  BASE64_ALPHABET,
  COMPACT_HEADER_BASE,
  COMPACT_HEADER_COMPRESSED_FLAG,
  COMPACT_HEADER_FLAG_MASK,
  COMPACT_HEADER_RECOVERY_MASK,
  COMPACT_SIGNATURE_SIZE,
  MESSAGE_MAGIC,
  VERIFY_MESSAGE_TEXT,
} from '../constants/messageSigning'
import {DecodedDestination, RecoveredMessageKey, VerifyMessageResult} from '../types/MessageSigning'
import {Network} from '../types/Network'

const textEncoder = new TextEncoder()
const MAGIC_BYTES = textEncoder.encode(MESSAGE_MAGIC)

function toBytes(input: string | Uint8Array): Uint8Array {
  return typeof input === 'string' ? textEncoder.encode(input) : input
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function writeCompactSize(n: number): Uint8Array {
  if (n < 0xfd) {
    return Uint8Array.of(n)
  }
  if (n <= 0xffff) {
    const out = new Uint8Array(3)
    out[0] = 0xfd
    new DataView(out.buffer).setUint16(1, n, true)
    return out
  }
  if (n <= 0xffff_ffff) {
    const out = new Uint8Array(5)
    out[0] = 0xfe
    new DataView(out.buffer).setUint32(1, n, true)
    return out
  }
  const out = new Uint8Array(9)
  out[0] = 0xff
  new DataView(out.buffer).setBigUint64(1, BigInt(n), true)
  return out
}

export function sha256d(data: Uint8Array): Uint8Array {
  return sha256(sha256(data))
}

export function hash160(data: Uint8Array): Uint8Array {
  return ripemd160(sha256(data))
}

// Dash Core MessageHash: SHA256d(ser("DarkCoin Signed Message:\n") || ser(message)).
export function messageHash(message: string | Uint8Array): Uint8Array {
  const msgBytes = toBytes(message)
  return sha256d(concatBytes(
    writeCompactSize(MAGIC_BYTES.length),
    MAGIC_BYTES,
    writeCompactSize(msgBytes.length),
    msgBytes,
  ))
}

export function encodeP2pkhAddress(pubKeyHash: Uint8Array, network: Network): string {
  return Base58Check.encode(concatBytes(Uint8Array.of(ADDRESS_PREFIX[network].p2pkh), pubKeyHash))
}

export function decodeDestination(address: string, network: Network): DecodedDestination {
  let decoded: Uint8Array
  try {
    decoded = Base58Check.decode(address)
  } catch {
    return {kind: 'invalid'}
  }
  if (decoded.length !== ADDRESS_DECODED_LENGTH) {
    return {kind: 'invalid'}
  }
  const prefixes = ADDRESS_PREFIX[network]
  if (decoded[0] === prefixes.p2pkh) {
    return {kind: 'p2pkh', hash: decoded.subarray(1)}
  }
  if (decoded[0] === prefixes.p2sh) {
    return {kind: 'p2sh'}
  }
  return {kind: 'invalid'}
}

export function encodeBase64(data: Uint8Array): string {
  let out = ''
  for (let i = 0; i < data.length; i += 3) {
    const b0 = data[i]
    const b1 = i + 1 < data.length ? data[i + 1] : 0
    const b2 = i + 2 < data.length ? data[i + 2] : 0
    const n = (b0 << 16) | (b1 << 8) | b2
    const chunkLen = Math.min(3, data.length - i)
    for (let j = 0; j < 4; j++) {
      out += j <= chunkLen ? BASE64_ALPHABET[(n >> (18 - 6 * j)) & 63] : '='
    }
  }
  return out
}

// Mirrors Dash Core DecodeBase64: length multiple of 4, at most two trailing '=',
// strict alphabet, and zero leftover bits after the last full byte.
export function decodeBase64Strict(input: string): Uint8Array | null {
  if (input.length % 4 !== 0) return null
  let end = input.length
  for (let i = 0; i < 2; i++) {
    if (end > 0 && input[end - 1] === '=') end -= 1
  }
  const out: number[] = []
  let acc = 0
  let bits = 0
  for (let i = 0; i < end; i++) {
    const value = BASE64_ALPHABET.indexOf(input[i])
    if (value < 0) return null
    acc = (acc << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.push((acc >> bits) & 0xff)
      acc &= (1 << bits) - 1
    }
  }
  if (bits >= 6 || acc !== 0) return null
  return Uint8Array.from(out)
}

export function signMessageHash(privateKey: Uint8Array, message: string | Uint8Array, compressed = true): string {
  const digest = messageHash(message)
  const recovered = secp256k1.sign(digest, privateKey, {format: 'recovered', prehash: false, lowS: true})
  const compact = new Uint8Array(COMPACT_SIGNATURE_SIZE)
  compact[0] = COMPACT_HEADER_BASE + recovered[0] + (compressed ? COMPACT_HEADER_COMPRESSED_FLAG : 0)
  compact.set(recovered.subarray(1), 1)
  return encodeBase64(compact)
}

export function recoverMessagePubkey(sigBytes: Uint8Array, message: string | Uint8Array): RecoveredMessageKey | null {
  if (sigBytes.length !== COMPACT_SIGNATURE_SIZE) return null
  // Match Core's int masking: wrap (header - 27) into 0..7.
  const flags = (sigBytes[0] - COMPACT_HEADER_BASE) & COMPACT_HEADER_FLAG_MASK
  const recId = flags & COMPACT_HEADER_RECOVERY_MASK
  const compressed = (flags & COMPACT_HEADER_COMPRESSED_FLAG) !== 0
  const nobleRecovered = new Uint8Array(COMPACT_SIGNATURE_SIZE)
  nobleRecovered[0] = recId
  nobleRecovered.set(sigBytes.subarray(1), 1)
  try {
    const compressedPub = secp256k1.recoverPublicKey(nobleRecovered, messageHash(message), {prehash: false})
    const pubkey = compressed ? compressedPub : secp256k1.Point.fromBytes(compressedPub).toBytes(false)
    return {pubkey, compressed}
  } catch {
    return null
  }
}

export function verifyMessage(address: string, message: string, signature: string, network: Network): VerifyMessageResult {
  const trimmedAddress = address.trim()
  const dest = decodeDestination(trimmedAddress, network)
  if (dest.kind === 'invalid') {
    return {outcome: 'invalidAddress', valid: false, recoveredAddress: null, message: VERIFY_MESSAGE_TEXT.invalidAddress}
  }
  if (dest.kind === 'p2sh') {
    return {outcome: 'addressNoKey', valid: false, recoveredAddress: null, message: VERIFY_MESSAGE_TEXT.addressNoKey}
  }
  const sigBytes = decodeBase64Strict(signature.trim())
  if (sigBytes == null) {
    return {outcome: 'malformedSignature', valid: false, recoveredAddress: null, message: VERIFY_MESSAGE_TEXT.malformedSignature}
  }
  const recovered = recoverMessagePubkey(sigBytes, message)
  if (recovered == null) {
    return {outcome: 'pubkeyNotRecovered', valid: false, recoveredAddress: null, message: VERIFY_MESSAGE_TEXT.pubkeyNotRecovered}
  }
  const pubKeyHash = hash160(recovered.pubkey)
  const recoveredAddress = encodeP2pkhAddress(pubKeyHash, network)
  if (!bytesEqual(pubKeyHash, dest.hash)) {
    return {outcome: 'notSigned', valid: false, recoveredAddress, message: VERIFY_MESSAGE_TEXT.notSigned}
  }
  return {outcome: 'verified', valid: true, recoveredAddress, message: VERIFY_MESSAGE_TEXT.verified}
}
