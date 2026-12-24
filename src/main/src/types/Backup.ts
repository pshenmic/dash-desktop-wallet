import {Network} from './Network'

export type DwBackupErrorCode =
  | 'unsupported_version'
  | 'network_mismatch'
  | 'wrong_passphrase'
  | 'passphrase_required'
  | 'corrupt'
  | 'already_exists'
  | 'invalid_argument'

export interface DwBackupKdfParams {
  algorithm: 'scrypt'
  n: number
  r: number
  p: number
}

export interface DwBackupCiphertext {
  nonce: string
  ct: string
  tag: string
}

export interface DwBackupHeader {
  format: 'dwbackup'
  format_version: number
  network: Network
  created_at: number
  wallet_ids: string[]
  automatic: boolean
  app_version: string
}

export interface DwBackupSlot {
  kind: 'backup_passphrase'
  kdf: DwBackupKdfParams
  salt: string
  wrapped_key: DwBackupCiphertext
}

export interface DwBackupRecords {
  mnemonic: DwBackupCiphertext
  mnemonic_passphrase?: DwBackupCiphertext
}

export interface DwBackupAddressLabel {
  address: string
  label: string
}

export interface DwBackupAppTable {
  table: string
  rows: Record<string, unknown>[]
}

export interface DwBackupPayload {
  name: string | null
  created_at: number
  address_labels: DwBackupAddressLabel[]
  app_tables: DwBackupAppTable[]
}

export interface DwBackupBundle {
  version: number
  network: Network
  wallet_id: string
  slot: DwBackupSlot
  records: DwBackupRecords
  payload_salt: string
  payload: DwBackupCiphertext
}

export interface DwBackupContainer {
  header: DwBackupHeader
  headerLine: string
  bundles: DwBackupBundle[]
}

export interface EncryptDwBackupInput {
  walletId: string
  network: Network
  name: string | null
  mnemonic: string
  mnemonicPassphrase?: string
  addressLabels?: DwBackupAddressLabel[]
  appTables?: DwBackupAppTable[]
  automatic?: boolean
  createdAt?: number
  appVersion?: string
  passphrase: string
}

export interface DecryptedDwBackup {
  header: DwBackupHeader
  walletId: string
  network: Network
  mnemonic: string
  mnemonicPassphrase: string
  payload: DwBackupPayload
}

export type BackupFileKind =
  | 'dwBackup'
  | 'walletDatBdb'
  | 'walletDatSqlite'
  | 'dumpWallet'
  | 'importDescriptorsJson'
  | 'psbt'
  | 'unknown'

export interface BackupFileInspection {
  path: string
  kind: BackupFileKind
  network: Network | null
  walletCount: number
  walletIds: string[]
  createdAt: number | null
  automatic: boolean
  encrypted: boolean | null
  appVersion: string | null
  keyCount: number | null
  hasHd: boolean | null
  error: string | null
}

export interface AutomaticBackupEntry {
  path: string
  fileName: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
  automatic: boolean
}

export interface BackupFailureRecord {
  walletId: string
  failedAt: number
  reason: string
}

export interface BackupPolicy {
  keep: number
  failures: BackupFailureRecord[]
  directory: string
}

export interface BackupResult {
  path: string
  walletId: string
  network: Network
  createdAt: number
  sizeBytes: number
}

export interface RestoreBackupResult {
  walletIds: string[]
  restoredTables: number
  restoredRows: number
  network: Network
}

export type CoreExportFormat = 'dumpWallet' | 'importDescriptorsJson'

export interface CoreExportResult {
  path: string
  walletId: string
  format: CoreExportFormat
  keyCount: number
  warnings: string[]
}

export interface CoreImportOptions {
  label?: string | null
  filePassphrase?: string | null
}

export interface CoreImportResult {
  walletId: string
  kind: BackupFileKind
  network: Network
  labelsImported: number
  keysImported: number
  keysNotImported: number
  scriptsNotImported: number
  warnings: string[]
}

export interface CoreMasterKeyRecord {
  cryptedKey: Uint8Array
  salt: Uint8Array
  derivationMethod: number
  rounds: number
  otherParams: Uint8Array
}

export interface CoreDescriptorRecord {
  id: Uint8Array
  descriptor: string
  creationTime: bigint
  rangeStart: number
  rangeEnd: number
  nextIndex: number
}

export interface CoreAddressBookEntry {
  address: string
  label: string
  purpose: string | null
}

export interface DumpHdAccount {
  external: number
  internal: number
  missing?: boolean
}

export interface DumpHdSection {
  mnemonic: string
  mnemonicPassphrase: string
  hdSeedHex: string
  xprv: string
  xpub: string
  accounts: DumpHdAccount[]
}

export type DumpKeyRole =
  | {kind: 'label'; label: string}
  | {kind: 'reserve'}
  | {kind: 'change'}

export interface DumpKeyEntry {
  wif: string
  time: string
  role: DumpKeyRole
  address: string
  hdkeypath: string | null
}

export interface DumpScriptEntry {
  scriptHex: string
  time: string | null
  address: string
}

export interface DumpWalletFile {
  header: {
    createdBy: string
    createdOn: string
    bestBlockHeight: number
    bestBlockHash: string
    bestBlockTime: string
  }
  hd: DumpHdSection | null
  keys: DumpKeyEntry[]
  scripts: DumpScriptEntry[]
}

export interface PkhDescriptor {
  key: string
  path: string
  isPrivate: boolean
}

export interface ListedDescriptorEntry {
  desc: string
  mnemonic?: string
  mnemonicpassphrase?: string
  timestamp?: number
  active?: boolean
  internal?: boolean
  coinjoin?: boolean
  range?: [number, number]
  next_index?: number
}

export interface ParsedDescriptorsWallet {
  external: PkhDescriptor
  change: PkhDescriptor | null
  mnemonic: string | null
  mnemonicPassphrase: string
  issued: [number, number]
  otherChains: number
  network: Network | null
}

export interface DescriptorImportRequest {
  descriptor: PkhDescriptor
  timestamp: number | null
  active: boolean
  internal: boolean
  rangeEnd: number
  nextIndex: number
}

export interface ParsedCoreWalletDat {
  encrypted: boolean
  isDescriptorWallet: boolean
  hasHd: boolean
  network: Network | null
  mnemonic: string | null
  mnemonicPassphrase: string
  hdSeedHex: string | null
  keysCount: number
  looseKeys: number
  scriptsCount: number
  addressBook: CoreAddressBookEntry[]
}
