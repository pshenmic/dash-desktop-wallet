import {createHash} from 'node:crypto'
import {describe, it, expect} from 'vitest'
import {secp256k1} from '@noble/curves/secp256k1.js'
import {concatBytes} from '@noble/hashes/utils.js'
import {
  aesCbcDecrypt,
  aesCbcEncrypt,
  buildDashCoreDescriptorsExport,
  buildDashCoreDumpWallet,
  bytesToKeySha512Aes,
  decodeDumpString,
  decodeWif,
  decryptCoreSecret,
  decryptMasterKey,
  descriptorChecksum,
  detectWalletFileKind,
  encodeDumpString,
  encodeWif,
  parseDumpWallet,
  parseImportDescriptorsJson,
  parsePkhDescriptor,
  parseWalletDatBdb,
  pubkeyIv,
  readBdbPairs,
  stripDescriptorChecksum,
  withDescriptorChecksum,
  writeDumpWallet,
} from '../../src/main/src/utils/dashCoreCompat'
import {DwBackupError} from '../../src/main/src/utils/dwBackup'
import {sha256d, writeCompactSize} from '../../src/main/src/utils/messageSigning'
import {
  BDB_BTREE_MAGIC,
  BDB_BTREE_VERSION,
  BDB_FLAG_SUBDB,
  BDB_TYPE_LEAF,
  BDB_TYPE_META,
  BDB_TYPE_OVERFLOW,
  CRYPTER_MAX_ROUNDS,
} from '../../src/main/src/constants/backup'

const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const PAGE = 4096

function serStr(s: string | Uint8Array): Buffer {
  const buf = typeof s === 'string' ? Buffer.from(s, 'utf8') : Buffer.from(s)
  return Buffer.concat([Buffer.from(writeCompactSize(buf.length)), buf])
}

function u32le(n: number): Buffer {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n, 0)
  return b
}

function u16le(n: number): Buffer {
  const b = Buffer.alloc(2)
  b.writeUInt16LE(n, 0)
  return b
}

function bdbDataItem(payload: Uint8Array, deleted = false): Buffer {
  return Buffer.concat([u16le(payload.length), Buffer.from([deleted ? 0x81 : 0x01]), Buffer.from(payload)])
}

function bdbOverflowItem(pageNum: number, itemLen: number): Buffer {
  const b = Buffer.alloc(12)
  b.writeUInt16LE(0, 0)
  b[2] = 3
  b[3] = 0
  b.writeUInt32LE(pageNum, 4)
  b.writeUInt32LE(itemLen, 8)
  return b
}

function bdbMetaPage(pageNum: number, root: number, lastPage: number): Buffer {
  const page = Buffer.alloc(PAGE)
  page.writeUInt32LE(0, 0)
  page.writeUInt32LE(1, 4)
  page.writeUInt32LE(pageNum, 8)
  page.writeUInt32LE(BDB_BTREE_MAGIC, 12)
  page.writeUInt32LE(BDB_BTREE_VERSION, 16)
  page.writeUInt32LE(PAGE, 20)
  page[25] = BDB_TYPE_META
  page.writeUInt32LE(lastPage, 32)
  page.writeUInt32LE(BDB_FLAG_SUBDB, 48)
  page.writeUInt32LE(root, 88)
  return page
}

function bdbPackPage(pageNum: number, items: Buffer[], kind: number, level: number, nextPage = 0): Buffer {
  const page = Buffer.alloc(PAGE)
  let end = PAGE
  const offsets: number[] = []
  for (let i = items.length - 1; i >= 0; i--) {
    end -= items[i].length
    items[i].copy(page, end)
    offsets.push(end)
  }
  offsets.reverse()
  page.writeUInt32LE(0, 0)
  page.writeUInt32LE(1, 4)
  page.writeUInt32LE(pageNum, 8)
  page.writeUInt32LE(nextPage, 16)
  page.writeUInt16LE(items.length, 20)
  page.writeUInt16LE(end, 22)
  page[24] = level
  page[25] = kind
  offsets.forEach((off, i) => page.writeUInt16LE(off, 26 + i * 2))
  return page
}

function bdbOverflowPage(pageNum: number, data: Uint8Array, nextPage = 0): Buffer {
  const page = Buffer.alloc(PAGE)
  page.writeUInt32LE(0, 0)
  page.writeUInt32LE(1, 4)
  page.writeUInt32LE(pageNum, 8)
  page.writeUInt32LE(nextPage, 16)
  page.writeUInt16LE(0, 20)
  page.writeUInt16LE(data.length, 22)
  page[24] = 0
  page[25] = BDB_TYPE_OVERFLOW
  Buffer.from(data).copy(page, 26)
  return page
}

function buildBdbFile(items: Buffer[], extraPages: Buffer[] = []): Uint8Array {
  const leaf = bdbPackPage(3, items, BDB_TYPE_LEAF, 1)
  const lastPage = 3 + extraPages.length
  const outerMeta = bdbMetaPage(0, 1, lastPage)
  const mainPageNum = Buffer.alloc(4)
  mainPageNum.writeUInt32BE(2, 0)
  const outerLeaf = bdbPackPage(1, [bdbDataItem(Buffer.from('main')), bdbDataItem(mainPageNum)], BDB_TYPE_LEAF, 1)
  const innerMeta = bdbMetaPage(2, 3, lastPage)
  return concatBytes(outerMeta, outerLeaf, innerMeta, leaf, ...extraPages)
}

describe('BIP-380 descriptors', () => {
  it('computes and verifies checksums matching Dash Core rules', () => {
    const body = 'pkh(tpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8/44h/1h/0h/0/*)'
    const full = withDescriptorChecksum(body)!
    expect(full.startsWith(`${body}#`)).toBe(true)
    expect(full.length).toBe(body.length + 9)
    expect(stripDescriptorChecksum(full)).toBe(body)
    expect(() => stripDescriptorChecksum(`${body}#aaaaaaaa`)).toThrow('checksum')
    expect(descriptorChecksum('pkh(é)')).toBeNull()
  })

  it('parses pkh descriptors and rejects invalid forms', () => {
    const d = parsePkhDescriptor("pkh(tprv8ZgxMBicQKsPd/44'/1'/0'/1/*)")
    expect(d.path).toBe('44h/1h/0h/1')
    expect(d.isPrivate).toBe(true)

    expect(() => parsePkhDescriptor('wpkh(tprvA/0/*)')).toThrow()
    expect(() => parsePkhDescriptor('pkh([d34db33f/44h]tprvA/0/*)')).toThrow()
    expect(() => parsePkhDescriptor('pkh(tprvA/0/1)')).toThrow()
  })

  it('exports and parses importdescriptors JSON with valid checksums', () => {
    const exported = buildDashCoreDescriptorsExport({
      mnemonic: MNEMONIC,
      network: 'testnet',
      receivingCount: 5,
      changeCount: 3,
      addressLabels: new Map(),
      nowSec: 1_750_000_000,
    })
    expect(detectWalletFileKind(new TextEncoder().encode(exported.content))).toBe('importDescriptorsJson')
    const parsed = parseImportDescriptorsJson(exported.content)
    expect(parsed.network).toBe('testnet')
    expect(parsed.external.path).toBe('44h/1h/0h/0')
    expect(parsed.change?.path).toBe('44h/1h/0h/1')
    expect(parsed.issued).toEqual([5, 3])
  })
})

describe('WIF and dumpwallet', () => {
  it('round-trips WIF keys on mainnet and testnet', () => {
    const secret = new Uint8Array(32).fill(0x2a)
    for (const network of ['mainnet', 'testnet'] as const) {
      for (const compressed of [true, false]) {
        const wif = encodeWif(secret, network, compressed)
        const decoded = decodeWif(wif)
        expect(decoded).not.toBeNull()
        expect(decoded?.network).toBe(network)
        expect(decoded?.compressed).toBe(compressed)
        expect(decoded?.secret).toEqual(secret)
      }
    }
    expect(decodeWif('invalid-wif')).toBeNull()
  })

  it('matches Dash Core dump string escaping including non-hex quirk', () => {
    expect(encodeDumpString('spaces and % and café')).toBe('spaces%20and%20%25%20and%20caf%c3%a9')
    expect(decodeDumpString('spaces%20and%20%25%20and%20caf%c3%a9')).toBe('spaces and % and café')
    expect(decodeDumpString('%4G')).toBe('P')
  })

  it('exports, detects, parses, and rewrites dumpwallet files', () => {
    const exported = buildDashCoreDumpWallet({
      mnemonic: MNEMONIC,
      network: 'testnet',
      receivingCount: 3,
      changeCount: 2,
      addressLabels: new Map(),
      appVersion: '1.1.0',
      nowSec: 1_750_000_000,
    })
    expect(exported.keyCount).toBe(5)
    expect(detectWalletFileKind(new TextEncoder().encode(exported.content))).toBe('dumpWallet')

    const parsed = parseDumpWallet(exported.content)
    expect(parsed.hd?.mnemonic).toBe(MNEMONIC)
    expect(parsed.hd?.accounts).toEqual([{external: 3, internal: 2}])
    expect(parsed.keys).toHaveLength(5)
    expect(parsed.keys[0].address.startsWith('y')).toBe(true)

    const rewritten = writeDumpWallet(parsed)
    const reparsed = parseDumpWallet(rewritten)
    expect(reparsed.keys.length).toBe(5)
    expect(reparsed.hd?.mnemonic).toBe(MNEMONIC)
  })
})

describe('Dash Core CCrypter', () => {
  it('matches iterated SHA-512 and round-trips AES-256-CBC master key', () => {
    const salt = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])
    let expected = createHash('sha512').update('pw').update(salt).digest()
    expected = createHash('sha512').update(expected).digest()
    expected = createHash('sha512').update(expected).digest()

    const derived = bytesToKeySha512Aes(Buffer.from('pw'), salt, 3)!
    expect(derived.key).toEqual(expected.subarray(0, 32))
    expect(derived.iv).toEqual(expected.subarray(32, 48))

    const master = Buffer.alloc(32, 0x42)
    const cryptedKey = aesCbcEncrypt(derived.key, derived.iv, master)
    const record = {
      cryptedKey,
      salt,
      derivationMethod: 0,
      rounds: 3,
      otherParams: new Uint8Array(0),
    }
    expect(decryptMasterKey(record, Buffer.from('pw'))).toEqual(master)
    expect(decryptMasterKey(record, Buffer.from('wrong'))).toBeNull()
    expect(bytesToKeySha512Aes(Buffer.from('pw'), salt.subarray(0, 7), 1)).toBeNull()
    expect(bytesToKeySha512Aes(Buffer.from('pw'), salt, 0)).toBeNull()
    expect(bytesToKeySha512Aes(Buffer.from('pw'), salt, CRYPTER_MAX_ROUNDS + 1)).toBeNull()

    const priv = new Uint8Array(32).fill(0x11)
    const pub = secp256k1.getPublicKey(priv, true)
    const ctSecret = aesCbcEncrypt(master, pubkeyIv(pub), priv)
    expect(decryptCoreSecret(master, ctSecret, pub)).toEqual(Buffer.from(priv))
  })
})

describe('Berkeley DB 4.8 wallet.dat parser', () => {
  it('reads inline, overflow, and skips deleted records', () => {
    const longValue = Buffer.alloc(600, 0xab)
    const items = [
      bdbDataItem(serStr('hello')),
      bdbDataItem(serStr('world')),
      bdbDataItem(serStr('gone'), true),
      bdbDataItem(serStr('ignored'), true),
      bdbDataItem(serStr('big')),
      bdbOverflowItem(4, longValue.length),
    ]
    const file = buildBdbFile(items, [bdbOverflowPage(4, longValue)])
    expect(detectWalletFileKind(file)).toBe('walletDatBdb')

    const pairs = readBdbPairs(file)
    expect(pairs).toHaveLength(2)
    expect(Buffer.from(pairs[0][0])).toEqual(serStr('hello'))
    expect(Buffer.from(pairs[0][1])).toEqual(serStr('world'))
    expect(Buffer.from(pairs[1][1])).toEqual(longValue)
  })

  it('parses plaintext and CCrypter-encrypted HD wallet.dat fixtures', () => {
    const seed = Buffer.alloc(64, 0x33)
    const chainId = Buffer.from(sha256d(seed))
    const iv = chainId.subarray(0, 16)
    const pass = 'core-secret'
    const salt = Buffer.from([9, 8, 7, 6, 5, 4, 3, 2])
    const master = Buffer.alloc(32, 0x77)
    const {key, iv: mkIv} = bytesToKeySha512Aes(Buffer.from(pass), salt, 50)!
    const mkeyVal = Buffer.concat([
      serStr(aesCbcEncrypt(key, mkIv, master)),
      serStr(salt),
      u32le(0),
      u32le(50),
      serStr(new Uint8Array(0)),
    ])
    const chdchainVal = Buffer.concat([
      u32le(2),
      chainId,
      u32le(10),
      serStr(aesCbcEncrypt(master, iv, seed)),
      serStr(aesCbcEncrypt(master, iv, Buffer.from(MNEMONIC, 'utf8'))),
      serStr(aesCbcEncrypt(master, iv, Buffer.from('mp', 'utf8'))),
    ])
    const priv = new Uint8Array(32).fill(0x22)
    const pub = secp256k1.getPublicKey(priv, true)
    const ckeyKey = Buffer.concat([serStr('ckey'), serStr(pub)])
    const ckeyVal = serStr(aesCbcEncrypt(master, pubkeyIv(pub), priv))
    const nameKey = Buffer.concat([serStr('name'), serStr('yN12345')])
    const nameVal = serStr('Main')

    const encryptedFile = buildBdbFile([
      bdbDataItem(serStr('mkey')),
      bdbDataItem(mkeyVal),
      bdbDataItem(serStr('chdchain')),
      bdbDataItem(chdchainVal),
      bdbDataItem(ckeyKey),
      bdbDataItem(ckeyVal),
      bdbDataItem(nameKey),
      bdbDataItem(nameVal),
    ])

    try {
      parseWalletDatBdb(encryptedFile)
      throw new Error('Expected passphrase_required')
    } catch (err) {
      expect(err).toBeInstanceOf(DwBackupError)
      expect((err as DwBackupError).code).toBe('passphrase_required')
    }

    try {
      parseWalletDatBdb(encryptedFile, 'wrong')
      throw new Error('Expected wrong_passphrase')
    } catch (err) {
      expect(err).toBeInstanceOf(DwBackupError)
      expect((err as DwBackupError).code).toBe('wrong_passphrase')
    }

    const parsed = parseWalletDatBdb(encryptedFile, pass)
    expect(parsed.encrypted).toBe(true)
    expect(parsed.hasHd).toBe(true)
    expect(parsed.mnemonic).toBe(MNEMONIC)
    expect(parsed.mnemonicPassphrase).toBe('mp')
    expect(parsed.hdSeedHex).toBe(seed.toString('hex'))
    expect(parsed.keysCount).toBe(1)
    expect(parsed.addressBook).toEqual([{address: 'yN12345', label: 'Main', purpose: null}])

    const plainChain = Buffer.concat([
      u32le(2),
      chainId,
      u32le(4),
      serStr(seed),
      serStr(Buffer.from(MNEMONIC, 'utf8')),
      serStr(new Uint8Array(0)),
    ])
    const plainFile = buildBdbFile([
      bdbDataItem(serStr('hdchain')),
      bdbDataItem(plainChain),
    ])
    const plainParsed = parseWalletDatBdb(plainFile)
    expect(plainParsed.encrypted).toBe(false)
    expect(plainParsed.mnemonic).toBe(MNEMONIC)
    expect(aesCbcDecrypt(master, iv, aesCbcEncrypt(master, iv, seed))).toEqual(seed)
  })
})

describe('file kind sniffing', () => {
  it('recognizes SQLite, PSBT, and unknown payloads', () => {
    expect(detectWalletFileKind(Buffer.from('SQLite format 3\0extra'))).toBe('walletDatSqlite')
    expect(detectWalletFileKind(new Uint8Array([0x70, 0x73, 0x62, 0x74, 0xff, 0x01]))).toBe('psbt')
    expect(detectWalletFileKind(Buffer.from('not a wallet file'))).toBe('unknown')
  })
})
