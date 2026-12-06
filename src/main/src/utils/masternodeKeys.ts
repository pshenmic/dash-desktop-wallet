import {bls12_381} from '@noble/curves/bls12-381.js'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {HDKey} from '@scure/bip32'
import {bls, PrivateKey} from 'dash-core-sdk'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {
  COIN_TYPE,
  HD_VERSIONS,
  MASTERNODE_FEATURE,
  MASTERNODE_KEY_MAX_INDEX,
  MASTERNODE_KEY_ROLE,
  MASTERNODE_KEY_WINDOW,
} from '../constants/addresses'
import {AddressDeriver} from '../types/AddressWindow'
import {MasternodeKeyChain, MasternodeKeyFilter, MasternodeKeyRole, MasternodeKeys} from '../types/Masternode'
import {Network} from '../types/Network'

const G1 = bls12_381.G1.Point
const keyPair = new KeyPairController()

export function masternodeAccountLevels(network: Network, role: MasternodeKeyRole): number[] {
  return [9, COIN_TYPE[network], MASTERNODE_FEATURE, MASTERNODE_KEY_ROLE[role]]
}

export function masternodeAccountPath(network: Network, role: MasternodeKeyRole): string {
  return `m/${masternodeAccountLevels(network, role).map(level => `${level}'`).join('/')}`
}

// Unlike the SDK's toBasicPublicKey, an external key is taken as basic even when
// its flags read as either encoding: the user pastes what their operator tool shows.
export function requireBasicOperatorKey(publicKey: string): string {
  try {
    G1.fromBytes(hexToBytes(publicKey))
  } catch {
    throw new Error(`Not a BLS public key: ${publicKey}`)
  }
  return publicKey.toLowerCase()
}

export function masternodeKeys(seed: Uint8Array, network: Network): MasternodeKeys {
  const root = HDKey.fromMasterSeed(seed, HD_VERSIONS[network])
  const operator = bls.deriveOperatorAccount(seed, network)

  return {
    collateralXpub: root.derive(masternodeAccountPath(network, 'collateral')).publicExtendedKey,
    votingXpub: root.derive(masternodeAccountPath(network, 'voting')).publicExtendedKey,
    ownerXpub: root.derive(masternodeAccountPath(network, 'owner')).publicExtendedKey,
    operatorPublicKey: operator.publicKey,
    operatorChainCode: operator.chainCode,
  }
}

// One provider key chain of the stored account keys. Collateral, owner and
// voting keys are listed by their P2PKH address, operator keys by their hex public key.
export function masternodeKeyDeriver(keys: MasternodeKeys, network: Network, chain: MasternodeKeyFilter): AddressDeriver {
  const accountPath = masternodeAccountPath(network, chain)
  const xpubs = {collateral: keys.collateralXpub, owner: keys.ownerXpub, voting: keys.votingXpub}
  const account = chain === 'operator' ? null : HDKey.fromExtendedKey(xpubs[chain], HD_VERSIONS[network])
  return {
    derive: index => ({
      index,
      address: account == null
        ? bytesToHex(bls.deriveOperatorPublicKey({publicKey: keys.operatorPublicKey, chainCode: keys.operatorChainCode}, index))
        : keyPair.p2pkhAddress(account.deriveChild(index).publicKey!, network),
      derivationPath: `${accountPath}/${index}`,
    }),
  }
}

// The last owner-chain index a consent scan derives. Discovery stops at one gap
// past the deepest key it matched, so scanning the same reach finds every share
// owner key it could have matched.
export function ownerScanLimit(usedIndexes: number[]): number {
  const highest = usedIndexes.length === 0 ? -1 : Math.max(...usedIndexes)
  return Math.min(MASTERNODE_KEY_MAX_INDEX, Math.max(highest + MASTERNODE_KEY_WINDOW.gapLimit, MASTERNODE_KEY_WINDOW.gapLimit - 1))
}

// An imported provider key in the form the list is searched by: an owner or
// voting WIF becomes its address, an operator's hex secret its public key.
export function masternodePublicKey(role: MasternodeKeyChain, privateKey: string, network: Network): string {
  if (role === 'operator') return bytesToHex(bls.blsPublicKey(hexToBytes(privateKey)))
  const key = PrivateKey.fromWIF(privateKey)
  // A WIF re-encodes to itself only on the network it was made for.
  if (PrivateKey.fromBytes(key.bytes(), network, key.compressed).toWIF() !== privateKey) {
    throw new Error(`Not a ${network} private key`)
  }
  return key.getAddress()
}
