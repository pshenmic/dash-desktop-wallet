import { randomUUID } from 'node:crypto'
import type { Peer, SimplifiedMNListEntry } from 'dash-core-p2p'
import type { PoolService } from '../net/PoolService'
import type {
  P2PCoinJoinPoolMessage,
  P2PCoinJoinPoolState,
  P2PCoinJoinRunnerStatus,
  P2PCoinJoinSessionSnapshot,
  P2PCoinJoinSignRequest,
  P2PCoinJoinStartConfig,
} from '../types/coinjoin'
import { wireToDisplayHex } from '../utils/byteOrder'
import { Logger } from '../../src/utils/logger'
import { verifyOperatorBasicSignature } from './bls'
import {
  COINJOIN_QUEUE_TIMEOUT_SECS,
  decodeDsc,
  decodeDsf,
  decodeDsq,
  decodeDssu,
  denominationBitToDuffs,
  dsqSignatureHash,
  encodeDss,
  encodeSendDsq,
  isDsqTimeOutOfBounds,
  RawCoinJoinMessage,
} from './messages'

const log = new Logger('coinjoin')

interface RunnerDeps {
  pool: () => PoolService | null
  masternodes: () => SimplifiedMNListEntry[]
  emitStatus: (status: P2PCoinJoinRunnerStatus) => void
  emitSignRequest: (request: P2PCoinJoinSignRequest) => void
  emitComplete: (walletId: string, sessionId: number, message: P2PCoinJoinPoolMessage) => void
}

interface TrackedSession {
  sessionId: number
  proTxHash: string
  service: string | null
  denominationDuffs: bigint | null
  state: P2PCoinJoinPoolState
  entries: number
  round: number
  lastMessage: P2PCoinJoinPoolMessage | null
  updatedAt: number
  peer: Peer | null
}

interface TrackedQueue {
  proTxHash: string
  denomBit: number
  denominationDuffs: bigint | null
  ready: boolean
  seenAtSecs: bigint
}

// Manages CoinJoin queue tracking and live sessions on top of the lock pool
// without touching SQLite or caching any wallet seed.
export class CoinJoinRunner {
  private active = false
  private config: P2PCoinJoinStartConfig | null = null
  private queues = new Map<string, TrackedQueue>()
  private sessions = new Map<number, TrackedSession>()
  private pendingSignRequests = new Map<string, { sessionId: number; peer: Peer }>()
  private lastError: string | null = null
  private pruneTimer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly deps: RunnerDeps) {}

  resetPool(): void {
    this.queues.clear()
    this.pendingSignRequests.clear()
    for (const session of this.sessions.values()) {
      session.peer = null
    }
    if (this.active) this.broadcastSendDsq(true)
    this.publishStatus()
  }

  start(config: P2PCoinJoinStartConfig): void {
    this.config = config
    this.active = true
    this.lastError = null
    this.startPruneTimer()
    this.broadcastSendDsq(true)
    log.info(`started mixing runner for wallet=${config.walletId} (rounds=${config.targetRounds}, multi=${config.multiSession})`)
    this.publishStatus()
  }

  stop(walletId?: string): void {
    if (walletId != null && this.config?.walletId !== walletId) return
    if (this.active) this.broadcastSendDsq(false)
    this.active = false
    this.pendingSignRequests.clear()
    this.sessions.clear()
    this.stopPruneTimer()
    log.info(`stopped mixing runner for wallet=${this.config?.walletId ?? 'none'}`)
    this.publishStatus()
  }

  getStatus(): P2PCoinJoinRunnerStatus {
    const sessions: P2PCoinJoinSessionSnapshot[] = [...this.sessions.values()].map(s => ({
      sessionId: s.sessionId,
      proTxHash: s.proTxHash,
      service: s.service,
      denominationDuffs: s.denominationDuffs,
      state: s.state,
      entries: s.entries,
      round: s.round,
      lastMessage: s.lastMessage,
      updatedAt: s.updatedAt,
    }))
    const submitted = [...new Set(
      sessions
        .map(s => s.denominationDuffs)
        .filter((d): d is bigint => d !== null),
    )]
    return {
      walletId: this.config?.walletId ?? null,
      active: this.active,
      queueSize: this.queues.size,
      submittedDenominations: submitted,
      sessions,
      lastError: this.lastError,
    }
  }

  submitSignedInputs(requestId: string, signedInputs: Uint8Array[]): void {
    const pending = this.pendingSignRequests.get(requestId)
    if (!pending) return
    this.pendingSignRequests.delete(requestId)
    const pool = this.deps.pool()
    if (!pool || !pool.readyPeers.has(pending.peer)) return
    const payload = encodeDss(signedInputs)
    pending.peer.sendMessage(new RawCoinJoinMessage('dss', payload, { network: pool.pool.network }))
  }

  onPeerReady = (peer: Peer): void => {
    if (!this.active) return
    const pool = this.deps.pool()
    if (!pool) return
    peer.sendMessage(new RawCoinJoinMessage('senddsq', encodeSendDsq(true), { network: pool.pool.network }))
  }

  onDsq = (_peer: Peer, message: RawCoinJoinMessage): void => {
    let queue
    try {
      queue = decodeDsq(message.payloadBytes)
    } catch (err) {
      log.debug('ignoring malformed dsq:', err)
      return
    }
    const nowSecs = BigInt(Math.floor(Date.now() / 1000))
    if (isDsqTimeOutOfBounds(queue.time, nowSecs)) return

    const proTxHash = wireToDisplayHex(queue.proTxHash)
    const mn = this.findMasternode(proTxHash)
    if (!mn || !mn.pubKeyOperator) return
    const pubKeyBytes = typeof mn.pubKeyOperator === 'string'
      ? Uint8Array.from(Buffer.from(mn.pubKeyOperator, 'hex'))
      : mn.pubKeyOperator
    if (!verifyOperatorBasicSignature(pubKeyBytes, queue.signature, dsqSignatureHash(queue))) {
      log.debug(`rejecting dsq with invalid BLS signature from ${proTxHash}`)
      return
    }

    const denomDuffs = denominationBitToDuffs(queue.denom)
    this.queues.set(`${proTxHash}:${queue.denom}`, {
      proTxHash,
      denomBit: queue.denom,
      denominationDuffs: denomDuffs,
      ready: queue.ready,
      seenAtSecs: nowSecs,
    })
    if (this.active) this.publishStatus()
  }

  onDssu = (peer: Peer, message: RawCoinJoinMessage): void => {
    let update
    try {
      update = decodeDssu(message.payloadBytes)
    } catch (err) {
      log.debug('ignoring malformed dssu:', err)
      return
    }
    const existing = this.sessions.get(update.sessionId)
    const session: TrackedSession = existing ?? {
      sessionId: update.sessionId,
      proTxHash: '',
      service: `${peer.host}:${peer.port}`,
      denominationDuffs: null,
      state: update.state,
      entries: 0,
      round: 0,
      lastMessage: update.message,
      updatedAt: Date.now(),
      peer,
    }
    session.state = update.state
    session.lastMessage = update.message
    session.updatedAt = Date.now()
    session.peer = peer
    if (update.message === 'entries_added') session.entries += 1
    this.sessions.set(update.sessionId, session)
    this.publishStatus()
  }

  onDsf = (peer: Peer, message: RawCoinJoinMessage): void => {
    if (!this.active || !this.config) return
    let finalTx
    try {
      finalTx = decodeDsf(message.payloadBytes)
    } catch (err) {
      log.debug('ignoring malformed dsf:', err)
      return
    }
    const session = this.sessions.get(finalTx.sessionId)
    if (session) {
      session.state = 'signing'
      session.updatedAt = Date.now()
      session.peer = peer
    }
    const requestId = randomUUID()
    this.pendingSignRequests.set(requestId, { sessionId: finalTx.sessionId, peer })
    this.deps.emitSignRequest({
      requestId,
      walletId: this.config.walletId,
      sessionId: finalTx.sessionId,
      proTxHash: session?.proTxHash ?? '',
      txBytes: finalTx.txBytes,
    })
    this.publishStatus()
  }

  onDsc = (_peer: Peer, message: RawCoinJoinMessage): void => {
    let complete
    try {
      complete = decodeDsc(message.payloadBytes)
    } catch (err) {
      log.debug('ignoring malformed dsc:', err)
      return
    }
    const session = this.sessions.get(complete.sessionId)
    if (session) {
      session.state = complete.message === 'success' ? 'idle' : 'error'
      session.lastMessage = complete.message
      session.updatedAt = Date.now()
      this.sessions.delete(complete.sessionId)
    }
    if (this.config) {
      this.deps.emitComplete(this.config.walletId, complete.sessionId, complete.message)
    }
    this.publishStatus()
  }

  private findMasternode(proTxHash: string): SimplifiedMNListEntry | undefined {
    const target = proTxHash.toLowerCase()
    return this.deps.masternodes().find(entry => {
      const hash = typeof entry.proRegTxHash === 'string'
        ? entry.proRegTxHash.toLowerCase()
        : wireToDisplayHex(entry.proRegTxHash)
      return hash === target
    })
  }

  private broadcastSendDsq(enabled: boolean): void {
    const pool = this.deps.pool()
    if (!pool) return
    const msg = new RawCoinJoinMessage('senddsq', encodeSendDsq(enabled), { network: pool.pool.network })
    for (const peer of pool.readyPeers) {
      try {
        peer.sendMessage(msg)
      } catch {
        // peer may have disconnected mid-loop
      }
    }
  }

  private pruneExpiredQueues(): void {
    const nowSecs = BigInt(Math.floor(Date.now() / 1000))
    let removed = 0
    for (const [key, q] of this.queues) {
      if (nowSecs - q.seenAtSecs > BigInt(COINJOIN_QUEUE_TIMEOUT_SECS * 2)) {
        this.queues.delete(key)
        removed += 1
      }
    }
    if (removed > 0 && this.active) this.publishStatus()
  }

  private startPruneTimer(): void {
    if (this.pruneTimer) return
    this.pruneTimer = setInterval(() => this.pruneExpiredQueues(), 15_000)
    this.pruneTimer.unref?.()
  }

  private stopPruneTimer(): void {
    if (!this.pruneTimer) return
    clearInterval(this.pruneTimer)
    this.pruneTimer = null
  }

  private publishStatus(): void {
    this.deps.emitStatus(this.getStatus())
  }
}
