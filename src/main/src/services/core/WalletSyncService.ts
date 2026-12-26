import {utilityProcess, UtilityProcess} from 'electron'
import path from 'path'
import fs from 'fs'
import {CORE_ADDRESS_WINDOW, DASHPAY_WATCH_INDEX} from '../../constants/addresses'
import {ChainStorageFilename} from '../../constants/app'
import {LOCK_WATCH_SWEEP_INTERVAL_MS, LOCK_WATCH_TTL_MS, PEER_INFO_TIMEOUT_MS, PEER_PROBE_REPLY_TIMEOUT_MS, PENDING_TX_TTL_MS, REBROADCAST_INTERVAL_MS, VOTE_OUTCOME_CODE} from '../../constants/chain'
import {DASHSCAN_LOCK_POLL_MS, DASHSCAN_MASTERNODE_REFRESH_MS, DASHSCAN_SSE_WAIT_MS} from '../../constants/dashscan'
import {dataPath} from '../../utils/dataPath'
import {Address} from '../../types/Address'
import {GroupedAddresses} from '../../types/GroupedAddresses'
import {LogLevel} from '../../types/Log'
import {logChildOutput} from '../../logTransport'
import {currentLogLevel} from '../../utils/logger'
import {WalletDAO} from '../../database/WalletDAO'
import {CHILD_OUTPUT_TAIL_LIMIT} from '../../constants/app'
import {PERSIST_ATTEMPTS, PERSIST_RETRY_MS} from '../../constants/database'
import {AddressDAO} from '../../database/AddressDAO'
import {PaymentRequestDAO} from '../../database/PaymentRequestDAO'
import {TransactionDAO} from '../../database/TransactionDAO'
import {P2PCommand, P2PEvent} from '../../../p2p/types/messages'
import {BroadcastPolicyOverrides, BroadcastResult} from '../../../p2p/types/broadcast'
import {AppliedBlock, AppliedTx, GapExhausted, WalletSyncStatus, WatchAddress} from '../../../p2p/types/walletSync'
import {PeerInfo, PeerProbeResult} from '../../../p2p/types/pool'
import {randomUUID} from 'crypto'
import {GENESIS} from '../../../p2p/constants'
import {peerOverridesKey} from '../../../p2p/net/peerOverrides'
import {ScanCursorGate} from '../../utils/scanCursorGate'
import {Preferences} from '../../preferences'
import {Network} from '../../types/Network'
import {GovernanceVote, Proposal, VoteOutcome, VoteRelay} from '../../types/Governance'
import {ListedMasternodes, MasternodeChainStats, NetworkMasternode} from '../../types/Masternode'
import {EMPTY_CHAIN_STATS} from '../../../p2p/utils/chainStats'
import {GovernanceVote as SDKGovernanceVote, Transaction as SDKTransaction, VoteSignal} from 'dash-core-sdk'
import {dashscanEvonodeDapiUrls, dashscanV24Active} from '../../utils/masternodes'
import {JsonRequestError} from '../../types/JsonRequest'
import {DashscanClient} from './DashscanClient'
import {Logger} from '../../utils/logger'

const log = new Logger('walletSync')
const locks = new Logger('locks')
const discovery = new Logger('discovery')


// Main-process facade for wallet sync: forks the p2p utility process and
// persists the per-block effects it emits through TransactionDAO. The utility
// process holds no wallet state — it receives seedUtxos + cfilterCursor in the
// start command and sends blockApplied / cursorAdvanced back for SQL here.
export class WalletSyncService {
  private walletDAO: WalletDAO
  private addressDAO: AddressDAO
  private transactionDAO: TransactionDAO
  private paymentRequestDAO?: PaymentRequestDAO
  // Read at send time, not construction: the pools pick up an edited seed list
  // on the next start rather than needing a relaunch.
  private preferences: Preferences
  private child: UtilityProcess | null = null
  // Holds a 'stopped' snapshot before the fork and after exit, so the renderer
  // never sees null.
  private status: WalletSyncStatus = {
    phase: 'stopped',
    network: null,
    walletId: null,
    tipHeight: 0,
    tipHash: null,
    estimatedChainHeight: 0,
    cfheadersHeight: 0,
    cfilterScanHeight: 0,
    matchedBlocksPending: 0,
    peerCount: 0,
    filterCapablePeerCount: 0,
    lockPeerCount: 0,
    peerMode: null,
    phaseEtaMs: null,
    lastError: null,
    updatedAt: Date.now(),
  }
  private walletDataRevisions = new Map<string, number>()
  private activeWalletId: string | null = null
  private activeNetwork: 'mainnet' | 'testnet' | null = null
  // Re-pushes unconfirmed local txs on an interval while a wallet is synced.
  private rebroadcastTimer: ReturnType<typeof setInterval> | null = null
  private lockWatchSweepTimer: ReturnType<typeof setInterval> | null = null
  // Rolling stdout+stderr tail, so a crash carries its own cause instead of a
  // bare exit code.
  private childOutputTail = ''
  // Keyed by requestId, which the utility process echoes back, so overlapping
  // broadcasts resolve the right promise.
  private pendingBroadcasts = new Map<string, (event: {ok: boolean; result: BroadcastResult; errorMessage: string | null}) => void>()
  // Same correlation as the broadcasts, minus the failure path: a peer list
  // nobody could produce is an empty one, not an error.
  private pendingPeerRequests = new Map<string, (peers: PeerInfo[]) => void>()
  // Answered per request like the peer list, but a failure has to reach the
  // caller: an unanswered probe is not evidence that a peer is unreachable.
  private pendingProbes = new Map<string, {resolve: (result: PeerProbeResult) => void; reject: (err: Error) => void}>()
  private pendingVoteRelays = new Map<string, {resolve: (relay: VoteRelay) => void; reject: (err: Error) => void}>()
  private pendingChainStats: {resolve: (stats: MasternodeChainStats) => void; timer: ReturnType<typeof setTimeout>} | null = null
  onWalletActivity: ((walletId: string) => void) | null = null
  private activityDebounce: ReturnType<typeof setTimeout> | null = null
  onGapExhausted: ((gap: GapExhausted) => void) | null = null
  onEvonodeDapiUrls: ((network: Network, dapiUrls: string[]) => void) | null = null
  onPlatformQuorums: ((network: Network, keys: Map<string, Uint8Array>) => void) | null = null
  onMasternodeList: ((network: Network) => void) | null = null
  onListedMasternodes: ((network: Network) => void) | null = null
  // The masternodes a wallet already follows, read when its scan starts.
  watchedProvidersOf: (walletId: string) => Promise<string[]> = async () => []
  // The last proven list per network; absent until the p2p index first answers.
  private masternodeLists = new Map<Network, NetworkMasternode[]>()
  private masternodeListWaiters = new Set<{network: Network; resolve: (list: NetworkMasternode[] | null) => void}>()
  // The lock pool's last full list per network, in both modes.
  private listedMasternodes = new Map<Network, ListedMasternodes>()
  // What the p2p index last sent from chain.db: proposals per network, votes
  // per `network:proposalHash`. Absent until it answers.
  private proposals = new Map<Network, Proposal[]>()
  private proposalVotes = new Map<string, GovernanceVote[]>()
  // Wallets whose scan is held waiting for addresses. The worker resumes at the
  // held height, so the addresses answering it must not also rewind the cursor.
  private gapHeld = new Set<string>()
  // Wallet ids are random, never reused, so a deleted one can stay here.
  private deletedWalletIds = new Set<string>()
  // txid -> serialized isdlock (hex), feeding InstantAssetLockProof
  // construction for shield / asset-lock funding.
  private instantLocks = new Map<string, string>()
  private instantLockWaiters = new Map<string, Array<(hex: string) => void>>()
  // Highest clsig height the lock pool has reported, per network. A chainlock
  // is a threshold rather than an event: a waiter for a height already passed
  // has to resolve without waiting for the next block's clsig.
  private chainlockedHeights = new Map<Network, number>()
  private chainLockWaiters = new Set<{network: Network; minHeight: number; notify: (height: number) => void}>()
  private phaseWaiters = new Set<{phase: WalletSyncStatus['phase']; notify: () => void}>()
  // Txids armed for lock capture that SQL does not know are pending yet, held
  // here so the periodic replace-mode refresh cannot drop them.
  private armedLockTxids = new Map<string, number>()
  private lockListenNetwork: 'mainnet' | 'testnet' | null = null
  private lockListenWalletId: string | undefined = undefined
  // The rpc session: one API client and the two polls that replace the pool's
  // push streams.
  private rpcNetwork: Network | null = null
  private rpcClient: DashscanClient | null = null
  private rpcClientNetwork: Network | null = null
  private rpcMasternodeTimer: ReturnType<typeof setInterval> | null = null
  private rpcLockTimer: ReturnType<typeof setInterval> | null = null
  private rpcMasternodesInflight = false
  private rpcLockPollInflight = false
  private rpcRebroadcastInflight = false
  private rpcDapiUrlsKey: string | null = null
  private readonly rpcLockedOutpoints = new Set<string>()
  private readonly rpcInstantLockWaits = new Map<string, Promise<string | null>>()
  // The peer settings the child is already running, per network, so an edit it
  // cannot read costs no rebuild.
  private sentPeerOverrides = new Map<Network, string>()
  // The watchProviders command each wallet's child already holds, so a discovery
  // tick that found nothing new costs no IPC.
  private watchedProviderCommands = new Map<string, string>()
  // The worker emits cursorAdvanced at the end of every scan regardless of what
  // landed, so without this the resume marker steps over a block that failed to
  // reach SQL and its coins are gone until a full resetSync.
  private cursorGate = new ScanCursorGate()
  // Sticky: status snapshots arrive wholesale from the utility process and
  // would otherwise overwrite lastError on the next push.
  private persistenceError: string | null = null
  // Serialises block writes, cursor advances and cursor rewinds so they land
  // in emit order.
  private persistQueue: Promise<void> = Promise.resolve()

  constructor(
    walletDAO: WalletDAO,
    addressDAO: AddressDAO,
    transactionDAO: TransactionDAO,
    preferences: Preferences,
    paymentRequestDAO?: PaymentRequestDAO,
    private readonly dashscanFactory: (network: Network) => DashscanClient = network => new DashscanClient(network),
  ) {
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.transactionDAO = transactionDAO
    this.preferences = preferences
    this.paymentRequestDAO = paymentRequestDAO
  }

  private isRpcMode(): boolean {
    return this.preferences.general.connectionType === 'rpc'
  }

  private dashscan(network: Network): DashscanClient {
    if (this.rpcClient == null || this.rpcClientNetwork !== network) {
      this.rpcClient = this.dashscanFactory(network)
      this.rpcClientNetwork = network
    }
    return this.rpcClient
  }

  // The transport only needs a network; the selected wallet answers when no
  // listen has run yet.
  private async transportNetwork(): Promise<Network> {
    if (this.lockListenNetwork != null) return this.lockListenNetwork
    const wallet = await this.walletDAO.getSelectedWallet()
    if (wallet == null) throw new Error('No wallet selected')
    return wallet.network
  }

  // One SSE per txid, shared by the pre-broadcast open and a later waiter.
  private startRpcInstantLockWait = (
    network: Network,
    txid: string,
    timeoutMs: number,
    checkFirst: boolean,
  ): Promise<string | null> => {
    const existing = this.rpcInstantLockWaits.get(txid)
    if (existing != null) return existing

    const wait = this.dashscan(network).waitForInstantLock(txid, timeoutMs, checkFirst)
      .then(hex => {
        if (hex != null) this.recordInstantLock(txid, hex)
        return hex
      })
      .finally(() => {
        this.rpcInstantLockWaits.delete(txid)
      })
    this.rpcInstantLockWaits.set(txid, wait)
    return wait
  }

  private ensureChild(): UtilityProcess {
    if (this.child) return this.child

    const scriptPath = path.join(__dirname, 'p2p.js')
    this.childOutputTail = ''
    const child = utilityProcess.fork(scriptPath, [], { serviceName: 'p2p', stdio: ['ignore', 'pipe', 'pipe'] })
    log.info('utility process forked')

    // Mirror the worker's output to the main-process streams (preserving the
    // previous 'inherit' visibility) while retaining a tail for crash reports.
    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      this.childOutputTail = (this.childOutputTail + text).slice(-CHILD_OUTPUT_TAIL_LIMIT)
      logChildOutput('p2p', text, false)
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      this.childOutputTail = (this.childOutputTail + text).slice(-CHILD_OUTPUT_TAIL_LIMIT)
      logChildOutput('p2p', text, true)
    })

    child.on('message', (data: P2PEvent) => this.handleP2PEvent(data))

    child.on('exit', code => {
      const tail = this.childOutputTail.trim()
      log.info(`utility process exited code=${code}`)
      if (tail) log.error(`last output before exit:\n${tail}`)
      this.child = null
      // The utility process can no longer answer these, and the caller's
      // promise would hang forever. The output tail rides along so the crash
      // cause travels with the rejection.
      const crashDetail = tail ? `\n--- p2p output (tail) ---\n${tail}` : ''
      for (const [requestId, resolve] of this.pendingBroadcasts) {
        resolve({
          ok: false,
          result: {
            txid: '', peersInvited: 0, peersAcked: [], peersDelivered: [], peersPropagated: [],
            instantLocked: false, islockHex: null, lockLatencyMs: null,
            waitedForLock: false, rejections: [], durationMs: 0,
          },
          errorMessage: `p2p utility process exited (code=${code}) before broadcast ${requestId} completed${crashDetail}`,
        })
      }
      this.pendingBroadcasts.clear()
      for (const resolve of this.pendingPeerRequests.values()) resolve([])
      this.pendingPeerRequests.clear()
      for (const [requestId, probe] of this.pendingProbes) {
        probe.reject(new Error(`p2p utility process exited (code=${code}) before peer probe ${requestId} answered${crashDetail}`))
      }
      this.pendingProbes.clear()
      for (const [requestId, relay] of this.pendingVoteRelays) {
        relay.reject(new Error(`p2p utility process exited (code=${code}) before vote ${requestId} was relayed${crashDetail}`))
      }
      this.pendingVoteRelays.clear()
      this.pendingChainStats?.resolve(EMPTY_CHAIN_STATS)
      this.pendingChainStats = null
      for (const waiter of this.masternodeListWaiters) waiter.resolve(null)
      this.masternodeListWaiters.clear()
      this.notifyPhase('stopped')
      this.status = {
        phase: 'stopped',
        network: null,
        walletId: null,
        tipHeight: 0,
        tipHash: null,
        estimatedChainHeight: 0,
        cfheadersHeight: 0,
        cfilterScanHeight: 0,
        matchedBlocksPending: 0,
        peerCount: 0,
        filterCapablePeerCount: 0,
        lockPeerCount: 0,
        peerMode: null,
        phaseEtaMs: null,
        lastError: null,
        updatedAt: Date.now(),
      }
      this.stopRebroadcastLoop()
      this.activeNetwork = null
      this.activeWalletId = null
    })

    child.postMessage({type: 'setLogLevel', level: currentLogLevel()})

    this.child = child
    return child
  }

  private handleP2PEvent(data: P2PEvent): void {
    const walletId = 'walletId' in data ? data.walletId
      : data.type === 'blockApplied' ? data.block.walletId
      : data.type === 'gapExhausted' ? data.gap.walletId
      : null
    if (walletId != null && this.deletedWalletIds.has(walletId)) return

    if (data.type === 'status') {
      const previous = this.status
      const syncedWalletId = data.status.phase === 'synced' && previous.phase !== 'synced'
        ? data.status.walletId
        : null
      this.status = data.status
      if (data.status.phase !== previous.phase) {
        log.info(
          `phase ${previous.phase} -> ${data.status.phase} ` +
          `(peers=${data.status.peerCount} lockPeers=${data.status.lockPeerCount} tip=${data.status.tipHeight})` +
          (data.status.lastError != null ? ` lastError: ${data.status.lastError}` : ''),
        )
      }
      if (data.status.peerMode !== previous.peerMode) {
        log.info(`peer mode ${previous.peerMode ?? 'none'} -> ${data.status.peerMode ?? 'none'}`)
      }
      this.notifyPhase(data.status.phase)
      if (syncedWalletId != null) {
        this.enqueuePersist(async () => this.markWalletDataChanged(syncedWalletId))
      }
    } else if (data.type === 'blockApplied') {
      this.persistAppliedBlock(data.block)
    } else if (data.type === 'cursorAdvanced') {
      this.enqueuePersist(() => this.advanceCursorGated(data.walletId, data.height))
    } else if (data.type === 'cursorReset') {
      this.enqueuePersist(() => this.transactionDAO.resetCursor(data.walletId, data.height))
    } else if (data.type === 'incomingTx') {
      this.enqueuePersist(() => this.recordIncomingTx(data.walletId, data.tx))
    } else if (data.type === 'chainRewound') {
      // On the persist queue so the orphaned blocks' own writes land before they
      // are undone. The reseed is also what resumes the worker's held scan.
      this.enqueuePersist(async () => {
        await this.transactionDAO.rewindToHeight(data.walletId, data.height)
        this.markWalletDataChanged(data.walletId)
        const [utxos, unconfirmedInputOutpoints] = await Promise.all([
          this.transactionDAO.getUtxos(data.walletId),
          this.transactionDAO.getUnconfirmedInputOutpoints(data.walletId),
        ])
        log.warn(`reorg: un-confirmed everything above h=${data.height}; reseeding ${utxos.length} utxo(s)`)
        this.send({type: 'reseedUtxos', walletId: data.walletId, utxos, unconfirmedInputOutpoints})
      })
    } else if (data.type === 'gapExhausted') {
      this.gapHeld.add(data.gap.walletId)
      discovery.info(
        `scan held at h=${data.gap.height}: ${data.gap.isChange ? 'change' : 'receiving'} ` +
        `lastUsed=${data.gap.lastUsedIndex} maxIndex=${data.gap.maxIndex} — deriving more addresses`,
      )
      // After the queued writes for the blocks that caused this, or discovery
      // reads a SQL state that does not yet show the usage. Not *on* the queue:
      // the discovery it triggers enqueues its own cursor write.
      this.persistQueue.catch(() => undefined).then(() => this.onGapExhausted?.(data.gap))
    } else if (data.type === 'broadcastResult') {
      const resolve = this.pendingBroadcasts.get(data.requestId)
      if (resolve) {
        this.pendingBroadcasts.delete(data.requestId)
        resolve({ok: data.ok, result: data.result, errorMessage: data.errorMessage})
      }
    } else if (data.type === 'peers') {
      const resolve = this.pendingPeerRequests.get(data.requestId)
      if (resolve) {
        this.pendingPeerRequests.delete(data.requestId)
        resolve(data.peers)
      }
    } else if (data.type === 'peerProbe') {
      const probe = this.pendingProbes.get(data.requestId)
      if (probe) {
        this.pendingProbes.delete(data.requestId)
        probe.resolve(data.result)
      }
    } else if (data.type === 'chainStats') {
      const pending = this.pendingChainStats
      this.pendingChainStats = null
      pending?.resolve(data.stats)
    } else if (data.type === 'txInstantLocked') {
      this.recordInstantLock(data.txid, data.islockHex)
    } else if (data.type === 'chainLocked') {
      this.transactionDAO.markChainlockedUpTo(data.network, data.height).catch(err =>
        log.error('markChainlockedUpTo failed:', err)
      )
      this.recordChainLock(data.network, data.height)
    } else if (data.type === 'evonodeDapiUrls') {
      this.onEvonodeDapiUrls?.(data.network, data.dapiUrls)
    } else if (data.type === 'platformQuorums') {
      this.onPlatformQuorums?.(data.network, data.keys)
    } else if (data.type === 'masternodeList') {
      this.masternodeLists.set(data.network, data.masternodes)
      for (const waiter of [...this.masternodeListWaiters]) {
        if (waiter.network !== data.network) continue
        this.masternodeListWaiters.delete(waiter)
        waiter.resolve(data.masternodes)
      }
      this.onMasternodeList?.(data.network)
    } else if (data.type === 'listedMasternodes') {
      this.listedMasternodes.set(data.network, {proTxHashes: new Set(data.proTxHashes), askedAt: data.askedAt, v24Active: data.v24Active})
      this.onListedMasternodes?.(data.network)
    } else if (data.type === 'proposals') {
      this.proposals.set(data.network, data.proposals)
    } else if (data.type === 'proposalVotes') {
      this.proposalVotes.set(`${data.network}:${data.proposalHash}`, data.votes)
    } else if (data.type === 'voteRelayed') {
      const relay = this.pendingVoteRelays.get(data.requestId)
      this.pendingVoteRelays.delete(data.requestId)
      if (data.errorMessage == null) relay?.resolve({peers: data.peers, accepted: data.accepted})
      else relay?.reject(new Error(data.errorMessage))
    } else if (data.type === 'error') {
      log.error('utility process error:', data.message)
    }
  }

  // Never starts a child: a level change is not a reason to bring the pools up,
  // and a child forked later reads the level in ensureChild.
  setLogLevel(level: LogLevel): void {
    this.child?.postMessage({type: 'setLogLevel', level})
  }

  private send(command: P2PCommand): void {
    this.ensureChild().postMessage(command)
  }

  private notifyPhase(phase: WalletSyncStatus['phase']): void {
    for (const waiter of this.phaseWaiters) {
      if (waiter.phase !== phase) continue
      this.phaseWaiters.delete(waiter)
      waiter.notify()
    }
  }

  // Used by shutdown to confirm chain.db closed before the process is killed.
  // Resolves on the deadline as well as the phase: the caller kills the child
  // either way, and a worker that dies without a final status still reaches
  // 'stopped' through the exit handler.
  private waitForPhase(phase: WalletSyncStatus['phase'], timeoutMs: number): Promise<void> {
    if (this.status.phase === phase) return Promise.resolve()

    return new Promise<void>(resolve => {
      const waiter = {phase, notify: (): void => {
        clearTimeout(timer)
        resolve()
      }}
      const timer = setTimeout(() => {
        this.phaseWaiters.delete(waiter)
        resolve()
      }, timeoutMs)
      timer.unref?.()
      this.phaseWaiters.add(waiter)
    })
  }

  // Ack only: returning a status snapshot here handed the renderer a stale
  // 'stopped', because the utility process had not yet emitted 'connecting'.
  // Phase progression streams via getStatus instead.
  startSync = async (walletId: string): Promise<void> => {
    if (this.isRpcMode()) {
      log.info('startSync ignored in rpc mode')
      return
    }
    const wallet = await this.walletDAO.getWalletById(walletId)
    if (!wallet) {
      throw new Error(`Wallet ${walletId} not found`)
    }
    const network = wallet.network as 'mainnet' | 'testnet'

    if (this.activeWalletId && this.activeWalletId !== walletId) {
      log.info(`wallet changed ${this.activeWalletId} -> ${walletId} — stopping the running sync`)
      this.send({ type: 'stop' })
    }

    // Only this wallet's addresses go into the watch set.
    const watchAddresses = watchAddressesOf(await this.addressDAO.getAddressesByWalletId(walletId))

    this.gapHeld.delete(walletId)
    this.activeWalletId = walletId
    this.activeNetwork = network
    // The start command carries only the followed nodes, so the full watch set
    // has to be sent again.
    this.watchedProviderCommands.delete(walletId)
    // The persisted cursor is already capped below any gap, so this scan
    // re-covers it — the previous session's failures stop applying here.
    this.cursorGate.clear(walletId)
    if (!this.cursorGate.hasFailures()) this.persistenceError = null
    const [seedUtxos, unconfirmedInputOutpoints, cfilterCursor, watchedProviders] = await Promise.all([
      this.transactionDAO.getUtxos(walletId),
      this.transactionDAO.getUnconfirmedInputOutpoints(walletId),
      this.transactionDAO.getCursor(walletId),
      this.watchedProvidersOf(walletId),
    ])

    const chainDbPath = dataPath(ChainStorageFilename, network)
    try {
      fs.mkdirSync(chainDbPath, {recursive: true})
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Failed to create chain.db directory: ${message}`)
    }

    log.info(
      `start ${walletId} on ${network}: ${watchAddresses.length} watched address(es), ` +
      `${seedUtxos.length} utxo(s), ${unconfirmedInputOutpoints.length} unconfirmed input(s), ` +
      `cursor=${cfilterCursor ?? 'none'}, mode=${this.preferences.network.mode}`,
    )
    const peerOverrides = this.preferences.network.settingsFor(network)
    this.sentPeerOverrides.set(network, peerOverridesKey(peerOverrides))
    this.send({
      type: 'start',
      network,
      walletId,
      chainDbPath,
      watchAddresses,
      gapLimit: CORE_ADDRESS_WINDOW.gapLimit,
      seedUtxos,
      unconfirmedInputOutpoints,
      cfilterCursor,
      watchedProviders,
      peerOverrides,
      // birthdayHeight is intentionally undefined — defaults to genesis in the
      // utility process. Replace with a per-wallet birthday once the wallet
      // schema captures it.
    })
  }

  stopSync = (): void => {
    this.activeNetwork = null
    for (const waiter of this.masternodeListWaiters) waiter.resolve(null)
    this.masternodeListWaiters.clear()
    if (!this.child) return
    log.info(`stop requested (wallet=${this.activeWalletId ?? 'none'})`)
    this.send({ type: 'stop' })
    this.activeWalletId = null
  }

  // Events and queued writes still in flight for the wallet would recreate its rows.
  forgetWallet = async (walletId: string): Promise<void> => {
    this.deletedWalletIds.add(walletId)
    this.watchedProviderCommands.delete(walletId)
    if (this.activeWalletId === walletId) this.stopSync()
    if (this.lockListenWalletId === walletId) {
      if (this.isRpcMode()) {
        this.stopRpcSession()
        this.stopRebroadcastLoop()
        this.lockListenWalletId = undefined
      } else if (this.lockListenNetwork && this.child) {
        await this.sendLockListen(this.lockListenNetwork)
      }
    }
    await this.persistQueue
  }

  // Rewinding the cursor to genesis re-matches history against the new
  // addresses, and is skipped only when one is provably fresh: forwardOnly
  // (just derived at the frontier, never published) or the persisted
  // initial-scan latch (first full scan done and gap discovery converged).
  //
  // The live 'synced' phase is deliberately not a skip signal: during a restore
  // the scan can hit the tip and flip to 'synced' exactly as the final gap batch
  // is derived, and those addresses may still carry pre-tip history.
  addWatchAddresses = async (
    walletId: string,
    addresses: Address[],
    opts: {forwardOnly?: boolean; fromHeight?: number} = {},
  ): Promise<void> => {
    if (addresses.length === 0) return
    const wallet = await this.walletDAO.getWalletById(walletId)
    if (!wallet) return
    const network = wallet.network as 'mainnet' | 'testnet'

    // A held scan already stopped at the block that exhausted the gap and will
    // resume from there, so there is nothing behind it left to re-match.
    const answersHold = this.gapHeld.delete(walletId)
    const scannedOnce = await this.transactionDAO.getInitialScanComplete(walletId)
    // fromHeight is a floor no history of these addresses can predate, so it
    // rewinds even a wallet whose first full scan is done.
    const skipRewind = answersHold || opts.forwardOnly === true || (scannedOnce && opts.fromHeight == null)
    const rewindToHeight = skipRewind ? undefined : Math.max(GENESIS[network].height, opts.fromHeight ?? 0)

    discovery.info(
      `watching ${addresses.length} new address(es): ` +
      (answersHold ? 'resuming held scan'
        : rewindToHeight == null ? 'forward-only'
        : `rescanning from h=${rewindToHeight}`),
    )

    if (rewindToHeight != null) {
      // Through the persist queue: applied directly, a cursorAdvanced enqueued
      // before this rewind would run after it, and advanceCursor's MAX would
      // swallow the reset.
      await this.enqueuePersist(async () => {
        const cursor = await this.transactionDAO.getCursor(walletId)
        // A null cursor means genesis, so a floor may only lower an existing one.
        if (cursor == null || cursor <= rewindToHeight) return
        await this.transactionDAO.resetCursor(walletId, rewindToHeight)
      })
    }
    if (!this.child) return
    this.send({type: 'addWatchAddresses', walletId, addresses: addresses.map(toWatchAddress), rewindToHeight})
  }

  // A rewind catches up on the history of nodes the scan has never followed.
  // Through the persist queue for the same ordering reason as addWatchAddresses.
  watchProviders = async (
    walletId: string,
    proTxHashes: string[],
    rewindToHeight?: number,
    payoutAddresses: string[] = [],
    payoutRewindHeight?: number,
  ): Promise<void> => {
    if (proTxHashes.length === 0 && payoutAddresses.length === 0) return
    const command = `${rewindToHeight ?? ''}:${[...new Set(proTxHashes)].sort().join(',')}:${[...new Set(payoutAddresses)].sort().join(',')}`
    if (this.watchedProviderCommands.get(walletId) === command) return
    this.watchedProviderCommands.set(walletId, command)
    // Cover both a fresh node's registration and the payout history window.
    const target = [rewindToHeight, payoutRewindHeight].filter((height): height is number => height != null)
    const rewind = target.length === 0 ? undefined : Math.min(...target)
    if (rewind != null) {
      await this.enqueuePersist(async () => {
        const cursor = await this.transactionDAO.getCursor(walletId)
        if (cursor != null && cursor > rewind) await this.transactionDAO.resetCursor(walletId, rewind)
      })
    }
    if (!this.child) return
    this.send({type: 'watchProviders', walletId, proTxHashes, payoutAddresses, rewindToHeight: rewind})
  }

  getMasternodeList = (network: Network): NetworkMasternode[] | null => this.masternodeLists.get(network) ?? null

  waitForMasternodeList = (network: Network): Promise<NetworkMasternode[] | null> => {
    const list = this.getMasternodeList(network)
    if (list != null) return Promise.resolve(list)
    if (!this.child) return Promise.resolve(null)
    return new Promise(resolve => {
      this.masternodeListWaiters.add({network, resolve})
    })
  }

  getListedMasternodes = (network: Network): ListedMasternodes | null => this.listedMasternodes.get(network) ?? null

  refreshListedMasternodes(): void {
    if (this.isRpcMode()) {
      void this.refreshRpcMasternodes()
      return
    }
    if (this.child) this.send({type: 'refreshMasternodes'})
  }

  // Null until the p2p index has opened chain.db and sent its proposals.
  getProposals = (network: Network): Proposal[] | null => this.proposals.get(network) ?? null

  // Null until the proposal's votes were asked for and the index answered.
  getProposalVotes = (network: Network, proposalHash: string): GovernanceVote[] | null =>
    this.proposalVotes.get(`${network}:${proposalHash}`) ?? null

  // The proposal list, and one proposal's votes when named. The child asks peers
  // at most hourly for each, so calling this often costs nothing.
  refreshGovernance(proposalHash?: string): void {
    if (!this.child) return
    this.send({type: 'syncProposals'})
    if (proposalHash != null) this.send({type: 'syncProposalVotes', proposalHash})
  }

  // Over the lock pool in p2p, and over Dashscan's Core node in rpc.
  relayVote = async (voteBytes: Uint8Array): Promise<VoteRelay> => {
    if (this.isRpcMode()) {
      const vote = SDKGovernanceVote.fromBytes(voteBytes)
      if (vote.signal !== VoteSignal.FUNDING) throw new Error('Only funding votes can be relayed here')
      const outcome = (Object.keys(VOTE_OUTCOME_CODE) as VoteOutcome[])
        .find(name => VOTE_OUTCOME_CODE[name] === vote.outcome)
      if (outcome == null) throw new Error(`Unknown vote outcome: ${vote.outcome}`)
      const network = await this.transportNetwork()
      try {
        await this.dashscan(network).relayVote(vote.parentHash, {
          collateralTxId: vote.masternodeOutpoint.txId,
          collateralIndex: vote.masternodeOutpoint.vOut,
          outcome,
          time: vote.time,
          signature: Buffer.from(vote.signature, 'hex').toString('base64'),
        })
        return {peers: 1, accepted: 1}
      } catch (err) {
        // Core drops a vote it refuses and p2p reports accepted 0; one node's
        // refusal must not fail the other nodes in the batch.
        if (((err as JsonRequestError).status ?? 500) < 500) {
          locks.warn(`vote ${vote.hash} rejected by Dashscan:`, err)
          return {peers: 0, accepted: 0}
        }
        throw err
      }
    }

    if (this.lockListenNetwork) await this.startLockListen(this.lockListenNetwork, this.lockListenWalletId)
    if (!this.child) throw new Error('relayVote: p2p transport not started — no wallet selected')
    const requestId = randomUUID()
    return new Promise<VoteRelay>((resolve, reject) => {
      this.pendingVoteRelays.set(requestId, {resolve, reject})
      this.send({type: 'relayVote', requestId, vote: voteBytes})
    })
  }

  getStatus = (): WalletSyncStatus => {
    if (this.persistenceError == null) return this.status
    return {...this.status, lastError: this.persistenceError}
  }

  getWalletDataRevision = (walletId: string | null): number =>
    walletId == null ? 0 : this.walletDataRevisions.get(walletId) ?? 0

  private markWalletDataChanged(walletId: string): void {
    this.walletDataRevisions.set(walletId, this.getWalletDataRevision(walletId) + 1)
  }

  // The pools live in the utility process, so this is a round trip rather than
  // a read. Empty means no transport at all — a wallet with peers reports them
  // in both connection modes and both peer modes.
  getConnectedPeers = (): Promise<PeerInfo[]> => {
    if (!this.child) return Promise.resolve([])
    const requestId = randomUUID()
    return new Promise<PeerInfo[]>(resolve => {
      const timer = setTimeout(() => {
        this.pendingPeerRequests.delete(requestId)
        log.warn(`getConnectedPeers ${requestId} unanswered after ${PEER_INFO_TIMEOUT_MS}ms`)
        resolve([])
      }, PEER_INFO_TIMEOUT_MS)
      this.pendingPeerRequests.set(requestId, peers => {
        clearTimeout(timer)
        resolve(peers)
      })
      this.send({type: 'getConnectedPeers', requestId})
    })
  }

  getChainStats = (): Promise<MasternodeChainStats> => {
    if (!this.child) return Promise.resolve(EMPTY_CHAIN_STATS)
    const previous = this.pendingChainStats
    if (previous) {
      clearTimeout(previous.timer)
      previous.resolve(EMPTY_CHAIN_STATS)
    }
    return new Promise<MasternodeChainStats>(resolve => {
      const timer = setTimeout(() => {
        this.pendingChainStats = null
        resolve(EMPTY_CHAIN_STATS)
      }, PEER_PROBE_REPLY_TIMEOUT_MS * 2)
      timer.unref?.()
      const done = (stats: MasternodeChainStats): void => {
        clearTimeout(timer)
        resolve(stats)
      }
      this.pendingChainStats = {resolve: done, timer}
      this.send({type: 'getChainStats'})
    })
  }

  // Dials one entry for a version handshake and reports what it found. Runs in
  // the utility process, which is where the sockets and the network magic are,
  // and needs no session — a probe belongs to no pool.
  probePeer = (network: Network, peer: string): Promise<PeerProbeResult> => {
    if (this.isRpcMode()) {
      return Promise.resolve({ok: false, error: 'Peer probing is only available in p2p mode'})
    }
    const requestId = randomUUID()
    return new Promise<PeerProbeResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingProbes.delete(requestId)
        reject(new Error(`p2p utility process did not answer peer probe ${requestId} within ${PEER_PROBE_REPLY_TIMEOUT_MS}ms`))
      }, PEER_PROBE_REPLY_TIMEOUT_MS)
      this.pendingProbes.set(requestId, {
        resolve: result => {
          clearTimeout(timer)
          resolve(result)
        },
        reject: err => {
          clearTimeout(timer)
          reject(err)
        },
      })
      this.send({type: 'probePeer', requestId, network, peer})
    })
  }

  // Both ways a lock arrives, a broadcast session and the watcher, end here. A
  // row written before it is marked now; one written after reads the cache.
  private recordInstantLock(txid: string, islockHex: string): void {
    this.instantLocks.set(txid, islockHex)
    this.transactionDAO.markInstantLocked(txid).catch(err =>
      log.error('markInstantLocked failed:', err))
    this.disarmLockWatch(txid)
    const waiters = this.instantLockWaiters.get(txid)
    if (waiters) {
      this.instantLockWaiters.delete(txid)
      for (const w of waiters) w(islockHex)
    }
  }

  // The worker's set only shrinks when we reinstall it.
  private disarmLockWatch(txid: string): void {
    if (!this.armedLockTxids.delete(txid)) return
    this.refreshWatchedTxids().catch(err =>
      log.error('refreshWatchedTxids failed:', err))
  }

  // Runs in both connection modes: p2p starts the lock pool, rpc starts the
  // Dashscan polls that replace its push streams.
  startLockListen = async (network: 'mainnet' | 'testnet', walletId?: string): Promise<void> => {
    if (this.isRpcMode()) {
      if (this.child != null) await this.shutdown()
      this.startRpcSession(network, walletId)
      return
    }
    this.stopRpcSession()
    if (this.lockListenNetwork === network && this.lockListenWalletId === walletId && this.child) return
    await this.sendLockListen(network, walletId)
  }

  // A connection-type change replaces the transport; a failure must not make the
  // renderer think the applied preference did not land.
  reloadConnectionType = async (): Promise<void> => {
    try {
      await this.shutdown()
      const selected = await this.walletDAO.getSelectedWallet()
      if (selected == null) return
      await this.startLockListen(selected.network, selected.walletId)
      if (!this.isRpcMode()) await this.startSync(selected.walletId)
    } catch (err) {
      log.error('connection-type transport restart failed:', err)
    }
  }

  // The pools are built from the peer preferences when they start, so an edit
  // only takes effect by rebuilding the session holding them: the sync layer
  // comes down first, because in static mode it runs on the pool being replaced.
  reloadPeerPreferences = async (): Promise<void> => {
    if (this.isRpcMode()) return
    if (!this.child) {
      log.info('peer preferences changed — no utility process to rebuild')
      return
    }
    // Static mode dials the pinned list and nothing else, dynamic mode dials
    // the seeds and the dynamic list, and each ignores the other's entries —
    // so an edit outside what the running network dials would cost a cold
    // start (chain.db reopened, the chain index rebuilt) to arrive at the
    // pools the child already has.
    const network = this.lockListenNetwork ?? this.activeNetwork
    if (network) {
      const key = peerOverridesKey(this.preferences.network.settingsFor(network))
      if (this.sentPeerOverrides.get(network) === key) {
        log.info(`peer preferences changed — nothing the ${network} session dials, keeping it`)
        return
      }
    }
    const walletId = this.activeWalletId
    log.info(
      `peer preferences changed — rebuilding session (mode=${this.preferences.network.mode}, ` +
      `wallet=${walletId ?? 'none'}, lockNetwork=${this.lockListenNetwork ?? 'none'})`,
    )
    if (walletId) this.send({type: 'stop'})
    if (this.lockListenNetwork) await this.sendLockListen(this.lockListenNetwork, this.lockListenWalletId)
    if (walletId) await this.startSync(walletId)
  }

  // Unlike reloadPeerPreferences this keeps the session: the pools apply the
  // list in place, so a ban costs no sync progress. A ban for a network the
  // child is not on lands when it next listens.
  reloadBannedPeers = async (): Promise<void> => {
    if (this.isRpcMode()) return
    if (!this.child || !this.lockListenNetwork) return
    const banned = this.preferences.network[this.lockListenNetwork].bannedPeers
    locks.info(`applying ${banned.length} banned peer(s) on ${this.lockListenNetwork}`)
    this.send({type: 'banPeers', banned})
  }

  private sendLockListen = async (network: 'mainnet' | 'testnet', walletId?: string): Promise<void> => {
    // Left set, a peer-settings rebuild would restart the old network's sync.
    if (this.activeNetwork != null && this.activeNetwork !== network) this.stopSync()
    this.lockListenNetwork = network
    this.lockListenWalletId = walletId
    // Without addresses the pool still watches locks and broadcasts; it just
    // cannot tell whether a mempool tx pays us.
    const watchAddresses = walletId ? watchAddressesOf(await this.addressDAO.getAddressesByWalletId(walletId)) : undefined
    locks.info(
      `listen on ${network} (wallet=${walletId ?? 'none'}, ${watchAddresses?.length ?? 0} address(es), ` +
      `mode=${this.preferences.network.mode})`,
    )
    const peerOverrides = this.preferences.network.settingsFor(network)
    this.sentPeerOverrides.set(network, peerOverridesKey(peerOverrides))
    this.send({
      type: 'listen',
      network,
      walletId,
      watchAddresses,
      peerOverrides,
    })
    this.startLockWatchSweep()
    this.startRebroadcastLoop()
  }

  // rpc mode has no push streams, so the two things the lock pool used to push
  // are polled here: the masternode list it learned from peers, and the coins a
  // payment request reserves as they arrive.
  private startRpcSession = (network: Network, walletId?: string): void => {
    if (this.rpcNetwork === network && this.lockListenWalletId === walletId && this.rpcMasternodeTimer != null) return
    this.stopRpcSession()
    this.lockListenNetwork = network
    this.lockListenWalletId = walletId
    this.rpcNetwork = network
    locks.info(`listen on ${network} over Dashscan (wallet=${walletId ?? 'none'})`)
    this.startRebroadcastLoop()
    void this.refreshRpcMasternodes()
    this.rpcMasternodeTimer = setInterval(() => {
      void this.refreshRpcMasternodes()
    }, DASHSCAN_MASTERNODE_REFRESH_MS)
    this.rpcMasternodeTimer.unref?.()
    this.rpcLockTimer = setInterval(() => {
      void this.pollIncomingLocks(network, walletId)
    }, DASHSCAN_LOCK_POLL_MS)
    this.rpcLockTimer.unref?.()
    void this.pollIncomingLocks(network, walletId)
  }

  private stopRpcSession = (): void => {
    if (this.rpcMasternodeTimer != null) clearInterval(this.rpcMasternodeTimer)
    if (this.rpcLockTimer != null) clearInterval(this.rpcLockTimer)
    this.rpcMasternodeTimer = null
    this.rpcLockTimer = null
    this.rpcMasternodesInflight = false
    this.rpcLockPollInflight = false
    this.rpcNetwork = null
    this.rpcClient = null
    this.rpcClientNetwork = null
    this.rpcDapiUrlsKey = null
    this.rpcLockedOutpoints.clear()
    this.rpcInstantLockWaits.clear()
  }

  private refreshRpcMasternodes = async (): Promise<void> => {
    if (this.rpcMasternodesInflight) return
    const network = this.rpcNetwork
    if (network == null) return
    this.rpcMasternodesInflight = true
    try {
      const [rows, deployments] = await Promise.all([
        this.dashscan(network).masternodes(),
        this.dashscan(network).deployments().catch(err => {
          locks.warn('deployments unavailable:', err)
          return null
        }),
      ])
      if (this.rpcNetwork !== network || rows.length === 0) return
      const existing = this.listedMasternodes.get(network)
      // No deployment answer means no trustworthy ProUpServ version; keep the
      // previous list or leave this one unset rather than guess.
      if ((deployments == null || deployments.length === 0) && existing == null) return
      const proTxHashes = new Set(rows.map(({proTxHash}) => proTxHash))
      const v24Active = deployments == null || deployments.length === 0
        ? existing?.v24Active ?? false
        : dashscanV24Active(deployments)
      const changed = existing == null || existing.v24Active !== v24Active
        || proTxHashes.size !== existing.proTxHashes.size
        || [...proTxHashes].some(hash => !existing.proTxHashes.has(hash))
      this.listedMasternodes.set(network, {proTxHashes, askedAt: Date.now(), v24Active})
      if (changed) this.onListedMasternodes?.(network)

      const urls = dashscanEvonodeDapiUrls(rows)
      const key = urls.join(',')
      if (key !== this.rpcDapiUrlsKey) {
        this.rpcDapiUrlsKey = key
        this.onEvonodeDapiUrls?.(network, urls)
      }
    } catch (err) {
      locks.warn(`masternode list refresh on ${network} failed:`, err)
    } finally {
      this.rpcMasternodesInflight = false
    }
  }

  private pollIncomingLocks = async (network: Network, walletId?: string): Promise<void> => {
    if (walletId == null || this.paymentRequestDAO == null || this.rpcLockPollInflight) return
    this.rpcLockPollInflight = true
    try {
      const addresses = await this.paymentRequestDAO.getLockIncomingAddresses(walletId)
      if (addresses.size === 0) return
      const utxos = await this.dashscan(network).addressesUtxo([...addresses])
      let changed = false
      for (const utxo of utxos) {
        if (utxo.prevTxHash == null || utxo.vOutIndex == null) continue
        const outpoint = `${utxo.prevTxHash}:${utxo.vOutIndex}`
        if (this.rpcLockedOutpoints.has(outpoint)) continue
        await this.transactionDAO.setUtxoLocked(walletId, utxo.prevTxHash, utxo.vOutIndex, true)
        this.rpcLockedOutpoints.add(outpoint)
        changed = true
      }
      if (changed) this.markWalletDataChanged(walletId)
    } catch (err) {
      locks.warn('incoming lock poll failed:', err)
    } finally {
      this.rpcLockPollInflight = false
    }
  }

  private startLockWatchSweep(): void {
    if (this.lockWatchSweepTimer) return
    this.lockWatchSweepTimer = setInterval(() => {
      this.refreshWatchedTxids().catch(err =>
        log.error('lock watch sweep failed:', err))
    }, LOCK_WATCH_SWEEP_INTERVAL_MS)
    this.lockWatchSweepTimer.unref?.()
  }

  private stopLockWatchSweep(): void {
    if (!this.lockWatchSweepTimer) return
    clearInterval(this.lockWatchSweepTimer)
    this.lockWatchSweepTimer = null
  }

  // Arm lock capture for a txid. Without this the utility process never issues
  // the getdata an ISDLOCK inv requires, so the lock is seen and dropped.
  watchForInstantLock = (txid: string): void => {
    if (!this.child) return
    this.armedLockTxids.set(txid, Date.now())
    this.send({type: 'watchTxs', mode: 'add', txids: [txid]})
  }

  // Null if no isdlock arrives within timeoutMs.
  //
  // Arms the txid itself rather than trusting the caller to have done it: a
  // funding resumed after a restart reaches here with a watch set the new child
  // process never received, and an unarmed tx has its lock seen and dropped.
  // Arming also lifts the worker's chainlock gate, which is what feeds
  // waitForChainLock in rpc mode.
  waitForInstantLock = (txid: string, timeoutMs: number): Promise<string | null> => {
    const cached = this.instantLocks.get(txid)
    if (cached) return Promise.resolve(cached)
    if (this.isRpcMode()) {
      return this.transportNetwork()
        .then(network => this.startRpcInstantLockWait(network, txid, timeoutMs, true))
        .catch(err => {
          locks.warn(`islock wait for ${txid} failed:`, err)
          return null
        })
    }
    if (!this.armedLockTxids.has(txid)) this.watchForInstantLock(txid)
    return new Promise<string | null>(resolve => {
      let done = false
      const finish = (hex: string | null): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        const arr = this.instantLockWaiters.get(txid)
        if (arr) {
          const i = arr.indexOf(onLock)
          if (i >= 0) arr.splice(i, 1)
          if (arr.length === 0) this.instantLockWaiters.delete(txid)
        }
        resolve(hex)
      }
      const onLock = (hex: string): void => finish(hex)
      // Deliberately does not disarm: an unanswered islock does not mean the
      // funding is over, and emptying the watch set here would also shut off
      // the worker's chainlock stream, which the caller may still be waiting
      // on. The TTL sweep expires the arm instead.
      const timer = setTimeout(() => finish(null), timeoutMs)
      timer.unref?.()
      const arr = this.instantLockWaiters.get(txid) ?? []
      arr.push(onLock)
      this.instantLockWaiters.set(txid, arr)
    })
  }

  hasInstantLock = (txid: string): boolean => this.instantLocks.has(txid)

  private recordChainLock(network: Network, height: number): void {
    if (height <= (this.chainlockedHeights.get(network) ?? 0)) return
    this.chainlockedHeights.set(network, height)

    const woken: number[] = []
    for (const waiter of this.chainLockWaiters) {
      if (waiter.network !== network || height < waiter.minHeight) continue
      this.chainLockWaiters.delete(waiter)
      woken.push(waiter.minHeight)
      waiter.notify(height)
    }

    // Silent while nobody is waiting — the child already logs every clsig. This
    // line is the only place the crossing into main is observable.
    if (woken.length > 0) {
      locks.info(`chainlock h=${height} woke ${woken.length} waiter(s) for h>=${Math.min(...woken)}`)
    }
  }

  chainlockedHeight = (network: Network): number => this.chainlockedHeights.get(network) ?? 0

  // Resolves with the chainlocked height once it reaches minHeight, or null on
  // timeout. Fed by the lock pool's clsig stream, which is up in both connection
  // modes — so this answers locally what polling DAPI for coreChainLockedHeight
  // asks a remote service for.
  //
  // A chainlock only ever moves forward, so an already-passed height resolves
  // without waiting for the next block.
  waitForChainLock = (network: Network, minHeight: number, timeoutMs: number): Promise<number | null> => {
    const seen = this.chainlockedHeights.get(network) ?? 0
    if (seen >= minHeight) return Promise.resolve(seen)

    return new Promise<number | null>(resolve => {
      const waiter = {network, minHeight, notify: (height: number): void => {
        clearTimeout(timer)
        resolve(height)
      }}
      const timer = setTimeout(() => {
        this.chainLockWaiters.delete(waiter)
        resolve(null)
      }, timeoutMs)
      timer.unref?.()
      this.chainLockWaiters.add(waiter)
    })
  }

  isSyncedFor(walletId: string): boolean {
    return this.status.phase === 'synced' && this.status.walletId === walletId
  }

  // One queue for all cursor and block writes: cursorAdvanced lands right
  // after the scan's last blockApplied, and overtaking an in-flight or
  // retrying write would move the resume marker past data that never landed.
  // Returns the task's own settlement so a caller can order on it; the queue
  // tail swallows the rejection either way.
  private enqueuePersist(task: () => Promise<void>): Promise<void> {
    const run = this.persistQueue.catch(() => undefined).then(task)
    this.persistQueue = run.catch(err => log.error('persist task failed:', err))
    return run
  }

  private persistAppliedBlock = (block: AppliedBlock): void => {
    this.enqueuePersist(() => this.writeAppliedBlock(block))
  }

  private async writeAppliedBlock(block: AppliedBlock): Promise<void> {
    for (let attempt = 0; attempt < PERSIST_ATTEMPTS; attempt++) {
      if (attempt > 0) await new Promise(resolve => setTimeout(resolve, PERSIST_RETRY_MS))
      try {
        const advanceCursor = this.cursorGate.allowsBlockCursor(block.walletId, block.height)
        await this.transactionDAO.applyBlock(block, {advanceCursor})
        await this.lockIncoming(block.walletId, block.txs)
        this.markWalletDataChanged(block.walletId)
        this.cursorGate.succeed(block.walletId, block.height)
        if (!this.cursorGate.hasFailures()) this.persistenceError = null
        if (block.txs.length > 0) this.notifyWalletActivity(block.walletId)
        return
      } catch (err) {
        if (attempt < PERSIST_ATTEMPTS - 1) continue
        this.cursorGate.fail(block.walletId, block.height)
        const message = err instanceof Error ? err.message : String(err)
        const heldAt = this.cursorGate.lowestFailed(block.walletId)! - 1
        this.persistenceError =
          `Block ${block.height} could not be saved (${message}). Sync is held at height ${heldAt} ` +
          'and will rescan from there on the next start.'
        log.error(`applyBlock failed permanently at h=${block.height}:`, err)
      }
    }
  }

  // Never past the lowest height whose write failed: everything the cursor
  // passes is skipped by the next scan.
  private async advanceCursorGated(walletId: string, height: number): Promise<void> {
    const target = this.cursorGate.allowedHeight(walletId, height)
    if (target == null) return
    await this.transactionDAO.advanceCursor(walletId, target).catch(err =>
      log.error('advanceCursor failed:', err)
    )
  }

  private notifyWalletActivity(walletId: string): void {
    if (this.onWalletActivity == null || this.activityDebounce != null) return
    this.activityDebounce = setTimeout(() => {
      this.activityDebounce = null
      this.onWalletActivity?.(walletId)
    }, 3_000)
    this.activityDebounce.unref?.()
  }

  hasSyncProgress = async (walletId: string): Promise<boolean> => {
    const cursor = await this.transactionDAO.getCursor(walletId)
    return cursor !== null
  }

  // The only way a locally-signed transaction reaches the network, in both
  // connection modes. p2p goes over the lock pool; rpc hands it to Dashscan.
  // `resend` is a tx already broadcast once: peers announce a tx a single time, so
  // one they hold can show no witness, and that timeout is not a rejection.
  broadcastTransaction = async (txHex: string, policy?: BroadcastPolicyOverrides, resend = false): Promise<BroadcastResult> => {
    if (this.isRpcMode()) {
      const result = await this.broadcastViaDashscan(txHex, !resend)
      await this.recordOptimisticSpend(txHex).catch(err =>
        log.error('recordOptimisticSpend failed:', err))
      return result
    }
    // Re-forks the utility process if it died since the last send.
    if (this.lockListenNetwork) {
      await this.startLockListen(this.lockListenNetwork, this.lockListenWalletId)
    }
    if (!this.child) {
      throw new Error('broadcastTransaction: p2p transport not started — no wallet selected')
    }
    const requestId = randomUUID()
    const txid = txidFromHex(txHex)
    if (txid) this.watchForInstantLock(txid)
    const result = await new Promise<BroadcastResult>((resolve, reject) => {
      this.pendingBroadcasts.set(requestId, ({ok, result, errorMessage}) => {
        if (ok) {
          resolve(result)
        } else {
          if (resend) log.debug(`re-sent ${txid ?? '(unparsed)'} while it waits for a block: ${errorMessage}`)
          else log.error(`broadcast rejected ${txid ?? '(unparsed)'}: ${errorMessage}`)
          const err = new Error(errorMessage ?? 'broadcastTransaction failed') as Error & {result: BroadcastResult}
          err.result = result
          reject(err)
        }
      })
      this.send({type: 'broadcast', requestId, txHex, policy})
    })

    // A lock observed inside the session reaches the cache here; the watcher's
    // txInstantLocked event is the other path and either may land first.
    if (result.islockHex) this.recordInstantLock(result.txid, result.islockHex)

    // Recorded optimistically so the UTXO set reflects the spend immediately;
    // the cfilter scan reconciles it on confirmation. Best-effort — a record
    // failure must not turn a successful broadcast into an error.
    if (result.peersDelivered.length > 0) {
      await this.recordOptimisticSpend(txHex).catch(err =>
        log.error('recordOptimisticSpend failed:', err))
    }
    return result
  }

  private async broadcastViaDashscan(txHex: string, watchLock: boolean): Promise<BroadcastResult> {
    const network = await this.transportNetwork()
    const txid = watchLock ? txidFromHex(txHex) : undefined
    if (txid != null) {
      // Subscribe before the tx exists; the SSE route has no getislocks catch-up.
      void this.startRpcInstantLockWait(network, txid, DASHSCAN_SSE_WAIT_MS, false)
    }
    const startedAt = Date.now()
    const broadcastTxid = await this.dashscan(network).broadcast(txHex)
    return {
      txid: broadcastTxid,
      peersInvited: 1,
      peersAcked: ['dashscan'],
      peersDelivered: ['dashscan'],
      peersPropagated: ['dashscan'],
      instantLocked: false,
      islockHex: null,
      lockLatencyMs: null,
      waitedForLock: false,
      rejections: [],
      durationMs: Date.now() - startedAt,
    }
  }

  // ── pending-tx upkeep ──────────────────────────────────────────────────────

  private startRebroadcastLoop(): void {
    if (this.rebroadcastTimer) return
    this.rebroadcastTimer = setInterval(() => {
      this.rebroadcastPending().catch(err =>
        log.error('rebroadcastPending failed:', err))
    }, REBROADCAST_INTERVAL_MS)
    this.rebroadcastTimer.unref?.()
  }

  private stopRebroadcastLoop(): void {
    if (!this.rebroadcastTimer) return
    clearInterval(this.rebroadcastTimer)
    this.rebroadcastTimer = null
  }

  // Guards against poor propagation and mempool eviction silently dropping a tx
  // while it waits for a block. Instant-locked txs are final and skipped.
  private async rebroadcastPending(): Promise<void> {
    if (!this.lockListenWalletId || this.rpcRebroadcastInflight) return
    this.rpcRebroadcastInflight = true
    try {
      const pending = await this.transactionDAO.getPendingTxs(this.lockListenWalletId, Date.now() - PENDING_TX_TTL_MS)

      if (this.isRpcMode()) {
        const network = this.rpcNetwork
        if (network == null) return
        // No cfilter scan will move an rpc row off block_height 0, so the index
        // is what keeps a confirmed send from being re-pushed until the TTL.
        for (const p of pending) {
          if (p.instantLocked || !p.isLocal) continue
          const tx = await this.dashscan(network).transaction(p.txid).catch(() => null)
          if (tx?.instantLock != null) this.recordInstantLock(p.txid, tx.instantLock)
          if (tx != null && ((tx.confirmations ?? 0) > 0 || tx.chainLocked || tx.instantLock != null)) continue
          const hex = Buffer.from(p.raw).toString('hex')
          this.broadcastTransaction(hex, undefined, true).catch(() => { /* best-effort re-push */ })
        }
        return
      }

      if (!this.child) return
      for (const p of pending) {
        if (p.instantLocked || !p.isLocal) continue
        const hex = Buffer.from(p.raw).toString('hex')
        this.broadcastTransaction(hex, undefined, true).catch(() => { /* best-effort re-push */ })
      }
      await this.refreshWatchedTxids()
    } finally {
      this.rpcRebroadcastInflight = false
    }
  }

  // Reinstall the worker's isdlock watch set: unconfirmed local txs from SQL,
  // plus txids armed directly. Also covers the "all confirmed → stop fetching
  // isdlocks" case, where no broadcast fires above.
  //
  // Armed entries expire: a tx that never got a lock would otherwise keep the
  // worker fetching isdlock objects for the life of the process.
  private async refreshWatchedTxids(): Promise<void> {
    if (!this.child) return
    const cutoff = Date.now() - LOCK_WATCH_TTL_MS
    const txids = new Set<string>()
    for (const [txid, armedAt] of this.armedLockTxids) {
      if (armedAt < cutoff) this.armedLockTxids.delete(txid)
      else txids.add(txid)
    }
    if (this.lockListenWalletId) {
      const pending = await this.transactionDAO.getPendingTxs(this.lockListenWalletId, Date.now() - PENDING_TX_TTL_MS)
      for (const p of pending) if (!p.instantLocked) txids.add(p.txid)
    }
    this.send({type: 'watchTxs', mode: 'replace', txids: [...txids]})
  }

  // Records a just-broadcast tx as pending: inputs become spent (dropping out
  // of getUtxos) and outputs including change become spendable, pre-confirmation.
  // The wallet is resolved here rather than read off the running sync: rpc mode
  // may have no sync at all, and its utxo source needs this record to stop
  // offering the coins this transaction just spent.
  private async recordOptimisticSpend(txHex: string): Promise<void> {
    const wallet = this.activeWalletId != null
      ? await this.walletDAO.getWalletById(this.activeWalletId)
      : await this.walletDAO.getSelectedWallet()
    if (wallet == null) return
    const {walletId, network} = wallet
    let tx: SDKTransaction
    try {
      tx = SDKTransaction.fromHex(txHex)
    } catch (err) {
      log.error('optimistic record: failed to parse tx hex:', err)
      return
    }
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const ours = new Set([...grouped.receiving, ...grouped.change, ...grouped.dashPay ?? []].map(a => a.address))
    const label = network === 'mainnet' ? 'Mainnet' : 'Testnet'
    const applied: AppliedTx = {
      txid: tx.hash(),
      raw: tx.bytes(),
      inputs: tx.inputs.map((input, vin) => ({
        vin,
        prevTxid: input.txId,
        prevVout: input.vOut,
        sequence: input.sequence,
      })),
      outputs: tx.outputs.map((output, vout) => {
        const address = output.getAddress(label) ?? null
        return {
          vout,
          address,
          satoshis: output.satoshis.toString(),
          isMine: address != null && ours.has(address),
        }
      }),
    }
    await this.recordPendingTx(walletId, applied, true)
    this.markWalletDataChanged(walletId)
  }

  // A broadcast session hands over its lock before the spend is recorded, and a
  // peer announces an islock once, so a lock already cached is written with the row.
  private async recordPendingTx(walletId: string, tx: AppliedTx, isLocal: boolean): Promise<void> {
    await this.transactionDAO.recordPendingTx(walletId, tx, isLocal)
    if (this.instantLocks.has(tx.txid)) await this.transactionDAO.markInstantLocked(tx.txid)
  }

  // A payment the lock pool saw in the mempool. Recorded unconfirmed so the
  // balance moves immediately, then armed so its isdlock marks it final.
  private async recordIncomingTx(walletId: string, tx: AppliedTx): Promise<void> {
    await this.recordPendingTx(walletId, tx, false)
    await this.lockIncoming(walletId, [tx])
    this.markWalletDataChanged(walletId)
    const received = tx.outputs.filter(o => o.isMine).reduce((sum, o) => sum + BigInt(o.satoshis), 0n)
    log.info(`incoming tx ${tx.txid} recorded unconfirmed (+${received} duffs)`)
    this.watchForInstantLock(tx.txid)
    this.notifyWalletActivity(walletId)
  }

  // A payment request can reserve its address for receiving only: every coin
  // that arrives there is locked, and lifting it is per outpoint.
  private async lockIncoming(walletId: string, txs: AppliedTx[]): Promise<void> {
    if (this.paymentRequestDAO == null || txs.length === 0) return
    const addresses = await this.paymentRequestDAO.getLockIncomingAddresses(walletId)
    if (addresses.size === 0) return
    for (const tx of txs) {
      for (const output of tx.outputs) {
        if (!output.isMine || output.address == null || !addresses.has(output.address)) continue
        await this.transactionDAO.setUtxoLocked(walletId, tx.txid, output.vout, true)
      }
    }
  }

  resetSync = async (network: 'mainnet' | 'testnet'): Promise<void> => {
    log.info(`reset ${network} — stopping the utility process and wiping chain.db and scanned rows`)
    await this.shutdown()
    // Queued writes outlive the child: one still retrying here would land after
    // the wipe, re-creating the cursor at its block's height so the next scan
    // skips everything below it.
    await this.persistQueue
    const chainDbPath = dataPath(ChainStorageFilename, network)
    await rmWithRetry(chainDbPath)
    await this.transactionDAO.resetSyncDataByNetwork(network)
  }

  shutdown = async (): Promise<void> => {
    this.stopLockWatchSweep()
    this.stopRebroadcastLoop()
    this.stopRpcSession()
    if (!this.child) return
    log.info('shutting down the utility process')
    const child = this.child
    const exited = new Promise<void>((resolve) => {
      child.once('exit', () => resolve())
    })
    // A hard kill leaves the LevelDB lock held until the OS reaps the process,
    // which can block the next launch's open.
    this.send({ type: 'stop' })
    await this.waitForPhase('stopped', 3000)
    child.kill()
    await exited
    this.child = null
    this.activeWalletId = null
    this.status = {
      phase: 'stopped',
      network: null,
      walletId: null,
      tipHeight: 0,
      tipHash: null,
      estimatedChainHeight: 0,
      cfheadersHeight: 0,
      cfilterScanHeight: 0,
      matchedBlocksPending: 0,
      peerCount: 0,
      filterCapablePeerCount: 0,
      lockPeerCount: 0,
      peerMode: null,
      phaseEtaMs: null,
      lastError: null,
      updatedAt: Date.now(),
    }
  }
}

function toWatchAddress(a: Address): WatchAddress {
  return {address: a.address, index: a.index, isChange: a.isChange, isUsed: a.isUsed}
}

function watchAddressesOf(grouped: GroupedAddresses): WatchAddress[] {
  return [
    ...[...grouped.receiving, ...grouped.change].map(toWatchAddress),
    ...(grouped.dashPay ?? []).map(a => ({...toWatchAddress(a), index: DASHPAY_WATCH_INDEX})),
  ]
}

function txidFromHex(txHex: string): string | undefined {
  try {
    return SDKTransaction.fromHex(txHex).hash()
  } catch {
    return undefined
  }
}

async function rmWithRetry(target: string, attempts = 6, delayMs = 250): Promise<void> {
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      await fs.promises.rm(target, { recursive: true, force: true })
      return
    } catch (err) {
      lastError = err
      if (i < attempts - 1) await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }
  throw lastError
}
