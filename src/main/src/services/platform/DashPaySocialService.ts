import {randomUUID} from 'node:crypto'
import {safeStorage} from 'electron'
import {STASHED_LINK_TTL_SECS} from '../../constants/dashPayEnhancements'
import {AppConnectDAO} from '../../database/AppConnectDAO'
import {DashPayCache} from '../../database/DashPayCache'
import {DashPayNotificationDAO} from '../../database/DashPayNotificationDAO'
import {IdentityDAO} from '../../database/IdentityDAO'
import {StashedLinkDAO} from '../../database/StashedLinkDAO'
import {WalletDAO} from '../../database/WalletDAO'
import type {DashPayPayment} from '../../types/DashPay'
import type {
  AppConnectApprovalResult,
  AppConnectGrant,
  AppConnectInspection,
  AvatarPreview,
  DashPayNotification,
  DashPayProfile,
  DashPayProfileUpdate,
  InvitationClaimResult,
  InvitationInspection,
  StashedLink,
  TipAddresses,
  TipAddressKind,
} from '../../types/DashPayEnhancements'
import type {Network} from '../../types/Network'
import {classifyDashPayLink, parseAppConnectUri, parseInvitationUri} from '../../utils/appConnectUri'
import {dashPayContacts} from '../../utils/dashPayContacts'
import {validateProfileUpdate, validateTipAddress} from '../../utils/dashPayProfile'
import {Logger} from '../../utils/logger'
import {requireWallet} from '../../utils/requireWallet'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {AvatarService} from './AvatarService'
import {PlatformWorkerService} from './PlatformWorkerService'

const log = new Logger('dashpay-social')

type PaymentsReader = (walletId: string, identifier: string, contactId: string) => Promise<DashPayPayment[]>

export class DashPaySocialService {
  private readonly walletDAO: WalletDAO
  private readonly identityDAO: IdentityDAO
  private readonly dashPayCache: DashPayCache
  private readonly notificationDAO: DashPayNotificationDAO
  private readonly appConnectDAO: AppConnectDAO
  private readonly stashedLinkDAO: StashedLinkDAO
  private readonly platform: PlatformWorkerService
  private readonly avatars: AvatarService
  private readonly getPayments: PaymentsReader

  constructor(
    walletDAO: WalletDAO,
    identityDAO: IdentityDAO,
    dashPayCache: DashPayCache,
    notificationDAO: DashPayNotificationDAO,
    appConnectDAO: AppConnectDAO,
    stashedLinkDAO: StashedLinkDAO,
    platform: PlatformWorkerService,
    avatars: AvatarService,
    getPayments: PaymentsReader,
  ) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.dashPayCache = dashPayCache
    this.notificationDAO = notificationDAO
    this.appConnectDAO = appConnectDAO
    this.stashedLinkDAO = stashedLinkDAO
    this.platform = platform
    this.avatars = avatars
    this.getPayments = getPayments
  }

  async getDashPayProfile(walletId: string, identifier: string): Promise<DashPayProfile> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const raw = await this.platform.request('dashPayProfileGet', wallet.network, {identifier})
    let avatarDataUrl = this.avatars.getCachedDataUrl(raw.avatarUrl)
    if (avatarDataUrl == null && raw.avatarUrl != null) {
      avatarDataUrl = (await this.avatars.fetchAndPreview(raw.avatarUrl).catch(() => null))?.dataUrl ?? null
    }
    return this.toProfile(raw, avatarDataUrl)
  }

  async updateDashPayProfile(
    walletId: string,
    identifier: string,
    update: DashPayProfileUpdate,
    password: string,
  ): Promise<DashPayProfile> {
    const identity = await this.requireIdentity(walletId, identifier)
    const validated = validateProfileUpdate(update)
    let profilePayload = validated
    let avatarDataUrl: string | null = null

    if (validated.avatarUrl != null) {
      const preview = await this.avatars.fetchAndPreview(validated.avatarUrl).catch(() => null)
      if (preview != null) {
        avatarDataUrl = preview.dataUrl
        profilePayload = {
          ...validated,
          avatarHash: validated.avatarHash ?? preview.avatarHash,
          avatarFingerprint: validated.avatarFingerprint ?? preview.avatarFingerprint,
        }
      }
    }

    const updated = await withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet, seed}) => {
      const result = await this.platform.request('dashPayProfileUpdate', wallet.network, {
        seed,
        identifier,
        identityIndex: identity.identityIndex,
        profile: profilePayload,
      })
      log.info(`profile updated for ${identifier}: ${result.stHash}`)
      return result.profile
    })

    return this.toProfile(updated, avatarDataUrl)
  }

  async fetchAvatarPreview(url: string): Promise<AvatarPreview> {
    return this.avatars.fetchAndPreview(url)
  }

  async getTipAddresses(walletId: string, identifier: string): Promise<TipAddresses> {
    const profile = await this.getDashPayProfile(walletId, identifier)
    return profile.tipAddresses
  }

  async setTipAddress(
    walletId: string,
    identifier: string,
    kind: TipAddressKind,
    address: string | null,
    password: string,
  ): Promise<TipAddresses> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const identity = await this.requireIdentity(walletId, identifier)
    const normalized = address != null && address.trim().length > 0
      ? validateTipAddress(kind, address, wallet.network)
      : null

    const result = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const response = await this.platform.request('dashPayProfileUpdate', wallet.network, {
        seed,
        identifier,
        identityIndex: identity.identityIndex,
        tipUpdate: {kind, address: normalized},
      })
      log.info(`tip address ${kind} updated for ${identifier}: ${response.stHash}`)
      return response.profile
    })

    return this.toProfile(result, null).tipAddresses
  }

  async getDashPayNotifications(walletId: string): Promise<DashPayNotification[]> {
    await requireWallet(this.walletDAO, walletId)
    await this.synthesizeNotifications(walletId).catch(err => log.warn(`${walletId}: notification synthesis failed:`, err))
    return this.notificationDAO.listByWallet(walletId)
  }

  async markDashPayNotificationsRead(walletId: string, ids?: string[]): Promise<DashPayNotification[]> {
    await requireWallet(this.walletDAO, walletId)
    await this.notificationDAO.markRead(walletId, ids)
    return this.notificationDAO.listByWallet(walletId)
  }

  async inspectAppConnectUri(walletId: string, uri: string): Promise<AppConnectInspection> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const inspection = parseAppConnectUri(uri, wallet.network)
    if (inspection.contractId != null && inspection.network === wallet.network) {
      const contract = await this.platform.request('dashPayContractInfo', wallet.network, {
        contractId: inspection.contractId,
      }).catch(() => null)
      if (contract != null) {
        return {
          ...inspection,
          contractFound: contract.found,
          contractOwnerId: contract.ownerId,
        }
      }
    }
    return inspection
  }

  async approveAppConnect(
    walletId: string,
    identifier: string,
    uri: string,
    password: string,
  ): Promise<AppConnectApprovalResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const identity = await this.requireIdentity(walletId, identifier)
    const inspection = parseAppConnectUri(uri, wallet.network)
    if (inspection.kind !== 'connect' || !inspection.valid) {
      throw new Error(inspection.error ?? 'Invalid App Connect request')
    }

    const approved = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      return this.platform.request('dashPayAppConnectApprove', wallet.network, {
        seed,
        identifier,
        identityIndex: identity.identityIndex,
        keys: inspection.requestedKeys,
      })
    })

    const now = Date.now()
    const grant: AppConnectGrant = {
      id: randomUUID(),
      walletId,
      identityId: identifier,
      appName: inspection.appName ?? 'DashPay App',
      origin: inspection.origin,
      contractId: inspection.contractId,
      keyIds: approved.keyIds,
      status: 'active',
      createdAt: now,
      revokedAt: null,
    }
    await this.appConnectDAO.insert(grant)
    await this.notificationDAO.upsertBatch([{
      id: `app_connect:${grant.id}`,
      walletId,
      identityId: identifier,
      kind: 'app_connect',
      title: 'App connected',
      body: `${grant.appName} received ${grant.keyIds.length} key(s)`,
      counterpartyId: null,
      txid: approved.stHash,
      readAt: null,
      createdAt: now,
    }])

    return {grant, stHash: approved.stHash}
  }

  async getConnectedApps(walletId: string): Promise<AppConnectGrant[]> {
    await requireWallet(this.walletDAO, walletId)
    return this.appConnectDAO.listByWallet(walletId)
  }

  async disconnectApp(walletId: string, grantId: string, password: string): Promise<AppConnectGrant[]> {
    const grant = await this.appConnectDAO.getById(walletId, grantId)
    if (grant == null) throw new Error('Connected app not found')
    if (grant.status === 'active' && grant.keyIds.length > 0) {
      const identity = await this.requireIdentity(walletId, grant.identityId)
      await withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet, seed}) => {
        await this.platform.request('dashPayAppConnectRevoke', wallet.network, {
          seed,
          identifier: grant.identityId,
          identityIndex: identity.identityIndex,
          keyIds: grant.keyIds,
        })
      })
    }
    await this.appConnectDAO.revoke(walletId, grantId, Date.now())
    return this.appConnectDAO.listByWallet(walletId)
  }

  async stashDashPayLink(network: Network, uri: string): Promise<StashedLink> {
    const kind = classifyDashPayLink(uri)
    if (kind == null) throw new Error('Unsupported DashPay link')

    const nowSecs = Math.floor(Date.now() / 1000)
    const expiresAt = nowSecs + STASHED_LINK_TTL_SECS
    const id = randomUUID().replace(/-/g, '')
    const encryptedUri = this.encryptLink(uri.trim())

    await this.stashedLinkDAO.upsert({
      network,
      id,
      kind,
      encrypted_uri: encryptedUri,
      stashed_at: nowSecs,
      expires_at: expiresAt,
    })

    return {id, network, kind, stashedAt: nowSecs, expiresAt}
  }

  async listStashedLinks(network: Network): Promise<StashedLink[]> {
    return this.stashedLinkDAO.listByNetwork(network, Math.floor(Date.now() / 1000))
  }

  async inspectInvitation(walletId: string, input: string): Promise<InvitationInspection> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    let rawUri = input.trim()
    let stashedId: string | null = null

    if (/^[0-9a-f]{32}$/.test(rawUri)) {
      const row = await this.stashedLinkDAO.getRowById(wallet.network, rawUri)
      if (row == null || row.kind !== 'invitation') {
        return {
          status: 'invalid',
          reason: 'Stashed invitation not found',
          network: wallet.network,
          inviterId: null,
          inviterUsername: null,
          fundingDuffs: null,
          contestedAllowed: false,
          expiresAt: null,
          stashedId: rawUri,
        }
      }
      stashedId = row.id
      rawUri = this.decryptLink(row.encrypted_uri)
    }

    const parsed = parseInvitationUri(rawUri, wallet.network)
    if (!parsed.valid) {
      return {
        status: 'invalid',
        reason: parsed.reason,
        network: parsed.network,
        inviterId: parsed.inviterId,
        inviterUsername: null,
        fundingDuffs: null,
        contestedAllowed: parsed.contestedAllowed,
        expiresAt: null,
        stashedId,
      }
    }

    const remote = await this.platform.request('dashPayInvitationInspect', wallet.network, {
      inviterId: parsed.inviterId,
      privateKeyHashHex: null,
    }).catch(() => ({claimed: false, inviterUsername: null}))

    return {
      status: remote.claimed ? 'claimed' : 'valid',
      reason: remote.claimed ? 'Invitation has already been claimed' : null,
      network: parsed.network,
      inviterId: parsed.inviterId,
      inviterUsername: remote.inviterUsername,
      fundingDuffs: null,
      contestedAllowed: parsed.contestedAllowed,
      expiresAt: null,
      stashedId,
    }
  }

  async claimInvitation(
    walletId: string,
    input: string,
    desiredUsername: string | null,
    password: string,
  ): Promise<InvitationClaimResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    let rawUri = input.trim()
    if (/^[0-9a-f]{32}$/.test(rawUri)) {
      const row = await this.stashedLinkDAO.getRowById(wallet.network, rawUri)
      if (row == null || row.kind !== 'invitation') throw new Error('Stashed invitation not found')
      rawUri = this.decryptLink(row.encrypted_uri)
    }

    const parsed = parseInvitationUri(rawUri, wallet.network)
    if (!parsed.valid) throw new Error(parsed.reason ?? 'Invalid invitation link')

    return withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      return this.platform.request('dashPayInvitationClaim', wallet.network, {
        seed,
        assetLockTxid: parsed.assetLockTxid ?? '',
        privateKeyHex: parsed.privateKeyHex,
        username: desiredUsername?.trim() || null,
      })
    })
  }

  private async synthesizeNotifications(walletId: string): Promise<void> {
    const cache = this.dashPayCache.wallet(walletId)
    const requests = cache.requests ?? []
    if (requests.length === 0) return

    const identifiers = (await this.identityDAO.getIdentitiesByWalletId(walletId)).map(entry => entry.identifier)
    const contacts = dashPayContacts(requests, identifiers, cache.contactKeys)
    const generated: DashPayNotification[] = []

    for (const contact of contacts) {
      const name = cache.contactNames.get(contact.contactId)?.[0] ?? contact.contactId
      if (contact.relationship === 'incoming' && contact.incomingCreatedAt != null) {
        generated.push({
          id: `req:${contact.identifier}:${contact.contactId}:${contact.incomingCreatedAt}`,
          walletId,
          identityId: contact.identifier,
          kind: 'contact_request',
          title: 'Contact request',
          body: `${name} wants to connect`,
          counterpartyId: contact.contactId,
          txid: null,
          readAt: null,
          createdAt: contact.incomingCreatedAt,
        })
      } else if (contact.relationship === 'established') {
        const acceptedAt = Math.max(contact.incomingCreatedAt ?? 0, contact.outgoingCreatedAt ?? 0)
        generated.push({
          id: `acc:${contact.identifier}:${contact.contactId}`,
          walletId,
          identityId: contact.identifier,
          kind: 'contact_accepted',
          title: 'Contact accepted',
          body: `${name} is now a contact`,
          counterpartyId: contact.contactId,
          txid: null,
          readAt: null,
          createdAt: acceptedAt || Date.now(),
        })

        const payments = await this.getPayments(walletId, contact.identifier, contact.contactId).catch(() => [])
        for (const payment of payments) {
          if (payment.direction !== 'received') continue
          generated.push({
            id: `pay:${payment.txid}:${contact.identifier}`,
            walletId,
            identityId: contact.identifier,
            kind: 'payment_received',
            title: 'Payment received',
            body: `From ${name}`,
            counterpartyId: contact.contactId,
            txid: payment.txid,
            readAt: null,
            createdAt: payment.date,
          })
        }
      }
    }

    await this.notificationDAO.upsertBatch(generated)
  }

  private async requireIdentity(walletId: string, identifier: string) {
    const identity = await this.identityDAO.getByIdentifier(walletId, identifier)
    if (identity == null) throw new Error('Identity not found in this wallet')
    return identity
  }

  private toProfile(
    raw: {
      identifier: string
      documentId: string | null
      revision: number | null
      displayName: string | null
      publicMessage: string | null
      avatarUrl: string | null
      avatarHash: string | null
      avatarFingerprint: string | null
      corePaymentAddress: string | null
      platformPaymentAddress: string | null
      shieldedPaymentAddress: string | null
      updatedAt: number | null
    },
    avatarDataUrl: string | null,
  ): DashPayProfile {
    return {
      identifier: raw.identifier,
      documentId: raw.documentId,
      revision: raw.revision,
      displayName: raw.displayName,
      publicMessage: raw.publicMessage,
      avatarUrl: raw.avatarUrl,
      avatarHash: raw.avatarHash,
      avatarFingerprint: raw.avatarFingerprint,
      avatarDataUrl,
      tipAddresses: {
        core: raw.corePaymentAddress,
        platform: raw.platformPaymentAddress,
        shielded: raw.shieldedPaymentAddress,
        updatedAt: raw.updatedAt,
      },
      updatedAt: raw.updatedAt,
    }
  }

  private encryptLink(plain: string): string {
    if (safeStorage.isEncryptionAvailable()) {
      return `ss:${safeStorage.encryptString(plain).toString('base64')}`
    }
    return `b64:${Buffer.from(plain, 'utf8').toString('base64')}`
  }

  private decryptLink(stored: string): string {
    if (stored.startsWith('ss:')) {
      return safeStorage.decryptString(Buffer.from(stored.slice(3), 'base64'))
    }
    if (stored.startsWith('b64:')) {
      return Buffer.from(stored.slice(4), 'base64').toString('utf8')
    }
    return stored
  }
}
