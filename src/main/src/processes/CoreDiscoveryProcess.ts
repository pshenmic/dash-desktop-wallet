import {DISCOVERY_INTERVAL_MS} from '../constants/addresses'
import type {CoreDiscoveryService} from '../services/core/CoreDiscoveryService'
import type {WalletSyncService} from '../services/core/WalletSyncService'

export class CoreDiscoveryProcess {
  private readonly inflight = new Map<string, Promise<void>>()
  private readonly lastXpubScanAt = new Map<string, number>()

  constructor(
    private readonly discovery: CoreDiscoveryService,
    private readonly sync: WalletSyncService,
  ) {}

  discoverCoreAddresses(walletId: string): Promise<void> {
    const existing = this.inflight.get(walletId)
    if (existing) return existing
    const run = this.run(walletId).finally(() => this.inflight.delete(walletId))
    this.inflight.set(walletId, run)
    return run
  }

  // An in-flight scan may still be reading from the previous connection mode.
  rediscoverCoreAddresses(walletId: string): Promise<void> {
    const existing = this.inflight.get(walletId)
    if (existing == null) return this.discoverCoreAddresses(walletId)
    return existing.catch(() => {}).then(() => this.discoverCoreAddresses(walletId))
  }

  async ensureXpubAddressWindow(walletId: string): Promise<void> {
    const recent = (): boolean => {
      const last = this.lastXpubScanAt.get(walletId)
      return last != null && Date.now() - last < DISCOVERY_INTERVAL_MS
    }
    if (recent()) return
    const existing = this.inflight.get(walletId)
    if (existing != null) {
      await existing
      if (recent()) return
    }
    await this.rediscoverCoreAddresses(walletId)
  }

  private async run(walletId: string): Promise<void> {
    for await (const batch of this.discovery.scan(walletId)) {
      if ('fromHeight' in batch) {
        await this.sync.addWatchAddresses(walletId, batch.addresses, {fromHeight: batch.fromHeight})
        continue
      }
      // Reaching the tip alone cannot exclude pre-tip history on the next gap batch.
      if (batch.addresses.length > 0) {
        await this.sync.addWatchAddresses(walletId, batch.addresses)
      } else if (this.sync.isSyncedFor(walletId)) {
        await this.discovery.markInitialScanComplete(walletId)
      }
      if (batch.scannedXpub) this.lastXpubScanAt.set(walletId, Date.now())
    }
  }
}
