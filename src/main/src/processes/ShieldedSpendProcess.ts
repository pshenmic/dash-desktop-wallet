import type {PlatformPayload} from '../../platform/types/messages'
import type {PlatformHistoryService} from '../services/platform/PlatformHistoryService'
import type {PlatformWorkerService} from '../services/platform/PlatformWorkerService'
import type {ShieldedService} from '../services/platform/ShieldedService'
import type {WalletService} from '../services/wallet/WalletService'
import type {Network} from '../types/Network'
import type {ShieldedSpendRequest, ShieldedSpendState} from '../types/Shielded'
import {Logger} from '../utils/logger'

const log = new Logger('shielded')

export class ShieldedSpendProcess {
  private readonly states = new Map<string, ShieldedSpendState>()

  constructor(
    private readonly wallets: WalletService,
    private readonly shielded: ShieldedService,
    private readonly platform: PlatformWorkerService,
    private readonly history: PlatformHistoryService,
  ) {}

  getState(walletId: string): ShieldedSpendState {
    const current = this.states.get(walletId)
    return current == null
      ? {phase: 'idle', fetched: 0, total: 0, stHash: null, identityId: null, error: null}
      : {...current}
  }

  async start(walletId: string, password: string, request: ShieldedSpendRequest): Promise<ShieldedSpendState> {
    const current = this.states.get(walletId)
    if (current?.phase === 'syncing' || current?.phase === 'proving' || current?.phase === 'broadcasting') {
      return {...current}
    }

    const state: ShieldedSpendState = {
      phase: 'syncing', fetched: 0, total: 0, stHash: null, identityId: null, error: null,
    }
    this.states.set(walletId, state)

    // IPC returns after preparation. The same unlock covers proving and post-spend note recovery.
    const started = Promise.withResolvers<ShieldedSpendState>()
    void this.wallets.withUnlockedWallet(walletId, password, async unlocked => {
      const payload = await this.shielded.prepareSpend(unlocked, request, (fetched, total) => {
        state.fetched = fetched
        state.total = total
      })
      started.resolve({...state})
      await this.run(walletId, unlocked.wallet.network, state, payload)
    }, false).catch(error => {
      log.error(`${state.phase} failed:`, error)
      state.phase = 'error'
      state.error = error instanceof Error ? error.message : String(error)
      started.resolve({...state})
    })
    return started.promise
  }

  private async run(
    walletId: string,
    network: Network,
    state: ShieldedSpendState,
    payload: PlatformPayload<'spend'>,
  ): Promise<void> {
    const spent: number[] = []
    const {stHash, identityId} = await this.platform.request('spend', network, payload, {
      onProgress: phase => {
        if (phase === 'proving') state.phase = 'proving'
        if (phase === 'broadcasting' || phase === 'awaitingResult') state.phase = 'broadcasting'
      },
      onNotesSpent: indexes => {
        spent.push(...indexes)
        this.shielded.markNotesSpent(walletId, indexes).catch(error =>
          log.error('failed to record spent notes', error))
      },
    })
    state.stHash = stHash
    state.identityId = identityId
    state.phase = 'done'
    const record = await this.shielded.buildSpendRecord(walletId, stHash, payload, spent, identityId)
    if (record != null) {
      await this.history.recordShieldedSend(walletId, record)
        .catch(e => log.error('failed to record a sent shielded transition', e))
    }
    await this.shielded.refreshNotes(walletId, network, payload.seed)
    if (payload.identityIndex != null && identityId != null) {
      this.shielded.persistCreatedIdentity({walletId, network, identityIndex: payload.identityIndex}, identityId)
        .catch(error => log.error('failed to persist identity created from the pool', error))
    }
  }
}
