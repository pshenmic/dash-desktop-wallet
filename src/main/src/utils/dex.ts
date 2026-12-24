import {keccak_256} from '@noble/hashes/sha3.js'
import {Base58Check} from 'dash-core-sdk/src/base58check.js'
import {
  DEX_ALLOWED_EXPLORER_HOSTS,
  DEX_BASE58_ALPHABET,
  DEX_CHAIN_DISPLAY_NAMES,
  DEX_DASH_DECIMALS,
  DEX_DUFFS_PER_DASH,
  DEX_EVM_CHAINS,
  DEX_EXAMPLE_ADDRESSES,
  DEX_EXCLUDED_NEAR_CHAINS,
  DEX_KNOWN_CONTRACTS,
  DEX_MAYA_SHORT_CODES,
  DEX_NATIVE_SYMBOLS,
} from '../constants/dex'
import type {
  DexAsset,
  DexDirection,
  DexOrderStatus,
  DexProvider,
  DexQuote,
  DexQuoteComparison,
  MayaInboundAddressRaw,
  MayaOutcome,
  MayaPoolRaw,
  MayaQuoteResponse,
  MayaTxStatusResponse,
  NearQuoteResponse,
  NearTokenRaw,
} from '../types/Dex'

const BASE58_SET = new Set(DEX_BASE58_ALPHABET.split(''))
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const BECH32_CONST = 1
const BECH32M_CONST = 0x2bc830a3

function isBase58(value: string): boolean {
  if (value.length === 0) return false
  for (let i = 0; i < value.length; i++) {
    if (!BASE58_SET.has(value[i])) return false
  }
  return true
}

function isHex(value: string): boolean {
  return value.length > 0 && /^[0-9a-fA-F]+$/.test(value)
}

function isBech32Chars(value: string): boolean {
  return value.length > 0 && /^[a-z0-9]+$/.test(value)
}

function bech32Polymod(values: number[]): number {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  let chk = 1
  for (const v of values) {
    const top = chk >> 25
    chk = ((chk & 0x1ffffff) << 5) ^ v
    for (let i = 0; i < 5; i++) {
      if ((top >> i) & 1) chk ^= gen[i]
    }
  }
  return chk
}

function bech32HrpExpand(hrp: string): number[] {
  const out: number[] = []
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >> 5)
  out.push(0)
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31)
  return out
}

function verifyBech32Checksum(addr: string, expectedHrp: string, allowBech32m: boolean): boolean {
  const lower = addr.toLowerCase()
  if (addr !== lower && addr !== addr.toUpperCase()) return false
  const sep = lower.lastIndexOf('1')
  if (sep < 1 || sep + 7 > lower.length) return false
  const hrp = lower.slice(0, sep)
  if (hrp !== expectedHrp) return false
  const data: number[] = []
  for (let i = sep + 1; i < lower.length; i++) {
    const idx = BECH32_CHARSET.indexOf(lower[i])
    if (idx === -1) return false
    data.push(idx)
  }
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...data])
  if (polymod === BECH32_CONST) return true
  return allowBech32m && polymod === BECH32M_CONST
}

function decodeBase32(text: string): Uint8Array | null {
  let held = 0
  let bits = 0
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    let value: number
    if (code >= 65 && code <= 90) value = code - 65
    else if (code >= 50 && code <= 55) value = code - 50 + 26
    else return null
    held = ((held << 5) | value) & 0xfff
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((held >> bits) & 0xff)
    }
  }
  return new Uint8Array(bytes)
}

function stellarChecksumOk(addr: string): boolean {
  const bytes = decodeBase32(addr)
  if (!bytes || bytes.length !== 35) return false
  let crc = 0
  for (let i = 0; i < 33; i++) {
    crc ^= bytes[i] << 8
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return bytes[33] === (crc & 0xff) && bytes[34] === ((crc >> 8) & 0xff)
}

function base58CheckLen(addr: string): number | null {
  try {
    return Base58Check.decode(addr).length
  } catch {
    return null
  }
}

function eip55Ok(hex: string): boolean {
  const hasUpper = /[A-F]/.test(hex)
  const hasLower = /[a-f]/.test(hex)
  if (!hasUpper || !hasLower) return true
  const hash = keccak_256(new TextEncoder().encode(hex.toLowerCase()))
  for (let i = 0; i < hex.length; i++) {
    const ch = hex[i]
    if (ch >= '0' && ch <= '9') continue
    const nibble = (hash[i >> 1] >> (4 * (1 - (i % 2)))) & 0xf
    const isUpper = ch >= 'A' && ch <= 'F'
    if (isUpper !== (nibble >= 8)) return false
  }
  return true
}

export function isEvmChain(chain: string): boolean {
  return DEX_EVM_CHAINS.has(chain.toUpperCase())
}

export function isEvmAddress(addr: string): boolean {
  return addr.length === 42 && (addr.startsWith('0x') || addr.startsWith('0X')) && isHex(addr.slice(2))
}

export function looksLikeDashAddress(addr: string): boolean {
  if (addr.length !== 34) return false
  const first = addr[0]
  return (first === 'X' || first === '7' || first === 'y' || first === '8') && isBase58(addr)
}

export function canonicalChain(nearBlockchain: string): string {
  const lower = nearBlockchain.toLowerCase()
  if (lower === 'cardano') return 'ADA'
  if (lower === 'gnosis') return 'GNO'
  if (lower === 'starknet') return 'STRK'
  return nearBlockchain.toUpperCase()
}

export function chainDisplayName(chain: string): string {
  return DEX_CHAIN_DISPLAY_NAMES[chain.toUpperCase()] ?? 'External'
}

export function exampleAddress(chain: string): string | null {
  return DEX_EXAMPLE_ADDRESSES[chain.toUpperCase()] ?? null
}

function validateBtcLike(addr: string, hrp: string, legacyPrefixes: string[]): boolean {
  if (addr.length >= 26 && addr.length <= 35 && legacyPrefixes.includes(addr[0]) && isBase58(addr)) {
    return base58CheckLen(addr) === 21
  }
  const lower = addr.toLowerCase()
  if (lower.startsWith(`${hrp}1q`)) {
    const rest = lower.slice(hrp.length + 2)
    return (rest.length === 38 || rest.length === 58) && isBech32Chars(rest) && verifyBech32Checksum(addr, hrp, false)
  }
  if (lower.startsWith(`${hrp}1p`)) {
    const rest = lower.slice(hrp.length + 2)
    return rest.length === 58 && isBech32Chars(rest) && verifyBech32Checksum(addr, hrp, true)
  }
  return false
}

function validateBch(addr: string): boolean {
  if (addr.length >= 26 && addr.length <= 35 && (addr[0] === '1' || addr[0] === '3') && isBase58(addr)) {
    return base58CheckLen(addr) === 21
  }
  const lower = addr.toLowerCase()
  const body = lower.startsWith('bitcoincash:') ? lower.slice('bitcoincash:'.length) : lower
  return body.length === 42 && (body[0] === 'q' || body[0] === 'p') && isBech32Chars(body)
}

function validateNear(addr: string): boolean {
  const lower = addr.toLowerCase()
  if (lower.length === 64 && isHex(lower)) return true
  return (
    lower.length >= 2 &&
    lower.length <= 64 &&
    lower.includes('.') &&
    !lower.startsWith('.') &&
    !lower.endsWith('.') &&
    /^[a-z0-9._-]+$/.test(lower)
  )
}

function validateTon(addr: string): boolean {
  if (addr.startsWith('0:')) {
    const hexPart = addr.slice(2)
    return hexPart.length === 64 && isHex(hexPart)
  }
  return (
    addr.length === 48 &&
    (addr.startsWith('EQ') || addr.startsWith('UQ') || addr.startsWith('kQ') || addr.startsWith('0Q')) &&
    /^[A-Za-z0-9_-]+$/.test(addr)
  )
}

function validateBech32Exact(addr: string, hrp: string, dataLen: number): boolean {
  const lower = addr.toLowerCase()
  const prefix = `${hrp}1`
  if (!lower.startsWith(prefix)) return false
  const rest = lower.slice(prefix.length)
  return rest.length === dataLen && isBech32Chars(rest) && verifyBech32Checksum(addr, hrp, false)
}

export function validateExternalAddress(chain: string, address: string): { ok: true } | { ok: false; error: string } {
  const addr = address.trim()
  if (addr.length === 0) {
    return { ok: false, error: 'Enter an address.' }
  }
  const upper = chain.toUpperCase()
  if (upper !== 'DASH' && looksLikeDashAddress(addr)) {
    return { ok: false, error: `That looks like a Dash address. Enter a ${chainDisplayName(upper)} address instead.` }
  }
  if (upper === 'DASH') {
    if (!looksLikeDashAddress(addr) || base58CheckLen(addr) !== 21) {
      return { ok: false, error: 'Enter a valid Dash address.' }
    }
    return { ok: true }
  }

  const looksEvm = isEvmAddress(addr)
  if (isEvmChain(upper)) {
    if (!looksEvm) {
      return { ok: false, error: `Enter a valid ${chainDisplayName(upper)} (0x…) address.` }
    }
    if (!eip55Ok(addr.slice(2))) {
      return { ok: false, error: `That ${chainDisplayName(upper)} address has a checksum typo.` }
    }
    return { ok: true }
  }
  if (looksEvm) {
    return { ok: false, error: `That looks like an EVM (0x…) address, not a ${chainDisplayName(upper)} address.` }
  }

  let valid = false
  switch (upper) {
    case 'BTC':
      valid = validateBtcLike(addr, 'bc', ['1', '3'])
      break
    case 'LTC':
      valid = validateBtcLike(addr, 'ltc', ['L', 'M', '3'])
      break
    case 'DOGE':
      valid = addr.length >= 26 && addr.length <= 35 && ['D', '9', 'A'].includes(addr[0]) && isBase58(addr) && base58CheckLen(addr) === 21
      break
    case 'BCH':
      valid = validateBch(addr)
      break
    case 'ZEC':
      valid = addr.length === 35 && (addr.startsWith('t1') || addr.startsWith('t3')) && isBase58(addr) && base58CheckLen(addr) === 22
      break
    case 'SOL':
      valid = addr.length >= 32 && addr.length <= 44 && isBase58(addr)
      break
    case 'NEAR':
      valid = validateNear(addr)
      break
    case 'ADA': {
      const lower = addr.toLowerCase()
      valid = lower.startsWith('addr1') && lower.length >= 55 && lower.length <= 120 && isBech32Chars(lower.slice(5))
      break
    }
    case 'XRP':
      valid = addr.length >= 25 && addr.length <= 35 && addr[0] === 'r' && isBase58(addr)
      break
    case 'TRON':
      valid = addr.length === 34 && addr[0] === 'T' && isBase58(addr) && base58CheckLen(addr) === 21
      break
    case 'TON':
      valid = validateTon(addr)
      break
    case 'SUI':
      valid = /^0[xX][0-9a-fA-F]{64}$/.test(addr)
      break
    case 'STRK':
      valid = /^0[xX][0-9a-fA-F]{60,64}$/.test(addr)
      break
    case 'STELLAR':
      valid = addr.length === 56 && (addr[0] === 'G' || addr[0] === 'C') && stellarChecksumOk(addr)
      break
    case 'THOR':
      valid = validateBech32Exact(addr, 'thor', 38)
      break
    case 'MAYA':
      valid = validateBech32Exact(addr, 'maya', 38)
      break
    case 'KUJI':
      valid = validateBech32Exact(addr, 'kujira', 38)
      break
    default:
      valid = !/\s/.test(addr) && addr.length >= 10
      break
  }

  if (!valid) {
    return { ok: false, error: `That doesn't look like a valid ${chainDisplayName(upper)} address.` }
  }
  return { ok: true }
}

export function humanToBaseUnits(amount: string, decimals: number): string {
  const trimmed = amount.trim()
  if (trimmed.length === 0 || trimmed.startsWith('-')) {
    throw new Error('Enter a positive amount.')
  }
  const parts = trimmed.split('.')
  if (parts.length > 2) throw new Error('Enter a valid numeric amount.')
  const [whole = '', frac = ''] = parts
  if (whole.length === 0 && frac.length === 0) throw new Error('Enter a valid numeric amount.')
  if (!/^\d*$/.test(whole) || !/^\d*$/.test(frac)) throw new Error('Enter a valid numeric amount.')
  const scaledFrac = frac.length >= decimals ? frac.slice(0, decimals) : frac.padEnd(decimals, '0')
  const stripped = (whole + scaledFrac).replace(/^0+/, '')
  if (stripped.length === 0) throw new Error('Enter an amount greater than zero.')
  return stripped
}

export function baseUnitsToHuman(base: string, decimals: number): string {
  const digits = base.trim().replace(/^0+/, '')
  if (digits.length === 0 || !/^\d+$/.test(digits)) return '0'
  if (decimals === 0) return digits
  const raw = digits.length <= decimals
    ? `0.${'0'.repeat(decimals - digits.length)}${digits}`
    : `${digits.slice(0, digits.length - decimals)}.${digits.slice(digits.length - decimals)}`
  const trimmed = raw.replace(/0+$/, '').replace(/\.$/, '')
  return trimmed.length === 0 ? '0' : trimmed
}

export function dashToDuffsBigInt(amount: string): bigint {
  return BigInt(humanToBaseUnits(amount, DEX_DASH_DECIMALS))
}

export function duffsToDashString(duffs: bigint): string {
  return baseUnitsToHuman(duffs.toString(), DEX_DASH_DECIMALS)
}

export function compareDecimalStrings(a: string, b: string): number {
  const parse = (raw: string): { whole: bigint; frac: string } => {
    const trimmed = raw.trim()
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return { whole: 0n, frac: '' }
    const [w, f = ''] = trimmed.split('.')
    return { whole: BigInt(w), frac: f.replace(/0+$/, '') }
  }
  const pa = parse(a)
  const pb = parse(b)
  if (pa.whole !== pb.whole) return pa.whole > pb.whole ? 1 : -1
  const maxLen = Math.max(pa.frac.length, pb.frac.length)
  const fa = pa.frac.padEnd(maxLen, '0')
  const fb = pb.frac.padEnd(maxLen, '0')
  if (fa === fb) return 0
  return fa > fb ? 1 : -1
}

export function formatRfc3339Utc(unixSecs: number): string {
  const days = Math.floor(unixSecs / 86_400)
  const secsOfDay = unixSecs % 86_400
  const hour = Math.floor(secsOfDay / 3_600)
  const minute = Math.floor((secsOfDay % 3_600) / 60)
  const second = secsOfDay % 60

  const z = days + 719_468
  const era = Math.floor((z >= 0 ? z : z - 146_096) / 146_097)
  const doe = z - era * 146_097
  const yoe = Math.floor((doe - Math.floor(doe / 1_460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365)
  let year = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp < 10 ? mp + 3 : mp - 9
  if (month <= 2) year += 1

  const p = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${p(year, 4)}-${p(month)}-${p(day)}T${p(hour)}:${p(minute)}:${p(second)}Z`
}

export function isCanonicalDexRow(chain: string, symbol: string, contract: string | null | undefined): boolean {
  if (symbol.includes('-') || symbol.includes('.')) return false
  const upperChain = chain.toUpperCase()
  const upperSymbol = symbol.toUpperCase()
  const trimmedContract = contract?.trim() || null
  for (const [kc, ks, addr] of DEX_KNOWN_CONTRACTS) {
    if (kc !== upperChain || ks !== upperSymbol || trimmedContract == null) continue
    const matches = addr.toLowerCase().startsWith('0x')
      ? addr.toLowerCase() === trimmedContract.toLowerCase()
      : addr === trimmedContract
    if (matches) return true
  }
  const native = DEX_NATIVE_SYMBOLS[upperChain] ?? upperChain
  return trimmedContract == null && upperSymbol === native
}

function idSpellsCanonical(id: string): boolean {
  if (id.includes('~')) return false
  const dot = id.indexOf('.')
  if (dot <= 0) return false
  const chain = id.slice(0, dot)
  const rest = id.slice(dot + 1)
  if (rest.includes('.')) return false
  const dash = rest.indexOf('-')
  if (dash === -1) return isCanonicalDexRow(chain, rest, null)
  return isCanonicalDexRow(chain, rest.slice(0, dash), rest.slice(dash + 1))
}

export function catalogAssetId(chain: string, symbol: string, contract: string | null | undefined, nearAssetId: string): string {
  const trimmedContract = contract?.trim() || null
  const safeSymbol = symbol.replace(/[-.]/g, '_')
  const id = trimmedContract ? `${chain}.${safeSymbol}-${trimmedContract}` : `${chain}.${safeSymbol}`
  if (isCanonicalDexRow(chain, symbol, trimmedContract) || !idSpellsCanonical(id)) {
    return id
  }
  const tag = nearAssetId.replace(/[-.:/~]/g, '_')
  return `${id}~${tag}`
}

function assetRank(id: string): number {
  const upper = id.toUpperCase()
  if (upper === 'BTC.BTC') return 0
  if (upper === 'ETH.ETH') return 1
  if (upper === 'SOL.SOL') return 2
  if (upper.startsWith('ETH.USDC-') || upper.startsWith('ARB.USDC-')) return 3
  if (upper.startsWith('ETH.USDT-') || upper.startsWith('TRON.USDT-')) return 4
  if (upper === 'LTC.LTC') return 5
  if (upper === 'DOGE.DOGE') return 6
  if (upper === 'BCH.BCH') return 7
  if (upper === 'ZEC.ZEC') return 8
  if (upper === 'XRP.XRP') return 9
  if (upper === 'ADA.ADA') return 10
  if (upper === 'NEAR.NEAR') return 11
  if (upper === 'THOR.RUNE') return 12
  if (upper === 'MAYA.CACAO') return 13
  return 50
}

export function parseNearTokens(raw: unknown): NearTokenRaw[] {
  if (!Array.isArray(raw)) return []
  const out: NearTokenRaw[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const assetId = typeof rec.assetId === 'string' ? rec.assetId.trim() : ''
    const blockchain = typeof rec.blockchain === 'string' ? rec.blockchain.trim() : ''
    const symbol = typeof rec.symbol === 'string' ? rec.symbol.trim() : ''
    const decimals = typeof rec.decimals === 'number' && Number.isInteger(rec.decimals) && rec.decimals >= 0 && rec.decimals <= 36
      ? rec.decimals
      : null
    if (!assetId || !blockchain || !symbol || decimals == null) continue
    if (symbol.toUpperCase().includes('DEPRECATED')) continue
    let price = 0
    if (typeof rec.price === 'number' && Number.isFinite(rec.price)) price = rec.price
    else if (typeof rec.price === 'string') {
      const parsed = Number(rec.price.trim())
      if (Number.isFinite(parsed)) price = parsed
    }
    const contractAddress = typeof rec.contractAddress === 'string' ? rec.contractAddress.trim() || null : null
    out.push({ assetId, decimals, blockchain, symbol, price, contractAddress })
  }
  return out
}

export function mayaPoolUsdPrice(pool: MayaPoolRaw, allPools: MayaPoolRaw[]): number {
  let stableAssetSum = 0
  let stableCacaoSum = 0
  for (const p of allPools) {
    const upper = p.asset.toUpperCase()
    if ((upper.includes('.USDT') || upper.includes('.USDC')) && p.status.toLowerCase() === 'available') {
      const a = Number(p.balance_asset)
      const c = Number(p.balance_cacao)
      if (a > 0 && c > 0) {
        stableAssetSum += a
        stableCacaoSum += c
      }
    }
  }
  if (stableAssetSum <= 0 || stableCacaoSum <= 0) return 0
  const balCacao = Number(pool.balance_cacao)
  const balAsset = Number(pool.balance_asset)
  if (balCacao <= 0 || balAsset <= 0) return 0
  return (balCacao * stableAssetSum) / (balAsset * stableCacaoSum)
}

export function buildDexCatalog(
  nearTokens: NearTokenRaw[],
  mayaPools: MayaPoolRaw[],
  mayaInbounds: MayaInboundAddressRaw[],
): { assets: DexAsset[]; dashNearId: string | null; dashPriceUsd: number; mayaGlobalHalt: boolean } {
  const byKey = new Map<string, DexAsset>()
  let dashNearId: string | null = null
  let dashPriceUsd = 0

  for (const tok of nearTokens) {
    const chain = canonicalChain(tok.blockchain)
    const symbol = tok.symbol.toUpperCase()
    if (chain === 'DASH') {
      const preferred = tok.assetId.startsWith('nep141:') && tok.assetId.includes('dash')
      if (dashNearId == null || preferred) {
        dashNearId = tok.assetId
        if (typeof tok.price === 'number' && tok.price > 0) dashPriceUsd = tok.price
      }
      continue
    }
    if (DEX_EXCLUDED_NEAR_CHAINS.has(chain)) continue
    const canonical = isCanonicalDexRow(chain, symbol, tok.contractAddress)
    const id = catalogAssetId(chain, symbol, tok.contractAddress, tok.assetId)
    const key = id.toUpperCase()
    const existing = byKey.get(key)
    if (existing) {
      const existingCanonical = isCanonicalDexRow(
        existing.chain,
        existing.symbol,
        existing.id.includes('-') ? existing.id.slice(existing.id.indexOf('-') + 1) : null,
      )
      if (existingCanonical !== canonical) {
        if (!canonical) continue
      } else if (existing.nearAssetId?.startsWith('nep141:')) {
        continue
      }
    }
    const nameChain = chainDisplayName(chain)
    const name = symbol === chain || (chain === 'BTC' && symbol === 'BTC')
      ? nameChain
      : `${symbol} (${nameChain})`
    byKey.set(key, {
      id,
      symbol,
      name,
      chain,
      chainName: nameChain,
      decimals: tok.decimals,
      priceUsd: typeof tok.price === 'number' ? tok.price : 0,
      nearAssetId: tok.assetId,
      mayaAssetId: null,
      supportsBuy: chain !== 'STELLAR',
      supportsSell: true,
      halted: false,
      exampleAddress: chain === 'STELLAR' && tok.contractAddress != null ? null : exampleAddress(chain),
    })
  }

  const mayaGlobalHalt = mayaInbounds.some(a => a.global_trading_paused === true)
  const haltedChains = new Set(
    mayaInbounds
      .filter(a => a.halted || a.chain_trading_paused || a.global_trading_paused)
      .map(a => a.chain.toUpperCase()),
  )

  for (const pool of mayaPools) {
    if (pool.status.toLowerCase() !== 'available') continue
    if (pool.asset.toUpperCase() === 'DASH.DASH') {
      if (dashPriceUsd <= 0) dashPriceUsd = mayaPoolUsdPrice(pool, mayaPools)
      continue
    }
    const key = pool.asset.toUpperCase()
    const dot = pool.asset.indexOf('.')
    const chain = (dot >= 0 ? pool.asset.slice(0, dot) : '').toUpperCase()
    const symPart = dot >= 0 ? pool.asset.slice(dot + 1) : ''
    const dash = symPart.indexOf('-')
    const symbol = (dash >= 0 ? symPart.slice(0, dash) : symPart).toUpperCase()
    const existing = byKey.get(key)
    if (existing) {
      existing.mayaAssetId = pool.asset
      continue
    }
    const nameChain = chainDisplayName(chain)
    byKey.set(key, {
      id: pool.asset,
      symbol,
      name: symbol === chain ? nameChain : `${symbol} (${nameChain})`,
      chain,
      chainName: nameChain,
      decimals: 8,
      priceUsd: mayaPoolUsdPrice(pool, mayaPools),
      nearAssetId: null,
      mayaAssetId: pool.asset,
      supportsBuy: false,
      supportsSell: true,
      halted: mayaGlobalHalt || haltedChains.has(chain),
      exampleAddress: exampleAddress(chain),
    })
  }

  const assets = [...byKey.values()].sort((a, b) => {
    const rankDiff = assetRank(a.id) - assetRank(b.id)
    if (rankDiff !== 0) return rankDiff
    const symDiff = a.symbol.localeCompare(b.symbol)
    if (symDiff !== 0) return symDiff
    return a.chain.localeCompare(b.chain)
  })

  return { assets, dashNearId, dashPriceUsd, mayaGlobalHalt }
}

function mayaAssetMatches(memoAsset: string, expectedAsset: string): boolean {
  const expected = expectedAsset.trim()
  if (!memoAsset || !expected || /[/~\s]/.test(memoAsset) || /[/~\s]/.test(expected)) return false
  const dot = expected.indexOf('.')
  if (dot <= 0) return false
  const expChain = expected.slice(0, dot)
  const expSym = expected.slice(dot + 1)
  if (!expSym || expSym.includes('.')) return false
  if (memoAsset.toLowerCase() === expected.toLowerCase()) return true
  const shortFull = DEX_MAYA_SHORT_CODES[memoAsset]
  if (shortFull) return shortFull.toLowerCase() === expected.toLowerCase()
  const expDash = expSym.indexOf('-')
  if (expDash === -1) return false
  const expTicker = expSym.slice(0, expDash)
  const expContract = expSym.slice(expDash + 1)
  const gotDot = memoAsset.indexOf('.')
  if (gotDot <= 0) return false
  const gotChain = memoAsset.slice(0, gotDot)
  const gotSym = memoAsset.slice(gotDot + 1)
  if (gotSym.includes('.') || gotChain.toLowerCase() !== expChain.toLowerCase()) return false
  const gotDash = gotSym.indexOf('-')
  if (gotDash === -1) return gotSym.toLowerCase() === expTicker.toLowerCase()
  const gotTicker = gotSym.slice(0, gotDash)
  const gotSuffix = gotSym.slice(gotDash + 1)
  return (
    gotSuffix.length > 0 &&
    /^[a-zA-Z0-9]+$/.test(gotSuffix) &&
    gotTicker.toLowerCase() === expTicker.toLowerCase() &&
    expContract.toUpperCase().endsWith(gotSuffix.toUpperCase())
  )
}

function isCaseInsensitiveDest(chain: string, addr: string): boolean {
  const upper = chain.toUpperCase()
  if (isEvmChain(upper)) return isEvmAddress(addr)
  if (upper === 'THOR' || upper === 'MAYA' || upper === 'KUJI' || upper === 'ADA') return true
  const lower = addr.toLowerCase()
  if (upper === 'BTC') return lower.startsWith('bc1q') || lower.startsWith('bc1p')
  if (upper === 'LTC') return lower.startsWith('ltc1q') || lower.startsWith('ltc1p')
  if (upper === 'BCH') return addr[0] !== '1' && addr[0] !== '3'
  return false
}

function parseMayaLimitField(field: string): bigint | null {
  const parts = field.split('/')
  if (parts.length !== 1 && parts.length !== 3) return null
  if (parts.length === 3 && (!/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2]))) return null
  const limitRaw = parts[0]
  const expSplit = limitRaw.split(/[eE]/)
  if (expSplit.length > 2) return null
  const [mantissa, expStr] = expSplit
  if (!/^\d+$/.test(mantissa)) return null
  let exp = 0
  if (expStr !== undefined) {
    if (!/^\d+$/.test(expStr)) return null
    exp = Number(expStr)
    if (!Number.isSafeInteger(exp) || exp > 30) return null
  }
  const value = BigInt(mantissa) * 10n ** BigInt(exp)
  return value > 0n ? value : null
}

export function validateMayaMemo(memo: string, expectedAsset: string, expectedDest: string): bigint | null {
  const fields = memo.trim().split(':')
  if (fields.length !== 4) return null
  const [op, asset, dest, limitField] = fields
  if (!['=', 's', 'swap'].includes(op.toLowerCase())) return null
  const trimmedDest = dest.trim()
  const expDest = expectedDest.trim()
  const dot = expectedAsset.indexOf('.')
  if (dot <= 0) return null
  const chain = expectedAsset.slice(0, dot).trim()
  if (!mayaAssetMatches(asset, expectedAsset)) return null
  if (!trimmedDest || /\s|\//.test(trimmedDest)) return null
  const destMatches = isCaseInsensitiveDest(chain, expDest)
    ? trimmedDest.toLowerCase() === expDest.toLowerCase()
    : trimmedDest === expDest
  if (!destMatches) return null
  return parseMayaLimitField(limitField)
}

export function checkSlippage(expected: string | null | undefined, minimum: string | null | undefined, slippageBps: number): boolean {
  if (!expected || !minimum) return false
  if (!/^\d+$/.test(expected.trim()) || !/^\d+$/.test(minimum.trim())) return false
  const exp = BigInt(expected.trim())
  const min = BigInt(minimum.trim())
  if (exp <= 0n || min <= 0n) return false
  const least = (exp * BigInt(10_000 - slippageBps)) / 10_000n
  return min >= least
}

export function parseNearQuote(
  resp: NearQuoteResponse,
  asset: DexAsset,
  direction: DexDirection,
  fromAmountFallback: string,
  deadlineTs: number,
): DexQuote | null {
  const q = resp.quote
  if (!q) return null
  const outDecimals = direction === 'buy' ? DEX_DASH_DECIMALS : asset.decimals
  const expectedToAmount = q.amountOut
    ? baseUnitsToHuman(q.amountOut, outDecimals)
    : q.amountOutFormatted ?? '0'
  const minToAmount = q.minAmountOut ? baseUnitsToHuman(q.minAmountOut, outDecimals) : null
  const fromAmount = q.amountInFormatted ?? (
    q.amountIn ? baseUnitsToHuman(q.amountIn, direction === 'sell' ? DEX_DASH_DECIMALS : asset.decimals) : fromAmountFallback
  )
  const depositMemo = q.depositMemo?.trim() || null
  const feeAmount = q.withdrawFee ? baseUnitsToHuman(q.withdrawFee, outDecimals) : null
  const feeSummary = feeAmount && feeAmount !== '0'
    ? `${feeAmount} ${direction === 'buy' ? 'DASH' : asset.symbol}`
    : null
  const amountInDuffs = direction === 'sell'
    ? (q.amountIn && /^\d+$/.test(q.amountIn) ? BigInt(q.amountIn) : dashToDuffsBigInt(fromAmount))
    : null
  const expectedOutDuffs = direction === 'buy'
    ? (q.amountOut && /^\d+$/.test(q.amountOut) ? BigInt(q.amountOut) : dashToDuffsBigInt(expectedToAmount))
    : null

  return {
    direction,
    provider: 'near',
    assetId: asset.id,
    fromAsset: direction === 'sell' ? 'DASH' : asset.symbol,
    fromChain: direction === 'sell' ? 'DASH' : asset.chain,
    toAsset: direction === 'buy' ? 'DASH' : asset.symbol,
    toChain: direction === 'buy' ? 'DASH' : asset.chain,
    fromAmount,
    expectedToAmount,
    minToAmount,
    amountInDuffs,
    expectedOutDuffs,
    estimatedSeconds: q.timeEstimate ?? null,
    feeSummary,
    assetPriceUsd: asset.priceUsd,
    requiresMemo: depositMemo != null,
    depositAddress: q.depositAddress?.trim() || null,
    depositMemo,
    expiresAt: deadlineTs,
  }
}

export function parseMayaQuote(
  resp: MayaQuoteResponse,
  asset: DexAsset,
  amountDuffs: bigint,
  destAddr: string,
  maxMemoBytes = 80,
): DexQuote | null {
  if (resp.error || !resp.expected_amount_out || !resp.expiry || !resp.memo || !asset.mayaAssetId) {
    return null
  }
  const memo = resp.memo.trim()
  if (memo.length === 0 || new TextEncoder().encode(memo).length > maxMemoBytes) {
    return null
  }
  const limit = validateMayaMemo(memo, asset.mayaAssetId, destAddr)
  if (limit == null) return null
  const feeRaw = resp.fees?.total ?? resp.fees?.outbound ?? null
  const feeSummary = feeRaw && /^\d+$/.test(feeRaw)
    ? `${baseUnitsToHuman(feeRaw, 8)} ${asset.symbol}`
    : null
  const estimatedSeconds = (resp.inbound_confirmation_seconds ?? 60) + (resp.outbound_delay_seconds ?? 60)

  return {
    direction: 'sell',
    provider: 'maya',
    assetId: asset.id,
    fromAsset: 'DASH',
    fromChain: 'DASH',
    toAsset: asset.symbol,
    toChain: asset.chain,
    fromAmount: duffsToDashString(amountDuffs),
    expectedToAmount: baseUnitsToHuman(resp.expected_amount_out, 8),
    minToAmount: baseUnitsToHuman(limit.toString(), 8),
    amountInDuffs: amountDuffs,
    expectedOutDuffs: null,
    estimatedSeconds,
    feeSummary,
    assetPriceUsd: asset.priceUsd,
    requiresMemo: true,
    depositAddress: resp.inbound_address?.trim() || null,
    depositMemo: memo,
    expiresAt: resp.expiry,
  }
}

export function compareDexQuotes(quotes: DexQuote[]): DexQuoteComparison {
  if (quotes.length === 0) {
    throw new Error('No swap quotes available.')
  }
  const sorted = [...quotes].sort((a, b) => {
    const outCmp = compareDecimalStrings(b.expectedToAmount, a.expectedToAmount)
    if (outCmp !== 0) return outCmp
    if (a.provider === b.provider) return 0
    return a.provider === 'near' ? -1 : 1
  })
  return { best: sorted[0], quotes: sorted }
}

export function isQuoteExpired(expiresAt: number | null | undefined, nowSecs: number): boolean {
  if (expiresAt == null) return false
  return nowSecs >= expiresAt
}

export function quoteSecondsRemaining(expiresAt: number | null | undefined, nowSecs: number): number | null {
  if (expiresAt == null) return null
  return Math.max(0, expiresAt - nowSecs)
}

export function mapNearStatus(raw: string): DexOrderStatus {
  switch (raw.toUpperCase()) {
    case 'PENDING_DEPOSIT':
      return 'awaitingDeposit'
    case 'KNOWN_DEPOSIT_TX':
      return 'pending'
    case 'INCOMPLETE_DEPOSIT':
      return 'incomplete'
    case 'PROCESSING':
      return 'swapping'
    case 'SUCCESS':
      return 'completed'
    case 'REFUNDED':
      return 'refunded'
    case 'FAILED':
      return 'failed'
    default:
      return 'pending'
  }
}

export function mapMayaOutcome(resp: MayaTxStatusResponse, destination: string): MayaOutcome {
  if (resp.tx == null) return { kind: 'notSeen' }
  const outTxs = resp.out_txs ?? []
  const isRealId = (id: string | undefined): id is string =>
    Boolean(id && id.length > 0 && !/^0+$/.test(id))
  const hasMemoPrefix = (memo: string | null | undefined, prefix: string): boolean =>
    Boolean(memo && memo.slice(0, prefix.length).toUpperCase() === prefix.toUpperCase())

  const delivered = outTxs.find(
    tx =>
      hasMemoPrefix(tx.memo, 'OUT:') &&
      isRealId(tx.id) &&
      tx.to_address?.toLowerCase() === destination.trim().toLowerCase(),
  )
  if (delivered && isRealId(delivered.id)) {
    return { kind: 'delivered', hash: delivered.id }
  }

  const refunded = outTxs.find(tx => hasMemoPrefix(tx.memo, 'REFUND:'))
  if (refunded) {
    return { kind: 'refunded', hash: isRealId(refunded.id) ? refunded.id : null }
  }

  return { kind: 'inProgress' }
}

export function buildDexExplorerUrl(provider: DexProvider, idOrTxid: string): string {
  if (provider === 'near') {
    return `https://explorer.near-intents.org/transactions/${encodeURIComponent(idOrTxid)}`
  }
  return `https://www.mayascan.org/tx/${encodeURIComponent(idOrTxid.toUpperCase())}`
}

export function isAllowedExplorerUrl(raw: string): boolean {
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'https:' && DEX_ALLOWED_EXPLORER_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

export function duffsFromDecimalOrNull(amount: string): bigint | null {
  try {
    const duffs = BigInt(humanToBaseUnits(amount, DEX_DASH_DECIMALS))
    return duffs > 0n ? duffs : null
  } catch {
    return null
  }
}

export function isDuffsScaled(value: bigint): boolean {
  return value >= DEX_DUFFS_PER_DASH / DEX_DUFFS_PER_DASH
}
