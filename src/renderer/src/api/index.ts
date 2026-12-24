import { WalletTxDto } from '@renderer/types/WalletTransaction'
import { TransferOperation } from '../enums/TransferOperation'
import { AddressKeyInfoDto, AutomaticBackupEntryDto, BackupFileInspectionDto, BackupPolicyDto, BackupResultDto, CoreExportFormat, CoreExportResultDto, CoreImportOptionsDto, CoreImportResultDto, RestoreBackupResultDto, UsernameDto, UsernameSearchResultDto, MarketplaceBrowseQueryDto, MarketplaceBrowseResultDto, MarketplaceDetailResultDto, MarketplaceTradeResultDto, IdentityKeysUpdateDto, IdentityPrivateKeyDto, DashPayContactDto, DashPayPaymentDto, AssetLockFundingKind, AssetLockFundingState, ConnectionType, Contact, ConsoleCommandInfoDto, ConsoleExecuteResultDto, DapiUrlStatus, DexCatalogDto, DexOrderDto, DexQuoteComparisonDto, DexQuoteRequestDto, CreateDexSwapOrderParamsDto, ExecuteDexSellSwapParamsDto, ExecuteDexSellSwapResultDto, DisplayUnit, ExchangeRatesResult, IdentityCreateResult, LogFileContent, LogFileInfo, LogLevel, Network, PaymentRequestDto, PeerInfo, PeerMode, PlatformAddressDto, PlatformSendResult, PreferencesJSON, ProtocolCompatibility, SendResult, ShieldResult, ShieldedNotesInfo, ShieldedPoolInfo, ShieldedSpendState, ShieldedStatus, ShieldedSyncState, FeeParams, OperationFee, PreviewParams, TransactionPreview, TxLockStatus, UpdateCheckResult, UpdateSettings, UpdateSettingsPatch, WalletHistory, CoreRecipient, CoreSpendSource, PlatformSpendSource, PlatformRecipient, ShieldedRecipient, ShieldedSpendSource, ListedUtxo, MasternodeDto, MasternodeCollateralDto, NetworkMasternodeDto, MasternodeIdentityInfoDto, ImportedMasternodeKeyDto, MasternodeKeyRole, MasternodeRegistrationDto, MasternodeRegistrationPreviewDto, MasternodeRegistrationResult, MasternodeRegistrarUpdateDto, MasternodeServiceUpdateDto, MasternodeUpdateResult, RevocationReason, SharedRegistrationConsentResultDto, SharedRegistrationFundingPreviewDto, WatchedMasternodeDto, MasternodeRewardsSummaryDto, WithdrawAllItemRequestDto, WithdrawAllDestination, WithdrawAllResultDto, MasternodeWithdrawalDto, SharedStandbyCreateResultDto, SharedStandbyFileInspectionDto, StandbyDissolveVariant, SharedStandbyBroadcastResultDto, MasternodeKeyRotationPreviewDto, ProposalDto, ProposalTally, GovernanceClockInfoDto, MyProposalDto, ProposalDraftDto, ProposalPreviewDto, ContestedResourceDto, ContestedResourceVoteRequest, ContestedResourceVoteChoice, VoteOutcome, VoteResult, SignTransactionInputDto, VerifyMessageResultDto, TaxCategory, TransactionNoteDto, SecuritySettings, SecuritySettingsUpdate, EnrollQuickUnlockParams, UnlockWithQuickAuthParams, QuickAuthResult, SessionSpendPurpose, SessionSpendAuthorization, PaymentUriParseResult, Bip70OpenResult, Bip70PaymentResult, QrScanResult, ScreenCaptureResult, CreatePsbtResult, DecodePsbtResult, SignPsbtResult, FinalizePsbtResult, BroadcastPsbtResult, PsbtFileResult, DashPayProfileDto, DashPayProfileUpdateDto, AvatarPreviewDto, TipAddressesDto, TipAddressKindDto, DashPayNotificationDto, AppConnectInspectionDto, AppConnectApprovalResultDto, AppConnectGrantDto, StashedLinkDto, InvitationInspectionDto, InvitationClaimResultDto, PlatformTokenBalance, PlatformTokenHistory, PlatformTokenInfo, TransferPlatformTokenParams, TransferPlatformTokenResult, DetailedPeerInfo, NodeInfo, RescanStart, RescanState, ExploreStatusDto, MerchantQuery, MerchantPageDto, AtmQuery, AtmPageDto, ExploreCoord, MerchantDetailDto, MapTileResultDto, ExploreRowKind, ExploreAction, BuyProvider, ExplorePlaceDto, GiftCardProviderId, GiftCardEmailProviderId, GiftCardProviderStatusDto, GiftCardAuthResultDto, GiftCardCatalogResultDto, CreateGiftCardQuoteParamsDto, GiftCardQuoteDto, PurchaseGiftCardParamsDto, GiftCardOrderDto, CoinJoinSettingsDto, CoinJoinSettingsPatchDto, CoinJoinStatusDto, MixedUtxoDto, WalletConnectStatusDto, WalletConnectConfigUpdateDto, WalletConnectPairResultDto, WalletConnectSessionDto, WalletConnectPendingRequestDto, WalletConnectRespondParamsDto, TrezorDiscoveryResult, TrezorPairResult, TrezorPromptState, TrezorSignTransactionResult, TrezorVerifyAddressResult } from './types'

export class API {
  private static get api() {
    return window.electronAPI
  }

  static async getPreferences(): Promise<PreferencesJSON> {
    return this.api.getPreferences() as Promise<PreferencesJSON>
  }

  static async setLanguage(language: string): Promise<void> {
    return this.api.setLanguage(language)
  }

  static async setDisplayUnit(displayUnit: DisplayUnit): Promise<void> {
    return this.api.setDisplayUnit(displayUnit)
  }

  static async getUpdateSettings(): Promise<UpdateSettings> {
    return this.api.getUpdateSettings() as Promise<UpdateSettings>
  }

  static async setUpdateSettings(patch: UpdateSettingsPatch): Promise<UpdateSettings> {
    return this.api.setUpdateSettings(patch) as Promise<UpdateSettings>
  }

  static async checkForUpdates(force?: boolean): Promise<UpdateCheckResult> {
    return this.api.checkForUpdates(force) as Promise<UpdateCheckResult>
  }

  static async getProtocolCompatibility(walletId?: string | null): Promise<ProtocolCompatibility> {
    return this.api.getProtocolCompatibility(walletId) as Promise<ProtocolCompatibility>
  }

  static async setLogLevel(logLevel: LogLevel): Promise<void> {
    return this.api.setLogLevel(logLevel)
  }

  static async setConnectionType(connectionType: ConnectionType): Promise<void> {
    return this.api.setConnectionType(connectionType)
  }

  static async getConnectedPeers(): Promise<PeerInfo[]> {
    return this.api.getConnectedPeers() as Promise<PeerInfo[]>
  }

  static async setPeerMode(mode: PeerMode): Promise<void> {
    return this.api.setPeerMode(mode)
  }

  static async pushStaticPeer(network: Network, peer: string): Promise<string[]> {
    return this.api.pushStaticPeer(network, peer) as Promise<string[]>
  }

  static async removeStaticPeer(network: Network, peer: string): Promise<string[]> {
    return this.api.removeStaticPeer(network, peer) as Promise<string[]>
  }

  static async getStaticPeers(network: Network): Promise<string[]> {
    return this.api.getStaticPeers(network) as Promise<string[]>
  }

  static async setBannedPeers(network: Network, peers: string[]): Promise<void> {
    return this.api.setBannedPeers(network, peers)
  }

  static async getBannedPeers(network: Network): Promise<string[]> {
    return this.api.getBannedPeers(network) as Promise<string[]>
  }

  static async setDnsSeeds(network: Network, seeds: string[]): Promise<void> {
    return this.api.setDnsSeeds(network, seeds)
  }

  static async getDnsSeeds(network: Network): Promise<string[]> {
    return this.api.getDnsSeeds(network) as Promise<string[]>
  }

  static async setDynamicPeers(network: Network, peers: string[]): Promise<void> {
    return this.api.setDynamicPeers(network, peers)
  }

  static async getDynamicPeers(network: Network): Promise<string[]> {
    return this.api.getDynamicPeers(network) as Promise<string[]>
  }

  static async setDapiMode(mode: PeerMode): Promise<void> {
    return this.api.setDapiMode(mode)
  }

  static async setDapiUrls(network: Network, dapiUrls: string[]): Promise<void> {
    return this.api.setDapiUrls(network, dapiUrls)
  }

  static async getDapiUrls(network: Network): Promise<string[]> {
    return this.api.getDapiUrls(network) as Promise<string[]>
  }

  static async getActiveDapiUrls(network: Network): Promise<DapiUrlStatus[]> {
    return this.api.getActiveDapiUrls(network) as Promise<DapiUrlStatus[]>
  }

  static async setFiatCurrency(currency: string): Promise<void> {
    return this.api.setFiatCurrency(currency)
  }

  static async setPlatformFeeMultiplier(operation: TransferOperation, multiplier: number): Promise<void> {
    return this.api.setPlatformFeeMultiplier(operation, multiplier)
  }

  static async setCoreFeeMultiplier(coreFeeMultiplier: number): Promise<void> {
    return this.api.setCoreFeeMultiplier(coreFeeMultiplier)
  }

  static async getCollectMetrics(): Promise<boolean> {
    return this.api.getCollectMetrics()
  }

  static async setCollectMetrics(collectMetrics: boolean): Promise<void> {
    return this.api.setCollectMetrics(collectMetrics)
  }

  static async startWalletSync(walletId: string): Promise<void> {
    return this.api.startWalletSync(walletId)
  }

  static async stopWalletSync(): Promise<void> {
    return this.api.stopWalletSync()
  }

  static async resetWalletSync(network: Network): Promise<void> {
    await this.api.resetWalletSync(network)
  }

  static async hasSyncProgress(walletId: string): Promise<boolean> {
    return this.api.hasSyncProgress(walletId)
  }

  static async createWallet(seedphrase: string, network: Network, password: string): Promise<string> {
    return this.api.createWallet(seedphrase, network, password)
  }

  static async getAddresses(walletId: string) {
    return this.api.getAddresses(walletId)
  }

  static async addWalletAddress(walletId: string, isChange: boolean): Promise<string> {
    return this.api.addWalletAddress(walletId, isChange)
  }

  static async getReceiveAddress(walletId: string): Promise<string | null> {
    return this.api.getReceiveAddress(walletId)
  }

  static async getStatus() {
    return this.api.getStatus()
  }

  static async getAllWallets() {
    return this.api.getAllWallets()
  }

  static async setWalletLabel(walletId: string, label: string | null): Promise<void> {
    return this.api.setWalletLabel(walletId, label)
  }

  static async setAddressLabel(walletId: string, address: string, label: string): Promise<void> {
    return this.api.setAddressLabel(walletId, address, label)
  }

  static async getTransactions(walletId: string): Promise<WalletHistory> {
    return this.api.getTransactions(walletId) as Promise<WalletHistory>
  }

  static async getTransactionNotes(walletId: string): Promise<TransactionNoteDto[]> {
    return this.api.getTransactionNotes(walletId)
  }

  static async setTransactionNote(
    walletId: string,
    txid: string,
    note: string | null,
    taxCategory: TaxCategory | null,
  ): Promise<TransactionNoteDto | null> {
    return this.api.setTransactionNote(walletId, txid, note, taxCategory)
  }

  static async getUtxos(walletId: string): Promise<ListedUtxo[]> {
    return this.api.getUtxos(walletId)
  }

  static async setUtxoLocked(walletId: string, txid: string, vout: number, locked: boolean): Promise<void> {
    return this.api.setUtxoLocked(walletId, txid, vout, locked)
  }

  static async getTransactionByHash(hash: string, network: Network): Promise<WalletTxDto> {
    return this.api.getTransactionByHash(hash, network) as Promise<WalletTxDto>
  }

  static async getIdentities(walletId: string) {
    return this.api.getIdentities(walletId)
  }

  static async getMasternodes(walletId: string): Promise<MasternodeDto[] | null> {
    return this.api.getMasternodes(walletId)
  }

  static async getMasternodeCollaterals(walletId: string): Promise<MasternodeCollateralDto[]> {
    return this.api.getMasternodeCollaterals(walletId)
  }

  static async getMasternodeIdentities(walletId: string): Promise<MasternodeIdentityInfoDto[]> {
    return this.api.getMasternodeIdentities(walletId)
  }

  static async getImportedMasternodeKeys(walletId: string): Promise<ImportedMasternodeKeyDto[]> {
    return this.api.getImportedMasternodeKeys(walletId)
  }

  static async getUnmatchedImportedMasternodeKeys(walletId: string): Promise<ImportedMasternodeKeyDto[] | null> {
    return this.api.getUnmatchedImportedMasternodeKeys(walletId)
  }

  // Answers the listed nodes carrying the key without storing it, so an import
  // can show what it is first. Null while no masternode list has arrived.
  static async checkMasternodeKey(walletId: string, role: MasternodeKeyRole, privateKey: string): Promise<NetworkMasternodeDto[] | null> {
    return this.api.checkMasternodeKey(walletId, role, privateKey)
  }

  // Owner and voting keys are WIF, an operator key the hex BLS secret. Every
  // imported key needs the wallet password, since its secret is encrypted so it
  // can sign consent, funding, a vote or an operator update. Answers the nodes
  // the key was found on, which is empty for one not registered yet, and null
  // while no masternode list has arrived to search (the key is kept).
  static async importMasternodeKey(walletId: string, role: MasternodeKeyRole, privateKey: string, password?: string): Promise<MasternodeDto[] | null> {
    return this.api.importMasternodeKey(walletId, role, privateKey, password)
  }

  static async removeMasternodeKey(walletId: string, key: ImportedMasternodeKeyDto): Promise<void> {
    return this.api.removeMasternodeKey(walletId, key)
  }

  static async signAndBroadcastMasternodeRegistration(walletId: string, unsignedHex: string, password: string): Promise<MasternodeRegistrationResult> {
    return this.api.signAndBroadcastMasternodeRegistration(walletId, unsignedHex, password)
  }

  static async previewMasternodeRegistration(walletId: string, registration: MasternodeRegistrationDto): Promise<MasternodeRegistrationPreviewDto> {
    return this.api.previewMasternodeRegistration(walletId, registration)
  }

  // Participant side of a shared registration prepared elsewhere: what this
  // wallet can consent to and fund, then the signatures and partially signed tx.
  static async previewSharedMasternodeRegistration(walletId: string, txHex: string): Promise<SharedRegistrationFundingPreviewDto> {
    return this.api.previewSharedMasternodeRegistration(walletId, txHex)
  }

  static async signSharedMasternodeRegistrationConsent(walletId: string, txHex: string, password: string): Promise<SharedRegistrationConsentResultDto> {
    return this.api.signSharedMasternodeRegistrationConsent(walletId, txHex, password)
  }

  static async updateMasternodeRegistrar(walletId: string, proTxHash: string, update: MasternodeRegistrarUpdateDto, password: string): Promise<MasternodeUpdateResult> {
    return this.api.updateMasternodeRegistrar(walletId, proTxHash, update, password)
  }

  static async updateMasternodeService(walletId: string, proTxHash: string, update: MasternodeServiceUpdateDto, password: string): Promise<MasternodeUpdateResult> {
    return this.api.updateMasternodeService(walletId, proTxHash, update, password)
  }

  static async revokeMasternode(walletId: string, proTxHash: string, reason: RevocationReason, password: string): Promise<MasternodeUpdateResult> {
    return this.api.revokeMasternode(walletId, proTxHash, reason, password)
  }

  static async dissolveSharedMasternode(walletId: string, proTxHash: string, password: string): Promise<MasternodeUpdateResult> {
    return this.api.dissolveSharedMasternode(walletId, proTxHash, password)
  }

  static async addWatchedMasternode(walletId: string, proTxHash: string, label?: string | null): Promise<WatchedMasternodeDto> {
    return this.api.addWatchedMasternode(walletId, proTxHash, label)
  }

  static async removeWatchedMasternode(walletId: string, proTxHash: string): Promise<void> {
    return this.api.removeWatchedMasternode(walletId, proTxHash)
  }

  static async getMasternodeRewardsSummary(walletId: string): Promise<MasternodeRewardsSummaryDto> {
    return this.api.getMasternodeRewardsSummary(walletId)
  }

  static async withdrawAllMasternodeRewards(
    walletId: string,
    items: WithdrawAllItemRequestDto[],
    destination: WithdrawAllDestination,
    password: string,
  ): Promise<WithdrawAllResultDto> {
    return this.api.withdrawAllMasternodeRewards(walletId, items, destination, password)
  }

  static async getMasternodeWithdrawals(walletId: string, proTxHash?: string | null): Promise<MasternodeWithdrawalDto[]> {
    return this.api.getMasternodeWithdrawals(walletId, proTxHash)
  }

  static async createSharedStandbyDissolve(walletId: string, proTxHash: string, password: string): Promise<SharedStandbyCreateResultDto> {
    return this.api.createSharedStandbyDissolve(walletId, proTxHash, password)
  }

  static async inspectSharedStandbyFile(walletId: string, json: string): Promise<SharedStandbyFileInspectionDto> {
    return this.api.inspectSharedStandbyFile(walletId, json)
  }

  static async broadcastSharedStandbyDissolve(
    walletId: string,
    json: string,
    variant?: StandbyDissolveVariant,
  ): Promise<SharedStandbyBroadcastResultDto> {
    return this.api.broadcastSharedStandbyDissolve(walletId, json, variant)
  }

  static async previewMasternodeKeyRotation(
    walletId: string,
    proTxHash: string,
    update: MasternodeRegistrarUpdateDto,
  ): Promise<MasternodeKeyRotationPreviewDto> {
    return this.api.previewMasternodeKeyRotation(walletId, proTxHash, update)
  }

  // Fetches the proposal list, and the votes of one proposal when named; the
  // governance reads below only answer what a refresh brought.
  static async refreshGovernance(walletId: string, proposalHash?: string): Promise<void> {
    return this.api.refreshGovernance(walletId, proposalHash)
  }

  // Null until the source has a list to give; p2p answers once chain.db opens.
  static async getGovernanceProposals(walletId: string): Promise<ProposalDto[] | null> {
    return this.api.getGovernanceProposals(walletId)
  }

  // Null while the votes or the masternode list they are checked against arrive.
  static async getProposalTally(walletId: string, proposalHash: string): Promise<ProposalTally | null> {
    return this.api.getProposalTally(walletId, proposalHash)
  }

  // Every Platform vote poll still open, with its contenders and tallies.
  static async getContestedResources(walletId: string): Promise<ContestedResourceDto[]> {
    return this.api.getContestedResources(walletId)
  }

  // Casts one masternode's vote, signed with its voting key.
  static async voteContestedResource(walletId: string, proTxHash: string, resource: ContestedResourceVoteRequest, choice: ContestedResourceVoteChoice, password: string): Promise<{stHash: string}> {
    return this.api.voteContestedResource(walletId, proTxHash, resource, choice, password)
  }

  static async voteProposal(walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string): Promise<VoteResult[]> {
    return this.api.voteProposal(walletId, proposalHash, outcome, proTxHashes, password)
  }

  static async getGovernanceClockInfo(walletId: string): Promise<GovernanceClockInfoDto> {
    return this.api.getGovernanceClockInfo(walletId)
  }

  static async getMyProposals(walletId: string): Promise<MyProposalDto[]> {
    return this.api.getMyProposals(walletId)
  }

  static async previewProposal(walletId: string, draft: ProposalDraftDto): Promise<ProposalPreviewDto> {
    return this.api.previewProposal(walletId, draft)
  }

  static async createProposal(walletId: string, draft: ProposalDraftDto, password: string): Promise<MyProposalDto> {
    return this.api.createProposal(walletId, draft, password)
  }

  static async submitProposalObject(walletId: string, id: string): Promise<MyProposalDto> {
    return this.api.submitProposalObject(walletId, id)
  }

  static async dismissMyProposal(walletId: string, id: string): Promise<boolean> {
    return this.api.dismissMyProposal(walletId, id)
  }

  // DashPay and DPNS reads answer from memory
  static async getUsernames(walletId: string): Promise<UsernameDto[]> {
    return this.api.getUsernames(walletId) as Promise<UsernameDto[]>
  }

  static async refreshDashPay(walletId: string): Promise<void> {
    return this.api.refreshDashPay(walletId)
  }

  static async searchUsernames(walletId: string, prefix: string): Promise<UsernameSearchResultDto[]> {
    return this.api.searchUsernames(walletId, prefix) as Promise<UsernameSearchResultDto[]>
  }

  static async registerUsername(walletId: string, identifier: string, label: string, password: string): Promise<UsernameDto> {
    return this.api.registerUsername(walletId, identifier, label, password) as Promise<UsernameDto>
  }

  static async browseMarketplaceUsernames(walletId: string, query?: MarketplaceBrowseQueryDto): Promise<MarketplaceBrowseResultDto> {
    return this.api.browseMarketplaceUsernames(walletId, query) as Promise<MarketplaceBrowseResultDto>
  }

  static async getUsernameMarketplaceDetail(walletId: string, normalizedLabel: string): Promise<MarketplaceDetailResultDto | null> {
    return this.api.getUsernameMarketplaceDetail(walletId, normalizedLabel) as Promise<MarketplaceDetailResultDto | null>
  }

  static async setUsernamePrice(
    walletId: string,
    identityId: string,
    documentId: string,
    priceCredits: bigint | null,
    password: string,
  ): Promise<MarketplaceTradeResultDto> {
    return this.api.setUsernamePrice(walletId, identityId, documentId, priceCredits, password) as Promise<MarketplaceTradeResultDto>
  }

  static async purchaseUsername(
    walletId: string,
    buyerIdentityId: string,
    documentId: string,
    priceCredits: bigint,
    password: string,
  ): Promise<MarketplaceTradeResultDto> {
    return this.api.purchaseUsername(walletId, buyerIdentityId, documentId, priceCredits, password) as Promise<MarketplaceTradeResultDto>
  }

  static async transferUsername(
    walletId: string,
    ownerIdentityId: string,
    documentId: string,
    recipientIdentityId: string,
    password: string,
  ): Promise<MarketplaceTradeResultDto> {
    return this.api.transferUsername(walletId, ownerIdentityId, documentId, recipientIdentityId, password) as Promise<MarketplaceTradeResultDto>
  }

  // Price it with estimateFee('identityUpdateKeys', {identityId, keys: add, keyIds: disable}).
  static async updateIdentityKeys(walletId: string, identifier: string, update: IdentityKeysUpdateDto, password: string): Promise<string> {
    return this.api.updateIdentityKeys(walletId, identifier, update, password)
  }

  static async getIdentityPrivateKeys(walletId: string, identifier: string, password: string): Promise<IdentityPrivateKeyDto[]> {
    return this.api.getIdentityPrivateKeys(walletId, identifier, password) as Promise<IdentityPrivateKeyDto[]>
  }

  static async getDashPayContacts(walletId: string): Promise<DashPayContactDto[]> {
    return this.api.getDashPayContacts(walletId) as Promise<DashPayContactDto[]>
  }

  static async getDashPayPayments(walletId: string, identifier: string, contactId: string): Promise<DashPayPaymentDto[]> {
    return this.api.getDashPayPayments(walletId, identifier, contactId) as Promise<DashPayPaymentDto[]>
  }

  // Quote it with estimateFee('coreSend'): the fee does not depend on the address.
  static async sendDashPayPayment(walletId: string, identifier: string, contactId: string, amountDuffs: bigint, password: string): Promise<SendResult> {
    return this.api.sendDashPayPayment(walletId, identifier, contactId, amountDuffs, password) as Promise<SendResult>
  }

  static async sendDashPayContactRequest(walletId: string, identifier: string, recipient: string, password: string): Promise<DashPayContactDto[]> {
    return this.api.sendDashPayContactRequest(walletId, identifier, recipient, password) as Promise<DashPayContactDto[]>
  }

  static async getPlatformAddresses(walletId: string): Promise<PlatformAddressDto[]> {
    return this.api.getPlatformAddresses(walletId) as Promise<PlatformAddressDto[]>
  }

  static async addPlatformAddress(walletId: string): Promise<PlatformAddressDto[]> {
    return this.api.addPlatformAddress(walletId) as Promise<PlatformAddressDto[]>
  }

  static async estimateFee(
    walletId: string,
    operation: TransferOperation,
    params: FeeParams,
  ): Promise<OperationFee> {
    return this.api.estimateFee(walletId, operation, params) as Promise<OperationFee>
  }

  static async previewTransaction(
    walletId: string,
    operation: TransferOperation,
    params: PreviewParams,
  ): Promise<TransactionPreview> {
    return this.api.previewTransaction(walletId, operation, params) as Promise<TransactionPreview>
  }

  static async deleteWallet(walletId: string): Promise<void> {
    return this.api.deleteWallet(walletId)
  }

  static async selectWallet(walletId: string): Promise<void> {
    return this.api.selectWallet(walletId)
  }

  static async getWalletBalance(walletId: string) {
    return this.api.getWalletBalance(walletId)
  }

  static async verifyWalletPassword(walletId: string, password: string) {
    return this.api.verifyWalletPassword(walletId, password)
  }

  static async exportMnemonic(walletId: string, password: string): Promise<string> {
    return this.api.exportMnemonic(walletId, password)
  }

  static async exportKeyByAddress(walletId: string, address: string, password: string): Promise<AddressKeyInfoDto> {
    return this.api.exportKeyByAddress(walletId, address, password) as Promise<AddressKeyInfoDto>
  }

  static async verifyWalletMnemonic(walletId: string, mnemonic: string): Promise<boolean> {
    return this.api.verifyWalletMnemonic(walletId, mnemonic)
  }

  static async resetWalletPassword(walletId: string, mnemonic: string, newPassword: string): Promise<boolean> {
    return this.api.resetWalletPassword(walletId, mnemonic, newPassword)
  }

  static async getExchangeRates(): Promise<ExchangeRatesResult> {
    return this.api.getExchangeRates() as Promise<ExchangeRatesResult>
  }

  static async saveTextFile(defaultFileName: string, content: string): Promise<boolean> {
    return this.api.saveTextFile(defaultFileName, content)
  }

  static async listLogFiles(): Promise<LogFileInfo[]> {
    return this.api.listLogFiles()
  }

  static async getLogFile(name: string): Promise<LogFileContent> {
    return this.api.getLogFile(name)
  }

  static async showLogFileInFolder(name: string): Promise<void> {
    return this.api.showLogFileInFolder(name)
  }

  static async getContacts(network?: Network): Promise<Contact[]> {
    return this.api.getContacts(network) as Promise<Contact[]>
  }

  static async addContact(label: string, address: string, network: Network): Promise<void> {
    return this.api.addContact(label, address, network)
  }

  static async deleteContact(id: number): Promise<void> {
    return this.api.deleteContact(id)
  }

  static async createPaymentRequest(
    walletId: string,
    address: string,
    amountDuffs: bigint | null,
    label: string | null,
    message: string | null = null,
    lockIncoming = false,
  ): Promise<void> {
    return this.api.createPaymentRequest(walletId, address, amountDuffs, label, message, lockIncoming)
  }

  static async getPaymentRequests(walletId: string): Promise<PaymentRequestDto[]> {
    return this.api.getPaymentRequests(walletId)
  }

  static async deletePaymentRequest(walletId: string, id: number): Promise<void> {
    return this.api.deletePaymentRequest(walletId, id)
  }

  static async sendTransaction(walletId: string, recipients: CoreRecipient[], password: string, source?: CoreSpendSource, changeTo?: string): Promise<SendResult> {
    return this.api.sendTransaction(walletId, recipients, password, source, changeTo) as Promise<SendResult>
  }

  static async signTransaction(walletId: string, txHex: string, inputs: SignTransactionInputDto[], password: string): Promise<string> {
    return this.api.signTransaction(walletId, txHex, inputs, password)
  }

  static async signMessage(walletId: string, address: string, message: string, password: string): Promise<string> {
    return this.api.signMessage(walletId, address, message, password)
  }

  static async verifyMessage(address: string, message: string, signature: string, network: Network): Promise<VerifyMessageResultDto> {
    return this.api.verifyMessage(address, message, signature, network)
  }

  static async createPsbt(walletId: string, recipients: CoreRecipient[], source?: CoreSpendSource, changeTo?: string): Promise<CreatePsbtResult> {
    return this.api.createPsbt(walletId, recipients, source, changeTo) as Promise<CreatePsbtResult>
  }

  static async decodePsbt(walletId: string | null, input: string | Uint8Array): Promise<DecodePsbtResult> {
    return this.api.decodePsbt(walletId, input) as Promise<DecodePsbtResult>
  }

  static async signPsbt(walletId: string, input: string | Uint8Array, password: string): Promise<SignPsbtResult> {
    return this.api.signPsbt(walletId, input, password) as Promise<SignPsbtResult>
  }

  static async combinePsbts(walletId: string | null, inputs: Array<string | Uint8Array>): Promise<DecodePsbtResult> {
    return this.api.combinePsbts(walletId, inputs) as Promise<DecodePsbtResult>
  }

  static async finalizePsbt(walletId: string | null, input: string | Uint8Array): Promise<FinalizePsbtResult> {
    return this.api.finalizePsbt(walletId, input) as Promise<FinalizePsbtResult>
  }

  static async broadcastPsbt(walletId: string, input: string | Uint8Array): Promise<BroadcastPsbtResult> {
    return this.api.broadcastPsbt(walletId, input) as Promise<BroadcastPsbtResult>
  }

  static async openPsbtFile(): Promise<PsbtFileResult | null> {
    return this.api.openPsbtFile() as Promise<PsbtFileResult | null>
  }

  static async savePsbtFile(bytes: Uint8Array, suggestedName: string): Promise<boolean> {
    return this.api.savePsbtFile(bytes, suggestedName)
  }

  static async executeConsoleCommand(walletId: string | null, line: string, password?: string): Promise<ConsoleExecuteResultDto> {
    return this.api.executeConsoleCommand(walletId, line, password)
  }

  static async listConsoleCommands(): Promise<ConsoleCommandInfoDto[]> {
    return this.api.listConsoleCommands()
  }

  static async getNodeInfo(walletId: string): Promise<NodeInfo> {
    return this.api.getNodeInfo(walletId) as Promise<NodeInfo>
  }

  static async getDetailedPeers(network: Network): Promise<DetailedPeerInfo[]> {
    return this.api.getDetailedPeers(network) as Promise<DetailedPeerInfo[]>
  }

  static async rotatePeers(network: Network): Promise<number> {
    return this.api.rotatePeers(network)
  }

  static async startWalletRescan(walletId: string, start: RescanStart): Promise<RescanState> {
    return this.api.startWalletRescan(walletId, start) as Promise<RescanState>
  }

  static async cancelWalletRescan(walletId: string): Promise<RescanState> {
    return this.api.cancelWalletRescan(walletId) as Promise<RescanState>
  }

  static async getRescanState(walletId: string): Promise<RescanState> {
    return this.api.getRescanState(walletId) as Promise<RescanState>
  }

  static async dropUnconfirmedTransactions(walletId: string): Promise<number> {
    return this.api.dropUnconfirmedTransactions(walletId)
  }

  static async abandonTransaction(walletId: string, txid: string): Promise<boolean> {
    return this.api.abandonTransaction(walletId, txid)
  }

  static async getTxLockStatus(walletId: string, txid: string): Promise<TxLockStatus> {
    return this.api.getTxLockStatus(walletId, txid) as Promise<TxLockStatus>
  }

  static async getShieldedStatus(): Promise<ShieldedStatus> {
    return this.api.getShieldedStatus() as Promise<ShieldedStatus>
  }

  static async getShieldedPoolInfo(network: Network): Promise<ShieldedPoolInfo> {
    return this.api.getShieldedPoolInfo(network) as Promise<ShieldedPoolInfo>
  }

  static async getShieldedNotesInfo(walletId: string): Promise<ShieldedNotesInfo> {
    return this.api.getShieldedNotesInfo(walletId) as Promise<ShieldedNotesInfo>
  }

  static async startShieldedSync(walletId: string, password: string): Promise<ShieldedSyncState> {
    return this.api.startShieldedSync(walletId, password) as Promise<ShieldedSyncState>
  }

  static async getShieldedSyncState(walletId: string): Promise<ShieldedSyncState> {
    return this.api.getShieldedSyncState(walletId) as Promise<ShieldedSyncState>
  }

  static async refreshShieldedSpentNotes(walletId: string): Promise<ShieldedSyncState> {
    return this.api.refreshShieldedSpentNotes(walletId) as Promise<ShieldedSyncState>
  }

  static async sendPlatformTransfer(walletId: string, source: PlatformSpendSource | null, recipients: PlatformRecipient[], password: string): Promise<PlatformSendResult> {
    return this.api.sendPlatformTransfer(walletId, source, recipients, password) as Promise<PlatformSendResult>
  }

  static async topUpIdentityFromAddresses(walletId: string, identityId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string): Promise<PlatformSendResult> {
    return this.api.topUpIdentityFromAddresses(walletId, identityId, source, amountCredits, password) as Promise<PlatformSendResult>
  }

  static async withdrawPlatformCredits(walletId: string, source: PlatformSpendSource | null, toCoreAddress: string, amountCredits: bigint, password: string): Promise<PlatformSendResult> {
    return this.api.withdrawPlatformCredits(walletId, source, toCoreAddress, amountCredits, password) as Promise<PlatformSendResult>
  }

  static async sendIdentityCredits(walletId: string, identityId: string, toAddress: string, amountCredits: bigint, password: string): Promise<PlatformSendResult> {
    return this.api.sendIdentityCredits(walletId, identityId, toAddress, amountCredits, password) as Promise<PlatformSendResult>
  }

  static async transferIdentityCredits(walletId: string, fromIdentityId: string, toIdentityId: string, amountCredits: bigint, password: string): Promise<PlatformSendResult> {
    return this.api.transferIdentityCredits(walletId, fromIdentityId, toIdentityId, amountCredits, password) as Promise<PlatformSendResult>
  }

  static async withdrawIdentityCredits(walletId: string, identityId: string, toCoreAddress: string, amountCredits: bigint, password: string): Promise<PlatformSendResult> {
    return this.api.withdrawIdentityCredits(walletId, identityId, toCoreAddress, amountCredits, password) as Promise<PlatformSendResult>
  }

  static async createIdentityFromAddresses(walletId: string, source: PlatformSpendSource | null, amountCredits: bigint, password: string): Promise<IdentityCreateResult> {
    return this.api.createIdentityFromAddresses(walletId, source, amountCredits, password) as Promise<IdentityCreateResult>
  }

  static async startAssetLockFunding(walletId: string, toPlatformAddress: string, amountDuffs: bigint, password: string, kind: AssetLockFundingKind = AssetLockFundingKind.Address, source?: CoreSpendSource): Promise<AssetLockFundingState> {
    return this.api.startAssetLockFunding(walletId, toPlatformAddress, amountDuffs, password, kind, source) as Promise<AssetLockFundingState>
  }

  static async getAssetLockFundingState(walletId: string): Promise<AssetLockFundingState> {
    return this.api.getAssetLockFundingState(walletId) as Promise<AssetLockFundingState>
  }

  static async resumeAssetLockFunding(walletId: string, password: string): Promise<AssetLockFundingState> {
    return this.api.resumeAssetLockFunding(walletId, password) as Promise<AssetLockFundingState>
  }

  static async dismissAssetLockFunding(walletId: string): Promise<AssetLockFundingState> {
    return this.api.dismissAssetLockFunding(walletId) as Promise<AssetLockFundingState>
  }

  static async shieldToPool(walletId: string, source: PlatformSpendSource | null, toAddress: string, amountCredits: bigint, password: string): Promise<ShieldResult> {
    return this.api.shieldToPool(walletId, source, toAddress, amountCredits, password) as Promise<ShieldResult>
  }

  static async startShieldedTransfer(walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> {
    return this.api.startShieldedTransfer(walletId, recipients, password, source) as Promise<ShieldedSpendState>
  }

  static async startShieldedUnshield(walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> {
    return this.api.startShieldedUnshield(walletId, outputAddress, amountCredits, password, source) as Promise<ShieldedSpendState>
  }

  static async startShieldedWithdrawal(walletId: string, coreAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource): Promise<ShieldedSpendState> {
    return this.api.startShieldedWithdrawal(walletId, coreAddress, amountCredits, password, source) as Promise<ShieldedSpendState>
  }

  static async startShieldedIdentityCreate(walletId: string, denominationCredits: bigint, password: string): Promise<ShieldedSpendState> {
    return this.api.startShieldedIdentityCreate(walletId, denominationCredits, password) as Promise<ShieldedSpendState>
  }

  static async getShieldedSpendState(walletId: string): Promise<ShieldedSpendState> {
    return this.api.getShieldedSpendState(walletId) as Promise<ShieldedSpendState>
  }

  static async getShieldedAddress(walletId: string, password?: string): Promise<string | null> {
    return this.api.getShieldedAddress(walletId, password)
  }

  static async getShieldedAddresses(walletId: string, password?: string): Promise<string[] | null> {
    return this.api.getShieldedAddresses(walletId, password)
  }

  static async addShieldedAddress(walletId: string, password: string): Promise<string[]> {
    return this.api.addShieldedAddress(walletId, password)
  }

  static async getSecuritySettings(walletId?: string | null): Promise<SecuritySettings> {
    return this.api.getSecuritySettings(walletId) as Promise<SecuritySettings>
  }

  static async setSecuritySettings(update: SecuritySettingsUpdate, walletId?: string | null): Promise<SecuritySettings> {
    return this.api.setSecuritySettings(update, walletId) as Promise<SecuritySettings>
  }

  static async enrollQuickUnlock(params: EnrollQuickUnlockParams): Promise<QuickAuthResult> {
    return this.api.enrollQuickUnlock(params) as Promise<QuickAuthResult>
  }

  static async disableQuickUnlock(walletId?: string | null, mode?: 'os' | 'pin'): Promise<SecuritySettings> {
    return this.api.disableQuickUnlock(walletId, mode) as Promise<SecuritySettings>
  }

  static async unlockWithQuickAuth(params: UnlockWithQuickAuthParams): Promise<QuickAuthResult> {
    return this.api.unlockWithQuickAuth(params) as Promise<QuickAuthResult>
  }

  static async checkSessionSpendAuthorization(
    walletId: string,
    amountDuffs: bigint,
    purpose?: SessionSpendPurpose,
    consume?: boolean,
  ): Promise<SessionSpendAuthorization> {
    return this.api.checkSessionSpendAuthorization(walletId, amountDuffs, purpose, consume) as Promise<SessionSpendAuthorization>
  }

  static async clearUnlockSession(walletId?: string | null): Promise<void> {
    return this.api.clearUnlockSession(walletId)
  }

  static async parsePaymentUri(uri: string, network: Network): Promise<PaymentUriParseResult> {
    return this.api.parsePaymentUri(uri, network) as Promise<PaymentUriParseResult>
  }

  static async openBip70Request(walletId: string, uri: string): Promise<Bip70OpenResult> {
    return this.api.openBip70Request(walletId, uri) as Promise<Bip70OpenResult>
  }

  static async submitBip70Payment(walletId: string, requestId: string, password: string): Promise<Bip70PaymentResult> {
    return this.api.submitBip70Payment(walletId, requestId, password) as Promise<Bip70PaymentResult>
  }

  static async scanQrFromFile(): Promise<QrScanResult | null> {
    return this.api.scanQrFromFile() as Promise<QrScanResult | null>
  }

  static async scanQrFromImage(data: Uint8Array): Promise<QrScanResult> {
    return this.api.scanQrFromImage(data) as Promise<QrScanResult>
  }

  static async captureScreenForQr(): Promise<ScreenCaptureResult | null> {
    return this.api.captureScreenForQr() as Promise<ScreenCaptureResult | null>
  }

  static onDeepLinkUri(cb: (uri: string) => void): () => void {
    return this.api.onDeepLinkUri(cb)
  }

  static async createWalletBackup(walletId: string, password: string, targetPath?: string): Promise<BackupResultDto | null> {
    return this.api.createWalletBackup(walletId, password, targetPath)
  }

  static async inspectWalletFile(filePath?: string): Promise<BackupFileInspectionDto | null> {
    return this.api.inspectWalletFile(filePath)
  }

  static async restoreWalletBackup(filePath: string, passphrase: string, expectedNetwork?: Network): Promise<RestoreBackupResultDto> {
    return this.api.restoreWalletBackup(filePath, passphrase, expectedNetwork)
  }

  static async listAutomaticBackups(walletId?: string): Promise<AutomaticBackupEntryDto[]> {
    return this.api.listAutomaticBackups(walletId)
  }

  static async getBackupPolicy(): Promise<BackupPolicyDto> {
    return this.api.getBackupPolicy()
  }

  static async setBackupPolicy(keep: number): Promise<BackupPolicyDto> {
    return this.api.setBackupPolicy(keep)
  }

  static async openBackupsFolder(): Promise<string> {
    return this.api.openBackupsFolder()
  }

  static async importDashCoreWallet(filePath: string, network: Network, password: string, options?: CoreImportOptionsDto): Promise<CoreImportResultDto> {
    return this.api.importDashCoreWallet(filePath, network, password, options)
  }

  static async exportDashCoreWallet(walletId: string, format: CoreExportFormat, password: string, targetPath?: string): Promise<CoreExportResultDto | null> {
    return this.api.exportDashCoreWallet(walletId, format, password, targetPath)
  }

  static async getDashPayProfile(walletId: string, identifier: string): Promise<DashPayProfileDto> {
    return this.api.getDashPayProfile(walletId, identifier) as Promise<DashPayProfileDto>
  }

  static async updateDashPayProfile(
    walletId: string,
    identifier: string,
    update: DashPayProfileUpdateDto,
    password: string,
  ): Promise<DashPayProfileDto> {
    return this.api.updateDashPayProfile(walletId, identifier, update, password) as Promise<DashPayProfileDto>
  }

  static async fetchAvatarPreview(url: string): Promise<AvatarPreviewDto> {
    return this.api.fetchAvatarPreview(url) as Promise<AvatarPreviewDto>
  }

  static async getTipAddresses(walletId: string, identifier: string): Promise<TipAddressesDto> {
    return this.api.getTipAddresses(walletId, identifier) as Promise<TipAddressesDto>
  }

  static async setTipAddress(
    walletId: string,
    identifier: string,
    kind: TipAddressKindDto,
    address: string | null,
    password: string,
  ): Promise<TipAddressesDto> {
    return this.api.setTipAddress(walletId, identifier, kind, address, password) as Promise<TipAddressesDto>
  }

  static async getDashPayNotifications(walletId: string): Promise<DashPayNotificationDto[]> {
    return this.api.getDashPayNotifications(walletId) as Promise<DashPayNotificationDto[]>
  }

  static async markDashPayNotificationsRead(walletId: string, ids?: string[]): Promise<DashPayNotificationDto[]> {
    return this.api.markDashPayNotificationsRead(walletId, ids) as Promise<DashPayNotificationDto[]>
  }

  static async inspectAppConnectUri(walletId: string, uri: string): Promise<AppConnectInspectionDto> {
    return this.api.inspectAppConnectUri(walletId, uri) as Promise<AppConnectInspectionDto>
  }

  static async approveAppConnect(
    walletId: string,
    identifier: string,
    uri: string,
    password: string,
  ): Promise<AppConnectApprovalResultDto> {
    return this.api.approveAppConnect(walletId, identifier, uri, password) as Promise<AppConnectApprovalResultDto>
  }

  static async getConnectedApps(walletId: string): Promise<AppConnectGrantDto[]> {
    return this.api.getConnectedApps(walletId) as Promise<AppConnectGrantDto[]>
  }

  static async disconnectApp(walletId: string, grantId: string, password: string): Promise<AppConnectGrantDto[]> {
    return this.api.disconnectApp(walletId, grantId, password) as Promise<AppConnectGrantDto[]>
  }

  static async stashDashPayLink(network: Network, uri: string): Promise<StashedLinkDto> {
    return this.api.stashDashPayLink(network, uri) as Promise<StashedLinkDto>
  }

  static async listStashedLinks(network: Network): Promise<StashedLinkDto[]> {
    return this.api.listStashedLinks(network) as Promise<StashedLinkDto[]>
  }

  static async inspectInvitation(walletId: string, input: string): Promise<InvitationInspectionDto> {
    return this.api.inspectInvitation(walletId, input) as Promise<InvitationInspectionDto>
  }

  static async claimInvitation(
    walletId: string,
    input: string,
    desiredUsername: string | null,
    password: string,
  ): Promise<InvitationClaimResultDto> {
    return this.api.claimInvitation(walletId, input, desiredUsername, password) as Promise<InvitationClaimResultDto>
  }

  static async getIdentityTokenBalances(walletId: string, identityId: string | null): Promise<PlatformTokenBalance[]> {
    return this.api.getIdentityTokenBalances(walletId, identityId) as Promise<PlatformTokenBalance[]>
  }

  static async addWatchedToken(walletId: string, tokenId: string): Promise<PlatformTokenInfo> {
    return this.api.addWatchedToken(walletId, tokenId) as Promise<PlatformTokenInfo>
  }

  static async removeWatchedToken(walletId: string, tokenId: string): Promise<void> {
    return this.api.removeWatchedToken(walletId, tokenId)
  }

  static async getTokenTransferHistory(walletId: string, identityId: string, tokenId: string): Promise<PlatformTokenHistory> {
    return this.api.getTokenTransferHistory(walletId, identityId, tokenId) as Promise<PlatformTokenHistory>
  }

  static async transferPlatformToken(walletId: string, params: TransferPlatformTokenParams, password: string): Promise<TransferPlatformTokenResult> {
    return this.api.transferPlatformToken(walletId, params, password) as Promise<TransferPlatformTokenResult>
  }

  static async getDexAssets(walletId: string): Promise<DexCatalogDto> {
    return this.api.getDexAssets(walletId)
  }

  static async getDexQuote(walletId: string, request: DexQuoteRequestDto): Promise<DexQuoteComparisonDto> {
    return this.api.getDexQuote(walletId, request)
  }

  static async createDexSwapOrder(walletId: string, params: CreateDexSwapOrderParamsDto): Promise<DexOrderDto> {
    return this.api.createDexSwapOrder(walletId, params)
  }

  static async executeDexSellSwap(walletId: string, params: ExecuteDexSellSwapParamsDto, password: string): Promise<ExecuteDexSellSwapResultDto> {
    return this.api.executeDexSellSwap(walletId, params, password)
  }

  static async getDexOrders(walletId: string): Promise<DexOrderDto[]> {
    return this.api.getDexOrders(walletId)
  }

  static async refreshDexOrderStatus(walletId: string, orderId: string): Promise<DexOrderDto> {
    return this.api.refreshDexOrderStatus(walletId, orderId)
  }

  static async getExploreStatus(network: Network): Promise<ExploreStatusDto> {
    return this.api.getExploreStatus(network)
  }

  static async setExploreConsent(agreed: boolean, network: Network): Promise<ExploreStatusDto> {
    return this.api.setExploreConsent(agreed, network)
  }

  static async syncExploreDirectory(network: Network, force = false): Promise<ExploreStatusDto> {
    return this.api.syncExploreDirectory(network, force)
  }

  static async queryExploreMerchants(network: Network, query: MerchantQuery): Promise<MerchantPageDto> {
    return this.api.queryExploreMerchants(network, query)
  }

  static async queryExploreAtms(network: Network, query: AtmQuery): Promise<AtmPageDto> {
    return this.api.queryExploreAtms(network, query)
  }

  static async getExploreMerchantDetail(network: Network, merchantId: string, at: ExploreCoord | null = null): Promise<MerchantDetailDto | null> {
    return this.api.getExploreMerchantDetail(network, merchantId, at)
  }

  static async fetchExploreLogo(network: Network, merchantId: string): Promise<string | null> {
    return this.api.fetchExploreLogo(network, merchantId)
  }

  static async fetchMapTile(z: number, x: number, y: number): Promise<MapTileResultDto | null> {
    return this.api.fetchMapTile(z, x, y)
  }

  static async openExploreAction(network: Network, kind: ExploreRowKind, id: number, action: ExploreAction): Promise<void> {
    return this.api.openExploreAction(network, kind, id, action)
  }

  static async openBuyDashProvider(provider: BuyProvider, network: Network): Promise<void> {
    return this.api.openBuyDashProvider(provider, network)
  }

  static async queryExplorePlaces(network: Network, text: string): Promise<ExplorePlaceDto[]> {
    return this.api.queryExplorePlaces(network, text)
  }

  static async getGiftCardProviders(walletId: string): Promise<GiftCardProviderStatusDto[]> {
    return this.api.getGiftCardProviders(walletId)
  }

  static async setGiftCardProviderEnabled(walletId: string, provider: GiftCardProviderId, enabled: boolean): Promise<GiftCardProviderStatusDto[]> {
    return this.api.setGiftCardProviderEnabled(walletId, provider, enabled)
  }

  static async giftCardRequestAuthCode(walletId: string, provider: GiftCardEmailProviderId, email: string): Promise<GiftCardAuthResultDto> {
    return this.api.giftCardRequestAuthCode(walletId, provider, email)
  }

  static async giftCardVerifyAuthCode(walletId: string, provider: GiftCardEmailProviderId, email: string, code: string): Promise<GiftCardAuthResultDto> {
    return this.api.giftCardVerifyAuthCode(walletId, provider, email, code)
  }

  static async giftCardStartBitrefillOAuth(walletId: string): Promise<GiftCardAuthResultDto> {
    return this.api.giftCardStartBitrefillOAuth(walletId)
  }

  static async giftCardSignOut(walletId: string, provider: GiftCardProviderId): Promise<GiftCardAuthResultDto> {
    return this.api.giftCardSignOut(walletId, provider)
  }

  static async getGiftCardCatalog(walletId: string, query?: string): Promise<GiftCardCatalogResultDto> {
    return this.api.getGiftCardCatalog(walletId, query)
  }

  static async createGiftCardQuote(walletId: string, params: CreateGiftCardQuoteParamsDto): Promise<GiftCardQuoteDto> {
    return this.api.createGiftCardQuote(walletId, params)
  }

  static async purchaseGiftCard(walletId: string, params: PurchaseGiftCardParamsDto): Promise<GiftCardOrderDto> {
    return this.api.purchaseGiftCard(walletId, params)
  }

  static async getGiftCardOrders(walletId: string): Promise<GiftCardOrderDto[]> {
    return this.api.getGiftCardOrders(walletId)
  }

  static async refreshGiftCardOrder(walletId: string, provider: GiftCardProviderId, orderId: string): Promise<GiftCardOrderDto> {
    return this.api.refreshGiftCardOrder(walletId, provider, orderId)
  }

  static async getCoinJoinStatus(walletId: string): Promise<CoinJoinStatusDto> {
    return this.api.getCoinJoinStatus(walletId) as Promise<CoinJoinStatusDto>
  }

  static async getCoinJoinSettings(walletId: string): Promise<CoinJoinSettingsDto> {
    return this.api.getCoinJoinSettings(walletId) as Promise<CoinJoinSettingsDto>
  }

  static async setCoinJoinSettings(walletId: string, patch: CoinJoinSettingsPatchDto): Promise<CoinJoinSettingsDto> {
    return this.api.setCoinJoinSettings(walletId, patch) as Promise<CoinJoinSettingsDto>
  }

  static async startCoinJoinMixing(walletId: string, password: string): Promise<CoinJoinStatusDto> {
    return this.api.startCoinJoinMixing(walletId, password) as Promise<CoinJoinStatusDto>
  }

  static async stopCoinJoinMixing(walletId: string): Promise<CoinJoinStatusDto> {
    return this.api.stopCoinJoinMixing(walletId) as Promise<CoinJoinStatusDto>
  }

  static async getMixedUtxos(walletId: string): Promise<MixedUtxoDto[]> {
    return this.api.getMixedUtxos(walletId) as Promise<MixedUtxoDto[]>
  }

  static async getWalletConnectStatus(walletId?: string | null): Promise<WalletConnectStatusDto> {
    return this.api.getWalletConnectStatus(walletId) as Promise<WalletConnectStatusDto>
  }

  static async setWalletConnectConfig(update: WalletConnectConfigUpdateDto): Promise<WalletConnectStatusDto> {
    return this.api.setWalletConnectConfig(update) as Promise<WalletConnectStatusDto>
  }

  static async pairWalletConnectUri(walletId: string, uri: string): Promise<WalletConnectPairResultDto> {
    return this.api.pairWalletConnectUri(walletId, uri) as Promise<WalletConnectPairResultDto>
  }

  static async approveWalletConnectProposal(
    walletId: string,
    handle: string,
    identityIds?: string[],
  ): Promise<WalletConnectSessionDto> {
    return this.api.approveWalletConnectProposal(walletId, handle, identityIds) as Promise<WalletConnectSessionDto>
  }

  static async rejectWalletConnectProposal(handle: string): Promise<void> {
    return this.api.rejectWalletConnectProposal(handle)
  }

  static async disconnectWalletConnectSession(walletId: string, topic: string): Promise<void> {
    return this.api.disconnectWalletConnectSession(walletId, topic)
  }

  static async getWalletConnectSessions(walletId: string): Promise<WalletConnectSessionDto[]> {
    return this.api.getWalletConnectSessions(walletId) as Promise<WalletConnectSessionDto[]>
  }

  static async getPendingWalletConnectRequests(walletId: string): Promise<WalletConnectPendingRequestDto[]> {
    return this.api.getPendingWalletConnectRequests(walletId) as Promise<WalletConnectPendingRequestDto[]>
  }

  static async respondWalletConnectRequest(walletId: string, params: WalletConnectRespondParamsDto): Promise<void> {
    return this.api.respondWalletConnectRequest(walletId, params)
  }

  static async listConnectedTrezorDevices(): Promise<TrezorDiscoveryResult> {
    return this.api.listConnectedTrezorDevices() as Promise<TrezorDiscoveryResult>
  }

  static async pairTrezorWallet(network: Network, label?: string | null): Promise<TrezorPairResult> {
    return this.api.pairTrezorWallet(network, label) as Promise<TrezorPairResult>
  }

  static async verifyTrezorAddress(walletId: string, addressIndex: number): Promise<TrezorVerifyAddressResult> {
    return this.api.verifyTrezorAddress(walletId, addressIndex) as Promise<TrezorVerifyAddressResult>
  }

  static async signTrezorTransaction(walletId: string, psbt: string | Uint8Array): Promise<TrezorSignTransactionResult> {
    return this.api.signTrezorTransaction(walletId, psbt) as Promise<TrezorSignTransactionResult>
  }

  static async signTrezorMessage(walletId: string, address: string, message: string): Promise<string> {
    return this.api.signTrezorMessage(walletId, address, message)
  }

  static async submitTrezorPin(promptId: string, positions: string): Promise<void> {
    return this.api.submitTrezorPin(promptId, positions)
  }

  static async submitTrezorPassphrase(promptId: string, passphrase: string, confirmation?: string | null): Promise<void> {
    return this.api.submitTrezorPassphrase(promptId, passphrase, confirmation)
  }

  static async cancelTrezorRequest(promptId?: string | null): Promise<void> {
    return this.api.cancelTrezorRequest(promptId)
  }

  static async getTrezorPromptState(): Promise<TrezorPromptState> {
    return this.api.getTrezorPromptState() as Promise<TrezorPromptState>
  }
}
