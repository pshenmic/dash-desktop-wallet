import {AddressDAO} from '../database/AddressDAO'
import {AssetLockDAO} from '../database/AssetLockDAO'
import {ContactDAO} from '../database/ContactDAO'
import {DashPayCache} from '../database/DashPayCache'
import {IdentityDAO} from '../database/IdentityDAO'
import {MasternodeDAO} from '../database/MasternodeDAO'
import {MasternodeIdentityDAO} from '../database/MasternodeIdentityDAO'
import {MasternodeKeyDAO} from '../database/MasternodeKeyDAO'
import {PaymentRequestDAO} from '../database/PaymentRequestDAO'
import {PlatformAddressDAO} from '../database/PlatformAddressDAO'
import {PlatformTransactionDAO} from '../database/PlatformTransactionDAO'
import {ShieldedAddressDAO} from '../database/ShieldedAddressDAO'
import {ShieldedNoteDAO} from '../database/ShieldedNoteDAO'
import {ShieldedPoolDAO} from '../database/ShieldedPoolDAO'
import {TransactionDAO} from '../database/TransactionDAO'
import {WalletDAO} from '../database/WalletDAO'
import {Preferences} from '../preferences'
import {applyLogLevel} from '../logTransport'
import {PBKDF2_TARGET_MS, PreferencesFilename, StorageFilename} from '../constants/app'
import {calibratePBKDF2Iterations, getKnex, migrateKnex} from '../utils'
import {dataPath, ensureDataFolder} from '../utils/dataPath'

export async function openStorage() {
  ensureDataFolder()
  const calibratedIterations = calibratePBKDF2Iterations(PBKDF2_TARGET_MS)
  const preferences = await Preferences.init(dataPath(PreferencesFilename))

  // The bootstrap in main/index.ts runs before preferences exist.
  applyLogLevel(preferences.general.logLevel)

  const knex = getKnex(dataPath(StorageFilename))
  await migrateKnex(knex)

  const dashPayCache = new DashPayCache()
  const daos = {
    wallet: new WalletDAO(knex),
    address: new AddressDAO(knex, dashPayCache),
    identity: new IdentityDAO(knex),
    transaction: new TransactionDAO(knex),
    contact: new ContactDAO(knex),
    paymentRequest: new PaymentRequestDAO(knex),
    assetLock: new AssetLockDAO(knex),
    masternode: new MasternodeDAO(knex),
    masternodeIdentity: new MasternodeIdentityDAO(knex),
    masternodeKey: new MasternodeKeyDAO(knex),
    platformAddress: new PlatformAddressDAO(knex),
    platformTransaction: new PlatformTransactionDAO(knex),
    shieldedAddress: new ShieldedAddressDAO(knex),
    shieldedNote: new ShieldedNoteDAO(knex),
    shieldedPool: new ShieldedPoolDAO(knex),
  }

  return {knex, preferences, calibratedIterations, dashPayCache, daos}
}

export type Storage = Awaited<ReturnType<typeof openStorage>>
