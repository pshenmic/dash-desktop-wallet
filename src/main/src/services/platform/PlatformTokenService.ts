import { DEFAULT_WATCHED_TOKENS, MAX_WATCHED_TOKENS } from '../../constants/tokens'
import { IdentityDAO } from '../../database/IdentityDAO'
import { WalletDAO } from '../../database/WalletDAO'
import { WatchedTokenDAO } from '../../database/WatchedTokenDAO'
import type { Network } from '../../types/Network'
import type {
  PlatformTokenBalance,
  PlatformTokenHistory,
  PlatformTokenInfo,
  TokenSource,
  TransferPlatformTokenParams,
  TransferPlatformTokenResult,
} from '../../types/PlatformToken'
import {
  isTokenWatchLimitReached,
  isValidBase58IdentityId,
  isValidBase58TokenId,
  validateTokenNote,
} from '../../utils/platformTokens'
import { requireWallet } from '../../utils/requireWallet'
import { withUnlockedWallet } from '../../utils/walletSeed'
import { PlatformWorkerService } from './PlatformWorkerService'

export class PlatformTokenService {
  private walletDAO: WalletDAO
  private identityDAO: IdentityDAO
  private watchedTokenDAO: WatchedTokenDAO
  private platform: PlatformWorkerService

  constructor(
    walletDAO: WalletDAO,
    identityDAO: IdentityDAO,
    watchedTokenDAO: WatchedTokenDAO,
    platform: PlatformWorkerService,
  ) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.watchedTokenDAO = watchedTokenDAO
    this.platform = platform
  }

  private async watchListForWallet(
    walletId: string,
    network: Network,
  ): Promise<Array<{ tokenId: string; source: TokenSource }>> {
    const out: Array<{ tokenId: string; source: TokenSource }> = []
    const seen = new Set<string>()
    for (const tokenId of DEFAULT_WATCHED_TOKENS[network]) {
      if (!seen.has(tokenId)) {
        seen.add(tokenId)
        out.push({ tokenId, source: 'default' })
      }
    }
    const stored = await this.watchedTokenDAO.listByWallet(walletId)
    for (const row of stored) {
      if (!seen.has(row.tokenId)) {
        seen.add(row.tokenId)
        out.push({ tokenId: row.tokenId, source: 'added' })
      }
    }
    return out
  }

  async getIdentityTokenBalances(
    walletId: string,
    identityId: string | null,
  ): Promise<PlatformTokenBalance[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (identityId != null) {
      if (!isValidBase58IdentityId(identityId)) {
        throw new Error('Invalid identity ID')
      }
      const identity = await this.identityDAO.getByIdentifier(walletId, identityId)
      if (identity == null) {
        throw new Error('Identity not found in this wallet')
      }
    }

    const list = await this.watchListForWallet(walletId, wallet.network)
    if (list.length === 0) return []

    const { balances } = await this.platform.request('tokenBalances', wallet.network, {
      identityId,
      tokens: list,
    })

    for (const row of balances) {
      if (row.source === 'added' && row.token != null) {
        const existing = await this.watchedTokenDAO.get(walletId, row.tokenId)
        if (existing != null) {
          await this.watchedTokenDAO.upsert({
            ...existing,
            contractId: row.token.contractId,
            position: row.token.position,
            name: row.token.name,
            pluralName: row.token.pluralName,
            decimals: row.token.decimals,
            keepsTransferHistory: row.token.keepsTransferHistory,
            transferable: row.token.transferable,
          })
        }
      }
    }

    return balances
  }

  async addWatchedToken(walletId: string, rawTokenId: string): Promise<PlatformTokenInfo> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const tokenId = rawTokenId.trim()
    if (!isValidBase58TokenId(tokenId)) {
      throw new Error('Enter a valid Base58 token ID')
    }

    const isDefault = DEFAULT_WATCHED_TOKENS[wallet.network].includes(tokenId)
    const existing = await this.watchedTokenDAO.get(walletId, tokenId)
    if (!isDefault && existing == null) {
      const addedCount = await this.watchedTokenDAO.countAdded(walletId)
      if (isTokenWatchLimitReached(addedCount)) {
        throw new Error(`At most ${MAX_WATCHED_TOKENS} tokens can be added per wallet`)
      }
    }

    const source: TokenSource = isDefault ? 'default' : 'added'
    const outcome = await this.platform.request('tokenInfo', wallet.network, { tokenId, source })
    if (outcome.token === null) {
      throw new Error(
        outcome.unreadable === 'unverified'
          ? 'Could not verify this token on Dash Platform'
          : 'Platform has no token with this ID',
      )
    }

    if (!isDefault) {
      await this.watchedTokenDAO.upsert({
        walletId,
        tokenId: outcome.token.tokenId,
        contractId: outcome.token.contractId,
        position: outcome.token.position,
        name: outcome.token.name,
        pluralName: outcome.token.pluralName,
        decimals: outcome.token.decimals,
        keepsTransferHistory: outcome.token.keepsTransferHistory,
        transferable: outcome.token.transferable,
        source: 'added',
        addedAt: existing?.addedAt ?? Math.floor(Date.now() / 1000),
      })
    }

    return outcome.token
  }

  async removeWatchedToken(walletId: string, rawTokenId: string): Promise<void> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const tokenId = rawTokenId.trim()
    if (!isValidBase58TokenId(tokenId)) {
      throw new Error('Invalid token ID')
    }
    if (DEFAULT_WATCHED_TOKENS[wallet.network].includes(tokenId)) {
      throw new Error('Default tokens cannot be removed')
    }
    await this.watchedTokenDAO.delete(walletId, tokenId)
  }

  async getTokenTransferHistory(
    walletId: string,
    identityId: string,
    rawTokenId: string,
  ): Promise<PlatformTokenHistory> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const tokenId = rawTokenId.trim()
    if (!isValidBase58IdentityId(identityId)) {
      throw new Error('Invalid identity ID')
    }
    if (!isValidBase58TokenId(tokenId)) {
      throw new Error('Invalid token ID')
    }
    const identity = await this.identityDAO.getByIdentifier(walletId, identityId)
    if (identity == null) {
      throw new Error('Identity not found in this wallet')
    }

    const list = await this.watchListForWallet(walletId, wallet.network)
    const entry = list.find(item => item.tokenId === tokenId)
    if (entry == null) {
      throw new Error('This token is not on this wallet watchlist')
    }

    return this.platform.request('tokenTransferHistory', wallet.network, {
      identityId,
      tokenId,
      source: entry.source,
    })
  }

  async transferPlatformToken(
    walletId: string,
    params: TransferPlatformTokenParams,
    password: string,
  ): Promise<TransferPlatformTokenResult> {
    const fromIdentityId = params.fromIdentityId.trim()
    const recipientIdentityId = params.recipientIdentityId.trim()
    const tokenId = params.tokenId.trim()
    const publicNote = params.publicNote != null && params.publicNote.trim().length > 0
      ? params.publicNote.trim()
      : null

    if (!isValidBase58IdentityId(fromIdentityId)) {
      throw new Error('Invalid sender identity ID')
    }
    if (!isValidBase58IdentityId(recipientIdentityId)) {
      throw new Error('Enter a valid Base58 recipient identity ID')
    }
    if (fromIdentityId === recipientIdentityId) {
      throw new Error('Recipient identity must be different from sender')
    }
    if (!isValidBase58TokenId(tokenId)) {
      throw new Error('Invalid token ID')
    }
    if (typeof params.amount !== 'bigint' || params.amount <= 0n) {
      throw new Error('Token transfer amount must be a positive integer in base units')
    }
    const noteError = validateTokenNote(publicNote)
    if (noteError !== null) {
      throw new Error(noteError)
    }

    const identity = await this.identityDAO.getByIdentifier(walletId, fromIdentityId)
    if (identity == null) {
      throw new Error('Identity not found in this wallet')
    }

    const { stHash } = await withUnlockedWallet(this.walletDAO, walletId, password, async ({ wallet, seed }) => {
      const list = await this.watchListForWallet(walletId, wallet.network)
      if (!list.some(item => item.tokenId === tokenId)) {
        throw new Error('This token is not on this wallet watchlist')
      }
      return this.platform.request('tokenTransfer', wallet.network, {
        seed,
        identityIndex: identity.identityIndex,
        fromIdentityId,
        tokenId,
        recipientIdentityId,
        amount: params.amount,
        publicNote,
      })
    })

    return {
      stHash,
      tokenId,
      fromIdentityId,
      recipientIdentityId,
      amount: params.amount,
      publicNote,
    }
  }
}
