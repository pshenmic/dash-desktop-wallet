import type { DisplayUnit } from '@renderer/api/types'

export const DISPLAY_UNITS: readonly DisplayUnit[] = ['DASH', 'mDASH', 'uDASH', 'duffs']

export const DISPLAY_UNIT_META: Record<DisplayUnit, {
  factor: bigint
  decimals: number
  label: string
  testnetLabel: string
}> = {
  DASH: {
    factor: 100_000_000n,
    decimals: 8,
    label: 'DASH',
    testnetLabel: 'tDASH',
  },
  mDASH: {
    factor: 100_000n,
    decimals: 5,
    label: 'mDASH',
    testnetLabel: 'mtDASH',
  },
  uDASH: {
    factor: 100n,
    decimals: 2,
    label: '\u03bcDASH',
    testnetLabel: '\u03bctDASH',
  },
  duffs: {
    factor: 1n,
    decimals: 0,
    label: 'duffs',
    testnetLabel: 'tduffs',
  },
}

export const THIN_SPACE = '\u2009'

export const DISPLAY_UNIT_OPTIONS: Array<{ value: DisplayUnit; label: string }> = [
  { value: 'DASH', label: 'DASH' },
  { value: 'mDASH', label: 'mDASH' },
  { value: 'uDASH', label: '\u03bcDASH' },
  { value: 'duffs', label: 'duffs' },
]

export const DISPLAY_UNIT_PREVIEW_DUFFS = 123_456_789n
