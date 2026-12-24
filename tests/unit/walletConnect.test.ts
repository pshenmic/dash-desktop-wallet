import { describe, expect, it } from 'vitest'
import {
  WC_BIP122_MAINNET_CHAIN,
  WC_BIP122_TESTNET_CHAIN,
  WC_DASHEVO_MAINNET_CHAIN,
  WC_DASHEVO_TESTNET_CHAIN,
  WC_ERR_EXPIRED,
  WC_ERR_UNSUPPORTED_CHAINS,
  WC_ERR_UNSUPPORTED_EVENTS,
  WC_ERR_UNSUPPORTED_METHODS,
  WC_METHOD_APP_CONNECT,
  WC_METHOD_GET_IDENTITIES,
} from '../../src/main/src/constants/walletConnect'
import {
  boundMetadata,
  buildApprovedNamespaces,
  decryptType0,
  decryptType1,
  deriveSymKey,
  encryptType0,
  encryptType1,
  generateRelayAuthKey,
  generateX25519KeyPair,
  isRequestExpired,
  maskProjectId,
  parseJsonRpcMessage,
  parsePairingUri,
  signRelayJwt,
  topicFromSymKey,
  validateProposal,
  validateSessionRequest,
  verifyRelayJwt,
} from '../../src/main/src/utils/walletConnect'
import {
  chainDisplayName,
  isPlausiblePairingUri,
  methodDisplayName,
  peerInitial,
  rejectIsPrimary,
  verifyBadgeMeta,
} from '../../src/renderer/src/utils/walletConnect'

const TOPIC = 'ab'.repeat(32)
const SYM = 'cd'.repeat(32)
const PUB = '11'.repeat(32)

describe('WalletConnect v2 URI parsing', () => {
  it('parses valid v2 pairing URIs', () => {
    const uri = `wc:${TOPIC.toUpperCase()}@2?relay-protocol=irn&symKey=${SYM}&expiryTimestamp=2000000000&methods=dashevo_getIdentities,dashevo_appConnect`
    const parsed = parsePairingUri(uri, 1_700_000_000)
    expect(parsed.topic).toBe(TOPIC)
    expect(parsed.version).toBe(2)
    expect(parsed.relayProtocol).toBe('irn')
    expect(parsed.symKey.length).toBe(32)
    expect(parsed.expiryTimestamp).toBe(2_000_000_000)
    expect(parsed.methods).toEqual([WC_METHOD_GET_IDENTITIES, WC_METHOD_APP_CONNECT])
    expect(isPlausiblePairingUri(uri)).toBe(true)
  })

  it('rejects invalid, non-v2, non-irn, control-char, and expired URIs', () => {
    expect(() => parsePairingUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=${SYM}&expiryTimestamp=100`, 200)).toThrow(/expired/i)
    expect(() => parsePairingUri('https://example.com', 200)).toThrow(/wc:/i)
    expect(() => parsePairingUri(`wc:${TOPIC}@1?relay-protocol=irn&symKey=${SYM}`, 200)).toThrow(/v2/i)
    expect(() => parsePairingUri(`wc:${TOPIC}@2?relay-protocol=waku&symKey=${SYM}`, 200)).toThrow(/irn/i)
    expect(() => parsePairingUri(`wc:short@2?relay-protocol=irn&symKey=${SYM}`, 200)).toThrow(/Topic/i)
    expect(() => parsePairingUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=bad`, 200)).toThrow(/symKey/i)
    expect(() => parsePairingUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=${SYM}\n`, 200)).not.toThrow() // trimmed
    expect(() => parsePairingUri(`wc:${TOPIC}@2?relay-protocol=irn\u0000&symKey=${SYM}`, 200)).toThrow(/control/i)
    expect(isPlausiblePairingUri('wc:bad')).toBe(false)
    expect(isPlausiblePairingUri(`wc:${TOPIC}@1?relay-protocol=irn&symKey=${SYM}`)).toBe(false)
  })
})

describe('WalletConnect v2 crypto primitives', () => {
  it('round-trips Type-0 envelopes and detects tampering', () => {
    const key = new Uint8Array(32).fill(0x42)
    const sealed = encryptType0(key, 'hello walletconnect')
    expect(Buffer.from(decryptType0(key, sealed)).toString('utf8')).toBe('hello walletconnect')

    const raw = Buffer.from(sealed, 'base64')
    raw[raw.length - 1]! ^= 0xff
    expect(() => decryptType0(key, raw.toString('base64'))).toThrow()
    expect(() => decryptType0(new Uint8Array(32).fill(0x99), sealed)).toThrow()
  })

  it('round-trips X25519 ECDH, HKDF-SHA256, and Type-1 envelopes', () => {
    const alice = generateX25519KeyPair()
    const bob = generateX25519KeyPair()
    const eve = generateX25519KeyPair()

    const symA = deriveSymKey(alice.secretKey, bob.publicKey)
    const symB = deriveSymKey(bob.secretKey, alice.publicKey)
    expect(Buffer.from(symA).equals(Buffer.from(symB))).toBe(true)
    expect(topicFromSymKey(symA)).toMatch(/^[0-9a-f]{64}$/)

    const sealed = encryptType1(alice.secretKey, bob.publicKey, 'asymmetric payload')
    expect(Buffer.from(decryptType1(bob.secretKey, sealed)).toString('utf8')).toBe('asymmetric payload')
    expect(() => decryptType1(eve.secretKey, sealed)).toThrow()
    expect(() => decryptType0(symA, sealed)).toThrow()
  })

  it('signs and verifies Ed25519 did:key Relay Auth JWTs', () => {
    const key = generateRelayAuthKey()
    expect(key.didKey.startsWith('did:key:z6Mk')).toBe(true)
    const jwt = signRelayJwt(key, 'wss://relay.walletconnect.org', 1_700_000_000)
    expect(verifyRelayJwt(jwt, 'wss://relay.walletconnect.org', 1_700_000_100)).toBe(key.didKey)
    expect(() => verifyRelayJwt(jwt, 'wss://wrong.example', 1_700_000_100)).toThrow(/audience/i)
    expect(() => verifyRelayJwt(jwt, 'wss://relay.walletconnect.org', 1_700_100_000)).toThrow(/expired/i)
  })
})

describe('WalletConnect v2 namespace & method validation', () => {
  const baseProposal = (
    requiredNamespaces: Record<string, { chains?: string[]; methods?: string[]; events?: string[] }>,
    optionalNamespaces: Record<string, { chains?: string[]; methods?: string[]; events?: string[] }> = {},
    expiryTimestamp = 2_000_000_000,
  ) => ({
    requiredNamespaces,
    optionalNamespaces,
    relays: [{ protocol: 'irn' }],
    proposer: {
      publicKey: PUB,
      metadata: boundMetadata({ name: 'Test dApp', url: 'https://dapp.example' }),
    },
    expiryTimestamp,
  })

  it('accepts matching testnet proposal and builds CAIP-10 namespaces', () => {
    const res = validateProposal(
      baseProposal(
        {
          dashevo: {
            chains: [WC_DASHEVO_TESTNET_CHAIN],
            methods: [WC_METHOD_GET_IDENTITIES, WC_METHOD_APP_CONNECT],
          },
        },
        {
          bip122: {
            chains: [WC_BIP122_TESTNET_CHAIN, WC_BIP122_MAINNET_CHAIN],
            methods: ['bip122_sign'],
          },
          eip155: {
            chains: ['eip155:1'],
            methods: ['eth_sendTransaction'],
          },
        },
      ),
      'testnet',
      1_700_000_000,
    )
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const ns = buildApprovedNamespaces(res.plan, ['id123'], [])
    expect(ns.dashevo?.accounts).toEqual([`${WC_DASHEVO_TESTNET_CHAIN}:id123`])
    expect(ns.bip122?.methods).toEqual([])
    expect(ns.eip155).toBeUndefined()
  })

  it('rejects mismatched network chains with code 5100', () => {
    const mainnetOnTestnet = validateProposal(
      baseProposal({
        dashevo: { chains: [WC_DASHEVO_MAINNET_CHAIN], methods: [WC_METHOD_GET_IDENTITIES] },
      }),
      'testnet',
      1_700_000_000,
    )
    expect(mainnetOnTestnet).toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_CHAINS })

    const testnetOnMainnet = validateProposal(
      baseProposal({
        dashevo: { chains: [WC_DASHEVO_TESTNET_CHAIN], methods: [WC_METHOD_GET_IDENTITIES] },
      }),
      'mainnet',
      1_700_000_000,
    )
    expect(testnetOnMainnet).toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_CHAINS })
  })

  it('rejects forbidden signing methods with 5101 and events with 5102', () => {
    for (const forbidden of ['dashevo_signStateTransition', 'dashevo_signAndBroadcastStateTransition']) {
      const res = validateProposal(
        baseProposal({
          dashevo: { chains: [WC_DASHEVO_TESTNET_CHAIN], methods: [forbidden] },
        }),
        'testnet',
        1_700_000_000,
      )
      expect(res).toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_METHODS })
    }

    const withEvents = validateProposal(
      baseProposal({
        dashevo: { chains: [WC_DASHEVO_TESTNET_CHAIN], methods: [WC_METHOD_GET_IDENTITIES], events: ['accountsChanged'] },
      }),
      'testnet',
      1_700_000_000,
    )
    expect(withEvents).toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_EVENTS })

    const expired = validateProposal(
      baseProposal({
        dashevo: { chains: [WC_DASHEVO_TESTNET_CHAIN], methods: [WC_METHOD_GET_IDENTITIES] },
      }, {}, 100),
      'testnet',
      200,
    )
    expect(expired).toMatchObject({ ok: false, code: WC_ERR_EXPIRED })
  })

  it('validates session requests against approved namespaces', () => {
    const ns = {
      dashevo: {
        chains: [WC_DASHEVO_TESTNET_CHAIN],
        accounts: [`${WC_DASHEVO_TESTNET_CHAIN}:id123`],
        methods: [WC_METHOD_GET_IDENTITIES],
        events: [],
      },
    }
    expect(validateSessionRequest(ns, WC_DASHEVO_TESTNET_CHAIN, WC_METHOD_GET_IDENTITIES, 'testnet')).toEqual({ ok: true })
    expect(validateSessionRequest(ns, WC_DASHEVO_TESTNET_CHAIN, WC_METHOD_APP_CONNECT, 'testnet'))
      .toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_METHODS })
    expect(validateSessionRequest(ns, WC_DASHEVO_MAINNET_CHAIN, WC_METHOD_GET_IDENTITIES, 'testnet'))
      .toMatchObject({ ok: false, code: WC_ERR_UNSUPPORTED_CHAINS })
  })

  it('guards request remaining TTL, clips metadata, and parses JSON-RPC', () => {
    expect(isRequestExpired(1030, 1000, 30)).toBe(true)
    expect(isRequestExpired(1031, 1000, 30)).toBe(false)
    expect(maskProjectId('abcdef1234567890')).toBe('abcd••••7890')
    expect(maskProjectId(null)).toBeNull()

    const clipped = boundMetadata({
      name: 'n'.repeat(500),
      description: 'd'.repeat(1000),
      url: 'u'.repeat(1000),
      icons: Array(10).fill('i'.repeat(1000)),
    })
    expect(clipped.name.length).toBe(128)
    expect(clipped.description.length).toBe(512)
    expect(clipped.icons.length).toBe(4)

    expect(parseJsonRpcMessage('{"id":7,"jsonrpc":"2.0","result":true}')).toEqual({
      kind: 'result',
      id: 7,
      result: true,
    })
    expect(parseJsonRpcMessage('not json')).toBeNull()
  })
})

describe('WalletConnect renderer helpers', () => {
  it('formats chains, methods, verify badges, and risk defaults', () => {
    expect(chainDisplayName(WC_DASHEVO_TESTNET_CHAIN)).toBe('Dash Platform (Testnet)')
    expect(chainDisplayName(WC_DASHEVO_MAINNET_CHAIN)).toBe('Dash Platform (Mainnet)')
    expect(methodDisplayName(WC_METHOD_GET_IDENTITIES)).toBe('Get identities')
    expect(methodDisplayName(WC_METHOD_APP_CONNECT)).toBe('App Connect')
    expect(verifyBadgeMeta('unverified').variant).toBe('warning')
    expect(verifyBadgeMeta('domainMismatch').variant).toBe('error')
    expect(rejectIsPrimary('scam')).toBe(true)
    expect(rejectIsPrimary('domainMismatch')).toBe(true)
    expect(rejectIsPrimary('unverified')).toBe(false)
    expect(peerInitial('dashpay demo')).toBe('D')
    expect(peerInitial('   ')).toBe('?')
  })
})
