export type DexDirection = 'buy' | 'sell'

export type DexProvider = 'near' | 'maya'

export type DexOrderStatus =
  | 'awaitingDeposit'
  | 'incomplete'
  | 'pending'
  | 'swapping'
  | 'completed'
  | 'refunded'
  | 'failed'
  | 'expired'

export interface DexAsset {
  id: string
  symbol: string
  name: string
  chain: string
  chainName: string
  decimals: number
  priceUsd: number
  nearAssetId: string | null
  mayaAssetId: string | null
  supportsBuy: boolean
  supportsSell: boolean
  halted: boolean
  exampleAddress: string | null
}

export interface DexCatalog {
  assets: DexAsset[]
  dashPriceUsd: number
  mayaGlobalHalt: boolean
  nearError: string | null
  mayaError: string | null
}

export interface DexQuoteRequest {
  direction: DexDirection
  assetId: string
  amount: string
  address?: string | null
  dry?: boolean
}

export interface DexQuote {
  direction: DexDirection
  provider: DexProvider
  assetId: string
  fromAsset: string
  fromChain: string
  toAsset: string
  toChain: string
  fromAmount: string
  expectedToAmount: string
  minToAmount: string | null
  amountInDuffs: bigint | null
  expectedOutDuffs: bigint | null
  estimatedSeconds: number | null
  feeSummary: string | null
  assetPriceUsd: number
  requiresMemo: boolean
  depositAddress: string | null
  depositMemo: string | null
  expiresAt: number | null
}

export interface DexQuoteComparison {
  best: DexQuote
  quotes: DexQuote[]
}

export interface DexOrder {
  walletId: string
  orderId: string
  provider: DexProvider
  direction: DexDirection
  fromAsset: string
  fromChain: string
  toAsset: string
  toChain: string
  depositAddress: string
  depositMemo: string | null
  refundAddress: string | null
  recipientAddress: string
  amountIn: string
  expectedOut: string
  actualOut: string | null
  txid: string | null
  outboundTxHash: string | null
  explorerUrl: string | null
  refundReason: string | null
  status: DexOrderStatus
  expiresAt: number | null
  createdAt: number
  updatedAt: number
}

export interface DexOrderRow {
  wallet_id: string
  order_id: string
  provider: string
  direction: string
  from_asset: string
  from_chain: string
  to_asset: string
  to_chain: string
  deposit_address: string
  deposit_memo: string | null
  refund_address: string | null
  recipient_address: string
  amount_in: string
  expected_out: string
  actual_out: string | null
  txid: string | null
  outbound_tx_hash: string | null
  explorer_url: string | null
  refund_reason: string | null
  status: string
  expires_at: number | null
  created_at: number
  updated_at: number
}

export interface DexOrderPatch {
  status?: DexOrderStatus
  actualOut?: string | null
  txid?: string | null
  outboundTxHash?: string | null
  explorerUrl?: string | null
  refundReason?: string | null
  updatedAt?: number
}

export interface CreateDexSwapOrderParams {
  direction: DexDirection
  provider?: DexProvider
  assetId: string
  amount: string
  address?: string | null
}

export interface ExecuteDexSellSwapParams {
  assetId: string
  provider?: DexProvider
  amount: string
  destinationAddress: string
  amountInDuffs?: bigint | null
}

export interface ExecuteDexSellSwapResult {
  order: DexOrder
  txid: string
  feeDuffs: bigint
  peersAcked: number
}

export interface NearTokenRaw {
  assetId: string
  decimals: number
  blockchain: string
  symbol: string
  price?: number | string | null
  contractAddress?: string | null
}

export interface NearQuoteRequestBody {
  dry: boolean
  swapType: 'EXACT_INPUT' | 'EXACT_OUTPUT'
  slippageTolerance: number
  originAsset: string
  depositType: 'ORIGIN_CHAIN'
  destinationAsset: string
  amount: string
  refundTo: string
  refundType: 'ORIGIN_CHAIN'
  recipient: string
  recipientType: 'DESTINATION_CHAIN'
  deadline: string
  depositMode: 'SIMPLE'
}

export interface NearQuoteResponse {
  quote?: {
    depositAddress?: string | null
    depositMemo?: string | null
    amountIn?: string | null
    amountInFormatted?: string | null
    amountOut?: string | null
    amountOutFormatted?: string | null
    minAmountOut?: string | null
    withdrawFee?: string | null
    timeEstimate?: number | null
  }
}

export interface NearStatusResponse {
  status: string
  swapDetails?: {
    amountOutFormatted?: string | null
    refundReason?: string | null
    destinationChainTxHashes?: Array<{
      hash: string
      explorerUrl?: string | null
    }>
  } | null
}

export interface MayaPoolRaw {
  asset: string
  balance_cacao: string
  balance_asset: string
  status: string
}

export interface MayaInboundAddressRaw {
  chain: string
  halted?: boolean
  chain_trading_paused?: boolean
  global_trading_paused?: boolean
}

export interface MayaQuoteResponse {
  expected_amount_out?: string | null
  inbound_address?: string | null
  memo?: string | null
  expiry?: number | null
  outbound_delay_seconds?: number | null
  inbound_confirmation_seconds?: number | null
  fees?: {
    total?: string | null
    outbound?: string | null
  } | null
  error?: string | null
}

export interface MayaTxStatusResponse {
  tx?: unknown | null
  out_txs?: Array<{
    id?: string
    to_address?: string | null
    memo?: string | null
  }>
}

export type MayaOutcome =
  | { kind: 'notSeen' }
  | { kind: 'inProgress' }
  | { kind: 'delivered'; hash: string }
  | { kind: 'refunded'; hash: string | null }
