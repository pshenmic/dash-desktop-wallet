import {
  MAX_IDENTITY_TOKEN_TRANSFER,
  MAX_TOKEN_DECIMALS,
  MAX_TOKEN_NOTE_BYTES,
  MAX_U64,
  MAX_WATCHED_TOKENS,
} from '../constants/tokens'
import type { TokenValidationInput } from '../types/PlatformToken'

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const BASE58_INDEX = new Map<string, bigint>(
  [...BASE58_ALPHABET].map((char, index) => [char, BigInt(index)]),
)
const BASE58_ID_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const DECIMAL_INPUT_PATTERN = /^\d+(?:\.\d+)?$/
const IDENTIFIER_BYTE_LENGTH = 32

function decodeBase58(input: string): Uint8Array | null {
  if (input.length === 0) return null
  let value = 0n
  for (const char of input) {
    const digit = BASE58_INDEX.get(char)
    if (digit === undefined) return null
    value = value * 58n + digit
  }

  let leadingZeros = 0
  for (const char of input) {
    if (char === '1') leadingZeros++
    else break
  }

  const bytes: number[] = []
  while (value > 0n) {
    bytes.push(Number(value & 0xffn))
    value >>= 8n
  }
  bytes.reverse()

  const out = new Uint8Array(leadingZeros + bytes.length)
  out.set(bytes, leadingZeros)
  return out
}

export function isValidBase58Identifier(text: string): boolean {
  const trimmed = text.trim()
  if (!BASE58_ID_PATTERN.test(trimmed)) return false
  const decoded = decodeBase58(trimmed)
  return decoded !== null && decoded.length === IDENTIFIER_BYTE_LENGTH
}

export function isValidBase58TokenId(text: string): boolean {
  return isValidBase58Identifier(text)
}

export function isValidBase58IdentityId(text: string): boolean {
  return isValidBase58Identifier(text)
}

export function normalizeDecimals(decimals: number): number {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_TOKEN_DECIMALS) {
    throw new RangeError(`Token decimals must be an integer between 0 and ${MAX_TOKEN_DECIMALS}`)
  }
  return decimals
}

export function formatTokenUnits(amount: bigint, decimals: number): string {
  const places = normalizeDecimals(decimals)
  if (amount < 0n) {
    return `-${formatTokenUnits(-amount, places)}`
  }
  const digits = amount.toString()
  if (places === 0) return digits
  const padded = digits.padStart(places + 1, '0')
  const whole = padded.slice(0, padded.length - places)
  const fraction = padded.slice(padded.length - places).replace(/0+$/, '')
  return fraction.length > 0 ? `${whole}.${fraction}` : whole
}

export function parseTokenUnits(text: string, decimals: number): bigint | null {
  const places = normalizeDecimals(decimals)
  const trimmed = text.trim()
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) return null

  const [whole, fraction = ''] = trimmed.split('.')
  if (fraction.length > places) return null

  const units = BigInt(`${whole}${fraction.padEnd(places, '0')}`)
  if (units <= 0n || units > MAX_U64) return null
  return units
}

export function validateTokenNote(note: string | null): string | null {
  if (note == null || note.length === 0) return null
  const byteLength = Buffer.byteLength(note, 'utf8')
  if (byteLength > MAX_TOKEN_NOTE_BYTES) {
    return `Public note cannot exceed ${MAX_TOKEN_NOTE_BYTES} bytes`
  }
  return null
}

export function isTokenWatchLimitReached(addedCount: number, max: number = MAX_WATCHED_TOKENS): boolean {
  return addedCount >= max
}

export function validateTokenTransfer(input: TokenValidationInput): string | null {
  if (!input.transferable) {
    return 'This token is not transferable'
  }
  const from = input.fromIdentityId.trim()
  const recipient = input.recipientIdentityId.trim()
  if (!isValidBase58IdentityId(from)) {
    return 'Invalid sender identity ID'
  }
  if (!isValidBase58IdentityId(recipient)) {
    return 'Enter a valid Base58 recipient identity ID'
  }
  if (recipient === from) {
    return 'Recipient identity must be different from sender'
  }

  let amount: bigint | null
  try {
    amount = parseTokenUnits(input.amountText, input.decimals)
  } catch {
    return 'Invalid token decimals'
  }
  if (amount === null) {
    return input.decimals === 0
      ? 'Enter a positive whole-number amount'
      : `Enter a positive amount with at most ${input.decimals} decimal places`
  }

  const maxAmount = input.maxAmount ?? MAX_IDENTITY_TOKEN_TRANSFER
  if (amount > maxAmount) {
    return 'Amount exceeds the Platform single-transfer limit'
  }
  if (amount > input.available) {
    return 'Amount exceeds available token balance'
  }

  if (input.publicNote != null && input.publicNote.length > 0) {
    if (!input.keepsTransferHistory) {
      return 'This token does not keep transfer notes'
    }
    const noteError = validateTokenNote(input.publicNote)
    if (noteError !== null) return noteError
  }

  return null
}

export function extractTokenLocalization(
  localizations: Record<string, { singularForm?: string; pluralForm?: string } | undefined> | undefined,
): { name: string; pluralName: string } {
  if (localizations == null) return { name: '', pluralName: '' }
  const entry = localizations.en ?? Object.values(localizations).find(Boolean)
  const name = entry?.singularForm?.trim() ?? ''
  const pluralName = entry?.pluralForm?.trim() || name
  return { name, pluralName }
}
