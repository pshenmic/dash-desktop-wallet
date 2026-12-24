import { net } from 'electron'
import {
  BIP70_ACK_MEDIA_TYPE,
  BIP70_FETCH_TIMEOUT_MS,
  BIP70_MAX_MESSAGE_BYTES,
  BIP70_MAX_OPEN_REQUESTS,
  BIP70_MAX_REDIRECTS,
  BIP70_PAYMENT_MEDIA_TYPE,
  BIP70_REQUEST_MEDIA_TYPE,
} from '../../constants/bip70'
import { WalletDAO } from '../../database/WalletDAO'
import type {
  Bip70AckResult,
  Bip70FailureReason,
  Bip70OpenRequestEntry,
  Bip70OpenResult,
  Bip70PaymentResult,
  Bip70Request,
  ParsedPaymentUri,
} from '../../types/PaymentUri'
import { parsePaymentUri, redactPaymentUri } from '../../utils/bip21'
import {
  buildBip70PaymentMessage,
  checkBip70Url,
  computeBip70OrderKey,
  parseBip70Ack,
  verifyBip70Request,
} from '../../utils/bip70'
import { Logger } from '../../utils/logger'
import { requireWallet } from '../../utils/requireWallet'
import { WalletService } from '../wallet/WalletService'

const log = new Logger('bip70')

class Bip70FetchError extends Error {
  constructor(
    readonly reason: Bip70FailureReason,
    readonly unanswered: boolean,
    message: string,
  ) {
    super(message)
  }
}

async function readBoundedBody(response: Response, expectedMediaType: string): Promise<Uint8Array> {
  const rawType = response.headers.get('content-type') ?? ''
  const mediaType = rawType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (mediaType !== expectedMediaType) {
    throw new Bip70FetchError('fetchFailed', false, `Unexpected content-type: ${mediaType || 'missing'}`)
  }

  const contentLength = response.headers.get('content-length')
  if (contentLength && Number(contentLength) > BIP70_MAX_MESSAGE_BYTES) {
    throw new Bip70FetchError('tooLarge', false, 'Response exceeds 50,000 bytes')
  }

  if (!response.body) {
    return new Uint8Array()
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > BIP70_MAX_MESSAGE_BYTES) {
      await reader.cancel().catch(() => {})
      throw new Bip70FetchError('tooLarge', false, 'Response exceeds 50,000 bytes')
    }
    chunks.push(value)
  }

  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

export class Bip70Service {
  private nextId = 1
  private openRequests = new Map<string, Bip70OpenRequestEntry>()
  private paidOrders = new Map<string, string>()

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly walletService: WalletService,
  ) {}

  private extractRequestUrl(uri: string): string | null {
    const noFrag = uri.trim().split('#')[0]
    const sepIdx = noFrag.search(/[?&]/)
    if (sepIdx === -1) return null
    const query = noFrag.slice(sepIdx + 1)
    let found: string | null = null
    for (const pair of query.split('&')) {
      const eq = pair.indexOf('=')
      if (eq === -1) continue
      const key = pair.slice(0, eq)
      if (key === 'r') {
        const rawVal = pair.slice(eq + 1)
        try {
          found = decodeURIComponent(rawVal)
        } catch {
          found = rawVal
        }
      }
    }
    return found && found.trim().length > 0 ? found.trim() : null
  }

  private async fetchRequestBytes(initialUrl: URL): Promise<{ raw: Uint8Array; servedBy: URL }> {
    let current = initialUrl
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), BIP70_FETCH_TIMEOUT_MS)

    try {
      for (let hops = 0; hops <= BIP70_MAX_REDIRECTS; hops++) {
        let response: Response
        try {
          response = await net.fetch(current.toString(), {
            method: 'GET',
            headers: { Accept: BIP70_REQUEST_MEDIA_TYPE },
            redirect: 'manual',
            signal: controller.signal,
          })
        } catch {
          throw new Bip70FetchError('fetchFailed', true, 'Could not reach merchant server')
        }

        if (response.status >= 300 && response.status < 400) {
          if (hops === BIP70_MAX_REDIRECTS) {
            throw new Bip70FetchError('fetchFailed', false, 'Too many redirects')
          }
          const location = response.headers.get('location')
          if (!location) {
            throw new Bip70FetchError('fetchFailed', false, 'Redirect missing Location header')
          }
          let resolved: URL
          try {
            resolved = new URL(location, current)
          } catch {
            throw new Bip70FetchError('fetchFailed', false, 'Invalid redirect URL')
          }
          const checked = checkBip70Url(resolved.toString())
          if (!checked) {
            throw new Bip70FetchError('insecureUrl', false, 'Redirect target must use HTTPS')
          }
          current = checked
          continue
        }

        if (!response.ok) {
          throw new Bip70FetchError('fetchFailed', false, `Merchant returned HTTP ${response.status}`)
        }

        const raw = await readBoundedBody(response, BIP70_REQUEST_MEDIA_TYPE)
        return { raw, servedBy: current }
      }
      throw new Bip70FetchError('fetchFailed', false, 'Too many redirects')
    } finally {
      clearTimeout(timer)
    }
  }

  private async postPayment(url: string, body: Uint8Array): Promise<Bip70AckResult> {
    const checked = checkBip70Url(url)
    if (!checked) {
      return { kind: 'notAcknowledged' }
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), BIP70_FETCH_TIMEOUT_MS)
    try {
      const response = await net.fetch(checked.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': BIP70_PAYMENT_MEDIA_TYPE,
          Accept: BIP70_ACK_MEDIA_TYPE,
        },
        body: Buffer.from(body),
        redirect: 'manual',
        signal: controller.signal,
      })
      if (!response.ok) {
        log.warn(`merchant ACK returned HTTP ${response.status}`)
        return { kind: 'notAcknowledged' }
      }
      const ackBytes = await readBoundedBody(response, BIP70_ACK_MEDIA_TYPE)
      return { kind: 'acknowledged', memo: parseBip70Ack(ackBytes) }
    } catch (err) {
      log.warn('merchant did not acknowledge payment:', err instanceof Error ? err.message : String(err))
      return { kind: 'notAcknowledged' }
    } finally {
      clearTimeout(timer)
    }
  }

  private storeOpenRequest(entry: Omit<Bip70OpenRequestEntry, 'id'>): Bip70Request {
    const id = `r${this.nextId++}`
    for (const [existingId, existing] of this.openRequests) {
      if (existing.orderKey === entry.orderKey) {
        this.openRequests.delete(existingId)
      }
    }
    while (this.openRequests.size >= BIP70_MAX_OPEN_REQUESTS) {
      const oldest = this.openRequests.keys().next().value
      if (oldest === undefined) break
      this.openRequests.delete(oldest)
    }
    this.openRequests.set(id, { ...entry, id })
    return {
      id,
      merchant: entry.verified.merchant,
      requestHost: entry.requestHost,
      memo: entry.verified.memo,
      outputs: entry.verified.outputs,
      totalDuffs: entry.verified.totalDuffs,
      expiresAt: entry.verified.expiresAt,
      hasPaymentUrl: entry.verified.paymentUrl !== null,
      paidTxid: this.paidOrders.get(entry.orderKey) ?? null,
    }
  }

  async openRequest(walletId: string, uri: string): Promise<Bip70OpenResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const parsed = parsePaymentUri(uri, wallet.network)
    if (parsed.kind !== 'paymentRequest') {
      return { kind: 'failed', reason: 'invalidLink', fallback: null }
    }

    const rRaw = this.extractRequestUrl(uri)
    if (!rRaw) {
      return { kind: 'failed', reason: 'invalidLink', fallback: null }
    }

    const checkedUrl = checkBip70Url(rRaw)
    if (!checkedUrl) {
      return { kind: 'failed', reason: 'insecureUrl', fallback: null }
    }

    const fallback: ParsedPaymentUri | null = parsed.fallback
    let fetched: { raw: Uint8Array; servedBy: URL }
    try {
      fetched = await this.fetchRequestBytes(checkedUrl)
    } catch (err) {
      log.info(`payment request fetch failed for ${redactPaymentUri(uri)}:`, err instanceof Error ? err.message : String(err))
      if (err instanceof Bip70FetchError) {
        return {
          kind: 'failed',
          reason: err.reason,
          detail: err.message,
          fallback: err.unanswered ? fallback : null,
        }
      }
      return { kind: 'failed', reason: 'fetchFailed', fallback }
    }

    const nowSecs = Math.floor(Date.now() / 1000)
    const verified = verifyBip70Request(fetched.raw, wallet.network, nowSecs)
    if (!verified.ok) {
      return {
        kind: 'failed',
        reason: verified.reason,
        expired: verified.expired,
        detail: verified.detail,
        fallback: null,
      }
    }

    const orderKey = computeBip70OrderKey({
      url: verified.request.paymentUrl ?? checkedUrl.toString(),
      merchantData: verified.request.merchantData,
      outputs: verified.request.outputs,
      network: wallet.network,
    })

    const request = this.storeOpenRequest({
      orderKey,
      walletId,
      network: wallet.network,
      requestHost: fetched.servedBy.hostname,
      verified: verified.request,
    })

    return { kind: 'ready', request }
  }

  async submitPayment(walletId: string, requestId: string, password: string): Promise<Bip70PaymentResult> {
    const entry = this.openRequests.get(requestId)
    if (!entry || entry.walletId !== walletId) {
      throw new Error('Payment request is no longer open; open it again')
    }
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (wallet.network !== entry.network) {
      throw new Error('Wallet network changed; reopen the payment request')
    }
    const nowSecs = Math.floor(Date.now() / 1000)
    if (entry.verified.expiresAt !== null && nowSecs >= entry.verified.expiresAt) {
      throw new Error('Payment request has expired')
    }
    if (this.paidOrders.has(entry.orderKey)) {
      throw new Error('This payment request has already been paid')
    }

    const recipients = entry.verified.outputs.map((o) => ({
      address: o.address,
      amountDuffs: o.amountDuffs,
    }))

    const { result, rawTx } = await this.walletService.sendTransactionWithRaw(walletId, recipients, password)
    this.paidOrders.set(entry.orderKey, result.txid)

    let ack: Bip70AckResult = { kind: 'noPaymentUrl' }
    if (entry.verified.paymentUrl) {
      let refundAddress: string | null = null
      try {
        refundAddress = await this.walletService.getReceiveAddress(walletId)
      } catch {
        refundAddress = null
      }
      const message = buildBip70PaymentMessage({
        merchantData: entry.verified.merchantData,
        transaction: rawTx,
        refundAddress,
        refundAmountDuffs: entry.verified.totalDuffs,
        network: wallet.network,
      })
      ack = await this.postPayment(entry.verified.paymentUrl, message)
    }

    return { ...result, ack }
  }
}
