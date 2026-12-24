import {
  WC_CONNECT_TIMEOUT_MS,
  WC_MAX_WS_MESSAGE_BYTES,
  WC_RPC_TIMEOUT_MS,
} from '../../constants/walletConnect'
import type {
  WalletConnectRelayAuthKey,
  WalletConnectRelaySubscriptionData,
} from '../../types/WalletConnect'
import { Logger } from '../../utils/logger'
import { parseJsonRpcMessage, rpcIdSeed, signRelayJwt, unixSeconds } from '../../utils/walletConnect'

const log = new Logger('walletconnect-relay')

interface PendingRpc {
  resolve: (value: unknown) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export interface WalletConnectRelayCallbacks {
  onSubscription: (data: WalletConnectRelaySubscriptionData) => void
  onClose: (reason?: string) => void
}

export class WalletConnectRelay {
  private ws: WebSocket | null = null
  private pending = new Map<number, PendingRpc>()
  private nextId = rpcIdSeed()
  private closed = false

  constructor(private readonly callbacks: WalletConnectRelayCallbacks) {}

  get isOpen(): boolean {
    return !this.closed && this.ws !== null && this.ws.readyState === WebSocket.OPEN
  }

  async connect(
    relayUrl: string,
    projectId: string,
    authKey: WalletConnectRelayAuthKey,
    nowSecs: number = unixSeconds(),
  ): Promise<void> {
    if (!projectId.trim()) {
      throw new Error('WalletConnect Project ID is not configured')
    }
    const jwt = signRelayJwt(authKey, relayUrl, nowSecs)
    const url = new URL(relayUrl)
    url.searchParams.set('auth', jwt)
    url.searchParams.set('projectId', projectId.trim())

    await new Promise<void>((resolve, reject) => {
      let settled = false
      const ws = new WebSocket(url.toString())
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        try { ws.close() } catch { /* ignore */ }
        reject(new Error('Relay connection timed out'))
      }, WC_CONNECT_TIMEOUT_MS)

      ws.addEventListener('open', () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.ws = ws
        resolve()
      })

      ws.addEventListener('error', () => {
        if (settled) {
          this.handleDisconnect('Relay WebSocket error')
          return
        }
        settled = true
        clearTimeout(timer)
        reject(new Error('Failed to connect to WalletConnect relay'))
      })

      ws.addEventListener('message', event => {
        const raw = typeof event.data === 'string' ? event.data : ''
        if (!raw) return
        if (Buffer.byteLength(raw, 'utf8') > WC_MAX_WS_MESSAGE_BYTES) {
          log.warn('Dropping oversized relay frame')
          this.close('Oversized relay frame')
          return
        }
        this.handleFrame(raw)
      })

      ws.addEventListener('close', () => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          reject(new Error('Relay closed during handshake'))
          return
        }
        this.handleDisconnect('Relay connection closed')
      })
    })
  }

  private handleFrame(raw: string): void {
    let parsed: Record<string, unknown> | null = null
    try {
      const value = JSON.parse(raw)
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        parsed = value as Record<string, unknown>
      }
    } catch {
      return
    }
    if (!parsed) return

    if (parsed.method === 'irn_subscription' && parsed.params && typeof parsed.params === 'object') {
      const ackId = parsed.id
      const params = parsed.params as { data?: Partial<WalletConnectRelaySubscriptionData> }
      const data = params.data
      if (data && typeof data.topic === 'string' && typeof data.message === 'string') {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && (typeof ackId === 'number' || typeof ackId === 'string')) {
          this.ws.send(JSON.stringify({ id: ackId, jsonrpc: '2.0', result: true }))
        }
        this.callbacks.onSubscription({
          topic: data.topic,
          message: data.message,
          publishedAt: typeof data.publishedAt === 'number' ? data.publishedAt : unixSeconds(),
          tag: typeof data.tag === 'number' ? data.tag : 0,
        })
      }
      return
    }

    const msg = parseJsonRpcMessage(raw)
    if (!msg) return
    if (msg.kind === 'result' || msg.kind === 'error') {
      const waiter = this.pending.get(msg.id)
      if (!waiter) return
      this.pending.delete(msg.id)
      clearTimeout(waiter.timer)
      if (msg.kind === 'result') {
        waiter.resolve(msg.result)
      } else {
        waiter.reject(new Error(`Relay error ${msg.error.code}: ${msg.error.message}`))
      }
    }
  }

  private handleDisconnect(reason: string): void {
    if (this.closed) return
    this.closed = true
    this.ws = null
    for (const [id, waiter] of this.pending) {
      clearTimeout(waiter.timer)
      waiter.reject(new Error(reason))
      this.pending.delete(id)
    }
    this.callbacks.onClose(reason)
  }

  private rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Not connected to WalletConnect relay'))
    }
    const id = this.nextId++
    const payload = JSON.stringify({ id, jsonrpc: '2.0', method, params })
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Relay ${method} timed out`))
      }, WC_RPC_TIMEOUT_MS)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.ws?.send(payload)
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }

  async subscribe(topic: string): Promise<string> {
    const result = await this.rpc('irn_subscribe', { topic })
    if (typeof result !== 'string') {
      throw new Error('irn_subscribe did not return a subscription id')
    }
    return result
  }

  async unsubscribe(topic: string, subscriptionId: string): Promise<void> {
    await this.rpc('irn_unsubscribe', { topic, id: subscriptionId })
  }

  async publish(topic: string, message: string, ttl: number, tag: number, prompt = false): Promise<void> {
    await this.rpc('irn_publish', { topic, message, ttl, tag, prompt })
  }

  close(reason = 'Closed by wallet'): void {
    const ws = this.ws
    this.handleDisconnect(reason)
    if (ws) {
      try { ws.close() } catch { /* ignore */ }
    }
  }
}
