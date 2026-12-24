import {createCipheriv, createDecipheriv, createHash} from 'node:crypto'
import {secp256k1} from '@noble/curves/secp256k1.js'
import {bytesToHex, concatBytes, hexToBytes} from '@noble/hashes/utils.js'
import {HDKey} from '@scure/bip32'
import {mnemonicToSeedSync} from '@scure/bip39'
import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {COIN_TYPE, HD_VERSIONS} from '../constants/addresses'
import {
  BDB_BTREE_MAGIC,
  BDB_BTREE_VERSION,
  BDB_FLAG_SUBDB,
  BDB_MAX_FILE,
  BDB_MAX_RECORD,
  BDB_MAX_RECORDS,
  BDB_PAGE_HEADER,
  BDB_PAGE_MAX,
  BDB_PAGE_MIN,
  BDB_REC_DELETE,
  BDB_REC_KEYDATA,
  BDB_REC_OVERFLOW,
  BDB_TYPE_INTERNAL,
  BDB_TYPE_LEAF,
  BDB_TYPE_META,
  BDB_TYPE_OVERFLOW,
  CRYPTER_MAX_ROUNDS,
  CRYPTER_SALT_LEN,
  DESCRIPTOR_CHECKSUM_CHARSET,
  DESCRIPTOR_GENERATOR,
  DESCRIPTOR_INPUT_CHARSET,
  DUMP_WALLET_HEADER,
  PSBT_MAGIC_BYTES,
  SQLITE_MAGIC,
  WALLET_FLAG_DESCRIPTORS,
  WIF_PREFIX,
} from '../constants/backup'
import {
  BackupFileKind,
  CoreAddressBookEntry,
  CoreMasterKeyRecord,
  DescriptorImportRequest,
  DumpHdAccount,
  DumpHdSection,
  DumpKeyEntry,
  DumpKeyRole,
  DumpScriptEntry,
  DumpWalletFile,
  ListedDescriptorEntry,
  ParsedCoreWalletDat,
  ParsedDescriptorsWallet,
  PkhDescriptor,
} from '../types/Backup'
import {Network} from '../types/Network'
import {DwBackupError} from './dwBackup'
import {decodeDestination, encodeP2pkhAddress, hash160, sha256d} from './messageSigning'

const DECODER = new TextDecoder('utf-8', {fatal: false})
const ENCODER = new TextEncoder()

// ------------------------------------------------------------ BIP-380 Descriptors

function polymodStep(chk: bigint, value: bigint): bigint {
  const top = chk >> 35n
  let next = ((chk & 0x7_ffff_ffffn) << 5n) ^ value
  for (let i = 0; i < DESCRIPTOR_GENERATOR.length; i++) {
    if (((top >> BigInt(i)) & 1n) === 1n) {
      next ^= DESCRIPTOR_GENERATOR[i]
    }
  }
  return next
}

export function descriptorChecksum(desc: string): string | null {
  let chk = 1n
  let group = 0n
  let grouped = 0
  for (const ch of desc) {
    const pos = DESCRIPTOR_INPUT_CHARSET.indexOf(ch)
    if (pos < 0) return null
    const v = BigInt(pos)
    chk = polymodStep(chk, v & 31n)
    group = group * 3n + (v >> 5n)
    grouped += 1
    if (grouped === 3) {
      chk = polymodStep(chk, group)
      group = 0n
      grouped = 0
    }
  }
  if (grouped > 0) {
    chk = polymodStep(chk, group)
  }
  for (let i = 0; i < 8; i++) {
    chk = polymodStep(chk, 0n)
  }
  const c = chk ^ 1n
  let out = ''
  for (let i = 0; i < 8; i++) {
    const idx = Number((c >> BigInt(5 * (7 - i))) & 31n)
    out += DESCRIPTOR_CHECKSUM_CHARSET[idx]
  }
  return out
}

export function withDescriptorChecksum(desc: string): string | null {
  const sum = descriptorChecksum(desc)
  return sum === null ? null : `${desc}#${sum}`
}

export function stripDescriptorChecksum(input: string): string {
  const hashIdx = input.lastIndexOf('#')
  if (hashIdx < 0) return input
  const body = input.slice(0, hashIdx)
  const sum = input.slice(hashIdx + 1)
  if (descriptorChecksum(body) !== sum) {
    throw new Error('Descriptor checksum mismatch')
  }
  return body
}

export function parsePkhDescriptor(input: string): PkhDescriptor {
  const body = stripDescriptorChecksum(input.trim())
  if (!body.startsWith('pkh(') || !body.endsWith(')')) {
    throw new Error('Unsupported descriptor: expected pkh(...)')
  }
  const inner = body.slice(4, -1)
  if (inner.startsWith('[')) {
    throw new Error('Unsupported descriptor: key origin not allowed')
  }
  const slashIdx = inner.indexOf('/')
  if (slashIdx < 0) {
    throw new Error('Unsupported descriptor: missing derivation path')
  }
  const key = inner.slice(0, slashIdx)
  const rest = inner.slice(slashIdx + 1)
  if (!rest.endsWith('/*')) {
    throw new Error('Unsupported descriptor: not a ranged descriptor')
  }
  const rawPath = rest.slice(0, -2)
  const steps = rawPath.split('/')
  if (steps.length === 0 || !steps.every(s => /^\d+[h']?$/.test(s))) {
    throw new Error(`Unsupported descriptor path: ${rawPath}`)
  }
  return {
    key,
    path: rawPath.replace(/'/g, 'h'),
    isPrivate: key.startsWith('xprv') || key.startsWith('tprv'),
  }
}

export function formatDescriptorWithChecksum(desc: PkhDescriptor): string {
  const body = `pkh(${desc.key}/${desc.path}/*)`
  const sum = descriptorChecksum(body)
  return sum === null ? body : `${body}#${sum}`
}

export function parseImportDescriptorsJson(text: string): ParsedDescriptorsWallet {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Invalid descriptors JSON')
  }
  let entries: ListedDescriptorEntry[]
  if (Array.isArray(raw)) {
    entries = raw as ListedDescriptorEntry[]
  } else if (raw !== null && typeof raw === 'object' && Array.isArray((raw as {descriptors?: unknown}).descriptors)) {
    entries = (raw as {descriptors: ListedDescriptorEntry[]}).descriptors
  } else {
    throw new Error('JSON must be a listdescriptors object or descriptor array')
  }

  let external: PkhDescriptor | null = null
  let change: PkhDescriptor | null = null
  let mnemonic: string | null = null
  let mnemonicPassphrase = ''
  const issued: [number, number] = [0, 0]
  const keys = new Set<string>()
  let otherChains = 0

  for (const entry of entries) {
    if (typeof entry?.desc !== 'string') continue
    const parsed = parsePkhDescriptor(entry.desc)
    keys.add(parsed.key)
    const isInternal = entry.internal === true
    const isCoinJoin = entry.coinjoin === true
    const isActive = entry.active !== false

    if (typeof entry.next_index === 'number' && isActive) {
      if (isInternal) issued[1] = Math.max(issued[1], entry.next_index)
      else issued[0] = Math.max(issued[0], entry.next_index)
    }
    if (mnemonic === null && typeof entry.mnemonic === 'string' && entry.mnemonic.trim()) {
      mnemonic = entry.mnemonic.trim()
      mnemonicPassphrase = typeof entry.mnemonicpassphrase === 'string' ? entry.mnemonicpassphrase : ''
    }
    const isReceivePath = /^44h\/[15]h\/0h\/0$/.test(parsed.path)
    const isChangePath = /^44h\/[15]h\/0h\/1$/.test(parsed.path)
    const isCjPath = /^9h\/[15]h\/4h\/0h\/0$/.test(parsed.path)

    if (isActive && !isInternal && !isCoinJoin && isReceivePath && !external) {
      external = parsed
    } else if (isActive && isInternal && isChangePath && !change) {
      change = parsed
    } else if (!isReceivePath && !isChangePath && !isCjPath) {
      otherChains += 1
    }
  }

  if (!external) {
    throw new Error('No active pkh receive descriptor at 44h/<coin>h/0h/0')
  }
  if (keys.size > 1) {
    throw new Error('Descriptors use more than one master key')
  }
  const network: Network | null = external.key.startsWith('xprv') || external.key.startsWith('xpub')
    ? 'mainnet'
    : external.key.startsWith('tprv') || external.key.startsWith('tpub')
      ? 'testnet'
      : null

  return {external, change, mnemonic, mnemonicPassphrase, issued, otherChains, network}
}

export function buildImportDescriptorsJson(requests: DescriptorImportRequest[]): string {
  const lines = requests.map((req, index) => {
    const desc = formatDescriptorWithChecksum(req.descriptor)
    const ts = req.timestamp === null ? '"now"' : String(req.timestamp)
    const comma = index + 1 < requests.length ? ',' : ''
    return `  {"desc": ${JSON.stringify(desc)}, "timestamp": ${ts}, "active": ${req.active}, "internal": ${req.internal}, "range": [0, ${req.rangeEnd}], "next_index": ${req.nextIndex}}${comma}`
  })
  return `[\n${lines.join('\n')}\n]\n`
}

// ------------------------------------------------------------ WIF codec

export function encodeWif(secret: Uint8Array, network: Network, compressed = true): string {
  const payload = compressed
    ? concatBytes(Uint8Array.of(WIF_PREFIX[network]), secret, Uint8Array.of(0x01))
    : concatBytes(Uint8Array.of(WIF_PREFIX[network]), secret)
  return Base58Check.encode(payload)
}

export function decodeWif(wif: string): {secret: Uint8Array; network: Network; compressed: boolean} | null {
  let decoded: Uint8Array
  try {
    decoded = Base58Check.decode(wif)
  } catch {
    return null
  }
  if (decoded.length !== 33 && decoded.length !== 34) return null
  const prefix = decoded[0]
  const network: Network | null = prefix === WIF_PREFIX.mainnet
    ? 'mainnet'
    : prefix === WIF_PREFIX.testnet
      ? 'testnet'
      : null
  if (!network) return null
  const compressed = decoded.length === 34
  if (compressed && decoded[33] !== 0x01) return null
  return {secret: decoded.slice(1, 33), network, compressed}
}

// ------------------------------------------------------------ dumpwallet codec

export function encodeDumpString(s: string): string {
  const bytes = ENCODER.encode(s)
  let out = ''
  for (const c of bytes) {
    if (c <= 32 || c >= 128 || c === 0x25) {
      out += `%${c.toString(16).padStart(2, '0')}`
    } else {
      out += String.fromCharCode(c)
    }
  }
  return out
}

export function decodeDumpString(s: string): string {
  const b = ENCODER.encode(s)
  const nibble = (c: number): number => {
    const signed = c > 127 ? c - 256 : c
    return (signed >> 6) * 9 + ((signed - 0x30) & 15)
  }
  const out: number[] = []
  for (let i = 0; i < b.length; i++) {
    let c = b[i]
    if (c === 0x25 && i + 2 < b.length) {
      c = ((nibble(b[i + 1]) << 4) | nibble(b[i + 2])) & 0xff
      i += 2
    }
    out.push(c)
  }
  return DECODER.decode(Uint8Array.from(out))
}

export function formatIso8601(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

export function parseDumpWallet(text: string): DumpWalletFile {
  const lines = text.split('\n').map(l => (l.endsWith('\r') ? l.slice(0, -1) : l))
  const createdBy = lines[0]?.startsWith(DUMP_WALLET_HEADER) ? lines[0].slice(DUMP_WALLET_HEADER.length) : null
  if (createdBy === null) {
    throw new Error('Not a dumpwallet file: missing header')
  }
  const createdOn = lines[1]?.startsWith('# * Created on ') ? lines[1].slice('# * Created on '.length) : ''
  const bestRaw = lines[2]?.startsWith('# * Best block at time of backup was ')
    ? lines[2].slice('# * Best block at time of backup was '.length).replace(/\),$/, '')
    : ''
  const parenIdx = bestRaw.indexOf(' (')
  const bestBlockHeight = parenIdx >= 0 ? Number(bestRaw.slice(0, parenIdx)) : 0
  const bestBlockHash = parenIdx >= 0 ? bestRaw.slice(parenIdx + 2) : ''
  const bestBlockTime = lines[3]?.startsWith('#   mined on ') ? lines[3].slice('#   mined on '.length) : ''

  let mnemonic: string | null = null
  let mnemonicPassphrase: string | null = null
  let hdSeedHex: string | null = null
  let xprv: string | null = null
  let xpub: string | null = null
  const accounts: DumpHdAccount[] = []
  let pendingExternal: number | null = null
  const keys: DumpKeyEntry[] = []
  const scripts: DumpScriptEntry[] = []

  for (let i = 4; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    if (line.startsWith('#')) {
      const rest = line.slice(1)
      if (rest.startsWith(' mnemonic passphrase: ')) {
        mnemonicPassphrase = rest.slice(' mnemonic passphrase: '.length)
      } else if (rest.startsWith(' mnemonic: ')) {
        mnemonic = rest.slice(' mnemonic: '.length)
      } else if (rest.startsWith(' HD seed: ')) {
        hdSeedHex = rest.slice(' HD seed: '.length)
      } else if (rest.startsWith(' extended private masterkey: ')) {
        xprv = rest.slice(' extended private masterkey: '.length)
      } else if (rest.startsWith(' extended public masterkey: ')) {
        xpub = rest.slice(' extended public masterkey: '.length)
      } else if (rest.startsWith(' external chain counter: ')) {
        pendingExternal = Number(rest.slice(' external chain counter: '.length))
      } else if (rest.startsWith(' internal chain counter: ')) {
        const internal = Number(rest.slice(' internal chain counter: '.length))
        if (pendingExternal === null) {
          throw new Error(`Line ${i + 1}: internal chain counter without external`)
        }
        accounts.push({external: pendingExternal, internal})
        pendingExternal = null
      } else if (rest.startsWith(' WARNING: ACCOUNT ') && rest.endsWith(' IS MISSING!')) {
        accounts.push({external: 0, internal: 0, missing: true})
      }
      continue
    }

    const commentIdx = line.indexOf(' # ')
    const fields = commentIdx >= 0 ? line.slice(0, commentIdx) : line
    const comment = commentIdx >= 0 ? line.slice(commentIdx + 3) : ''
    const tokens = fields.split(' ')
    if (tokens.length < 2) continue

    let address = ''
    let hdkeypath: string | null = null
    for (const item of comment.split(' ')) {
      if (item.startsWith('addr=')) address = item.slice(5)
      else if (item.startsWith('hdkeypath=')) hdkeypath = item.slice(10)
    }

    if (tokens[0].length % 2 === 0 && /^[0-9a-fA-F]+$/.test(tokens[0])) {
      scripts.push({
        scriptHex: tokens[0],
        time: tokens[1] === '0' ? null : tokens[1],
        address,
      })
      continue
    }

    let role: DumpKeyRole = {kind: 'label', label: ''}
    for (const tok of tokens.slice(2)) {
      if (tok === 'change=1') role = {kind: 'change'}
      else if (tok === 'reserve=1') role = {kind: 'reserve'}
      else if (tok.startsWith('label=')) role = {kind: 'label', label: decodeDumpString(tok.slice(6))}
    }

    keys.push({wif: tokens[0], time: tokens[1], role, address, hdkeypath})
  }

  let hd: DumpHdSection | null = null
  const hdFields = [mnemonic, mnemonicPassphrase, hdSeedHex, xprv, xpub]
  if (hdFields.every(f => f !== null)) {
    hd = {
      mnemonic: mnemonic!,
      mnemonicPassphrase: mnemonicPassphrase!,
      hdSeedHex: hdSeedHex!,
      xprv: xprv!,
      xpub: xpub!,
      accounts,
    }
  } else if (hdFields.some(f => f !== null)) {
    throw new Error('Incomplete HD section in dumpwallet file')
  }

  return {
    header: {createdBy, createdOn, bestBlockHeight, bestBlockHash, bestBlockTime},
    hd,
    keys,
    scripts,
  }
}

export function writeDumpWallet(dump: DumpWalletFile): string {
  const h = dump.header
  const out: string[] = [
    `# Wallet dump created by ${h.createdBy}`,
    `# * Created on ${h.createdOn}`,
    `# * Best block at time of backup was ${h.bestBlockHeight} (${h.bestBlockHash}),`,
    `#   mined on ${h.bestBlockTime}`,
    '',
  ]

  if (dump.hd) {
    out.push(`# mnemonic: ${dump.hd.mnemonic}`)
    out.push(`# mnemonic passphrase: ${dump.hd.mnemonicPassphrase}`)
    out.push('')
    out.push(`# HD seed: ${dump.hd.hdSeedHex}`)
    out.push('')
    out.push(`# extended private masterkey: ${dump.hd.xprv}`)
    out.push(`# extended public masterkey: ${dump.hd.xpub}`)
    out.push('')
    dump.hd.accounts.forEach((acc, i) => {
      if (acc.missing) {
        out.push(`# WARNING: ACCOUNT ${i} IS MISSING!`)
        out.push('')
      } else {
        out.push(`# external chain counter: ${acc.external}`)
        out.push(`# internal chain counter: ${acc.internal}`)
        out.push('')
      }
    })
  }

  for (const k of dump.keys) {
    const role = k.role.kind === 'label'
      ? `label=${encodeDumpString(k.role.label)}`
      : k.role.kind === 'reserve'
        ? 'reserve=1'
        : 'change=1'
    const pathPart = k.hdkeypath ? ` hdkeypath=${k.hdkeypath}` : ''
    out.push(`${k.wif} ${k.time} ${role} # addr=${k.address}${pathPart}`)
  }

  out.push('')
  for (const s of dump.scripts) {
    out.push(`${s.scriptHex} ${s.time ?? '0'} script=1 # addr=${s.address}`)
  }
  out.push('')
  out.push('# End of dump')
  return `${out.join('\n')}\n`
}

// ------------------------------------------------------------ Dash Core CCrypter

export function bytesToKeySha512Aes(
  passphrase: Uint8Array,
  salt: Uint8Array,
  rounds: number,
): {key: Buffer; iv: Buffer} | null {
  if (!Number.isInteger(rounds) || rounds <= 0 || rounds > CRYPTER_MAX_ROUNDS) return null
  if (salt.length !== CRYPTER_SALT_LEN) return null
  let digest = createHash('sha512').update(passphrase).update(salt).digest()
  for (let i = 1; i < rounds; i++) {
    digest = createHash('sha512').update(digest).digest()
  }
  try {
    return {
      key: Buffer.from(digest.subarray(0, 32)),
      iv: Buffer.from(digest.subarray(32, 48)),
    }
  } finally {
    digest.fill(0)
  }
}

export function aesCbcEncrypt(key: Uint8Array, iv: Uint8Array, plain: Uint8Array): Buffer {
  const cipher = createCipheriv('aes-256-cbc', key, iv)
  return Buffer.concat([cipher.update(plain), cipher.final()])
}

export function aesCbcDecrypt(key: Uint8Array, iv: Uint8Array, ct: Uint8Array): Buffer | null {
  if (ct.length === 0 || ct.length % 16 !== 0) return null
  try {
    const decipher = createDecipheriv('aes-256-cbc', key, iv)
    return Buffer.concat([decipher.update(ct), decipher.final()])
  } catch {
    return null
  }
}

export function decryptMasterKey(record: CoreMasterKeyRecord, passphrase: Uint8Array): Buffer | null {
  if (record.derivationMethod !== 0) return null
  const derived = bytesToKeySha512Aes(passphrase, record.salt, record.rounds)
  if (!derived) return null
  try {
    const plain = aesCbcDecrypt(derived.key, derived.iv, record.cryptedKey)
    if (!plain || plain.length !== 32) {
      plain?.fill(0)
      return null
    }
    return plain
  } finally {
    derived.key.fill(0)
    derived.iv.fill(0)
  }
}

export function pubkeyIv(pubkey: Uint8Array): Uint8Array {
  return sha256d(pubkey).subarray(0, 16)
}

export function decryptCoreSecret(masterKey: Uint8Array, ct: Uint8Array, pubkey: Uint8Array): Buffer | null {
  return aesCbcDecrypt(masterKey, pubkeyIv(pubkey), ct)
}

// ------------------------------------------------------------ Core Serialization Reader

class CoreReader {
  private buf: Uint8Array
  private pos = 0

  constructor(buf: Uint8Array) {
    this.buf = buf
  }

  get remaining(): number {
    return this.buf.length - this.pos
  }

  take(n: number): Uint8Array | null {
    if (n < 0 || this.pos + n > this.buf.length) return null
    const slice = this.buf.subarray(this.pos, this.pos + n)
    this.pos += n
    return slice
  }

  compactSize(): number | null {
    const first = this.take(1)?.[0]
    if (first === undefined) return null
    let n: number
    if (first < 253) {
      n = first
    } else if (first === 253) {
      const b = this.take(2)
      if (!b) return null
      n = new DataView(b.buffer, b.byteOffset, 2).getUint16(0, true)
    } else if (first === 254) {
      const b = this.take(4)
      if (!b) return null
      n = new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true)
    } else {
      const b = this.take(8)
      if (!b) return null
      const big = new DataView(b.buffer, b.byteOffset, 8).getBigUint64(0, true)
      if (big > BigInt(BDB_MAX_RECORD)) return null
      n = Number(big)
    }
    return n <= BDB_MAX_RECORD ? n : null
  }

  bytes(): Uint8Array | null {
    const len = this.compactSize()
    if (len === null) return null
    return this.take(len)
  }

  str(): string | null {
    const b = this.bytes()
    return b === null ? null : DECODER.decode(b)
  }

  u32(): number | null {
    const b = this.take(4)
    return b ? new DataView(b.buffer, b.byteOffset, 4).getUint32(0, true) : null
  }

  u64(): bigint | null {
    const b = this.take(8)
    return b ? new DataView(b.buffer, b.byteOffset, 8).getBigUint64(0, true) : null
  }

  bool(): boolean | null {
    const b = this.take(1)?.[0]
    if (b === 0) return false
    if (b === 1) return true
    return null
  }

  hash256(): Uint8Array | null {
    return this.take(32)
  }
}

export function parseDerPrivateKey(der: Uint8Array): Uint8Array | null {
  const r = new CoreReader(der)
  if (r.take(1)?.[0] !== 0x30) return null
  const lenb = r.take(1)?.[0]
  if (lenb === undefined || (lenb & 0x80) === 0) return null
  const lenBytesCount = lenb & 0x7f
  if (lenBytesCount < 1 || lenBytesCount > 2) return null
  const lenBytes = r.take(lenBytesCount)
  if (!lenBytes) return null
  let seqLen = 0
  for (const byte of lenBytes) seqLen = (seqLen << 8) | byte
  const body = r.take(seqLen)
  if (!body) return null
  const b = new CoreReader(body)
  const head = b.take(4)
  if (!head || head[0] !== 0x02 || head[1] !== 0x01 || head[2] !== 0x01 || head[3] !== 0x04) {
    return null
  }
  const oslen = b.take(1)?.[0]
  if (oslen === undefined || oslen > 32) return null
  const os = b.take(oslen)
  if (!os) return null
  const out = new Uint8Array(32)
  out.set(os, 32 - oslen)
  return out
}

// ------------------------------------------------------------ Berkeley DB 4.8 B-tree Reader

interface BdbMeta {
  swap: boolean
  pageSize: number
  lastPage: number
  root: number
}

interface BdbPageHead {
  pageNum: number
  nextPage: number
  entries: number
  hfOffset: number
  level: number
  kind: number
}

type BdbItem =
  | {tag: 'data'; deleted: boolean; data: Uint8Array}
  | {tag: 'overflow'; deleted: boolean; page: number; len: number}
  | {tag: 'child'; deleted: boolean; page: number}

function swap32(v: number): number {
  return (((v & 0xff) << 24) | ((v & 0xff00) << 8) | ((v >>> 8) & 0xff00) | ((v >>> 24) & 0xff)) >>> 0
}

function u32At(page: Uint8Array, off: number, swap: boolean): number {
  if (off + 4 > page.length) throw new DwBackupError('corrupt', 'Truncated Berkeley DB page')
  const v = new DataView(page.buffer, page.byteOffset + off, 4).getUint32(0, true)
  return swap ? swap32(v) : v
}

function u16At(page: Uint8Array, off: number, swap: boolean): number {
  if (off + 2 > page.length) throw new DwBackupError('corrupt', 'Truncated Berkeley DB page')
  const v = new DataView(page.buffer, page.byteOffset + off, 2).getUint16(0, true)
  return swap ? (((v & 0xff) << 8) | ((v >>> 8) & 0xff)) : v
}

function readBdbMeta(page: Uint8Array, expected: number): BdbMeta {
  if (page.length < 92) throw new DwBackupError('corrupt', 'Truncated Berkeley DB meta page')
  const magic = new DataView(page.buffer, page.byteOffset + 12, 4).getUint32(0, true)
  let swap: boolean
  if (magic === BDB_BTREE_MAGIC) swap = false
  else if (magic === swap32(BDB_BTREE_MAGIC)) swap = true
  else throw new DwBackupError('corrupt', 'Not a Berkeley DB file')

  const pageNum = u32At(page, 8, swap)
  const version = u32At(page, 16, swap)
  const pageSize = u32At(page, 20, swap)
  const encrypt = page[24]
  const kind = page[25]
  const lastPage = u32At(page, 32, swap)
  const flags = u32At(page, 48, swap)
  const root = u32At(page, 88, swap)

  if (pageNum !== expected) throw new DwBackupError('corrupt', 'Meta page number mismatch')
  if (version !== BDB_BTREE_VERSION) throw new DwBackupError('corrupt', 'Unsupported Berkeley DB version')
  if (pageSize < BDB_PAGE_MIN || pageSize > BDB_PAGE_MAX || (pageSize & (pageSize - 1)) !== 0) {
    throw new DwBackupError('corrupt', 'Invalid Berkeley DB page size')
  }
  if (kind !== BDB_TYPE_META) throw new DwBackupError('corrupt', 'Not a Berkeley DB btree database')
  if (flags !== BDB_FLAG_SUBDB) throw new DwBackupError('corrupt', 'Unexpected Berkeley DB flags')
  if (encrypt !== 0) throw new DwBackupError('corrupt', 'Berkeley DB encryption is not supported')

  return {swap, pageSize, lastPage, root}
}

function bdbPage(file: Uint8Array, pageSize: number, n: number): Uint8Array {
  const start = n * pageSize
  const end = start + pageSize
  if (n < 0 || end > file.length) throw new DwBackupError('corrupt', 'Berkeley DB page past end of file')
  return file.subarray(start, end)
}

function assertLsnReset(page: Uint8Array, swap: boolean): void {
  const fileNum = u32At(page, 0, swap)
  const off = u32At(page, 4, swap)
  if (fileNum !== 0 || off !== 1) {
    throw new DwBackupError('corrupt', 'Wallet file is not flushed; close Dash Core and retry')
  }
}

function readBdbHead(page: Uint8Array, expected: number, swap: boolean): BdbPageHead {
  const pageNum = u32At(page, 8, swap)
  const nextPage = u32At(page, 16, swap)
  const entries = u16At(page, 20, swap)
  const hfOffset = u16At(page, 22, swap)
  const level = page[24]
  const kind = page[25]
  if (pageNum !== expected) throw new DwBackupError('corrupt', 'Berkeley DB page number mismatch')
  const isOverflow = kind === BDB_TYPE_OVERFLOW
  if ((isOverflow && level !== 0) || (!isOverflow && level < 1)) {
    throw new DwBackupError('corrupt', 'Bad Berkeley DB btree level')
  }
  return {pageNum, nextPage, entries, hfOffset, level, kind}
}

function readBdbItems(page: Uint8Array, head: BdbPageHead, swap: boolean, internal: boolean): BdbItem[] {
  const indexEnd = BDB_PAGE_HEADER + head.entries * 2
  if (indexEnd > page.length) throw new DwBackupError('corrupt', 'Berkeley DB page entries overflow')
  const items: BdbItem[] = []
  for (let i = 0; i < head.entries; i++) {
    const index = u16At(page, BDB_PAGE_HEADER + i * 2, swap)
    if (index < BDB_PAGE_HEADER + (i + 1) * 2 || index + 3 > page.length) {
      throw new DwBackupError('corrupt', 'Invalid Berkeley DB record offset')
    }
    const len = u16At(page, index, swap)
    const typeByte = page[index + 2]
    const deleted = (typeByte & BDB_REC_DELETE) !== 0
    const kind = typeByte & ~BDB_REC_DELETE
    const body = index + 3
    if (internal) {
      if (kind !== BDB_REC_KEYDATA) throw new DwBackupError('corrupt', 'Unknown internal record type')
      if (body + 9 + len > page.length) throw new DwBackupError('corrupt', 'Internal record past page end')
      items.push({tag: 'child', deleted, page: u32At(page, body + 1, swap)})
    } else if (kind === BDB_REC_KEYDATA) {
      if (body + len > page.length) throw new DwBackupError('corrupt', 'Leaf record past page end')
      items.push({tag: 'data', deleted, data: page.subarray(body, body + len)})
    } else if (kind === BDB_REC_OVERFLOW) {
      if (body + 9 > page.length) throw new DwBackupError('corrupt', 'Truncated overflow record')
      items.push({
        tag: 'overflow',
        deleted,
        page: u32At(page, body + 1, swap),
        len: u32At(page, body + 5, swap),
      })
    } else {
      throw new DwBackupError('corrupt', 'Unknown leaf record type')
    }
  }
  return items
}

function readOverflowBytes(
  file: Uint8Array,
  meta: BdbMeta,
  seen: Uint8Array,
  first: number,
  want: number,
): Uint8Array {
  if (want > BDB_MAX_RECORD || want > file.length) {
    throw new DwBackupError('corrupt', 'Overflow record exceeds limit')
  }
  const out = new Uint8Array(want)
  let written = 0
  let next = first
  while (next !== 0 && written < want) {
    if (next > meta.lastPage) throw new DwBackupError('corrupt', 'Overflow page past end of file')
    if (seen[next] !== 0) throw new DwBackupError('corrupt', 'Overflow page cycle detected')
    seen[next] = 1
    const pg = bdbPage(file, meta.pageSize, next)
    assertLsnReset(pg, meta.swap)
    const head = readBdbHead(pg, next, meta.swap)
    if (head.kind !== BDB_TYPE_OVERFLOW) throw new DwBackupError('corrupt', 'Invalid overflow page type')
    const n = head.hfOffset
    if (n === 0 || BDB_PAGE_HEADER + n > pg.length || n > want - written) {
      throw new DwBackupError('corrupt', 'Invalid overflow page length')
    }
    out.set(pg.subarray(BDB_PAGE_HEADER, BDB_PAGE_HEADER + n), written)
    written += n
    next = head.nextPage
  }
  if (written !== want) throw new DwBackupError('corrupt', 'Truncated overflow record')
  return out
}

export function readBdbPairs(file: Uint8Array): Array<[Uint8Array, Uint8Array]> {
  if (file.length > BDB_MAX_FILE) {
    throw new DwBackupError('corrupt', 'Wallet file exceeds maximum supported size')
  }
  if (file.length < BDB_PAGE_MIN) {
    throw new DwBackupError('corrupt', 'Not a Berkeley DB file')
  }
  const outer = readBdbMeta(file, 0)
  if (outer.pageSize > file.length || file.length % outer.pageSize !== 0) {
    throw new DwBackupError('corrupt', 'Wallet file is not a whole number of pages')
  }
  const totalPages = file.length / outer.pageSize
  if (totalPages === 0 || outer.lastPage !== totalPages - 1) {
    throw new DwBackupError('corrupt', 'Last page number does not match file size')
  }
  for (let n = 0; n <= outer.lastPage; n++) {
    assertLsnReset(bdbPage(file, outer.pageSize, n), outer.swap)
  }
  if (outer.root > outer.lastPage) throw new DwBackupError('corrupt', 'Outer root page past end of file')

  const rootBytes = bdbPage(file, outer.pageSize, outer.root)
  const rootHead = readBdbHead(rootBytes, outer.root, outer.swap)
  if (rootHead.kind !== BDB_TYPE_LEAF || rootHead.entries !== 2) {
    throw new DwBackupError('corrupt', 'Unexpected outer database root layout')
  }
  const outerItems = readBdbItems(rootBytes, rootHead, outer.swap, false)
  const nameItem = outerItems[0]
  const locItem = outerItems[1]
  if (nameItem.tag !== 'data' || nameItem.deleted || locItem.tag !== 'data' || locItem.deleted) {
    throw new DwBackupError('corrupt', 'Subdatabase entry is not inline')
  }
  if (DECODER.decode(nameItem.data) !== 'main' || locItem.data.length !== 4) {
    throw new DwBackupError('corrupt', 'Missing main subdatabase')
  }
  const mainPage = new DataView(locItem.data.buffer, locItem.data.byteOffset, 4).getUint32(0, false)
  if (mainPage > outer.lastPage) throw new DwBackupError('corrupt', 'Subdatabase page past end of file')

  const inner = readBdbMeta(bdbPage(file, outer.pageSize, mainPage), mainPage)
  if (inner.pageSize !== outer.pageSize || inner.swap !== outer.swap) {
    throw new DwBackupError('corrupt', 'Subdatabase page format mismatch')
  }
  if (inner.root > outer.lastPage) throw new DwBackupError('corrupt', 'Subdatabase root past end of file')

  const records: Array<[Uint8Array, Uint8Array]> = []
  let stored = 0
  const seen = new Uint8Array(outer.lastPage + 1)
  seen[inner.root] = 1
  const stack: number[] = [inner.root]

  while (stack.length > 0) {
    const n = stack.pop()!
    const pg = bdbPage(file, inner.pageSize, n)
    const head = readBdbHead(pg, n, inner.swap)
    if (head.kind === BDB_TYPE_INTERNAL) {
      const items = readBdbItems(pg, head, inner.swap, true)
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i]
        if (item.tag !== 'child' || item.deleted) continue
        if (item.page > outer.lastPage) throw new DwBackupError('corrupt', 'Child page past end of file')
        if (seen[item.page] !== 0) throw new DwBackupError('corrupt', 'Berkeley DB btree cycle detected')
        seen[item.page] = 1
        stack.push(item.page)
      }
    } else if (head.kind === BDB_TYPE_LEAF) {
      const items = readBdbItems(pg, head, inner.swap, false)
      if (items.length % 2 !== 0) throw new DwBackupError('corrupt', 'Leaf page has odd record count')
      for (let i = 0; i < items.length; i += 2) {
        const kItem = items[i]
        const vItem = items[i + 1]
        if (kItem.tag === 'child' || vItem.tag === 'child') {
          throw new DwBackupError('corrupt', 'Internal record on leaf page')
        }
        if (kItem.deleted || vItem.deleted) continue
        const key = kItem.tag === 'data'
          ? kItem.data.slice()
          : readOverflowBytes(file, outer, seen, kItem.page, kItem.len)
        const value = vItem.tag === 'data'
          ? vItem.data.slice()
          : readOverflowBytes(file, outer, seen, vItem.page, vItem.len)
        stored += key.length + value.length
        if (stored > file.length || records.length >= BDB_MAX_RECORDS) {
          throw new DwBackupError('corrupt', 'Too many Berkeley DB records')
        }
        records.push([key, value])
      }
    } else {
      throw new DwBackupError('corrupt', 'Unexpected Berkeley DB page type')
    }
  }
  return records
}

// ------------------------------------------------------------ Core wallet.dat Record Parser

interface ParsedLegacyChain {
  id: Uint8Array
  crypted: boolean
  seed: Uint8Array
  mnemonic: Uint8Array
  mnemonicPassphrase: Uint8Array
}

export function sniffWalletDatContainer(head: Uint8Array): 'sqlite' | 'bdb' | null {
  const sqliteBytes = ENCODER.encode(SQLITE_MAGIC)
  if (head.length >= sqliteBytes.length) {
    let match = true
    for (let i = 0; i < sqliteBytes.length; i++) {
      if (head[i] !== sqliteBytes[i]) {
        match = false
        break
      }
    }
    if (match) return 'sqlite'
  }
  if (head.length >= 16) {
    const view = new DataView(head.buffer, head.byteOffset + 12, 4)
    if (view.getUint32(0, true) === BDB_BTREE_MAGIC || view.getUint32(0, false) === BDB_BTREE_MAGIC) {
      return 'bdb'
    }
  }
  return null
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function parseCoreWalletRecords(
  pairs: Array<[Uint8Array, Uint8Array]>,
  passphrase?: string | null,
): ParsedCoreWalletDat {
  let flags = 0n
  const masterKeys: CoreMasterKeyRecord[] = []
  let legacyChain: ParsedLegacyChain | null = null
  const names = new Map<string, string>()
  const purposes = new Map<string, string>()
  const plainKeys: Array<{pubkey: Uint8Array; secret: Uint8Array}> = []
  const cryptedKeys: Array<{pubkey: Uint8Array; secret: Uint8Array}> = []
  const hdPubkeys = new Set<string>()
  const descriptorStrings: string[] = []
  let scriptsCount = 0

  for (const [k, v] of pairs) {
    const kr = new CoreReader(k)
    const tag = kr.str()
    if (!tag) continue
    const vr = new CoreReader(v)

    if (tag === 'flags') {
      const f = vr.u64()
      if (f !== null) flags = f
    } else if (tag === 'mkey') {
      const cryptedKey = vr.bytes()
      const salt = vr.bytes()
      const derivationMethod = vr.u32()
      const rounds = vr.u32()
      const otherParams = vr.bytes() ?? new Uint8Array(0)
      if (cryptedKey && salt && derivationMethod !== null && rounds !== null) {
        masterKeys.push({cryptedKey, salt, derivationMethod, rounds, otherParams})
      }
    } else if (tag === 'hdchain' || tag === 'chdchain') {
      const crypted = tag === 'chdchain'
      const version = vr.u32()
      const id = vr.hash256()
      const _externalChainCounter = vr.u32()
      void _externalChainCounter
      const seed = vr.bytes()
      const mnemonic = vr.bytes() ?? new Uint8Array(0)
      const mnemonicPassphrase = vr.bytes() ?? new Uint8Array(0)
      if (version !== null && id && seed) {
        legacyChain = {id, crypted, seed, mnemonic, mnemonicPassphrase}
      }
    } else if (tag === 'name') {
      const addr = kr.str()
      const label = vr.str()
      if (addr !== null && label !== null) names.set(addr, label)
    } else if (tag === 'purpose') {
      const addr = kr.str()
      const purpose = vr.str()
      if (addr !== null && purpose !== null) purposes.set(addr, purpose)
    } else if (tag === 'key') {
      const pubkey = kr.bytes()
      const priv = vr.bytes()
      if (pubkey && priv) plainKeys.push({pubkey, secret: priv})
    } else if (tag === 'ckey') {
      const pubkey = kr.bytes()
      const ct = vr.bytes()
      if (pubkey && ct) cryptedKeys.push({pubkey, secret: ct})
    } else if (tag === 'hdpubkey') {
      const pubkey = kr.bytes()
      if (pubkey) hdPubkeys.add(bytesToHex(pubkey))
    } else if (tag === 'walletdescriptor') {
      const desc = vr.str()
      if (desc) descriptorStrings.push(desc)
    } else if (tag === 'cscript' || tag === 'watchs') {
      scriptsCount += 1
    }
  }

  const isDescriptorWallet = (flags & WALLET_FLAG_DESCRIPTORS) !== 0n
  const encrypted = masterKeys.length > 0 || cryptedKeys.length > 0 || (legacyChain?.crypted ?? false)
  const addressBook: CoreAddressBookEntry[] = []
  let hasMainnetAddr = false
  let hasTestnetAddr = false

  for (const [address, label] of names.entries()) {
    addressBook.push({address, label, purpose: purposes.get(address) ?? null})
    if (decodeDestination(address, 'mainnet').kind !== 'invalid') hasMainnetAddr = true
    if (decodeDestination(address, 'testnet').kind !== 'invalid') hasTestnetAddr = true
  }

  let network: Network | null = null
  if (hasMainnetAddr && !hasTestnetAddr) network = 'mainnet'
  else if (hasTestnetAddr && !hasMainnetAddr) network = 'testnet'

  let mnemonic: string | null = null
  let mnemonicPassphrase = ''
  let hdSeedHex: string | null = null

  if (legacyChain) {
    let masterKey: Buffer | null = null
    if (legacyChain.crypted) {
      if (!passphrase) {
        throw new DwBackupError('passphrase_required', 'Wallet passphrase is required to decrypt wallet.dat')
      }
      const totalRounds = masterKeys.reduce((sum, mk) => sum + mk.rounds, 0)
      if (totalRounds > CRYPTER_MAX_ROUNDS) {
        throw new DwBackupError('corrupt', 'Master key derivation rounds exceed safe limit')
      }
      const passBytes = ENCODER.encode(passphrase)
      const iv = legacyChain.id.subarray(0, 16)
      for (const mk of masterKeys) {
        const candidate = decryptMasterKey(mk, passBytes)
        if (!candidate) continue
        const decryptedSeed = aesCbcDecrypt(candidate, iv, legacyChain.seed)
        if (decryptedSeed && bytesEqual(sha256d(decryptedSeed), legacyChain.id)) {
          masterKey = candidate
          hdSeedHex = bytesToHex(decryptedSeed)
          decryptedSeed.fill(0)
          break
        }
        candidate.fill(0)
      }
      if (!masterKey) {
        throw new DwBackupError('wrong_passphrase', 'Incorrect wallet.dat passphrase')
      }
      try {
        if (legacyChain.mnemonic.length > 0) {
          const plainMnemonic = aesCbcDecrypt(masterKey, iv, legacyChain.mnemonic)
          if (!plainMnemonic) throw new DwBackupError('corrupt', 'Failed to decrypt HD mnemonic')
          mnemonic = DECODER.decode(plainMnemonic).trim() || null
          plainMnemonic.fill(0)
        }
        if (legacyChain.mnemonicPassphrase.length > 0) {
          const plainMp = aesCbcDecrypt(masterKey, iv, legacyChain.mnemonicPassphrase)
          if (!plainMp) throw new DwBackupError('corrupt', 'Failed to decrypt HD mnemonic passphrase')
          mnemonicPassphrase = DECODER.decode(plainMp)
          plainMp.fill(0)
        }
      } finally {
        masterKey.fill(0)
      }
    } else {
      if (!bytesEqual(sha256d(legacyChain.seed), legacyChain.id)) {
        throw new DwBackupError('corrupt', 'HD seed does not match chain ID')
      }
      hdSeedHex = bytesToHex(legacyChain.seed)
      if (legacyChain.mnemonic.length > 0) {
        mnemonic = DECODER.decode(legacyChain.mnemonic).trim() || null
      }
      if (legacyChain.mnemonicPassphrase.length > 0) {
        mnemonicPassphrase = DECODER.decode(legacyChain.mnemonicPassphrase)
      }
    }
  } else if (encrypted && cryptedKeys.length > 0 && passphrase !== undefined && passphrase !== null) {
    if (!passphrase) {
      throw new DwBackupError('passphrase_required', 'Wallet passphrase is required to decrypt wallet.dat')
    }
    const passBytes = ENCODER.encode(passphrase)
    const first = cryptedKeys[0]
    let valid = false
    for (const mk of masterKeys) {
      const candidate = decryptMasterKey(mk, passBytes)
      if (!candidate) continue
      const secret = decryptCoreSecret(candidate, first.secret, first.pubkey)
      candidate.fill(0)
      if (secret && secret.length === 32) {
        const pub = secp256k1.getPublicKey(secret, first.pubkey.length === 33)
        secret.fill(0)
        if (bytesEqual(pub, first.pubkey)) {
          valid = true
          break
        }
      }
    }
    if (!valid) {
      throw new DwBackupError('wrong_passphrase', 'Incorrect wallet.dat passphrase')
    }
  }

  const allKeyPubs = [...plainKeys.map(k => k.pubkey), ...cryptedKeys.map(k => k.pubkey)]
  const looseKeys = allKeyPubs.filter(pub => !hdPubkeys.has(bytesToHex(pub))).length

  return {
    encrypted,
    isDescriptorWallet,
    hasHd: legacyChain !== null || descriptorStrings.length > 0,
    network,
    mnemonic,
    mnemonicPassphrase,
    hdSeedHex,
    keysCount: plainKeys.length + cryptedKeys.length,
    looseKeys,
    scriptsCount,
    addressBook,
  }
}

export function parseWalletDatBdb(bytes: Uint8Array, passphrase?: string | null): ParsedCoreWalletDat {
  const pairs = readBdbPairs(bytes)
  return parseCoreWalletRecords(pairs, passphrase)
}

// ------------------------------------------------------------ File Kind Detection

export function detectWalletFileKind(bytes: Uint8Array): BackupFileKind {
  if (bytes.length === 0) return 'unknown'
  const container = sniffWalletDatContainer(bytes)
  if (container === 'sqlite') return 'walletDatSqlite'
  if (container === 'bdb') return 'walletDatBdb'
  if (bytes.length >= PSBT_MAGIC_BYTES.length && PSBT_MAGIC_BYTES.every((b, i) => bytes[i] === b)) {
    return 'psbt'
  }
  const headText = DECODER.decode(bytes.subarray(0, Math.min(bytes.length, 4096)))
  if (headText.startsWith('DWBACKUP ')) return 'dwBackup'
  if (headText.startsWith(DUMP_WALLET_HEADER)) return 'dumpWallet'
  const trimmed = headText.trimStart()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const fullText = DECODER.decode(bytes)
      const parsed = JSON.parse(fullText)
      if (
        (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0]?.desc === 'string') ||
        (parsed !== null && typeof parsed === 'object' && Array.isArray(parsed.descriptors))
      ) {
        return 'importDescriptorsJson'
      }
    } catch {
      return 'unknown'
    }
  }
  return 'unknown'
}

// ------------------------------------------------------------ Export Builder

export interface BuildDashCoreExportInput {
  mnemonic: string
  network: Network
  receivingCount: number
  changeCount: number
  addressLabels: Map<string, string>
  appVersion?: string
  nowSec?: number
}

export function buildDashCoreDumpWallet(input: BuildDashCoreExportInput): {content: string; keyCount: number} {
  const seed = mnemonicToSeedSync(input.mnemonic.trim())
  const versions = HD_VERSIONS[input.network]
  const master = HDKey.fromMasterSeed(seed, versions)
  const coinType = COIN_TYPE[input.network]
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000)
  const isoNow = formatIso8601(nowSec)

  const keys: DumpKeyEntry[] = []
  for (const [isChange, count] of [[false, input.receivingCount], [true, input.changeCount]] as const) {
    const chain = isChange ? 1 : 0
    for (let i = 0; i < count; i++) {
      const path = `m/44'/${coinType}'/0'/${chain}/${i}`
      const derived = master.derive(path)
      if (!derived.privateKey || !derived.publicKey) continue
      const address = encodeP2pkhAddress(hash160(derived.publicKey), input.network)
      const label = input.addressLabels.get(address)
      const role: DumpKeyRole = isChange
        ? {kind: 'change'}
        : label !== undefined
          ? {kind: 'label', label}
          : {kind: 'reserve'}
      keys.push({
        wif: encodeWif(derived.privateKey, input.network, true),
        time: isoNow,
        role,
        address,
        hdkeypath: path,
      })
    }
  }

  const hd: DumpHdSection = {
    mnemonic: input.mnemonic.trim(),
    mnemonicPassphrase: '',
    hdSeedHex: bytesToHex(seed),
    xprv: master.privateExtendedKey,
    xpub: master.publicExtendedKey,
    accounts: [{external: input.receivingCount, internal: input.changeCount}],
  }

  const dump: DumpWalletFile = {
    header: {
      createdBy: `Dash Desktop Wallet ${input.appVersion ?? '1.1.0'}`,
      createdOn: isoNow,
      bestBlockHeight: 0,
      bestBlockHash: '0'.repeat(64),
      bestBlockTime: isoNow,
    },
    hd,
    keys,
    scripts: [],
  }

  return {content: writeDumpWallet(dump), keyCount: keys.length}
}

export function buildDashCoreDescriptorsExport(input: BuildDashCoreExportInput): {content: string; keyCount: number} {
  const seed = mnemonicToSeedSync(input.mnemonic.trim())
  const versions = HD_VERSIONS[input.network]
  const master = HDKey.fromMasterSeed(seed, versions)
  const coinType = COIN_TYPE[input.network]
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000)

  const receiveRange = Math.max(999, input.receivingCount + 99)
  const changeRange = Math.max(999, input.changeCount + 99)

  const requests: DescriptorImportRequest[] = [
    {
      descriptor: {
        key: master.privateExtendedKey,
        path: `44h/${coinType}h/0h/0`,
        isPrivate: true,
      },
      timestamp: nowSec,
      active: true,
      internal: false,
      rangeEnd: receiveRange,
      nextIndex: input.receivingCount,
    },
    {
      descriptor: {
        key: master.privateExtendedKey,
        path: `44h/${coinType}h/0h/1`,
        isPrivate: true,
      },
      timestamp: nowSec,
      active: true,
      internal: true,
      rangeEnd: changeRange,
      nextIndex: input.changeCount,
    },
  ]

  return {
    content: buildImportDescriptorsJson(requests),
    keyCount: input.receivingCount + input.changeCount,
  }
}

export function verifyHdSeedHex(seedHex: string): Uint8Array {
  if (!/^[0-9a-fA-F]{128}$/.test(seedHex)) {
    throw new Error('HD seed must be 64 bytes (128 hex characters)')
  }
  return hexToBytes(seedHex)
}

export function deriveMasterFingerprint(mnemonic: string, network: Network): string {
  const seed = mnemonicToSeedSync(mnemonic.trim())
  const master = HDKey.fromMasterSeed(seed, HD_VERSIONS[network])
  return hash160(master.publicKey!).subarray(0, 4).reduce((acc, b) => acc + b.toString(16).padStart(2, '0'), '')
}
