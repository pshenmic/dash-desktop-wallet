import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { shell } from 'electron'
import {
  BITREFILL_BASE_URL,
  BITREFILL_MCP_RESOURCE,
  BITREFILL_OAUTH_ISSUER,
  BITREFILL_OAUTH_TIMEOUT_MS,
  GIFT_CARD_DEFAULT_CURRENCY,
} from '../../../constants/giftCards'
import type { GiftCardRedemption, GiftCardTokenBlob } from '../../../types/GiftCards'
import { buildGiftCardBarcode, isAllowedLogoUrl, type RawMerchantOffer } from '../../../utils/giftCards'
import { buildProviderUrl, giftCardFetch, GiftCardHttpError } from './http'

interface PkcePair {
  verifier: string
  challenge: string
  state: string
}

interface McpResponse {
  result?: {
    isError?: boolean
    content?: Array<{ type?: string; text?: string }>
  }
  error?: { message?: string }
}

export interface BitrefillBuyResult {
  invoiceId: string
  invoiceAccessToken: string | null
  expirationMinutes: number
  paymentUri: string
}

export interface BitrefillInvoiceStatus {
  status: string
  paymentUri: string | null
  redemption: GiftCardRedemption | null
}

function generatePkce(): PkcePair {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('hex')
  return { verifier, challenge, state }
}

function logoUrlForSlug(slug: string): string | null {
  if (!slug || slug.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(slug)) return null
  return isAllowedLogoUrl('bitrefill', `https://cdn.bitrefill.com/primg/w250h100i1/${slug}.png`)
}

function parseMcpContent(text: string): Record<string, unknown> {
  const trimmed = text.trim()
  if (trimmed.startsWith('data:')) {
    const lines = trimmed
      .split('\n')
      .filter(l => l.startsWith('data:'))
      .map(l => l.slice(5).trim())
      .filter(Boolean)
    const last = lines[lines.length - 1]
    if (last) {
      return parseMcpContent(last)
    }
  }
  const rpc = JSON.parse(trimmed) as McpResponse
  if (rpc.error) {
    throw new Error(rpc.error.message ?? 'Bitrefill rejected the request.')
  }
  const body = rpc.result?.content?.[0]?.text ?? ''
  if (rpc.result?.isError) {
    throw new Error(body.slice(0, 200) || 'Bitrefill returned an error.')
  }
  if (!body) return {}
  try {
    return JSON.parse(body) as Record<string, unknown>
  } catch {
    return { rawText: body }
  }
}

export class BitrefillClient {
  private readonly baseUrl = BITREFILL_BASE_URL

  async registerClient(redirectUri: string): Promise<string> {
    const url = buildProviderUrl(this.baseUrl, ['oauth', 'mcp', 'register'])
    const res = await giftCardFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_name: 'Dash Desktop Wallet',
        redirect_uris: [redirectUri],
        grant_types: ['client_credentials', 'authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    })
    if (!res.ok) {
      throw new GiftCardHttpError('Could not register with Bitrefill OAuth.', res.status, res.text)
    }
    const parsed = JSON.parse(res.text) as { client_id?: string }
    if (!parsed.client_id) {
      throw new Error('Bitrefill did not return a client identifier.')
    }
    return parsed.client_id
  }

  private async postToken(params: Record<string, string>): Promise<GiftCardTokenBlob> {
    const url = buildProviderUrl(this.baseUrl, ['oauth', 'mcp', 'token'])
    const body = new URLSearchParams(params).toString()
    const res = await giftCardFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body,
    })
    if (!res.ok) {
      throw new GiftCardHttpError(`Bitrefill sign-in failed (HTTP ${res.status}).`, res.status, res.text)
    }
    const data = JSON.parse(res.text) as {
      access_token?: string
      refresh_token?: string
      expires_in?: number
    }
    if (!data.access_token) {
      throw new Error('Bitrefill did not return an access token.')
    }
    const expiresIn = typeof data.expires_in === 'number' ? data.expires_in : 21_600
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Math.floor(Date.now() / 1000) + Math.min(expiresIn, 86_400) - 60,
    }
  }

  async mintGuestToken(clientId: string): Promise<GiftCardTokenBlob> {
    const blob = await this.postToken({
      grant_type: 'client_credentials',
      client_id: clientId,
      scope: 'mcp',
      resource: BITREFILL_MCP_RESOURCE,
    })
    return { ...blob, clientId }
  }

  async refreshToken(clientId: string, refreshToken: string): Promise<GiftCardTokenBlob> {
    const blob = await this.postToken({
      grant_type: 'refresh_token',
      client_id: clientId,
      refresh_token: refreshToken,
      resource: BITREFILL_MCP_RESOURCE,
    })
    return { ...blob, clientId, refreshToken: blob.refreshToken ?? refreshToken }
  }

  async revokeToken(clientId: string, token: string): Promise<void> {
    const url = buildProviderUrl(this.baseUrl, ['oauth', 'mcp', 'revoke'])
    const body = new URLSearchParams({
      token,
      token_type_hint: 'refresh_token',
      client_id: clientId,
    }).toString()
    await giftCardFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    }).catch(() => {})
  }

  async startOAuthPkce(): Promise<GiftCardTokenBlob> {
    const pkce = generatePkce()
    let server: Server | null = null
    let clientId = ''

    try {
      const { port, codePromise } = await new Promise<{ port: number; codePromise: Promise<string> }>(
        (resolve, reject) => {
          let settled = false
          let resolveCode: (code: string) => void
          let rejectCode: (err: Error) => void
          const codePromise = new Promise<string>((res, rej) => {
            resolveCode = res
            rejectCode = rej
          })

          const srv = createServer((req, res) => {
            const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
            if (reqUrl.pathname !== '/callback') {
              res.writeHead(404)
              res.end()
              return
            }
            const state = reqUrl.searchParams.get('state')
            const iss = reqUrl.searchParams.get('iss')
            const error = reqUrl.searchParams.get('error')
            const code = reqUrl.searchParams.get('code')

            res.writeHead(state === pkce.state ? 200 : 400, {
              'Content-Type': 'text/html; charset=utf-8',
              'Content-Security-Policy': "default-src 'none'",
              'Cache-Control': 'no-store',
            })

            if (state !== pkce.state) {
              res.end('<html><body><h1>Sign-in mismatch</h1><p>You can close this tab.</p></body></html>')
              return
            }
            if (error) {
              res.end('<html><body><h1>Sign-in cancelled</h1><p>You can close this tab.</p></body></html>')
              if (!settled) {
                settled = true
                rejectCode(new Error(error === 'access_denied' ? 'Bitrefill sign-in was cancelled.' : 'Bitrefill sign-in failed.'))
              }
              return
            }
            if (iss && iss.replace(/\/+$/, '') !== BITREFILL_OAUTH_ISSUER) {
              res.end('<html><body><h1>Unexpected issuer</h1><p>You can close this tab.</p></body></html>')
              if (!settled) {
                settled = true
                rejectCode(new Error('Bitrefill returned an unexpected sign-in issuer.'))
              }
              return
            }
            if (!code) {
              res.end('<html><body><h1>Missing code</h1><p>You can close this tab.</p></body></html>')
              if (!settled) {
                settled = true
                rejectCode(new Error('Bitrefill did not return an authorization code.'))
              }
              return
            }
            res.end('<html><body><h1>Sign-in received</h1><p>Return to Dash Desktop Wallet.</p></body></html>')
            if (!settled) {
              settled = true
              resolveCode(code)
            }
          })

          const timer = setTimeout(() => {
            if (!settled) {
              settled = true
              rejectCode(new Error('Bitrefill sign-in timed out. Try again.'))
            }
          }, BITREFILL_OAUTH_TIMEOUT_MS)

          codePromise.finally(() => clearTimeout(timer))

          srv.on('error', err => reject(err))
          srv.listen(0, '127.0.0.1', () => {
            const addr = srv.address()
            if (!addr || typeof addr === 'string') {
              reject(new Error('Could not open local OAuth callback listener.'))
              return
            }
            server = srv
            resolve({ port: addr.port, codePromise })
          })
        },
      )

      const redirectUri = `http://127.0.0.1:${port}/callback`
      clientId = await this.registerClient(redirectUri)

      const authUrl = new URL(buildProviderUrl(this.baseUrl, ['oauth', 'mcp', 'authorize']))
      authUrl.searchParams.set('response_type', 'code')
      authUrl.searchParams.set('client_id', clientId)
      authUrl.searchParams.set('redirect_uri', redirectUri)
      authUrl.searchParams.set('scope', 'mcp')
      authUrl.searchParams.set('resource', BITREFILL_MCP_RESOURCE)
      authUrl.searchParams.set('code_challenge', pkce.challenge)
      authUrl.searchParams.set('code_challenge_method', 'S256')
      authUrl.searchParams.set('state', pkce.state)

      await shell.openExternal(authUrl.toString())
      const code = await codePromise

      const tokens = await this.postToken({
        grant_type: 'authorization_code',
        client_id: clientId,
        code,
        code_verifier: pkce.verifier,
        redirect_uri: redirectUri,
        resource: BITREFILL_MCP_RESOURCE,
      })
      return { ...tokens, clientId }
    } finally {
      if (server) {
        (server as Server).close()
      }
    }
  }

  private async callTool(accessToken: string, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const url = buildProviderUrl(this.baseUrl, ['mcp'])
    const res = await giftCardFetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    })
    if (res.status === 401 || res.status === 403) {
      throw new GiftCardHttpError('Your Bitrefill session expired. Sign in again.', res.status, res.text)
    }
    if (!res.ok) {
      throw new GiftCardHttpError('Bitrefill declined the request.', res.status, res.text)
    }
    return parseMcpContent(res.text)
  }

  async searchGiftCards(accessToken: string, country = 'US', signedIn = false): Promise<RawMerchantOffer[]> {
    const data = await this.callTool(accessToken, 'search-products', {
      query: '*',
      intent: 'browse gift cards',
      country,
      product_type: 'giftcard',
      in_stock: true,
      page: 1,
      per_page: 200,
    })
    const products = Array.isArray(data.products) ? data.products : []
    const offers: RawMerchantOffer[] = []
    for (const item of products) {
      if (!item || typeof item !== 'object') continue
      const p = item as Record<string, unknown>
      const id = typeof p.id === 'string' ? p.id : typeof p.slug === 'string' ? p.slug : null
      const name = typeof p.name === 'string' ? p.name : null
      if (!id || !name) continue
      const currency = typeof p.currency === 'string' ? p.currency.toUpperCase() : GIFT_CARD_DEFAULT_CURRENCY
      const minNum = typeof p.range_min === 'number' ? p.range_min : null
      const maxNum = typeof p.range_max === 'number' ? p.range_max : null
      const minCents = minNum !== null && minNum > 0 ? Math.round(minNum * 100) : null
      const maxCents = maxNum !== null && maxNum > 0 ? Math.round(maxNum * 100) : null
      const fixedValuesCents: number[] = []
      if (Array.isArray(p.packages)) {
        for (const pkg of p.packages) {
          if (pkg && typeof pkg === 'object' && 'value' in pkg) {
            const val = Number((pkg as { value: unknown }).value)
            if (Number.isFinite(val) && val > 0) fixedValuesCents.push(Math.round(val * 100))
          }
        }
      }
      offers.push({
        provider: 'bitrefill',
        merchantId: id,
        name,
        currency,
        fixedValuesCents: Array.from(new Set(fixedValuesCents)).sort((a, b) => a - b),
        minCents,
        maxCents,
        wholeDollarsOnly: false,
        discountBps: null,
        instantDelivery: true,
        signedIn,
        logoUrl: logoUrlForSlug(id),
      })
    }
    return offers
  }

  async buyProduct(
    accessToken: string,
    productId: string,
    faceCents: number,
    guestEmail?: string,
  ): Promise<BitrefillBuyResult> {
    const packageValue = faceCents % 100 === 0 ? String(faceCents / 100) : (faceCents / 100).toFixed(2)
    const args: Record<string, unknown> = {
      cart_items: [{ product_id: productId, package_value: packageValue }],
      payment_method: 'dash',
      return_payment_link: false,
    }
    if (guestEmail) {
      args.email = guestEmail
    }
    const data = await this.callTool(accessToken, 'buy-products', args)
    const invoiceId = typeof data.invoice_id === 'string' ? data.invoice_id : typeof data.id === 'string' ? data.id : null
    const paymentUri = typeof data.payment_uri === 'string' ? data.payment_uri : null
    if (!invoiceId || !paymentUri) {
      throw new Error('Bitrefill did not return a DASH payment invoice.')
    }
    return {
      invoiceId,
      invoiceAccessToken: typeof data.invoice_access_token === 'string' ? data.invoice_access_token : null,
      expirationMinutes: typeof data.expiration_minutes === 'number' ? data.expiration_minutes : 15,
      paymentUri,
    }
  }

  async getInvoiceStatus(
    accessToken: string,
    invoiceId: string,
    invoiceAccessToken?: string | null,
  ): Promise<BitrefillInvoiceStatus> {
    const args: Record<string, unknown> = { invoice_id: invoiceId }
    if (invoiceAccessToken) {
      args.invoice_access_token = invoiceAccessToken
    }
    const data = await this.callTool(accessToken, 'get-invoice-by-id', args)
    const status = typeof data.status === 'string' ? data.status : 'unknown'
    const paymentUri = typeof data.payment_uri === 'string' ? data.payment_uri : null
    const orders = Array.isArray(data.orders) ? data.orders : []
    let redemption: GiftCardRedemption | null = null
    const firstOrder = orders[0] as Record<string, unknown> | undefined
    const block = (firstOrder?.redemption_info ?? firstOrder?.redemption ?? firstOrder) as Record<string, unknown> | undefined
    if (block) {
      const code = typeof block.code === 'string' ? block.code.trim() || null : null
      const pin = typeof block.pin === 'string' ? block.pin.trim() || null : null
      const claimLink =
        typeof block.link === 'string' && block.link.startsWith('https://')
          ? block.link
          : typeof block.claim_link === 'string' && block.claim_link.startsWith('https://')
            ? block.claim_link
            : null
      const instructions = typeof block.instructions === 'string' ? block.instructions.trim() || null : null
      const barcode = buildGiftCardBarcode(
        typeof block.barcode_type === 'string' ? block.barcode_type : null,
        typeof block.barcode === 'string' ? block.barcode : code,
      )
      if (code || pin || claimLink || instructions || barcode) {
        redemption = {
          code,
          pin,
          claimLink,
          instructions,
          barcode,
          extras: [],
        }
      }
    }
    return { status, paymentUri, redemption }
  }
}
