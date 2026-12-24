import { safeStorage } from 'electron'
import {
  GIFT_CARD_DEFAULT_CURRENCY,
  GIFT_CARD_MAX_CENTS,
  GIFT_CARD_MIN_CENTS,
  GIFT_CARD_PROVIDER_NAMES,
  GIFT_CARD_PROVIDERS,
  GIFT_CARD_QUOTE_WINDOW_SECS,
} from '../../constants/giftCards'
import type { GiftCardDAO } from '../../database/GiftCardDAO'
import type { WalletDAO } from '../../database/WalletDAO'
import type { Preferences } from '../../preferences'
import type {
  CreateGiftCardQuoteParams,
  GiftCardAuthKind,
  GiftCardAuthResult,
  GiftCardCatalogResult,
  GiftCardEmailProviderId,
  GiftCardOrder,
  GiftCardOrderRow,
  GiftCardOrderStatus,
  GiftCardProviderId,
  GiftCardProviderStatus,
  GiftCardQuote,
  GiftCardRedemption,
  GiftCardSealedPayload,
  GiftCardTokenBlob,
  PurchaseGiftCardParams,
} from '../../types/GiftCards'
import type { Network } from '../../types/Network'
import {
  discountedCents,
  mergeGiftCardCatalog,
  parseGiftInvoiceUri,
  sanitizeGiftCardEmail,
  type RawMerchantOffer,
} from '../../utils/giftCards'
import { requireWallet } from '../../utils/requireWallet'
import type { WalletService } from '../wallet/WalletService'
import { BitrefillClient } from './giftCards/BitrefillClient'
import { CardsRelayClient } from './giftCards/CardsRelayClient'
import { CtxClient } from './giftCards/CtxClient'
import { GiftCardHttpError } from './giftCards/http'
import { PiggyCardsClient } from './giftCards/PiggyCardsClient'

export interface SecretCipher {
  encrypt(plaintext: string): string
  decrypt(ciphertext: string): string
}

const defaultCipher: SecretCipher = {
  encrypt(plaintext: string): string {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption is unavailable.')
    }
    return safeStorage.encryptString(plaintext).toString('base64')
  },
  decrypt(ciphertext: string): string {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption is unavailable.')
    }
    return safeStorage.decryptString(Buffer.from(ciphertext, 'base64'))
  },
}

function nowSecs(): number {
  return Math.floor(Date.now() / 1000)
}

function isSupportedOnNetwork(provider: GiftCardProviderId, network: Network): boolean {
  if (provider === 'piggy' || provider === 'bitrefill') {
    return network === 'mainnet'
  }
  return true
}

function normalizeOrderStatus(raw: string): GiftCardOrderStatus {
  const s = raw.trim().toLowerCase()
  if (s === 'awaiting_payment' || s === 'unpaid' || s === 'payment pending' || s === 'pending_payment') {
    return 'awaiting_payment'
  }
  if (s === 'paid' || s === 'processing' || s === 'confirming' || s === 'pending') {
    return 'processing'
  }
  if (s === 'complete' || s === 'completed' || s === 'fulfilled' || s === 'delivered') {
    return 'complete'
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'failed') {
    return 'cancelled'
  }
  if (s === 'refunded' || s === 'refunding') {
    return 'refunded'
  }
  if (s === 'expired') {
    return 'expired'
  }
  return 'unknown'
}

export class GiftCardService {
  private readonly pendingEmailAuth = new Map<string, { email: string; userId?: string }>()
  private readonly bitrefillGuestTokens = new Map<string, GiftCardTokenBlob>()
  private readonly cipher: SecretCipher

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly giftCardDAO: GiftCardDAO,
    private readonly preferences: Preferences,
    private readonly walletService: WalletService,
    cipher?: SecretCipher,
  ) {
    this.cipher = cipher ?? defaultCipher
  }

  private pendingKey(walletId: string, provider: GiftCardProviderId): string {
    return `${walletId}:${provider}`
  }

  private sealJson(value: unknown): string {
    return this.cipher.encrypt(JSON.stringify(value))
  }

  private openJson<T>(ciphertext: string): T | null {
    try {
      return JSON.parse(this.cipher.decrypt(ciphertext)) as T
    } catch {
      return null
    }
  }

  private isEnabled(provider: GiftCardProviderId): boolean {
    return Boolean(this.preferences.giftCards.enabledProviders[provider])
  }

  private assertEnabledAndSupported(provider: GiftCardProviderId, network: Network): void {
    if (!this.isEnabled(provider)) {
      throw new Error(`${GIFT_CARD_PROVIDER_NAMES[provider]} is disabled. Enable it in Gift Cards settings first.`)
    }
    if (!isSupportedOnNetwork(provider, network)) {
      throw new Error(`${GIFT_CARD_PROVIDER_NAMES[provider]} is available on mainnet only.`)
    }
  }

  private async readTokenBlob(walletId: string, provider: GiftCardProviderId): Promise<{ email: string; blob: GiftCardTokenBlob } | null> {
    const row = await this.giftCardDAO.getAccount(walletId, provider)
    if (!row) return null
    const blob = this.openJson<GiftCardTokenBlob>(row.encrypted_tokens)
    if (!blob) return null
    return { email: row.email, blob }
  }

  private async saveTokenBlob(walletId: string, provider: GiftCardProviderId, email: string, blob: GiftCardTokenBlob): Promise<void> {
    await this.giftCardDAO.upsertAccount({
      wallet_id: walletId,
      provider,
      email,
      encrypted_tokens: this.sealJson(blob),
      updated_at: nowSecs(),
    })
  }

  private rowToOrder(row: GiftCardOrderRow): GiftCardOrder {
    const provider = row.provider as GiftCardProviderId
    let redemption: GiftCardRedemption | null = null
    let invoiceAddress: string | null = null
    let expiresAt: number | null = null

    if (row.encrypted_redemption) {
      const sealed = this.openJson<GiftCardSealedPayload>(row.encrypted_redemption)
      if (sealed?.kind === 'redemption' && sealed.redemption) {
        redemption = sealed.redemption
      } else if (sealed?.kind === 'pending_invoice') {
        invoiceAddress = sealed.invoiceAddress ?? null
        expiresAt = sealed.expiresAt ?? null
      }
    }

    let status = normalizeOrderStatus(row.status)
    if (status === 'awaiting_payment' && !row.txid && expiresAt !== null && expiresAt <= nowSecs()) {
      status = 'expired'
    }

    return {
      orderId: row.order_id,
      provider,
      merchantId: row.merchant_id,
      merchantName: row.merchant_name,
      faceCents: row.face_cents,
      currency: row.currency,
      dashDuffs: BigInt(row.dash_duffs),
      discountBps: row.discount_bps,
      txid: row.txid,
      status,
      invoiceAddress,
      expiresAt,
      redemption,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  private async getBitrefillGuestToken(walletId: string): Promise<string> {
    const cached = this.bitrefillGuestTokens.get(walletId)
    if (cached?.accessToken && cached.expiresAt && cached.expiresAt > nowSecs()) {
      return cached.accessToken
    }
    const client = new BitrefillClient()
    const clientId = cached?.clientId ?? await client.registerClient('http://127.0.0.1/callback')
    const token = await client.mintGuestToken(clientId)
    this.bitrefillGuestTokens.set(walletId, token)
    if (!token.accessToken) {
      throw new Error('Could not obtain Bitrefill access token.')
    }
    return token.accessToken
  }

  private async ensureAccessToken(walletId: string, provider: GiftCardProviderId, network: Network): Promise<{ email: string; accessToken: string }> {
    const stored = await this.readTokenBlob(walletId, provider)
    if (!stored) {
      throw new Error(`Sign in to ${GIFT_CARD_PROVIDER_NAMES[provider]} first.`)
    }
    const { email, blob } = stored

    if (provider === 'ctx') {
      if (blob.accessToken) return { email, accessToken: blob.accessToken }
      if (blob.refreshToken) {
        const refreshed = await new CtxClient(network).refreshToken(blob.refreshToken)
        await this.saveTokenBlob(walletId, provider, email, refreshed)
        return { email, accessToken: refreshed.accessToken! }
      }
    } else if (provider === 'cardsrelay') {
      if (blob.accessToken) return { email, accessToken: blob.accessToken }
      if (blob.refreshToken) {
        const refreshed = await new CardsRelayClient(network).refreshToken(blob.refreshToken)
        await this.saveTokenBlob(walletId, provider, email, refreshed)
        return { email, accessToken: refreshed.accessToken! }
      }
    } else if (provider === 'piggy') {
      if (blob.accessToken && blob.expiresAt && blob.expiresAt > nowSecs()) {
        return { email, accessToken: blob.accessToken }
      }
      if (blob.userId && blob.password) {
        const next = await new PiggyCardsClient().login(blob.userId, blob.password)
        await this.saveTokenBlob(walletId, provider, email, next)
        return { email, accessToken: next.accessToken! }
      }
    } else if (provider === 'bitrefill') {
      if (blob.accessToken && blob.expiresAt && blob.expiresAt > nowSecs()) {
        return { email, accessToken: blob.accessToken }
      }
      if (blob.clientId && blob.refreshToken) {
        const next = await new BitrefillClient().refreshToken(blob.clientId, blob.refreshToken)
        await this.saveTokenBlob(walletId, provider, email, next)
        return { email, accessToken: next.accessToken! }
      }
    }

    throw new Error(`Sign in to ${GIFT_CARD_PROVIDER_NAMES[provider]} again.`)
  }

  private async withFreshToken<T>(
    walletId: string,
    provider: GiftCardProviderId,
    network: Network,
    fn: (accessToken: string, email: string) => Promise<T>,
  ): Promise<T> {
    const first = await this.ensureAccessToken(walletId, provider, network)
    try {
      return await fn(first.accessToken, first.email)
    } catch (err) {
      if (!(err instanceof GiftCardHttpError) || (err.status !== 401 && err.status !== 403)) {
        throw err
      }
      const stored = await this.readTokenBlob(walletId, provider)
      if (!stored) throw err
      let next: GiftCardTokenBlob | null = null
      if (provider === 'ctx' && stored.blob.refreshToken) {
        next = await new CtxClient(network).refreshToken(stored.blob.refreshToken)
      } else if (provider === 'cardsrelay' && stored.blob.refreshToken) {
        next = await new CardsRelayClient(network).refreshToken(stored.blob.refreshToken)
      } else if (provider === 'piggy' && stored.blob.userId && stored.blob.password) {
        next = await new PiggyCardsClient().login(stored.blob.userId, stored.blob.password)
      } else if (provider === 'bitrefill' && stored.blob.clientId && stored.blob.refreshToken) {
        next = await new BitrefillClient().refreshToken(stored.blob.clientId, stored.blob.refreshToken)
      }
      if (!next?.accessToken) throw err
      await this.saveTokenBlob(walletId, provider, stored.email, next)
      return fn(next.accessToken, stored.email)
    }
  }

  async getProviders(walletId: string): Promise<GiftCardProviderStatus[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const accounts = await this.giftCardDAO.listAccounts(walletId)
    const byProvider = new Map(accounts.map(a => [a.provider as GiftCardProviderId, a]))

    return GIFT_CARD_PROVIDERS.map(provider => {
      const account = byProvider.get(provider)
      const pending = this.pendingEmailAuth.get(this.pendingKey(walletId, provider))
      let authKind: GiftCardAuthKind = 'signedOut'
      let email: string | null = null
      if (account) {
        authKind = 'signedIn'
        email = account.email || null
      } else if (pending) {
        authKind = 'codeSent'
        email = pending.email
      }

      return {
        provider,
        name: GIFT_CARD_PROVIDER_NAMES[provider],
        enabled: this.isEnabled(provider),
        supportedOnNetwork: isSupportedOnNetwork(provider, wallet.network),
        authKind,
        email,
        supportsGuestCheckout: provider === 'bitrefill',
        requiresOAuth: provider === 'bitrefill',
        mainnetOnly: provider === 'piggy' || provider === 'bitrefill',
      }
    })
  }

  async setProviderEnabled(walletId: string, provider: GiftCardProviderId, enabled: boolean): Promise<GiftCardProviderStatus[]> {
    await requireWallet(this.walletDAO, walletId)
    if (!GIFT_CARD_PROVIDERS.includes(provider)) {
      throw new Error(`Unknown gift card provider: ${provider}`)
    }
    this.preferences.giftCards.enabledProviders[provider] = Boolean(enabled)
    await this.preferences.update()
    return this.getProviders(walletId)
  }

  async requestAuthCode(walletId: string, provider: GiftCardEmailProviderId, rawEmail: string): Promise<GiftCardAuthResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    this.assertEnabledAndSupported(provider, wallet.network)
    const email = sanitizeGiftCardEmail(rawEmail)

    if (provider === 'ctx') {
      await new CtxClient(wallet.network).requestAuthCode(email)
      this.pendingEmailAuth.set(this.pendingKey(walletId, provider), { email })
    } else if (provider === 'cardsrelay') {
      await new CardsRelayClient(wallet.network).requestAuthCode(email)
      this.pendingEmailAuth.set(this.pendingKey(walletId, provider), { email })
    } else if (provider === 'piggy') {
      const signup = await new PiggyCardsClient().signup(email)
      this.pendingEmailAuth.set(this.pendingKey(walletId, provider), { email, userId: signup.userId })
    } else {
      throw new Error('Use browser sign-in for Bitrefill.')
    }

    return { provider, authKind: 'codeSent', email }
  }

  async verifyAuthCode(walletId: string, provider: GiftCardEmailProviderId, rawEmail: string, rawCode: string): Promise<GiftCardAuthResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    this.assertEnabledAndSupported(provider, wallet.network)
    const email = sanitizeGiftCardEmail(rawEmail)
    const code = rawCode.trim()
    if (!/^[0-9]{4,12}$/.test(code)) {
      throw new Error('Enter the verification code sent to your email.')
    }

    let tokens: GiftCardTokenBlob
    if (provider === 'ctx') {
      tokens = await new CtxClient(wallet.network).verifyEmail(email, code)
    } else if (provider === 'cardsrelay') {
      tokens = await new CardsRelayClient(wallet.network).verifyEmail(email, code)
    } else if (provider === 'piggy') {
      const pending = this.pendingEmailAuth.get(this.pendingKey(walletId, provider))
      if (!pending?.userId) {
        throw new Error('Request a PiggyCards verification code first.')
      }
      const piggy = new PiggyCardsClient()
      const password = await piggy.verifyOtp(email, code)
      tokens = await piggy.login(pending.userId, password)
    } else {
      throw new Error('Use browser sign-in for Bitrefill.')
    }

    await this.saveTokenBlob(walletId, provider, email, tokens)
    this.pendingEmailAuth.delete(this.pendingKey(walletId, provider))
    return { provider, authKind: 'signedIn', email }
  }

  async startBitrefillOAuth(walletId: string): Promise<GiftCardAuthResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    this.assertEnabledAndSupported('bitrefill', wallet.network)
    const tokens = await new BitrefillClient().startOAuthPkce()
    await this.saveTokenBlob(walletId, 'bitrefill', 'Bitrefill Account', tokens)
    return { provider: 'bitrefill', authKind: 'signedIn', email: 'Bitrefill Account' }
  }

  async signOut(walletId: string, provider: GiftCardProviderId): Promise<GiftCardAuthResult> {
    await requireWallet(this.walletDAO, walletId)
    this.pendingEmailAuth.delete(this.pendingKey(walletId, provider))
    if (provider === 'bitrefill') {
      const stored = await this.readTokenBlob(walletId, 'bitrefill')
      if (stored?.blob.clientId && stored.blob.refreshToken) {
        await new BitrefillClient().revokeToken(stored.blob.clientId, stored.blob.refreshToken)
      }
      this.bitrefillGuestTokens.delete(walletId)
    }
    await this.giftCardDAO.deleteAccount(walletId, provider)
    return { provider, authKind: 'signedOut', email: null }
  }

  async getCatalog(walletId: string, query?: string): Promise<GiftCardCatalogResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const providers = await this.getProviders(walletId)
    const active = providers.filter(p => p.enabled && p.supportedOnNetwork)

    const allOffers: RawMerchantOffer[] = []
    const errors: Array<{ provider: GiftCardProviderId; message: string }> = []

    await Promise.all(
      active.map(async p => {
        try {
          if (p.provider === 'ctx') {
            const offers = await new CtxClient(wallet.network).fetchMerchants(p.authKind === 'signedIn')
            allOffers.push(...offers)
          } else if (p.provider === 'cardsrelay') {
            const offers = await new CardsRelayClient(wallet.network).fetchCatalog(p.authKind === 'signedIn')
            allOffers.push(...offers)
          } else if (p.provider === 'piggy') {
            if (p.authKind !== 'signedIn') return
            const offers = await this.withFreshToken(walletId, 'piggy', wallet.network, token =>
              new PiggyCardsClient().fetchCatalog(token),
            )
            allOffers.push(...offers)
          } else if (p.provider === 'bitrefill') {
            const signedIn = p.authKind === 'signedIn'
            const offers = signedIn
              ? await this.withFreshToken(walletId, 'bitrefill', wallet.network, token =>
                  new BitrefillClient().searchGiftCards(token, 'US', true),
                )
              : await new BitrefillClient().searchGiftCards(await this.getBitrefillGuestToken(walletId), 'US', false)
            allOffers.push(...offers)
          }
        } catch (err) {
          errors.push({
            provider: p.provider,
            message: err instanceof Error ? err.message : `Failed to load ${p.name} catalog.`,
          })
        }
      }),
    )

    let merchants = mergeGiftCardCatalog(allOffers)
    const search = query?.trim().toLowerCase() ?? ''
    if (search.length > 0) {
      merchants = merchants.filter(m => m.name.toLowerCase().includes(search))
    }

    return { merchants, errors }
  }

  async createQuote(walletId: string, params: CreateGiftCardQuoteParams): Promise<GiftCardQuote> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    this.assertEnabledAndSupported(params.provider, wallet.network)
    if (!Number.isInteger(params.faceCents) || params.faceCents < GIFT_CARD_MIN_CENTS || params.faceCents > GIFT_CARD_MAX_CENTS) {
      throw new Error(`Amount must be between $${(GIFT_CARD_MIN_CENTS / 100).toFixed(2)} and $${(GIFT_CARD_MAX_CENTS / 100).toFixed(2)}.`)
    }

    const currency = (params.currency || GIFT_CARD_DEFAULT_CURRENCY).toUpperCase()
    let orderId = ''
    let paymentUri: string | null = null
    let expiresAt = nowSecs() + GIFT_CARD_QUOTE_WINDOW_SECS
    let discountBps = params.discountBps ?? 0
    let invoiceAccessToken: string | undefined

    if (params.provider === 'ctx') {
      const order = await this.withFreshToken(walletId, 'ctx', wallet.network, token =>
        new CtxClient(wallet.network).createOrder(token, params.merchantId, params.faceCents, currency),
      )
      orderId = order.id
      paymentUri = CtxClient.dashPaymentUri(order)
    } else if (params.provider === 'cardsrelay') {
      const refundAddress = await this.walletService.getReceiveAddress(walletId)
      const order = await this.withFreshToken(walletId, 'cardsrelay', wallet.network, token =>
        new CardsRelayClient(wallet.network).createOrder(token, params.merchantId, params.faceCents, refundAddress),
      )
      orderId = order.id
      paymentUri = CardsRelayClient.dashPaymentUri(order)
      if (order.savings !== null && order.savings !== undefined) {
        discountBps = order.savings
      }
      if (order.expiresAt) {
        const parsed = Math.floor(Date.parse(order.expiresAt) / 1000)
        if (Number.isFinite(parsed) && parsed > nowSecs()) {
          expiresAt = Math.min(parsed, nowSecs() + GIFT_CARD_QUOTE_WINDOW_SECS * 10)
        }
      }
    } else if (params.provider === 'piggy') {
      if (!params.productId) {
        throw new Error('Select a valid PiggyCards product.')
      }
      const order = await this.withFreshToken(walletId, 'piggy', wallet.network, (token, email) =>
        new PiggyCardsClient().createOrder(token, params.productId!, params.faceCents, email),
      )
      orderId = order.id
      paymentUri = order.payTo
    } else if (params.provider === 'bitrefill') {
      const stored = await this.readTokenBlob(walletId, 'bitrefill')
      const guestEmail = stored ? undefined : params.guestEmail ? sanitizeGiftCardEmail(params.guestEmail) : undefined
      if (!stored && !guestEmail) {
        throw new Error('Enter an email address for your Bitrefill receipt, or sign in.')
      }
      const buy = stored
        ? await this.withFreshToken(walletId, 'bitrefill', wallet.network, token =>
            new BitrefillClient().buyProduct(token, params.merchantId, params.faceCents),
          )
        : await new BitrefillClient().buyProduct(
            await this.getBitrefillGuestToken(walletId),
            params.merchantId,
            params.faceCents,
            guestEmail,
          )
      orderId = buy.invoiceId
      paymentUri = buy.paymentUri
      expiresAt = nowSecs() + Math.max(60, buy.expirationMinutes * 60)
      invoiceAccessToken = buy.invoiceAccessToken ?? undefined
    }

    if (!orderId || !paymentUri) {
      throw new Error(`${GIFT_CARD_PROVIDER_NAMES[params.provider]} did not return a valid DASH payment invoice.`)
    }

    const invoice = parseGiftInvoiceUri(paymentUri, wallet.network)
    const now = nowSecs()
    const sealed: GiftCardSealedPayload = {
      kind: 'pending_invoice',
      invoiceAddress: invoice.address,
      expiresAt,
      invoiceAccessToken,
    }

    await this.giftCardDAO.upsertOrder({
      wallet_id: walletId,
      order_id: orderId,
      provider: params.provider,
      merchant_id: params.merchantId,
      merchant_name: params.merchantName,
      face_cents: params.faceCents,
      currency,
      dash_duffs: invoice.duffs.toString(),
      discount_bps: discountBps,
      txid: null,
      status: 'awaiting_payment',
      encrypted_redemption: this.sealJson(sealed),
      created_at: now,
      updated_at: now,
    })

    return {
      orderId,
      provider: params.provider,
      merchantId: params.merchantId,
      merchantName: params.merchantName,
      faceCents: params.faceCents,
      currency,
      paymentCents: discountedCents(params.faceCents, discountBps),
      dashDuffs: invoice.duffs,
      discountBps,
      invoiceAddress: invoice.address,
      expiresAt,
    }
  }

  async purchaseGiftCard(walletId: string, params: PurchaseGiftCardParams): Promise<GiftCardOrder> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    this.assertEnabledAndSupported(params.provider, wallet.network)

    const row = await this.giftCardDAO.getOrder(walletId, params.provider, params.orderId)
    if (!row) {
      throw new Error('Gift card quote not found.')
    }
    if (row.txid) {
      throw new Error('This gift card order has already been paid.')
    }

    const sealed = row.encrypted_redemption
      ? this.openJson<GiftCardSealedPayload>(row.encrypted_redemption)
      : null
    if (!sealed || sealed.kind !== 'pending_invoice' || !sealed.invoiceAddress) {
      throw new Error('The gift card invoice could not be verified. Request a new quote.')
    }
    if (sealed.expiresAt && sealed.expiresAt <= nowSecs()) {
      throw new Error('The gift card quote expired. Get a new quote before paying.')
    }

    const exactDuffs = BigInt(row.dash_duffs)
    if (exactDuffs <= 0n) {
      throw new Error('Invalid invoice amount.')
    }

    // Re-verify invoice URI format and network prefix before signing.
    const verified = parseGiftInvoiceUri(
      `dash:${sealed.invoiceAddress}?amount=${(Number(exactDuffs) / 1e8).toFixed(8)}`,
      wallet.network,
    )
    if (verified.address !== sealed.invoiceAddress || verified.duffs !== exactDuffs) {
      throw new Error('The payment differs from the gift card invoice.')
    }

    const sendResult = await this.walletService.sendTransaction(
      walletId,
      [{ address: verified.address, amountDuffs: exactDuffs }],
      params.password,
    )

    await this.giftCardDAO.updateOrderPayment(
      walletId,
      params.provider,
      params.orderId,
      sendResult.txid,
      'processing',
      nowSecs(),
    )

    const updated = await this.giftCardDAO.getOrder(walletId, params.provider, params.orderId)
    if (!updated) {
      throw new Error('Gift card order disappeared after payment.')
    }
    return this.rowToOrder(updated)
  }

  async getOrders(walletId: string): Promise<GiftCardOrder[]> {
    await requireWallet(this.walletDAO, walletId)
    const rows = await this.giftCardDAO.listOrders(walletId)
    return rows.map(row => this.rowToOrder(row))
  }

  async refreshOrder(walletId: string, provider: GiftCardProviderId, orderId: string): Promise<GiftCardOrder> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const row = await this.giftCardDAO.getOrder(walletId, provider, orderId)
    if (!row) {
      throw new Error('Gift card order not found.')
    }

    const existingSealed = row.encrypted_redemption
      ? this.openJson<GiftCardSealedPayload>(row.encrypted_redemption)
      : null

    let nextStatus: GiftCardOrderStatus = normalizeOrderStatus(row.status)
    let redemption: GiftCardRedemption | null =
      existingSealed?.kind === 'redemption' ? existingSealed.redemption ?? null : null

    if (provider === 'ctx') {
      const order = await this.withFreshToken(walletId, 'ctx', wallet.network, token =>
        new CtxClient(wallet.network).getOrder(token, orderId, row.face_cents),
      )
      nextStatus = normalizeOrderStatus(order.status)
      redemption = CtxClient.extractRedemption(order) ?? redemption
    } else if (provider === 'cardsrelay') {
      const order = await this.withFreshToken(walletId, 'cardsrelay', wallet.network, token =>
        new CardsRelayClient(wallet.network).getOrder(token, orderId, row.face_cents),
      )
      nextStatus = normalizeOrderStatus(order.status)
      redemption = CardsRelayClient.extractRedemption(order) ?? redemption
    } else if (provider === 'piggy') {
      const order = await this.withFreshToken(walletId, 'piggy', wallet.network, token =>
        new PiggyCardsClient().getOrder(token, orderId),
      )
      nextStatus = normalizeOrderStatus(order.status)
      redemption = PiggyCardsClient.extractRedemption(order) ?? redemption
    } else if (provider === 'bitrefill') {
      const stored = await this.readTokenBlob(walletId, 'bitrefill')
      const invoiceAccessToken = existingSealed?.invoiceAccessToken ?? null
      const status = stored
        ? await this.withFreshToken(walletId, 'bitrefill', wallet.network, token =>
            new BitrefillClient().getInvoiceStatus(token, orderId, invoiceAccessToken),
          )
        : await new BitrefillClient().getInvoiceStatus(
            await this.getBitrefillGuestToken(walletId),
            orderId,
            invoiceAccessToken,
          )
      nextStatus = normalizeOrderStatus(status.status)
      redemption = status.redemption ?? redemption
    }

    const encryptedRedemption = redemption
      ? this.sealJson({ kind: 'redemption', redemption } satisfies GiftCardSealedPayload)
      : row.encrypted_redemption

    await this.giftCardDAO.upsertOrder({
      ...row,
      status: nextStatus,
      encrypted_redemption: encryptedRedemption,
      updated_at: nowSecs(),
    })

    const updated = await this.giftCardDAO.getOrder(walletId, provider, orderId)
    return this.rowToOrder(updated!)
  }
}
