import { app, net } from 'electron'
import {
  UPDATE_CACHE_TTL_MS,
  UPDATE_CHECK_TIMEOUT_MS,
  UPDATE_RELEASES_API_URL,
  UPDATE_RELEASES_PAGE_URL,
} from '../../constants/app'
import { DEFAULT_PROTOCOL_VERSION } from '../../constants/walletRepair'
import type { WalletDAO } from '../../database/WalletDAO'
import type { Preferences } from '../../preferences'
import type {
  GithubReleaseAsset,
  ProtocolCompatibility,
  UpdateChannel,
  UpdateCheckResult,
  UpdateSettings,
  UpdateSettingsPatch,
} from '../../types/Updates'
import { Logger } from '../../utils/logger'
import { selectLatestUpdate } from '../../utils/updateVersion'
import type { WalletSyncService } from '../core/WalletSyncService'

const log = new Logger('updates')

export class UpdateService {
  private readonly cache = new Map<UpdateChannel, UpdateCheckResult>()
  private readonly inflight = new Map<UpdateChannel, Promise<UpdateCheckResult>>()

  constructor(
    private readonly preferences: Preferences,
    private readonly walletDAO: WalletDAO,
    private readonly walletSyncService: WalletSyncService,
    private readonly getCurrentVersion: () => string = () => app.getVersion(),
  ) {}

  getUpdateSettings(): UpdateSettings {
    return {
      enabled: this.preferences.general.updateCheckEnabled,
      channel: this.preferences.general.updateChannel,
    }
  }

  async setUpdateSettings(patch: UpdateSettingsPatch): Promise<UpdateSettings> {
    const nextEnabled = patch.enabled ?? this.preferences.general.updateCheckEnabled
    const nextChannel = patch.channel ?? this.preferences.general.updateChannel

    await this.preferences.apply({
      ...this.preferences.toJSON(),
      general: {
        ...this.preferences.general.toJSON(),
        updateCheckEnabled: nextEnabled,
        updateChannel: nextChannel,
      },
    })

    return this.getUpdateSettings()
  }

  async checkForUpdates(force = false): Promise<UpdateCheckResult> {
    const { channel } = this.getUpdateSettings()
    const currentVersion = this.getCurrentVersion()

    if (!force) {
      const cached = this.cache.get(channel)
      if (cached && cached.currentVersion === currentVersion && Date.now() - cached.checkedAt < UPDATE_CACHE_TTL_MS) {
        return cached
      }
    }

    const existing = this.inflight.get(channel)
    if (existing) return existing

    const task = this.performCheck(channel, currentVersion).finally(() => {
      this.inflight.delete(channel)
    })
    this.inflight.set(channel, task)
    return task
  }

  private async performCheck(channel: UpdateChannel, currentVersion: string): Promise<UpdateCheckResult> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), UPDATE_CHECK_TIMEOUT_MS)

    try {
      const response = await net.fetch(UPDATE_RELEASES_API_URL, {
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `dash-desktop-wallet/${currentVersion}`,
        },
      })

      if (response.status === 403 || response.status === 429) {
        const result: UpdateCheckResult = {
          status: 'rateLimited',
          currentVersion,
          channel,
          checkedAt: Date.now(),
          latest: null,
          error: `GitHub API rate limit reached (HTTP ${response.status}).`,
        }
        this.cache.set(channel, result)
        return result
      }

      if (!response.ok) {
        const result: UpdateCheckResult = {
          status: 'error',
          currentVersion,
          channel,
          checkedAt: Date.now(),
          latest: null,
          error: `HTTP ${response.status}`,
        }
        return result
      }

      const payload = await response.json()
      const releases = Array.isArray(payload) ? (payload as GithubReleaseAsset[]) : []
      const latest = selectLatestUpdate(releases, currentVersion, channel)
      const result: UpdateCheckResult = {
        status: latest ? 'updateAvailable' : 'upToDate',
        currentVersion,
        channel,
        checkedAt: Date.now(),
        latest,
        error: null,
      }
      this.cache.set(channel, result)
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      log.warn('update check failed:', message)
      return {
        status: 'error',
        currentVersion,
        channel,
        checkedAt: Date.now(),
        latest: null,
        error: message,
      }
    } finally {
      clearTimeout(timer)
    }
  }

  async getProtocolCompatibility(walletId?: string | null): Promise<ProtocolCompatibility> {
    const wallet = walletId
      ? await this.walletDAO.getWalletById(walletId)
      : await this.walletDAO.getSelectedWallet()
    const peers = await this.walletSyncService.getDetailedPeers()

    let networkVersion: number | null = null
    for (const peer of peers) {
      if (typeof peer.protocolVersion === 'number' && peer.protocolVersion > 0) {
        networkVersion = networkVersion === null
          ? peer.protocolVersion
          : Math.max(networkVersion, peer.protocolVersion)
      }
    }

    return {
      supportedVersion: DEFAULT_PROTOCOL_VERSION,
      networkVersion,
      network: wallet ? wallet.network : null,
      advisory: networkVersion !== null && networkVersion > DEFAULT_PROTOCOL_VERSION,
      releasesUrl: UPDATE_RELEASES_PAGE_URL,
      checkedAt: Date.now(),
    }
  }
}
