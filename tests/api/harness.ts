import {vi} from 'vitest'
import {Knex} from 'knex'
import {CreateWalletHandler} from '../../src/main/src/api/wallet/createWallet'
import {WalletService} from '../../src/main/src/services/wallet/WalletService'
import {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import {ApplicationService} from '../../src/main/src/services/app/ApplicationService'
import {PlatformWorkerService} from '../../src/main/src/services/platform/PlatformWorkerService'
import {ShieldedService} from '../../src/main/src/services/platform/ShieldedService'
import {WalletDAO} from '../../src/main/src/database/WalletDAO'
import {AddressDAO} from '../../src/main/src/database/AddressDAO'
import {IdentityDAO} from '../../src/main/src/database/IdentityDAO'
import {DashPayCache} from '../../src/main/src/database/DashPayCache'
import {PlatformAddressDAO} from '../../src/main/src/database/PlatformAddressDAO'
import {MasternodeKeyDAO} from '../../src/main/src/database/MasternodeKeyDAO'
import {MasternodeDAO} from '../../src/main/src/database/MasternodeDAO'
import {MasternodeIdentityDAO} from '../../src/main/src/database/MasternodeIdentityDAO'
import {TransactionDAO} from '../../src/main/src/database/TransactionDAO'
import {PaymentRequestDAO} from '../../src/main/src/database/PaymentRequestDAO'
import {CoreDiscoveryService} from '../../src/main/src/services/core/CoreDiscoveryService'
import {CoreDiscoveryProcess} from '../../src/main/src/processes/CoreDiscoveryProcess'
import {PrevOutResolver} from '../../src/main/src/providers/PrevOutResolver'
import {WalletCredentialsService} from '../../src/main/src/services/wallet/WalletCredentialsService'
import {IdentityService} from '../../src/main/src/services/platform/IdentityService'
import {CoreLockService} from '../../src/main/src/services/core/CoreLockService'
import {WalletProviderFactory} from '../../src/main/src/providers/WalletProviderFactory'
import {Preferences} from '../../src/main/src/preferences'
import {getKnex, migrateKnex} from '../../src/main/src/utils'

export const VALID_SEEDPHRASE = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
export const PASSWORD = 'password123'
// Production calibrates this per machine; a low count keeps PBKDF2 off the
// critical path of every test.
const TEST_PBKDF2_ITERATIONS = 1_000

export interface Harness {
  knex: Knex
  walletDAO: WalletDAO
  masternodeKeyDAO: MasternodeKeyDAO
  masternodeIdentityDAO: MasternodeIdentityDAO
  addressDAO: AddressDAO
  identityDAO: IdentityDAO
  transactionDAO: TransactionDAO
  paymentRequestDAO: PaymentRequestDAO
  walletService: WalletService
  walletSyncService: WalletSyncService
  providers: WalletProviderFactory
  coreDiscoveryService: CoreDiscoveryService
  coreDiscovery: CoreDiscoveryProcess
  prevOutService: PrevOutResolver
  coreLockService: CoreLockService
  walletCredentialsService: WalletCredentialsService
  identityService: IdentityService
  platformWorkerService: PlatformWorkerService
  dashPayCache: DashPayCache
  applicationService: ApplicationService
  createWalletHandler: CreateWalletHandler
  request: ReturnType<typeof vi.fn>
}

// Wires the real service graph against an in-memory database, with the two
// edges that would leave the process stubbed: the platform worker (never
// forked) and shielded address derivation (needs the prover).
export async function harness(): Promise<Harness> {
  const knex = getKnex()
  await migrateKnex(knex)

  const walletDAO = new WalletDAO(knex)
  const dashPayCache = new DashPayCache()
  const addressDAO = new AddressDAO(knex, dashPayCache)
  const identityDAO = new IdentityDAO(knex)
  const transactionDAO = new TransactionDAO(knex)
  const paymentRequestDAO = new PaymentRequestDAO(knex)

  // p2p mode keeps address discovery on the local SQL store, so nothing in a
  // test reaches for the Dashscan API.
  const preferences = Preferences.default()
  preferences.general.connectionType = 'p2p'
  const applicationService = new ApplicationService(preferences)
  const walletSyncService = new WalletSyncService(walletDAO, addressDAO, transactionDAO, preferences, paymentRequestDAO)

  const request = vi.fn().mockResolvedValue({identities: [], nextFreeIndex: 0})
  const platform = {request} as unknown as PlatformWorkerService
  const shieldedService = {getAddresses: vi.fn().mockResolvedValue([])} as unknown as ShieldedService

  const prevOutService = new PrevOutResolver(walletDAO, transactionDAO)
  const masternodeDAO = new MasternodeDAO(knex)
  const providers = new WalletProviderFactory(walletDAO, addressDAO, transactionDAO, preferences, walletSyncService, prevOutService, masternodeDAO, {countryCode: () => null})
  const coreDiscoveryService = new CoreDiscoveryService(walletDAO, addressDAO, identityDAO, dashPayCache, transactionDAO, providers)
  const coreDiscovery = new CoreDiscoveryProcess(coreDiscoveryService, walletSyncService)
  const coreLockService = new CoreLockService(walletDAO, addressDAO, providers, preferences)

  const masternodeKeyDAO = new MasternodeKeyDAO(knex)
  const masternodeIdentityDAO = new MasternodeIdentityDAO(knex)
  const walletCredentialsService = new WalletCredentialsService(walletDAO, addressDAO, new PlatformAddressDAO(knex), masternodeKeyDAO, TEST_PBKDF2_ITERATIONS)
  const identityService = new IdentityService(walletDAO, identityDAO, masternodeIdentityDAO, dashPayCache, platform)

  const walletService = new WalletService(
    walletDAO, addressDAO, transactionDAO, paymentRequestDAO, identityDAO, masternodeKeyDAO, masternodeDAO,
    providers, preferences, TEST_PBKDF2_ITERATIONS,
  )

  return {
    knex,
    walletDAO,
    masternodeKeyDAO,
    masternodeIdentityDAO,
    addressDAO,
    identityDAO,
    transactionDAO,
    paymentRequestDAO,
    walletService,
    walletSyncService,
    providers,
    coreDiscoveryService,
    coreDiscovery,
    prevOutService,
    coreLockService,
    walletCredentialsService,
    identityService,
    platformWorkerService: platform,
    dashPayCache,
    applicationService,
    createWalletHandler: new CreateWalletHandler(walletService, shieldedService, coreDiscovery, walletSyncService, platform),
    request,
  }
}
