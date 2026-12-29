import {HDKey} from '@scure/bip32'
import convertToHomographSafeChars from 'dash-platform-sdk/src/utils/convertToHomographSafeChars.js'
import {HD_VERSIONS} from '../../constants/addresses'
import {MAX_KEYS_PER_TRANSITION, MAX_KEYS_TO_DISABLE} from '../../constants/credits'
import {DashPayCache} from '../../database/DashPayCache'
import {IdentityDAO} from '../../database/IdentityDAO'
import {MasternodeIdentityDAO} from '../../database/MasternodeIdentityDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {Username, UsernameListing, UsernameSearchResult} from '../../types/Username'
import {DashPayContact} from '../../types/DashPay'
import {Identity, IdentityInfo, PlatformIdentityInfo} from '../../types/Identity'
import {MasternodeIdentityInfo} from '../../types/MasternodeIdentity'
import {IdentityKeysUpdate, IdentityPrivateKey} from '../../types/IdentityKeys'
import {Network} from '../../types/Network'
import {dashPayContacts} from '../../utils/dashPayContacts'
import {dashPayAccountPath} from '../../utils/dashPayKeys'
import {Logger} from '../../utils/logger'
import {requireSelectedWallet, requireWallet} from '../../utils/requireWallet'
import {unverifiedUsername} from '../../utils/username'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {PlatformWorkerService} from './PlatformWorkerService'

const log = new Logger('identities')

// The identities a wallet owns, their DPNS names and DashPay contacts, the last two in memory.
// Creating identities is IdentityRegistrationService — that path funds an asset lock.
export class IdentityService {
  private walletDAO: WalletDAO
  private identityDAO: IdentityDAO
  private masternodeIdentityDAO: MasternodeIdentityDAO
  private dashPayCache: DashPayCache
  private platform: PlatformWorkerService
  private dashPayRefreshes = new Map<string, Promise<void>>()
  private dashPayRequestRefreshes = new Map<string, Promise<void>>()

  constructor(walletDAO: WalletDAO, identityDAO: IdentityDAO, masternodeIdentityDAO: MasternodeIdentityDAO, dashPayCache: DashPayCache, platform: PlatformWorkerService) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.masternodeIdentityDAO = masternodeIdentityDAO
    this.dashPayCache = dashPayCache
    this.platform = platform
  }

  async getIdentities(walletId: string): Promise<IdentityInfo[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)

    const stored = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const byIdentifier = await this.platformIdentityInfos(wallet.network, stored.map(entry => entry.identifier))

    // An identity the worker could not resolve is not registered yet — skipped.
    return stored.flatMap(entry => {
      const info = byIdentifier.get(entry.identifier)
      if (info == null) return []
      // TODO: Implement read usd amount
      return [{
        identityIndex: entry.identityIndex,
        identifier: info.identifier,
        usernames: info.usernames,
        keys: info.keys,
        balance: {
          amount: info.balance,
          usdAmount: '0.0'
        },
        derivationPath: entry.derivationPath,
        assetLockTxid: entry.assetLockTxid ?? null
      }]
    })
  }

  // Not seed-derived, so it is not in getIdentities; an identity Platform does
  // not serve yet is still pending.
  async getMasternodeIdentities(walletId: string): Promise<MasternodeIdentityInfo[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const stored = await this.masternodeIdentityDAO.getByWalletId(walletId)
    if (stored.length === 0) return []

    const byIdentifier = await this.platformIdentityInfos(wallet.network, stored.map(entry => entry.identifier))

    return stored.flatMap(entry => {
      const info = byIdentifier.get(entry.identifier)
      if (info == null) return []
      // TODO: Implement read usd amount
      return [{
        proTxHash: entry.proTxHash,
        role: entry.role,
        identifier: info.identifier,
        usernames: info.usernames,
        keys: info.keys,
        balance: {
          amount: info.balance,
          usdAmount: '0.0'
        },
      }]
    })
  }

  private async platformIdentityInfos(network: Network, identifiers: string[]): Promise<Map<string, PlatformIdentityInfo>> {
    const {infos} = await this.platform.request('identityInfos', network, {identifiers, skipDPNS: false})
    return new Map(infos.map(info => [info.identifier, info]))
  }

  private async requireIdentity(walletId: string, identifier: string): Promise<Identity> {
    const identity = await this.identityDAO.getByIdentifier(walletId, identifier)
    if (identity == null) {
      throw new Error('Identity not found in this wallet')
    }
    return identity
  }

  // Requests never change, so only those since the newest known are fetched.
  refreshDashPayRequests(walletId: string): Promise<void> {
    const running = this.dashPayRequestRefreshes.get(walletId)
    if (running != null) return running

    const refresh = this.fetchDashPayRequests(walletId).finally(() => this.dashPayRequestRefreshes.delete(walletId))
    this.dashPayRequestRefreshes.set(walletId, refresh)
    return refresh
  }

  private async fetchDashPayRequests(walletId: string): Promise<void> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const identifiers = (await this.identityDAO.getIdentitiesByWalletId(walletId)).map(entry => entry.identifier)
    const cache = this.dashPayCache.wallet(walletId)
    const known = cache.requests ?? []

    const since = Math.max(0, ...known.map(request => request.createdAt))
    const pages = await Promise.allSettled(identifiers.map(identifier => this.platform.request('dashPayContactRequests', wallet.network, {identifier, since})))
    const fresh = pages.flatMap(page => page.status === 'fulfilled' ? [...page.value.sent, ...page.value.received] : [])
    const requests = new Map([...known, ...fresh].map(request => [request.id, request]))

    cache.requests = [...requests.values()].sort((a, b) => a.createdAt - b.createdAt)

    const failed = pages.find((page): page is PromiseRejectedResult => page.status === 'rejected')
    if (failed != null) throw failed.reason
  }

  // Every name with its contest, contact request and contact name, from the
  // network. Callers that arrive while one runs share it.
  refreshDashPay(walletId: string): Promise<void> {
    const running = this.dashPayRefreshes.get(walletId)
    if (running != null) return running

    const refresh = this.fetchDashPay(walletId).finally(() => this.dashPayRefreshes.delete(walletId))
    this.dashPayRefreshes.set(walletId, refresh)
    return refresh
  }

  private async fetchDashPay(walletId: string): Promise<void> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const identifiers = (await this.identityDAO.getIdentitiesByWalletId(walletId)).map(entry => entry.identifier)
    const cache = this.dashPayCache.wallet(walletId)

    // A contact request that does not arrive must not hold back names and contests.
    await this.refreshDashPayRequests(walletId).catch(err => log.warn(`${walletId}: contact requests not refreshed:`, err))
    const requests = cache.requests ?? []
    const contactIds = [...new Set(dashPayContacts(requests, identifiers, cache.contactKeys).map(contact => contact.contactId))]

    const [{infos}, {contests}] = await Promise.all([
      this.platform.request('identityInfos', wallet.network, {identifiers: [...identifiers, ...contactIds], skipDPNS: false}),
      // Contests joined on another device or before a restart, which have no domain document yet.
      this.platform.request('usernameContests', wallet.network, {identifiers}).catch((err) => {
        log.warn('running contests not listed:', err)
        return {contests: []}
      }),
    ])
    const names = new Map(infos.map(info => [info.identifier, info.usernames]))

    // A contested name has no domain document while its vote runs, so one this
    // process knows stays listed. Last wins: a contest gives only the normalized label.
    const found = [
      ...contests.map(contest => ({...contest, contested: true})),
      ...(cache.usernames ?? []).filter(username => username.status === 'voting')
        .map(({identifier, label}) => ({identifier, label, contested: true})),
      ...identifiers.flatMap(identifier => (names.get(identifier) ?? []).map(name => ({identifier, label: name.split('.')[0], contested: false}))),
    ]

    const candidates = new Map(found.map(({identifier, label, contested}) => [`${identifier}:${convertToHomographSafeChars(label)}`, {identifier, label, contested}]))
    // A name whose check fails keeps what was known of it, or stays listed unverified.
    const usernames = await Promise.all([...candidates.values()].map(async ({identifier, label, contested}): Promise<Username> => {
      const normalizedLabel = convertToHomographSafeChars(label)
      try {
        return {...await this.platform.request('usernameStatus', wallet.network, {identifier, label}), identifier, label, normalizedLabel}
      } catch (err) {
        log.warn(`${label}: username check failed:`, err)
        return cache.usernames?.find(username => username.identifier === identifier && username.normalizedLabel === normalizedLabel)
          ?? unverifiedUsername(identifier, label, normalizedLabel, contested)
      }
    }))

    cache.contactNames = new Map(contactIds.map(contactId => [contactId, names.get(contactId) ?? []]))
    cache.usernames = usernames
    log.info(`${walletId}: refreshed ${cache.usernames.length} name(s), ${requests.length} contact request(s)`)
  }

  async getDashPayContacts(walletId: string): Promise<DashPayContact[]> {
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.requests == null) await this.refreshDashPay(walletId)

    const identifiers = (await this.identityDAO.getIdentitiesByWalletId(walletId)).map(entry => entry.identifier)
    return dashPayContacts(cache.requests ?? [], identifiers, cache.contactKeys)
      .map(contact => ({...contact, usernames: cache.contactNames.get(contact.contactId) ?? []}))
  }

  // Accepting a request is sending one back, so this does both.
  async sendDashPayContactRequest(walletId: string, identifier: string, recipient: string, password: string): Promise<DashPayContact[]> {
    const identity = await this.requireIdentity(walletId, identifier)
    if (recipient === identifier) {
      throw new Error('An identity cannot send a contact request to itself')
    }

    log.info(`contact request ${identifier} -> ${recipient}: sending`)
    await withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet, seed}) => {
      const {stHash} = await this.platform.request('dashPayContactRequestSend', wallet.network, {
        seed, identifier, identityIndex: identity.identityIndex, recipient,
      })
      log.info(`contact request ${identifier} -> ${recipient}: sent ${stHash}`)

      // Our chain for them derives from this key; a wallet older than the column has none yet.
      if (wallet.dashPayXpub == null) {
        const account = HDKey.fromMasterSeed(seed, HD_VERSIONS[wallet.network]).derive(dashPayAccountPath(wallet.network))
        await this.walletDAO.setDashPayXpub(walletId, account.publicExtendedKey)
      }
      // Sent by now, so a failed refresh must not report the request as not sent.
      await this.refreshDashPay(walletId).catch(err => log.warn(`contact request ${identifier} -> ${recipient}: not refreshed:`, err))

      // Accepting holds the seed anyway, so the key they sent us is decrypted now.
      const theirs = this.dashPayCache.wallet(walletId).requests?.some(request => request.ownerId === recipient && request.toUserId === identifier)
      if (theirs) {
        await this.dashPayContactXpub(walletId, wallet.network, seed, identifier, recipient)
          .catch(err => log.warn(`contact request ${recipient} -> ${identifier}: key not decrypted:`, err))
      }
    })
    return this.getDashPayContacts(walletId)
  }

  // The key a contact sent us to pay them on is encrypted to our DECRYPTION key,
  // so it is decrypted inside an unlock the caller already holds, then kept in memory.
  async dashPayContactXpub(walletId: string, network: Network, seed: Uint8Array, identifier: string, contactId: string): Promise<string> {
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.requests == null) await this.refreshDashPay(walletId)

    const identity = await this.identityDAO.getByIdentifier(walletId, identifier)
    const request = cache.requests?.findLast(request => request.ownerId === contactId && request.toUserId === identifier)
    if (identity == null || request == null) {
      throw new Error('This contact has not sent this identity a contact request')
    }
    const known = cache.contactKeys.get(request.id)
    if (known != null) return known

    const broken = 'Payments to this contact are unavailable — ask them to send you a new contact request'
    if (known === null) throw new Error(broken)

    const {xpub} = await this.platform.request('dashPayContactKey', network, {seed, identifier, identityIndex: identity.identityIndex, request})
    cache.contactKeys.set(request.id, xpub)
    if (xpub == null) throw new Error(broken)

    log.info(`contact request ${contactId} -> ${identifier}: key decrypted`)
    return xpub
  }

  async getUsernames(walletId: string): Promise<Username[]> {
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.usernames == null) await this.refreshDashPay(walletId)

    return cache.usernames ?? []
  }

  async searchUsernames(walletId: string, prefix: string): Promise<UsernameSearchResult[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const {results} = await this.platform.request('usernameSearch', wallet.network, {prefix})
    return results
  }

  async getUsernamesForSale(walletId: string): Promise<UsernameListing[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const {listings} = await this.platform.request('usernameListings', wallet.network, {})
    return listings
  }

  async registerUsername(walletId: string, identifier: string, label: string, password: string): Promise<Username> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: registering for ${identifier}`)
    const check = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameRegister', wallet.network, {seed, identifier, identityIndex: identity.identityIndex, label}))

    const username: Username = {...check, identifier, label, normalizedLabel: convertToHomographSafeChars(label)}

    // Paid for by now, so a failed refresh must not report it as not registered.
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.usernames == null) await this.refreshDashPay(walletId).catch(err => log.warn(`${label}: names not refreshed:`, err))
    cache.usernames = [...(cache.usernames ?? []).filter(known => known.identifier !== identifier || known.normalizedLabel !== username.normalizedLabel), username]

    log.info(`${label}: ${username.status}`)
    return username
  }

  async deleteUsername(walletId: string, identifier: string, label: string, password: string): Promise<void> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: deleting for ${identifier}`)
    await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameDelete', wallet.network, {seed, identifier, identityIndex: identity.identityIndex, label}))

    this.forgetUsername(walletId, identifier, label)
  }

  async tombstoneUsername(walletId: string, identifier: string, label: string, password: string): Promise<void> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: tombstoning for ${identifier}`)
    await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameTombstone', wallet.network, {seed, identifier, identityIndex: identity.identityIndex, label}))

    this.forgetUsername(walletId, identifier, label)
  }

  async setUsernamePrice(walletId: string, identifier: string, label: string, price: bigint, password: string): Promise<void> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: listing for ${identifier} at ${price} credits`)
    await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameSetPrice', wallet.network, {
        seed, identifier, identityIndex: identity.identityIndex, label, price,
      }))
  }

  async delistUsername(walletId: string, identifier: string, label: string, password: string): Promise<void> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: removing from sale for ${identifier}`)
    await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameDelist', wallet.network, {
        seed, identifier, identityIndex: identity.identityIndex, label,
      }))
  }

  async transferUsername(walletId: string, identifier: string, label: string, recipient: string, password: string): Promise<void> {
    const identity = await this.requireIdentity(walletId, identifier)
    const recipientIdentity = await this.identityDAO.getByIdentifier(walletId, recipient)

    log.info(`${label}: transferring from ${identifier} to ${recipient}`)
    const check = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameTransfer', wallet.network, {
        seed, identifier, identityIndex: identity.identityIndex, label, recipient,
      }))

    const normalizedLabel = convertToHomographSafeChars(label)
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.usernames == null) await this.refreshDashPay(walletId).catch(err => log.warn(`${label}: names not refreshed:`, err))
    const remaining = (cache.usernames ?? []).filter(known =>
      !(known.identifier === identifier && known.normalizedLabel === normalizedLabel))
    cache.usernames = recipientIdentity == null
      ? remaining
      : [
        ...remaining.filter(known => !(known.identifier === recipientIdentity.identifier && known.normalizedLabel === normalizedLabel)),
        {...check, identifier: recipientIdentity.identifier, label, normalizedLabel},
      ]

    log.info(`${label}: transferred to ${recipient}`)
  }

  async buyUsername(walletId: string, identifier: string, label: string, password: string): Promise<Username> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${label}: buying for ${identifier}`)
    const check = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('usernameBuy', wallet.network, {
        seed, identifier, identityIndex: identity.identityIndex, label,
      }))

    const username: Username = {...check, identifier, label, normalizedLabel: convertToHomographSafeChars(label)}

    // Paid for by now, so a failed refresh must not report the purchase as not made.
    const cache = this.dashPayCache.wallet(walletId)
    if (cache.usernames == null) await this.refreshDashPay(walletId).catch(err => log.warn(`${label}: names not refreshed:`, err))
    cache.usernames = [
      ...(cache.usernames ?? []).filter(known => known.normalizedLabel !== username.normalizedLabel),
      username,
    ]

    log.info(`${label}: bought, ${username.status}`)
    return username
  }

  private forgetUsername(walletId: string, identifier: string, label: string): void {
    const normalizedLabel = convertToHomographSafeChars(label)
    const cache = this.dashPayCache.wallet(walletId)
    cache.usernames = cache.usernames?.filter(username => username.identifier !== identifier || username.normalizedLabel !== normalizedLabel) ?? null
  }

  async getIdentityPrivateKeys(walletId: string, identifier: string, password: string): Promise<IdentityPrivateKey[]> {
    const identity = await this.requireIdentity(walletId, identifier)

    log.info(`${identifier}: revealing its private keys`)
    const {keys} = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('identityPrivateKeys', wallet.network, {seed, identifier, identityIndex: identity.identityIndex}))
    return keys
  }

  // Disabling is final: Platform has no way to enable a key again.
  async updateIdentityKeys(walletId: string, identifier: string, {add, disable}: IdentityKeysUpdate, password: string): Promise<string> {
    const identity = await this.requireIdentity(walletId, identifier)

    if (add.length === 0 && disable.length === 0) {
      throw new Error('Choose a key to add or disable')
    }
    if (add.length > MAX_KEYS_PER_TRANSITION) {
      throw new Error(`Add at most ${MAX_KEYS_PER_TRANSITION} keys at a time`)
    }
    if (disable.length > MAX_KEYS_TO_DISABLE) {
      throw new Error(`Disable at most ${MAX_KEYS_TO_DISABLE} keys at a time`)
    }
    if (new Set(disable).size !== disable.length) {
      throw new Error('A key is listed twice')
    }

    log.info(`${identifier}: adding ${add.map(key => `${key.purpose} ${key.securityLevel}`).join(', ') || 'no keys'}, disabling ${disable.join(', ') || 'none'}`)
    const {stHash} = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('identityUpdateKeys', wallet.network, {seed, identifier, identityIndex: identity.identityIndex, add, disable}))
    log.info(`${identifier}: keys updated in ${stHash}`)
    return stHash
  }

  // Feeds the credits half of the wallet balance, so it skips the DPNS lookup
  // the display list needs.
  async totalCredits(walletId: string, network: Network): Promise<bigint> {
    const stored = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const {infos} = await this.platform.request('identityInfos', network, {
      identifiers: stored.map(identity => identity.identifier),
      skipDPNS: true,
    })
    return infos.reduce((acc, info) => acc + info.balance, 0n)
  }

  async getIdentityBalance(identifier: string): Promise<bigint> {
    const wallet = await requireSelectedWallet(this.walletDAO)
    const {credits} = await this.platform.request('identityBalance', wallet.network, {identifier})
    return credits
  }

  async getIdentityNonce(identifier: string): Promise<bigint> {
    const wallet = await requireSelectedWallet(this.walletDAO)
    const {nonce} = await this.platform.request('identityNonce', wallet.network, {identifier})
    return nonce
  }
}
