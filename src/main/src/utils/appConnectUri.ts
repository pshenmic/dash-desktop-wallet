import {createHash} from 'node:crypto'
import {
  APP_CONNECT_MAX_AGE_MS,
  APP_CONNECT_MAX_SKEW_MS,
  APP_SIGN_MAX_AHEAD_SECS,
  BASE58_ID_PATTERN,
  MAX_CONNECT_URI_BYTES,
  MAX_SIGN_URI_BYTES,
} from '../constants/dashPayEnhancements'
import type {AppConnectInspection, AppConnectKeySpec, StashedLinkKind} from '../types/DashPayEnhancements'
import type {Network} from '../types/Network'

const NETWORK_CODES: Record<string, Network> = {
  m: 'mainnet',
  mainnet: 'mainnet',
  t: 'testnet',
  testnet: 'testnet',
}

const VALID_PURPOSES = new Set<AppConnectKeySpec['purpose']>([
  'AUTHENTICATION',
  'ENCRYPTION',
  'DECRYPTION',
  'TRANSFER',
])

const VALID_LEVELS = new Set<AppConnectKeySpec['securityLevel']>([
  'MASTER',
  'CRITICAL',
  'HIGH',
  'MEDIUM',
])

export function buildDashPayUserUri(identityId: string, username?: string | null): string {
  const params = new URLSearchParams({id: identityId.trim()})
  const cleanName = username?.trim()
  if (cleanName) params.set('username', cleanName)
  return `dashpay://user?${params.toString()}`
}

export function parseDashPayUserUri(raw: string): {identityId: string; username: string | null} | null {
  const trimmed = raw.trim()
  if (!trimmed.toLowerCase().startsWith('dashpay://user')) return null
  try {
    const url = new URL(trimmed)
    const id = url.searchParams.get('id')?.trim() ?? ''
    if (!BASE58_ID_PATTERN.test(id)) return null
    const username = url.searchParams.get('username')?.trim() || null
    return {identityId: id, username}
  } catch {
    return null
  }
}

export function classifyDashPayLink(raw: string): StashedLinkKind | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0 || /[\u0000-\u001f\u007f]/.test(trimmed)) return null
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('dashpay://user')) {
    return parseDashPayUserUri(trimmed) != null ? 'contact' : null
  }
  if (
    lower.startsWith('dashpay://invite') ||
    lower.startsWith('https://invitations.dashpay.io') ||
    lower.startsWith('https://invitations.dash.org')
  ) {
    return 'invitation'
  }
  if (lower.startsWith('dash:') || lower.startsWith('pay:')) {
    return 'payment'
  }
  return null
}

export function redactSensitiveUri(raw: string): string {
  const trimmed = raw.trim()
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('dashpay://invite') || lower.includes('invitations.dash')) return 'dashpay://invite?[redacted]'
  if (lower.startsWith('dashpay://sign')) return 'dashpay://sign?[redacted]'
  if (lower.startsWith('dashpay://connect')) return 'dashpay://connect?[redacted]'
  return trimmed.slice(0, 48)
}

function validateHttpsCallback(raw: string | null): string | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:') return null
    if (parsed.username !== '' || parsed.password !== '') return null
    return parsed.toString()
  } catch {
    return null
  }
}

function parseKeySpecs(raw: string | null, defaultContractId: string | null): AppConnectKeySpec[] {
  if (!raw) {
    return [{
      purpose: 'AUTHENTICATION',
      securityLevel: 'HIGH',
      contractId: defaultContractId,
      documentType: null,
    }]
  }
  const specs: AppConnectKeySpec[] = []
  for (const part of raw.split(',')) {
    const segments = part.trim().split(':').map(segment => segment.trim())
    const purpose = (segments[0] ?? 'AUTHENTICATION').toUpperCase() as AppConnectKeySpec['purpose']
    const level = (segments[1] ?? 'HIGH').toUpperCase() as AppConnectKeySpec['securityLevel']
    const docType = segments[2] || null
    if (!VALID_PURPOSES.has(purpose) || !VALID_LEVELS.has(level)) continue
    specs.push({
      purpose,
      securityLevel: level,
      contractId: defaultContractId,
      documentType: docType,
    })
  }
  return specs.slice(0, 6)
}

function base64UrlDecode(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4)
  const buffer = Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
  return buffer.byteLength > 0 ? Uint8Array.from(buffer) : null
}

function originFromCallback(callbackUrl: string | null, explicitOrigin: string | null): string | null {
  if (explicitOrigin) {
    try {
      return new URL(explicitOrigin).origin
    } catch {
      return explicitOrigin
    }
  }
  if (!callbackUrl) return null
  try {
    return new URL(callbackUrl).origin
  } catch {
    return null
  }
}

export function parseAppConnectUri(raw: string, activeNetwork: Network, nowMs = Date.now()): AppConnectInspection {
  const trimmed = raw.trim()
  const invalid = (error: string, kind: 'connect' | 'sign' = 'connect'): AppConnectInspection => ({
    kind,
    valid: false,
    error,
    network: null,
    appName: null,
    origin: null,
    contractId: null,
    contractFound: null,
    contractOwnerId: null,
    callbackUrl: null,
    requestedKeys: [],
    expiresAt: null,
    expired: false,
    transitionBytes: null,
    transitionHash: null,
    summary: error,
  })

  if (Buffer.byteLength(trimmed, 'utf8') === 0) return invalid('URI is required')

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return invalid('Invalid URI format')
  }

  if (url.protocol.toLowerCase() !== 'dashpay:') return invalid('Expected a dashpay:// URI')
  if (url.username !== '' || url.password !== '' || url.port !== '' || url.hash !== '') {
    return invalid('URI must not contain credentials, port, or fragment')
  }

  const host = url.hostname.toLowerCase()
  if (host === 'sign') return parseAppSignUri(trimmed, activeNetwork, Math.floor(nowMs / 1000))
  if (host !== 'connect') return invalid('Expected dashpay://connect or dashpay://sign')
  if (Buffer.byteLength(trimmed, 'utf8') > MAX_CONNECT_URI_BYTES) {
    return invalid('Connect URI exceeds maximum size')
  }

  const networkCode = url.searchParams.get('n')?.toLowerCase() ?? ''
  const network = NETWORK_CODES[networkCode] ?? null
  if (network == null) return invalid('Missing or unsupported network parameter')
  if (network !== activeNetwork) {
    return {
      ...invalid(`Request is for ${network}, active wallet is ${activeNetwork}`),
      network,
    }
  }

  const callbackRaw = url.searchParams.get('cb')
  const callbackUrl = validateHttpsCallback(callbackRaw)
  if (callbackRaw != null && callbackUrl == null) {
    return invalid('Callback URL must be HTTPS')
  }

  const contractId = url.searchParams.get('contract')?.trim() || url.searchParams.get('app')?.trim() || null
  if (contractId != null && !BASE58_ID_PATTERN.test(contractId)) {
    return invalid('Invalid contract identifier')
  }

  const appName = url.searchParams.get('name')?.trim().slice(0, 64) || originFromCallback(callbackUrl, null) || 'DashPay App'
  const origin = originFromCallback(callbackUrl, url.searchParams.get('origin')?.trim() || null)
  const requestedKeys = parseKeySpecs(url.searchParams.get('keys'), contractId)

  const tsRaw = url.searchParams.get('ts') ?? url.searchParams.get('createdAt')
  let expiresAt: number | null = null
  let expired = false
  if (tsRaw != null) {
    const ts = Number(tsRaw)
    if (!Number.isFinite(ts) || ts <= 0) return invalid('Invalid request timestamp')
    const tsMs = ts < 1e12 ? ts * 1000 : ts
    expiresAt = tsMs + APP_CONNECT_MAX_AGE_MS
    if (tsMs > nowMs + APP_CONNECT_MAX_SKEW_MS) return invalid('Request timestamp is too far in the future')
    if (nowMs > expiresAt) expired = true
  }

  return {
    kind: 'connect',
    valid: !expired,
    error: expired ? 'Request has expired' : null,
    network,
    appName,
    origin,
    contractId,
    contractFound: null,
    contractOwnerId: null,
    callbackUrl,
    requestedKeys,
    expiresAt,
    expired,
    transitionBytes: null,
    transitionHash: null,
    summary: `Connect ${appName}`,
  }
}

export function parseAppSignUri(raw: string, activeNetwork: Network, nowSecs = Math.floor(Date.now() / 1000)): AppConnectInspection {
  const trimmed = raw.trim()
  const invalid = (error: string): AppConnectInspection => ({
    kind: 'sign',
    valid: false,
    error,
    network: null,
    appName: null,
    origin: null,
    contractId: null,
    contractFound: null,
    contractOwnerId: null,
    callbackUrl: null,
    requestedKeys: [],
    expiresAt: null,
    expired: false,
    transitionBytes: null,
    transitionHash: null,
    summary: error,
  })

  if (Buffer.byteLength(trimmed, 'utf8') > MAX_SIGN_URI_BYTES) {
    return invalid('Sign URI exceeds maximum size')
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return invalid('Invalid URI format')
  }
  if (url.protocol.toLowerCase() !== 'dashpay:' || url.hostname.toLowerCase() !== 'sign') {
    return invalid('Expected dashpay://sign URI')
  }

  const version = url.searchParams.get('v')
  if (version !== '2') return invalid('Unsupported signing URI version')

  const networkCode = url.searchParams.get('n')?.toLowerCase() ?? ''
  const network = NETWORK_CODES[networkCode] ?? null
  if (network == null) return invalid('Missing or unsupported network parameter')
  if (network !== activeNetwork) {
    return {...invalid(`Request is for ${network}, active wallet is ${activeNetwork}`), network}
  }

  const expRaw = url.searchParams.get('exp') ?? ''
  if (!/^\d{1,11}$/.test(expRaw)) return invalid('Invalid expiry timestamp')
  const expSecs = Number(expRaw)
  const expired = expSecs <= nowSecs
  if (expSecs - nowSecs > APP_SIGN_MAX_AHEAD_SECS) {
    return invalid('Expiry is too far in the future')
  }

  const stRaw = url.searchParams.get('st') ?? ''
  const stBytes = base64UrlDecode(stRaw)
  if (stBytes == null) return invalid('Invalid state transition payload')

  const appId = url.searchParams.get('app')?.trim() || null
  if (appId != null && !BASE58_ID_PATTERN.test(appId)) {
    return invalid('Invalid app contract identifier')
  }

  const callbackRaw = url.searchParams.get('cb')
  const callbackUrl = validateHttpsCallback(callbackRaw)
  if (callbackRaw != null && callbackUrl == null) {
    return invalid('Callback URL must be HTTPS')
  }

  const transitionHash = createHash('sha256').update(stBytes).digest('hex')
  const origin = originFromCallback(callbackUrl, null)

  return {
    kind: 'sign',
    valid: !expired,
    error: expired ? 'Signing request has expired' : null,
    network,
    appName: origin ?? 'External App',
    origin,
    contractId: appId,
    contractFound: null,
    contractOwnerId: null,
    callbackUrl,
    requestedKeys: [],
    expiresAt: expSecs * 1000,
    expired,
    transitionBytes: stBytes.byteLength,
    transitionHash,
    summary: `State transition (${stBytes.byteLength} bytes)`,
  }
}

export interface ParsedInvitation {
  valid: boolean
  reason: string | null
  network: Network | null
  inviterId: string | null
  assetLockTxid: string | null
  privateKeyHex: string | null
  contestedAllowed: boolean
}

export function parseInvitationUri(raw: string, activeNetwork: Network): ParsedInvitation {
  const trimmed = raw.trim()
  const fail = (reason: string, network: Network | null = null): ParsedInvitation => ({
    valid: false,
    reason,
    network,
    inviterId: null,
    assetLockTxid: null,
    privateKeyHex: null,
    contestedAllowed: false,
  })

  if (trimmed.length === 0) return fail('Invitation link is required')

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return fail('Invalid invitation link')
  }

  const proto = url.protocol.toLowerCase()
  const host = url.hostname.toLowerCase()
  const isDashPayInvite = proto === 'dashpay:' && host === 'invite'
  const isWebInvite = proto === 'https:' && (host === 'invitations.dashpay.io' || host === 'invitations.dash.org')
  if (!isDashPayInvite && !isWebInvite) return fail('Not a DashPay invitation link')

  const rawNet = (url.searchParams.get('n') ?? url.searchParams.get('network') ?? '').toLowerCase()
  const network = rawNet === '' ? activeNetwork : (NETWORK_CODES[rawNet] ?? null)
  if (network == null) return fail('Unsupported invitation network')
  if (network !== activeNetwork) {
    return fail(`Invitation is for ${network}, active wallet is ${activeNetwork}`, network)
  }

  const inviterId = url.searchParams.get('from')?.trim() || url.searchParams.get('inviter')?.trim() || null
  if (inviterId != null && !BASE58_ID_PATTERN.test(inviterId)) {
    return fail('Invalid inviter identifier', network)
  }

  const assetLockTxid = (url.searchParams.get('txid') ?? url.searchParams.get('assetLock') ?? '').trim() || null
  const privateKeyHex = (url.searchParams.get('pk') ?? url.searchParams.get('c') ?? '').trim() || null
  const contestedAllowed = url.searchParams.get('contested') === '1' || url.searchParams.get('contested') === 'true'

  if (!assetLockTxid && !privateKeyHex) {
    return fail('Invitation is missing funding reference', network)
  }

  return {
    valid: true,
    reason: null,
    network,
    inviterId,
    assetLockTxid,
    privateKeyHex,
    contestedAllowed,
  }
}
