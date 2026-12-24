import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, concatBytes } from '@noble/hashes/utils.js'
import { Base58Check } from 'dash-core-sdk/src/base58check.js'
import {
  TREZOR_ASSET_UNLOCK_QUORUM_INFO_SIZE,
  TREZOR_CAPABILITY_BITCOIN_LIKE,
  TREZOR_CHUNK_DATA_SIZE,
  TREZOR_COIN_CONFIG,
  TREZOR_DASH_DRKP_VERSION,
  TREZOR_HARDENED,
  TREZOR_MAX_INPUTS,
  TREZOR_MAX_MESSAGE_BYTES,
  TREZOR_MAX_OUTPUTS,
  TREZOR_MESSAGE_MAX_BYTES,
  TREZOR_PACKET_SIZE,
  TREZOR_PASSPHRASE_MAX_BYTES,
  TREZOR_PIN_MAX_LENGTH,
  TREZOR_PIN_MIN_LENGTH,
  TREZOR_STANDARD_TPUB_VERSION,
  TREZOR_STANDARD_XPUB_VERSION,
  TREZOR_TX_REQ,
  TREZOR_XPUB_MAX_LENGTH,
} from '../constants/trezor'
import { SIGHASH_ALL } from '../constants/psbt'
import type { Network } from '../types/Network'
import type { Psbt } from '../types/Psbt'
import type {
  HardwareDeviceType,
  TrezorAddress,
  TrezorBinaryOutput,
  TrezorErrorCode,
  TrezorFailure,
  TrezorFeatures,
  TrezorGetAddress,
  TrezorGetPublicKey,
  TrezorMessageSignature,
  TrezorPreviousTxStream,
  TrezorPublicKey,
  TrezorSignMessage,
  TrezorSignTx,
  TrezorSignTxPlan,
  TrezorTxAckBody,
  TrezorTxDetails,
  TrezorTxInput,
  TrezorTxOutput,
  TrezorTxRequest,
  TrezorTxSerialized,
} from '../types/Trezor'
import { hash160 } from './messageSigning'
import {
  extractP2pkhHash,
  extractP2shHash,
  finalizePsbt,
  legacySighash,
  parseRawTx,
  scriptToAddress,
  spentOutputOf,
} from './psbt'

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export class TrezorError extends Error {
  readonly code: TrezorErrorCode

  constructor(code: TrezorErrorCode, message?: string) {
    super(message ?? defaultTrezorErrorMessage(code))
    this.name = 'TrezorError'
    this.code = code
  }
}

export function defaultTrezorErrorMessage(code: TrezorErrorCode): string {
  switch (code) {
    case 'missing':
      return 'Connect a Trezor Model One or Model T and try again.'
    case 'multiple':
      return 'Connect only one Trezor at a time.'
    case 'busy':
      return 'Another hardware operation is in progress.'
    case 'usb':
      return 'Cannot open the Trezor. Close other wallet apps and check USB permissions.'
    case 'transport':
      return 'The Trezor disconnected or timed out. Reconnect it and try again.'
    case 'firmware':
      return 'Check the firmware on your Trezor in Trezor Suite.'
    case 'model':
      return 'Dash requires a Trezor Model One or Model T.'
    case 'version':
      return 'Use Model One firmware 1.12.1–1.15.x or Model T firmware 2.9–2.13.'
    case 'backup':
      return 'Finish backing up your Trezor on the device before connecting.'
    case 'safety':
      return 'Set safety checks to Strict on your Trezor.'
    case 'universal':
      return 'Dash requires universal firmware, not Bitcoin-only firmware.'
    case 'not_ready':
      return 'Finish setup or recovery in Trezor Suite, then close it and reconnect.'
    case 'wrong_pin':
      return 'Incorrect PIN. Your Trezor increases the wait after each failed attempt.'
    case 'pin_timeout':
      return 'The Trezor did not finish checking the PIN within the 15-minute session.'
    case 'passphrase_mismatch':
      return 'The hidden wallet passphrases did not match. Nothing was sent.'
    case 'invalid_input':
      return 'Check the PIN positions or hidden wallet passphrase and try again.'
    case 'refused':
      return 'The Trezor declined the request. Check the device and Dash support.'
    case 'cancelled':
      return 'Trezor request cancelled.'
    case 'protocol':
      return 'The Trezor response could not be verified.'
    case 'mismatch':
      return 'The device account does not match. Check your Trezor and hidden wallet.'
    case 'unsupported':
      return 'Only Dash and Dash Testnet account 1, standard addresses, and unsigned Core payments are supported.'
  }
}

// ---------------------------------------------------------------------------
// Minimal zero-dependency protobuf codec (matches dw-hw/src/proto.rs)
// ---------------------------------------------------------------------------

function encodeVarint(value: number | bigint): Uint8Array {
  let v = typeof value === 'bigint' ? BigInt.asUintN(64, value) : BigInt(value >>> 0)
  const out: number[] = []
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n))
    v >>= 7n
  }
  out.push(Number(v))
  return Uint8Array.from(out)
}

function encodeTag(fieldNumber: number, wireType: number): Uint8Array {
  return encodeVarint((fieldNumber << 3) | wireType)
}

function encodeVarintField(fieldNumber: number, value: number | bigint): Uint8Array {
  return concatBytes(encodeTag(fieldNumber, 0), encodeVarint(value))
}

function encodeBoolField(fieldNumber: number, value: boolean): Uint8Array {
  return encodeVarintField(fieldNumber, value ? 1 : 0)
}

function encodeBytesField(fieldNumber: number, value: Uint8Array): Uint8Array {
  return concatBytes(encodeTag(fieldNumber, 2), encodeVarint(value.length), value)
}

function encodeStringField(fieldNumber: number, value: string): Uint8Array {
  return encodeBytesField(fieldNumber, textEncoder.encode(value))
}

function encodeMessageField(fieldNumber: number, body: Uint8Array): Uint8Array {
  return encodeBytesField(fieldNumber, body)
}

class ProtoReader {
  private offset = 0

  constructor(private readonly data: Uint8Array) {}

  get done(): boolean {
    return this.offset >= this.data.length
  }

  readVarintBigInt(): bigint {
    let result = 0n
    let shift = 0n
    for (let i = 0; i < 10; i++) {
      if (this.offset >= this.data.length) {
        throw new TrezorError('protocol', 'Truncated protobuf varint')
      }
      const byte = this.data[this.offset++]
      result |= BigInt(byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return result
      shift += 7n
    }
    throw new TrezorError('protocol', 'Protobuf varint overflow')
  }

  readU32(): number {
    return Number(this.readVarintBigInt() & 0xffff_ffffn)
  }

  readBool(): boolean {
    return this.readVarintBigInt() !== 0n
  }

  readBytes(): Uint8Array {
    const len = this.readU32()
    if (this.offset + len > this.data.length) {
      throw new TrezorError('protocol', 'Truncated protobuf bytes')
    }
    const slice = this.data.slice(this.offset, this.offset + len)
    this.offset += len
    return slice
  }

  readString(): string {
    return textDecoder.decode(this.readBytes())
  }

  readTag(): { fieldNumber: number; wireType: number } {
    const tag = this.readU32()
    return { fieldNumber: tag >>> 3, wireType: tag & 0x07 }
  }

  skipField(wireType: number): void {
    switch (wireType) {
      case 0:
        this.readVarintBigInt()
        return
      case 1:
        if (this.offset + 8 > this.data.length) throw new TrezorError('protocol', 'Truncated fixed64')
        this.offset += 8
        return
      case 2:
        this.readBytes()
        return
      case 5:
        if (this.offset + 4 > this.data.length) throw new TrezorError('protocol', 'Truncated fixed32')
        this.offset += 4
        return
      default:
        throw new TrezorError('protocol', `Unsupported protobuf wire type: ${wireType}`)
    }
  }
}

export function encodeInitialize(sessionId?: Uint8Array | null): Uint8Array {
  if (sessionId == null || sessionId.length === 0) return new Uint8Array(0)
  return encodeBytesField(1, sessionId)
}

export function decodeFeatures(bytes: Uint8Array): TrezorFeatures {
  const r = new ProtoReader(bytes)
  const features: TrezorFeatures = {
    vendor: null,
    majorVersion: 0,
    minorVersion: 0,
    patchVersion: 0,
    bootloaderMode: false,
    pinProtection: false,
    passphraseProtection: false,
    initialized: false,
    unlocked: false,
    backupAvailability: null,
    model: null,
    fwVendor: null,
    unfinishedBackup: null,
    noBackup: null,
    recoveryStatus: 0,
    capabilities: [],
    sessionId: null,
    safetyChecks: null,
    internalModel: null,
    firmwareCorrupted: false,
  }
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 2) features.vendor = r.readString()
    else if (fieldNumber === 2 && wireType === 0) features.majorVersion = r.readU32()
    else if (fieldNumber === 3 && wireType === 0) features.minorVersion = r.readU32()
    else if (fieldNumber === 4 && wireType === 0) features.patchVersion = r.readU32()
    else if (fieldNumber === 5 && wireType === 0) features.bootloaderMode = r.readBool()
    else if (fieldNumber === 7 && wireType === 0) features.pinProtection = r.readBool()
    else if (fieldNumber === 8 && wireType === 0) features.passphraseProtection = r.readBool()
    else if (fieldNumber === 12 && wireType === 0) features.initialized = r.readBool()
    else if (fieldNumber === 16 && wireType === 0) features.unlocked = r.readBool()
    else if (fieldNumber === 19 && wireType === 0) features.backupAvailability = r.readU32()
    else if (fieldNumber === 21 && wireType === 2) features.model = r.readString()
    else if (fieldNumber === 25 && wireType === 2) features.fwVendor = r.readString()
    else if (fieldNumber === 27 && wireType === 0) features.unfinishedBackup = r.readBool()
    else if (fieldNumber === 28 && wireType === 0) features.noBackup = r.readBool()
    else if (fieldNumber === 29 && wireType === 0) features.recoveryStatus = r.readU32()
    else if (fieldNumber === 30 && wireType === 0) features.capabilities.push(r.readU32())
    else if (fieldNumber === 30 && wireType === 2) {
      const packed = new ProtoReader(r.readBytes())
      while (!packed.done) features.capabilities.push(packed.readU32())
    }
    else if (fieldNumber === 35 && wireType === 2) features.sessionId = r.readBytes()
    else if (fieldNumber === 37 && wireType === 0) features.safetyChecks = r.readU32()
    else if (fieldNumber === 44 && wireType === 2) features.internalModel = r.readString()
    else if (fieldNumber === 56 && wireType === 0) features.firmwareCorrupted = r.readBool()
    else r.skipField(wireType)
  }
  return features
}

export function decodeFailure(bytes: Uint8Array): TrezorFailure {
  const r = new ProtoReader(bytes)
  let code: number | null = null
  let message: string | null = null
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 0) code = r.readU32()
    else if (fieldNumber === 2 && wireType === 2) message = r.readString()
    else r.skipField(wireType)
  }
  return { code, message }
}

export function decodePinMatrixRequest(bytes: Uint8Array): { kind: number | null } {
  const r = new ProtoReader(bytes)
  let kind: number | null = null
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 0) kind = r.readU32()
    else r.skipField(wireType)
  }
  return { kind }
}

export function encodePinMatrixAck(pin: string): Uint8Array {
  return encodeStringField(1, pin)
}

export function encodePassphraseAck(params: { passphrase?: string; onDevice?: boolean }): Uint8Array {
  if (params.onDevice) {
    return encodeBoolField(3, true)
  }
  return encodeStringField(1, params.passphrase ?? '')
}

export function encodeGetPublicKey(req: TrezorGetPublicKey): Uint8Array {
  const parts: Uint8Array[] = req.addressN.map(n => encodeVarintField(1, n))
  parts.push(encodeStringField(4, req.coinName))
  parts.push(encodeBoolField(6, req.ignoreXpubMagic))
  return concatBytes(...parts)
}

export function decodePublicKey(bytes: Uint8Array): TrezorPublicKey {
  const r = new ProtoReader(bytes)
  let xpub = ''
  let rootFingerprint: number | null = null
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 2 && wireType === 2) xpub = r.readString()
    else if (fieldNumber === 3 && wireType === 0) rootFingerprint = r.readU32()
    else r.skipField(wireType)
  }
  return { xpub, rootFingerprint }
}

export function encodeGetAddress(req: TrezorGetAddress): Uint8Array {
  const parts: Uint8Array[] = req.addressN.map(n => encodeVarintField(1, n))
  parts.push(encodeStringField(2, req.coinName))
  parts.push(encodeBoolField(3, req.showDisplay))
  return concatBytes(...parts)
}

export function decodeAddress(bytes: Uint8Array): TrezorAddress {
  const r = new ProtoReader(bytes)
  let address = ''
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 2) address = r.readString()
    else r.skipField(wireType)
  }
  return { address }
}

export function encodeSignMessage(req: TrezorSignMessage): Uint8Array {
  const parts: Uint8Array[] = req.addressN.map(n => encodeVarintField(1, n))
  parts.push(encodeBytesField(2, req.message))
  parts.push(encodeStringField(3, req.coinName))
  return concatBytes(...parts)
}

export function decodeMessageSignature(bytes: Uint8Array): TrezorMessageSignature {
  const r = new ProtoReader(bytes)
  let address = ''
  let signature: Uint8Array = new Uint8Array(0)
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 2) address = r.readString()
    else if (fieldNumber === 2 && wireType === 2) signature = r.readBytes()
    else r.skipField(wireType)
  }
  return { address, signature }
}

export function encodeSignTx(req: TrezorSignTx): Uint8Array {
  return concatBytes(
    encodeVarintField(1, req.outputsCount),
    encodeVarintField(2, req.inputsCount),
    encodeStringField(3, req.coinName),
    encodeVarintField(4, req.version),
    encodeVarintField(5, req.lockTime),
  )
}

function decodeTxDetails(bytes: Uint8Array): TrezorTxDetails {
  const r = new ProtoReader(bytes)
  const details: TrezorTxDetails = {
    requestIndex: null,
    txHash: null,
    extraDataLen: null,
    extraDataOffset: null,
  }
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 0) details.requestIndex = r.readU32()
    else if (fieldNumber === 2 && wireType === 2) details.txHash = r.readBytes()
    else if (fieldNumber === 3 && wireType === 0) details.extraDataLen = r.readU32()
    else if (fieldNumber === 4 && wireType === 0) details.extraDataOffset = r.readU32()
    else r.skipField(wireType)
  }
  return details
}

function decodeTxSerialized(bytes: Uint8Array): TrezorTxSerialized {
  const r = new ProtoReader(bytes)
  const serialized: TrezorTxSerialized = {
    signatureIndex: null,
    signature: null,
    serializedTx: null,
  }
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 0) serialized.signatureIndex = r.readU32()
    else if (fieldNumber === 2 && wireType === 2) serialized.signature = r.readBytes()
    else if (fieldNumber === 3 && wireType === 2) serialized.serializedTx = r.readBytes()
    else r.skipField(wireType)
  }
  return serialized
}

export function decodeTxRequest(bytes: Uint8Array): TrezorTxRequest {
  const r = new ProtoReader(bytes)
  let requestType: number | null = null
  let details: TrezorTxDetails | null = null
  let serialized: TrezorTxSerialized | null = null
  while (!r.done) {
    const { fieldNumber, wireType } = r.readTag()
    if (fieldNumber === 1 && wireType === 0) requestType = r.readU32()
    else if (fieldNumber === 2 && wireType === 2) details = decodeTxDetails(r.readBytes())
    else if (fieldNumber === 3 && wireType === 2) serialized = decodeTxSerialized(r.readBytes())
    else r.skipField(wireType)
  }
  return { requestType, details, serialized }
}

function encodeTxInput(input: TrezorTxInput): Uint8Array {
  const parts: Uint8Array[] = input.addressN.map(n => encodeVarintField(1, n))
  parts.push(encodeBytesField(2, input.prevHash))
  parts.push(encodeVarintField(3, input.prevIndex))
  if (input.scriptSig != null) parts.push(encodeBytesField(4, input.scriptSig))
  parts.push(encodeVarintField(5, input.sequence))
  if (input.amount != null) parts.push(encodeVarintField(8, input.amount))
  return concatBytes(...parts)
}

function encodeBinaryOutput(output: TrezorBinaryOutput): Uint8Array {
  return concatBytes(
    encodeVarintField(1, output.amount),
    encodeBytesField(2, output.scriptPubKey),
  )
}

function encodeTxOutput(output: TrezorTxOutput): Uint8Array {
  const parts: Uint8Array[] = []
  if (output.address != null) parts.push(encodeStringField(1, output.address))
  for (const n of output.addressN) parts.push(encodeVarintField(2, n))
  parts.push(encodeVarintField(3, output.amount))
  parts.push(encodeVarintField(4, output.scriptType))
  return concatBytes(...parts)
}

export function encodeTxAck(tx: TrezorTxAckBody): Uint8Array {
  const parts: Uint8Array[] = []
  if (tx.version != null) parts.push(encodeVarintField(1, tx.version))
  for (const input of tx.inputs ?? []) parts.push(encodeMessageField(2, encodeTxInput(input)))
  for (const out of tx.binOutputs ?? []) parts.push(encodeMessageField(3, encodeBinaryOutput(out)))
  if (tx.lockTime != null) parts.push(encodeVarintField(4, tx.lockTime))
  for (const out of tx.outputs ?? []) parts.push(encodeMessageField(5, encodeTxOutput(out)))
  if (tx.inputsCnt != null) parts.push(encodeVarintField(6, tx.inputsCnt))
  if (tx.outputsCnt != null) parts.push(encodeVarintField(7, tx.outputsCnt))
  if (tx.extraData != null) parts.push(encodeBytesField(8, tx.extraData))
  if (tx.extraDataLen != null) parts.push(encodeVarintField(9, tx.extraDataLen))
  return encodeMessageField(1, concatBytes(...parts))
}

export function encodeFeaturesForTest(features: Partial<TrezorFeatures>): Uint8Array {
  const parts: Uint8Array[] = []
  if (features.vendor != null) parts.push(encodeStringField(1, features.vendor))
  parts.push(encodeVarintField(2, features.majorVersion ?? 0))
  parts.push(encodeVarintField(3, features.minorVersion ?? 0))
  parts.push(encodeVarintField(4, features.patchVersion ?? 0))
  if (features.bootloaderMode != null) parts.push(encodeBoolField(5, features.bootloaderMode))
  if (features.pinProtection != null) parts.push(encodeBoolField(7, features.pinProtection))
  if (features.passphraseProtection != null) parts.push(encodeBoolField(8, features.passphraseProtection))
  if (features.initialized != null) parts.push(encodeBoolField(12, features.initialized))
  if (features.unlocked != null) parts.push(encodeBoolField(16, features.unlocked))
  if (features.backupAvailability != null) parts.push(encodeVarintField(19, features.backupAvailability))
  if (features.model != null) parts.push(encodeStringField(21, features.model))
  if (features.fwVendor != null) parts.push(encodeStringField(25, features.fwVendor))
  if (features.unfinishedBackup != null) parts.push(encodeBoolField(27, features.unfinishedBackup))
  if (features.noBackup != null) parts.push(encodeBoolField(28, features.noBackup))
  if (features.recoveryStatus != null) parts.push(encodeVarintField(29, features.recoveryStatus))
  for (const cap of features.capabilities ?? []) parts.push(encodeVarintField(30, cap))
  if (features.sessionId != null) parts.push(encodeBytesField(35, features.sessionId))
  if (features.safetyChecks != null) parts.push(encodeVarintField(37, features.safetyChecks))
  if (features.internalModel != null) parts.push(encodeStringField(44, features.internalModel))
  if (features.firmwareCorrupted != null) parts.push(encodeBoolField(56, features.firmwareCorrupted))
  return concatBytes(...parts)
}

export function encodePublicKeyForTest(xpub: string, rootFingerprint?: number): Uint8Array {
  const parts = [encodeStringField(2, xpub)]
  if (rootFingerprint != null) parts.push(encodeVarintField(3, rootFingerprint))
  return concatBytes(...parts)
}

export function encodeAddressForTest(address: string): Uint8Array {
  return encodeStringField(1, address)
}

export function encodeMessageSignatureForTest(address: string, signature: Uint8Array): Uint8Array {
  return concatBytes(encodeStringField(1, address), encodeBytesField(2, signature))
}

export function encodeTxRequestForTest(req: TrezorTxRequest): Uint8Array {
  const parts: Uint8Array[] = []
  if (req.requestType != null) parts.push(encodeVarintField(1, req.requestType))
  if (req.details != null) {
    const dp: Uint8Array[] = []
    if (req.details.requestIndex != null) dp.push(encodeVarintField(1, req.details.requestIndex))
    if (req.details.txHash != null) dp.push(encodeBytesField(2, req.details.txHash))
    if (req.details.extraDataLen != null) dp.push(encodeVarintField(3, req.details.extraDataLen))
    if (req.details.extraDataOffset != null) dp.push(encodeVarintField(4, req.details.extraDataOffset))
    parts.push(encodeMessageField(2, concatBytes(...dp)))
  }
  if (req.serialized != null) {
    const sp: Uint8Array[] = []
    if (req.serialized.signatureIndex != null) sp.push(encodeVarintField(1, req.serialized.signatureIndex))
    if (req.serialized.signature != null) sp.push(encodeBytesField(2, req.serialized.signature))
    if (req.serialized.serializedTx != null) sp.push(encodeBytesField(3, req.serialized.serializedTx))
    parts.push(encodeMessageField(3, concatBytes(...sp)))
  }
  return concatBytes(...parts)
}

// ---------------------------------------------------------------------------
// 64-byte HID / UDP wire packet framing
// ---------------------------------------------------------------------------

export function frameMessage(kind: number, payload: Uint8Array): Uint8Array[] {
  if (payload.length > TREZOR_MAX_MESSAGE_BYTES) {
    throw new TrezorError('unsupported', 'Trezor message exceeds 64 KB limit')
  }
  const frame = new Uint8Array(8 + payload.length)
  frame[0] = 0x23 // '#'
  frame[1] = 0x23 // '#'
  const view = new DataView(frame.buffer)
  view.setUint16(2, kind, false)
  view.setUint32(4, payload.length, false)
  frame.set(payload, 8)

  const packets: Uint8Array[] = []
  for (let offset = 0; offset < frame.length; offset += TREZOR_CHUNK_DATA_SIZE) {
    const packet = new Uint8Array(TREZOR_PACKET_SIZE)
    packet[0] = 0x3f // '?'
    const chunk = frame.subarray(offset, Math.min(offset + TREZOR_CHUNK_DATA_SIZE, frame.length))
    packet.set(chunk, 1)
    packets.push(packet)
  }
  return packets
}

export function parseFirstPacketHeader(packet: Uint8Array): { kind: number; length: number; initialData: Uint8Array } {
  if (packet.length < 9 || packet[0] !== 0x3f || packet[1] !== 0x23 || packet[2] !== 0x23) {
    throw new TrezorError('protocol', 'Invalid Trezor frame header')
  }
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength)
  const kind = view.getUint16(3, false)
  const length = view.getUint32(5, false)
  if (length > TREZOR_MAX_MESSAGE_BYTES) {
    throw new TrezorError('protocol', 'Trezor response exceeds 64 KB limit')
  }
  return { kind, length, initialData: packet.subarray(9) }
}

export function dechunkPackets(packets: Uint8Array[]): { kind: number; payload: Uint8Array } {
  if (packets.length === 0) {
    throw new TrezorError('protocol', 'Empty Trezor packet stream')
  }
  const { kind, length, initialData } = parseFirstPacketHeader(packets[0])
  const buffer = new Uint8Array(length)
  let written = Math.min(initialData.length, length)
  buffer.set(initialData.subarray(0, written), 0)

  let packetIndex = 1
  while (written < length) {
    const next = packets[packetIndex++]
    if (next == null || next.length < 2 || next[0] !== 0x3f) {
      throw new TrezorError('protocol', 'Truncated or malformed continuation packet')
    }
    const copyLen = Math.min(next.length - 1, length - written)
    buffer.set(next.subarray(1, 1 + copyLen), written)
    written += copyLen
  }
  return { kind, payload: buffer }
}

// ---------------------------------------------------------------------------
// Device model, firmware, unlock & validation checks (matches dw-hw/unlock.rs)
// ---------------------------------------------------------------------------

export function checkTrezorFeatures(
  state: TrezorFeatures,
  resumed: boolean,
  allowEmulator = false,
): HardwareDeviceType {
  const { majorVersion: major, minorVersion: minor, patchVersion: patch } = state
  let model: HardwareDeviceType

  if (state.model === '1' && (state.internalModel == null || state.internalModel === 'T1B1')) {
    const inRange = major === 1 && ((minor === 12 && patch >= 1) || (minor >= 13 && minor <= 15))
    if (!inRange) throw new TrezorError('version')
    if (state.fwVendor !== 'SatoshiLabs' && !(allowEmulator && state.fwVendor === 'EMULATOR')) {
      throw new TrezorError('firmware')
    }
    model = 'trezor_one'
  } else if (state.model === 'T' && state.internalModel === 'T2T1') {
    if (major !== 2 || minor < 9 || minor > 13) throw new TrezorError('version')
    model = 'trezor_t'
  } else {
    throw new TrezorError('model')
  }

  if (state.vendor !== 'trezor.io' || state.firmwareCorrupted) {
    throw new TrezorError('firmware')
  }
  if (state.bootloaderMode || state.recoveryStatus !== 0 || !state.initialized) {
    throw new TrezorError('not_ready')
  }
  if (!state.capabilities.includes(TREZOR_CAPABILITY_BITCOIN_LIKE)) {
    throw new TrezorError('universal')
  }
  if (resumed && !state.unlocked) {
    throw new TrezorError('cancelled')
  }
  if ((model === 'trezor_one' || state.unlocked) && state.safetyChecks !== 0) {
    throw new TrezorError('safety')
  }
  if (
    state.noBackup === true
    || state.unfinishedBackup === true
    || state.backupAvailability === 1
    || (model === 'trezor_one'
      && state.unlocked
      && (state.noBackup == null || state.unfinishedBackup == null || (state.backupAvailability !== 0 && state.backupAvailability !== 2)))
  ) {
    throw new TrezorError('backup')
  }
  return model
}

export function trezorModelLabel(model: HardwareDeviceType): string {
  return model === 'trezor_one' ? 'Trezor Model One' : 'Trezor Model T'
}

export function validatePinPositions(pin: string): string {
  if (pin.length < TREZOR_PIN_MIN_LENGTH || pin.length > TREZOR_PIN_MAX_LENGTH) {
    throw new TrezorError('invalid_input', 'PIN must be between 1 and 50 positions.')
  }
  for (let i = 0; i < pin.length; i++) {
    const ch = pin.charCodeAt(i)
    if (ch < 0x31 || ch > 0x39) {
      throw new TrezorError('invalid_input', 'PIN positions must use digits 1–9 only.')
    }
  }
  return pin
}

export function mapPinGridCell(rowIndex: number, colIndex: number): number {
  const gridRow = [
    [7, 8, 9],
    [4, 5, 6],
    [1, 2, 3],
  ][rowIndex]
  const position = gridRow?.[colIndex]
  if (position == null) {
    throw new TrezorError('invalid_input', 'Invalid PIN grid coordinate.')
  }
  return position
}

export function normalizeTrezorPassphrase(text: string): string {
  const normalized = text.normalize('NFKD')
  if (normalized.includes('\0')) {
    throw new TrezorError('invalid_input', 'Passphrase cannot contain null characters.')
  }
  if (textEncoder.encode(normalized).length > TREZOR_PASSPHRASE_MAX_BYTES) {
    throw new TrezorError('invalid_input', 'Passphrase exceeds 50 UTF-8 bytes after normalization.')
  }
  return normalized
}

export function validatePairPassphrase(passphrase: string, confirmation?: string | null): string {
  const value = normalizeTrezorPassphrase(passphrase)
  if (value.length === 0) return ''
  if (confirmation == null) {
    throw new TrezorError('passphrase_mismatch')
  }
  if (value !== normalizeTrezorPassphrase(confirmation)) {
    throw new TrezorError('passphrase_mismatch')
  }
  return value
}

export function validateTrezorMessage(message: string): Uint8Array {
  const bytes = textEncoder.encode(message)
  if (bytes.length === 0 || bytes.length > TREZOR_MESSAGE_MAX_BYTES) {
    throw new TrezorError('unsupported', 'Message must be between 1 and 1,024 ASCII bytes.')
  }
  for (const byte of bytes) {
    const printableGraphic = byte >= 0x21 && byte <= 0x7e
    if (!printableGraphic && byte !== 0x20 && byte !== 0x0a) {
      throw new TrezorError('unsupported', 'Trezor message signing supports printable ASCII and line breaks only.')
    }
  }
  return bytes
}

export function pathToAddressN(path: string): number[] {
  const trimmed = path.trim()
  if (!trimmed.startsWith('m/')) {
    throw new TrezorError('unsupported', `Invalid derivation path: ${path}`)
  }
  return trimmed
    .slice(2)
    .split('/')
    .map(segment => {
      const hardened = segment.endsWith("'")
      const digits = hardened ? segment.slice(0, -1) : segment
      if (!/^\d+$/.test(digits)) {
        throw new TrezorError('unsupported', `Invalid path segment: ${segment}`)
      }
      const value = Number(digits)
      if (!Number.isInteger(value) || value < 0 || value >= TREZOR_HARDENED) {
        throw new TrezorError('unsupported', `Path index out of range: ${segment}`)
      }
      return hardened ? (value | TREZOR_HARDENED) >>> 0 : value
    })
}

export function addressNToPath(addressN: number[]): string {
  if (addressN.length === 0) return 'm'
  return `m/${addressN.map(n => ((n >>> 0) >= TREZOR_HARDENED ? `${(n >>> 0) - TREZOR_HARDENED}'` : `${n >>> 0}`)).join('/')}`
}

export function assertAccountAddressPath(path: string, network: Network): number[] {
  const addressN = pathToAddressN(path)
  const expected = TREZOR_COIN_CONFIG[network].accountPath
  if (
    addressN.length !== 5
    || addressN[0] !== expected[0]
    || addressN[1] !== expected[1]
    || addressN[2] !== expected[2]
    || (addressN[3] !== 0 && addressN[3] !== 1)
    || addressN[4] >= TREZOR_HARDENED
  ) {
    throw new TrezorError('unsupported')
  }
  return addressN
}

export function normalizeTrezorXpub(rawXpub: string, network: Network): string {
  const trimmed = rawXpub.trim()
  if (trimmed.length === 0 || trimmed.length > TREZOR_XPUB_MAX_LENGTH) {
    throw new TrezorError('mismatch', 'Invalid extended public key length from Trezor.')
  }
  let decoded: Uint8Array
  try {
    decoded = Base58Check.decode(trimmed)
  } catch {
    throw new TrezorError('mismatch', 'Invalid extended public key checksum from Trezor.')
  }
  if (decoded.length !== 78) {
    throw new TrezorError('mismatch', 'Unexpected extended public key byte length.')
  }
  const bytes = decoded.slice()
  const isDashDrkp = network === 'mainnet'
    && bytes[0] === TREZOR_DASH_DRKP_VERSION[0]
    && bytes[1] === TREZOR_DASH_DRKP_VERSION[1]
    && bytes[2] === TREZOR_DASH_DRKP_VERSION[2]
    && bytes[3] === TREZOR_DASH_DRKP_VERSION[3]
  if (isDashDrkp) {
    bytes.set(TREZOR_STANDARD_XPUB_VERSION, 0)
  }

  const expectedVersion = network === 'mainnet' ? TREZOR_STANDARD_XPUB_VERSION : TREZOR_STANDARD_TPUB_VERSION
  if (
    bytes[0] !== expectedVersion[0]
    || bytes[1] !== expectedVersion[1]
    || bytes[2] !== expectedVersion[2]
    || bytes[3] !== expectedVersion[3]
  ) {
    throw new TrezorError('mismatch', `Trezor key does not match ${network}.`)
  }
  const depth = bytes[4]
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const childNumber = view.getUint32(9, false)
  if (depth !== 3 || childNumber !== TREZOR_HARDENED) {
    throw new TrezorError('mismatch', 'Trezor returned an unexpected BIP-44 account depth or index.')
  }
  return Base58Check.encode(bytes)
}

export function deriveAccountFingerprintHex(xpub: string, rootFingerprint?: number | null): string {
  if (rootFingerprint != null) {
    return (rootFingerprint >>> 0).toString(16).padStart(8, '0')
  }
  const decoded = Base58Check.decode(xpub)
  const pubkey = decoded.subarray(45, 78)
  return bytesToHex(hash160(pubkey).subarray(0, 4))
}

// ---------------------------------------------------------------------------
// DIP-2 Previous Transaction Streaming & SignTx State Machine
// ---------------------------------------------------------------------------

function reverseBytes(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[bytes.length - 1 - i]
  return out
}

export function buildPreviousTxStream(rawTxBytes: Uint8Array): TrezorPreviousTxStream {
  const parsed = parseRawTx(rawTxBytes)
  const packedVersion = ((parsed.version & 0xffff) | ((parsed.type & 0xffff) << 16)) >>> 0
  let extraData: Uint8Array = new Uint8Array(0)

  if (parsed.type !== 0 && parsed.extraPayload != null && parsed.extraPayload.length > 0) {
    const payload = parsed.extraPayload.slice()
    // AssetUnlock (type 9) v2 txid omits the trailing 160-byte quorum signature block;
    // zero it before streaming to match Trezor's stable txid preimage.
    if (parsed.type === 9 && payload.length >= TREZOR_ASSET_UNLOCK_QUORUM_INFO_SIZE) {
      payload.fill(0, payload.length - TREZOR_ASSET_UNLOCK_QUORUM_INFO_SIZE)
    }
    const lenPrefix = encodeVarint(payload.length)
    extraData = concatBytes(lenPrefix, payload)
  }

  return {
    version: packedVersion,
    lockTime: parsed.lockTime,
    inputs: parsed.inputs.map(inp => ({
      addressN: [],
      prevHash: inp.prevTxidBytes.slice(),
      prevIndex: inp.vout,
      scriptSig: inp.scriptSig.slice(),
      sequence: inp.sequence,
    })),
    outputs: parsed.outputs.map(out => ({
      amount: out.value,
      scriptPubKey: out.scriptPubKey.slice(),
    })),
    extraData,
  }
}

export function validateTrezorPsbtShape(psbt: Psbt): void {
  const tx = parseRawTx(psbt.unsignedTx)
  if (tx.type !== 0) {
    throw new TrezorError('unsupported', 'Special transactions cannot be signed on Trezor.')
  }
  if (tx.version < 1 || tx.version > 3) {
    throw new TrezorError('unsupported', `Unsupported transaction version ${tx.version}.`)
  }
  if (tx.inputs.length < 1 || tx.inputs.length > TREZOR_MAX_INPUTS) {
    throw new TrezorError('unsupported', `Trezor supports 1–${TREZOR_MAX_INPUTS} inputs.`)
  }
  if (tx.outputs.length < 1 || tx.outputs.length > TREZOR_MAX_OUTPUTS) {
    throw new TrezorError('unsupported', `Trezor supports 1–${TREZOR_MAX_OUTPUTS} outputs.`)
  }
  if (tx.inputs.length !== psbt.inputs.length || tx.outputs.length !== psbt.outputs.length) {
    throw new TrezorError('unsupported', 'PSBT input/output map mismatch.')
  }
  for (const out of tx.outputs) {
    if (out.value <= 0n) {
      throw new TrezorError('unsupported', 'Zero-value outputs are not supported on Trezor.')
    }
    if (extractP2pkhHash(out.scriptPubKey) == null && extractP2shHash(out.scriptPubKey) == null) {
      throw new TrezorError('unsupported', 'Only standard P2PKH and P2SH outputs are supported on Trezor.')
    }
  }
  const seen = new Set<string>()
  for (let i = 0; i < tx.inputs.length; i++) {
    const inp = tx.inputs[i]
    const map = psbt.inputs[i]
    const outpoint = `${inp.prevTxid}:${inp.vout}`
    if (seen.has(outpoint)) {
      throw new TrezorError('unsupported', 'Duplicate input outpoint in PSBT.')
    }
    seen.add(outpoint)
    if (inp.scriptSig.length > 0) {
      throw new TrezorError('unsupported', 'Unsigned transaction inputs must have empty scriptSig.')
    }
    if (
      map.partialSigs.length > 0
      || map.finalScriptSig != null
      || map.witnessUtxo != null
      || map.redeemScript != null
      || map.witnessScript != null
      || (map.sighashType != null && map.sighashType !== SIGHASH_ALL)
    ) {
      throw new TrezorError('unsupported', 'PSBT must be unsigned, non-witness, and use SIGHASH_ALL.')
    }
    if (map.nonWitnessUtxo == null) {
      throw new TrezorError('unsupported', `Input #${i} is missing its full previous transaction.`)
    }
  }
}

export function buildSignTxPlan(params: {
  psbt: Psbt
  network: Network
  inputPaths: string[]
  inputPubkeys: Uint8Array[]
  changeOutputIndex?: number | null
  changePath?: string | null
}): TrezorSignTxPlan {
  const { psbt, network, inputPaths, inputPubkeys, changeOutputIndex, changePath } = params
  validateTrezorPsbtShape(psbt)
  const tx = parseRawTx(psbt.unsignedTx)
  if (inputPaths.length !== tx.inputs.length || inputPubkeys.length !== tx.inputs.length) {
    throw new TrezorError('unsupported', 'Every input must belong to this Trezor account.')
  }

  const previous = new Map<string, TrezorPreviousTxStream>()
  const inputs: TrezorTxInput[] = []
  let available = 0n

  for (let i = 0; i < tx.inputs.length; i++) {
    const src = tx.inputs[i]
    const spent = spentOutputOf(psbt, i, tx)
    if (spent == null) throw new TrezorError('unsupported', `Missing previous output for input #${i}.`)
    const expectedHash = hash160(inputPubkeys[i])
    const spentHash = extractP2pkhHash(spent.scriptPubKey)
    if (spentHash == null || bytesToHex(expectedHash) !== bytesToHex(spentHash)) {
      throw new TrezorError('mismatch', `Input #${i} does not match this Trezor account.`)
    }
    const addressN = assertAccountAddressPath(inputPaths[i], network)
    available += spent.value

    const wireHash = reverseBytes(src.prevTxidBytes)
    const key = bytesToHex(wireHash)
    if (!previous.has(key)) {
      previous.set(key, buildPreviousTxStream(psbt.inputs[i].nonWitnessUtxo!))
    }

    inputs.push({
      addressN,
      prevHash: src.prevTxidBytes.slice(),
      prevIndex: src.vout,
      sequence: src.sequence,
      amount: spent.value,
    })
  }

  let outputSum = 0n
  const outputs: TrezorTxOutput[] = tx.outputs.map((out, index) => {
    outputSum += out.value
    if (tx.outputs.length > 1 && changeOutputIndex === index && changePath != null) {
      const addressN = assertAccountAddressPath(changePath, network)
      if (addressN[3] !== 1) throw new TrezorError('mismatch', 'Change output must use branch 1.')
      return {
        addressN,
        amount: out.value,
        scriptType: 0,
      }
    }
    const address = scriptToAddress(out.scriptPubKey, network)
    if (address == null) throw new TrezorError('unsupported', `Unsupported output script at #${index}.`)
    return {
      address,
      addressN: [],
      amount: out.value,
      scriptType: extractP2shHash(out.scriptPubKey) != null ? 1 : 0,
    }
  })

  if (available < outputSum) {
    throw new TrezorError('unsupported', 'Outputs exceed available input total.')
  }

  return {
    request: {
      outputsCount: outputs.length,
      inputsCount: inputs.length,
      coinName: TREZOR_COIN_CONFIG[network].coinName,
      version: tx.version,
      lockTime: tx.lockTime,
    },
    inputs,
    outputs,
    previous,
    inputPubkeys: inputPubkeys.map(k => k.slice()),
  }
}

export function answerTxRequest(plan: TrezorSignTxPlan, request: TrezorTxRequest): TrezorTxAckBody {
  const kind = request.requestType
  const details = request.details
  if (kind == null || details == null) {
    throw new TrezorError('protocol', 'Malformed TxRequest from Trezor.')
  }

  if (details.txHash != null && details.txHash.length > 0) {
    const prevKey = bytesToHex(details.txHash)
    const prev = plan.previous.get(prevKey)
    if (prev == null) {
      throw new TrezorError('protocol', `Trezor requested unknown previous tx ${prevKey}`)
    }
    switch (kind) {
      case TREZOR_TX_REQ.TXINPUT: {
        const idx = details.requestIndex
        if (idx == null || idx < 0 || idx >= prev.inputs.length) {
          throw new TrezorError('protocol', 'Invalid prevtx input index')
        }
        return { inputs: [prev.inputs[idx]] }
      }
      case TREZOR_TX_REQ.TXOUTPUT: {
        const idx = details.requestIndex
        if (idx == null || idx < 0 || idx >= prev.outputs.length) {
          throw new TrezorError('protocol', 'Invalid prevtx output index')
        }
        return { binOutputs: [prev.outputs[idx]] }
      }
      case TREZOR_TX_REQ.TXMETA:
        return {
          version: prev.version,
          lockTime: prev.lockTime,
          inputsCnt: prev.inputs.length,
          outputsCnt: prev.outputs.length,
          extraDataLen: prev.extraData.length,
        }
      case TREZOR_TX_REQ.TXEXTRADATA: {
        const start = details.extraDataOffset
        const len = details.extraDataLen
        if (start == null || len == null || start < 0 || len < 0 || start + len > prev.extraData.length) {
          throw new TrezorError('protocol', 'Invalid prevtx extraData slice')
        }
        return { extraData: prev.extraData.slice(start, start + len) }
      }
      default:
        throw new TrezorError('protocol', `Unexpected prevtx request type ${kind}`)
    }
  }

  const idx = details.requestIndex
  switch (kind) {
    case TREZOR_TX_REQ.TXINPUT:
      if (idx == null || idx < 0 || idx >= plan.inputs.length) {
        throw new TrezorError('protocol', 'Invalid input index')
      }
      return { inputs: [plan.inputs[idx]] }
    case TREZOR_TX_REQ.TXOUTPUT:
      if (idx == null || idx < 0 || idx >= plan.outputs.length) {
        throw new TrezorError('protocol', 'Invalid output index')
      }
      return { outputs: [plan.outputs[idx]] }
    default:
      throw new TrezorError('protocol', `Unexpected TxRequest type ${kind}`)
  }
}

export function verifySignedTxLocally(params: {
  psbt: Psbt
  inputPubkeys: Uint8Array[]
  derSignatures: Array<Uint8Array | null>
  deviceSerializedTx: Uint8Array
}): { psbt: Psbt; rawTxHex: string; txid: string } {
  const { psbt, inputPubkeys, derSignatures, deviceSerializedTx } = params
  const tx = parseRawTx(psbt.unsignedTx)
  if (inputPubkeys.length !== tx.inputs.length || derSignatures.length !== tx.inputs.length) {
    throw new TrezorError('protocol', 'Signature count does not match transaction inputs.')
  }

  for (let i = 0; i < tx.inputs.length; i++) {
    const der = derSignatures[i]
    if (der == null || der.length === 0) {
      throw new TrezorError('protocol', `Missing signature for input #${i}.`)
    }
    const spent = spentOutputOf(psbt, i, tx)
    if (spent == null) throw new TrezorError('protocol', `Missing previous output for input #${i}.`)
    const sighash = legacySighash(tx, i, spent.scriptPubKey, SIGHASH_ALL)
    let valid = false
    try {
      valid = secp256k1.verify(der, sighash, inputPubkeys[i], { prehash: false, format: 'der' })
    } catch {
      valid = false
    }
    if (!valid) {
      throw new TrezorError('protocol', `Invalid signature returned by Trezor for input #${i}.`)
    }
    psbt.inputs[i].partialSigs.push({
      key: inputPubkeys[i].slice(),
      value: concatBytes(der, Uint8Array.of(SIGHASH_ALL)),
    })
  }

  const finalized = finalizePsbt(psbt)
  if (!finalized.complete || finalized.rawTxHex == null || finalized.txid == null) {
    throw new TrezorError('protocol', 'Failed to finalize signed transaction locally.')
  }
  const deviceHex = bytesToHex(deviceSerializedTx)
  if (finalized.rawTxHex !== deviceHex) {
    throw new TrezorError('protocol', 'Signed transaction from Trezor did not match local reconstruction.')
  }
  return { psbt: finalized.psbt, rawTxHex: finalized.rawTxHex, txid: finalized.txid }
}
