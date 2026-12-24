import type { PlatformTokenBalance, PlatformTokenInfo } from '@renderer/api/types'
import {
  MAX_IDENTITY_TOKEN_TRANSFER,
  MAX_TOKEN_DECIMALS,
  MAX_TOKEN_NOTE_BYTES,
  MAX_U64,
  MAX_WATCHED_TOKENS,
  PLATFORM_TOKENS_COPY,
} from '@renderer/constants/platformTokens'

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

export function isValidBase58Id(text: string): boolean {
  const trimmed = text.trim()
  if (!BASE58_ID_PATTERN.test(trimmed)) return false
  const decoded = decodeBase58(trimmed)
  return decoded !== null && decoded.length === IDENTIFIER_BYTE_LENGTH
}

export function formatTokenUnits(amount: bigint, decimals: number): string {
  const places = Math.min(Math.max(0, Math.floor(decimals)), MAX_TOKEN_DECIMALS)
  const negative = amount < 0n
  const digits = (negative ? -amount : amount).toString()
  const padded = digits.padStart(places + 1, '0')
  const whole = places === 0 ? digits : padded.slice(0, padded.length - places)
  const fraction = places === 0 ? '' : padded.slice(padded.length - places).replace(/0+$/, '')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const formatted = fraction.length > 0 ? `${grouped}.${fraction}` : grouped
  return negative ? `-${formatted}` : formatted
}

export function formatTokenUnitsPlain(amount: bigint, decimals: number): string {
  const places = Math.min(Math.max(0, Math.floor(decimals)), MAX_TOKEN_DECIMALS)
  const digits = (amount < 0n ? -amount : amount).toString()
  if (places === 0) return digits
  const padded = digits.padStart(places + 1, '0')
  const whole = padded.slice(0, padded.length - places)
  const fraction = padded.slice(padded.length - places).replace(/0+$/, '')
  return fraction.length > 0 ? `${whole}.${fraction}` : whole
}

export function parseTokenUnits(text: string, decimals: number): bigint | null {
  const places = Math.min(Math.max(0, Math.floor(decimals)), MAX_TOKEN_DECIMALS)
  const trimmed = text.trim()
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) return null

  const [whole, fraction = ''] = trimmed.split('.')
  if (fraction.length > places) return null

  const units = BigInt(`${whole}${fraction.padEnd(places, '0')}`)
  if (units <= 0n || units > MAX_U64) return null
  return units
}

export function tokenDisplayName(token: Pick<PlatformTokenInfo, 'name'>): string {
  const trimmed = token.name.trim()
  return trimmed.length > 0 ? trimmed : PLATFORM_TOKENS_COPY.unnamedToken
}

export function tokenRowName(row: PlatformTokenBalance): string {
  return row.token != null ? tokenDisplayName(row.token) : PLATFORM_TOKENS_COPY.unknownToken
}

export function tokenBalanceDisplay(row: PlatformTokenBalance, hasIdentity: boolean): string {
  if (row.token == null) {
    return row.unreadable === 'unverified'
      ? PLATFORM_TOKENS_COPY.unreadableUnverified
      : PLATFORM_TOKENS_COPY.unreadableNotFound
  }
  if (!hasIdentity) return PLATFORM_TOKENS_COPY.noIdentityBalance
  if (row.balance == null) return PLATFORM_TOKENS_COPY.unprovedBalance
  return formatTokenUnits(row.balance, row.token.decimals)
}

export function validateAddTokenId(
  text: string,
  existingTokenIds: readonly string[],
  addedCount: number,
): string | null {
  const trimmed = text.trim()
  if (trimmed.length === 0) return null
  if (!isValidBase58Id(trimmed)) return PLATFORM_TOKENS_COPY.addModal.invalidId
  if (existingTokenIds.includes(trimmed)) return PLATFORM_TOKENS_COPY.addModal.alreadyAdded
  if (addedCount >= MAX_WATCHED_TOKENS) return PLATFORM_TOKENS_COPY.addModal.limitReached
  return null
}

export function validateTokenSendForm(input: {
  fromIdentityId: string
  recipientIdentityId: string
  amountText: string
  decimals: number
  available: bigint
  transferable: boolean
  publicNote: string
  keepsTransferHistory: boolean
}): {
  recipientError: string | null
  amountError: string | null
  noteError: string | null
  amountUnits: bigint | null
  canContinue: boolean
} {
  const recipient = input.recipientIdentityId.trim()
  let recipientError: string | null = null
  if (recipient.length > 0) {
    if (!isValidBase58Id(recipient)) {
      recipientError = 'Enter a valid Base58 identity ID'
    } else if (recipient === input.fromIdentityId) {
      recipientError = 'Recipient must be different from sender'
    }
  }

  let amountError: string | null = null
  let amountUnits: bigint | null = null
  const amountTrimmed = input.amountText.trim()
  if (amountTrimmed.length > 0) {
    amountUnits = parseTokenUnits(amountTrimmed, input.decimals)
    if (amountUnits == null) {
      amountError = input.decimals === 0
        ? 'Enter a positive whole number'
        : `Enter a positive amount (max ${input.decimals} decimals)`
    } else if (amountUnits > MAX_IDENTITY_TOKEN_TRANSFER) {
      amountError = 'Exceeds single-transfer limit'
    } else if (amountUnits > input.available) {
      amountError = 'Exceeds available balance'
    }
  }

  let noteError: string | null = null
  if (input.publicNote.length > 0) {
    if (!input.keepsTransferHistory) {
      noteError = 'Notes are disabled for this token'
    } else if (new TextEncoder().encode(input.publicNote).length > MAX_TOKEN_NOTE_BYTES) {
      noteError = `Note exceeds ${MAX_TOKEN_NOTE_BYTES} bytes`
    }
  }

  const canContinue = input.transferable
    && recipient.length > 0
    && recipientError == null
    && amountUnits != null
    && amountUnits > 0n
    && amountError == null
    && noteError == null

  return { recipientError, amountError, noteError, amountUnits, canContinue }
}
