import {ApplicationService} from '../services/app/ApplicationService'
import {ContactService} from '../services/app/ContactService'
import {GeoIPService} from '../services/app/GeoIPService'
import {LogService} from '../services/app/LogService'
import {RatesService} from '../services/app/RatesService'
import {CoreDiscoveryService} from '../services/core/CoreDiscoveryService'
import {CoreLockService} from '../services/core/CoreLockService'
import {CorePrevOutService} from '../services/core/CorePrevOutService'
import {CoreTransactionService} from '../services/core/CoreTransactionService'
import {GovernanceService} from '../services/core/GovernanceService'
import {MasternodeService} from '../services/core/MasternodeService'
import {WalletSyncService} from '../services/core/WalletSyncService'
import {AssetLockService} from '../services/platform/AssetLockService'
import {ContestedResourceService} from '../services/platform/ContestedResourceService'
import {IdentityRegistrationService} from '../services/platform/IdentityRegistrationService'
import {IdentityService} from '../services/platform/IdentityService'
import {PlatformAddressService} from '../services/platform/PlatformAddressService'
import {PlatformHistoryService} from '../services/platform/PlatformHistoryService'
import {PlatformTransferService} from '../services/platform/PlatformTransferService'
import {PlatformWorkerService} from '../services/platform/PlatformWorkerService'
import {ShieldedService} from '../services/platform/ShieldedService'
import {FeeService} from '../services/wallet/FeeService'
import {PaymentRequestService} from '../services/wallet/PaymentRequestService'
import {WalletCredentialsService} from '../services/wallet/WalletCredentialsService'
import {WalletService} from '../services/wallet/WalletService'
import {WalletProviderFactory} from '../providers/WalletProviderFactory'
import {GEOIP_FOLDER_NAME} from '../constants/geoip'
import {LogsFolderName} from '../constants/app'
import {dataPath} from '../utils/dataPath'
import type {Storage} from './storage'

export function createServices(storage: Storage) {
  const {preferences, calibratedIterations, dashPayCache, daos} = storage

  const geoIPService = new GeoIPService(dataPath(GEOIP_FOLDER_NAME))
  const walletSyncService = new WalletSyncService(
    daos.wallet, daos.address, daos.transaction, preferences, daos.paymentRequest,
  )
  const ratesService = new RatesService()
  const contactService = new ContactService(daos.contact)
  const logService = new LogService(dataPath(LogsFolderName))
  const platformWorkerService = new PlatformWorkerService(preferences)
  const applicationService = new ApplicationService(preferences)

  walletSyncService.onEvonodeDapiUrls = (network, dapiUrls) => platformWorkerService.setEvonodeDapiUrls(network, dapiUrls)
  walletSyncService.onPlatformQuorums = (network, keys) => platformWorkerService.setQuorumKeys(network, keys)

  const corePrevOutService = new CorePrevOutService(daos.wallet, daos.transaction)
  const providers = new WalletProviderFactory(
    daos.wallet, daos.address, daos.transaction, applicationService, walletSyncService, corePrevOutService, daos.masternode, geoIPService,
  )
  const coreTransactionService = new CoreTransactionService()
  const coreDiscoveryService = new CoreDiscoveryService(
    daos.wallet, daos.address, daos.identity, dashPayCache, daos.transaction, walletSyncService, providers,
  )
  const coreLockService = new CoreLockService(daos.wallet, daos.address, walletSyncService, coreTransactionService, providers, preferences)
  const masternodeService = new MasternodeService(
    daos.wallet, daos.masternodeKey, daos.masternode, daos.masternodeIdentity, daos.transaction, providers, daos.address,
    coreTransactionService, walletSyncService, preferences,
  )
  const governanceService = new GovernanceService(daos.wallet, providers, masternodeService, walletSyncService)
  const contestedResourceService = new ContestedResourceService(daos.wallet, masternodeService, platformWorkerService)
  walletSyncService.watchedProvidersOf = daos.masternode.getFollowedProTxHashes

  const walletCredentialsService = new WalletCredentialsService(
    daos.wallet, daos.address, daos.platformAddress, daos.masternodeKey, calibratedIterations,
  )
  const identityService = new IdentityService(daos.wallet, daos.identity, daos.masternodeIdentity, dashPayCache, platformWorkerService)
  const platformHistoryService = new PlatformHistoryService(
    daos.wallet, daos.identity, daos.platformAddress, daos.platformTransaction, daos.shieldedNote, daos.shieldedPool,
  )
  // CoreLockService funds the lock and AssetLockService turns it into a proof.
  // Each consumer settles the proof into its own transition.
  const assetLockService = new AssetLockService(daos.wallet, daos.assetLock, coreLockService, platformWorkerService)
  const shieldedService = new ShieldedService(
    daos.wallet, daos.identity, daos.shieldedNote, daos.shieldedPool, daos.shieldedAddress, platformWorkerService,
    assetLockService, platformHistoryService, preferences,
  )
  const platformAddressService = new PlatformAddressService(daos.wallet, daos.platformAddress, platformWorkerService)
  const feeService = new FeeService(
    daos.wallet, daos.address, platformAddressService, platformWorkerService, shieldedService, coreTransactionService,
    providers, preferences,
  )
  const identityRegistrationService = new IdentityRegistrationService(
    daos.wallet, daos.identity, assetLockService, platformWorkerService, coreLockService, feeService,
  )
  const platformTransferService = new PlatformTransferService(
    daos.wallet, daos.identity, masternodeService, daos.masternodeIdentity, assetLockService, platformWorkerService,
    shieldedService, platformAddressService, feeService, preferences,
  )
  const walletService = new WalletService(
    daos.wallet, daos.address, daos.transaction, daos.paymentRequest, daos.identity, daos.platformTransaction,
    daos.shieldedAddress, daos.masternodeKey, daos.masternode, identityService, platformHistoryService,
    walletSyncService, platformWorkerService, providers, coreDiscoveryService, coreTransactionService,
    preferences, calibratedIterations,
  )
  const paymentRequestService = new PaymentRequestService(daos.paymentRequest, walletService.lockAddressUtxos)

  return {
    applicationService,
    contactService,
    geoIPService,
    logService,
    ratesService,
    walletSyncService,
    coreDiscoveryService,
    coreLockService,
    corePrevOutService,
    coreTransactionService,
    governanceService,
    masternodeService,
    assetLockService,
    contestedResourceService,
    identityRegistrationService,
    identityService,
    platformAddressService,
    platformHistoryService,
    platformTransferService,
    platformWorkerService,
    shieldedService,
    feeService,
    paymentRequestService,
    walletCredentialsService,
    walletService,
  }
}

export type Services = ReturnType<typeof createServices>
