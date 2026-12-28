import type {MasternodeService} from '../services/core/MasternodeService'
import type {WalletSyncService} from '../services/core/WalletSyncService'
import {MasternodeNotListedError, type MasternodeUpdateContext} from '../types/Masternode'

export class MasternodeDiscoveryProcess {
  private readonly inflight = new Map<string, Promise<void>>()

  constructor(
    private readonly masternodes: MasternodeService,
    private readonly sync: WalletSyncService,
  ) {}

  discover(walletId: string): Promise<void> {
    const existing = this.inflight.get(walletId)
    if (existing != null) return existing
    const run = this.run(walletId).finally(() => this.inflight.delete(walletId))
    this.inflight.set(walletId, run)
    return run
  }

  // A key change or a new list may have arrived after the current pass read its inputs.
  rediscover(walletId: string): Promise<void> {
    const existing = this.inflight.get(walletId)
    if (existing == null) return this.discover(walletId)
    return existing.catch(() => {}).then(() => this.discover(walletId))
  }

  async ensureDiscovered(walletId: string, waitForRunning = true): Promise<void> {
    if (!waitForRunning && this.inflight.has(walletId)) return
    if (await this.masternodes.getMasternodes(walletId) == null) await this.discover(walletId)
  }

  async prepareUpdate<T>(
    walletId: string,
    prepare: (context: MasternodeUpdateContext) => Promise<T>,
  ): Promise<T> {
    await this.ensureDiscovered(walletId)
    const context = await this.masternodes.providerTxContext(walletId)
    try {
      return await prepare({...context, walletId, list: this.sync.getListedMasternodes(context.network)})
    } catch (error) {
      if (error instanceof MasternodeNotListedError) this.sync.refreshListedMasternodes()
      throw error
    }
  }

  private async run(walletId: string): Promise<void> {
    const scan = await this.masternodes.scan(walletId)
    if (scan == null) return
    const {existing, unsettled} = this.masternodes.reconcile(scan, this.sync.getListedMasternodes(scan.network))
    if (unsettled) this.sync.refreshListedMasternodes()
    const watch = await this.masternodes.prepareWatch(walletId, scan.network, existing)
    if (watch == null) return
    const followed = await scan.provider.watchMasternodes(watch.owned, watch.fresh)
    await this.masternodes.saveDiscovery(walletId, watch, followed)
  }
}
