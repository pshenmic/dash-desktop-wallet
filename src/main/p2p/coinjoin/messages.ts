import { sha256 } from '@noble/hashes/sha2.js'
import { Message } from 'dash-core-p2p'
import type {
  P2PCoinJoinAccept,
  P2PCoinJoinBroadcastTx,
  P2PCoinJoinComplete,
  P2PCoinJoinPoolMessage,
  P2PCoinJoinPoolState,
  P2PCoinJoinQueue,
  P2PCoinJoinStatusUpdate,
  P2PCoinJoinStatusUpdateKind,
} from '../types/coinjoin'

export const COINJOIN_REBALANCE_VERSION = 70241
export const COINJOIN_MAX_POOL_IO_COUNT = 20 * 9
export const COINJOIN_MSG_DSQ = 32
export const COINJOIN_QUEUE_TIMEOUT_SECS = 30
export const COINJOIN_MAX_INV_SZ = 50_000

const COINJOIN_DENOMINATIONS_DUFFS: readonly bigint[] = [
  1_000_010_000n,
  100_001_000n,
  10_000_100n,
  1_000_010n,
  100_001n,
]

const POOL_STATE_WIRE: readonly P2PCoinJoinPoolState[] = [
  'idle',
  'queue',
  'accepting_entries',
  'signing',
  'error',
]

const POOL_MESSAGE_WIRE: readonly P2PCoinJoinPoolMessage[] = [
  'already_have',
  'denom',
  'entries_full',
  'existing_tx',
  'fees',
  'invalid_collateral',
  'invalid_input',
  'invalid_script',
  'invalid_tx',
  'maximum',
  'mn_list',
  'mode',
  'non_standard_pubkey',
  'not_a_masternode',
  'queue_full',
  'recent',
  'session',
  'missing_tx',
  'version',
  'no_error',
  'success',
  'entries_added',
  'size_mismatch',
]

function doubleSha256(bytes: Uint8Array): Uint8Array {
  return sha256(sha256(bytes))
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function writeInt32LE(value: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setInt32(0, value, true)
  return out
}

function writeUint32LE(value: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value, true)
  return out
}

function writeInt64LE(value: bigint): Uint8Array {
  const out = new Uint8Array(8)
  new DataView(out.buffer).setBigInt64(0, value, true)
  return out
}

export function writeCompactSize(value: number): Uint8Array {
  if (value <= 0xfc) return new Uint8Array([value])
  if (value <= 0xffff) {
    const out = new Uint8Array(3)
    out[0] = 0xfd
    new DataView(out.buffer).setUint16(1, value, true)
    return out
  }
  const out = new Uint8Array(5)
  out[0] = 0xfe
  new DataView(out.buffer).setUint32(1, value, true)
  return out
}

class ByteReader {
  private offset = 0
  private readonly view: DataView

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  get remaining(): number {
    return this.bytes.length - this.offset
  }

  readU8(): number {
    if (this.remaining < 1) throw new Error('unexpected end of buffer (u8)')
    return this.bytes[this.offset++]
  }

  readI32(): number {
    if (this.remaining < 4) throw new Error('unexpected end of buffer (i32)')
    const value = this.view.getInt32(this.offset, true)
    this.offset += 4
    return value
  }

  readU32(): number {
    if (this.remaining < 4) throw new Error('unexpected end of buffer (u32)')
    const value = this.view.getUint32(this.offset, true)
    this.offset += 4
    return value
  }

  readI64(): bigint {
    if (this.remaining < 8) throw new Error('unexpected end of buffer (i64)')
    const value = this.view.getBigInt64(this.offset, true)
    this.offset += 8
    return value
  }

  readFixed(length: number): Uint8Array {
    if (this.remaining < length) throw new Error(`unexpected end of buffer (${length}B)`)
    const slice = this.bytes.slice(this.offset, this.offset + length)
    this.offset += length
    return slice
  }

  readCompactSize(): number {
    const first = this.readU8()
    if (first < 0xfd) return first
    if (first === 0xfd) {
      if (this.remaining < 2) throw new Error('unexpected end of buffer (compact u16)')
      const v = this.view.getUint16(this.offset, true)
      this.offset += 2
      return v
    }
    if (first === 0xfe) {
      return this.readU32()
    }
    throw new Error('compact size exceeds u32')
  }

  readVarBytes(maxLen = 1_000_000): Uint8Array {
    const len = this.readCompactSize()
    if (len > maxLen) throw new Error(`varbytes length ${len} exceeds ${maxLen}`)
    return this.readFixed(len)
  }

  readRest(): Uint8Array {
    const slice = this.bytes.slice(this.offset)
    this.offset = this.bytes.length
    return slice
  }
}

export function poolStateFromWire(value: number): P2PCoinJoinPoolState | null {
  return POOL_STATE_WIRE[value] ?? null
}

export function poolStateToWire(state: P2PCoinJoinPoolState): number {
  return POOL_STATE_WIRE.indexOf(state)
}

export function poolMessageFromWire(value: number): P2PCoinJoinPoolMessage | null {
  return POOL_MESSAGE_WIRE[value] ?? null
}

export function poolMessageToWire(message: P2PCoinJoinPoolMessage): number {
  return POOL_MESSAGE_WIRE.indexOf(message)
}

export function denominationBitToDuffs(denomBit: number): bigint | null {
  if (!Number.isInteger(denomBit) || denomBit <= 0 || (denomBit & (denomBit - 1)) !== 0) {
    return null
  }
  const index = 31 - Math.clz32(denomBit)
  return COINJOIN_DENOMINATIONS_DUFFS[index] ?? null
}

export function encodeDsa(accept: P2PCoinJoinAccept, commonVersion: number): Uint8Array {
  const parts = [writeInt32LE(accept.denom), accept.collateralTx]
  if (commonVersion >= COINJOIN_REBALANCE_VERSION) {
    parts.push(new Uint8Array([accept.flags & 0xff]))
  }
  return concatBytes(parts)
}

export function encodeSendDsq(enabled: boolean): Uint8Array {
  return new Uint8Array([enabled ? 1 : 0])
}

function encodeDsqUnsigned(queue: Omit<P2PCoinJoinQueue, 'signature'>): Uint8Array {
  if (queue.proTxHash.length !== 32) {
    throw new Error('dsq proTxHash must be 32 bytes')
  }
  return concatBytes([
    writeInt32LE(queue.denom),
    queue.proTxHash,
    writeInt64LE(queue.time),
    new Uint8Array([queue.ready ? 1 : 0]),
  ])
}

export function encodeDsq(queue: P2PCoinJoinQueue): Uint8Array {
  return concatBytes([
    encodeDsqUnsigned(queue),
    writeCompactSize(queue.signature.length),
    queue.signature,
  ])
}

export function decodeDsq(bytes: Uint8Array): P2PCoinJoinQueue {
  const r = new ByteReader(bytes)
  const denom = r.readI32()
  const proTxHash = r.readFixed(32)
  const time = r.readI64()
  const readyByte = r.readU8()
  const signature = r.readVarBytes(512)
  if (r.remaining !== 0) throw new Error(`dsq has ${r.remaining} trailing bytes`)
  return { denom, proTxHash, time, ready: readyByte !== 0, signature }
}

export function dsqSignatureHash(queue: Omit<P2PCoinJoinQueue, 'signature'>): Uint8Array {
  return doubleSha256(encodeDsqUnsigned(queue))
}

export function dsqHash(queue: P2PCoinJoinQueue): Uint8Array {
  return doubleSha256(encodeDsq(queue))
}

export function isDsqTimeOutOfBounds(queueTimeSecs: bigint, nowSecs: bigint): boolean {
  if (nowSecs < 0n || queueTimeSecs < 0n) return true
  const diff = nowSecs >= queueTimeSecs ? nowSecs - queueTimeSecs : queueTimeSecs - nowSecs
  return diff > BigInt(COINJOIN_QUEUE_TIMEOUT_SECS)
}

export function encodeDssu(update: P2PCoinJoinStatusUpdate): Uint8Array {
  const kindWire = update.kind === 'accepted' ? 1 : 0
  return concatBytes([
    writeInt32LE(update.sessionId),
    writeInt32LE(poolStateToWire(update.state)),
    writeInt32LE(kindWire),
    writeInt32LE(poolMessageToWire(update.message)),
  ])
}

export function decodeDssu(bytes: Uint8Array): P2PCoinJoinStatusUpdate {
  const r = new ByteReader(bytes)
  const sessionId = r.readI32()
  const stateWire = r.readI32()
  const kindWire = r.readI32()
  const messageWire = r.readI32()
  if (r.remaining !== 0) throw new Error(`dssu has ${r.remaining} trailing bytes`)
  const state = poolStateFromWire(stateWire)
  if (!state) throw new Error(`dssu state ${stateWire} out of range`)
  let kind: P2PCoinJoinStatusUpdateKind
  if (kindWire === 0) kind = 'rejected'
  else if (kindWire === 1) kind = 'accepted'
  else throw new Error(`dssu status ${kindWire} out of range`)
  const message = poolMessageFromWire(messageWire)
  if (!message) throw new Error(`dssu message ${messageWire} out of range`)
  return { sessionId, state, kind, message }
}

export function decodeDsf(bytes: Uint8Array): { sessionId: number; txBytes: Uint8Array } {
  const r = new ByteReader(bytes)
  const sessionId = r.readI32()
  const txBytes = r.readRest()
  return { sessionId, txBytes }
}

export function encodeDss(signedInputEntries: Uint8Array[]): Uint8Array {
  if (signedInputEntries.length > COINJOIN_MAX_POOL_IO_COUNT) {
    throw new Error(`dss exceeds max input count ${COINJOIN_MAX_POOL_IO_COUNT}`)
  }
  return concatBytes([writeCompactSize(signedInputEntries.length), ...signedInputEntries])
}

export function encodeDsc(sessionId: number, message: P2PCoinJoinPoolMessage): Uint8Array {
  return concatBytes([writeInt32LE(sessionId), writeInt32LE(poolMessageToWire(message))])
}

export function decodeDsc(bytes: Uint8Array): P2PCoinJoinComplete {
  const r = new ByteReader(bytes)
  const sessionId = r.readI32()
  const messageWire = r.readI32()
  if (r.remaining !== 0) throw new Error(`dsc has ${r.remaining} trailing bytes`)
  const message = poolMessageFromWire(messageWire)
  if (!message) throw new Error(`dsc message ${messageWire} out of range`)
  return { sessionId, message }
}

export function dstxSignatureHash(txBytes: Uint8Array, proTxHash: Uint8Array, sigTime: bigint): Uint8Array {
  if (proTxHash.length !== 32) throw new Error('dstx proTxHash must be 32 bytes')
  return doubleSha256(concatBytes([txBytes, proTxHash, writeInt64LE(sigTime)]))
}

export function decodeDstx(bytes: Uint8Array, txLength: number): P2PCoinJoinBroadcastTx {
  const r = new ByteReader(bytes)
  const txBytes = r.readFixed(txLength)
  const proTxHash = r.readFixed(32)
  const signature = r.readVarBytes(512)
  const sigTime = r.readI64()
  if (r.remaining !== 0) throw new Error(`dstx has ${r.remaining} trailing bytes`)
  return { txBytes, proTxHash, signature, sigTime }
}

export function decodeDsqInv(bytes: Uint8Array): Uint8Array[] {
  const r = new ByteReader(bytes)
  const count = r.readCompactSize()
  if (count > COINJOIN_MAX_INV_SZ) throw new Error(`inv count ${count} exceeds ${COINJOIN_MAX_INV_SZ}`)
  const out: Uint8Array[] = []
  for (let i = 0; i < count; i++) {
    const kind = r.readU32()
    const hash = r.readFixed(32)
    if (kind === COINJOIN_MSG_DSQ) out.push(hash)
  }
  if (r.remaining !== 0) throw new Error(`inv has ${r.remaining} trailing bytes`)
  return out
}

export function encodeDsqInventory(hashes: Uint8Array[]): Uint8Array {
  const parts: Uint8Array[] = [writeCompactSize(hashes.length)]
  for (const hash of hashes) {
    if (hash.length !== 32) throw new Error('dsq inventory hash must be 32 bytes')
    parts.push(writeUint32LE(COINJOIN_MSG_DSQ), hash)
  }
  return concatBytes(parts)
}

export class RawCoinJoinMessage extends Message {
  payloadBytes: Uint8Array

  constructor(command: string, payloadBytes: Uint8Array, options?: { network?: unknown }) {
    super({ command, network: options?.network as never })
    this.payloadBytes = payloadBytes
  }

  override getPayload(): Uint8Array {
    return this.payloadBytes
  }

  override setPayload(payload: Uint8Array): void {
    this.payloadBytes = payload.slice()
  }
}

export function createRawCommandClass(command: string): new (arg?: Uint8Array, opts?: { network?: unknown }) => RawCoinJoinMessage {
  return class extends RawCoinJoinMessage {
    constructor(arg?: Uint8Array, opts?: { network?: unknown }) {
      super(command, arg ?? new Uint8Array(0), opts)
    }
  }
}
