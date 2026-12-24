import {describe, it, expect} from 'vitest'
import {
  automaticBackupFileName,
  decryptDwBackup,
  DwBackupError,
  encryptDwBackup,
  inspectDwBackupBytes,
  parseAutomaticBackupFileName,
  selectBackupsToPrune,
  sortBackupsNewestFirst,
  userExportFileName,
  validateDwBackupStream,
} from '../../src/main/src/utils/dwBackup'
import type {AutomaticBackupEntry} from '../../src/main/src/types/Backup'

const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const WALLET_ID = 'deadbeef'
const PASS = 'correct-horse-battery-staple'

function expectBackupCode(fn: () => unknown, code: string): void {
  try {
    fn()
    throw new Error(`Expected DwBackupError(${code})`)
  } catch (err) {
    expect(err).toBeInstanceOf(DwBackupError)
    expect((err as DwBackupError).code).toBe(code)
  }
}

describe('dwBackup container', () => {
  it('round-trips encrypted backup including metadata, bytes, and bigint values', () => {
    const rawBytes = new Uint8Array([1, 2, 3, 254, 255])
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'testnet',
      name: 'Main Dev Wallet',
      mnemonic: MNEMONIC,
      mnemonicPassphrase: 'extra',
      addressLabels: [{address: 'yX1234', label: 'Savings'}],
      appTables: [
        {
          table: 'payment_requests',
          rows: [{wallet_id: WALLET_ID, amount_duffs: 50000000n, blob: rawBytes, label: 'Invoice #1'}],
        },
      ],
      automatic: true,
      createdAt: 1_750_000_000,
      appVersion: '1.1.0',
      passphrase: PASS,
    })

    const inspected = inspectDwBackupBytes(bytes)
    expect(inspected.header.format).toBe('dwbackup')
    expect(inspected.header.format_version).toBe(1)
    expect(inspected.header.network).toBe('testnet')
    expect(inspected.header.wallet_ids).toEqual([WALLET_ID])
    expect(inspected.header.automatic).toBe(true)

    const decrypted = decryptDwBackup(bytes, PASS, 'testnet')
    expect(decrypted.walletId).toBe(WALLET_ID)
    expect(decrypted.network).toBe('testnet')
    expect(decrypted.mnemonic).toBe(MNEMONIC)
    expect(decrypted.mnemonicPassphrase).toBe('extra')
    expect(decrypted.payload.name).toBe('Main Dev Wallet')
    expect(decrypted.payload.address_labels).toEqual([{address: 'yX1234', label: 'Savings'}])
    const row = decrypted.payload.app_tables[0].rows[0]
    expect(row.amount_duffs).toBe(50000000n)
    expect(new Uint8Array(row.blob as Uint8Array)).toEqual(rawBytes)
    expect(row.label).toBe('Invoice #1')
  })

  it('rejects wrong passphrase and missing passphrase', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'mainnet',
      name: null,
      mnemonic: MNEMONIC,
      passphrase: PASS,
    })

    expectBackupCode(() => decryptDwBackup(bytes, '', 'mainnet'), 'passphrase_required')
    expectBackupCode(() => decryptDwBackup(bytes, 'wrong-password', 'mainnet'), 'wrong_passphrase')
  })

  it('rejects network mismatch before attempting decryption', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'mainnet',
      name: null,
      mnemonic: MNEMONIC,
      passphrase: PASS,
    })

    expectBackupCode(() => decryptDwBackup(bytes, PASS, 'testnet'), 'network_mismatch')
  })

  it('detects header AAD tampering', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'testnet',
      name: 'Wallet',
      mnemonic: MNEMONIC,
      createdAt: 1_750_000_000,
      automatic: false,
      passphrase: PASS,
    })

    const text = new TextDecoder().decode(bytes)
    const tampered = text.replace('"created_at":1750000000', '"created_at":1750000001')
    expectBackupCode(
      () => decryptDwBackup(new TextEncoder().encode(tampered), PASS, 'testnet'),
      'corrupt',
    )

    const tamperedAuto = text.replace('"automatic":false', '"automatic":true')
    expectBackupCode(
      () => decryptDwBackup(new TextEncoder().encode(tamperedAuto), PASS, 'testnet'),
      'corrupt',
    )
  })

  it('rejects unsupported container and bundle versions', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'testnet',
      name: null,
      mnemonic: MNEMONIC,
      passphrase: PASS,
    })
    const text = new TextDecoder().decode(bytes)

    const badContainer = text.replace('DWBACKUP 1\n', 'DWBACKUP 9\n')
    expectBackupCode(() => inspectDwBackupBytes(new TextEncoder().encode(badContainer)), 'unsupported_version')

    const badBundle = text.replace('"version":2,', '"version":99,')
    expectBackupCode(() => inspectDwBackupBytes(new TextEncoder().encode(badBundle)), 'unsupported_version')
  })

  it('rejects crafted KDF parameters exceeding safe limits', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'testnet',
      name: null,
      mnemonic: MNEMONIC,
      passphrase: PASS,
    })
    const text = new TextDecoder().decode(bytes)
    const hugeN = text.replace('"n":16384', `"n":${1 << 25}`)
    expectBackupCode(() => inspectDwBackupBytes(new TextEncoder().encode(hugeN)), 'corrupt')
  })

  it('validates complete backup streams without passphrase', () => {
    const bytes = encryptDwBackup({
      walletId: WALLET_ID,
      network: 'mainnet',
      name: null,
      mnemonic: MNEMONIC,
      automatic: true,
      passphrase: PASS,
    })
    expect(validateDwBackupStream(bytes, WALLET_ID, 'mainnet')?.automatic).toBe(true)
    expect(validateDwBackupStream(bytes, 'other', 'mainnet')).toBeNull()
    expect(validateDwBackupStream(bytes, WALLET_ID, 'testnet')).toBeNull()
    expect(validateDwBackupStream(bytes.subarray(0, bytes.length - 10), WALLET_ID, 'mainnet')).toBeNull()

    const extraLine = new TextEncoder().encode(`${new TextDecoder().decode(bytes)}extra\n`)
    expect(validateDwBackupStream(extraLine, WALLET_ID, 'mainnet')).toBeNull()
  })

  it('formats and parses automatic backup filenames and rotates oldest complete backups', () => {
    const date = new Date(Date.UTC(2026, 11, 24, 9, 5))
    const name = automaticBackupFileName('abcd1234', date)
    expect(name).toBe('abcd1234.2026-12-24-09-05.dwbackup')
    expect(parseAutomaticBackupFileName(name)).toEqual({walletId: 'abcd1234', stamp: '2026-12-24-09-05'})
    expect(parseAutomaticBackupFileName('broken.dwbackup')).toBeNull()
    expect(userExportFileName('My Wallet / Test', date, '.dwbackup')).toMatch(/^My-Wallet-Test-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.dwbackup$/)

    const now = 1_750_000_000
    const mk = (id: string, createdAt: number): AutomaticBackupEntry => ({
      path: `/backups/${id}.${createdAt}.dwbackup`,
      fileName: `${id}.${createdAt}.dwbackup`,
      walletId: id,
      network: 'mainnet',
      createdAt,
      sizeBytes: 100,
      automatic: true,
    })
    const entries = [
      mk('w1', now - 300),
      mk('w1', now - 200),
      mk('w1', now - 100),
      mk('w1', now + 5000), // future-dated ranks last
      mk('w2', now - 400),
    ]
    const sorted = sortBackupsNewestFirst(entries, now)
    expect(sorted[0].createdAt).toBe(now - 100)
    expect(sorted[sorted.length - 1].createdAt).toBe(now + 5000)

    expect(selectBackupsToPrune(entries, 0, undefined, now)).toEqual([])
    const pruned = selectBackupsToPrune(entries, 2, undefined, now)
    expect(pruned.map(e => e.createdAt)).toEqual([now - 300, now + 5000])
  })
})
