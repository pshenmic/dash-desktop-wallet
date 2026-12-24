import { bech32m, createBase58check } from '@scure/base'
import { sha256 } from '@noble/hashes/sha2.js'
import { ADDRESS_DECODED_LENGTH, ADDRESS_PREFIX } from '../constants/addresses'
import { BIP21_REQUIRED_KEYS, BIP70_MAX_MONEY_DUFFS } from '../constants/bip70'
import type { Network } from '../types/Network'
import type {
  ParsedPaymentUri,
  PaymentUriAddressClass,
  PaymentUriParseResult,
} from '../types/PaymentUri'

const base58check = createBase58check(sha256)

const PLATFORM_HRP: Record<Network, string> = {
  mainnet: 'dash',
  testnet: 'tdash',
}

const PLATFORM_PAYLOAD_BYTES = 21
const SHIELDED_MIN_PAYLOAD_BYTES = 40

// Strips bidi controls, zero-width characters, and ASCII/C1 control chars.
const DISPLAY_CONTROL_REGEX = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

export function stripDisplayControls(value: string): string | null {
  const cleaned = value.replace(DISPLAY_CONTROL_REGEX, '').trim()
  return cleaned.length > 0 ? cleaned : null
}

export function classifyPaymentAddress(address: string, network: Network): PaymentUriAddressClass {
  const trimmed = address.trim()
  if (trimmed.length === 0) return 'invalid'

  try {
    const decoded = base58check.decode(trimmed)
    if (decoded.length === ADDRESS_DECODED_LENGTH) {
      const prefixes = ADDRESS_PREFIX[network]
      if (decoded[0] === prefixes.p2pkh || decoded[0] === prefixes.p2sh) {
        return 'core'
      }
      return 'invalid'
    }
  } catch {
    // Fall through to bech32m checks.
  }

  const lower = trimmed.toLowerCase()
  const isMixedCase = trimmed !== lower && trimmed !== trimmed.toUpperCase()
  if (isMixedCase) return 'invalid'

  try {
    const decoded = bech32m.decode(lower as `${string}1${string}`, 120)
    if (decoded.prefix !== PLATFORM_HRP[network]) return 'invalid'
    const payload = bech32m.fromWords(decoded.words)
    if (payload.length === PLATFORM_PAYLOAD_BYTES) return 'platform'
    if (payload.length >= SHIELDED_MIN_PAYLOAD_BYTES) return 'shielded'
  } catch {
    return 'invalid'
  }

  return 'invalid'
}

function parsePercentUtf8(raw: string): string | null {
  const bytes: number[] = []
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '%') {
      const hex = raw.slice(i + 1, i + 3)
      if (!/^[0-9a-fA-F]{2}$/.test(hex)) return null
      bytes.push(parseInt(hex, 16))
      i += 2
    } else {
      const code = raw.charCodeAt(i)
      if (code < 0x80) {
        bytes.push(code)
      } else {
        const encoded = new TextEncoder().encode(raw[i])
        for (const b of encoded) bytes.push(b)
      }
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes))
  } catch {
    return null
  }
}

function decodeLenient(raw: string): string {
  return parsePercentUtf8(raw) ?? raw
}

export function parseDashAmountToDuffs(value: string): bigint | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (!/^[+]?\d*(?:\.\d*)?(?:[eE][+-]?\d+)?$/.test(trimmed)) return null
  const match = trimmed.match(/^[+]?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/)
  if (!match) return null
  const intPart = match[1] ?? ''
  const fracPart = match[2] ?? ''
  const expPart = match[3] ? parseInt(match[3], 10) : 0
  if (intPart.length === 0 && fracPart.length === 0) return null
  if (!Number.isSafeInteger(expPart) || Math.abs(expPart) > 30) return null

  const rawDigits = `${intPart}${fracPart}`.replace(/^0+/, '')
  if (rawDigits.length === 0) return 0n

  const shift = expPart - fracPart.length + 8
  let duffs: bigint
  if (shift >= 0) {
    duffs = BigInt(rawDigits) * (10n ** BigInt(shift))
  } else {
    const cut = -shift
    if (cut >= rawDigits.length) {
      return null
    }
    const kept = rawDigits.slice(0, rawDigits.length - cut)
    const dropped = rawDigits.slice(rawDigits.length - cut)
    if (/[^0]/.test(dropped)) return null
    duffs = BigInt(kept)
  }

  if (duffs < 0n || duffs > BIP70_MAX_MONEY_DUFFS) return null
  return duffs
}

export function extractUriHost(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim())
    return parsed.hostname.length > 0 ? parsed.hostname : null
  } catch {
    return null
  }
}

export function formatDuffsToDash(duffs: bigint): string {
  const whole = duffs / 100_000_000n
  const frac = duffs % 100_000_000n
  if (frac === 0n) return whole.toString()
  return `${whole}.${frac.toString().padStart(8, '0').replace(/0+$/, '')}`
}

export function formatPaymentUri(params: {
  address: string
  amountDuffs?: bigint | null
  label?: string | null
  message?: string | null
  user?: string | null
}): string {
  if (params.amountDuffs != null && (params.amountDuffs < 0n || params.amountDuffs > BIP70_MAX_MONEY_DUFFS)) {
    throw new Error('Amount is out of range')
  }
  const query: string[] = []
  if (params.amountDuffs != null && params.amountDuffs > 0n) {
    query.push(`amount=${formatDuffsToDash(params.amountDuffs)}`)
  }
  if (params.label) {
    query.push(`label=${encodeURIComponent(params.label)}`)
  }
  if (params.message) {
    query.push(`message=${encodeURIComponent(params.message)}`)
  }
  if (params.user) {
    query.push(`user=${encodeURIComponent(params.user)}`)
  }
  return query.length > 0 ? `dash:${params.address}?${query.join('&')}` : `dash:${params.address}`
}

export function redactPaymentUri(raw: string): string {
  const trimmed = raw.trim()
  const qIndex = trimmed.indexOf('?')
  if (qIndex === -1) return trimmed
  const base = trimmed.slice(0, qIndex)
  const keys = trimmed
    .slice(qIndex + 1)
    .split('#')[0]
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf('=')
      return eq === -1 ? pair : `${pair.slice(0, eq)}=[redacted]`
    })
  return keys.length > 0 ? `${base}?${keys.join('&')}` : base
}

export function parsePaymentUri(input: string, network: Network): PaymentUriParseResult {
  const trimmed = input.trim()
  if (trimmed.length === 0) {
    return { kind: 'rejected', reason: 'notDashUri' }
  }

  if (/^dash:\/\//i.test(trimmed)) {
    return { kind: 'rejected', reason: 'doubleSlash' }
  }

  const colonIdx = trimmed.indexOf(':')
  if (colonIdx === -1) {
    return { kind: 'rejected', reason: 'notDashUri' }
  }

  const scheme = trimmed.slice(0, colonIdx).toLowerCase()
  if (scheme !== 'dash' && scheme !== 'pay') {
    return { kind: 'rejected', reason: 'notDashUri' }
  }

  const rest = trimmed.slice(colonIdx + 1)
  const noFragment = rest.split('#')[0]

  // Support both standard `dash:<addr>?...` and wild `dash:<addr>&amount=...`
  const sepIdx = noFragment.search(/[?&]/)
  const rawAddress = sepIdx === -1 ? noFragment : noFragment.slice(0, sepIdx)
  const rawQuery = sepIdx === -1 ? '' : noFragment.slice(sepIdx + 1)

  const decodedAddress = decodeLenient(rawAddress).replace(/\/$/, '')

  let amountDuffs: bigint | null = null
  let label: string | null = null
  let message: string | null = null
  let rawMemo: string | null = null
  let rUrl: string | null = null
  let user: string | null = null

  if (rawQuery.length > 0) {
    for (const pair of rawQuery.split('&')) {
      if (pair.length === 0) continue
      const eq = pair.indexOf('=')
      const rawKey = eq === -1 ? pair : pair.slice(0, eq)
      const rawValue = eq === -1 ? '' : pair.slice(eq + 1)
      const key = decodeLenient(rawKey)
      const value = decodeLenient(rawValue)

      let normalizedKey = key
      if (key.startsWith('req-')) {
        const bare = key.slice(4)
        if (!BIP21_REQUIRED_KEYS.has(bare)) {
          return { kind: 'rejected', reason: 'unparsable', detail: `Unknown required parameter: ${key}` }
        }
        normalizedKey = bare
      }

      switch (normalizedKey) {
        case 'amount': {
          if (value.trim().length === 0) break
          const parsed = parseDashAmountToDuffs(value)
          if (parsed === null) {
            const looksNegative = value.trim().startsWith('-')
            return {
              kind: 'rejected',
              reason: looksNegative || /^\d+(\.\d+)?$/.test(value.trim()) ? 'invalidAmount' : 'unparsable',
              detail: `Invalid amount: ${value}`,
            }
          }
          amountDuffs = parsed > 0n ? parsed : null
          break
        }
        case 'label':
          label = stripDisplayControls(value)
          break
        case 'message':
          message = stripDisplayControls(value)
          break
        case 'memo':
          rawMemo = rawValue
          break
        case 'r':
          rUrl = value.trim().length > 0 ? value.trim() : null
          break
        case 'user':
          user = stripDisplayControls(value)
          break
        default:
          break
      }
    }
  }

  const addressClass = classifyPaymentAddress(decodedAddress, network)
  const normalizedAddress =
    addressClass === 'platform' || addressClass === 'shielded'
      ? decodedAddress.toLowerCase()
      : decodedAddress

  let memo: string | null = null
  if (addressClass === 'shielded' && rawMemo !== null) {
    const decodedMemo = parsePercentUtf8(rawMemo)
    if (decodedMemo === null || /[\u0000-\u001f\u007f]/.test(decodedMemo)) {
      return { kind: 'rejected', reason: 'unparsable', detail: 'Invalid shielded memo' }
    }
    memo = decodedMemo.length > 0 ? decodedMemo : null
  }

  const fallback: ParsedPaymentUri | null =
    addressClass !== 'invalid'
      ? {
          address: normalizedAddress,
          addressClass,
          amountDuffs,
          label,
          message,
          memo,
          user,
        }
      : null

  if (rUrl !== null) {
    return {
      kind: 'paymentRequest',
      uri: trimmed,
      host: extractUriHost(rUrl),
      fallback,
    }
  }

  if (fallback === null) {
    return {
      kind: 'rejected',
      reason: 'invalidAddress',
      detail: `Address is not valid for ${network}`,
    }
  }

  return { kind: 'accepted', uri: fallback }
}

export function extractDeepLinkUri(argv: string[]): string | null {
  for (const arg of argv) {
    const trimmed = arg.trim()
    if (/^(dash|pay):/i.test(trimmed)) {
      return trimmed
    }
  }
  return null
}
