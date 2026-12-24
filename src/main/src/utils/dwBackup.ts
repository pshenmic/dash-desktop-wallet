import {createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync} from 'node:crypto'
import {
  BACKUP_AAD_KEK,
  BACKUP_AAD_PAYLOAD,
  BACKUP_AAD_RECORD,
  BACKUP_AAD_SLOT,
  BACKUP_KEY_LEN,
  BACKUP_NONCE_LEN,
  BACKUP_SALT_LEN,
  BACKUP_SCRYPT_MAX_N,
  BACKUP_SCRYPT_MAX_P,
  BACKUP_SCRYPT_MAX_R,
  BACKUP_SCRYPT_MAXMEM,
  BACKUP_SCRYPT_N,
  BACKUP_SCRYPT_P,
  BACKUP_SCRYPT_R,
  BACKUP_TAG_LEN,
  DWBACKUP_BUNDLE_VERSION,
  DWBACKUP_EXTENSION,
  DWBACKUP_FORMAT,
  DWBACKUP_FORMAT_VERSION,
  DWBACKUP_MAGIC,
  DWBACKUP_MAX_FILE_BYTES,
} from '../constants/backup'
import {
  AutomaticBackupEntry,
  DecryptedDwBackup,
  DwBackupBundle,
  DwBackupCiphertext,
  DwBackupContainer,
  DwBackupErrorCode,
  DwBackupHeader,
  DwBackupKdfParams,
  DwBackupPayload,
  EncryptDwBackupInput,
} from '../types/Backup'
import {Network} from '../types/Network'

const ENCODER = new TextEncoder()
const DECODER = new TextDecoder('utf-8', {fatal: true})

export class DwBackupError extends Error {
  readonly code: DwBackupErrorCode

  constructor(code: DwBackupErrorCode, message: string) {
    super(message)
    this.name = 'DwBackupError'
    this.code = code
  }
}

function lengthPrefixedAad(parts: (string | Uint8Array)[]): Buffer {
  const chunks: Buffer[] = []
  for (const part of parts) {
    const buf = typeof part === 'string' ? Buffer.from(part, 'utf8') : Buffer.from(part)
    const len = Buffer.allocUnsafe(4)
    len.writeUInt32BE(buf.length, 0)
    chunks.push(len, buf)
  }
  return Buffer.concat(chunks)
}

function sha256Concat(...parts: (string | Uint8Array)[]): Buffer {
  const hash = createHash('sha256')
  for (const part of parts) {
    hash.update(part)
  }
  return hash.digest()
}

function encryptAesGcm(key: Uint8Array, plain: Uint8Array, aad: Uint8Array): DwBackupCiphertext {
  const nonce = randomBytes(BACKUP_NONCE_LEN)
  const cipher = createCipheriv('aes-256-gcm', key, nonce, {authTagLength: BACKUP_TAG_LEN})
  cipher.setAAD(aad)
  const ct = Buffer.concat([cipher.update(plain), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    nonce: nonce.toString('hex'),
    ct: ct.toString('hex'),
    tag: tag.toString('hex'),
  }
}

function decryptAesGcm(key: Uint8Array, box: DwBackupCiphertext, aad: Uint8Array): Buffer {
  if (!isHexString(box.nonce) || !isHexString(box.ct) || !isHexString(box.tag)) {
    throw new DwBackupError('corrupt', 'Malformed ciphertext fields')
  }
  const nonce = Buffer.from(box.nonce, 'hex')
  const ct = Buffer.from(box.ct, 'hex')
  const tag = Buffer.from(box.tag, 'hex')
  if (nonce.length !== BACKUP_NONCE_LEN || tag.length !== BACKUP_TAG_LEN) {
    throw new DwBackupError('corrupt', 'Invalid nonce or auth tag length')
  }
  const decipher = createDecipheriv('aes-256-gcm', key, nonce, {authTagLength: BACKUP_TAG_LEN})
  decipher.setAAD(aad)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()])
}

function isHexString(value: unknown): value is string {
  return typeof value === 'string' && value.length % 2 === 0 && /^[0-9a-fA-F]*$/.test(value)
}

function isCiphertextBox(value: unknown): value is DwBackupCiphertext {
  if (typeof value !== 'object' || value === null) return false
  const box = value as Record<string, unknown>
  return isHexString(box.nonce) && isHexString(box.ct) && isHexString(box.tag)
}

function isNetwork(value: unknown): value is Network {
  return value === 'mainnet' || value === 'testnet'
}

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0
}

function validateKdfParams(kdf: unknown): DwBackupKdfParams {
  if (typeof kdf !== 'object' || kdf === null) {
    throw new DwBackupError('corrupt', 'Missing KDF parameters')
  }
  const obj = kdf as Record<string, unknown>
  if (obj.algorithm !== 'scrypt') {
    throw new DwBackupError('corrupt', 'Unsupported KDF algorithm')
  }
  const n = obj.n
  const r = obj.r
  const p = obj.p
  if (
    typeof n !== 'number' || typeof r !== 'number' || typeof p !== 'number' ||
    !isPowerOfTwo(n) || n < 1024 || n > BACKUP_SCRYPT_MAX_N ||
    !Number.isInteger(r) || r < 1 || r > BACKUP_SCRYPT_MAX_R ||
    !Number.isInteger(p) || p < 1 || p > BACKUP_SCRYPT_MAX_P
  ) {
    throw new DwBackupError('corrupt', 'KDF parameters out of safe bounds')
  }
  return {algorithm: 'scrypt', n, r, p}
}

function deriveKek(passphrase: string, salt: Uint8Array, kdf: DwBackupKdfParams): Buffer {
  const maxmem = Math.max(BACKUP_SCRYPT_MAXMEM, 128 * kdf.n * kdf.r * 2)
  const raw = scryptSync(passphrase, salt, BACKUP_KEY_LEN, {
    N: kdf.n,
    r: kdf.r,
    p: kdf.p,
    maxmem,
  })
  try {
    return sha256Concat(BACKUP_AAD_KEK, raw)
  } finally {
    raw.fill(0)
  }
}

export function encodeBackupValue(value: unknown): unknown {
  if (value instanceof Uint8Array) {
    return {__dwBytes: Buffer.from(value).toString('base64')}
  }
  if (typeof value === 'bigint') {
    return {__dwBigInt: value.toString()}
  }
  if (Array.isArray(value)) {
    return value.map(encodeBackupValue)
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = encodeBackupValue(v)
    }
    return out
  }
  return value
}

export function decodeBackupValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(decodeBackupValue)
  }
  if (value !== null && typeof value === 'object') {
    const rec = value as Record<string, unknown>
    const keys = Object.keys(rec)
    if (keys.length === 1 && keys[0] === '__dwBytes' && typeof rec.__dwBytes === 'string') {
      return Buffer.from(rec.__dwBytes, 'base64')
    }
    if (keys.length === 1 && keys[0] === '__dwBigInt' && typeof rec.__dwBigInt === 'string') {
      return BigInt(rec.__dwBigInt)
    }
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(rec)) {
      out[k] = decodeBackupValue(v)
    }
    return out
  }
  return value
}

export function encryptDwBackup(input: EncryptDwBackupInput): Uint8Array {
  if (!input.passphrase) {
    throw new DwBackupError('passphrase_required', 'Backup passphrase is required')
  }
  if (!input.walletId.trim()) {
    throw new DwBackupError('invalid_argument', 'Wallet ID is required')
  }

  const createdAt = input.createdAt ?? Math.floor(Date.now() / 1000)
  const header: DwBackupHeader = {
    format: DWBACKUP_FORMAT,
    format_version: DWBACKUP_FORMAT_VERSION,
    network: input.network,
    created_at: createdAt,
    wallet_ids: [input.walletId],
    automatic: input.automatic ?? false,
    app_version: input.appVersion ?? '1.1.0',
  }
  const headerLine = JSON.stringify(header)

  const kdf: DwBackupKdfParams = {
    algorithm: 'scrypt',
    n: BACKUP_SCRYPT_N,
    r: BACKUP_SCRYPT_R,
    p: BACKUP_SCRYPT_P,
  }
  const backupKey = randomBytes(BACKUP_KEY_LEN)
  const salt = randomBytes(BACKUP_SALT_LEN)
  const payloadSalt = randomBytes(BACKUP_SALT_LEN)
  const kek = deriveKek(input.passphrase, salt, kdf)

  try {
    const slotAad = lengthPrefixedAad([
      BACKUP_AAD_SLOT,
      input.network,
      JSON.stringify(kdf),
      salt,
    ])
    const wrappedKey = encryptAesGcm(kek, backupKey, slotAad)

    const mnemonicAad = lengthPrefixedAad([
      BACKUP_AAD_RECORD,
      input.network,
      input.walletId,
      'mnemonic',
    ])
    const mnemonicBox = encryptAesGcm(backupKey, ENCODER.encode(input.mnemonic), mnemonicAad)

    const records: DwBackupBundle['records'] = {mnemonic: mnemonicBox}
    if (input.mnemonicPassphrase) {
      const mpAad = lengthPrefixedAad([
        BACKUP_AAD_RECORD,
        input.network,
        input.walletId,
        'mnemonic_passphrase',
      ])
      records.mnemonic_passphrase = encryptAesGcm(
        backupKey,
        ENCODER.encode(input.mnemonicPassphrase),
        mpAad,
      )
    }

    const payload: DwBackupPayload = {
      name: input.name,
      created_at: createdAt,
      address_labels: input.addressLabels ?? [],
      app_tables: (input.appTables ?? []).map(t => ({
        table: t.table,
        rows: t.rows.map(row => encodeBackupValue(row) as Record<string, unknown>),
      })),
    }

    const payloadKey = sha256Concat(BACKUP_AAD_PAYLOAD, backupKey, payloadSalt)
    const payloadAad = lengthPrefixedAad([
      BACKUP_AAD_PAYLOAD,
      input.walletId,
      headerLine,
    ])
    let payloadBox: DwBackupCiphertext
    try {
      payloadBox = encryptAesGcm(payloadKey, ENCODER.encode(JSON.stringify(payload)), payloadAad)
    } finally {
      payloadKey.fill(0)
    }

    const bundle: DwBackupBundle = {
      version: DWBACKUP_BUNDLE_VERSION,
      network: input.network,
      wallet_id: input.walletId,
      slot: {
        kind: 'backup_passphrase',
        kdf,
        salt: salt.toString('hex'),
        wrapped_key: wrappedKey,
      },
      records,
      payload_salt: payloadSalt.toString('hex'),
      payload: payloadBox,
    }

    const bodyLine = JSON.stringify({bundles: [bundle]})
    return ENCODER.encode(`${DWBACKUP_MAGIC}${DWBACKUP_FORMAT_VERSION}\n${headerLine}\n${bodyLine}\n`)
  } finally {
    backupKey.fill(0)
    kek.fill(0)
  }
}

export function splitDwBackupLines(bytes: Uint8Array): {version: number; headerLine: string; bodyLine: string} {
  if (bytes.byteLength > DWBACKUP_MAX_FILE_BYTES) {
    throw new DwBackupError('corrupt', 'Backup file exceeds maximum supported size')
  }
  let text: string
  try {
    text = DECODER.decode(bytes)
  } catch {
    throw new DwBackupError('corrupt', 'Backup file is not valid UTF-8')
  }
  const normalized = text.endsWith('\n') ? text.slice(0, -1) : text
  const parts = normalized.split('\n')
  if (parts.length !== 3) {
    throw new DwBackupError('corrupt', 'Backup file must contain exactly three lines')
  }
  const [magicLine, headerLine, bodyLine] = parts
  if (!magicLine.startsWith(DWBACKUP_MAGIC)) {
    throw new DwBackupError('corrupt', 'Missing DWBACKUP magic header')
  }
  const versionStr = magicLine.slice(DWBACKUP_MAGIC.length)
  if (!/^\d+$/.test(versionStr)) {
    throw new DwBackupError('corrupt', 'Malformed backup format version')
  }
  const version = Number(versionStr)
  if (version !== DWBACKUP_FORMAT_VERSION) {
    throw new DwBackupError('unsupported_version', `Unsupported backup version ${version}`)
  }
  return {version, headerLine, bodyLine}
}

export function parseDwBackupHeader(headerLine: string, magicVersion: number): DwBackupHeader {
  let raw: unknown
  try {
    raw = JSON.parse(headerLine)
  } catch {
    throw new DwBackupError('corrupt', 'Backup header is not valid JSON')
  }
  if (typeof raw !== 'object' || raw === null) {
    throw new DwBackupError('corrupt', 'Backup header must be a JSON object')
  }
  const obj = raw as Record<string, unknown>
  if (obj.format !== DWBACKUP_FORMAT) {
    throw new DwBackupError('corrupt', 'Invalid backup format field')
  }
  if (typeof obj.format_version !== 'number' || obj.format_version !== magicVersion) {
    throw new DwBackupError('unsupported_version', `Unsupported backup version ${String(obj.format_version)}`)
  }
  if (!isNetwork(obj.network)) {
    throw new DwBackupError('corrupt', 'Invalid backup network')
  }
  if (typeof obj.created_at !== 'number' || !Number.isFinite(obj.created_at)) {
    throw new DwBackupError('corrupt', 'Invalid backup timestamp')
  }
  if (!Array.isArray(obj.wallet_ids) || !obj.wallet_ids.every(id => typeof id === 'string' && id.length > 0)) {
    throw new DwBackupError('corrupt', 'Invalid backup wallet_ids')
  }
  if (typeof obj.automatic !== 'boolean') {
    throw new DwBackupError('corrupt', 'Invalid backup automatic flag')
  }
  if (typeof obj.app_version !== 'string') {
    throw new DwBackupError('corrupt', 'Invalid backup app_version')
  }
  return {
    format: DWBACKUP_FORMAT,
    format_version: obj.format_version,
    network: obj.network,
    created_at: obj.created_at,
    wallet_ids: [...obj.wallet_ids],
    automatic: obj.automatic,
    app_version: obj.app_version,
  }
}

function validateBundleShape(raw: unknown): DwBackupBundle {
  if (typeof raw !== 'object' || raw === null) {
    throw new DwBackupError('corrupt', 'Bundle must be a JSON object')
  }
  const obj = raw as Record<string, unknown>
  if (typeof obj.version !== 'number') {
    throw new DwBackupError('corrupt', 'Bundle missing version')
  }
  if (obj.version !== DWBACKUP_BUNDLE_VERSION) {
    throw new DwBackupError('unsupported_version', `Unsupported bundle version ${obj.version}`)
  }
  if (!isNetwork(obj.network)) {
    throw new DwBackupError('corrupt', 'Bundle has invalid network')
  }
  if (typeof obj.wallet_id !== 'string' || obj.wallet_id.length === 0) {
    throw new DwBackupError('corrupt', 'Bundle missing wallet_id')
  }
  if (typeof obj.slot !== 'object' || obj.slot === null) {
    throw new DwBackupError('corrupt', 'Bundle missing slot')
  }
  const slot = obj.slot as Record<string, unknown>
  if (slot.kind !== 'backup_passphrase') {
    throw new DwBackupError('corrupt', 'Unsupported backup slot kind')
  }
  const kdf = validateKdfParams(slot.kdf)
  if (!isHexString(slot.salt) || slot.salt.length < 16) {
    throw new DwBackupError('corrupt', 'Invalid slot salt')
  }
  if (!isCiphertextBox(slot.wrapped_key)) {
    throw new DwBackupError('corrupt', 'Invalid slot wrapped_key')
  }
  if (typeof obj.records !== 'object' || obj.records === null) {
    throw new DwBackupError('corrupt', 'Bundle missing records')
  }
  const records = obj.records as Record<string, unknown>
  if (!isCiphertextBox(records.mnemonic)) {
    throw new DwBackupError('corrupt', 'Bundle missing mnemonic record')
  }
  if (records.mnemonic_passphrase !== undefined && !isCiphertextBox(records.mnemonic_passphrase)) {
    throw new DwBackupError('corrupt', 'Bundle has invalid mnemonic_passphrase record')
  }
  if (!isHexString(obj.payload_salt) || obj.payload_salt.length < 16) {
    throw new DwBackupError('corrupt', 'Invalid payload_salt')
  }
  if (!isCiphertextBox(obj.payload)) {
    throw new DwBackupError('corrupt', 'Invalid payload ciphertext')
  }
  return {
    version: obj.version,
    network: obj.network,
    wallet_id: obj.wallet_id,
    slot: {
      kind: 'backup_passphrase',
      kdf,
      salt: slot.salt,
      wrapped_key: slot.wrapped_key,
    },
    records: {
      mnemonic: records.mnemonic,
      ...(records.mnemonic_passphrase ? {mnemonic_passphrase: records.mnemonic_passphrase as DwBackupCiphertext} : {}),
    },
    payload_salt: obj.payload_salt,
    payload: obj.payload,
  }
}

export function inspectDwBackupBytes(bytes: Uint8Array): DwBackupContainer {
  const {version, headerLine, bodyLine} = splitDwBackupLines(bytes)
  const header = parseDwBackupHeader(headerLine, version)
  let body: unknown
  try {
    body = JSON.parse(bodyLine)
  } catch {
    throw new DwBackupError('corrupt', 'Backup body is not valid JSON')
  }
  if (typeof body !== 'object' || body === null) {
    throw new DwBackupError('corrupt', 'Backup body must be a JSON object')
  }
  const bundlesRaw = (body as Record<string, unknown>).bundles
  if (!Array.isArray(bundlesRaw) || bundlesRaw.length === 0) {
    throw new DwBackupError('corrupt', 'Backup body must contain at least one bundle')
  }
  const bundles = bundlesRaw.map(validateBundleShape)
  if (bundles.length !== header.wallet_ids.length) {
    throw new DwBackupError('corrupt', 'Header wallet_ids count does not match bundles')
  }
  for (let i = 0; i < bundles.length; i++) {
    if (bundles[i].wallet_id !== header.wallet_ids[i]) {
      throw new DwBackupError('corrupt', 'Bundle wallet_id does not match header')
    }
    if (bundles[i].network !== header.network) {
      throw new DwBackupError('corrupt', 'Bundle network does not match header')
    }
  }
  return {header, headerLine, bundles}
}

export function validateDwBackupStream(
  bytes: Uint8Array,
  expectedWalletId?: string,
  expectedNetwork?: Network,
): DwBackupHeader | null {
  try {
    const container = inspectDwBackupBytes(bytes)
    if (container.bundles.length !== 1) return null
    if (expectedWalletId !== undefined && container.header.wallet_ids[0] !== expectedWalletId) return null
    if (expectedNetwork !== undefined && container.header.network !== expectedNetwork) return null
    return container.header
  } catch {
    return null
  }
}

export function decryptDwBackup(
  bytes: Uint8Array,
  passphrase: string,
  expectedNetwork?: Network,
): DecryptedDwBackup {
  const container = inspectDwBackupBytes(bytes)
  const {header, headerLine, bundles} = container

  if (expectedNetwork !== undefined && header.network !== expectedNetwork) {
    throw new DwBackupError(
      'network_mismatch',
      `Backup is for ${header.network}, expected ${expectedNetwork}`,
    )
  }
  if (!passphrase) {
    throw new DwBackupError('passphrase_required', 'Backup passphrase is required')
  }

  const bundle = bundles[0]
  const salt = Buffer.from(bundle.slot.salt, 'hex')
  const payloadSalt = Buffer.from(bundle.payload_salt, 'hex')
  const kek = deriveKek(passphrase, salt, bundle.slot.kdf)

  let backupKey: Buffer | null = null
  try {
    const slotAad = lengthPrefixedAad([
      BACKUP_AAD_SLOT,
      bundle.network,
      JSON.stringify(bundle.slot.kdf),
      salt,
    ])
    try {
      backupKey = decryptAesGcm(kek, bundle.slot.wrapped_key, slotAad)
    } catch {
      throw new DwBackupError('wrong_passphrase', 'Incorrect backup passphrase')
    }
    if (backupKey.length !== BACKUP_KEY_LEN) {
      throw new DwBackupError('corrupt', 'Unwrapped backup key has invalid length')
    }

    const payloadKey = sha256Concat(BACKUP_AAD_PAYLOAD, backupKey, payloadSalt)
    const payloadAad = lengthPrefixedAad([
      BACKUP_AAD_PAYLOAD,
      bundle.wallet_id,
      headerLine,
    ])
    let payloadRaw: Buffer
    try {
      payloadRaw = decryptAesGcm(payloadKey, bundle.payload, payloadAad)
    } catch {
      throw new DwBackupError('corrupt', 'Backup header or payload authentication failed')
    } finally {
      payloadKey.fill(0)
    }

    let payload: DwBackupPayload
    try {
      const parsed = JSON.parse(DECODER.decode(payloadRaw)) as DwBackupPayload
      payload = {
        name: typeof parsed.name === 'string' ? parsed.name : null,
        created_at: typeof parsed.created_at === 'number' ? parsed.created_at : header.created_at,
        address_labels: Array.isArray(parsed.address_labels) ? parsed.address_labels : [],
        app_tables: Array.isArray(parsed.app_tables)
          ? parsed.app_tables.map(t => ({
            table: t.table,
            rows: Array.isArray(t.rows)
              ? t.rows.map(row => decodeBackupValue(row) as Record<string, unknown>)
              : [],
          }))
          : [],
      }
    } catch {
      throw new DwBackupError('corrupt', 'Backup payload JSON is invalid')
    }

    const mnemonicAad = lengthPrefixedAad([
      BACKUP_AAD_RECORD,
      bundle.network,
      bundle.wallet_id,
      'mnemonic',
    ])
    let mnemonic: string
    try {
      mnemonic = DECODER.decode(decryptAesGcm(backupKey, bundle.records.mnemonic, mnemonicAad))
    } catch {
      throw new DwBackupError('corrupt', 'Backup mnemonic record authentication failed')
    }

    let mnemonicPassphrase = ''
    if (bundle.records.mnemonic_passphrase) {
      const mpAad = lengthPrefixedAad([
        BACKUP_AAD_RECORD,
        bundle.network,
        bundle.wallet_id,
        'mnemonic_passphrase',
      ])
      try {
        mnemonicPassphrase = DECODER.decode(
          decryptAesGcm(backupKey, bundle.records.mnemonic_passphrase, mpAad),
        )
      } catch {
        throw new DwBackupError('corrupt', 'Backup mnemonic passphrase record authentication failed')
      }
    }

    return {
      header,
      walletId: bundle.wallet_id,
      network: bundle.network,
      mnemonic,
      mnemonicPassphrase,
      payload,
    }
  } finally {
    kek.fill(0)
    backupKey?.fill(0)
  }
}

export function automaticBackupFileName(walletId: string, at: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const stamp = [
    at.getUTCFullYear(),
    pad(at.getUTCMonth() + 1),
    pad(at.getUTCDate()),
    pad(at.getUTCHours()),
    pad(at.getUTCMinutes()),
  ].join('-')
  return `${walletId}.${stamp}${DWBACKUP_EXTENSION}`
}

export function parseAutomaticBackupFileName(fileName: string): {walletId: string; stamp: string} | null {
  const match = /^([A-Za-z0-9_-]+)\.(\d{4}-\d{2}-\d{2}-\d{2}-\d{2})\.dwbackup$/.exec(fileName)
  if (!match) return null
  return {walletId: match[1], stamp: match[2]}
}

export function sortBackupsNewestFirst(entries: AutomaticBackupEntry[], nowSec = Math.floor(Date.now() / 1000)): AutomaticBackupEntry[] {
  return [...entries].sort((a, b) => {
    const aFuture = a.createdAt > nowSec
    const bFuture = b.createdAt > nowSec
    if (aFuture !== bFuture) return aFuture ? 1 : -1
    if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt
    return b.fileName.localeCompare(a.fileName)
  })
}

export function selectBackupsToPrune(
  entries: AutomaticBackupEntry[],
  keep: number,
  justWrittenPath?: string,
  nowSec = Math.floor(Date.now() / 1000),
): AutomaticBackupEntry[] {
  if (keep <= 0) return []
  const byWallet = new Map<string, AutomaticBackupEntry[]>()
  for (const entry of entries) {
    const list = byWallet.get(entry.walletId)
    if (list) list.push(entry)
    else byWallet.set(entry.walletId, [entry])
  }
  const toDelete: AutomaticBackupEntry[] = []
  for (const list of byWallet.values()) {
    const sorted = sortBackupsNewestFirst(list, nowSec)
    if (justWrittenPath) {
      const idx = sorted.findIndex(item => item.path === justWrittenPath)
      if (idx > 0) {
        const [written] = sorted.splice(idx, 1)
        sorted.unshift(written)
      }
    }
    if (sorted.length > keep) {
      toDelete.push(...sorted.slice(keep))
    }
  }
  return toDelete
}

export function isBackupFileNameSafe(name: string): string {
  const stem = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 64)
    .replace(/-+$/, '')
  return stem || 'wallet'
}

export function userExportFileName(walletName: string, at: Date, ext: string): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  const stamp = [
    at.getFullYear(),
    pad(at.getMonth() + 1),
    pad(at.getDate()),
    pad(at.getHours()),
    pad(at.getMinutes()),
    pad(at.getSeconds()),
  ].join('-')
  return `${isBackupFileNameSafe(walletName)}-${stamp}${ext}`
}
