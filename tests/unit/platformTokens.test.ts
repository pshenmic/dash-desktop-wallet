import { describe, expect, it } from 'vitest'
import {
  MAX_IDENTITY_TOKEN_TRANSFER,
  MAX_TOKEN_NOTE_BYTES,
  MAX_U64,
  MAX_WATCHED_TOKENS,
} from '../../src/main/src/constants/tokens'
import {
  extractTokenLocalization,
  formatTokenUnits,
  isTokenWatchLimitReached,
  isValidBase58IdentityId,
  isValidBase58TokenId,
  parseTokenUnits,
  validateTokenNote,
  validateTokenTransfer,
} from '../../src/main/src/utils/platformTokens'

const VALID_TOKEN_ID = '43gujrzZgXqcKBiScLa4T8XTDnRhenR9BLx8GWVHjPxF'
const VALID_SENDER_ID = 'Bwr4WHCPz5rFVAD87RqTs3izo4zpzwsEdKPWUT1NS1C7'
const VALID_RECIPIENT_ID = 'GWRSAVFMjXx8HpQFaNJMqBV7MBgMK4br5UESsB4S31Ec'

describe('platformTokens utilities', () => {
  it('validates Base58 32-byte token and identity IDs', () => {
    expect(isValidBase58TokenId(VALID_TOKEN_ID)).toBe(true)
    expect(isValidBase58TokenId(`  ${VALID_TOKEN_ID}  `)).toBe(true)
    expect(isValidBase58IdentityId(VALID_SENDER_ID)).toBe(true)
    expect(isValidBase58IdentityId(VALID_RECIPIENT_ID)).toBe(true)

    expect(isValidBase58TokenId('')).toBe(false)
    expect(isValidBase58TokenId('not-base58-0OIl')).toBe(false)
    expect(isValidBase58TokenId('123456789ABCDEFGHJKLMNPQRSTUVWXYZ')).toBe(false)
    expect(isValidBase58TokenId('43gujrzZgXqcKBiScLa4T8XTDnRhenR9BLx8GWVHjPx')).toBe(false)
  })

  it('formats bigint base units accurately across 0 to 18 decimals', () => {
    expect(formatTokenUnits(0n, 0)).toBe('0')
    expect(formatTokenUnits(42n, 0)).toBe('42')
    expect(formatTokenUnits(100n, 2)).toBe('1')
    expect(formatTokenUnits(150n, 2)).toBe('1.5')
    expect(formatTokenUnits(5n, 8)).toBe('0.00000005')
    expect(formatTokenUnits(12_345_678_900_000_000_000n, 18)).toBe('12.3456789')
    expect(formatTokenUnits(1n, 18)).toBe('0.000000000000000001')
    expect(formatTokenUnits(-12345n, 3)).toBe('-12.345')
    expect(() => formatTokenUnits(1n, -1)).toThrow(RangeError)
    expect(() => formatTokenUnits(1n, 19)).toThrow(RangeError)
  })

  it('parses decimal input strings to bigint base units across 0 to 18 decimals', () => {
    expect(parseTokenUnits('42', 0)).toBe(42n)
    expect(parseTokenUnits('1.5', 2)).toBe(150n)
    expect(parseTokenUnits('0.00000005', 8)).toBe(5n)
    expect(parseTokenUnits('0.000000000000000001', 18)).toBe(1n)
    expect(parseTokenUnits('12.345678900000000000', 18)).toBe(12_345_678_900_000_000_000n)
    expect(parseTokenUnits(MAX_U64.toString(), 0)).toBe(MAX_U64)

    expect(parseTokenUnits('0', 8)).toBeNull()
    expect(parseTokenUnits('0.00', 2)).toBeNull()
    expect(parseTokenUnits('-1', 2)).toBeNull()
    expect(parseTokenUnits('1.23', 0)).toBeNull()
    expect(parseTokenUnits('1.234', 2)).toBeNull()
    expect(parseTokenUnits('abc', 8)).toBeNull()
    expect(parseTokenUnits((MAX_U64 + 1n).toString(), 0)).toBeNull()
  })

  it('validates token transfer rules, limits, and public note length', () => {
    const base = {
      fromIdentityId: VALID_SENDER_ID,
      recipientIdentityId: VALID_RECIPIENT_ID,
      amountText: '12.5',
      decimals: 2,
      available: 5_000n,
      transferable: true,
      publicNote: 'Thanks',
      keepsTransferHistory: true,
    }

    expect(validateTokenTransfer(base)).toBeNull()
    expect(validateTokenTransfer({ ...base, transferable: false })).toMatch(/not transferable/i)
    expect(validateTokenTransfer({ ...base, recipientIdentityId: 'bad' })).toMatch(/Base58/i)
    expect(validateTokenTransfer({ ...base, recipientIdentityId: VALID_SENDER_ID })).toMatch(/different/i)
    expect(validateTokenTransfer({ ...base, amountText: '0' })).toMatch(/positive/i)
    expect(validateTokenTransfer({ ...base, amountText: '50.01' })).toMatch(/available/i)
    expect(validateTokenTransfer({
      ...base,
      available: MAX_IDENTITY_TOKEN_TRANSFER + 10n,
      amountText: (MAX_IDENTITY_TOKEN_TRANSFER + 1n).toString(),
      decimals: 0,
    })).toMatch(/single-transfer limit/i)
    expect(validateTokenTransfer({ ...base, keepsTransferHistory: false })).toMatch(/transfer notes/i)
    expect(validateTokenTransfer({ ...base, publicNote: 'a'.repeat(MAX_TOKEN_NOTE_BYTES + 1) })).toMatch(/2048 bytes/i)
    expect(validateTokenNote(null)).toBeNull()
    expect(validateTokenNote('é'.repeat(1025))).toMatch(/2048 bytes/i)
  })

  it('checks watch list limits and extracts token localizations', () => {
    expect(isTokenWatchLimitReached(MAX_WATCHED_TOKENS - 1)).toBe(false)
    expect(isTokenWatchLimitReached(MAX_WATCHED_TOKENS)).toBe(true)

    expect(extractTokenLocalization({
      fr: { singularForm: 'Jeton', pluralForm: 'Jetons' },
      en: { singularForm: 'Token', pluralForm: 'Tokens' },
    })).toEqual({ name: 'Token', pluralName: 'Tokens' })

    expect(extractTokenLocalization({
      es: { singularForm: 'Moneda', pluralForm: '' },
    })).toEqual({ name: 'Moneda', pluralName: 'Moneda' })

    expect(extractTokenLocalization(undefined)).toEqual({ name: '', pluralName: '' })
  })
})
