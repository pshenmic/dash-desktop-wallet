import {describe, expect, it} from 'vitest'
import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {HDKey} from '@scure/bip32'
import {bls, PrivateKey} from 'dash-core-sdk'
import {HD_VERSIONS} from '../../src/main/src/constants/addresses'
import {
  masternodeAccountPath,
  masternodeKeyDeriver,
  masternodeKeys,
  masternodePublicKey,
  ownerScanLimit,
  parseMasternodeKey,
} from '../../src/main/src/utils/masternodeKeys'

// BIP39 seed of "abandon … about"; expected bytes are the dashbls and SLIP-10
// reference vectors pinned in rust-dashcore key-wallet.
const SEED = hexToBytes('5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4')
const testnet = masternodeKeys(SEED, 'testnet')
const ownerSecret = HDKey.fromMasterSeed(SEED, HD_VERSIONS.testnet).derive(`${masternodeAccountPath('testnet', 'owner')}/0`).privateKey!

describe('masternodeKeys', () => {
  const mainnet = masternodeKeys(SEED, 'mainnet')

  it('derives the operator account node at m/9\'/5\'/3\'/3\'', () => {
    expect(bytesToHex(mainnet.operatorPublicKey)).toBe('ad794d053504db3727c1f51aea2112e440fadbade687a9c0243b61523c8ab8eb64061f0a5ec5d8df4b7ec8bdfe722c19')
    expect(bytesToHex(mainnet.operatorChainCode)).toBe('d9659c1bde2fd0e0f799f2f66bbbcfc7378fdea624d73d5d4749dc7222daea5e')
  })

  it('derives operator keys from the stored account node', () => {
    const deriver = masternodeKeyDeriver(mainnet, 'mainnet', 'operator')
    expect([0, 1, 2].map(index => deriver.derive(index).address)).toEqual([
      '878cad04aae29eb76171937eb7101452b401b026efbc27db840f130374e6a9ec8443d917277f8921e0ba6678a7709875',
      '8c04974d14df3b5eb23787e21642d25c47609d966bb80f504854e4675657c63f4c4c7056f3f007671b911eb390dec4f7',
      '8d14cad34409c74f9dd587fc00be01ca0c527e3793f016eb2a612d78ec45c650e8942fbff3e1ab44a21a6e575ebe80a1',
    ])
  })

  it('derives the operator secret behind each pinned public key', () => {
    const deriver = masternodeKeyDeriver(mainnet, 'mainnet', 'operator')
    for (const index of [0, 1, 2]) {
      expect(bytesToHex(bls.blsPublicKey(bls.deriveOperatorSecretKey(SEED, 'mainnet', index))))
        .toBe(deriver.derive(index).address)
    }
  })

  it('derives the testnet operator key on coin type 1', () => {
    expect(masternodeKeyDeriver(testnet, 'testnet', 'operator').derive(0).address)
      .toBe('89d8beabae708de1638487f1aff44b38e8c07d9b09f22d76329d6c8ec01e2ad4d030b660bca40ddbd222373a72c5bcef')
  })

  it('stores owner and voting xpubs that reproduce the seed-derived keys', () => {
    const root = HDKey.fromMasterSeed(SEED, HD_VERSIONS.mainnet)
    for (const [role, xpub] of [['owner', mainnet.ownerXpub], ['voting', mainnet.votingXpub]] as const) {
      const fromXpub = HDKey.fromExtendedKey(xpub, HD_VERSIONS.mainnet).deriveChild(7).publicKey
      const fromSeed = root.derive(`${masternodeAccountPath('mainnet', role)}/7`).publicKey
      expect(fromXpub).toEqual(fromSeed)
    }
    expect(masternodeAccountPath('mainnet', 'voting')).toBe("m/9'/5'/3'/1'")
    expect(masternodeAccountPath('testnet', 'owner')).toBe("m/9'/1'/3'/2'")
  })

  // DashSync's DSMasternodeHoldingsDerivationPath, with a non-hardened index.
  it('derives collateral addresses at m/9\'/coin\'/3\'/0\'/i', () => {
    const root = HDKey.fromMasterSeed(SEED, HD_VERSIONS.mainnet)
    const fromSeed = PrivateKey.fromBytes(root.derive("m/9'/5'/3'/0'/4").privateKey!, 'mainnet').getAddress()
    expect(masternodeKeyDeriver(mainnet, 'mainnet', 'collateral').derive(4)).toEqual({
      index: 4, address: fromSeed, derivationPath: "m/9'/5'/3'/0'/4",
    })
  })
})

describe('masternodePublicKey', () => {
  it('lists an owner WIF by the address the seed derives for it', () => {
    const wif = PrivateKey.fromBytes(ownerSecret, 'testnet').toWIF()
    expect(masternodePublicKey('owner', wif, 'testnet')).toBe(masternodeKeyDeriver(testnet, 'testnet', 'owner').derive(0).address)
  })

  it('refuses a WIF made for the other network', () => {
    const wif = PrivateKey.fromBytes(ownerSecret, 'mainnet').toWIF()
    expect(() => masternodePublicKey('voting', wif, 'testnet')).toThrow('Not a testnet private key')
  })

  it('lists an operator secret by its basic-scheme public key', () => {
    expect(masternodePublicKey('operator', `${'00'.repeat(31)}01`, 'mainnet'))
      .toBe('97f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb')
  })

  it('refuses an operator secret outside the scalar field', () => {
    for (const secret of ['00'.repeat(32), 'ff'.repeat(32)]) {
      expect(() => masternodePublicKey('operator', secret, 'mainnet')).toThrow('outside the scalar field')
    }
    expect(() => masternodePublicKey('operator', '01'.repeat(31), 'mainnet')).toThrow('must be 32 bytes')
  })
})

describe('parseMasternodeKey', () => {
  const ownerAddress = masternodeKeyDeriver(testnet, 'testnet', 'owner').derive(0).address
  const operatorSecret = `${'00'.repeat(31)}01`
  const operatorKey = masternodePublicKey('operator', operatorSecret, 'mainnet')

  it('reads public addresses, public keys and operator keys without a secret', () => {
    const publicKey = PrivateKey.fromBytes(ownerSecret, 'testnet', true).getPublicKey().hex()
    expect(parseMasternodeKey('owner', ownerAddress, 'testnet')).toEqual({publicKey: ownerAddress, secret: null})
    expect(parseMasternodeKey('voting', ` ${ownerAddress}\n`, 'testnet')).toEqual({publicKey: ownerAddress, secret: null})
    expect(parseMasternodeKey('owner', publicKey, 'testnet')).toEqual({publicKey: ownerAddress, secret: null})
    expect(parseMasternodeKey('operator', operatorKey.toUpperCase(), 'mainnet')).toEqual({publicKey: operatorKey, secret: null})
    const legacy = bytesToHex(bls.basicToLegacyPublicKey(hexToBytes(operatorKey)))
    expect(parseMasternodeKey('operator', legacy, 'mainnet')).toEqual({publicKey: operatorKey, secret: null})
  })

  it('keeps private secrets and rejects another network address', () => {
    const wif = PrivateKey.fromBytes(ownerSecret, 'testnet').toWIF()
    expect(parseMasternodeKey('owner', wif, 'testnet')).toEqual({publicKey: ownerAddress, secret: wif})
    expect(parseMasternodeKey('operator', operatorSecret, 'testnet')).toEqual({
      publicKey: masternodePublicKey('operator', operatorSecret, 'testnet'), secret: operatorSecret,
    })
    const mainnetAddress = masternodeKeyDeriver(masternodeKeys(SEED, 'mainnet'), 'mainnet', 'owner').derive(0).address
    expect(() => parseMasternodeKey('owner', mainnetAddress, 'testnet')).toThrow('Not a testnet address')
  })
})

describe('ownerScanLimit', () => {
  it('covers the first window when discovery matched nothing', () => {
    expect(ownerScanLimit([])).toBe(49)
  })

  it('reaches one gap past the deepest key discovery matched', () => {
    expect(ownerScanLimit([0, 55])).toBe(105)
    expect(ownerScanLimit([500])).toBe(550)
  })

  it('never passes the deepest index a walk can open', () => {
    expect(ownerScanLimit([10_000])).toBe(2_549)
  })
})
