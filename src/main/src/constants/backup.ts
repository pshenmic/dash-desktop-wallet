import {Network} from '../types/Network'

export const DWBACKUP_MAGIC = 'DWBACKUP '
export const DWBACKUP_FORMAT = 'dwbackup'
export const DWBACKUP_FORMAT_VERSION = 1
export const DWBACKUP_BUNDLE_VERSION = 2
export const DWBACKUP_EXTENSION = '.dwbackup'
export const DWBACKUP_MAX_FILE_BYTES = 1024 * 1024 * 1024

export const BACKUP_FOLDER_NAME = 'backups'
export const BACKUP_KEEP_MIN = 0
export const BACKUP_KEEP_MAX = 10
export const BACKUP_KEEP_DEFAULT = 10
export const BACKUP_TEMP_MAX_AGE_MS = 60 * 60 * 1000

export const BACKUP_KEY_LEN = 32
export const BACKUP_SALT_LEN = 32
export const BACKUP_NONCE_LEN = 12
export const BACKUP_TAG_LEN = 16

export const BACKUP_SCRYPT_N = 16384
export const BACKUP_SCRYPT_R = 8
export const BACKUP_SCRYPT_P = 1
export const BACKUP_SCRYPT_MAXMEM = 64 * 1024 * 1024
export const BACKUP_SCRYPT_MAX_N = 1 << 20
export const BACKUP_SCRYPT_MAX_R = 32
export const BACKUP_SCRYPT_MAX_P = 16

export const BACKUP_AAD_SLOT = 'dw-backup/slot/v1'
export const BACKUP_AAD_KEK = 'dw-backup/kek/v1'
export const BACKUP_AAD_RECORD = 'dw-backup/record/v1'
export const BACKUP_AAD_PAYLOAD = 'dw-backup/payload/v1'

export const BACKUP_APP_TABLES = [
  'payment_requests',
  'locked_utxos',
  'masternode_imported_keys',
  'transaction_notes',
] as const

export const BDB_BTREE_MAGIC = 0x00053162
export const BDB_BTREE_VERSION = 9
export const BDB_FLAG_SUBDB = 0x20
export const BDB_PAGE_MIN = 512
export const BDB_PAGE_MAX = 65536
export const BDB_PAGE_HEADER = 26
export const BDB_TYPE_INTERNAL = 3
export const BDB_TYPE_LEAF = 5
export const BDB_TYPE_OVERFLOW = 7
export const BDB_TYPE_META = 9
export const BDB_REC_KEYDATA = 1
export const BDB_REC_OVERFLOW = 3
export const BDB_REC_DELETE = 0x80
export const BDB_MAX_RECORD = 32 * 1024 * 1024
export const BDB_MAX_RECORDS = 500_000
export const BDB_MAX_FILE = 256 * 1024 * 1024

export const SQLITE_MAGIC = 'SQLite format 3\0'
export const PSBT_MAGIC_BYTES = [0x70, 0x73, 0x62, 0x74, 0xff] as const
export const WALLET_FLAG_DESCRIPTORS = 1n << 34n

export const CRYPTER_SALT_LEN = 8
export const CRYPTER_MAX_ROUNDS = 10_000_000

export const DESCRIPTOR_INPUT_CHARSET =
  '0123456789()[],\'/*abcdefgh@:$%{}IJKLMNOPQRSTUVWXYZ&+-.;<=>?!^_|~ijklmnopqrstuvwxyzABCDEFGH`#"\\ '
export const DESCRIPTOR_CHECKSUM_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
export const DESCRIPTOR_GENERATOR: readonly bigint[] = [
  0xf5dee51989n,
  0xa9fdca3312n,
  0x1bab10e32dn,
  0x3706b1677an,
  0x644d626ffdn,
]

export const WIF_PREFIX: Record<Network, number> = {
  mainnet: 0xcc,
  testnet: 0xef,
}

export const DUMP_WALLET_HEADER = '# Wallet dump created by '
export const BACKUP_USER_TEMP_TAG = 'dash-wallet-backup'
export const EXPORT_USER_TEMP_TAG = 'dash-wallet-export'
