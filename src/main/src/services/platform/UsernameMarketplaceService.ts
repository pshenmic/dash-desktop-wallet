import {IdentityDAO} from '../../database/IdentityDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {Identity} from '../../types/Identity'
import type {
  MarketplaceBrowseQuery,
  MarketplaceBrowseResult,
  MarketplaceDetailResult,
  MarketplaceTradeResult,
} from '../../types/UsernameMarketplace'
import {Logger} from '../../utils/logger'
import {requireWallet} from '../../utils/requireWallet'
import {
  purchaseReserveCredits,
  validateBase58Identifier,
} from '../../utils/usernameMarketplace'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {IdentityService} from './IdentityService'
import {PlatformWorkerService} from './PlatformWorkerService'

const log = new Logger('marketplace')

export class UsernameMarketplaceService {
  private walletDAO: WalletDAO
  private identityDAO: IdentityDAO
  private identityService: IdentityService
  private platform: PlatformWorkerService

  constructor(
    walletDAO: WalletDAO,
    identityDAO: IdentityDAO,
    identityService: IdentityService,
    platform: PlatformWorkerService,
  ) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.identityService = identityService
    this.platform = platform
  }

  private async requireIdentity(walletId: string, identifier: string): Promise<Identity> {
    const identity = await this.identityDAO.getByIdentifier(walletId, identifier)
    if (identity == null) {
      throw new Error('Identity not found in this wallet')
    }
    return identity
  }

  private refreshNamesInBackground(walletId: string): void {
    this.identityService.refreshDashPay(walletId).catch(err => {
      log.warn(`${walletId}: DashPay refresh after marketplace trade failed:`, err)
    })
  }

  async browse(walletId: string, query: MarketplaceBrowseQuery = {}): Promise<MarketplaceBrowseResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    return this.platform.request('marketplaceBrowse', wallet.network, {
      prefix: query.prefix,
      limit: query.limit,
      startAfter: query.startAfter,
    })
  }

  async detail(walletId: string, normalizedLabel: string): Promise<MarketplaceDetailResult | null> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    return this.platform.request('marketplaceDetail', wallet.network, {normalizedLabel})
  }

  async setPrice(
    walletId: string,
    identityId: string,
    documentId: string,
    priceCredits: bigint | null,
    password: string,
  ): Promise<MarketplaceTradeResult> {
    if (!validateBase58Identifier(documentId)) {
      throw new Error('Invalid username document ID')
    }
    if (priceCredits != null && priceCredits < 0n) {
      throw new Error('Price cannot be negative')
    }
    const identity = await this.requireIdentity(walletId, identityId)
    log.info(`${documentId}: setting price=${priceCredits ?? 'delist'} for ${identityId}`)

    const result = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('marketplaceSetPrice', wallet.network, {
        seed,
        identifier: identityId,
        identityIndex: identity.identityIndex,
        documentId,
        priceCredits: priceCredits === 0n ? null : priceCredits,
      }))

    this.refreshNamesInBackground(walletId)
    return result
  }

  async purchase(
    walletId: string,
    buyerIdentityId: string,
    documentId: string,
    priceCredits: bigint,
    password: string,
  ): Promise<MarketplaceTradeResult> {
    if (!validateBase58Identifier(documentId)) {
      throw new Error('Invalid username document ID')
    }
    if (priceCredits <= 0n) {
      throw new Error('Purchase price must be greater than 0')
    }
    purchaseReserveCredits(priceCredits)
    const identity = await this.requireIdentity(walletId, buyerIdentityId)
    log.info(`${documentId}: purchasing for ${priceCredits} credits as ${buyerIdentityId}`)

    const result = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('marketplacePurchase', wallet.network, {
        seed,
        identifier: buyerIdentityId,
        identityIndex: identity.identityIndex,
        documentId,
        priceCredits,
      }))

    this.refreshNamesInBackground(walletId)
    return result
  }

  async transfer(
    walletId: string,
    ownerIdentityId: string,
    documentId: string,
    recipientIdentityId: string,
    password: string,
  ): Promise<MarketplaceTradeResult> {
    if (!validateBase58Identifier(documentId)) {
      throw new Error('Invalid username document ID')
    }
    if (!validateBase58Identifier(recipientIdentityId)) {
      throw new Error('Invalid recipient identity ID')
    }
    if (ownerIdentityId === recipientIdentityId) {
      throw new Error('Cannot transfer a username to the same identity')
    }
    const identity = await this.requireIdentity(walletId, ownerIdentityId)
    log.info(`${documentId}: transferring from ${ownerIdentityId} to ${recipientIdentityId}`)

    const result = await withUnlockedWallet(this.walletDAO, walletId, password, ({wallet, seed}) =>
      this.platform.request('marketplaceTransfer', wallet.network, {
        seed,
        identifier: ownerIdentityId,
        identityIndex: identity.identityIndex,
        documentId,
        recipientIdentityId,
      }))

    this.refreshNamesInBackground(walletId)
    return result
  }
}
