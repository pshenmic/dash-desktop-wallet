import {describe, it, expect} from 'vitest'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {PrivateKeyWASM} from 'dash-platform-sdk/types.js'
import {DashPlatformSDK} from 'dash-platform-sdk'
import {signingKey, signingKeyFor} from '../../src/main/platform/operations/identity/signingKey'

const keyPair = new KeyPairController()
const SEED = keyPair.mnemonicToSeed('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about')
const hdKey = keyPair.seedToHdKey(SEED, 'testnet')

// Keys at their own derivation index, as this wallet registers them.
function sdkWith(keys: Array<{keyId: number; disabled?: boolean; expiresAt?: number; purpose?: string}>): DashPlatformSDK {
  const publicKeys = keys.map(({keyId, disabled, expiresAt, purpose}) => {
    const {privateKey} = keyPair.deriveIdentityPrivateKey(hdKey, 0, keyId, 'testnet')
    const hash = PrivateKeyWASM.fromBytes(privateKey as Uint8Array, 'testnet').getPublicKeyHash()
    return {
      keyId, purpose: purpose ?? 'DECRYPTION', securityLevel: 'MEDIUM', disabledAt: disabled ? 1 : undefined,
      isExpiredAt: (time: number) => expiresAt != null && expiresAt <= time,
      getPublicKeyHash: () => hash,
    }
  })
  return {keyPair, identities: {getIdentityPublicKeys: async () => publicKeys}} as unknown as DashPlatformSDK
}

describe('signingKey', () => {
  it('signs with the key asked for, not the lowest of its purpose and level', async () => {
    const {publicKey} = await signingKey(sdkWith([{keyId: 4}, {keyId: 6}]), SEED, 'testnet', 'id', 0, 'DECRYPTION', 'MEDIUM', 6)
    expect(publicKey.keyId).toBe(6)
  })

  it('skips a disabled key', async () => {
    const {publicKey} = await signingKey(sdkWith([{keyId: 4, disabled: true}, {keyId: 6}]), SEED, 'testnet', 'id', 0, 'DECRYPTION')
    expect(publicKey.keyId).toBe(6)
  })

  it('skips a key past its expiry', async () => {
    const keys = [{keyId: 4, purpose: 'AUTHENTICATION', expiresAt: Date.now() - 1}, {keyId: 6, purpose: 'AUTHENTICATION'}]
    const {publicKey} = await signingKey(sdkWith(keys), SEED, 'testnet', 'id', 0, 'AUTHENTICATION')
    expect(publicKey.keyId).toBe(6)
  })

  it('signs with a private key resolved in main, matching its on-chain key', async () => {
    const {privateKey} = keyPair.deriveIdentityPrivateKey(hdKey, 0, 6, 'testnet')

    const signed = await signingKeyFor(sdkWith([{keyId: 4}, {keyId: 6}]), 'testnet', 'id',
      {privateKey: privateKey as Uint8Array}, 'DECRYPTION', 'MEDIUM')

    expect(signed.publicKey.keyId).toBe(6)
  })

  it('refuses a private key the identity does not carry', async () => {
    const {privateKey} = keyPair.deriveIdentityPrivateKey(hdKey, 1, 6, 'testnet')

    await expect(signingKeyFor(sdkWith([{keyId: 4}, {keyId: 6}]), 'testnet', 'id',
      {privateKey: privateKey as Uint8Array}, 'DECRYPTION', 'MEDIUM')).rejects.toThrow('no decryption key')
  })
})
