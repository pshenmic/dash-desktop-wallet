import type { DisplayUnit, Network } from '@renderer/api/types'
import { DISPLAY_UNIT_META, DISPLAY_UNITS, THIN_SPACE } from '@renderer/constants/displayUnits'

export function isDisplayUnit(value: unknown): value is DisplayUnit {
  return typeof value === 'string' && (DISPLAY_UNITS as readonly string[]).includes(value)
}

export function displayUnitLabel(unit: DisplayUnit, network: Network | null = 'mainnet'): string {
  const meta = DISPLAY_UNIT_META[unit]
  return network === 'testnet' ? meta.testnetLabel : meta.label
}

function addThinSeparators(intPart: string, always: boolean): string {
  if (!always && intPart.length <= 4) return intPart
  let out = ''
  for (let i = 0; i < intPart.length; i += 1) {
    const remaining = intPart.length - i
    if (i > 0 && remaining % 3 === 0) out += THIN_SPACE
    out += intPart[i]
  }
  return out
}

export interface FormatDisplayAmountOptions {
  signed?: boolean
  trimTrailingZeros?: boolean
  alwaysSeparate?: boolean
  withUnit?: boolean
}

export function formatAmountInUnit(
  duffs: bigint,
  unit: DisplayUnit,
  network: Network | null = 'mainnet',
  options: FormatDisplayAmountOptions = {},
): string {
  const {
    signed = false,
    trimTrailingZeros = false,
    alwaysSeparate = false,
    withUnit = true,
  } = options

  const meta = DISPLAY_UNIT_META[unit]
  const negative = duffs < 0n
  const abs = negative ? -duffs : duffs
  const whole = abs / meta.factor
  const remainder = abs % meta.factor

  const sign = negative ? '-' : signed && duffs > 0n ? '+' : ''
  const intStr = addThinSeparators(whole.toString(), alwaysSeparate)

  let formatted = `${sign}${intStr}`
  if (meta.decimals > 0) {
    let frac = remainder.toString().padStart(meta.decimals, '0')
    if (trimTrailingZeros) {
      frac = frac.replace(/0+$/, '')
    }
    if (frac.length > 0) {
      formatted += `.${frac}`
    }
  }

  return withUnit ? `${formatted} ${displayUnitLabel(unit, network)}` : formatted
}

export function parseAmountInUnit(input: string, unit: DisplayUnit): bigint | null {
  const cleaned = input.replace(/[\s\u2009]/g, '')
  if (!cleaned) return null

  const negative = cleaned.startsWith('-')
  const unsigned = cleaned.startsWith('-') || cleaned.startsWith('+') ? cleaned.slice(1) : cleaned
  if (!unsigned) return null

  const parts = unsigned.split('.')
  if (parts.length > 2) return null

  const [wholePart = '', fracPart = ''] = parts
  if (!/^\d*$/.test(wholePart) || !/^\d*$/.test(fracPart)) return null
  if (wholePart === '' && fracPart === '') return null

  const meta = DISPLAY_UNIT_META[unit]
  if (fracPart.length > meta.decimals) return null

  const whole = wholePart === '' ? 0n : BigInt(wholePart)
  const frac = meta.decimals > 0
    ? BigInt(fracPart.padEnd(meta.decimals, '0') || '0')
    : 0n

  const magnitude = whole * meta.factor + frac
  return negative ? -magnitude : magnitude
}
