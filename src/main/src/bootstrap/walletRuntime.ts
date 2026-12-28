import {DISCOVERY_INTERVAL_MS} from '../constants/addresses'
import {SHIELDED_NOTES_CHECK_INTERVAL_MS} from '../constants/credits'
import {PLATFORM_HISTORY_REFRESH_INTERVAL_MS} from '../constants/platformExplorer'
import type {Network} from '../types/Network'
import {Logger} from '../utils/logger'
import type {Services} from './services'

const prevout = new Logger('prevout')
const locks = new Logger('locks')
const discoveryLog = new Logger('discovery')
const shielded = new Logger('shielded')
const platformLog = new Logger('platform')

export function createWalletRuntime(services: Services) {
  const {
    applicationService,
    coreDiscovery,
    prevOuts,
    identityService,
    masternodeDiscovery,
    platformHistoryService,
    platformWorkerService,
    providers,
    shieldedService,
    walletService,
    walletSyncService,
  } = services

  let resolvingPrevOuts = false
  let walletSessionStarted = false
  const timers: Array<ReturnType<typeof setInterval>> = []

  // A drain outlives the 3s activity debounce that triggers it, and every
  // overlapping one would re-read the same parents from DAPI.
  const resolvePrevOuts = (walletId: string): void => {
    if (applicationService.preferences.general.connectionType !== 'p2p' || resolvingPrevOuts) return
    resolvingPrevOuts = true
    prevOuts.resolveBacklog(walletId)
      .catch(err => prevout.error('input resolution failed:', err))
      .finally(() => { resolvingPrevOuts = false })
  }

  const discoverSelected = async (): Promise<void> => {
    const selected = await walletService.getSelectedWallet()
    if (selected == null) return
    // Locks are needed in both connection modes, and this is the only place
    // that starts listening for them. Re-run on the periodic tick so a lost
    // utility process is picked back up.
    try {
      await walletSyncService.startLockListen(selected.network, selected.walletId)
    } catch (err) {
      locks.error('failed to start lock listener:', err)
    }
    // Each tick polls for new contact requests too, so a new contact's chain
    // is watched within one interval of its request.
    await identityService.tryRefreshDashPayRequests(selected.walletId)
    await coreDiscovery.discoverCoreAddresses(selected.walletId)
    resolvePrevOuts(selected.walletId)
    masternodeDiscovery.discover(selected.walletId).catch(err =>
      discoveryLog.error('masternode discovery failed:', err))
    providers.forWallet(selected.walletId, selected.network).refreshGovernance().catch(err =>
      discoveryLog.error('governance refresh failed:', err))
  }

  walletSyncService.onWalletActivity = (walletId) => {
    coreDiscovery.discoverCoreAddresses(walletId).catch(err =>
      discoveryLog.error('post-sync address discovery failed:', err))
    resolvePrevOuts(walletId)
    masternodeDiscovery.rediscover(walletId).catch(err =>
      discoveryLog.error('post-sync masternode discovery failed:', err))
  }

  // A p2p list arrives on its own schedule, with the block that changed a node, so it is matched at once.
  const rediscoverMasternodes = (network: Network): void => {
    if (!walletSessionStarted) return
    walletService.getSelectedWallet()
      .then(selected => selected?.network === network ? masternodeDiscovery.rediscover(selected.walletId) : undefined)
      .catch(err => discoveryLog.error('masternode discovery failed:', err))
  }
  walletSyncService.onMasternodeList = rediscoverMasternodes
  walletSyncService.onListedMasternodes = rediscoverMasternodes

  // The scan is stopped until this answers, so it must not join a discovery
  // run that started before the block that exhausted the gap was persisted.
  const rediscoverAfterGap = async (walletId: string): Promise<void> => {
    try {
      await coreDiscovery.rediscoverCoreAddresses(walletId)
      await masternodeDiscovery.rediscover(walletId)
    } catch (err) {
      discoveryLog.error('gap-exhausted discovery failed:', err)
    }
  }
  walletSyncService.onGapExhausted = gap => {
    void rediscoverAfterGap(gap.walletId)
  }

  const fetchShieldedNotes = async (): Promise<void> => {
    const selected = await walletService.getSelectedWallet()
    if (selected != null) {
      await shieldedService.prefetchNotes(selected.walletId, selected.network)
    }
  }

  // Refreshed here so a stalled explorer cannot hold up a read that shows L1.
  const refreshPlatformHistory = async (): Promise<void> => {
    const selected = await walletService.getSelectedWallet()
    if (selected != null) {
      await platformHistoryService.refresh(selected.walletId)
    }
  }

  const beginWalletSession = (): boolean => {
    if (walletSessionStarted) return false
    walletSessionStarted = true

    discoverSelected().catch(err => discoveryLog.error('startup address discovery failed:', err))
    timers.push(setInterval(() => {
      discoverSelected().catch(err => discoveryLog.error('periodic address discovery failed:', err))
    }, DISCOVERY_INTERVAL_MS))

    fetchShieldedNotes().catch(err => shielded.error('startup note fetch failed:', err))
    timers.push(setInterval(() => {
      fetchShieldedNotes().catch(err => shielded.error('periodic note fetch failed:', err))
    }, SHIELDED_NOTES_CHECK_INTERVAL_MS))

    refreshPlatformHistory().catch(err => platformLog.error('startup platform history refresh failed:', err))
    timers.push(setInterval(() => {
      refreshPlatformHistory().catch(err => platformLog.error('periodic platform history refresh failed:', err))
    }, PLATFORM_HISTORY_REFRESH_INTERVAL_MS))
    for (const timer of timers) timer.unref()

    return true
  }

  // The worker reports the broadcast, not which wallet sent: the selected one
  // is the only wallet the periodic refresh covers either.
  const refreshAfterBroadcast = async (): Promise<void> => {
    const selected = await walletService.getSelectedWallet()
    if (selected != null) {
      platformHistoryService.refreshAfterSend(selected.walletId)
    }
  }
  // A shielded transition says nothing to the addresses it touched beyond the
  // surplus it sent back. What it moved is in the notes a sync just decrypted.
  shieldedService.onNotesSynced(walletId => {
    platformHistoryService.readShieldedSides(walletId).catch(err =>
      platformLog.error('reading the shielded side of the history failed:', err))
  })
  platformWorkerService.onTransitionBroadcast(() => {
    refreshAfterBroadcast().catch(err => platformLog.error('platform history refresh after a broadcast failed:', err))
  })

  return {
    beginWalletSession,
    startWarmup(): void {
      // Warm only the public lock transport before login; wallet-scoped work
      // starts with the authenticated selected-wallet session.
      walletService.getSelectedWallet()
        .then(selected => selected == null ? undefined : walletSyncService.startLockListen(selected.network))
        .catch(err => locks.error('failed to start lock listener:', err))
    },
    dispose(): void {
      for (const timer of timers) clearInterval(timer)
      timers.length = 0
    },
  }
}
