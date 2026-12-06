import {describe, expect, it} from 'vitest'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {Script, Transaction as SDKTransaction, TransactionType} from 'dash-core-sdk'
import {ProUpServTx} from 'dash-core-sdk/src/types/ExtraPayload/ProUpServTx.js'
import {decryptPlatformNodeKey} from '../../src/main/src/utils/importedKeyEncryption'
import {
  derivePlatformNodeKeys,
  platformNodeId,
  platformNodeKeyPath,
  platformNodeKeyRows,
  registeredPlatformNodeIds,
} from '../../src/main/src/utils/platformNodeKeys'

// BIP39 seed of "abandon … about"; the key, node id and path vectors are pinned
// in DashSync/android-wallet and rust-dashcore key-wallet.
const SEED = hexToBytes('5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4')

// A testnet v2 Evo ProRegTx, mined and accepted by consensus.
const EVO_REGISTRATION = '0300010001f28355c3d903ba00dcca13ae433f1c17bc1a21944b2228e27049b153599072b0000000006a4730440220587f4ec10b8aa3b26b3dcac7741ad94b8e04e058a84fbe904501a827db784e0802204061771f8b1db990aea28d8f8734757ad19b1783d8a552a3d6d49415742ad52d01210263eadabd45029875a4782289c78ebe2acebdd826e27f1671d39c2cb6892d946bfeffffff010ac89a3b000000001976a914bf67cd9966b2f5b6f6734750402c3e08a7592ad688ac00000000fd2a01020001000000fbb5dcd847624e40c7f3accd2df6eacd5c3bec9c1b09c0756c833ae58707140e0100000000000000000000000000ffffa74708d24e1f2ae1197ce23005bb49c31235dc4aa1814d7147a98b680da2d89a12891c9b797552c2edfb7dd89047f0ccf9e8a62613d03e9e3baa96ecdf20090371adf72c3e3bf306dcd62ae1197ce23005bb49c31235dc4aa1814d7147a900001976a914bf67cd9966b2f5b6f6734750402c3e08a7592ad688ac2cea8ba4c21da5c218169293756bc31b18e7236041ce5d1e0d540216050dbb4c5b6ddd9532c5863b8bb113ef92d77f77b66f859b308fa305411f4ea5ebb7aa47b402d210c71fffac06661449198fe3cdf766070ea30226598c8f71df515a466b85d68246527fcd0283bf5fdf04e670c4abe95ecc09581f71cef0'

describe('platform node keys', () => {
  it('derives the DIP-9 key and Tenderdash node id', () => {
    const [key] = derivePlatformNodeKeys(SEED, 'mainnet', 0, 1)

    expect(key.keyIndex).toBe(0)
    expect(bytesToHex(key.privateKey)).toBe('5fa238b12be77347abf9b5957bd902d16c6aaca28d25c4267ffacbd7458dceb1')
    expect(bytesToHex(key.publicKey)).toBe('3130c14339391cf26a68d86879e180ee9a16b660f5aa91f560f67c0abe8cf789')
    expect(bytesToHex(platformNodeId(key.publicKey))).toBe('302f2615e6955cce8ed3cff81e8011bfd3a2991f')
    expect(platformNodeKeyPath('mainnet', 0)).toBe("m/9'/5'/3'/4'/0'")
    expect(platformNodeKeyPath('testnet', 0)).toBe("m/9'/1'/3'/4'/0'")
  })

  it('derives consecutive distinct keys', () => {
    const keys = derivePlatformNodeKeys(SEED, 'mainnet', 0, 3)

    expect(keys.map(({keyIndex}) => keyIndex)).toEqual([0, 1, 2])
    expect(new Set(keys.map(({publicKey}) => bytesToHex(publicKey))).size).toBe(3)
  })

  it('stores the private half encrypted under the seed', () => {
    const [key] = derivePlatformNodeKeys(SEED, 'mainnet', 7, 1)
    const [row] = platformNodeKeyRows(SEED, 'mainnet', 7, 1)

    expect(row.keyIndex).toBe(7)
    expect(row.used).toBe(false)
    expect(row.publicKey).toEqual(key.publicKey)
    expect(decryptPlatformNodeKey(row.encryptedPrivateKey, SEED)).toBe(bytesToHex(key.privateKey))
    expect(() => decryptPlatformNodeKey(row.encryptedPrivateKey, new Uint8Array(64))).toThrow()
  })

  it('reads platform node ids from the wallet ProRegTx history only', () => {
    expect(registeredPlatformNodeIds([hexToBytes(EVO_REGISTRATION)])).toEqual(['9b856fb6777fd792ef13b18b3b86c53295dd6d5b'])
    expect(registeredPlatformNodeIds([new Uint8Array([1, 2, 3])])).toEqual([])
  })

  it('reads a node id a service update put on the node', () => {
    const payload = new ProUpServTx(2, 1, 'ab'.repeat(32), '1.2.3.4', 19999, new Script(), '00'.repeat(32),
      '302f2615e6955cce8ed3cff81e8011bfd3a2991f', 36656, 1443, '')
    const raw = new SDKTransaction(undefined, undefined, undefined, 3,
      TransactionType.TRANSACTION_PROVIDER_UPDATE_SERVICE, payload).bytes()

    expect(registeredPlatformNodeIds([raw])).toEqual(['302f2615e6955cce8ed3cff81e8011bfd3a2991f'])
  })
})
