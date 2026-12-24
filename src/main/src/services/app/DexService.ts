import {net} from 'electron'
import {
  DEX_CATALOG_TTL_MS,
  DEX_EXPIRED_GRACE_SECS,
  DEX_MAX_RESPONSE_BYTES,
  DEX_MAX_SWAP_MEMO_BYTES,
  DEX_MAYA_LIMIT_BPS,
  DEX_MAYA_MIN_DEPOSIT_DUFFS,
  DEX_NEAR_TOKENS_ATTEMPTS,
  DEX_NEAR_TOKENS_RETRY_TIMEOUT_MS,
  DEX_PREVIEW_RECEIVE_ADDRESS,
  DEX_QUOTE_DEADLINE_SECS,
  DEX_REQUEST_TIMEOUT_MS,
  DEX_SLIPPAGE_BPS,
  DEX_USER_AGENT,
  MAYA_NODE_BASE_URL,
  NEAR_INTENTS_BASE_URL,
  NEAR_INTENTS_JWT_ENV,
  NEAR_INTENTS_JWT_FALLBACK_ENV,
} from '../../constants/dex'
import {DexOrderDAO} from '../../database/DexOrderDAO'
import {WalletDAO} from '../../database/WalletDAO'
import type {
  CreateDexSwapOrderParams,
  DexAsset,
  DexCatalog,
  DexOrder,
  DexQuote,
  DexQuoteComparison,
  DexQuoteRequest,
  ExecuteDexSellSwapParams,
  ExecuteDexSellSwapResult,
  MayaInboundAddressRaw,
  MayaPoolRaw,
  MayaQuoteResponse,
  MayaTxStatusResponse,
  NearQuoteRequestBody,
  NearQuoteResponse,
  NearStatusResponse,
  NearTokenRaw,
} from '../../types/Dex'
import {
  buildDexCatalog,
  buildDexExplorerUrl,
  checkSlippage,
  compareDexQuotes,
  dashToDuffsBigInt,
  duffsToDashString,
  formatRfc3339Utc,
  humanToBaseUnits,
  isQuoteExpired,
  mapMayaOutcome,
  mapNearStatus,
  parseMayaQuote,
  parseNearQuote,
  parseNearTokens,
  validateExternalAddress,
  validateMayaMemo,
} from '../../utils/dex'
import {Logger} from '../../utils/logger'
import {requireWallet} from '../../utils/requireWallet'
import type {WalletService} from '../wallet/WalletService'

const log = new Logger('dex')

interface CachedCatalog {
  fetchedAt: number
  catalog: DexCatalog
  dashNearId: string | null
}

function nowSecs(): number {
  return Math.floor(Date.now() / 1000)
}

function getNearJwt(): string | null {
  const token = (process.env[NEAR_INTENTS_JWT_ENV] ?? process.env[NEAR_INTENTS_JWT_FALLBACK_ENV] ?? '').trim()
  return token.length > 0 ? token : null
}

export class DexService {
  private readonly walletDAO: WalletDAO
  private readonly dexOrderDAO: DexOrderDAO
  private readonly walletService: WalletService
  private cache: CachedCatalog | null = null

  constructor(walletDAO: WalletDAO, dexOrderDAO: DexOrderDAO, walletService: WalletService) {
    this.walletDAO = walletDAO
    this.dexOrderDAO = dexOrderDAO
    this.walletService = walletService
  }

  private async fetchJson<T>(
    url: string,
    init?: { method?: 'GET' | 'POST'; body?: unknown; headers?: Record<string, string>; timeoutMs?: number },
  ): Promise<{ status: number; data: T | null; errorText: string | null }> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), init?.timeoutMs ?? DEX_REQUEST_TIMEOUT_MS)
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': DEX_USER_AGENT,
        ...(init?.headers ?? {}),
      }
      let body: string | undefined
      if (init?.body !== undefined) {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify(init.body)
      }
      const response = await net.fetch(url, {
        method: init?.method ?? 'GET',
        headers,
        body,
        signal: controller.signal,
      })
      const text = await response.text()
      if (text.length > DEX_MAX_RESPONSE_BYTES) {
        throw new Error('Swap provider response was unexpectedly large.')
      }
      if (!response.ok) {
        return { status: response.status, data: null, errorText: text }
      }
      return { status: response.status, data: text.length > 0 ? JSON.parse(text) as T : null, errorText: null }
    } finally {
      clearTimeout(timer)
    }
  }

  private nearHeaders(): Record<string, string> {
    const jwt = getNearJwt()
    return jwt ? { Authorization: `Bearer ${jwt}` } : {}
  }

  private parseProviderError(errorText: string | null, status: number, providerName: string): string {
    if (errorText) {
      try {
        const parsed = JSON.parse(errorText) as { message?: string; error?: string }
        const message = parsed.message?.trim() || parsed.error?.trim()
        if (message) return message
      } catch {
        // Fall through to generic status message when upstream returns non-JSON.
      }
    }
    return `${providerName} declined the request (HTTP ${status}).`
  }

  private async fetchNearTokens(): Promise<NearTokenRaw[]> {
    let lastError: Error | null = null
    for (let attempt = 1; attempt <= DEX_NEAR_TOKENS_ATTEMPTS; attempt++) {
      try {
        const res = await this.fetchJson<unknown>(`${NEAR_INTENTS_BASE_URL}/v0/tokens`, {
          headers: this.nearHeaders(),
          timeoutMs: attempt < DEX_NEAR_TOKENS_ATTEMPTS ? DEX_NEAR_TOKENS_RETRY_TIMEOUT_MS : DEX_REQUEST_TIMEOUT_MS,
        })
        if (res.status >= 500 && attempt < DEX_NEAR_TOKENS_ATTEMPTS) {
          lastError = new Error(this.parseProviderError(res.errorText, res.status, 'NEAR Intents'))
          continue
        }
        if (res.data == null) {
          throw new Error(this.parseProviderError(res.errorText, res.status, 'NEAR Intents'))
        }
        return parseNearTokens(res.data)
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err))
        if (attempt >= DEX_NEAR_TOKENS_ATTEMPTS) break
      }
    }
    throw lastError ?? new Error('Could not reach NEAR Intents.')
  }

  private async fetchNearQuote(body: NearQuoteRequestBody): Promise<NearQuoteResponse> {
    const res = await this.fetchJson<NearQuoteResponse>(`${NEAR_INTENTS_BASE_URL}/v0/quote`, {
      method: 'POST',
      headers: this.nearHeaders(),
      body,
    })
    if (res.data == null) {
      throw new Error(this.parseProviderError(res.errorText, res.status, 'NEAR Intents'))
    }
    return res.data
  }

  private async submitNearDeposit(txHash: string, depositAddress: string): Promise<void> {
    try {
      await this.fetchJson(`${NEAR_INTENTS_BASE_URL}/v0/deposit/submit`, {
        method: 'POST',
        headers: this.nearHeaders(),
        body: { txHash, depositAddress },
      })
    } catch (err) {
      log.warn('NEAR Intents deposit notification failed:', err)
    }
  }

  private async fetchNearStatus(depositAddress: string, depositMemo: string | null): Promise<NearStatusResponse | null> {
    const params = new URLSearchParams({ depositAddress })
    if (depositMemo) params.set('depositMemo', depositMemo)
    const res = await this.fetchJson<NearStatusResponse>(
      `${NEAR_INTENTS_BASE_URL}/v0/status?${params.toString()}`,
      { headers: this.nearHeaders() },
    )
    if (res.status === 404) return null
    if (res.data == null) {
      throw new Error(this.parseProviderError(res.errorText, res.status, 'NEAR Intents'))
    }
    return res.data
  }

  private async fetchMayaPools(): Promise<MayaPoolRaw[]> {
    const res = await this.fetchJson<MayaPoolRaw[]>(`${MAYA_NODE_BASE_URL}/pools`)
    if (res.data == null) {
      throw new Error(this.parseProviderError(res.errorText, res.status, 'Maya Protocol'))
    }
    return Array.isArray(res.data) ? res.data : []
  }

  private async fetchMayaInboundAddresses(): Promise<MayaInboundAddressRaw[]> {
    const res = await this.fetchJson<MayaInboundAddressRaw[]>(`${MAYA_NODE_BASE_URL}/inbound_addresses`)
    if (res.data == null || !Array.isArray(res.data)) return []
    return res.data
  }

  private async fetchMayaQuote(toAsset: string, amountDuffs: bigint, destination: string): Promise<MayaQuoteResponse> {
    const params = new URLSearchParams({
      from_asset: 'DASH.DASH',
      to_asset: toAsset,
      amount: amountDuffs.toString(),
      destination,
      tolerance_bps: String(DEX_SLIPPAGE_BPS),
    })
    const res = await this.fetchJson<MayaQuoteResponse>(`${MAYA_NODE_BASE_URL}/quote/swap?${params.toString()}`)
    if (res.data == null) {
      throw new Error(this.parseProviderError(res.errorText, res.status, 'Maya Protocol'))
    }
    return res.data
  }

  private async fetchMayaTxStatus(txid: string): Promise<MayaTxStatusResponse> {
    const res = await this.fetchJson<MayaTxStatusResponse>(
      `${MAYA_NODE_BASE_URL}/tx/status/${encodeURIComponent(txid)}`,
    )
    if (res.data == null) {
      throw new Error(this.parseProviderError(res.errorText, res.status, 'Maya Protocol'))
    }
    return res.data
  }

  private async loadCatalog(): Promise<{ catalog: DexCatalog; dashNearId: string | null }> {
    if (this.cache && Date.now() - this.cache.fetchedAt < DEX_CATALOG_TTL_MS) {
      return { catalog: this.cache.catalog, dashNearId: this.cache.dashNearId }
    }

    const [nearResult, mayaPoolsResult, mayaInboundResult] = await Promise.allSettled([
      this.fetchNearTokens(),
      this.fetchMayaPools(),
      this.fetchMayaInboundAddresses(),
    ])

    const nearTokens = nearResult.status === 'fulfilled' ? nearResult.value : []
    const nearError = nearResult.status === 'rejected'
      ? (nearResult.reason instanceof Error ? nearResult.reason.message : String(nearResult.reason))
      : null
    const mayaPools = mayaPoolsResult.status === 'fulfilled' ? mayaPoolsResult.value : []
    const mayaError = mayaPoolsResult.status === 'rejected'
      ? (mayaPoolsResult.reason instanceof Error ? mayaPoolsResult.reason.message : String(mayaPoolsResult.reason))
      : null
    const mayaInbounds = mayaInboundResult.status === 'fulfilled' ? mayaInboundResult.value : []

    if (nearError) log.warn('NEAR Intents catalog fetch failed:', nearError)
    if (mayaError) log.warn('Maya Protocol catalog fetch failed:', mayaError)

    if (nearTokens.length === 0 && mayaPools.length === 0) {
      throw new Error(nearError ?? mayaError ?? 'Could not load swap markets from NEAR Intents or Maya Protocol.')
    }

    const built = buildDexCatalog(nearTokens, mayaPools, mayaInbounds)
    const catalog: DexCatalog = {
      assets: built.assets,
      dashPriceUsd: built.dashPriceUsd,
      mayaGlobalHalt: built.mayaGlobalHalt,
      nearError,
      mayaError,
    }

    if (!nearError && !mayaError) {
      this.cache = { fetchedAt: Date.now(), catalog, dashNearId: built.dashNearId }
    }

    return { catalog, dashNearId: built.dashNearId }
  }

  async getDexAssets(walletId: string): Promise<DexCatalog> {
    await requireWallet(this.walletDAO, walletId)
    const { catalog } = await this.loadCatalog()
    return catalog
  }

  private resolveQuoteAddress(asset: DexAsset, rawAddress: string | null | undefined, dry: boolean, role: 'refund' | 'destination'): string {
    const trimmed = rawAddress?.trim() ?? ''
    if (trimmed.length > 0) {
      const check = validateExternalAddress(asset.chain, trimmed)
      if (!check.ok) throw new Error(check.error)
      return trimmed
    }
    if (dry && asset.exampleAddress) {
      return asset.exampleAddress
    }
    throw new Error(`Enter a ${role} address for ${asset.chainName}.`)
  }

  private async quoteInternal(walletId: string, request: DexQuoteRequest, forceDry?: boolean): Promise<{
    comparison: DexQuoteComparison
    asset: DexAsset
    walletReceive: string
    externalAddress: string
  }> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const dry = forceDry ?? (request.dry ?? true)
    if (!dry && wallet.network !== 'mainnet') {
      throw new Error('Live cross-chain swaps are available on Mainnet only.')
    }

    const { catalog, dashNearId } = await this.loadCatalog()
    const asset = catalog.assets.find(a => a.id.toLowerCase() === request.assetId.trim().toLowerCase())
    if (!asset) {
      throw new Error('Selected swap asset is not available.')
    }

    const walletReceive = wallet.network === 'mainnet'
      ? await this.walletService.getReceiveAddress(walletId)
      : DEX_PREVIEW_RECEIVE_ADDRESS

    const now = nowSecs()
    const deadlineTs = now + DEX_QUOTE_DEADLINE_SECS
    const deadlineIso = formatRfc3339Utc(deadlineTs)

    if (request.direction === 'buy') {
      if (!asset.supportsBuy || !asset.nearAssetId) {
        throw new Error('Buying Dash with this asset is not available.')
      }
      if (!dashNearId) {
        throw new Error('DASH is temporarily unavailable on NEAR Intents.')
      }
      const refundAddress = this.resolveQuoteAddress(asset, request.address, dry, 'refund')
      const baseAmount = humanToBaseUnits(request.amount, asset.decimals)
      const body: NearQuoteRequestBody = {
        dry,
        swapType: 'EXACT_INPUT',
        slippageTolerance: DEX_SLIPPAGE_BPS,
        originAsset: asset.nearAssetId,
        depositType: 'ORIGIN_CHAIN',
        destinationAsset: dashNearId,
        amount: baseAmount,
        refundTo: refundAddress,
        refundType: 'ORIGIN_CHAIN',
        recipient: walletReceive,
        recipientType: 'DESTINATION_CHAIN',
        deadline: deadlineIso,
        depositMode: 'SIMPLE',
      }
      const resp = await this.fetchNearQuote(body)
      if (!checkSlippage(resp.quote?.amountOut, resp.quote?.minAmountOut, DEX_SLIPPAGE_BPS)) {
        throw new Error('Quote slippage exceeds the 2% safety limit. Try refreshing.')
      }
      const quote = parseNearQuote(resp, asset, 'buy', request.amount.trim(), deadlineTs)
      if (!quote) throw new Error('NEAR Intents returned an invalid quote.')
      return { comparison: compareDexQuotes([quote]), asset, walletReceive, externalAddress: refundAddress }
    }

    const destAddress = this.resolveQuoteAddress(asset, request.address, dry, 'destination')
    const amountDuffs = dashToDuffsBigInt(request.amount)
    if (amountDuffs <= 0n) throw new Error('Enter an amount greater than zero.')

    const tasks: Array<Promise<DexQuote | null>> = []
    const errors: string[] = []

    if (dashNearId && asset.nearAssetId) {
      tasks.push(
        this.fetchNearQuote({
          dry,
          swapType: 'EXACT_INPUT',
          slippageTolerance: DEX_SLIPPAGE_BPS,
          originAsset: dashNearId,
          depositType: 'ORIGIN_CHAIN',
          destinationAsset: asset.nearAssetId,
          amount: amountDuffs.toString(),
          refundTo: walletReceive,
          refundType: 'ORIGIN_CHAIN',
          recipient: destAddress,
          recipientType: 'DESTINATION_CHAIN',
          deadline: deadlineIso,
          depositMode: 'SIMPLE',
        }).then(resp => {
          if (!checkSlippage(resp.quote?.amountOut, resp.quote?.minAmountOut, DEX_SLIPPAGE_BPS)) {
            throw new Error('NEAR Intents slippage exceeds safety limit.')
          }
          const parsed = parseNearQuote(resp, asset, 'sell', duffsToDashString(amountDuffs), deadlineTs)
          if (!dry && parsed && (!parsed.depositAddress || parsed.depositMemo)) {
            throw new Error('NEAR Intents returned an unsupported deposit format.')
          }
          return parsed
        }).catch(err => {
          errors.push(err instanceof Error ? err.message : String(err))
          return null
        }),
      )
    }

    if (asset.mayaAssetId && !asset.halted && amountDuffs >= DEX_MAYA_MIN_DEPOSIT_DUFFS) {
      tasks.push(
        this.fetchMayaQuote(asset.mayaAssetId, amountDuffs, destAddress).then(resp => {
          if (resp.error) throw new Error(resp.error)
          const parsed = parseMayaQuote(resp, asset, amountDuffs, destAddress, DEX_MAX_SWAP_MEMO_BYTES)
          if (!parsed || !parsed.depositMemo || !asset.mayaAssetId) {
            throw new Error('Maya Protocol returned an invalid quote.')
          }
          const limit = validateMayaMemo(parsed.depositMemo, asset.mayaAssetId, destAddress)
          if (limit == null || !checkSlippage(resp.expected_amount_out, limit.toString(), DEX_MAYA_LIMIT_BPS)) {
            throw new Error('Maya Protocol memo limit failed safety verification.')
          }
          return parsed
        }).catch(err => {
          errors.push(err instanceof Error ? err.message : String(err))
          return null
        }),
      )
    }

    const results = (await Promise.all(tasks)).filter((q): q is DexQuote => q !== null)
    if (results.length === 0) {
      throw new Error(errors[0] ?? 'No swap route is currently available for this amount.')
    }

    return { comparison: compareDexQuotes(results), asset, walletReceive, externalAddress: destAddress }
  }

  async getDexQuote(walletId: string, request: DexQuoteRequest): Promise<DexQuoteComparison> {
    const { comparison } = await this.quoteInternal(walletId, request)
    return comparison
  }

  async createDexSwapOrder(walletId: string, params: CreateDexSwapOrderParams): Promise<DexOrder> {
    const { comparison, asset, walletReceive, externalAddress } = await this.quoteInternal(
      walletId,
      {
        direction: params.direction,
        assetId: params.assetId,
        amount: params.amount,
        address: params.address,
        dry: false,
      },
      false,
    )

    const quote = (params.provider
      ? comparison.quotes.find(q => q.provider === params.provider)
      : comparison.best) ?? comparison.best

    if (!quote.depositAddress) {
      throw new Error('Swap provider did not return a deposit address.')
    }

    const now = nowSecs()
    const orderId = quote.provider === 'near'
      ? quote.depositAddress
      : `${quote.provider}-${asset.id}-${now}`

    const order: DexOrder = {
      walletId,
      orderId,
      provider: quote.provider,
      direction: quote.direction,
      fromAsset: quote.fromAsset,
      fromChain: quote.fromChain,
      toAsset: quote.toAsset,
      toChain: quote.toChain,
      depositAddress: quote.depositAddress,
      depositMemo: quote.depositMemo,
      refundAddress: quote.direction === 'buy' ? externalAddress : walletReceive,
      recipientAddress: quote.direction === 'buy' ? walletReceive : externalAddress,
      amountIn: quote.fromAmount,
      expectedOut: quote.expectedToAmount,
      actualOut: null,
      txid: null,
      outboundTxHash: null,
      explorerUrl: quote.provider === 'near' ? buildDexExplorerUrl('near', quote.depositAddress) : null,
      refundReason: null,
      status: 'awaitingDeposit',
      expiresAt: quote.expiresAt,
      createdAt: now,
      updatedAt: now,
    }

    return this.dexOrderDAO.upsert(order)
  }

  async executeDexSellSwap(
    walletId: string,
    params: ExecuteDexSellSwapParams,
    password: string,
  ): Promise<ExecuteDexSellSwapResult> {
    const { comparison, asset, walletReceive, externalAddress } = await this.quoteInternal(
      walletId,
      {
        direction: 'sell',
        assetId: params.assetId,
        amount: params.amount,
        address: params.destinationAddress,
        dry: false,
      },
      false,
    )

    const quote = (params.provider
      ? comparison.quotes.find(q => q.provider === params.provider)
      : comparison.best) ?? comparison.best

    if (!quote.depositAddress) {
      throw new Error('Swap provider did not return a deposit address.')
    }
    if (isQuoteExpired(quote.expiresAt, nowSecs())) {
      throw new Error('This swap quote has expired. Refresh and try again.')
    }

    const amountDuffs = quote.amountInDuffs ?? params.amountInDuffs ?? dashToDuffsBigInt(params.amount)
    if (quote.provider === 'maya' && !quote.depositMemo) {
      throw new Error('Maya Protocol swap quote is missing its required memo.')
    }

    const sendResult = await this.walletService.sendTransactionWithMemo(
      walletId,
      quote.depositAddress,
      amountDuffs,
      quote.provider === 'maya' ? quote.depositMemo : null,
      password,
    )

    const now = nowSecs()
    const order: DexOrder = {
      walletId,
      orderId: sendResult.txid,
      provider: quote.provider,
      direction: 'sell',
      fromAsset: 'DASH',
      fromChain: 'DASH',
      toAsset: asset.symbol,
      toChain: asset.chain,
      depositAddress: quote.depositAddress,
      depositMemo: quote.depositMemo,
      refundAddress: quote.provider === 'near' ? walletReceive : null,
      recipientAddress: externalAddress,
      amountIn: duffsToDashString(amountDuffs),
      expectedOut: quote.expectedToAmount,
      actualOut: null,
      txid: sendResult.txid,
      outboundTxHash: null,
      explorerUrl: quote.provider === 'near'
        ? buildDexExplorerUrl('near', quote.depositAddress)
        : buildDexExplorerUrl('maya', sendResult.txid),
      refundReason: null,
      status: 'pending',
      expiresAt: quote.expiresAt,
      createdAt: now,
      updatedAt: now,
    }

    await this.dexOrderDAO.upsert(order)

    if (quote.provider === 'near') {
      void this.submitNearDeposit(sendResult.txid, quote.depositAddress)
    }

    return {
      order,
      txid: sendResult.txid,
      feeDuffs: sendResult.fee,
      peersAcked: sendResult.peersAcked,
    }
  }

  async getDexOrders(walletId: string): Promise<DexOrder[]> {
    await requireWallet(this.walletDAO, walletId)
    return this.dexOrderDAO.listByWallet(walletId)
  }

  async refreshDexOrderStatus(walletId: string, orderId: string): Promise<DexOrder> {
    await requireWallet(this.walletDAO, walletId)
    const order = await this.dexOrderDAO.getById(walletId, orderId)
    if (!order) {
      throw new Error('Swap order not found for this wallet.')
    }

    const now = nowSecs()

    if (order.provider === 'near') {
      const env = await this.fetchNearStatus(order.depositAddress, order.depositMemo)
      if (!env) {
        if (order.status === 'awaitingDeposit' && order.expiresAt != null && now > order.expiresAt + DEX_EXPIRED_GRACE_SECS) {
          return (await this.dexOrderDAO.updateStatus(walletId, orderId, { status: 'expired', updatedAt: now })) ?? order
        }
        return order
      }
      const nextStatus = mapNearStatus(env.status)
      const destTx = env.swapDetails?.destinationChainTxHashes?.[0]
      const patchStatus = order.status === 'completed'
        ? order.status
        : (nextStatus === 'awaitingDeposit' && order.status !== 'awaitingDeposit' ? order.status : nextStatus)
      const updated = await this.dexOrderDAO.updateStatus(walletId, orderId, {
        status: patchStatus,
        actualOut: env.swapDetails?.amountOutFormatted ?? order.actualOut,
        outboundTxHash: destTx?.hash ?? order.outboundTxHash,
        explorerUrl: destTx?.explorerUrl ?? order.explorerUrl,
        refundReason: env.swapDetails?.refundReason ?? order.refundReason,
        updatedAt: now,
      })
      return updated ?? order
    }

    if (!order.txid) return order
    const statusResp = await this.fetchMayaTxStatus(order.txid)
    const outcome = mapMayaOutcome(statusResp, order.recipientAddress)
    if (outcome.kind === 'inProgress' && order.status !== 'completed') {
      return (await this.dexOrderDAO.updateStatus(walletId, orderId, { status: 'swapping', updatedAt: now })) ?? order
    }
    if (outcome.kind === 'delivered') {
      return (await this.dexOrderDAO.updateStatus(walletId, orderId, {
        status: 'completed',
        outboundTxHash: outcome.hash,
        updatedAt: now,
      })) ?? order
    }
    if (outcome.kind === 'refunded' && order.status !== 'completed') {
      return (await this.dexOrderDAO.updateStatus(walletId, orderId, {
        status: 'refunded',
        outboundTxHash: outcome.hash ?? order.outboundTxHash,
        updatedAt: now,
      })) ?? order
    }
    if (order.status === 'awaitingDeposit' && order.expiresAt != null && now > order.expiresAt + DEX_EXPIRED_GRACE_SECS) {
      return (await this.dexOrderDAO.updateStatus(walletId, orderId, { status: 'expired', updatedAt: now })) ?? order
    }
    return order
  }
}
