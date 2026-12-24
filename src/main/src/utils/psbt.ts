import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js'
import { Base58Check } from 'dash-core-sdk/src/base58check.js'
import { ADDRESS_PREFIX } from '../constants/addresses'
import {
  DUMMY_P2PKH_SCRIPTSIG_BYTES,
  HARDENED_OFFSET,
  MAX_PSBT_BYTES,
  P2PKH_SCRIPT_LEN,
  P2SH_SCRIPT_LEN,
  PSBT_GLOBAL_UNSIGNED_TX,
  PSBT_GLOBAL_VERSION,
  PSBT_GLOBAL_XPUB,
  PSBT_IN_BIP32_DERIVATION,
  PSBT_IN_FINAL_SCRIPTSIG,
  PSBT_IN_NON_WITNESS_UTXO,
  PSBT_IN_PARTIAL_SIG,
  PSBT_IN_REDEEM_SCRIPT,
  PSBT_IN_SIGHASH_TYPE,
  PSBT_IN_WITNESS_SCRIPT,
  PSBT_IN_WITNESS_UTXO,
  PSBT_MAGIC,
  PSBT_OUT_BIP32_DERIVATION,
  PSBT_OUT_REDEEM_SCRIPT,
  PSBT_OUT_WITNESS_SCRIPT,
  SCRIPT_HASH160_LEN,
  SCRIPT_OP_CHECKSIG,
  SCRIPT_OP_DUP,
  SCRIPT_OP_EQUAL,
  SCRIPT_OP_EQUALVERIFY,
  SCRIPT_OP_HASH160,
  SCRIPT_OP_PUSHDATA1,
  SCRIPT_OP_PUSHDATA2,
  SCRIPT_OP_PUSHDATA4,
  SIGHASH_ALL,
  SIGHASH_ANYONECANPAY,
  SIGHASH_NONE,
  SIGHASH_SINGLE,
} from '../constants/psbt'
import { Network } from '../types/Network'
import {
  CreatePsbtInputData,
  ParsedTx,
  ParsedTxIn,
  ParsedTxOut,
  Psbt,
  PsbtAnalysis,
  PsbtBip32Derivation,
  PsbtInputAnalysis,
  PsbtInputMap,
  PsbtKeyRole,
  PsbtKeyValue,
  PsbtOutputAnalysis,
  PsbtOutputMap,
  PsbtSignability,
  PsbtStatus,
} from '../types/Psbt'
import { decodeBase64Strict, encodeBase64, hash160, sha256d, writeCompactSize } from './messageSigning'

class ByteReader {
  offset = 0
  private readonly view: DataView

  constructor(private readonly data: Uint8Array) {
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  }

  get remaining(): number {
    return this.data.length - this.offset
  }

  readU8(): number {
    if (this.remaining < 1) throw new Error('Unexpected end of data')
    return this.data[this.offset++]
  }

  readU16LE(): number {
    if (this.remaining < 2) throw new Error('Unexpected end of data')
    const v = this.view.getUint16(this.offset, true)
    this.offset += 2
    return v
  }

  readU32LE(): number {
    if (this.remaining < 4) throw new Error('Unexpected end of data')
    const v = this.view.getUint32(this.offset, true)
    this.offset += 4
    return v
  }

  readU64LE(): bigint {
    if (this.remaining < 8) throw new Error('Unexpected end of data')
    const v = this.view.getBigUint64(this.offset, true)
    this.offset += 8
    return v
  }

  readBytes(len: number): Uint8Array {
    if (len < 0 || this.remaining < len) throw new Error('Unexpected end of data')
    const slice = this.data.slice(this.offset, this.offset + len)
    this.offset += len
    return slice
  }

  readCompactSize(): number {
    const first = this.readU8()
    if (first < 0xfd) return first
    if (first === 0xfd) return this.readU16LE()
    if (first === 0xfe) return this.readU32LE()
    const big = this.readU64LE()
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error('Varint exceeds safe integer range')
    }
    return Number(big)
  }

  readVarBytes(): Uint8Array {
    return this.readBytes(this.readCompactSize())
  }
}

function u16LE(n: number): Uint8Array {
  const b = new Uint8Array(2)
  new DataView(b.buffer).setUint16(0, n, true)
  return b
}

function u32LE(n: number): Uint8Array {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, n >>> 0, true)
  return b
}

function u64LE(n: bigint): Uint8Array {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, n, true)
  return b
}

function reverseBytes(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[bytes.length - 1 - i]
  return out
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function cloneBytes(bytes: Uint8Array): Uint8Array {
  return bytes.slice()
}

function isStandardSighash(flag: number): boolean {
  const base = flag & ~SIGHASH_ANYONECANPAY
  return base === SIGHASH_ALL || base === SIGHASH_NONE || base === SIGHASH_SINGLE
}

function isHexString(text: string): boolean {
  return text.length > 0 && text.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(text)
}

function decodePsbtInputBytes(input: Uint8Array | string): Uint8Array {
  if (input instanceof Uint8Array) {
    if (input.byteLength >= MAX_PSBT_BYTES) {
      throw new Error(`PSBT exceeds maximum size of ${MAX_PSBT_BYTES} bytes`)
    }
    return input
  }
  const compact = input.replace(/\s+/g, '')
  if (compact.length === 0) {
    throw new Error('PSBT input is empty')
  }
  if (isHexString(compact) && compact.slice(0, 10).toLowerCase() === '70736274ff') {
    const bytes = hexToBytes(compact)
    if (bytes.byteLength >= MAX_PSBT_BYTES) {
      throw new Error(`PSBT exceeds maximum size of ${MAX_PSBT_BYTES} bytes`)
    }
    return bytes
  }
  const decoded = decodeBase64Strict(compact)
  if (decoded != null) {
    if (decoded.byteLength >= MAX_PSBT_BYTES) {
      throw new Error(`PSBT exceeds maximum size of ${MAX_PSBT_BYTES} bytes`)
    }
    return decoded
  }
  throw new Error('Invalid PSBT encoding: expected binary, Base64, or hex')
}

function writeKeyValue(key: Uint8Array, value: Uint8Array): Uint8Array {
  return concatBytes(writeCompactSize(key.length), key, writeCompactSize(value.length), value)
}

function writeTypedEntry(type: number, keyData: Uint8Array, value: Uint8Array): Uint8Array {
  const key = concatBytes(writeCompactSize(type), keyData)
  return writeKeyValue(key, value)
}

function readMap(reader: ByteReader): PsbtKeyValue[] {
  const pairs: PsbtKeyValue[] = []
  const seenKeys = new Set<string>()
  for (;;) {
    const keyLen = reader.readCompactSize()
    if (keyLen === 0) break
    const key = reader.readBytes(keyLen)
    const value = reader.readVarBytes()
    const keyHex = bytesToHex(key)
    if (seenKeys.has(keyHex)) {
      throw new Error(`Duplicate PSBT map key: ${keyHex}`)
    }
    seenKeys.add(keyHex)
    pairs.push({ key, value })
  }
  return pairs
}

function readKeyType(key: Uint8Array): { type: number; keyData: Uint8Array } {
  const r = new ByteReader(key)
  const type = r.readCompactSize()
  const keyData = r.readBytes(r.remaining)
  return { type, keyData }
}

function parseBip32Derivation(pubkey: Uint8Array, value: Uint8Array): PsbtBip32Derivation {
  if (pubkey.length !== 33 && pubkey.length !== 65) {
    throw new Error('Invalid public key length in BIP32 derivation')
  }
  if (value.length < 4 || (value.length - 4) % 4 !== 0) {
    throw new Error('Invalid BIP32 derivation value length')
  }
  const fingerprint = value.slice(0, 4)
  const view = new DataView(value.buffer, value.byteOffset, value.byteLength)
  const path: number[] = []
  for (let i = 4; i < value.length; i += 4) {
    path.push(view.getUint32(i, true))
  }
  return { pubkey: cloneBytes(pubkey), fingerprint, path }
}

function serializeBip32Derivation(entry: PsbtBip32Derivation): Uint8Array {
  return concatBytes(entry.fingerprint, ...entry.path.map(index => u32LE(index)))
}

export function formatBip32Path(path: number[]): string {
  if (path.length === 0) return 'm'
  const parts = path.map(n => (n >= HARDENED_OFFSET ? `${n - HARDENED_OFFSET}'` : `${n}`))
  return `m/${parts.join('/')}`
}

export function parseRawTx(bytes: Uint8Array): ParsedTx {
  const r = new ByteReader(bytes)
  const version = r.readU16LE()
  const type = r.readU16LE()
  const inputCount = r.readCompactSize()
  const inputs: ParsedTxIn[] = []
  for (let i = 0; i < inputCount; i++) {
    const prevTxidBytes = r.readBytes(32)
    const vout = r.readU32LE()
    const scriptSig = r.readVarBytes()
    const sequence = r.readU32LE()
    inputs.push({
      prevTxidBytes,
      prevTxid: bytesToHex(reverseBytes(prevTxidBytes)),
      vout,
      scriptSig,
      sequence,
    })
  }
  const outputCount = r.readCompactSize()
  const outputs: ParsedTxOut[] = []
  for (let i = 0; i < outputCount; i++) {
    const value = r.readU64LE()
    const scriptPubKey = r.readVarBytes()
    outputs.push({ value, scriptPubKey })
  }
  const lockTime = r.readU32LE()
  const extraPayload = type !== 0 ? r.readVarBytes() : null
  if (r.remaining !== 0) {
    throw new Error(`Trailing bytes after transaction (${r.remaining})`)
  }
  return { version, type, inputs, outputs, lockTime, extraPayload }
}

export function serializeRawTx(tx: ParsedTx): Uint8Array {
  const chunks: Uint8Array[] = [
    u16LE(tx.version),
    u16LE(tx.type),
    writeCompactSize(tx.inputs.length),
  ]
  for (const input of tx.inputs) {
    chunks.push(
      input.prevTxidBytes,
      u32LE(input.vout),
      writeCompactSize(input.scriptSig.length),
      input.scriptSig,
      u32LE(input.sequence),
    )
  }
  chunks.push(writeCompactSize(tx.outputs.length))
  for (const output of tx.outputs) {
    chunks.push(
      u64LE(output.value),
      writeCompactSize(output.scriptPubKey.length),
      output.scriptPubKey,
    )
  }
  chunks.push(u32LE(tx.lockTime))
  if (tx.type !== 0) {
    const payload = tx.extraPayload ?? new Uint8Array(0)
    chunks.push(writeCompactSize(payload.length), payload)
  }
  return concatBytes(...chunks)
}

export function computeTxid(rawTxBytes: Uint8Array): string {
  return bytesToHex(reverseBytes(sha256d(rawTxBytes)))
}

function emptyInputMap(): PsbtInputMap {
  return {
    nonWitnessUtxo: null,
    witnessUtxo: null,
    partialSigs: [],
    sighashType: null,
    redeemScript: null,
    witnessScript: null,
    bip32Derivations: [],
    finalScriptSig: null,
    unknowns: [],
  }
}

function emptyOutputMap(): PsbtOutputMap {
  return {
    redeemScript: null,
    witnessScript: null,
    bip32Derivations: [],
    unknowns: [],
  }
}

function parseInputMap(pairs: PsbtKeyValue[]): PsbtInputMap {
  const map = emptyInputMap()
  for (const { key, value } of pairs) {
    const { type, keyData } = readKeyType(key)
    switch (type) {
      case PSBT_IN_NON_WITNESS_UTXO:
        if (keyData.length !== 0) throw new Error('NON_WITNESS_UTXO must have empty key')
        parseRawTx(value)
        map.nonWitnessUtxo = value
        break
      case PSBT_IN_WITNESS_UTXO:
        if (keyData.length !== 0) throw new Error('WITNESS_UTXO must have empty key')
        map.witnessUtxo = value
        break
      case PSBT_IN_PARTIAL_SIG: {
        if (keyData.length !== 33 && keyData.length !== 65) {
          throw new Error('Invalid public key length in PARTIAL_SIG')
        }
        if (value.length < 9) throw new Error('Invalid signature length in PARTIAL_SIG')
        const flag = value[value.length - 1]
        if (!isStandardSighash(flag)) {
          throw new Error(`Non-standard sighash byte in PARTIAL_SIG: ${flag}`)
        }
        map.partialSigs.push({ key: keyData, value })
        break
      }
      case PSBT_IN_SIGHASH_TYPE:
        if (keyData.length !== 0 || value.length !== 4) {
          throw new Error('Invalid SIGHASH_TYPE entry')
        }
        map.sighashType = new DataView(value.buffer, value.byteOffset, 4).getUint32(0, true)
        break
      case PSBT_IN_REDEEM_SCRIPT:
        if (keyData.length !== 0) throw new Error('REDEEM_SCRIPT must have empty key')
        map.redeemScript = value
        break
      case PSBT_IN_WITNESS_SCRIPT:
        if (keyData.length !== 0) throw new Error('WITNESS_SCRIPT must have empty key')
        map.witnessScript = value
        break
      case PSBT_IN_BIP32_DERIVATION:
        map.bip32Derivations.push(parseBip32Derivation(keyData, value))
        break
      case PSBT_IN_FINAL_SCRIPTSIG:
        if (keyData.length !== 0) throw new Error('FINAL_SCRIPTSIG must have empty key')
        map.finalScriptSig = value
        break
      default:
        map.unknowns.push({ key, value })
        break
    }
  }
  return map
}

function parseOutputMap(pairs: PsbtKeyValue[]): PsbtOutputMap {
  const map = emptyOutputMap()
  for (const { key, value } of pairs) {
    const { type, keyData } = readKeyType(key)
    switch (type) {
      case PSBT_OUT_REDEEM_SCRIPT:
        if (keyData.length !== 0) throw new Error('Output REDEEM_SCRIPT must have empty key')
        map.redeemScript = value
        break
      case PSBT_OUT_WITNESS_SCRIPT:
        if (keyData.length !== 0) throw new Error('Output WITNESS_SCRIPT must have empty key')
        map.witnessScript = value
        break
      case PSBT_OUT_BIP32_DERIVATION:
        map.bip32Derivations.push(parseBip32Derivation(keyData, value))
        break
      default:
        map.unknowns.push({ key, value })
        break
    }
  }
  return map
}

function validateNonWitnessUtxos(psbt: Psbt, tx: ParsedTx): void {
  for (let i = 0; i < tx.inputs.length; i++) {
    const prevBytes = psbt.inputs[i].nonWitnessUtxo
    if (prevBytes == null) continue
    const prevTxid = computeTxid(prevBytes)
    const txin = tx.inputs[i]
    if (prevTxid !== txin.prevTxid) {
      throw new Error(`Input ${i}: previous transaction ${prevTxid} does not match ${txin.prevTxid}`)
    }
    const prevTx = parseRawTx(prevBytes)
    if (txin.vout >= prevTx.outputs.length) {
      throw new Error(`Input ${i}: output index ${txin.vout} out of range for previous transaction ${prevTxid}`)
    }
  }
}

export function parsePsbt(input: Uint8Array | string): Psbt {
  const bytes = decodePsbtInputBytes(input)
  if (bytes.length < PSBT_MAGIC.length || !bytesEqual(bytes.subarray(0, PSBT_MAGIC.length), PSBT_MAGIC)) {
    throw new Error('Invalid PSBT magic bytes')
  }
  const reader = new ByteReader(bytes.subarray(PSBT_MAGIC.length))
  const globalPairs = readMap(reader)

  let unsignedTx: Uint8Array | null = null
  const xpubs: PsbtKeyValue[] = []
  let version: number | null = null
  const globalUnknowns: PsbtKeyValue[] = []

  for (const { key, value } of globalPairs) {
    const { type, keyData } = readKeyType(key)
    switch (type) {
      case PSBT_GLOBAL_UNSIGNED_TX:
        if (keyData.length !== 0) throw new Error('UNSIGNED_TX must have empty key')
        unsignedTx = value
        break
      case PSBT_GLOBAL_XPUB:
        xpubs.push({ key, value })
        break
      case PSBT_GLOBAL_VERSION:
        if (keyData.length !== 0 || value.length !== 4) throw new Error('Invalid PSBT version')
        version = new DataView(value.buffer, value.byteOffset, 4).getUint32(0, true)
        break
      default:
        globalUnknowns.push({ key, value })
        break
    }
  }

  if (unsignedTx == null) {
    throw new Error('PSBT is missing global unsigned transaction')
  }
  const tx = parseRawTx(unsignedTx)
  for (let i = 0; i < tx.inputs.length; i++) {
    if (tx.inputs[i].scriptSig.length !== 0) {
      throw new Error(`Global unsigned transaction input ${i} has non-empty scriptSig`)
    }
  }

  const inputs: PsbtInputMap[] = []
  for (let i = 0; i < tx.inputs.length; i++) {
    inputs.push(parseInputMap(readMap(reader)))
  }
  const outputs: PsbtOutputMap[] = []
  for (let i = 0; i < tx.outputs.length; i++) {
    outputs.push(parseOutputMap(readMap(reader)))
  }
  if (reader.remaining !== 0) {
    throw new Error(`Unexpected trailing PSBT data (${reader.remaining} bytes)`)
  }

  const psbt: Psbt = { unsignedTx, xpubs, version, globalUnknowns, inputs, outputs }
  validateNonWitnessUtxos(psbt, tx)
  return psbt
}

function serializeInputMap(map: PsbtInputMap): Uint8Array {
  const chunks: Uint8Array[] = []
  if (map.nonWitnessUtxo != null) {
    chunks.push(writeTypedEntry(PSBT_IN_NON_WITNESS_UTXO, new Uint8Array(0), map.nonWitnessUtxo))
  }
  if (map.witnessUtxo != null) {
    chunks.push(writeTypedEntry(PSBT_IN_WITNESS_UTXO, new Uint8Array(0), map.witnessUtxo))
  }
  for (const sig of map.partialSigs) {
    chunks.push(writeTypedEntry(PSBT_IN_PARTIAL_SIG, sig.key, sig.value))
  }
  if (map.sighashType != null) {
    chunks.push(writeTypedEntry(PSBT_IN_SIGHASH_TYPE, new Uint8Array(0), u32LE(map.sighashType)))
  }
  if (map.redeemScript != null) {
    chunks.push(writeTypedEntry(PSBT_IN_REDEEM_SCRIPT, new Uint8Array(0), map.redeemScript))
  }
  if (map.witnessScript != null) {
    chunks.push(writeTypedEntry(PSBT_IN_WITNESS_SCRIPT, new Uint8Array(0), map.witnessScript))
  }
  for (const deriv of map.bip32Derivations) {
    chunks.push(writeTypedEntry(PSBT_IN_BIP32_DERIVATION, deriv.pubkey, serializeBip32Derivation(deriv)))
  }
  if (map.finalScriptSig != null) {
    chunks.push(writeTypedEntry(PSBT_IN_FINAL_SCRIPTSIG, new Uint8Array(0), map.finalScriptSig))
  }
  for (const unknown of map.unknowns) {
    chunks.push(writeKeyValue(unknown.key, unknown.value))
  }
  chunks.push(Uint8Array.of(0x00))
  return concatBytes(...chunks)
}

function serializeOutputMap(map: PsbtOutputMap): Uint8Array {
  const chunks: Uint8Array[] = []
  if (map.redeemScript != null) {
    chunks.push(writeTypedEntry(PSBT_OUT_REDEEM_SCRIPT, new Uint8Array(0), map.redeemScript))
  }
  if (map.witnessScript != null) {
    chunks.push(writeTypedEntry(PSBT_OUT_WITNESS_SCRIPT, new Uint8Array(0), map.witnessScript))
  }
  for (const deriv of map.bip32Derivations) {
    chunks.push(writeTypedEntry(PSBT_OUT_BIP32_DERIVATION, deriv.pubkey, serializeBip32Derivation(deriv)))
  }
  for (const unknown of map.unknowns) {
    chunks.push(writeKeyValue(unknown.key, unknown.value))
  }
  chunks.push(Uint8Array.of(0x00))
  return concatBytes(...chunks)
}

export function serializePsbt(psbt: Psbt): Uint8Array {
  const chunks: Uint8Array[] = [PSBT_MAGIC]
  chunks.push(writeTypedEntry(PSBT_GLOBAL_UNSIGNED_TX, new Uint8Array(0), psbt.unsignedTx))
  for (const xpub of psbt.xpubs) {
    chunks.push(writeKeyValue(xpub.key, xpub.value))
  }
  if (psbt.version != null) {
    chunks.push(writeTypedEntry(PSBT_GLOBAL_VERSION, new Uint8Array(0), u32LE(psbt.version)))
  }
  for (const unknown of psbt.globalUnknowns) {
    chunks.push(writeKeyValue(unknown.key, unknown.value))
  }
  chunks.push(Uint8Array.of(0x00))

  for (const input of psbt.inputs) chunks.push(serializeInputMap(input))
  for (const output of psbt.outputs) chunks.push(serializeOutputMap(output))
  return concatBytes(...chunks)
}

export function psbtToBase64(psbt: Psbt): string {
  return encodeBase64(serializePsbt(psbt))
}

export function psbtToHex(psbt: Psbt): string {
  return bytesToHex(serializePsbt(psbt))
}

export function createUnsignedPsbt(
  rawTxBytes: Uint8Array,
  inputs: CreatePsbtInputData[],
  outputs: Array<PsbtBip32Derivation | null> = [],
): Psbt {
  const tx = parseRawTx(rawTxBytes)
  for (const txin of tx.inputs) txin.scriptSig = new Uint8Array(0)
  const unsignedTx = serializeRawTx(tx)

  if (inputs.length !== tx.inputs.length) {
    throw new Error('Input metadata count does not match transaction inputs')
  }
  if (outputs.length > 0 && outputs.length !== tx.outputs.length) {
    throw new Error('Output metadata count does not match transaction outputs')
  }

  const psbt: Psbt = {
    unsignedTx,
    xpubs: [],
    version: null,
    globalUnknowns: [],
    inputs: inputs.map(data => ({
      ...emptyInputMap(),
      nonWitnessUtxo: cloneBytes(data.prevTxBytes),
      bip32Derivations: data.derivation ? [data.derivation] : [],
    })),
    outputs: tx.outputs.map((_, idx) => ({
      ...emptyOutputMap(),
      bip32Derivations: outputs[idx] ? [outputs[idx]!] : [],
    })),
  }
  validateNonWitnessUtxos(psbt, tx)
  return psbt
}

// Dash has no segwit, so witness_utxo is intentionally ignored when computing
// amounts, fees, and sighashes.
export function spentOutputOf(psbt: Psbt, index: number, parsedTx?: ParsedTx): ParsedTxOut | null {
  const tx = parsedTx ?? parseRawTx(psbt.unsignedTx)
  const txin = tx.inputs[index]
  const prevBytes = psbt.inputs[index]?.nonWitnessUtxo
  if (txin == null || prevBytes == null) return null
  if (computeTxid(prevBytes) !== txin.prevTxid) return null
  const prevTx = parseRawTx(prevBytes)
  return prevTx.outputs[txin.vout] ?? null
}

export function extractP2pkhHash(script: Uint8Array): Uint8Array | null {
  if (
    script.length === P2PKH_SCRIPT_LEN
    && script[0] === SCRIPT_OP_DUP
    && script[1] === SCRIPT_OP_HASH160
    && script[2] === SCRIPT_HASH160_LEN
    && script[23] === SCRIPT_OP_EQUALVERIFY
    && script[24] === SCRIPT_OP_CHECKSIG
  ) {
    return script.subarray(3, 23)
  }
  return null
}

export function extractP2shHash(script: Uint8Array): Uint8Array | null {
  if (
    script.length === P2SH_SCRIPT_LEN
    && script[0] === SCRIPT_OP_HASH160
    && script[1] === SCRIPT_HASH160_LEN
    && script[22] === SCRIPT_OP_EQUAL
  ) {
    return script.subarray(2, 22)
  }
  return null
}

export function scriptToAddress(script: Uint8Array, network: Network): string | null {
  const prefixes = ADDRESS_PREFIX[network]
  const p2pkh = extractP2pkhHash(script)
  if (p2pkh != null) {
    return Base58Check.encode(concatBytes(Uint8Array.of(prefixes.p2pkh), p2pkh))
  }
  const p2sh = extractP2shHash(script)
  if (p2sh != null) {
    return Base58Check.encode(concatBytes(Uint8Array.of(prefixes.p2sh), p2sh))
  }
  return null
}

export function isSpecialTx(tx: ParsedTx): boolean {
  return tx.type !== 0 || tx.extraPayload != null
}

export function legacySighash(
  tx: ParsedTx,
  inputIndex: number,
  scriptCode: Uint8Array,
  sighashType = SIGHASH_ALL,
): Uint8Array {
  const cloned: ParsedTx = {
    version: tx.version,
    type: tx.type,
    lockTime: tx.lockTime,
    extraPayload: tx.extraPayload ? cloneBytes(tx.extraPayload) : null,
    inputs: tx.inputs.map((inp, idx) => ({
      ...inp,
      scriptSig: idx === inputIndex ? scriptCode : new Uint8Array(0),
    })),
    outputs: tx.outputs.map(out => ({ ...out })),
  }
  const txBytes = serializeRawTx(cloned)
  return sha256d(concatBytes(txBytes, u32LE(sighashType)))
}

function pushScriptData(data: Uint8Array): Uint8Array {
  if (data.length < SCRIPT_OP_PUSHDATA1) {
    return concatBytes(Uint8Array.of(data.length), data)
  }
  if (data.length <= 0xff) {
    return concatBytes(Uint8Array.of(SCRIPT_OP_PUSHDATA1, data.length), data)
  }
  if (data.length <= 0xffff) {
    return concatBytes(Uint8Array.of(SCRIPT_OP_PUSHDATA2), u16LE(data.length), data)
  }
  return concatBytes(Uint8Array.of(SCRIPT_OP_PUSHDATA4), u32LE(data.length), data)
}

export function verifyPartialSig(
  tx: ParsedTx,
  inputIndex: number,
  scriptPubKey: Uint8Array,
  pubkey: Uint8Array,
  sigWithHashType: Uint8Array,
): boolean {
  const expectedHash = extractP2pkhHash(scriptPubKey)
  if (expectedHash == null || sigWithHashType.length < 2) return false
  if (!bytesEqual(hash160(pubkey), expectedHash)) return false
  const flag = sigWithHashType[sigWithHashType.length - 1]
  if (flag !== SIGHASH_ALL) return false
  const der = sigWithHashType.subarray(0, sigWithHashType.length - 1)
  const digest = legacySighash(tx, inputIndex, scriptPubKey, flag)
  try {
    return secp256k1.verify(der, digest, pubkey, { format: 'der', prehash: false })
  } catch {
    return false
  }
}

function matchingPartialSig(psbt: Psbt, tx: ParsedTx, index: number): PsbtKeyValue | null {
  const spent = spentOutputOf(psbt, index, tx)
  if (spent == null) return null
  const pkh = extractP2pkhHash(spent.scriptPubKey)
  if (pkh == null) return null
  for (const sig of psbt.inputs[index].partialSigs) {
    if (bytesEqual(hash160(sig.key), pkh) && verifyPartialSig(tx, index, spent.scriptPubKey, sig.key, sig.value)) {
      return sig
    }
  }
  return null
}

export function isInputFinalized(psbt: Psbt, index: number): boolean {
  const scriptSig = psbt.inputs[index]?.finalScriptSig
  return scriptSig != null && scriptSig.length > 0
}

export function isInputComplete(psbt: Psbt, tx: ParsedTx, index: number): boolean {
  if (isInputFinalized(psbt, index)) return true
  return matchingPartialSig(psbt, tx, index) != null
}

export function signPsbtInput(
  psbt: Psbt,
  inputIndex: number,
  privateKeyBytes: Uint8Array,
  compressed = true,
): boolean {
  const tx = parseRawTx(psbt.unsignedTx)
  if (isSpecialTx(tx)) {
    throw new Error('Special transactions cannot be signed as PSBTs')
  }
  if (inputIndex < 0 || inputIndex >= psbt.inputs.length) {
    throw new Error(`Input index ${inputIndex} out of range`)
  }
  if (isInputComplete(psbt, tx, inputIndex)) {
    return false
  }
  const input = psbt.inputs[inputIndex]
  const spent = spentOutputOf(psbt, inputIndex, tx)
  if (spent == null) {
    throw new Error(`Input ${inputIndex} is missing its previous transaction`)
  }
  const pkh = extractP2pkhHash(spent.scriptPubKey)
  if (pkh == null) {
    return false
  }
  if (input.sighashType != null && input.sighashType !== SIGHASH_ALL) {
    throw new Error(`Input ${inputIndex} requests unsupported sighash type ${input.sighashType}`)
  }
  const pubkey = secp256k1.getPublicKey(privateKeyBytes, compressed)
  if (!bytesEqual(hash160(pubkey), pkh)) {
    throw new Error(`Key does not match input ${inputIndex}`)
  }
  const digest = legacySighash(tx, inputIndex, spent.scriptPubKey, SIGHASH_ALL)
  const der = secp256k1.sign(digest, privateKeyBytes, { format: 'der', prehash: false, lowS: true })
  const sigWithHashType = concatBytes(der, Uint8Array.of(SIGHASH_ALL))
  if (!secp256k1.verify(der, digest, pubkey, { format: 'der', prehash: false })) {
    throw new Error(`Generated signature failed verification for input ${inputIndex}`)
  }
  const pubHex = bytesToHex(pubkey)
  if (!input.partialSigs.some(entry => bytesToHex(entry.key) === pubHex)) {
    input.partialSigs.push({ key: pubkey, value: sigWithHashType })
  }
  return true
}

function mergeKeyValues(target: PsbtKeyValue[], incoming: PsbtKeyValue[]): void {
  const seen = new Set(target.map(entry => bytesToHex(entry.key)))
  for (const entry of incoming) {
    const keyHex = bytesToHex(entry.key)
    if (seen.has(keyHex)) continue
    seen.add(keyHex)
    target.push({ key: cloneBytes(entry.key), value: cloneBytes(entry.value) })
  }
}

function mergeDerivations(target: PsbtBip32Derivation[], incoming: PsbtBip32Derivation[]): void {
  const seen = new Set(target.map(entry => bytesToHex(entry.pubkey)))
  for (const entry of incoming) {
    const keyHex = bytesToHex(entry.pubkey)
    if (seen.has(keyHex)) continue
    seen.add(keyHex)
    target.push({
      pubkey: cloneBytes(entry.pubkey),
      fingerprint: cloneBytes(entry.fingerprint),
      path: [...entry.path],
    })
  }
}

export function combinePsbts(psbts: Psbt[]): Psbt {
  if (psbts.length < 2) {
    throw new Error('Provide at least two PSBTs to combine')
  }
  const base = psbts[0]
  const baseTxid = computeTxid(base.unsignedTx)
  for (let i = 1; i < psbts.length; i++) {
    if (!bytesEqual(base.unsignedTx, psbts[i].unsignedTx)) {
      throw new Error(`PSBT ${i + 1} does not match the unsigned transaction ${baseTxid}`)
    }
  }

  const merged: Psbt = {
    unsignedTx: cloneBytes(base.unsignedTx),
    xpubs: base.xpubs.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
    version: base.version,
    globalUnknowns: base.globalUnknowns.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
    inputs: base.inputs.map(inp => ({
      nonWitnessUtxo: inp.nonWitnessUtxo ? cloneBytes(inp.nonWitnessUtxo) : null,
      witnessUtxo: inp.witnessUtxo ? cloneBytes(inp.witnessUtxo) : null,
      partialSigs: inp.partialSigs.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
      sighashType: inp.sighashType,
      redeemScript: inp.redeemScript ? cloneBytes(inp.redeemScript) : null,
      witnessScript: inp.witnessScript ? cloneBytes(inp.witnessScript) : null,
      bip32Derivations: inp.bip32Derivations.map(d => ({
        pubkey: cloneBytes(d.pubkey),
        fingerprint: cloneBytes(d.fingerprint),
        path: [...d.path],
      })),
      finalScriptSig: inp.finalScriptSig ? cloneBytes(inp.finalScriptSig) : null,
      unknowns: inp.unknowns.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
    })),
    outputs: base.outputs.map(out => ({
      redeemScript: out.redeemScript ? cloneBytes(out.redeemScript) : null,
      witnessScript: out.witnessScript ? cloneBytes(out.witnessScript) : null,
      bip32Derivations: out.bip32Derivations.map(d => ({
        pubkey: cloneBytes(d.pubkey),
        fingerprint: cloneBytes(d.fingerprint),
        path: [...d.path],
      })),
      unknowns: out.unknowns.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
    })),
  }

  for (let p = 1; p < psbts.length; p++) {
    const other = psbts[p]
    mergeKeyValues(merged.xpubs, other.xpubs)
    merged.version ??= other.version
    mergeKeyValues(merged.globalUnknowns, other.globalUnknowns)

    for (let i = 0; i < merged.inputs.length; i++) {
      const dst = merged.inputs[i]
      const src = other.inputs[i]
      if (dst.nonWitnessUtxo == null && src.nonWitnessUtxo != null) dst.nonWitnessUtxo = cloneBytes(src.nonWitnessUtxo)
      if (dst.witnessUtxo == null && src.witnessUtxo != null) dst.witnessUtxo = cloneBytes(src.witnessUtxo)
      mergeKeyValues(dst.partialSigs, src.partialSigs)
      dst.sighashType ??= src.sighashType
      if (dst.redeemScript == null && src.redeemScript != null) dst.redeemScript = cloneBytes(src.redeemScript)
      if (dst.witnessScript == null && src.witnessScript != null) dst.witnessScript = cloneBytes(src.witnessScript)
      mergeDerivations(dst.bip32Derivations, src.bip32Derivations)
      if (dst.finalScriptSig == null && src.finalScriptSig != null) dst.finalScriptSig = cloneBytes(src.finalScriptSig)
      mergeKeyValues(dst.unknowns, src.unknowns)
    }

    for (let i = 0; i < merged.outputs.length; i++) {
      const dst = merged.outputs[i]
      const src = other.outputs[i]
      if (dst.redeemScript == null && src.redeemScript != null) dst.redeemScript = cloneBytes(src.redeemScript)
      if (dst.witnessScript == null && src.witnessScript != null) dst.witnessScript = cloneBytes(src.witnessScript)
      mergeDerivations(dst.bip32Derivations, src.bip32Derivations)
      mergeKeyValues(dst.unknowns, src.unknowns)
    }
  }

  return merged
}

export function extractTx(psbt: Psbt): { bytes: Uint8Array; hex: string; txid: string } {
  const tx = parseRawTx(psbt.unsignedTx)
  for (let i = 0; i < tx.inputs.length; i++) {
    const finalScriptSig = psbt.inputs[i].finalScriptSig
    if (finalScriptSig == null || finalScriptSig.length === 0) {
      throw new Error(`PSBT input ${i} is not finalized`)
    }
    tx.inputs[i].scriptSig = cloneBytes(finalScriptSig)
  }
  const bytes = serializeRawTx(tx)
  return { bytes, hex: bytesToHex(bytes), txid: computeTxid(bytes) }
}

export function finalizePsbt(psbt: Psbt): {
  psbt: Psbt
  complete: boolean
  rawTxHex: string | null
  txid: string | null
} {
  const tx = parseRawTx(psbt.unsignedTx)
  const next: Psbt = {
    ...psbt,
    inputs: psbt.inputs.map(inp => ({
      ...inp,
      partialSigs: inp.partialSigs.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
      bip32Derivations: inp.bip32Derivations.map(d => ({
        pubkey: cloneBytes(d.pubkey),
        fingerprint: cloneBytes(d.fingerprint),
        path: [...d.path],
      })),
      unknowns: inp.unknowns.map(e => ({ key: cloneBytes(e.key), value: cloneBytes(e.value) })),
    })),
  }

  for (let i = 0; i < next.inputs.length; i++) {
    if (isInputFinalized(next, i)) continue
    const sig = matchingPartialSig(next, tx, i)
    if (sig == null) continue
    next.inputs[i].finalScriptSig = concatBytes(pushScriptData(sig.value), pushScriptData(sig.key))
    next.inputs[i].partialSigs = []
    next.inputs[i].sighashType = null
    next.inputs[i].redeemScript = null
    next.inputs[i].witnessScript = null
    next.inputs[i].bip32Derivations = []
  }

  const complete = next.inputs.every((_, i) => isInputFinalized(next, i))
  if (!complete) {
    return { psbt: next, complete: false, rawTxHex: null, txid: null }
  }
  const extracted = extractTx(next)
  return { psbt: next, complete: true, rawTxHex: extracted.hex, txid: extracted.txid }
}

export function estimateSignedSize(psbt: Psbt, parsedTx?: ParsedTx): number {
  const tx = parsedTx ?? parseRawTx(psbt.unsignedTx)
  const cloned: ParsedTx = {
    ...tx,
    inputs: tx.inputs.map((inp, idx) => ({
      ...inp,
      scriptSig: psbt.inputs[idx].finalScriptSig ?? new Uint8Array(DUMMY_P2PKH_SCRIPTSIG_BYTES),
    })),
  }
  return serializeRawTx(cloned).length
}

export interface PsbtAnalysisWalletContext {
  network: Network
  ownedRoles?: ReadonlyMap<string, PsbtKeyRole>
  signableAddresses?: ReadonlySet<string>
  lockedOutpoints?: ReadonlySet<string>
}

export function analyzePsbt(psbt: Psbt, context: PsbtAnalysisWalletContext): PsbtAnalysis {
  const tx = parseRawTx(psbt.unsignedTx)
  const unsignedTxid = computeTxid(psbt.unsignedTx)
  const special = isSpecialTx(tx)
  const hasWallet = context.ownedRoles != null

  let totalInputDuffs: bigint | null = 0n
  let unsignedInputCount = 0
  let status: PsbtStatus = 'complete'
  let ownInputSum: bigint | null = 0n
  let signableUnsigned = 0

  const inputs: PsbtInputAnalysis[] = tx.inputs.map((txin, index) => {
    const map = psbt.inputs[index]
    const spent = spentOutputOf(psbt, index, tx)
    const hasPrevTx = spent != null
    const valueDuffs = spent?.value ?? null
    const address = spent ? scriptToAddress(spent.scriptPubKey, context.network) : null
    const signed = isInputFinalized(psbt, index)
    const complete = isInputComplete(psbt, tx, index)
    const role: PsbtKeyRole = address != null ? (context.ownedRoles?.get(address) ?? 'external') : 'external'
    const isMine = role !== 'external'
    const canSign = !special && !signed && !complete && address != null && (context.signableAddresses?.has(address) ?? false)
    const isLocked = context.lockedOutpoints?.has(`${txin.prevTxid}:${txin.vout}`) ?? false

    if (valueDuffs == null) {
      totalInputDuffs = null
      status = 'missingInputInfo'
      if (isMine) ownInputSum = null
    } else {
      if (totalInputDuffs != null) totalInputDuffs += valueDuffs
      if (isMine && ownInputSum != null) ownInputSum += valueDuffs
    }

    if (!signed) unsignedInputCount += 1
    if (status !== 'missingInputInfo' && !complete) status = 'needsSignatures'
    if (canSign) signableUnsigned += 1

    return {
      index,
      txid: txin.prevTxid,
      vout: txin.vout,
      valueDuffs,
      address,
      hasPrevTx,
      signed,
      partialSigCount: map.partialSigs.length,
      canSign,
      isMine,
      keyRole: role,
      isLocked,
      sighashType: map.sighashType,
      bip32Paths: map.bip32Derivations.map(d => formatBip32Path(d.path)),
    }
  })

  let totalOutputDuffs = 0n
  let ownOutputSum = 0n
  const outputs: PsbtOutputAnalysis[] = tx.outputs.map((txout, index) => {
    totalOutputDuffs += txout.value
    const address = scriptToAddress(txout.scriptPubKey, context.network)
    const role = address != null ? (context.ownedRoles?.get(address) ?? 'external') : 'external'
    const isMine = role !== 'external'
    const isChange = role === 'change'
    if (isMine) ownOutputSum += txout.value
    return {
      index,
      valueDuffs: txout.value,
      address,
      scriptHex: bytesToHex(txout.scriptPubKey),
      isMine,
      isChange,
    }
  })

  const feeDuffs = totalInputDuffs != null && totalInputDuffs >= totalOutputDuffs
    ? totalInputDuffs - totalOutputDuffs
    : null

  let walletOutflowDuffs: bigint | null = null
  if (!hasWallet) {
    walletOutflowDuffs = feeDuffs != null ? totalOutputDuffs + feeDuffs : null
  } else if (ownInputSum != null && feeDuffs != null) {
    walletOutflowDuffs = ownInputSum > ownOutputSum ? ownInputSum - ownOutputSum : 0n
  }

  let signability: PsbtSignability
  if (special) {
    signability = 'specialTransaction'
  } else if (!hasWallet) {
    signability = 'noWallet'
  } else if (signableUnsigned > 0) {
    signability = 'canSign'
  } else {
    signability = 'noMatchingKeys'
  }

  const estimatedSizeBytes = estimateSignedSize(psbt, tx)
  const feeRateDuffsPerKb = feeDuffs != null && estimatedSizeBytes > 0
    ? (feeDuffs * 1000n) / BigInt(estimatedSizeBytes)
    : null

  let finalizedTxid: string | null = null
  let finalizedHex: string | null = null
  if (unsignedInputCount === 0 && tx.inputs.length > 0) {
    try {
      const extracted = extractTx(psbt)
      finalizedTxid = extracted.txid
      finalizedHex = extracted.hex
    } catch {
      finalizedTxid = null
      finalizedHex = null
    }
  }

  return {
    unsignedTxid,
    status,
    signability,
    isSpecial: special,
    inputs,
    outputs,
    totalInputDuffs,
    totalOutputDuffs,
    feeDuffs,
    walletOutflowDuffs,
    unsignedInputCount,
    estimatedSizeBytes,
    feeRateDuffsPerKb,
    finalizedTxid,
    finalizedHex,
  }
}
