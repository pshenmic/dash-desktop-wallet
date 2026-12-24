import {app} from 'electron'
import {DEFAULT_BIRTH_HEIGHT, DEFAULT_PROTOCOL_VERSION} from '../../constants/walletRepair'
import {TransactionDAO} from '../../database/TransactionDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {Preferences} from '../../preferences'
import type {Network} from '../../types/Network'
import type {
  CoreNodeInfo,
  DetailedPeerInfo,
  NodeInfo,
  NodeInfoPlatformSnapshot,
  RescanStart,
  RescanState,
} from '../../types/WalletRepair'
import {dataPath} from '../../utils/dataPath'
import {requireWallet} from '../../utils/requireWallet'
import {
  buildNodeWarnings,
  canAbandonTransaction,
  computeMasternodeCounts,
  highestSeverityWarning,
  parseBlockHeight,
} from '../../utils/walletRepair'
import {WalletSyncService} from './WalletSyncService'

export class WalletRepairService {
  private readonly startupTime = Math.floor(Date.now() / 1000)

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly transactionDAO: TransactionDAO,
    private readonly walletSyncService: WalletSyncService,
    private readonly preferences: Preferences,
  ) {}

  async getNodeInfo(walletId: string, platform: NodeInfoPlatformSnapshot): Promise<NodeInfo> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const status = this.walletSyncService.getStatus()
    const network = wallet.network
    const appVersion = app.getVersion()
    const mnCounts = computeMasternodeCounts(this.walletSyncService.getMasternodeList(network))
    const listed = this.walletSyncService.getListedMasternodes(network)
    const chainLockHeight = this.walletSyncService.chainlockedHeight(network)
    const connectionType = this.preferences.general.connectionType

    const warnings = buildNodeWarnings({
      appVersion,
      connectionType,
      syncPhase: status.phase,
      syncUpdatedAt: status.updatedAt,
      nowMs: Date.now(),
      lockPeerCount: status.lockPeerCount,
      peerCount: status.peerCount,
      platformQuorumCount: platform.platformQuorumCount,
      platformStatus: platform.platformStatus,
      lastError: status.lastError,
    })

    const coreInfo: CoreNodeInfo = {
      appVersion,
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      protocolVersion: DEFAULT_PROTOCOL_VERSION,
      userAgent: `/dash-desktop-wallet:${appVersion}/`,
      network,
      connectionType,
      peerMode: status.peerMode,
      dataDir: dataPath(),
      startupTime: this.startupTime,
      connectionsIn: 0,
      connectionsOut: Math.max(status.peerCount, status.lockPeerCount),
      lockPeerCount: status.lockPeerCount,
      filterCapablePeerCount: status.filterCapablePeerCount,
      syncPhase: status.phase,
      tipHeight: status.tipHeight > 0 ? status.tipHeight : null,
      tipHash: status.tipHash,
      estimatedChainHeight: status.estimatedChainHeight > 0 ? status.estimatedChainHeight : null,
      cfheadersHeight: status.cfheadersHeight > 0 ? status.cfheadersHeight : null,
      cfilterScanHeight: status.cfilterScanHeight > 0 ? status.cfilterScanHeight : null,
      matchedBlocksPending: status.matchedBlocksPending,
      chainLockHeight: chainLockHeight > 0 ? chainLockHeight : null,
      masternodes: mnCounts?.masternodes ?? null,
      evonodes: mnCounts?.evonodes ?? null,
      listedMasternodeCount: listed ? listed.proTxHashes.size : null,
      v24Active: listed ? listed.v24Active : null,
      lastError: status.lastError,
    }

    return {
      ...coreInfo,
      ...platform,
      warnings,
      topWarning: highestSeverityWarning(warnings),
    }
  }

  getDetailedPeers(network: Network): Promise<DetailedPeerInfo[]> {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error(`Invalid network: ${String(network)}`)
    }
    return this.walletSyncService.getDetailedPeers()
  }

  rotatePeers(network: Network): Promise<number> {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error(`Invalid network: ${String(network)}`)
    }
    return this.walletSyncService.rotatePeers()
  }

  async startWalletRescan(walletId: string, start: RescanStart): Promise<RescanState> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    let fromHeight: number
    if (start.kind === 'genesis') {
      fromHeight = 1
    } else if (start.kind === 'birth') {
      fromHeight = DEFAULT_BIRTH_HEIGHT[wallet.network]
    } else {
      const parsed = parseBlockHeight(String(start.height))
      if (parsed == null) {
        throw new Error('Block height must be a positive integer.')
      }
      fromHeight = parsed
    }

    return this.walletSyncService.rescanFromHeight(walletId, fromHeight)
  }

  async cancelWalletRescan(walletId: string): Promise<RescanState> {
    await requireWallet(this.walletDAO, walletId)
    return this.walletSyncService.cancelRescan(walletId)
  }

  async getRescanState(walletId: string): Promise<RescanState> {
    await requireWallet(this.walletDAO, walletId)
    return this.walletSyncService.getRescanState(walletId)
  }

  async dropUnconfirmedTransactions(walletId: string): Promise<number> {
    await requireWallet(this.walletDAO, walletId)
    const dropped = await this.transactionDAO.dropUnconfirmedTransactions(walletId)
    if (dropped > 0) this.walletSyncService.notifyWalletDataChanged(walletId)
    return dropped
  }

  async abandonTransaction(walletId: string, txid: string): Promise<boolean> {
    await requireWallet(this.walletDAO, walletId)
    const trimmed = txid.trim()
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      throw new Error('Invalid transaction ID.')
    }
    const tx = await this.transactionDAO.getTransactionByTxid(walletId, trimmed)
    if (!tx) {
      throw new Error('Transaction not found in local wallet store.')
    }
    if (!canAbandonTransaction({
      blockHeight: tx.blockHeight,
      instantLocked: tx.instantLocked,
      chainlocked: tx.chainlocked,
      isLocal: tx.isLocal,
    })) {
      throw new Error('Only unconfirmed, unlocked local transactions can be abandoned.')
    }
    const abandoned = await this.transactionDAO.abandonTransaction(walletId, trimmed)
    if (abandoned) this.walletSyncService.notifyWalletDataChanged(walletId)
    return abandoned
  }
}
