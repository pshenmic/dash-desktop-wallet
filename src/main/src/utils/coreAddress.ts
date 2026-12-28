import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {ADDRESS_DECODED_LENGTH, ADDRESS_PREFIX} from '../constants/addresses'
import type {RecipientType} from '../types/CoreTransaction'
import type {Network} from '../types/Network'

export function classifyAddress(address: string, network: Network): RecipientType {
  let decoded: Uint8Array
  try {
    decoded = Base58Check.decode(address)
  } catch {
    throw new Error(`Invalid address: ${address}`)
  }
  if (decoded.length !== ADDRESS_DECODED_LENGTH) throw new Error(`Invalid address: ${address}`)
  const prefixes = ADDRESS_PREFIX[network]
  if (decoded[0] === prefixes.p2pkh) return 'p2pkh'
  if (decoded[0] === prefixes.p2sh) return 'p2sh'
  throw new Error(`${address} is not a valid ${network} address`)
}

// Change outputs always use P2PKH, even if the recipient uses P2SH.
export function requireChangeAddress(address: string, network: Network): void {
  if (classifyAddress(address, network) !== 'p2pkh') {
    throw new Error('Change address must be a P2PKH address')
  }
}

export function requireP2pkhAddress(address: string, network: Network, role: 'owner' | 'voting'): void {
  if (classifyAddress(address, network) !== 'p2pkh') {
    throw new Error(`The ${role} key must be a P2PKH address`)
  }
}
