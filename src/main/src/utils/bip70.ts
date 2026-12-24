import { createHash, verify as cryptoVerify, X509Certificate } from 'crypto'
import { rootCertificates } from 'tls'
import { createBase58check } from '@scure/base'
import { sha256 } from '@noble/hashes/sha2.js'
import { ADDRESS_DECODED_LENGTH, ADDRESS_PREFIX } from '../constants/addresses'
import {
  BIP70_DUST_RELAY_FEE_PER_KB,
  BIP70_MAX_CERTIFICATES,
  BIP70_MAX_CLOCK_AHEAD_SECS,
  BIP70_MAX_EXPIRY_AHEAD_SECS,
  BIP70_MAX_MEMO_CHARS,
  BIP70_MAX_MESSAGE_BYTES,
  BIP70_MAX_MONEY_DUFFS,
  BIP70_MAX_NAME_CHARS,
  BIP70_MAX_OUTPUTS,
} from '../constants/bip70'
import type { Network } from '../types/Network'
import type {
  Bip70Merchant,
  Bip70Output,
  Bip70PaymentAckMessage,
  Bip70PaymentDetailsMessage,
  Bip70PaymentMessage,
  Bip70PaymentRequestMessage,
  Bip70RawOutput,
  Bip70VerifyOptions,
  Bip70VerifyResult,
} from '../types/PaymentUri'

const base58check = createBase58check(sha256)
const FORMAT_CHAR_REGEX = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
const CONTROL_EXCEPT_NEWLINE_REGEX = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g
const CONTROL_REGEX = /[\u0000-\u001f\u007f-\u009f]/g

const SIGNATURE_FIELD_NUMBER = 5
const WIRE_VARINT = 0
const WIRE_64BIT = 1
const WIRE_LENGTH_DELIMITED = 2
const WIRE_32BIT = 5

const utf8Encoder = new TextEncoder()
const utf8Decoder = new TextDecoder('utf-8', { fatal: false })

function encodeVarint(value: bigint): Uint8Array {
  if (value < 0n) throw new Error('Negative varint is not supported')
  const bytes: number[] = []
  let v = value
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n))
    v >>= 7n
  }
  bytes.push(Number(v))
  return new Uint8Array(bytes)
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function writeFieldBytes(chunks: Uint8Array[], field: number, bytes: Uint8Array): void {
  chunks.push(encodeVarint(BigInt((field << 3) | WIRE_LENGTH_DELIMITED)))
  chunks.push(encodeVarint(BigInt(bytes.length)))
  chunks.push(bytes)
}

function writeFieldString(chunks: Uint8Array[], field: number, value: string): void {
  writeFieldBytes(chunks, field, utf8Encoder.encode(value))
}

function writeFieldVarint(chunks: Uint8Array[], field: number, value: bigint): void {
  chunks.push(encodeVarint(BigInt((field << 3) | WIRE_VARINT)))
  chunks.push(encodeVarint(value))
}

class ProtoReader {
  private pos = 0
  constructor(private readonly buf: Uint8Array) {}

  get hasMore(): boolean {
    return this.pos < this.buf.length
  }

  readVarint(): bigint {
    let result = 0n
    let shift = 0n
    while (this.pos < this.buf.length) {
      const byte = this.buf[this.pos++]
      result |= BigInt(byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return result
      shift += 7n
      if (shift > 70n) throw new Error('Protobuf varint overflow')
    }
    throw new Error('Unexpected end of protobuf varint')
  }

  readBytes(): Uint8Array {
    const len = Number(this.readVarint())
    if (!Number.isSafeInteger(len) || len < 0 || this.pos + len > this.buf.length) {
      throw new Error('Protobuf length out of bounds')
    }
    const slice = this.buf.slice(this.pos, this.pos + len)
    this.pos += len
    return slice
  }

  skipField(wireType: number): void {
    if (wireType === WIRE_VARINT) {
      this.readVarint()
    } else if (wireType === WIRE_64BIT) {
      if (this.pos + 8 > this.buf.length) throw new Error('Protobuf 64-bit truncated')
      this.pos += 8
    } else if (wireType === WIRE_LENGTH_DELIMITED) {
      const len = Number(this.readVarint())
      if (!Number.isSafeInteger(len) || len < 0 || this.pos + len > this.buf.length) {
        throw new Error('Protobuf skip out of bounds')
      }
      this.pos += len
    } else if (wireType === WIRE_32BIT) {
      if (this.pos + 4 > this.buf.length) throw new Error('Protobuf 32-bit truncated')
      this.pos += 4
    } else {
      throw new Error(`Unsupported protobuf wire type: ${wireType}`)
    }
  }
}

export function encodeOutput(output: Bip70RawOutput): Uint8Array {
  const chunks: Uint8Array[] = []
  if (output.amount !== null) writeFieldVarint(chunks, 1, output.amount)
  writeFieldBytes(chunks, 2, output.script)
  return concatBytes(chunks)
}

export function decodeOutput(raw: Uint8Array): Bip70RawOutput {
  const reader = new ProtoReader(raw)
  let amount: bigint | null = null
  let script: Uint8Array | null = null
  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_VARINT) {
      amount = reader.readVarint()
    } else if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      script = reader.readBytes()
    } else {
      reader.skipField(wire)
    }
  }
  if (script === null) throw new Error('Output missing required script field')
  return { amount, script }
}

export function encodePaymentDetails(details: Bip70PaymentDetailsMessage): Uint8Array {
  const chunks: Uint8Array[] = []
  if (details.network !== null) writeFieldString(chunks, 1, details.network)
  for (const out of details.outputs) {
    writeFieldBytes(chunks, 2, encodeOutput(out))
  }
  writeFieldVarint(chunks, 3, details.time)
  if (details.expires !== null) writeFieldVarint(chunks, 4, details.expires)
  if (details.memo !== null) writeFieldString(chunks, 5, details.memo)
  if (details.paymentUrl !== null) writeFieldString(chunks, 6, details.paymentUrl)
  if (details.merchantData !== null) writeFieldBytes(chunks, 7, details.merchantData)
  return concatBytes(chunks)
}

export function decodePaymentDetails(raw: Uint8Array): Bip70PaymentDetailsMessage {
  const reader = new ProtoReader(raw)
  let network: string | null = null
  const outputs: Bip70RawOutput[] = []
  let time: bigint | null = null
  let expires: bigint | null = null
  let memo: string | null = null
  let paymentUrl: string | null = null
  let merchantData: Uint8Array | null = null

  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_LENGTH_DELIMITED) {
      network = utf8Decoder.decode(reader.readBytes())
    } else if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      outputs.push(decodeOutput(reader.readBytes()))
    } else if (field === 3 && wire === WIRE_VARINT) {
      time = reader.readVarint()
    } else if (field === 4 && wire === WIRE_VARINT) {
      expires = reader.readVarint()
    } else if (field === 5 && wire === WIRE_LENGTH_DELIMITED) {
      memo = utf8Decoder.decode(reader.readBytes())
    } else if (field === 6 && wire === WIRE_LENGTH_DELIMITED) {
      paymentUrl = utf8Decoder.decode(reader.readBytes())
    } else if (field === 7 && wire === WIRE_LENGTH_DELIMITED) {
      merchantData = reader.readBytes()
    } else {
      reader.skipField(wire)
    }
  }
  if (time === null) throw new Error('PaymentDetails missing required time field')
  return { network, outputs, time, expires, memo, paymentUrl, merchantData }
}

export function encodePaymentRequest(req: Bip70PaymentRequestMessage): Uint8Array {
  const chunks: Uint8Array[] = []
  if (req.paymentDetailsVersion !== null) {
    writeFieldVarint(chunks, 1, BigInt(req.paymentDetailsVersion))
  }
  if (req.pkiType !== null) writeFieldString(chunks, 2, req.pkiType)
  if (req.pkiData !== null) writeFieldBytes(chunks, 3, req.pkiData)
  writeFieldBytes(chunks, 4, req.serializedPaymentDetails)
  if (req.signature !== null) writeFieldBytes(chunks, 5, req.signature)
  return concatBytes(chunks)
}

export function decodePaymentRequest(raw: Uint8Array): Bip70PaymentRequestMessage {
  const reader = new ProtoReader(raw)
  let paymentDetailsVersion: number | null = null
  let pkiType: string | null = null
  let pkiData: Uint8Array | null = null
  let serializedPaymentDetails: Uint8Array | null = null
  let signature: Uint8Array | null = null

  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_VARINT) {
      paymentDetailsVersion = Number(reader.readVarint())
    } else if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      pkiType = utf8Decoder.decode(reader.readBytes())
    } else if (field === 3 && wire === WIRE_LENGTH_DELIMITED) {
      pkiData = reader.readBytes()
    } else if (field === 4 && wire === WIRE_LENGTH_DELIMITED) {
      serializedPaymentDetails = reader.readBytes()
    } else if (field === 5 && wire === WIRE_LENGTH_DELIMITED) {
      signature = reader.readBytes()
    } else {
      reader.skipField(wire)
    }
  }
  if (serializedPaymentDetails === null) {
    throw new Error('PaymentRequest missing required serialized_payment_details')
  }
  return { paymentDetailsVersion, pkiType, pkiData, serializedPaymentDetails, signature }
}

export function encodeX509Certificates(certs: Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = []
  for (const cert of certs) {
    writeFieldBytes(chunks, 1, cert)
  }
  return concatBytes(chunks)
}

export function decodeX509Certificates(raw: Uint8Array): Uint8Array[] {
  const reader = new ProtoReader(raw)
  const certs: Uint8Array[] = []
  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_LENGTH_DELIMITED) {
      certs.push(reader.readBytes())
    } else {
      reader.skipField(wire)
    }
  }
  return certs
}

export function encodePayment(payment: Bip70PaymentMessage): Uint8Array {
  const chunks: Uint8Array[] = []
  if (payment.merchantData !== null) writeFieldBytes(chunks, 1, payment.merchantData)
  for (const tx of payment.transactions) {
    writeFieldBytes(chunks, 2, tx)
  }
  for (const out of payment.refundTo) {
    writeFieldBytes(chunks, 3, encodeOutput(out))
  }
  if (payment.memo !== null) writeFieldString(chunks, 4, payment.memo)
  return concatBytes(chunks)
}

export function decodePayment(raw: Uint8Array): Bip70PaymentMessage {
  const reader = new ProtoReader(raw)
  let merchantData: Uint8Array | null = null
  const transactions: Uint8Array[] = []
  const refundTo: Bip70RawOutput[] = []
  let memo: string | null = null

  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_LENGTH_DELIMITED) {
      merchantData = reader.readBytes()
    } else if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      transactions.push(reader.readBytes())
    } else if (field === 3 && wire === WIRE_LENGTH_DELIMITED) {
      refundTo.push(decodeOutput(reader.readBytes()))
    } else if (field === 4 && wire === WIRE_LENGTH_DELIMITED) {
      memo = utf8Decoder.decode(reader.readBytes())
    } else {
      reader.skipField(wire)
    }
  }
  return { merchantData, transactions, refundTo, memo }
}

export function encodePaymentAck(ack: Bip70PaymentAckMessage): Uint8Array {
  const chunks: Uint8Array[] = []
  writeFieldBytes(chunks, 1, encodePayment(ack.payment))
  if (ack.memo !== null) writeFieldString(chunks, 2, ack.memo)
  return concatBytes(chunks)
}

export function decodePaymentAck(raw: Uint8Array): Bip70PaymentAckMessage {
  const reader = new ProtoReader(raw)
  let payment: Bip70PaymentMessage | null = null
  let memo: string | null = null

  while (reader.hasMore) {
    const key = Number(reader.readVarint())
    const field = key >> 3
    const wire = key & 7
    if (field === 1 && wire === WIRE_LENGTH_DELIMITED) {
      payment = decodePayment(reader.readBytes())
    } else if (field === 2 && wire === WIRE_LENGTH_DELIMITED) {
      memo = utf8Decoder.decode(reader.readBytes())
    } else {
      reader.skipField(wire)
    }
  }
  if (payment === null) throw new Error('PaymentACK missing required payment field')
  return { payment, memo }
}

// Rewrites raw PaymentRequest bytes so every field 5 (signature) becomes empty bytes,
// keeping the merchant's field order and any unknown fields intact.
export function stripSignatureField(raw: Uint8Array): Uint8Array {
  const out: Uint8Array[] = []
  let pos = 0
  const readVarintAt = (): bigint => {
    let result = 0n
    let shift = 0n
    while (pos < raw.length) {
      const b = raw[pos++]
      result |= BigInt(b & 0x7f) << shift
      if ((b & 0x80) === 0) return result
      shift += 7n
      if (shift > 70n) throw new Error('Protobuf varint overflow')
    }
    throw new Error('Unexpected end of protobuf varint')
  }

  while (pos < raw.length) {
    const start = pos
    const key = Number(readVarintAt())
    const field = key >> 3
    const wire = key & 7
    if (wire === WIRE_VARINT) {
      readVarintAt()
    } else if (wire === WIRE_64BIT) {
      if (pos + 8 > raw.length) throw new Error('Truncated 64-bit field')
      pos += 8
    } else if (wire === WIRE_LENGTH_DELIMITED) {
      const len = Number(readVarintAt())
      if (!Number.isSafeInteger(len) || len < 0 || pos + len > raw.length) {
        throw new Error('Truncated length-delimited field')
      }
      pos += len
    } else if (wire === WIRE_32BIT) {
      if (pos + 4 > raw.length) throw new Error('Truncated 32-bit field')
      pos += 4
    } else {
      throw new Error(`Unsupported wire type: ${wire}`)
    }

    if (field === SIGNATURE_FIELD_NUMBER) {
      if (wire !== WIRE_LENGTH_DELIMITED) throw new Error('Signature field is not length-delimited')
      out.push(new Uint8Array([(SIGNATURE_FIELD_NUMBER << 3) | WIRE_LENGTH_DELIMITED, 0]))
    } else {
      out.push(raw.slice(start, pos))
    }
  }
  return concatBytes(out)
}

export function cleanBip70Text(value: string, maxChars: number = BIP70_MAX_MEMO_CHARS): string | null {
  const cleaned = value
    .replace(CONTROL_EXCEPT_NEWLINE_REGEX, '')
    .replace(FORMAT_CHAR_REGEX, '')
    .slice(0, maxChars)
    .trim()
  return cleaned.length > 0 ? cleaned : null
}

function cleanCertName(value: string): string | null {
  const cleaned = value
    .replace(CONTROL_REGEX, '')
    .replace(FORMAT_CHAR_REGEX, '')
    .slice(0, BIP70_MAX_NAME_CHARS)
    .trim()
  return cleaned.length > 0 ? cleaned : null
}

function extractSubjectField(subject: string, key: 'O' | 'CN'): string | null {
  const lines = subject.split('\n')
  for (const line of lines) {
    const eq = line.indexOf('=')
    if (eq === -1) continue
    if (line.slice(0, eq).trim() === key) {
      const value = cleanCertName(line.slice(eq + 1))
      if (value) return value
    }
  }
  return null
}

export function scriptPubKeyToAddress(script: Uint8Array, network: Network): string | null {
  const prefixes = ADDRESS_PREFIX[network]
  // P2PKH: OP_DUP OP_HASH160 <20> OP_EQUALVERIFY OP_CHECKSIG
  if (
    script.length === 25 &&
    script[0] === 0x76 &&
    script[1] === 0xa9 &&
    script[2] === 0x14 &&
    script[23] === 0x88 &&
    script[24] === 0xac
  ) {
    const payload = new Uint8Array(ADDRESS_DECODED_LENGTH)
    payload[0] = prefixes.p2pkh
    payload.set(script.slice(3, 23), 1)
    return base58check.encode(payload)
  }
  // P2SH: OP_HASH160 <20> OP_EQUAL
  if (script.length === 23 && script[0] === 0xa9 && script[1] === 0x14 && script[22] === 0x87) {
    const payload = new Uint8Array(ADDRESS_DECODED_LENGTH)
    payload[0] = prefixes.p2sh
    payload.set(script.slice(2, 22), 1)
    return base58check.encode(payload)
  }
  return null
}

export function addressToScriptPubKey(address: string, network: Network): Uint8Array | null {
  let decoded: Uint8Array
  try {
    decoded = base58check.decode(address)
  } catch {
    return null
  }
  if (decoded.length !== ADDRESS_DECODED_LENGTH) return null
  const prefixes = ADDRESS_PREFIX[network]
  const hash = decoded.slice(1)
  if (decoded[0] === prefixes.p2pkh) {
    const script = new Uint8Array(25)
    script[0] = 0x76
    script[1] = 0xa9
    script[2] = 0x14
    script.set(hash, 3)
    script[23] = 0x88
    script[24] = 0xac
    return script
  }
  if (decoded[0] === prefixes.p2sh) {
    const script = new Uint8Array(23)
    script[0] = 0xa9
    script[1] = 0x14
    script.set(hash, 2)
    script[22] = 0x87
    return script
  }
  return null
}

export function bip70DustThreshold(scriptLen: number): bigint {
  const varint = scriptLen < 0xfd ? 1n : 3n
  return (BIP70_DUST_RELAY_FEE_PER_KB * (8n + varint + BigInt(scriptLen) + 148n)) / 1000n
}

export function bip70NetworkName(network: Network): 'main' | 'test' {
  return network === 'mainnet' ? 'main' : 'test'
}

export function checkBip70Url(raw: string, allowHttpLoopback = false): URL | null {
  let parsed: URL
  try {
    parsed = new URL(raw.trim())
  } catch {
    return null
  }
  if (!parsed.hostname || parsed.username || parsed.password) return null
  if (parsed.protocol === 'https:') return parsed
  if (allowHttpLoopback && parsed.protocol === 'http:') {
    const h = parsed.hostname
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]') {
      return parsed
    }
  }
  return null
}

function verifyCertChain(
  certs: X509Certificate[],
  roots: X509Certificate[],
  nowSecs: number,
): { ok: true } | { ok: false; expired?: boolean; detail: string } {
  const nowMs = nowSecs * 1000
  const leaf = certs[0]
  if (nowMs < leaf.validFromDate.getTime() || nowMs > leaf.validToDate.getTime()) {
    return { ok: false, expired: true, detail: 'Merchant certificate is expired or not yet valid' }
  }

  let current = leaf
  const pool = [...certs.slice(1)]
  const visited = new Set<string>([leaf.fingerprint256])

  for (let depth = 0; depth < BIP70_MAX_CERTIFICATES; depth++) {
    for (const root of roots) {
      if (nowMs < root.validFromDate.getTime() || nowMs > root.validToDate.getTime()) continue
      if (current.checkIssued(root) && current.verify(root.publicKey)) {
        return { ok: true }
      }
      if (current.fingerprint256 === root.fingerprint256) {
        return { ok: true }
      }
    }

    const nextIdx = pool.findIndex(
      (candidate) =>
        !visited.has(candidate.fingerprint256) &&
        candidate.ca &&
        current.checkIssued(candidate) &&
        current.verify(candidate.publicKey),
    )
    if (nextIdx === -1) break
    const next = pool[nextIdx]
    if (nowMs < next.validFromDate.getTime() || nowMs > next.validToDate.getTime()) {
      return { ok: false, expired: true, detail: 'Intermediate certificate is expired or not yet valid' }
    }
    visited.add(next.fingerprint256)
    current = next
  }

  return { ok: false, expired: false, detail: 'Certificate does not chain to a trusted root' }
}

function verifyX509Request(
  pkiType: string,
  pkiData: Uint8Array,
  signedBytes: Uint8Array,
  signature: Uint8Array,
  nowSecs: number,
  trustedRootsPem?: string[],
): { ok: true; name: string } | { ok: false; reason: 'unsupportedSignature' | 'badSignature' | 'untrustedCertificate'; expired?: boolean; detail: string } {
  const hashAlg = pkiType === 'x509+sha256' ? 'sha256' : pkiType === 'x509+sha1' ? 'sha1' : null
  if (hashAlg === null) {
    return { ok: false, reason: 'unsupportedSignature', detail: `Unsupported PKI type: ${pkiType}` }
  }

  let derCerts: Uint8Array[]
  try {
    derCerts = decodeX509Certificates(pkiData)
  } catch {
    return { ok: false, reason: 'untrustedCertificate', detail: 'Malformed certificate list' }
  }
  if (derCerts.length === 0 || derCerts.length > BIP70_MAX_CERTIFICATES) {
    return { ok: false, reason: 'untrustedCertificate', detail: 'Missing or excessive certificates' }
  }

  let certs: X509Certificate[]
  try {
    certs = derCerts.map((der) => new X509Certificate(Buffer.from(der)))
  } catch {
    return { ok: false, reason: 'untrustedCertificate', detail: 'Invalid X.509 certificate' }
  }

  if (signature.length === 0) {
    return { ok: false, reason: 'badSignature', detail: 'Empty signature' }
  }

  let sigValid = false
  try {
    sigValid = cryptoVerify(hashAlg, signedBytes, certs[0].publicKey, signature)
  } catch {
    sigValid = false
  }
  if (!sigValid) {
    return { ok: false, reason: 'badSignature', detail: 'Signature verification failed' }
  }

  const rootPems = trustedRootsPem ?? [...rootCertificates]
  const roots: X509Certificate[] = []
  for (const pem of rootPems) {
    try {
      roots.push(new X509Certificate(pem))
    } catch {
      // Ignore unparseable root entry.
    }
  }

  const chainResult = verifyCertChain(certs, roots, nowSecs)
  if (!chainResult.ok) {
    return {
      ok: false,
      reason: 'untrustedCertificate',
      expired: chainResult.expired,
      detail: chainResult.detail,
    }
  }

  const name =
    extractSubjectField(certs[0].subject, 'O') ?? extractSubjectField(certs[0].subject, 'CN')
  if (!name) {
    return { ok: false, reason: 'untrustedCertificate', detail: 'Certificate has no organization or common name' }
  }

  return { ok: true, name }
}

export function verifyBip70Request(
  raw: Uint8Array,
  network: Network,
  nowSecs: number,
  options: Bip70VerifyOptions = {},
): Bip70VerifyResult {
  if (raw.length > BIP70_MAX_MESSAGE_BYTES) {
    return { ok: false, reason: 'tooLarge', detail: 'Payment request exceeds 50,000 bytes' }
  }

  let request: Bip70PaymentRequestMessage
  let details: Bip70PaymentDetailsMessage
  try {
    request = decodePaymentRequest(raw)
    if ((request.paymentDetailsVersion ?? 1) !== 1) {
      return { ok: false, reason: 'malformed', detail: 'Unsupported payment details version' }
    }
    if (request.serializedPaymentDetails.length > BIP70_MAX_MESSAGE_BYTES) {
      return { ok: false, reason: 'tooLarge', detail: 'Payment details exceed 50,000 bytes' }
    }
    details = decodePaymentDetails(request.serializedPaymentDetails)
  } catch (err) {
    return {
      ok: false,
      reason: 'malformed',
      detail: err instanceof Error ? err.message : 'Malformed payment request',
    }
  }

  if (details.time === 0n || details.outputs.length === 0) {
    return { ok: false, reason: 'malformed', detail: 'Missing time or outputs' }
  }
  if (details.outputs.length > BIP70_MAX_OUTPUTS) {
    return { ok: false, reason: 'tooLarge', detail: 'Too many outputs' }
  }

  const pkiType = request.pkiType ?? 'none'
  let merchant: Bip70Merchant
  if (pkiType === 'none') {
    merchant = { kind: 'unverified' }
  } else if (pkiType === 'x509+sha256' || pkiType === 'x509+sha1') {
    let signedBytes: Uint8Array
    try {
      signedBytes = stripSignatureField(raw)
    } catch {
      return { ok: false, reason: 'malformed', detail: 'Could not read signed request bytes' }
    }
    const verified = verifyX509Request(
      pkiType,
      request.pkiData ?? new Uint8Array(),
      signedBytes,
      request.signature ?? new Uint8Array(),
      nowSecs,
      options.trustedRootsPem,
    )
    if (!verified.ok) {
      return { ok: false, reason: verified.reason, expired: verified.expired, detail: verified.detail }
    }
    merchant = { kind: 'verified', name: verified.name }
  } else {
    return { ok: false, reason: 'unsupportedSignature', detail: `Unsupported signature type: ${pkiType}` }
  }

  const requestedNetwork = details.network ?? 'main'
  if (requestedNetwork !== bip70NetworkName(network)) {
    return {
      ok: false,
      reason: 'wrongNetwork',
      detail: cleanBip70Text(requestedNetwork, 32) ?? requestedNetwork,
    }
  }

  const time = Number(details.time)
  const expiresAt = details.expires !== null && details.expires !== 0n ? Number(details.expires) : null
  if (
    !Number.isSafeInteger(time) ||
    time > nowSecs + BIP70_MAX_CLOCK_AHEAD_SECS ||
    (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= time || expiresAt > nowSecs + BIP70_MAX_EXPIRY_AHEAD_SECS))
  ) {
    return { ok: false, reason: 'malformed', detail: 'Invalid request timestamp or expiry' }
  }
  if (expiresAt !== null && nowSecs >= expiresAt) {
    return { ok: false, reason: 'expired', detail: 'Payment request has expired' }
  }

  const outputs: Bip70Output[] = []
  const seenAddresses = new Set<string>()
  let totalDuffs = 0n

  for (const out of details.outputs) {
    const address = scriptPubKeyToAddress(out.script, network)
    if (address === null || seenAddresses.has(address)) {
      return { ok: false, reason: 'unsupportedOutput', detail: 'Unsupported or duplicate output script' }
    }
    const amountDuffs = out.amount ?? 0n
    if (amountDuffs < bip70DustThreshold(out.script.length) || amountDuffs > BIP70_MAX_MONEY_DUFFS) {
      return { ok: false, reason: 'invalidAmount', detail: 'Output amount is zero, dust, or out of range' }
    }
    totalDuffs += amountDuffs
    if (totalDuffs > BIP70_MAX_MONEY_DUFFS) {
      return { ok: false, reason: 'invalidAmount', detail: 'Total output amount exceeds max supply' }
    }
    seenAddresses.add(address)
    outputs.push({ address, amountDuffs })
  }

  let paymentUrl: string | null = null
  if (details.paymentUrl && details.paymentUrl.trim().length > 0) {
    const checked = checkBip70Url(details.paymentUrl, options.allowHttpLoopback)
    if (checked === null) {
      return { ok: false, reason: 'insecureUrl', detail: 'Payment URL must use HTTPS' }
    }
    paymentUrl = checked.toString()
  }

  return {
    ok: true,
    request: {
      merchant,
      memo: details.memo ? cleanBip70Text(details.memo, BIP70_MAX_MEMO_CHARS) : null,
      outputs,
      totalDuffs,
      time,
      expiresAt,
      paymentUrl,
      merchantData: details.merchantData,
    },
  }
}

export function computeBip70OrderKey(params: {
  url: string
  merchantData: Uint8Array | null
  outputs: Bip70Output[]
  network: Network
}): string {
  const hash = createHash('sha256')
  const write = (bytes: Uint8Array): void => {
    const lenBuf = Buffer.alloc(8)
    lenBuf.writeBigUInt64BE(BigInt(bytes.length))
    hash.update(lenBuf)
    hash.update(bytes)
  }
  const urlNoFragment = params.url.split('#')[0]
  write(utf8Encoder.encode('dw-bip70-order-v1'))
  write(utf8Encoder.encode(urlNoFragment))
  if (params.merchantData && params.merchantData.length > 0) {
    write(utf8Encoder.encode('merchant-data'))
    write(params.merchantData)
  } else {
    write(utf8Encoder.encode('outputs'))
    const sorted = params.outputs
      .map((o) => ({
        script: addressToScriptPubKey(o.address, params.network) ?? new Uint8Array(),
        amount: o.amountDuffs,
      }))
      .sort((a, b) => Buffer.compare(Buffer.from(a.script), Buffer.from(b.script)))
    for (const out of sorted) {
      write(out.script)
      const amtBuf = Buffer.alloc(8)
      amtBuf.writeBigUInt64BE(out.amount)
      write(amtBuf)
    }
  }
  return hash.digest('hex')
}

export function buildBip70PaymentMessage(params: {
  merchantData: Uint8Array | null
  transaction: Uint8Array
  refundAddress: string | null
  refundAmountDuffs: bigint
  network: Network
}): Uint8Array {
  const refundTo: Bip70RawOutput[] = []
  if (params.refundAddress) {
    const script = addressToScriptPubKey(params.refundAddress, params.network)
    if (script) {
      refundTo.push({ amount: params.refundAmountDuffs, script })
    }
  }
  return encodePayment({
    merchantData: params.merchantData,
    transactions: [params.transaction],
    refundTo,
    memo: null,
  })
}

export function parseBip70Ack(raw: Uint8Array): string | null {
  if (raw.length > BIP70_MAX_MESSAGE_BYTES) return null
  try {
    const ack = decodePaymentAck(raw)
    return ack.memo ? cleanBip70Text(ack.memo, BIP70_MAX_MEMO_CHARS) : null
  } catch {
    return null
  }
}
