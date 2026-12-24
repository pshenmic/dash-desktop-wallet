import { describe, expect, it } from 'vitest'
import {
  baseUnitsToHuman,
  buildDexCatalog,
  canonicalChain,
  chainDisplayName,
  checkSlippage,
  compareDecimalStrings,
  compareDexQuotes,
  dashToDuffsBigInt,
  duffsToDashString,
  exampleAddress,
  formatRfc3339Utc,
  humanToBaseUnits,
  isAllowedExplorerUrl,
  isQuoteExpired,
  mapMayaOutcome,
  mapNearStatus,
  mayaPoolUsdPrice,
  parseMayaQuote,
  parseNearQuote,
  parseNearTokens,
  quoteSecondsRemaining,
  validateExternalAddress,
  validateMayaMemo,
} from '../../src/main/src/utils/dex'
import type { DexAsset, DexQuote, MayaPoolRaw } from '../../src/main/src/types/Dex'

const BTC_ASSET: DexAsset = {
  id: 'BTC.BTC',
  symbol: 'BTC',
  name: 'Bitcoin',
  chain: 'BTC',
  chainName: 'Bitcoin',
  decimals: 8,
  priceUsd: 95_000,
  nearAssetId: 'nep141:btc.omft.near',
  mayaAssetId: 'BTC.BTC',
  supportsBuy: true,
  supportsSell: true,
  halted: false,
  exampleAddress: 'bc1qxhgnnp745zryn2ud8hm6k3mygkkpkm35020js0',
}

describe('dex base unit and decimal helpers', () => {
  it('converts between human decimal strings and base units with truncation', () => {
    expect(humanToBaseUnits('0.015', 8)).toBe('1500000')
    expect(humanToBaseUnits('5.70167299', 6)).toBe('5701672')
    expect(humanToBaseUnits('1', 18)).toBe('1000000000000000000')
    expect(() => humanToBaseUnits('0', 8)).toThrow()
    expect(() => humanToBaseUnits('-1', 8)).toThrow()
    expect(() => humanToBaseUnits('abc', 8)).toThrow()

    expect(baseUnitsToHuman('1500000', 8)).toBe('0.015')
    expect(baseUnitsToHuman('100000000', 8)).toBe('1')
    expect(baseUnitsToHuman('0', 8)).toBe('0')
  })

  it('converts DASH strings to bigint duffs and back', () => {
    expect(dashToDuffsBigInt('1.25')).toBe(125_000_000n)
    expect(duffsToDashString(125_000_000n)).toBe('1.25')
  })

  it('compares exact decimal strings without float drift', () => {
    expect(compareDecimalStrings('1.00000002', '1.00000001')).toBe(1)
    expect(compareDecimalStrings('0.0005', '0.0005000')).toBe(0)
    expect(compareDecimalStrings('2.5', '10.1')).toBe(-1)
  })
})

describe('validateExternalAddress', () => {
  it('accepts valid addresses across major chains', () => {
    const valid: Array<[string, string]> = [
      ['BTC', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'],
      ['BTC', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'],
      ['BTC', '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'],
      ['ETH', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'],
      ['ARB', '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'],
      ['LTC', 'ltc1qd5wm03t5kcdupjuyq5jffpuacnaqahvfsdu8smf8z0u0pqdqpatqsdrn8h'],
      ['DOGE', 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L'],
      ['ZEC', 't1K79TgQbqu74d6rBmsMu2oFEXEwAmdYiT7'],
      ['SOL', 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK'],
      ['NEAR', 'alice.near'],
      ['TRON', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'],
      ['XRP', 'rEb8TK3gBgk5auZkwc6sHnwrGVJH8DuaLh'],
      ['THOR', 'thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws'],
      ['MAYA', 'maya166n4w5039meulfa3p6ydg60ve6ueac7tlu37cq'],
      ['KUJI', 'kujira166n4w5039meulfa3p6ydg60ve6ueac7tgy53k9'],
      ['STELLAR', 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75'],
    ]
    for (const [chain, addr] of valid) {
      expect(validateExternalAddress(chain, addr), `${chain} ${addr}`).toEqual({ ok: true })
    }
  })

  it('rejects Dash addresses on external chains, EVM mismatches, and bad checksums', () => {
    expect(validateExternalAddress('BTC', 'Xs6DNcUzKPYSvDDxpwFdDpGk4kNqhnUQ1T').ok).toBe(false)
    expect(validateExternalAddress('SOL', 'Xs6DNcUzKPYSvDDxpwFdDpGk4kNqhnUQ1T').ok).toBe(false)
    expect(validateExternalAddress('BTC', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed').ok).toBe(false)
    expect(validateExternalAddress('ETH', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAec').ok).toBe(false)
    expect(validateExternalAddress('BTC', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdx').ok).toBe(false)
    expect(validateExternalAddress('STELLAR', 'GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGB').ok).toBe(false)
    expect(validateExternalAddress('SUI', '0x1234').ok).toBe(false)
  })

  it('validates example addresses and chain names', () => {
    expect(canonicalChain('cardano')).toBe('ADA')
    expect(chainDisplayName('MAYA')).toBe('Maya')
    for (const chain of ['BTC', 'ETH', 'SOL', 'NEAR', 'LTC', 'DOGE', 'THOR', 'MAYA', 'STELLAR']) {
      const addr = exampleAddress(chain)
      expect(addr).not.toBeNull()
      expect(validateExternalAddress(chain, addr!)).toEqual({ ok: true })
    }
  })
})

describe('catalog normalization and Maya pricing', () => {
  it('filters deprecated NEAR tokens and tolerates string/null prices', () => {
    const parsed = parseNearTokens([
      { assetId: 'nep141:btc.omft.near', decimals: 8, blockchain: 'btc', symbol: 'BTC', price: 95_000 },
      { assetId: 'nep141:dash.omft.near', decimals: 8, blockchain: 'dash', symbol: 'DASH', price: '36.97' },
      { assetId: 'nep141:old.omft.near', decimals: 18, blockchain: 'eth', symbol: 'USDT(DEPRECATED)', price: 1 },
      { assetId: 'nep141:unpriced.omft.near', decimals: 18, blockchain: 'eth', symbol: 'TEST', price: null },
      { assetId: 'bad', decimals: 999, blockchain: 'eth', symbol: 'BAD' },
    ])
    expect(parsed.map(t => t.symbol)).toEqual(['BTC', 'DASH', 'TEST'])
    expect(parsed[1].price).toBeCloseTo(36.97, 4)
    expect(parsed[2].price).toBe(0)
  })

  it('merges NEAR tokens and Maya pools and ranks BTC first', () => {
    const pools: MayaPoolRaw[] = [
      { asset: 'ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48', balance_asset: '100000000000', balance_cacao: '100000000000000', status: 'Available' },
      { asset: 'DASH.DASH', balance_asset: '1000000000', balance_cacao: '35000000000000', status: 'Available' },
      { asset: 'BTC.BTC', balance_asset: '100000000', balance_cacao: '950000000000000', status: 'Available' },
      { asset: 'THOR.RUNE', balance_asset: '10000000000', balance_cacao: '50000000000000', status: 'Available' },
    ]
    expect(mayaPoolUsdPrice(pools[1], pools)).toBeCloseTo(35, 2)
    const catalog = buildDexCatalog(
      [
        { assetId: 'nep141:dash.omft.near', decimals: 8, blockchain: 'dash', symbol: 'DASH', price: 36 },
        { assetId: 'nep141:btc.omft.near', decimals: 8, blockchain: 'btc', symbol: 'BTC', price: 95_000 },
      ],
      pools,
      [{ chain: 'THOR', halted: false }],
    )
    expect(catalog.dashNearId).toBe('nep141:dash.omft.near')
    expect(catalog.dashPriceUsd).toBe(36)
    expect(catalog.assets[0].id).toBe('BTC.BTC')
    expect(catalog.assets[0].mayaAssetId).toBe('BTC.BTC')
    const rune = catalog.assets.find(a => a.id === 'THOR.RUNE')
    expect(rune?.supportsBuy).toBe(false)
    expect(rune?.supportsSell).toBe(true)
  })
})

describe('Maya memo validation and slippage checks', () => {
  const btcDest = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'

  it('validates legitimate Maya memos and rejects tampered ones', () => {
    expect(validateMayaMemo(`=:b:${btcDest}:2717540/1/0`, 'BTC.BTC', btcDest)).toBe(2_717_540n)
    expect(validateMayaMemo(`s:BTC.BTC:${btcDest.toUpperCase()}:27e3`, 'BTC.BTC', btcDest)).toBe(27_000n)
    expect(validateMayaMemo(`=:b:bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq:2717540/1/0`, 'BTC.BTC', btcDest)).toBeNull()
    expect(validateMayaMemo(`=:e:${btcDest}:2717540/1/0`, 'BTC.BTC', btcDest)).toBeNull()
    expect(validateMayaMemo(`=:b:${btcDest}:0/1/0`, 'BTC.BTC', btcDest)).toBeNull()
    expect(validateMayaMemo(`=:b:${btcDest}:2717540/1/0:extra`, 'BTC.BTC', btcDest)).toBeNull()
  })

  it('enforces slippage bounds', () => {
    expect(checkSlippage('10000', '9800', 200)).toBe(true)
    expect(checkSlippage('10000', '9799', 200)).toBe(false)
    expect(checkSlippage('10000', null, 200)).toBe(false)
  })
})

describe('quote parsing, ranking, expiry, and order status mapping', () => {
  it('parses NEAR and Maya quotes and picks the higher output', () => {
    const near = parseNearQuote(
      {
        quote: {
          depositAddress: 'Xdep1',
          amountIn: '100000000',
          amountOut: '38000',
          minAmountOut: '37240',
          withdrawFee: '500',
          timeEstimate: 45,
        },
      },
      BTC_ASSET,
      'sell',
      '1',
      2_000,
    )
    const maya = parseMayaQuote(
      {
        expected_amount_out: '39500',
        inbound_address: 'XmayaVault',
        memo: '=:b:bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4:38500/1/0',
        expiry: 2_100,
        inbound_confirmation_seconds: 150,
        outbound_delay_seconds: 120,
        fees: { total: '1200' },
      },
      BTC_ASSET,
      100_000_000n,
      'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
    )
    expect(near).not.toBeNull()
    expect(maya).not.toBeNull()
    const comparison = compareDexQuotes([near!, maya!] as DexQuote[])
    expect(comparison.best.provider).toBe('maya')
    expect(comparison.quotes.map(q => q.provider)).toEqual(['maya', 'near'])
  })

  it('tracks expiry countdowns and RFC-3339 UTC formatting', () => {
    expect(isQuoteExpired(1000, 999)).toBe(false)
    expect(isQuoteExpired(1000, 1000)).toBe(true)
    expect(quoteSecondsRemaining(1050, 1000)).toBe(50)
    expect(quoteSecondsRemaining(900, 1000)).toBe(0)
    expect(formatRfc3339Utc(0)).toBe('1970-01-01T00:00:00Z')
    expect(formatRfc3339Utc(1_700_000_000)).toBe('2023-11-14T22:13:20Z')
  })

  it('maps NEAR statuses, Maya outcomes, and explorer host allowlist', () => {
    expect(mapNearStatus('PENDING_DEPOSIT')).toBe('awaitingDeposit')
    expect(mapNearStatus('PROCESSING')).toBe('swapping')
    expect(mapNearStatus('SUCCESS')).toBe('completed')
    expect(mapNearStatus('REFUNDED')).toBe('refunded')

    expect(
      mapMayaOutcome(
        {
          tx: { id: 'AA' },
          out_txs: [{ id: 'CAFE', to_address: 'BC1QDEST', memo: 'OUT:AA' }],
        },
        'bc1qdest',
      ),
    ).toEqual({ kind: 'delivered', hash: 'CAFE' })

    expect(
      mapMayaOutcome(
        {
          tx: { id: 'AA' },
          out_txs: [{ id: 'BEEF', to_address: 'Xrefund', memo: 'REFUND:AA' }],
        },
        'bc1qdest',
      ),
    ).toEqual({ kind: 'refunded', hash: 'BEEF' })

    expect(isAllowedExplorerUrl('https://explorer.near-intents.org/transactions/abc')).toBe(true)
    expect(isAllowedExplorerUrl('https://www.mayascan.org/tx/ABC')).toBe(true)
    expect(isAllowedExplorerUrl('https://evil.example/tx/ABC')).toBe(false)
    expect(isAllowedExplorerUrl('http://www.mayascan.org/tx/ABC')).toBe(false)
  })
})
