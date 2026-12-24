import { randomUUID } from 'node:crypto'
import { safeStorage } from 'electron'
import {
  WC_APP_CONNECT_MIN_REMAINING_SECS,
  WC_DEFAULT_RELAY_URL,
  WC_DEFAULT_SESSION_EXPIRY_SECS,
  WC_ERR_EXPIRED,
  WC_ERR_UNSUPPORTED_CHAINS,
  WC_ERR_UNSUPPORTED_METHODS,
  WC_ERR_USER_DISCONNECTED,
  WC_ERR_USER_REJECTED,
  WC_MAX_PAIRINGS,
  WC_MAX_PROPOSALS,
  WC_MAX_REQUESTS,
  WC_MAX_SEEN_IDS_PER_TOPIC,
  WC_MAX_SESSIONS,
  WC_METHOD_APP_CONNECT,
  WC_METHOD_GET_IDENTITIES,
  WC_PROJECT_ID_ENV,
  WC_TAG_PAIRING_DELETE_RESP,
  WC_TAG_PAIRING_PING_RESP,
  WC_TAG_SESSION_DELETE,
  WC_TAG_SESSION_DELETE_RESP,
  WC_TAG_SESSION_PING_RESP,
  WC_TAG_SESSION_PROPOSE_AUTO_REJECT,
  WC_TAG_SESSION_PROPOSE_REJECT,
  WC_TAG_SESSION_PROPOSE_RESP,
  WC_TAG_SESSION_REQUEST_RESP,
  WC_TAG_SESSION_SETTLE,
  WC_TTL_PAIRING_DELETE,
  WC_TTL_PAIRING_PING,
  WC_TTL_PROPOSE,
  WC_TTL_REQUEST,
  WC_TTL_SESSION_DELETE,
  WC_TTL_SESSION_PING,
  WC_TTL_SETTLE,
  WC_WALLET_METADATA,
} from '../../constants/walletConnect'
import { DashPayCache } from '../../database/DashPayCache'
import { IdentityDAO } from '../../database/IdentityDAO'
import { WalletConnectDAO } from '../../database/WalletConnectDAO'
import { WalletDAO } from '../../database/WalletDAO'
import type { Preferences } from '../../preferences'
import type { Network } from '../../types/Network'
import type {
  WalletConnectAppConnectResult,
  WalletConnectApprovedNamespace,
  WalletConnectConfigSource,
  WalletConnectConfigUpdate,
  WalletConnectGetIdentitiesResult,
  WalletConnectMetadata,
  WalletConnectNamespaceProposal,
  WalletConnectPairResult,
  WalletConnectPendingRequest,
  WalletConnectProposal,
  WalletConnectRelayAuthKey,
  WalletConnectRelaySubscriptionData,
  WalletConnectRespondParams,
  WalletConnectSession,
  WalletConnectSessionSecret,
  WalletConnectStatus,
} from '../../types/WalletConnect'
import { Logger } from '../../utils/logger'
import { requireWallet } from '../../utils/requireWallet'
import {
  boundMetadata,
  buildApprovedNamespaces,
  decodeHex32,
  decryptType0,
  deriveSymKey,
  encodeHex,
  encryptType0,
  generateRelayAuthKey,
  generateX25519KeyPair,
  isRequestExpired,
  maskProjectId,
  parseJsonRpcMessage,
  parsePairingUri,
  rpcIdSeed,
  topicFromSymKey,
  unixSeconds,
  validateProposal,
  validateSessionRequest,
} from '../../utils/walletConnect'
import { DashPaySocialService } from './DashPaySocialService'
import { WalletConnectRelay } from './WalletConnectRelay'

const log = new Logger('walletconnect')

interface ActivePairing {
  topic: string
  walletId: string
  network: Network
  symKey: Uint8Array
  expiry: number
  subId?: string
}

interface ActiveSession {
  summary: WalletConnectSession
  symKey: Uint8Array
  peerPublicKeyHex: string
  selfPublicKeyHex: string
  namespaces: Record<string, WalletConnectApprovedNamespace>
  subId?: string
}

interface StoredProposal {
  proposal: WalletConnectProposal
  walletId: string
  network: Network
}

interface StoredRequest {
  request: WalletConnectPendingRequest
  symKey: Uint8Array
}

export class WalletConnectService {
  private relay: WalletConnectRelay | null = null
  private authKey: WalletConnectRelayAuthKey = generateRelayAuthKey()
  private pairings = new Map<string, ActivePairing>()
  private sessions = new Map<string, ActiveSession>()
  private proposals = new Map<string, StoredProposal>()
  private requests = new Map<string, StoredRequest>()
  private seenIds = new Map<string, number[]>()
  private nextRpcId = rpcIdSeed()
  private lastError: string | null = null
  private activeWalletId: string | null = null
  private activeNetwork: Network | null = null

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly identityDAO: IdentityDAO,
    private readonly dashPayCache: DashPayCache,
    private readonly walletConnectDAO: WalletConnectDAO,
    private readonly dashPaySocialService: DashPaySocialService,
    private readonly preferences: Preferences,
  ) {}

  private resolveProjectId(): { id: string | null; source: WalletConnectConfigSource } {
    const fromPref = this.preferences.walletConnect.projectId?.trim()
    if (fromPref) return { id: fromPref, source: 'preference' }
    const fromEnv = process.env[WC_PROJECT_ID_ENV]?.trim()
    if (fromEnv) return { id: fromEnv, source: 'env' }
    return { id: null, source: 'none' }
  }

  private get isEnabled(): boolean {
    return this.preferences.walletConnect.enabled
  }

  private sealBlob(secret: WalletConnectSessionSecret): string {
    const json = JSON.stringify(secret)
    if (safeStorage.isEncryptionAvailable()) {
      return `ss:${safeStorage.encryptString(json).toString('base64')}`
    }
    return `b64:${Buffer.from(json, 'utf8').toString('base64')}`
  }

  private unsealBlob(blob: string): WalletConnectSessionSecret | null {
    try {
      let json = blob
      if (blob.startsWith('ss:')) {
        json = safeStorage.decryptString(Buffer.from(blob.slice(3), 'base64'))
      } else if (blob.startsWith('b64:')) {
        json = Buffer.from(blob.slice(4), 'base64').toString('utf8')
      }
      const parsed = JSON.parse(json) as Partial<WalletConnectSessionSecret>
      if (
        typeof parsed.symKeyHex !== 'string' ||
        typeof parsed.peerPublicKeyHex !== 'string' ||
        typeof parsed.selfPublicKeyHex !== 'string' ||
        typeof parsed.namespaces !== 'object' ||
        parsed.namespaces === null
      ) {
        return null
      }
      return parsed as WalletConnectSessionSecret
    } catch (err) {
      log.warn('Failed to decrypt stored WalletConnect session blob:', err)
      return null
    }
  }

  private requestKey(topic: string, id: number): string {
    return `${topic}:${id}`
  }

  private recordSeenId(topic: string, id: number): boolean {
    const list = this.seenIds.get(topic) ?? []
    if (list.includes(id)) return false
    if (list.length >= WC_MAX_SEEN_IDS_PER_TOPIC) list.shift()
    list.push(id)
    this.seenIds.set(topic, list)
    return true
  }

  private pruneExpired(): void {
    const now = unixSeconds()
    for (const [topic, pairing] of this.pairings) {
      if (pairing.expiry <= now) this.pairings.delete(topic)
    }
    for (const [handle, entry] of this.proposals) {
      if (entry.proposal.expiryTimestamp <= now) this.proposals.delete(handle)
    }
    for (const [key, entry] of this.requests) {
      if (entry.request.expiresAt <= now) {
        this.requests.delete(key)
        void this.sendJsonRpcError(
          entry.request.topic,
          entry.symKey,
          entry.request.id,
          WC_ERR_EXPIRED,
          'Request expired',
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        )
      }
    }
    for (const [topic, session] of this.sessions) {
      if (session.summary.expiry <= now) {
        this.sessions.delete(topic)
        void this.walletConnectDAO.delete(session.summary.walletId, topic).catch(() => {})
      }
    }
  }

  private async ensureRelay(): Promise<WalletConnectRelay> {
    if (!this.isEnabled) {
      throw new Error('WalletConnect is disabled')
    }
    const { id: projectId } = this.resolveProjectId()
    if (!projectId) {
      throw new Error('WalletConnect Project ID is not configured')
    }
    if (this.relay?.isOpen) return this.relay

    const relay = new WalletConnectRelay({
      onSubscription: data => {
        void this.handleSubscriptionData(data)
      },
      onClose: reason => {
        if (this.relay === relay) {
          this.relay = null
          if (reason && this.isEnabled) this.lastError = reason
        }
      },
    })

    try {
      await relay.connect(WC_DEFAULT_RELAY_URL, projectId, this.authKey)
      this.relay = relay
      this.lastError = null
      for (const session of this.sessions.values()) {
        session.subId = await relay.subscribe(session.summary.topic).catch(() => undefined)
      }
      for (const pairing of this.pairings.values()) {
        pairing.subId = await relay.subscribe(pairing.topic).catch(() => undefined)
      }
      return relay
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err)
      throw err
    }
  }

  private async loadSessionsForWallet(walletId: string): Promise<void> {
    const now = unixSeconds()
    await this.walletConnectDAO.deleteExpired(now).catch(() => {})
    const rows = await this.walletConnectDAO.listRowsByWallet(walletId)
    for (const row of rows) {
      if (this.sessions.has(row.topic)) continue
      const secret = this.unsealBlob(row.encrypted_session_blob)
      if (!secret) continue
      const symKey = decodeHex32(secret.symKeyHex)
      this.sessions.set(row.topic, {
        summary: {
          walletId: row.wallet_id,
          topic: row.topic,
          peerName: row.peer_name,
          peerUrl: row.peer_url,
          peerDescription: row.peer_description,
          peerIcon: row.peer_icon,
          chains: JSON.parse(row.chains_json) as string[],
          methods: JSON.parse(row.methods_json) as string[],
          expiry: row.expiry,
          createdAt: row.created_at,
        },
        symKey,
        peerPublicKeyHex: secret.peerPublicKeyHex,
        selfPublicKeyHex: secret.selfPublicKeyHex,
        namespaces: secret.namespaces,
      })
    }
  }

  async getStatus(walletId?: string | null): Promise<WalletConnectStatus> {
    this.pruneExpired()
    const { id: projectId, source } = this.resolveProjectId()
    const resolvedWallet = walletId
      ? await this.walletDAO.getWalletById(walletId)
      : await this.walletDAO.getSelectedWallet()
    const targetWalletId = resolvedWallet?.walletId ?? null
    const network = resolvedWallet?.network ?? this.activeNetwork

    if (targetWalletId) {
      await this.loadSessionsForWallet(targetWalletId).catch(() => {})
    }

    const sessionCount = targetWalletId
      ? (await this.walletConnectDAO.listByWallet(targetWalletId)).length
      : 0

    const pendingProposals = [...this.proposals.values()]
      .filter(entry => !targetWalletId || entry.walletId === targetWalletId)
      .map(entry => entry.proposal)

    const pendingRequests = [...this.requests.values()]
      .filter(entry => !targetWalletId || entry.request.walletId === targetWalletId)
      .map(entry => entry.request)

    return {
      supported: true,
      enabled: this.isEnabled,
      configured: projectId !== null,
      connected: this.relay?.isOpen === true,
      projectIdSource: source,
      hasProjectId: projectId !== null,
      projectIdPreview: maskProjectId(projectId),
      relayUrl: WC_DEFAULT_RELAY_URL,
      activeNetwork: network,
      sessionCount,
      pendingProposals,
      pendingRequests,
      lastError: this.lastError,
    }
  }

  async setConfig(update: WalletConnectConfigUpdate): Promise<WalletConnectStatus> {
    const nextEnabled = update.enabled !== undefined ? update.enabled : this.preferences.walletConnect.enabled
    const nextProjectId = update.projectId !== undefined
      ? (update.projectId?.trim() || null)
      : this.preferences.walletConnect.projectId

    this.preferences.walletConnect.enabled = nextEnabled
    this.preferences.walletConnect.projectId = nextProjectId
    await this.preferences.update()
    this.lastError = null

    if (!nextEnabled) {
      await this.teardown('WalletConnect disabled')
    }
    return this.getStatus(this.activeWalletId)
  }

  async pairUri(walletId: string, rawUri: string): Promise<WalletConnectPairResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (!this.isEnabled) {
      throw new Error('Enable WalletConnect before pairing')
    }
    const { id: projectId } = this.resolveProjectId()
    if (!projectId) {
      throw new Error('Configure a Reown Project ID before pairing')
    }

    const parsed = parsePairingUri(rawUri, unixSeconds())
    if (this.pairings.size >= WC_MAX_PAIRINGS && !this.pairings.has(parsed.topic)) {
      throw new Error('Too many active pairings')
    }

    this.activeWalletId = wallet.walletId
    this.activeNetwork = wallet.network
    await this.loadSessionsForWallet(wallet.walletId)

    const relay = await this.ensureRelay()
    const subId = await relay.subscribe(parsed.topic)

    this.pairings.set(parsed.topic, {
      topic: parsed.topic,
      walletId: wallet.walletId,
      network: wallet.network,
      symKey: parsed.symKey,
      expiry: parsed.expiryTimestamp ?? (unixSeconds() + WC_DEFAULT_SESSION_EXPIRY_SECS),
      subId,
    })

    log.info(`Subscribed to WalletConnect pairing topic ${parsed.topic}`)
    return { topic: parsed.topic, proposal: null }
  }

  async getSessions(walletId: string): Promise<WalletConnectSession[]> {
    await requireWallet(this.walletDAO, walletId)
    this.pruneExpired()
    return this.walletConnectDAO.listByWallet(walletId)
  }

  async getPendingRequests(walletId: string): Promise<WalletConnectPendingRequest[]> {
    await requireWallet(this.walletDAO, walletId)
    this.pruneExpired()
    return [...this.requests.values()]
      .filter(entry => entry.request.walletId === walletId)
      .map(entry => entry.request)
  }

  async approveProposal(
    walletId: string,
    handle: string,
    selectedIdentityIds?: string[],
  ): Promise<WalletConnectSession> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const stored = this.proposals.get(handle)
    if (!stored || stored.walletId !== wallet.walletId) {
      throw new Error('Proposal not found or expired')
    }
    this.proposals.delete(handle)

    const validation = validateProposal(stored.proposal, wallet.network, unixSeconds())
    if (!validation.ok) {
      await this.rejectProposalInternal(stored, validation.code, validation.message, WC_TAG_SESSION_PROPOSE_AUTO_REJECT)
      throw new Error(validation.message)
    }

    const pairing = this.pairings.get(stored.proposal.pairingTopic)
    if (!pairing) {
      throw new Error('Pairing no longer active')
    }
    if (this.sessions.size >= WC_MAX_SESSIONS) {
      throw new Error('Maximum number of WalletConnect sessions reached')
    }

    const identities = await this.identityDAO.getIdentitiesByWalletId(wallet.walletId)
    const availableIds = identities.map(row => row.identifier)
    const chosenIds = selectedIdentityIds && selectedIdentityIds.length > 0
      ? selectedIdentityIds.filter(id => availableIds.includes(id))
      : availableIds

    const namespaces = buildApprovedNamespaces(validation.plan, chosenIds, [])
    const responderKeyPair = generateX25519KeyPair()
    const proposerPub = decodeHex32(stored.proposal.proposer.publicKey)
    const sessionSymKey = deriveSymKey(responderKeyPair.secretKey, proposerPub)
    const sessionTopic = topicFromSymKey(sessionSymKey)
    const now = unixSeconds()
    const expiry = now + WC_DEFAULT_SESSION_EXPIRY_SECS

    const relay = await this.ensureRelay()
    const proposeReply = {
      id: stored.proposal.id,
      jsonrpc: '2.0',
      result: {
        relay: { protocol: 'irn' },
        responderPublicKey: encodeHex(responderKeyPair.publicKey),
      },
    }
    await relay.publish(
      pairing.topic,
      encryptType0(pairing.symKey, JSON.stringify(proposeReply)),
      WC_TTL_PROPOSE,
      WC_TAG_SESSION_PROPOSE_RESP,
      false,
    )

    const subId = await relay.subscribe(sessionTopic)

    const settleRequest = {
      id: this.nextRpcId++,
      jsonrpc: '2.0',
      method: 'wc_sessionSettle',
      params: {
        relay: { protocol: 'irn' },
        controller: {
          publicKey: encodeHex(responderKeyPair.publicKey),
          metadata: { ...WC_WALLET_METADATA, icons: [...WC_WALLET_METADATA.icons] },
        },
        namespaces,
        expiry,
      },
    }
    await relay.publish(
      sessionTopic,
      encryptType0(sessionSymKey, JSON.stringify(settleRequest)),
      WC_TTL_SETTLE,
      WC_TAG_SESSION_SETTLE,
      false,
    )

    const peer = boundMetadata(stored.proposal.proposer.metadata)
    const chains = [...new Set(Object.values(namespaces).flatMap(ns => ns.chains ?? []))]
    const methods = [...new Set(Object.values(namespaces).flatMap(ns => ns.methods))]
    const secret: WalletConnectSessionSecret = {
      symKeyHex: encodeHex(sessionSymKey),
      peerPublicKeyHex: stored.proposal.proposer.publicKey,
      selfPublicKeyHex: encodeHex(responderKeyPair.publicKey),
      namespaces,
    }

    await this.walletConnectDAO.upsert({
      wallet_id: wallet.walletId,
      topic: sessionTopic,
      peer_name: peer.name,
      peer_url: peer.url,
      peer_description: peer.description,
      peer_icon: peer.icons[0] ?? null,
      chains_json: JSON.stringify(chains),
      methods_json: JSON.stringify(methods),
      encrypted_session_blob: this.sealBlob(secret),
      expiry,
      created_at: now,
    })

    const summary: WalletConnectSession = {
      walletId: wallet.walletId,
      topic: sessionTopic,
      peerName: peer.name,
      peerUrl: peer.url,
      peerDescription: peer.description,
      peerIcon: peer.icons[0] ?? null,
      chains,
      methods,
      expiry,
      createdAt: now,
    }

    this.sessions.set(sessionTopic, {
      summary,
      symKey: sessionSymKey,
      peerPublicKeyHex: secret.peerPublicKeyHex,
      selfPublicKeyHex: secret.selfPublicKeyHex,
      namespaces,
      subId,
    })

    log.info(`Settled WalletConnect session ${sessionTopic} for ${peer.name}`)
    return summary
  }

  async rejectProposal(handle: string): Promise<void> {
    const stored = this.proposals.get(handle)
    if (!stored) return
    this.proposals.delete(handle)
    await this.rejectProposalInternal(stored, WC_ERR_USER_REJECTED, 'User rejected', WC_TAG_SESSION_PROPOSE_REJECT)
  }

  private async rejectProposalInternal(
    stored: StoredProposal,
    code: number,
    message: string,
    tag: number,
  ): Promise<void> {
    const pairing = this.pairings.get(stored.proposal.pairingTopic)
    if (!pairing || !this.relay?.isOpen) return
    await this.sendJsonRpcError(
      pairing.topic,
      pairing.symKey,
      stored.proposal.id,
      code,
      message,
      tag,
      WC_TTL_PROPOSE,
    )
  }

  async disconnectSession(walletId: string, topic: string): Promise<void> {
    await requireWallet(this.walletDAO, walletId)
    const active = this.sessions.get(topic)
    if (active && this.relay?.isOpen) {
      await this.sendSessionDelete(topic, active.symKey, active.subId).catch(() => {})
    }
    this.sessions.delete(topic)
    this.dropRequestsForTopic(topic)
    await this.walletConnectDAO.delete(walletId, topic)
  }

  async respondRequest(walletId: string, params: WalletConnectRespondParams): Promise<void> {
    await requireWallet(this.walletDAO, walletId)
    const key = this.requestKey(params.topic, params.id)
    const stored = this.requests.get(key)
    if (!stored || stored.request.walletId !== walletId) {
      throw new Error('Request not found or expired')
    }

    if (isRequestExpired(stored.request.expiresAt, unixSeconds(), 0)) {
      this.requests.delete(key)
      await this.sendJsonRpcError(
        stored.request.topic,
        stored.symKey,
        stored.request.id,
        WC_ERR_EXPIRED,
        'Request expired',
        WC_TAG_SESSION_REQUEST_RESP,
        WC_TTL_REQUEST,
      )
      throw new Error('Request expired')
    }

    if (!params.approved) {
      this.requests.delete(key)
      await this.sendJsonRpcError(
        stored.request.topic,
        stored.symKey,
        stored.request.id,
        WC_ERR_USER_REJECTED,
        'User rejected',
        WC_TAG_SESSION_REQUEST_RESP,
        WC_TTL_REQUEST,
      )
      return
    }

    if (stored.request.method === WC_METHOD_APP_CONNECT) {
      if (!stored.request.appConnectUri) {
        this.requests.delete(key)
        await this.sendJsonRpcError(
          stored.request.topic,
          stored.symKey,
          stored.request.id,
          WC_ERR_USER_REJECTED,
          'Missing App Connect URI',
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        )
        throw new Error('Missing App Connect URI')
      }
      if (!params.identityId || !params.password) {
        throw new Error('Identity and password are required to approve App Connect')
      }
      const approval = await this.dashPaySocialService.approveAppConnect(
        walletId,
        params.identityId,
        stored.request.appConnectUri,
        params.password,
      )
      const result: WalletConnectAppConnectResult = {
        status: 'ok',
        identity: approval.grant.identityId,
        keysAdded: approval.grant.keyIds,
      }
      this.requests.delete(key)
      await this.sendJsonRpcResult(
        stored.request.topic,
        stored.symKey,
        stored.request.id,
        result,
        WC_TAG_SESSION_REQUEST_RESP,
        WC_TTL_REQUEST,
      )
      return
    }

    if (stored.request.method === WC_METHOD_GET_IDENTITIES) {
      const result = await this.buildIdentitiesResult(walletId)
      this.requests.delete(key)
      await this.sendJsonRpcResult(
        stored.request.topic,
        stored.symKey,
        stored.request.id,
        result,
        WC_TAG_SESSION_REQUEST_RESP,
        WC_TTL_REQUEST,
      )
      return
    }

    this.requests.delete(key)
    await this.sendJsonRpcError(
      stored.request.topic,
      stored.symKey,
      stored.request.id,
      WC_ERR_UNSUPPORTED_METHODS,
      `Method not supported: ${stored.request.method}`,
      WC_TAG_SESSION_REQUEST_RESP,
      WC_TTL_REQUEST,
    )
  }

  async handleWalletSwitch(nextWalletId: string): Promise<void> {
    if (this.activeWalletId === nextWalletId) return
    await this.teardown('Wallet switched')
    const wallet = await this.walletDAO.getWalletById(nextWalletId)
    this.activeWalletId = wallet?.walletId ?? null
    this.activeNetwork = wallet?.network ?? null
  }

  async handleWalletLock(walletId?: string | null): Promise<void> {
    if (walletId && this.activeWalletId && walletId !== this.activeWalletId) return
    await this.teardown('Wallet locked')
  }

  async handleWalletDelete(walletId: string): Promise<void> {
    for (const [topic, session] of this.sessions) {
      if (session.summary.walletId !== walletId) continue
      if (this.relay?.isOpen) {
        await this.sendSessionDelete(topic, session.symKey, session.subId).catch(() => {})
      }
      this.sessions.delete(topic)
      this.dropRequestsForTopic(topic)
    }
    for (const [topic, pairing] of this.pairings) {
      if (pairing.walletId === walletId) this.pairings.delete(topic)
    }
    for (const [handle, entry] of this.proposals) {
      if (entry.walletId === walletId) this.proposals.delete(handle)
    }
    await this.walletConnectDAO.deleteByWallet(walletId).catch(() => {})
    if (this.activeWalletId === walletId) {
      this.activeWalletId = null
      this.activeNetwork = null
      this.relay?.close('Wallet deleted')
      this.relay = null
    }
  }

  private async teardown(reason: string): Promise<void> {
    for (const stored of this.requests.values()) {
      if (this.relay?.isOpen) {
        await this.sendJsonRpcError(
          stored.request.topic,
          stored.symKey,
          stored.request.id,
          WC_ERR_USER_REJECTED,
          'User rejected',
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        ).catch(() => {})
      }
    }
    for (const [topic, session] of this.sessions) {
      if (this.relay?.isOpen) {
        await this.sendSessionDelete(topic, session.symKey, session.subId).catch(() => {})
      }
    }
    this.requests.clear()
    this.proposals.clear()
    this.pairings.clear()
    this.sessions.clear()
    this.seenIds.clear()
    if (this.relay) {
      this.relay.close(reason)
      this.relay = null
    }
  }

  private dropRequestsForTopic(topic: string): void {
    for (const [key, entry] of this.requests) {
      if (entry.request.topic === topic) this.requests.delete(key)
    }
  }

  private async buildIdentitiesResult(walletId: string): Promise<WalletConnectGetIdentitiesResult> {
    const identities = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const cache = this.dashPayCache.wallet(walletId)
    return {
      identities: identities.map(row => {
        const names = cache.contactNames.get(row.identifier)
        const username = names?.[0]
        return username
          ? { identityId: row.identifier, username }
          : { identityId: row.identifier }
      }),
    }
  }

  private async handleSubscriptionData(data: WalletConnectRelaySubscriptionData): Promise<void> {
    const pairing = this.pairings.get(data.topic)
    if (pairing) {
      await this.handlePairingMessage(pairing, data)
      return
    }
    const session = this.sessions.get(data.topic)
    if (session) {
      await this.handleSessionMessage(session, data)
    }
  }

  private async handlePairingMessage(
    pairing: ActivePairing,
    data: WalletConnectRelaySubscriptionData,
  ): Promise<void> {
    let plaintext: string
    try {
      plaintext = Buffer.from(decryptType0(pairing.symKey, data.message)).toString('utf8')
    } catch {
      log.warn(`Dropped tampered pairing envelope on ${pairing.topic}`)
      return
    }

    const msg = parseJsonRpcMessage(plaintext)
    if (!msg || msg.kind !== 'request') return
    if (!this.recordSeenId(pairing.topic, msg.id)) return

    if (msg.method === 'wc_pairingPing') {
      await this.sendJsonRpcResult(
        pairing.topic,
        pairing.symKey,
        msg.id,
        true,
        WC_TAG_PAIRING_PING_RESP,
        WC_TTL_PAIRING_PING,
      ).catch(() => {})
      return
    }

    if (msg.method === 'wc_pairingDelete') {
      await this.sendJsonRpcResult(
        pairing.topic,
        pairing.symKey,
        msg.id,
        true,
        WC_TAG_PAIRING_DELETE_RESP,
        WC_TTL_PAIRING_DELETE,
      ).catch(() => {})
      this.pairings.delete(pairing.topic)
      return
    }

    if (msg.method === 'wc_sessionPropose') {
      if (this.proposals.size >= WC_MAX_PROPOSALS) {
        await this.sendJsonRpcError(
          pairing.topic,
          pairing.symKey,
          msg.id,
          WC_ERR_USER_REJECTED,
          'Too many pending proposals',
          WC_TAG_SESSION_PROPOSE_AUTO_REJECT,
          WC_TTL_PROPOSE,
        ).catch(() => {})
        return
      }
      const params = (msg.params ?? {}) as {
        requiredNamespaces?: Record<string, WalletConnectNamespaceProposal>
        optionalNamespaces?: Record<string, WalletConnectNamespaceProposal>
        relays?: Array<{ protocol: string; data?: string }>
        proposer?: { publicKey?: string; metadata?: Partial<WalletConnectMetadata> }
        expiryTimestamp?: number
        expiry?: number
      }
      const proposerPublicKey = typeof params.proposer?.publicKey === 'string'
        ? params.proposer.publicKey
        : ''
      const expiryTimestamp = typeof params.expiryTimestamp === 'number'
        ? params.expiryTimestamp
        : (typeof params.expiry === 'number' ? params.expiry : unixSeconds() + WC_TTL_PROPOSE)

      const proposal: WalletConnectProposal = {
        handle: randomUUID(),
        id: msg.id,
        pairingTopic: pairing.topic,
        requiredNamespaces: params.requiredNamespaces ?? {},
        optionalNamespaces: params.optionalNamespaces ?? {},
        relays: params.relays ?? [{ protocol: 'irn' }],
        proposer: {
          publicKey: proposerPublicKey,
          metadata: boundMetadata(params.proposer?.metadata),
        },
        chains: [],
        methods: [],
        expiryTimestamp,
        verifyStatus: 'unverified',
      }

      const validation = validateProposal(proposal, pairing.network, unixSeconds())
      if (!validation.ok) {
        await this.sendJsonRpcError(
          pairing.topic,
          pairing.symKey,
          msg.id,
          validation.code,
          validation.message,
          WC_TAG_SESSION_PROPOSE_AUTO_REJECT,
          WC_TTL_PROPOSE,
        ).catch(() => {})
        return
      }

      const approved = buildApprovedNamespaces(validation.plan, [], [])
      proposal.chains = [...new Set(Object.values(approved).flatMap(ns => ns.chains ?? []))]
      proposal.methods = [...new Set(Object.values(approved).flatMap(ns => ns.methods))]

      this.proposals.set(proposal.handle, {
        proposal,
        walletId: pairing.walletId,
        network: pairing.network,
      })
    }
  }

  private async handleSessionMessage(
    session: ActiveSession,
    data: WalletConnectRelaySubscriptionData,
  ): Promise<void> {
    let plaintext: string
    try {
      plaintext = Buffer.from(decryptType0(session.symKey, data.message)).toString('utf8')
    } catch {
      log.warn(`Dropped tampered session envelope on ${session.summary.topic}`)
      return
    }

    const msg = parseJsonRpcMessage(plaintext)
    if (!msg || msg.kind !== 'request') return
    if (!this.recordSeenId(session.summary.topic, msg.id)) return

    if (msg.method === 'wc_sessionPing') {
      await this.sendJsonRpcResult(
        session.summary.topic,
        session.symKey,
        msg.id,
        true,
        WC_TAG_SESSION_PING_RESP,
        WC_TTL_SESSION_PING,
      ).catch(() => {})
      return
    }

    if (msg.method === 'wc_sessionDelete') {
      await this.sendJsonRpcResult(
        session.summary.topic,
        session.symKey,
        msg.id,
        true,
        WC_TAG_SESSION_DELETE_RESP,
        WC_TTL_SESSION_DELETE,
      ).catch(() => {})
      this.sessions.delete(session.summary.topic)
      this.dropRequestsForTopic(session.summary.topic)
      await this.walletConnectDAO.delete(session.summary.walletId, session.summary.topic).catch(() => {})
      return
    }

    if (msg.method === 'wc_sessionRequest') {
      const params = (msg.params ?? {}) as {
        chainId?: string
        request?: { method?: string; params?: unknown; expiryTimestamp?: number }
      }
      const chainId = typeof params.chainId === 'string' ? params.chainId : ''
      const method = typeof params.request?.method === 'string' ? params.request.method : ''
      const wallet = await this.walletDAO.getWalletById(session.summary.walletId)
      if (!wallet) {
        await this.sendJsonRpcError(
          session.summary.topic,
          session.symKey,
          msg.id,
          WC_ERR_UNSUPPORTED_CHAINS,
          'Wallet not found',
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        ).catch(() => {})
        return
      }

      const validation = validateSessionRequest(session.namespaces, chainId, method, wallet.network)
      if (!validation.ok) {
        await this.sendJsonRpcError(
          session.summary.topic,
          session.symKey,
          msg.id,
          validation.code,
          validation.message,
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        ).catch(() => {})
        return
      }

      const now = unixSeconds()
      const expiresAt = typeof params.request?.expiryTimestamp === 'number'
        ? params.request.expiryTimestamp
        : now + WC_TTL_REQUEST

      if (method === WC_METHOD_GET_IDENTITIES) {
        if (isRequestExpired(expiresAt, now, 0)) {
          await this.sendJsonRpcError(
            session.summary.topic,
            session.symKey,
            msg.id,
            WC_ERR_EXPIRED,
            'Request expired',
            WC_TAG_SESSION_REQUEST_RESP,
            WC_TTL_REQUEST,
          ).catch(() => {})
          return
        }
        const result = await this.buildIdentitiesResult(wallet.walletId)
        await this.sendJsonRpcResult(
          session.summary.topic,
          session.symKey,
          msg.id,
          result,
          WC_TAG_SESSION_REQUEST_RESP,
          WC_TTL_REQUEST,
        ).catch(() => {})
        return
      }

      if (method === WC_METHOD_APP_CONNECT) {
        if (isRequestExpired(expiresAt, now, WC_APP_CONNECT_MIN_REMAINING_SECS)) {
          await this.sendJsonRpcError(
            session.summary.topic,
            session.symKey,
            msg.id,
            WC_ERR_EXPIRED,
            'Request expired',
            WC_TAG_SESSION_REQUEST_RESP,
            WC_TTL_REQUEST,
          ).catch(() => {})
          return
        }
        if (this.requests.size >= WC_MAX_REQUESTS) {
          await this.sendJsonRpcError(
            session.summary.topic,
            session.symKey,
            msg.id,
            WC_ERR_USER_REJECTED,
            'Too many pending requests',
            WC_TAG_SESSION_REQUEST_RESP,
            WC_TTL_REQUEST,
          ).catch(() => {})
          return
        }
        const reqParams = (params.request?.params ?? {}) as { uri?: string }
        const appConnectUri = typeof reqParams.uri === 'string' ? reqParams.uri : null
        const request: WalletConnectPendingRequest = {
          id: msg.id,
          topic: session.summary.topic,
          walletId: session.summary.walletId,
          chainId,
          method,
          params: params.request?.params ?? null,
          appConnectUri,
          peer: {
            name: session.summary.peerName,
            description: session.summary.peerDescription,
            url: session.summary.peerUrl,
            icons: session.summary.peerIcon ? [session.summary.peerIcon] : [],
          },
          expiresAt,
        }
        this.requests.set(this.requestKey(session.summary.topic, msg.id), {
          request,
          symKey: session.symKey,
        })
        return
      }

      await this.sendJsonRpcError(
        session.summary.topic,
        session.symKey,
        msg.id,
        WC_ERR_UNSUPPORTED_METHODS,
        `Method not supported: ${method}`,
        WC_TAG_SESSION_REQUEST_RESP,
        WC_TTL_REQUEST,
      ).catch(() => {})
    }
  }

  private async sendSessionDelete(topic: string, symKey: Uint8Array, subId?: string): Promise<void> {
    if (!this.relay?.isOpen) return
    const payload = {
      id: this.nextRpcId++,
      jsonrpc: '2.0',
      method: 'wc_sessionDelete',
      params: { code: WC_ERR_USER_DISCONNECTED, message: 'User disconnected' },
    }
    await this.relay.publish(
      topic,
      encryptType0(symKey, JSON.stringify(payload)),
      WC_TTL_SESSION_DELETE,
      WC_TAG_SESSION_DELETE,
      false,
    )
    if (subId) {
      await this.relay.unsubscribe(topic, subId).catch(() => {})
    }
  }

  private async sendJsonRpcResult(
    topic: string,
    symKey: Uint8Array,
    id: number,
    result: unknown,
    tag: number,
    ttl: number,
  ): Promise<void> {
    if (!this.relay?.isOpen) return
    const envelope = encryptType0(symKey, JSON.stringify({ id, jsonrpc: '2.0', result }))
    await this.relay.publish(topic, envelope, ttl, tag, false)
  }

  private async sendJsonRpcError(
    topic: string,
    symKey: Uint8Array,
    id: number,
    code: number,
    message: string,
    tag: number,
    ttl: number,
  ): Promise<void> {
    if (!this.relay?.isOpen) return
    const envelope = encryptType0(symKey, JSON.stringify({ id, jsonrpc: '2.0', error: { code, message } }))
    await this.relay.publish(topic, envelope, ttl, tag, false)
  }
}
