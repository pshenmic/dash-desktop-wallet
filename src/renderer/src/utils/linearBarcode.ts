export type LinearBarcodeFormat = 'code128' | 'ean13' | 'upca'

export interface SvgBarRect {
  x: number
  width: number
}

export interface EncodedLinearBarcode {
  format: LinearBarcodeFormat
  modules: boolean[]
  bars: SvgBarRect[]
  quietZone: number
  totalWidth: number
}

const CODE128_PATTERNS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 ' +
  '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
  '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 ' +
  '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 ' +
  '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
  '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112'
).split(' ')

const START_B = 104
const START_C = 105
const CODE_B = 100
const CODE_C = 99
const STOP = 106

const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
]

const EAN_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
]

function pushWidths(out: boolean[], widths: string): void {
  for (let i = 0; i < widths.length; i++) {
    const count = Number(widths[i])
    for (let w = 0; w < count; w++) {
      out.push(i % 2 === 0)
    }
  }
}

export function code128SymbolsFor(value: string): number[] | null {
  if (value.length === 0 || !/^[\x20-\x7e]+$/.test(value)) return null
  const digitRun = (from: number): number => {
    let end = from
    while (end < value.length && value[end] >= '0' && value[end] <= '9') end++
    return end - from
  }

  const firstRun = digitRun(0)
  let setC = firstRun >= 4 && firstRun % 2 === 0
  const symbols = [setC ? START_C : START_B]

  let i = 0
  while (i < value.length) {
    const run = digitRun(i)
    if (setC) {
      if (run >= 2) {
        symbols.push(Number(value.slice(i, i + 2)))
        i += 2
        continue
      }
      symbols.push(CODE_B)
      setC = false
    } else if (run >= 4 && run % 2 === 0) {
      symbols.push(CODE_C)
      setC = true
    } else {
      symbols.push(value.charCodeAt(i) - 32)
      i++
    }
  }

  const check = symbols.reduce((sum, sym, idx) => sum + sym * Math.max(idx, 1), 0) % 103
  return [...symbols, check, STOP]
}

export function encodeCode128(value: string): boolean[] | null {
  const symbols = code128SymbolsFor(value)
  if (!symbols) return null
  const modules: boolean[] = []
  for (const sym of symbols) {
    pushWidths(modules, CODE128_PATTERNS[sym])
  }
  return modules
}

export function computeEan13CheckDigit(first12Digits: string): number | null {
  if (!/^\d{12}$/.test(first12Digits)) return null
  let sum = 0
  for (let i = 0; i < 12; i++) {
    sum += Number(first12Digits[i]) * (i % 2 === 0 ? 1 : 3)
  }
  return (10 - (sum % 10)) % 10
}

export function computeUpcACheckDigit(first11Digits: string): number | null {
  if (!/^\d{11}$/.test(first11Digits)) return null
  return computeEan13CheckDigit(`0${first11Digits}`)
}

function invertBits(bits: string): string {
  return [...bits].map(b => (b === '1' ? '0' : '1')).join('')
}

function encodeEan13Internal(value: string): boolean[] | null {
  if (!/^\d{12,13}$/.test(value)) return null
  const check = computeEan13CheckDigit(value.slice(0, 12))
  if (check === null) return null
  if (value.length === 13 && Number(value[12]) !== check) return null

  const full = value.length === 12 ? `${value}${check}` : value
  const digits = [...full].map(Number)
  let bits = '101'
  const parity = EAN_PARITY[digits[0]]
  for (let i = 1; i <= 6; i++) {
    const l = EAN_L[digits[i]]
    bits += parity[i - 1] === 'L' ? l : [...invertBits(l)].reverse().join('')
  }
  bits += '01010'
  for (let i = 7; i <= 12; i++) {
    bits += invertBits(EAN_L[digits[i]])
  }
  bits += '101'
  return [...bits].map(b => b === '1')
}

export function encodeEan13(value: string): boolean[] | null {
  return encodeEan13Internal(value)
}

export function encodeUpcA(value: string): boolean[] | null {
  if (!/^\d{11,12}$/.test(value)) return null
  return encodeEan13Internal(`0${value}`)
}

export function modulesToSvgBars(modules: readonly boolean[], quietZone = 10): { bars: SvgBarRect[]; totalWidth: number } {
  const bars: SvgBarRect[] = []
  let i = 0
  while (i < modules.length) {
    if (!modules[i]) {
      i++
      continue
    }
    const start = i
    while (i < modules.length && modules[i]) i++
    bars.push({ x: quietZone + start, width: i - start })
  }
  return {
    bars,
    totalWidth: modules.length + quietZone * 2,
  }
}

export function encodeLinearBarcode(format: LinearBarcodeFormat, value: string): EncodedLinearBarcode | null {
  const trimmed = value.trim()
  let modules: boolean[] | null = null
  let quietZone = 10

  switch (format) {
    case 'code128':
      modules = encodeCode128(trimmed)
      quietZone = 10
      break
    case 'ean13':
      modules = encodeEan13(trimmed)
      quietZone = 11
      break
    case 'upca':
      modules = encodeUpcA(trimmed)
      quietZone = 9
      break
  }

  if (!modules) return null
  const { bars, totalWidth } = modulesToSvgBars(modules, quietZone)
  return {
    format,
    modules,
    bars,
    quietZone,
    totalWidth,
  }
}

export function isLinearBarcodeFormat(format: string | null | undefined): format is LinearBarcodeFormat {
  return format === 'code128' || format === 'ean13' || format === 'upca'
}
