import type {DexOrderStatus} from '../types/Dex'

export const NEAR_INTENTS_BASE_URL = 'https://1click.chaindefuser.com'
export const MAYA_NODE_BASE_URL = 'https://mayanode.mayachain.info/mayachain'
export const NEAR_INTENTS_JWT_ENV = 'NEAR_INTENTS_JWT'
export const NEAR_INTENTS_JWT_FALLBACK_ENV = 'DW_NEAR_INTENTS_JWT'

export const DEX_CATALOG_TTL_MS = 60_000
export const DEX_REQUEST_TIMEOUT_MS = 20_000
export const DEX_MAX_RESPONSE_BYTES = 4 * 1024 * 1024
export const DEX_NEAR_TOKENS_ATTEMPTS = 2
export const DEX_NEAR_TOKENS_RETRY_TIMEOUT_MS = 8_000

export const DEX_SLIPPAGE_BPS = 200
export const DEX_MAYA_LIMIT_BPS = DEX_SLIPPAGE_BPS + 100
export const DEX_QUOTE_DEADLINE_SECS = 3_600
export const DEX_EXPIRED_GRACE_SECS = 3_600
export const DEX_DUFFS_PER_DASH = 100_000_000n
export const DEX_MAYA_MIN_DEPOSIT_DUFFS = 10_000n
export const DEX_MAX_SWAP_MEMO_BYTES = 80
export const DEX_DASH_DECIMALS = 8
export const DEX_BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

// Valid mainnet P2PKH (hash160 of zeros) used only for dry indicative Buy quotes on testnet.
export const DEX_PREVIEW_RECEIVE_ADDRESS = 'XagqqFetxiDb9wbartKDrXgnqLah6SqX2S'

export const DEX_USER_AGENT = 'DashDesktopWallet/1.0'

export const DEX_ALLOWED_EXPLORER_HOSTS = new Set([
  'explorer.near-intents.org',
  'www.mayascan.org',
  'mayascan.org',
])

export const DEX_ORDER_ACTIVE_STATUSES = new Set<DexOrderStatus>([
  'awaitingDeposit',
  'incomplete',
  'pending',
  'swapping',
])

export const DEX_EVM_CHAINS = new Set([
  'ETH', 'ARB', 'AVAX', 'BASE', 'BSC', 'BERA', 'MONAD', 'POL', 'OP',
  'GNO', 'XLAYER', 'SCROLL', 'PLASMA', 'HOOD', 'ADI',
])

export const DEX_EXCLUDED_NEAR_CHAINS = new Set(['HYPERCORE', 'ABS'])

// Canonical `(chain, symbol, contract)` entries so unverified lookalike tokens cannot hijack ids.
export const DEX_KNOWN_CONTRACTS: ReadonlyArray<readonly [chain: string, symbol: string, contract: string]> = [
  ['ETH', 'USDC', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'],
  ['ETH', 'USDT', '0xdAC17F958D2ee523a2206206994597C13D831ec7'],
  ['ARB', 'USDC', '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'],
  ['BASE', 'USDC', '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'],
  ['SOL', 'USDC', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'],
  ['SOL', 'USDT', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'],
  ['TRON', 'USDT', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'],
  ['TON', 'USDT', 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs'],
  ['SUI', 'USDC', '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC'],
  ['BSC', 'USDT', '0x55d398326f99059fF775485246999027B3197955'],
]

export const DEX_NATIVE_SYMBOLS: Record<string, string> = {
  ARB: 'ETH',
  BASE: 'ETH',
  OP: 'ETH',
  SCROLL: 'ETH',
  HOOD: 'ETH',
  PLASMA: 'XPL',
  BSC: 'BNB',
  TRON: 'TRX',
  TON: 'GRAM',
  STELLAR: 'XLM',
  THOR: 'RUNE',
  MAYA: 'CACAO',
  GNO: 'XDAI',
  XLAYER: 'OKB',
  MONAD: 'MON',
}

export const DEX_CHAIN_DISPLAY_NAMES: Record<string, string> = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  ARB: 'Arbitrum',
  BASE: 'Base',
  OP: 'Optimism',
  POL: 'Polygon',
  AVAX: 'Avalanche',
  BSC: 'BNB Smart Chain',
  GNO: 'Gnosis',
  BERA: 'Berachain',
  MONAD: 'Monad',
  XLAYER: 'X Layer',
  SOL: 'Solana',
  NEAR: 'NEAR',
  DOGE: 'Dogecoin',
  LTC: 'Litecoin',
  BCH: 'Bitcoin Cash',
  ZEC: 'Zcash',
  XRP: 'XRP Ledger',
  ADA: 'Cardano',
  TRON: 'TRON',
  TON: 'TON',
  SUI: 'Sui',
  STRK: 'Starknet',
  THOR: 'THORChain',
  MAYA: 'Maya',
  KUJI: 'Kujira',
  STELLAR: 'Stellar',
  APTOS: 'Aptos',
  ABS: 'Abstract',
  SCROLL: 'Scroll',
  PLASMA: 'Plasma',
  MOVEMENT: 'Movement',
  ALEO: 'Aleo',
  MIDEN: 'Miden',
  FOGO: 'Fogo',
  HOOD: 'Robinhood Chain',
  HYPERCORE: 'HyperCore',
  ADI: 'ADI Chain',
  DASH: 'Dash',
}

// Format-valid placeholder addresses used solely for dry indicative quotes.
export const DEX_EXAMPLE_ADDRESSES: Record<string, string> = {
  BTC: 'bc1qxhgnnp745zryn2ud8hm6k3mygkkpkm35020js0',
  ETH: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  ARB: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  AVAX: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  BASE: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  BSC: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  BERA: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  GNO: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  MONAD: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  OP: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  POL: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  XLAYER: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  SCROLL: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  PLASMA: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  HOOD: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  ADI: '0x51a1449b3B6D635EddeC781cD47a99221712De97',
  BCH: 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a',
  DOGE: 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L',
  LTC: 'ltc1qd5wm03t5kcdupjuyq5jffpuacnaqahvfsdu8smf8z0u0pqdqpatqsdrn8h',
  SOL: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK',
  NEAR: 'alice.near',
  ADA: 'addr1qx2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3n0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgse35a3x',
  XRP: 'rN7n7otQDd6FczFgLdSqtcsAUxDkw6fzRH',
  TRON: 'TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL',
  TON: 'EQDrjaLahLkMB-hMCmkzOyBuHJ139ZUYmPHu6RRBKnbdLIYI',
  SUI: '0xd1b72982e40348d069bb1ff701e634c117bb5f741f44dff91e472d3b01461e55',
  STRK: '0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7',
  ZEC: 't1K79TgQbqu74d6rBmsMu2oFEXEwAmdYiT7',
  STELLAR: 'GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ',
  THOR: 'thor166n4w5039meulfa3p6ydg60ve6ueac7tlt0jws',
  MAYA: 'maya166n4w5039meulfa3p6ydg60ve6ueac7tlu37cq',
}

export const DEX_MAYA_SHORT_CODES: Record<string, string> = {
  a: 'ARB.ETH',
  b: 'BTC.BTC',
  c: 'MAYA.CACAO',
  d: 'DASH.DASH',
  e: 'ETH.ETH',
  k: 'KUJI.KUJI',
  r: 'THOR.RUNE',
  x: 'XRD.XRD',
  z: 'ZEC.ZEC',
  aa: 'ADA.ADA',
  ab: 'ARB.WBTC-0X2F2A2543B76A4166549F7AAB2E75BEF0AEFC5B0F',
  ac: 'ARB.USDC-0XAF88D065E77C8CC2239327C5EDB3A432268E5831',
  ad: 'ARB.DAI-0XDA10009CBD5D07DD0CECC66161FC93D7C9000DA1',
  ae: 'ARB.ETH',
  ap: 'ARB.PEPE-0X25D887CE7A35172C62FEBFD67A1856F20FAEBB00',
  at: 'ARB.USDT-0XFD086BC7CD5C481DCC9C85EBE478A1C0B69FCBB9',
  aw: 'ARB.WSTETH-0X5979D7B546E38E414F7E9822514BE443A4800529',
  bb: 'BTC.BTC',
  dd: 'DASH.DASH',
  ec: 'ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48',
  ee: 'ETH.ETH',
  ep: 'ETH.PEPE-0X6982508145454CE325DDBE47A25D4EC3D2311933',
  et: 'ETH.USDT-0XDAC17F958D2EE523A2206206994597C13D831EC7',
  ew: 'ETH.WSTETH-0X7F39C581F595B53C5CB19BD0B3F8DA6C935E2CA0',
  kk: 'KUJI.KUJI',
  ku: 'KUJI.USK',
  mc: 'MAYA.CACAO',
  tr: 'THOR.RUNE',
  xx: 'XRD.XRD',
  zz: 'ZEC.ZEC',
}
