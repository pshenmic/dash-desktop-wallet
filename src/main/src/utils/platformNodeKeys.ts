import {ed25519} from '@noble/curves/ed25519.js'
import {numberToBytesBE} from '@noble/curves/utils.js'
import {hmac} from '@noble/hashes/hmac.js'
import {sha256, sha512} from '@noble/hashes/sha2.js'
import {bytesToHex, concatBytes, utf8ToBytes} from '@noble/hashes/utils.js'
import {HARDENED_OFFSET} from '@scure/bip32'
import {Transaction, TransactionType} from 'dash-core-sdk'
import {ED25519_SEED_KEY} from '../constants/addresses'
import {ExtendedSecretKey, PlatformNodeKey} from '../types/Masternode'
import {Network} from '../types/Network'
import {encryptPlatformNodeKey} from './importedKeyEncryption'
import {masternodeAccountLevels, masternodeAccountPath} from './masternodeKeys'

function slip10Child({privateKey, chainCode}: ExtendedSecretKey, level: number): ExtendedSecretKey {
  const I = hmac(sha512, chainCode, concatBytes(Uint8Array.of(0), privateKey, numberToBytesBE(level + HARDENED_OFFSET, 4)))
  return {privateKey: I.slice(0, 32), chainCode: I.slice(32)}
}

function platformAccount(seed: Uint8Array, network: Network): ExtendedSecretKey {
  const master = hmac(sha512, utf8ToBytes(ED25519_SEED_KEY), seed)
  return masternodeAccountLevels(network, 'platformNode')
    .reduce(slip10Child, {privateKey: master.slice(0, 32), chainCode: master.slice(32)})
}

export function platformNodeKeyPath(network: Network, index: number): string {
  return `${masternodeAccountPath(network, 'platformNode')}/${index}'`
}

export function derivePlatformNodeKeys(
  seed: Uint8Array,
  network: Network,
  startIndex: number,
  count: number,
): Array<{keyIndex: number; privateKey: Uint8Array; publicKey: Uint8Array}> {
  const account = platformAccount(seed, network)
  return Array.from({length: count}, (_, offset) => {
    const keyIndex = startIndex + offset
    const {privateKey} = slip10Child(account, keyIndex)
    return {keyIndex, privateKey, publicKey: ed25519.getPublicKey(privateKey)}
  })
}

// Tenderdash's node id, which ProRegTx carries as platformNodeID — not hash160.
export function platformNodeId(publicKey: Uint8Array): Uint8Array {
  return sha256(publicKey).slice(0, 20)
}

export function platformNodeKeyRows(seed: Uint8Array, network: Network, startIndex: number, count: number): PlatformNodeKey[] {
  return derivePlatformNodeKeys(seed, network, startIndex, count).map(({keyIndex, privateKey, publicKey}) => {
    const row = {
      keyIndex,
      publicKey,
      encryptedPrivateKey: encryptPlatformNodeKey(bytesToHex(privateKey), seed),
      used: false,
    }
    privateKey.fill(0)
    return row
  })
}

// The platform node ids of the wallet's own special-transaction history. Both
// ProRegTx and ProUpServTx carry the field; a service update can replace it.
// History is only as complete as the transactions the wallet's scan stored.
export function registeredPlatformNodeIds(rawTransactions: Uint8Array[]): string[] {
  const ids: string[] = []
  for (const raw of rawTransactions) {
    try {
      const transaction = Transaction.fromHex(bytesToHex(raw))
      if (transaction.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER &&
          transaction.type !== TransactionType.TRANSACTION_PROVIDER_UPDATE_SERVICE) continue
      const {platformNodeID} = transaction.extraPayload as {platformNodeID?: string}
      if (platformNodeID != null) ids.push(platformNodeID.toLowerCase())
    } catch {
      // A payload from a future version is not a registration this wallet can read.
    }
  }
  return ids
}
