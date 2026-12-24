import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'node:crypto'
import { base58 } from '@scure/base'
import {
  WC_APP_CONNECT_MIN_REMAINING_SECS,
  WC_BIP122_MAINNET_CHAIN,
  WC_BIP122_NAMESPACE,
  WC_BIP122_TESTNET_CHAIN,
  WC_DASHEVO_MAINNET_CHAIN,
  WC_DASHEVO_NAMESPACE,
  WC_DASHEVO_TESTNET_CHAIN,
  WC_ED25519_PKCS8_PREFIX,
  WC_ED25519_SPKI_PREFIX,
  WC_ENVELOPE_TYPE_0,
  WC_ENVELOPE_TYPE_1,
  WC_ERR_EXPIRED,
  WC_ERR_UNSUPPORTED_CHAINS,
  WC_ERR_UNSUPPORTED_EVENTS,
  WC_ERR_UNSUPPORTED_METHODS,
  WC_ERR_USER_REJECTED,
  WC_IV_LEN,
  WC_JWT_TTL_SECS,
  WC_MAX_METADATA_ICONS,
  WC_MAX_METADATA_NAME,
  WC_MAX_METADATA_TEXT,
  WC_MAX_URI_BYTES,
  WC_MIN_RPC_ID,
  WC_MULTICODEC_ED25519_PUB,
  WC_PUBKEY_LEN,
  WC_SUPPORTED_DASHEVO_METHODS,
  WC_TAG_LEN,
  WC_X25519_PKCS8_PREFIX,
  WC_X25519_SPKI_PREFIX,
} from '../constants/walletConnect'
import type { Network } from '../types/Network'
import type {
  WalletConnectApprovedNamespace,
  WalletConnectApprovedPlan,
  WalletConnectJsonRpcMessage,
  WalletConnectMetadata,
  WalletConnectPairingUri,
  WalletConnectProposal,
  WalletConnectProposalValidation,
  WalletConnectRelayAuthKey,
  WalletConnectRequestValidation,
  WalletConnectX25519KeyPair,
} from '../types/WalletConnect'

const HEX_64_RE = /^[0-9a-fA-F]{64}$/
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/

const SUPPORTED_METHODS_SET = new Set<string>(WC_SUPPORTED_DASHEVO_METHODS)

export function unixSeconds(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000)
}

export function rpcIdSeed(nowMs: number = Date.now()): number {
  const jitter = randomBytes(2).readUInt16LE(0) % 1000
  return Math.max(nowMs * 1000 + jitter, WC_MIN_RPC_ID)
}

export function chainsForNetwork(network: Network): { dashevo: string; bip122: string } {
  if (network === 'mainnet') {
    return { dashevo: WC_DASHEVO_MAINNET_CHAIN, bip122: WC_BIP122_MAINNET_CHAIN }
  }
  return { dashevo: WC_DASHEVO_TESTNET_CHAIN, bip122: WC_BIP122_TESTNET_CHAIN }
}

function isOtherNetworkChain(chain: string, network: Network): boolean {
  if (network === 'testnet') {
    return chain === WC_DASHEVO_MAINNET_CHAIN || chain === WC_BIP122_MAINNET_CHAIN
  }
  return chain === WC_DASHEVO_TESTNET_CHAIN || chain === WC_BIP122_TESTNET_CHAIN
}

export function decodeHex32(value: string): Uint8Array {
  if (!HEX_64_RE.test(value)) {
    throw new Error('Expected 32-byte hex string')
  }
  return new Uint8Array(Buffer.from(value, 'hex'))
}

export function encodeHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('hex')
}

export function maskProjectId(projectId: string | null): string | null {
  if (!projectId) return null
  const trimmed = projectId.trim()
  if (trimmed.length <= 8) return '••••••••'
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

export function parsePairingUri(raw: string, nowSecs: number = unixSeconds()): WalletConnectPairingUri {
  const trimmed = raw.trim()
  if (trimmed.length > WC_MAX_URI_BYTES) {
    throw new Error('URI is too long')
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    throw new Error('URI contains control characters')
  }
  if (!trimmed.startsWith('wc:')) {
    throw new Error('Missing wc: scheme')
  }
  const rest = trimmed.slice(3)
  const qIdx = rest.indexOf('?')
  if (qIdx < 0) {
    throw new Error('Missing query parameters')
  }
  const topicVersion = rest.slice(0, qIdx)
  const query = rest.slice(qIdx + 1)
  const atIdx = topicVersion.indexOf('@')
  if (atIdx < 0) {
    throw new Error('Missing @version')
  }
  const topic = topicVersion.slice(0, atIdx)
  const versionStr = topicVersion.slice(atIdx + 1)
  if (!HEX_64_RE.test(topic)) {
    throw new Error('Topic must be 32 bytes of hex')
  }
  if (!/^\d+$/.test(versionStr)) {
    throw new Error('Invalid version')
  }
  const version = Number(versionStr)
  if (version !== 2) {
    throw new Error('Only WalletConnect v2 is supported')
  }

  const params = new URLSearchParams(query)
  const relayProtocol = params.get('relay-protocol')
  if (!relayProtocol) {
    throw new Error('Missing relay-protocol')
  }
  if (relayProtocol !== 'irn') {
    throw new Error('Only irn relay is supported')
  }

  const symKeyHex = params.get('symKey')
  if (!symKeyHex) {
    throw new Error('Missing symKey')
  }
  if (!HEX_64_RE.test(symKeyHex)) {
    throw new Error('symKey must be 64 hex characters')
  }
  const symKey = decodeHex32(symKeyHex)

  const expiryParam = params.get('expiryTimestamp')
  let expiryTimestamp: number | null = null
  if (expiryParam !== null) {
    if (!/^\d+$/.test(expiryParam)) {
      throw new Error('Invalid expiryTimestamp')
    }
    expiryTimestamp = Number(expiryParam)
    if (!Number.isSafeInteger(expiryTimestamp)) {
      throw new Error('Invalid expiryTimestamp')
    }
    if (expiryTimestamp <= nowSecs) {
      throw new Error('Pairing URI has expired')
    }
  }

  const methodsParam = params.get('methods')
  const methods = methodsParam
    ? methodsParam.split(',').map(m => m.trim()).filter(m => m.length > 0)
    : []

  return {
    topic: topic.toLowerCase(),
    version,
    relayProtocol,
    symKey,
    expiryTimestamp,
    methods,
  }
}

function clipText(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max)
}

export function boundMetadata(meta: Partial<WalletConnectMetadata> | null | undefined): WalletConnectMetadata {
  const icons = Array.isArray(meta?.icons)
    ? meta.icons
        .filter((icon): icon is string => typeof icon === 'string' && icon.length > 0)
        .slice(0, WC_MAX_METADATA_ICONS)
        .map(icon => clipText(icon, WC_MAX_METADATA_TEXT))
    : []

  return {
    name: clipText(typeof meta?.name === 'string' ? meta.name : 'Unknown dApp', WC_MAX_METADATA_NAME),
    description: clipText(typeof meta?.description === 'string' ? meta.description : '', WC_MAX_METADATA_TEXT),
    url: clipText(typeof meta?.url === 'string' ? meta.url : '', WC_MAX_METADATA_TEXT),
    icons,
  }
}

export function validateProposal(
  proposal: Pick<WalletConnectProposal, 'requiredNamespaces' | 'optionalNamespaces' | 'relays' | 'proposer' | 'expiryTimestamp'>,
  network: Network,
  nowSecs: number = unixSeconds(),
): WalletConnectProposalValidation {
  if (proposal.expiryTimestamp <= nowSecs) {
    return { ok: false, code: WC_ERR_EXPIRED, message: 'Proposal expired' }
  }
  if (proposal.relays.length > 0 && !proposal.relays.some(relay => relay.protocol === 'irn')) {
    return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: 'Only irn relay is supported' }
  }
  if (!HEX_64_RE.test(proposal.proposer.publicKey)) {
    return { ok: false, code: WC_ERR_USER_REJECTED, message: 'Invalid proposer public key' }
  }

  const { dashevo: dashevoChain, bip122: bip122Chain } = chainsForNetwork(network)
  let dashevoMethods: string[] | null = null
  let includeBip122 = false

  for (const [nsKey, req] of Object.entries(proposal.requiredNamespaces)) {
    if (isOtherNetworkChain(nsKey, network)) {
      return {
        ok: false,
        code: WC_ERR_UNSUPPORTED_CHAINS,
        message: `Chain ${nsKey} does not match active ${network} network`,
      }
    }

    if (nsKey === WC_DASHEVO_NAMESPACE || nsKey === dashevoChain) {
      const chains = nsKey === dashevoChain && (!req.chains || req.chains.length === 0)
        ? [dashevoChain]
        : (req.chains ?? [])
      if (chains.length === 0) {
        return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: `No chains specified for ${nsKey}` }
      }
      for (const chain of chains) {
        if (chain !== dashevoChain) {
          return {
            ok: false,
            code: WC_ERR_UNSUPPORTED_CHAINS,
            message: isOtherNetworkChain(chain, network)
              ? `Chain ${chain} does not match active ${network} network`
              : `Unsupported chain: ${chain}`,
          }
        }
      }
      for (const method of req.methods ?? []) {
        if (!SUPPORTED_METHODS_SET.has(method)) {
          return { ok: false, code: WC_ERR_UNSUPPORTED_METHODS, message: `Method not supported: ${method}` }
        }
      }
      const firstEvent = req.events?.[0]
      if (firstEvent !== undefined) {
        return { ok: false, code: WC_ERR_UNSUPPORTED_EVENTS, message: `Unsupported event: ${firstEvent}` }
      }
      if (dashevoMethods === null) dashevoMethods = []
      for (const method of req.methods ?? []) {
        if (!dashevoMethods.includes(method)) dashevoMethods.push(method)
      }
    } else if (nsKey === WC_BIP122_NAMESPACE || nsKey === bip122Chain) {
      const chains = nsKey === bip122Chain && (!req.chains || req.chains.length === 0)
        ? [bip122Chain]
        : (req.chains ?? [])
      if (chains.length === 0) {
        return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: `No chains specified for ${nsKey}` }
      }
      for (const chain of chains) {
        if (chain !== bip122Chain) {
          return {
            ok: false,
            code: WC_ERR_UNSUPPORTED_CHAINS,
            message: isOtherNetworkChain(chain, network)
              ? `Chain ${chain} does not match active ${network} network`
              : `Unsupported chain: ${chain}`,
          }
        }
      }
      const firstMethod = req.methods?.[0]
      if (firstMethod !== undefined) {
        return { ok: false, code: WC_ERR_UNSUPPORTED_METHODS, message: `Method not supported: ${firstMethod}` }
      }
      const firstEvent = req.events?.[0]
      if (firstEvent !== undefined) {
        return { ok: false, code: WC_ERR_UNSUPPORTED_EVENTS, message: `Unsupported event: ${firstEvent}` }
      }
      includeBip122 = true
    } else {
      return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: `Unsupported namespace: ${nsKey}` }
    }
  }

  for (const [nsKey, opt] of Object.entries(proposal.optionalNamespaces)) {
    if (nsKey === WC_DASHEVO_NAMESPACE || nsKey === dashevoChain) {
      const hasChain = nsKey === dashevoChain || (opt.chains ?? []).includes(dashevoChain)
      if (hasChain) {
        if (dashevoMethods === null) dashevoMethods = []
        for (const method of opt.methods ?? []) {
          if (SUPPORTED_METHODS_SET.has(method) && !dashevoMethods.includes(method)) {
            dashevoMethods.push(method)
          }
        }
      }
    } else if (nsKey === WC_BIP122_NAMESPACE || nsKey === bip122Chain) {
      const hasChain = nsKey === bip122Chain || (opt.chains ?? []).includes(bip122Chain)
      if (hasChain) includeBip122 = true
    }
  }

  if (dashevoMethods === null && !includeBip122) {
    return {
      ok: false,
      code: WC_ERR_UNSUPPORTED_CHAINS,
      message: `No supported ${network} namespace requested`,
    }
  }

  return {
    ok: true,
    plan: {
      network,
      dashevoMethods,
      includeBip122,
    },
  }
}

export function buildApprovedNamespaces(
  plan: WalletConnectApprovedPlan,
  identityIds: string[],
  coreAddresses: string[] = [],
): Record<string, WalletConnectApprovedNamespace> {
  const { dashevo: dashevoChain, bip122: bip122Chain } = chainsForNetwork(plan.network)
  const out: Record<string, WalletConnectApprovedNamespace> = {}

  if (plan.dashevoMethods !== null) {
    out[WC_DASHEVO_NAMESPACE] = {
      chains: [dashevoChain],
      accounts: identityIds.length > 0
        ? identityIds.map(id => `${dashevoChain}:${id}`)
        : [`${dashevoChain}:none`],
      methods: [...plan.dashevoMethods],
      events: [],
    }
  }

  if (plan.includeBip122) {
    out[WC_BIP122_NAMESPACE] = {
      chains: [bip122Chain],
      accounts: coreAddresses.length > 0
        ? coreAddresses.map(addr => `${bip122Chain}:${addr}`)
        : [`${bip122Chain}:none`],
      methods: [],
      events: [],
    }
  }

  return out
}

export function validateSessionRequest(
  sessionNamespaces: Record<string, WalletConnectApprovedNamespace>,
  chainId: string,
  method: string,
  network: Network,
): WalletConnectRequestValidation {
  const { dashevo: dashevoChain } = chainsForNetwork(network)
  if (isOtherNetworkChain(chainId, network)) {
    return {
      ok: false,
      code: WC_ERR_UNSUPPORTED_CHAINS,
      message: `Chain ${chainId} does not match active ${network} network`,
    }
  }
  if (chainId !== dashevoChain) {
    return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: `Unsupported chain: ${chainId}` }
  }
  if (!SUPPORTED_METHODS_SET.has(method)) {
    return { ok: false, code: WC_ERR_UNSUPPORTED_METHODS, message: `Method not supported: ${method}` }
  }
  const ns = sessionNamespaces[WC_DASHEVO_NAMESPACE]
  if (!ns || !(ns.chains ?? []).includes(chainId)) {
    return { ok: false, code: WC_ERR_UNSUPPORTED_CHAINS, message: `Chain not authorized: ${chainId}` }
  }
  if (!ns.methods.includes(method)) {
    return { ok: false, code: WC_ERR_UNSUPPORTED_METHODS, message: `Method not authorized: ${method}` }
  }
  return { ok: true }
}

export function isRequestExpired(
  expiresAt: number,
  nowSecs: number = unixSeconds(),
  minRemainingSecs: number = WC_APP_CONNECT_MIN_REMAINING_SECS,
): boolean {
  return expiresAt - nowSecs <= minRemainingSecs
}

export function parseJsonRpcMessage(raw: string): WalletConnectJsonRpcMessage | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const obj = parsed as Record<string, unknown>
  if (typeof obj.id !== 'number' || !Number.isFinite(obj.id)) return null
  if (typeof obj.method === 'string') {
    return { kind: 'request', id: obj.id, method: obj.method, params: obj.params ?? null }
  }
  if (typeof obj.error === 'object' && obj.error !== null) {
    const err = obj.error as Record<string, unknown>
    if (typeof err.code === 'number' && typeof err.message === 'string') {
      return { kind: 'error', id: obj.id, error: { code: err.code, message: err.message } }
    }
    return null
  }
  if ('result' in obj) {
    return { kind: 'result', id: obj.id, result: obj.result }
  }
  return null
}

// --- Node.js built-in cryptographic primitives matching WC v2 wire spec ---

export function generateX25519KeyPair(): WalletConnectX25519KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('x25519')
  const privDer = privateKey.export({ format: 'der', type: 'pkcs8' })
  const pubDer = publicKey.export({ format: 'der', type: 'spki' })
  return {
    secretKey: new Uint8Array(privDer.subarray(privDer.length - 32)),
    publicKey: new Uint8Array(pubDer.subarray(pubDer.length - 32)),
  }
}

export function x25519PublicFromSecret(secretKey: Uint8Array): Uint8Array {
  const priv = createPrivateKey({
    key: Buffer.concat([WC_X25519_PKCS8_PREFIX, secretKey]),
    format: 'der',
    type: 'pkcs8',
  })
  const pubDer = createPublicKey(priv).export({ format: 'der', type: 'spki' })
  return new Uint8Array(pubDer.subarray(pubDer.length - 32))
}

export function deriveSymKey(selfSecret: Uint8Array, peerPublic: Uint8Array): Uint8Array {
  const priv = createPrivateKey({
    key: Buffer.concat([WC_X25519_PKCS8_PREFIX, selfSecret]),
    format: 'der',
    type: 'pkcs8',
  })
  const pub = createPublicKey({
    key: Buffer.concat([WC_X25519_SPKI_PREFIX, peerPublic]),
    format: 'der',
    type: 'spki',
  })
  const shared = diffieHellman({ privateKey: priv, publicKey: pub })
  if (shared.every(byte => byte === 0)) {
    throw new Error('Invalid low-order X25519 shared secret')
  }
  const derived = hkdfSync('sha256', shared, Buffer.alloc(0), Buffer.alloc(0), 32)
  return new Uint8Array(derived)
}

export function topicFromSymKey(symKey: Uint8Array): string {
  return createHash('sha256').update(symKey).digest('hex')
}

export function encryptType0(symKey: Uint8Array, plaintext: Uint8Array | string): string {
  const iv = randomBytes(WC_IV_LEN)
  const cipher = createCipheriv('chacha20-poly1305', symKey, iv, { authTagLength: WC_TAG_LEN })
  const data = typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf8') : Buffer.from(plaintext)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([Buffer.from([WC_ENVELOPE_TYPE_0]), iv, encrypted, tag]).toString('base64')
}

export function decryptType0(symKey: Uint8Array, encoded: string): Uint8Array {
  const raw = Buffer.from(encoded.trim(), 'base64')
  if (raw.length < 1 + WC_IV_LEN + WC_TAG_LEN || raw[0] !== WC_ENVELOPE_TYPE_0) {
    throw new Error('Invalid or tampered Type-0 envelope')
  }
  const iv = raw.subarray(1, 1 + WC_IV_LEN)
  const tag = raw.subarray(raw.length - WC_TAG_LEN)
  const ciphertext = raw.subarray(1 + WC_IV_LEN, raw.length - WC_TAG_LEN)
  const decipher = createDecipheriv('chacha20-poly1305', symKey, iv, { authTagLength: WC_TAG_LEN })
  decipher.setAuthTag(tag)
  return new Uint8Array(Buffer.concat([decipher.update(ciphertext), decipher.final()]))
}

export function encryptType1(
  senderSecret: Uint8Array,
  recipientPublic: Uint8Array,
  plaintext: Uint8Array | string,
): string {
  const derived = deriveSymKey(senderSecret, recipientPublic)
  const senderPub = x25519PublicFromSecret(senderSecret)
  const iv = randomBytes(WC_IV_LEN)
  const cipher = createCipheriv('chacha20-poly1305', derived, iv, { authTagLength: WC_TAG_LEN })
  const data = typeof plaintext === 'string' ? Buffer.from(plaintext, 'utf8') : Buffer.from(plaintext)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([Buffer.from([WC_ENVELOPE_TYPE_1]), Buffer.from(senderPub), iv, encrypted, tag]).toString('base64')
}

export function decryptType1(recipientSecret: Uint8Array, encoded: string): Uint8Array {
  const raw = Buffer.from(encoded.trim(), 'base64')
  const headerLen = 1 + WC_PUBKEY_LEN + WC_IV_LEN
  if (raw.length < headerLen + WC_TAG_LEN || raw[0] !== WC_ENVELOPE_TYPE_1) {
    throw new Error('Invalid or tampered Type-1 envelope')
  }
  const senderPub = raw.subarray(1, 1 + WC_PUBKEY_LEN)
  const iv = raw.subarray(1 + WC_PUBKEY_LEN, headerLen)
  const tag = raw.subarray(raw.length - WC_TAG_LEN)
  const ciphertext = raw.subarray(headerLen, raw.length - WC_TAG_LEN)
  const derived = deriveSymKey(recipientSecret, senderPub)
  const decipher = createDecipheriv('chacha20-poly1305', derived, iv, { authTagLength: WC_TAG_LEN })
  decipher.setAuthTag(tag)
  return new Uint8Array(Buffer.concat([decipher.update(ciphertext), decipher.final()]))
}

function ed25519DidKey(publicKey: Uint8Array): string {
  const prefixed = new Uint8Array(WC_MULTICODEC_ED25519_PUB.length + publicKey.length)
  prefixed.set(WC_MULTICODEC_ED25519_PUB, 0)
  prefixed.set(publicKey, WC_MULTICODEC_ED25519_PUB.length)
  return `did:key:z${base58.encode(prefixed)}`
}

export function generateRelayAuthKey(): WalletConnectRelayAuthKey {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const privDer = privateKey.export({ format: 'der', type: 'pkcs8' })
  const pubDer = publicKey.export({ format: 'der', type: 'spki' })
  const seed = new Uint8Array(privDer.subarray(privDer.length - 32))
  const pub = new Uint8Array(pubDer.subarray(pubDer.length - 32))
  return {
    seed,
    publicKey: pub,
    didKey: ed25519DidKey(pub),
  }
}

export function signRelayJwt(
  authKey: WalletConnectRelayAuthKey,
  relayUrl: string,
  nowSecs: number = unixSeconds(),
): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'EdDSA', typ: 'JWT' })).toString('base64url')
  const claimsB64 = Buffer.from(JSON.stringify({
    iss: authKey.didKey,
    sub: randomBytes(32).toString('hex'),
    aud: relayUrl,
    iat: nowSecs,
    exp: nowSecs + WC_JWT_TTL_SECS,
  })).toString('base64url')
  const signingInput = `${headerB64}.${claimsB64}`
  const priv = createPrivateKey({
    key: Buffer.concat([WC_ED25519_PKCS8_PREFIX, authKey.seed]),
    format: 'der',
    type: 'pkcs8',
  })
  const signature = cryptoSign(null, Buffer.from(signingInput, 'utf8'), priv)
  return `${signingInput}.${signature.toString('base64url')}`
}

export function verifyRelayJwt(
  token: string,
  expectedAud: string | null = null,
  nowSecs: number = unixSeconds(),
): string {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed JWT')
  const [headerB64, claimsB64, sigB64] = parts as [string, string, string]
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { alg?: string; typ?: string }
  if (header.alg !== 'EdDSA' || header.typ !== 'JWT') {
    throw new Error('Unsupported JWT alg/typ')
  }
  const claims = JSON.parse(Buffer.from(claimsB64, 'base64url').toString('utf8')) as {
    iss?: string
    aud?: string
    exp?: number
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSecs) {
    throw new Error('JWT expired')
  }
  if (expectedAud !== null && claims.aud !== expectedAud) {
    throw new Error('JWT audience mismatch')
  }
  if (typeof claims.iss !== 'string' || !claims.iss.startsWith('did:key:z')) {
    throw new Error('Invalid did:key issuer')
  }
  const decoded = base58.decode(claims.iss.slice('did:key:z'.length))
  if (decoded.length !== 34 || decoded[0] !== 0xed || decoded[1] !== 0x01) {
    throw new Error('Invalid ed25519 multicodec')
  }
  const pubKey = createPublicKey({
    key: Buffer.concat([WC_ED25519_SPKI_PREFIX, decoded.subarray(2)]),
    format: 'der',
    type: 'spki',
  })
  const sig = Buffer.from(sigB64, 'base64url')
  if (sig.length !== 64) {
    throw new Error('Invalid JWT signature length')
  }
  const signingInput = Buffer.from(`${headerB64}.${claimsB64}`, 'utf8')
  if (!cryptoVerify(null, signingInput, pubKey, sig)) {
    throw new Error('Invalid JWT signature')
  }
  return claims.iss
}
