import type {Knex} from 'knex'
import {registerWalletIpc} from './bootstrap/ipc'
import {createServices} from './bootstrap/services'
import {openStorage} from './bootstrap/storage'
import {createWalletRuntime} from './bootstrap/walletRuntime'
import type {GeoIPService} from './services/app/GeoIPService'
import type {WalletSyncService} from './services/core/WalletSyncService'
import type {PlatformWorkerService} from './services/platform/PlatformWorkerService'

export class WalletBackend {
  private knex?: Knex
  private geoIPService?: GeoIPService
  private walletSyncService?: WalletSyncService
  private platformWorkerService?: PlatformWorkerService
  private walletRuntime?: ReturnType<typeof createWalletRuntime>

  async start(): Promise<void> {
    const storage = await openStorage()
    this.knex = storage.knex
    const services = createServices(storage)
    this.geoIPService = services.geoIPService
    this.walletSyncService = services.walletSyncService
    this.platformWorkerService = services.platformWorkerService

    services.geoIPService.start()
    services.platformWorkerService.start()
    const runtime = createWalletRuntime(services)
    this.walletRuntime = runtime
    runtime.startWarmup()
    registerWalletIpc(services, runtime.beginWalletSession)
    services.applicationService.markReady()
  }

  async shutdown(): Promise<void> {
    this.walletRuntime?.dispose()
    this.geoIPService?.shutdown()
    await this.walletSyncService?.shutdown()
    await this.platformWorkerService?.shutdown()
    // An in-flight sqlite3 query finishing during Node environment teardown
    // aborts the process, so close the pool only after its pending queries.
    await this.knex?.destroy()
  }
}
