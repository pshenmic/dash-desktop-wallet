import {calibratePBKDF2Iterations, getKnex, migrateKnex} from './utils'
import {dataPath, ensureDataFolder} from './utils/dataPath'
import {applyLogLevel} from './logTransport'
import {LogsFolderName, PBKDF2_TARGET_MS, PreferencesFilename, StorageFilename} from './constants/app'
import {SHIELDED_NOTES_CHECK_INTERVAL_MS} from './constants/credits'
import {PLATFORM_HISTORY_REFRESH_INTERVAL_MS} from './constants/platformExplorer'
import { WalletDAO } from './database/WalletDAO'
import { AddressDAO } from './database/AddressDAO'
import { PlatformAddressDAO } from './database/PlatformAddressDAO'
import { PlatformTransactionDAO } from './database/PlatformTransactionDAO'
import { IdentityDAO } from './database/IdentityDAO'
import { MasternodeKeyDAO } from './database/MasternodeKeyDAO'
import { CoinJoinDAO } from './database/CoinJoinDAO'
import { DashPayCache } from './database/DashPayCache'
import { DashPayNotificationDAO } from './database/DashPayNotificationDAO'
import { AppConnectDAO } from './database/AppConnectDAO'
import { StashedLinkDAO } from './database/StashedLinkDAO'
import { TransactionDAO } from './database/TransactionDAO'
import { TransactionNoteDAO } from './database/TransactionNoteDAO'
import { ProposalDAO } from './database/ProposalDAO'
import { ContactDAO } from './database/ContactDAO'
import { PaymentRequestDAO } from './database/PaymentRequestDAO'
import { WalletService } from './services/wallet/WalletService'
import { TransactionNoteService } from './services/wallet/TransactionNoteService'
import { IdentityRegistrationService } from './services/platform/IdentityRegistrationService'
import { PlatformAddressService } from './services/platform/PlatformAddressService'
import { PlatformHistoryService } from './services/platform/PlatformHistoryService'
import { PlatformTokenService } from './services/platform/PlatformTokenService'
import { PlatformTransferService } from './services/platform/PlatformTransferService'
import { WatchedTokenDAO } from './database/WatchedTokenDAO'
import { ApplicationService } from './services/app/ApplicationService'
import { ExploreDirectoryService } from './services/app/ExploreDirectoryService'
import { SecurityService } from './services/app/SecurityService'
import {Preferences} from "./preferences";
import { CreateWalletHandler } from './api/wallet/createWallet'
import { GetWalletAddressesHandler } from './api/wallet/getAddresses'
import { GetReceiveAddressHandler } from './api/wallet/getReceiveAddress'
import { GetStatusHandler } from './api/getStatus'
import { GetAllWalletsHandler } from './api/wallet/getAllWallets'
import { GetTransactionsHandler } from './api/wallet/getTransactions'
import { GetTransactionNotesHandler } from './api/wallet/getTransactionNotes'
import { SetTransactionNoteHandler } from './api/wallet/setTransactionNote'
import { GetCoinJoinStatusHandler } from './api/coinjoin/getCoinJoinStatus'
import { GetCoinJoinSettingsHandler } from './api/coinjoin/getCoinJoinSettings'
import { SetCoinJoinSettingsHandler } from './api/coinjoin/setCoinJoinSettings'
import { StartCoinJoinMixingHandler } from './api/coinjoin/startCoinJoinMixing'
import { StopCoinJoinMixingHandler } from './api/coinjoin/stopCoinJoinMixing'
import { GetMixedUtxosHandler } from './api/coinjoin/getMixedUtxos'
import { GetIdentitiesHandler } from './api/wallet/getIdentities'
import { GetMasternodesHandler } from './api/masternodes/getMasternodes'
import { GetMasternodeCollateralsHandler } from './api/masternodes/getMasternodeCollaterals'
import { GetImportedMasternodeKeysHandler } from './api/masternodes/getImportedMasternodeKeys'
import { GetUnmatchedImportedMasternodeKeysHandler } from './api/masternodes/getUnmatchedImportedMasternodeKeys'
import { CheckMasternodeKeyHandler } from './api/masternodes/checkMasternodeKey'
import { ImportMasternodeKeyHandler } from './api/masternodes/importMasternodeKey'
import { RemoveMasternodeKeyHandler } from './api/masternodes/removeMasternodeKey'
import { SignAndBroadcastMasternodeRegistrationHandler } from './api/masternodes/signAndBroadcastMasternodeRegistration'
import { PreviewMasternodeRegistrationHandler } from './api/masternodes/previewMasternodeRegistration'
import { PreviewSharedMasternodeRegistrationHandler } from './api/masternodes/previewSharedMasternodeRegistration'
import { SignSharedMasternodeRegistrationConsentHandler } from './api/masternodes/signSharedMasternodeRegistrationConsent'
import { GetMasternodeIdentitiesHandler } from './api/masternodes/getMasternodeIdentities'
import { UpdateMasternodeRegistrarHandler } from './api/masternodes/updateMasternodeRegistrar'
import { UpdateMasternodeServiceHandler } from './api/masternodes/updateMasternodeService'
import { RevokeMasternodeHandler } from './api/masternodes/revokeMasternode'
import { DissolveSharedMasternodeHandler } from './api/masternodes/dissolveSharedMasternode'
import { AddWatchedMasternodeHandler } from './api/masternodes/addWatchedMasternode'
import { RemoveWatchedMasternodeHandler } from './api/masternodes/removeWatchedMasternode'
import { GetMasternodeRewardsSummaryHandler } from './api/masternodes/getMasternodeRewardsSummary'
import { WithdrawAllMasternodeRewardsHandler } from './api/masternodes/withdrawAllMasternodeRewards'
import { GetMasternodeWithdrawalsHandler } from './api/masternodes/getMasternodeWithdrawals'
import { CreateSharedStandbyDissolveHandler } from './api/masternodes/createSharedStandbyDissolve'
import { InspectSharedStandbyFileHandler } from './api/masternodes/inspectSharedStandbyFile'
import { BroadcastSharedStandbyDissolveHandler } from './api/masternodes/broadcastSharedStandbyDissolve'
import { PreviewMasternodeKeyRotationHandler } from './api/masternodes/previewMasternodeKeyRotation'
import { GetGovernanceProposalsHandler } from './api/governance/getGovernanceProposals'
import { GetContestedResourcesHandler } from './api/governance/getContestedResources'
import { VoteContestedResourceHandler } from './api/governance/voteContestedResource'
import { GetProposalTallyHandler } from './api/governance/getProposalTally'
import { VoteProposalHandler } from './api/governance/voteProposal'
import { RefreshGovernanceHandler } from './api/governance/refreshGovernance'
import { GetGovernanceClockInfoHandler } from './api/governance/getGovernanceClockInfo'
import { GetMyProposalsHandler } from './api/governance/getMyProposals'
import { PreviewProposalHandler } from './api/governance/previewProposal'
import { CreateProposalHandler } from './api/governance/createProposal'
import { SubmitProposalObjectHandler } from './api/governance/submitProposalObject'
import { DismissMyProposalHandler } from './api/governance/dismissMyProposal'
import { GetUsernamesHandler } from './api/wallet/getUsernames'
import { RefreshDashPayHandler } from './api/wallet/refreshDashPay'
import { RegisterUsernameHandler } from './api/wallet/registerUsername'
import { UpdateIdentityKeysHandler } from './api/wallet/updateIdentityKeys'
import { GetIdentityPrivateKeysHandler } from './api/wallet/getIdentityPrivateKeys'
import { SearchUsernamesHandler } from './api/wallet/searchUsernames'
import { BrowseMarketplaceUsernamesHandler } from './api/marketplace/browseMarketplaceUsernames'
import { GetUsernameMarketplaceDetailHandler } from './api/marketplace/getUsernameMarketplaceDetail'
import { SetUsernamePriceHandler } from './api/marketplace/setUsernamePrice'
import { PurchaseUsernameHandler } from './api/marketplace/purchaseUsername'
import { TransferUsernameHandler } from './api/marketplace/transferUsername'
import { GetDashPayContactsHandler } from './api/wallet/getDashPayContacts'
import { SendDashPayContactRequestHandler } from './api/wallet/sendDashPayContactRequest'
import { SendDashPayPaymentHandler } from './api/wallet/sendDashPayPayment'
import { GetDashPayPaymentsHandler } from './api/wallet/getDashPayPayments'
import { GetDashPayProfileHandler } from './api/dashpay/getDashPayProfile'
import { UpdateDashPayProfileHandler } from './api/dashpay/updateDashPayProfile'
import { FetchAvatarPreviewHandler } from './api/dashpay/fetchAvatarPreview'
import { GetTipAddressesHandler } from './api/dashpay/getTipAddresses'
import { SetTipAddressHandler } from './api/dashpay/setTipAddress'
import { GetDashPayNotificationsHandler } from './api/dashpay/getDashPayNotifications'
import { MarkDashPayNotificationsReadHandler } from './api/dashpay/markDashPayNotificationsRead'
import { InspectAppConnectUriHandler } from './api/dashpay/inspectAppConnectUri'
import { ApproveAppConnectHandler } from './api/dashpay/approveAppConnect'
import { GetConnectedAppsHandler } from './api/dashpay/getConnectedApps'
import { DisconnectAppHandler } from './api/dashpay/disconnectApp'
import { StashDashPayLinkHandler } from './api/dashpay/stashDashPayLink'
import { ListStashedLinksHandler } from './api/dashpay/listStashedLinks'
import { InspectInvitationHandler } from './api/dashpay/inspectInvitation'
import { ClaimInvitationHandler } from './api/dashpay/claimInvitation'
import { AvatarService } from './services/platform/AvatarService'
import { DashPaySocialService } from './services/platform/DashPaySocialService'
import { WalletConnectDAO } from './database/WalletConnectDAO'
import { WalletConnectService } from './services/platform/WalletConnectService'
import { GetWalletConnectStatusHandler } from './api/walletConnect/getWalletConnectStatus'
import { SetWalletConnectConfigHandler } from './api/walletConnect/setWalletConnectConfig'
import { PairWalletConnectUriHandler } from './api/walletConnect/pairWalletConnectUri'
import { ApproveWalletConnectProposalHandler } from './api/walletConnect/approveWalletConnectProposal'
import { RejectWalletConnectProposalHandler } from './api/walletConnect/rejectWalletConnectProposal'
import { DisconnectWalletConnectSessionHandler } from './api/walletConnect/disconnectWalletConnectSession'
import { GetWalletConnectSessionsHandler } from './api/walletConnect/getWalletConnectSessions'
import { GetPendingWalletConnectRequestsHandler } from './api/walletConnect/getPendingWalletConnectRequests'
import { RespondWalletConnectRequestHandler } from './api/walletConnect/respondWalletConnectRequest'
import {GetIdentityBalance} from "./api/wallet/getIdentityBalance";
import {GetIdentityNonce} from "./api/wallet/getIdentityNonce";
import {GetIdentityTokenBalancesHandler} from './api/tokens/getIdentityTokenBalances'
import {AddWatchedTokenHandler} from './api/tokens/addWatchedToken'
import {RemoveWatchedTokenHandler} from './api/tokens/removeWatchedToken'
import {GetTokenTransferHistoryHandler} from './api/tokens/getTokenTransferHistory'
import {TransferPlatformTokenHandler} from './api/tokens/transferPlatformToken'
import {GetPlatformAddressesHandler} from "./api/wallet/getPlatformAddresses";
import {AddPlatformAddressHandler} from "./api/wallet/addPlatformAddress";
import {AddWalletAddressHandler} from "./api/wallet/addWalletAddress";
import {GetTransactionByHashHandler} from "./api/wallet/getTransactionByHash";
import {GetBalance} from "./api/wallet/getBalance";
import {DeleteWalletHandler} from "./api/wallet/deleteWallet";
import {GetWalletBalance} from "./api/wallet/getWalletBalance";
import {SetAddressLabel} from "./api/wallet/setAddressLabel";
import {SetWalletLabel} from "./api/wallet/setWalletLabel";
import {SendTransactionHandler} from "./api/wallet/sendTransaction";
import {SignTransactionHandler} from "./api/wallet/signTransaction";
import {SignMessageHandler} from "./api/tools/signMessage";
import {VerifyMessageHandler} from "./api/tools/verifyMessage";
import {CreatePsbtHandler} from "./api/tools/createPsbt";
import {DecodePsbtHandler} from "./api/tools/decodePsbt";
import {SignPsbtHandler} from "./api/tools/signPsbt";
import {CombinePsbtsHandler} from "./api/tools/combinePsbts";
import {FinalizePsbtHandler} from "./api/tools/finalizePsbt";
import {BroadcastPsbtHandler} from "./api/tools/broadcastPsbt";
import {OpenPsbtFileHandler} from "./api/tools/openPsbtFile";
import {SavePsbtFileHandler} from "./api/tools/savePsbtFile";
import {ExecuteConsoleCommandHandler} from "./api/tools/executeConsoleCommand";
import {ListConsoleCommandsHandler} from "./api/tools/listConsoleCommands";
import {CreateWalletBackupHandler} from './api/backup/createWalletBackup'
import {InspectWalletFileHandler} from './api/backup/inspectWalletFile'
import {RestoreWalletBackupHandler} from './api/backup/restoreWalletBackup'
import {ListAutomaticBackupsHandler} from './api/backup/listAutomaticBackups'
import {GetBackupPolicyHandler} from './api/backup/getBackupPolicy'
import {SetBackupPolicyHandler} from './api/backup/setBackupPolicy'
import {OpenBackupsFolderHandler} from './api/backup/openBackupsFolder'
import {ImportDashCoreWalletHandler} from './api/backup/importDashCoreWallet'
import {ExportDashCoreWalletHandler} from './api/backup/exportDashCoreWallet'
import {BackupService} from './services/wallet/BackupService'
import {GetNodeInfoHandler} from "./api/tools/getNodeInfo";
import {GetDetailedPeersHandler} from "./api/tools/getDetailedPeers";
import {RotatePeersHandler} from "./api/tools/rotatePeers";
import {StartWalletRescanHandler} from "./api/tools/startWalletRescan";
import {CancelWalletRescanHandler} from "./api/tools/cancelWalletRescan";
import {GetRescanStateHandler} from "./api/tools/getRescanState";
import {DropUnconfirmedTransactionsHandler} from "./api/tools/dropUnconfirmedTransactions";
import {AbandonTransactionHandler} from "./api/tools/abandonTransaction";
import {GetTxLockStatusHandler} from "./api/wallet/getTxLockStatus";
import {EstimateFeeHandler} from "./api/wallet/estimateFee";
import {PreviewTransactionHandler} from "./api/wallet/previewTransaction";
import {FeeService} from './services/wallet/FeeService'
import {SendPlatformTransferHandler} from "./api/wallet/sendPlatformTransfer";
import {TopUpIdentityFromAddressesHandler} from "./api/wallet/topUpIdentityFromAddresses";
import {WithdrawPlatformCreditsHandler} from "./api/wallet/withdrawPlatformCredits";
import {SendIdentityCreditsHandler} from "./api/wallet/sendIdentityCredits";
import {TransferIdentityCreditsHandler} from "./api/wallet/transferIdentityCredits";
import {WithdrawIdentityCreditsHandler} from "./api/wallet/withdrawIdentityCredits";
import {CreateIdentityFromAddressesHandler} from "./api/wallet/createIdentityFromAddresses";
import {StartAssetLockFundingHandler} from "./api/wallet/startAssetLockFunding";
import {GetAssetLockFundingStateHandler} from "./api/wallet/getAssetLockFundingState";
import {ResumeAssetLockFundingHandler} from "./api/wallet/resumeAssetLockFunding";
import {DismissAssetLockFundingHandler} from './api/wallet/dismissAssetLockFunding'
import {AssetLockDAO} from "./database/AssetLockDAO";
import {AssetLockService} from "./services/platform/AssetLockService";
import {ShieldToPoolHandler} from "./api/wallet/shieldToPool";
import {SelectWallet} from "./api/wallet/selectWallet";
import {VerifyWalletPasswordHandler} from "./api/wallet/verifyWalletPassword";
import {ExportMnemonicHandler} from "./api/wallet/exportMnemonic";
import {ExportKeyByAddressHandler} from './api/wallet/exportKeyByAddress'
import {VerifyWalletMnemonicHandler} from "./api/wallet/verifyWalletMnemonic";
import {ResetWalletPasswordHandler} from "./api/wallet/resetWalletPassword";
import {SetLanguageHandler} from "./api/setLanguage";
import {SetDisplayUnitHandler} from "./api/setDisplayUnit";
import {GetUpdateSettingsHandler} from "./api/updates/getUpdateSettings";
import {SetUpdateSettingsHandler} from "./api/updates/setUpdateSettings";
import {CheckForUpdatesHandler} from "./api/updates/checkForUpdates";
import {GetProtocolCompatibilityHandler} from "./api/updates/getProtocolCompatibility";
import {UpdateService} from "./services/app/UpdateService";
import {SetLogLevelHandler} from "./api/setLogLevel";
import {GetPreferencesHandler} from "./api/getPreferences";
import {ResetPreferencesHandler} from "./api/resetPreferences";
import {GetCollectMetricsHandler} from './api/getCollectMetrics'
import {SetCollectMetricsHandler} from './api/setCollectMetrics'
import {GetConnectedPeersHandler} from "./api/getConnectedPeers";
import {SetPeerModeHandler} from "./api/setPeerMode";
import {PushStaticPeerHandler} from "./api/pushStaticPeer";
import {RemoveStaticPeerHandler} from "./api/removeStaticPeer";
import {GetStaticPeersHandler} from "./api/getStaticPeers";
import {SetBannedPeersHandler} from "./api/setBannedPeers";
import {GetBannedPeersHandler} from "./api/getBannedPeers";
import {SetDnsSeedsHandler} from "./api/setDnsSeeds";
import {GetDnsSeedsHandler} from "./api/getDnsSeeds";
import {SetDynamicPeersHandler} from "./api/setDynamicPeers";
import {GetDynamicPeersHandler} from "./api/getDynamicPeers";
import {SetDapiModeHandler} from "./api/setDapiMode";
import {SetDapiUrlsHandler} from "./api/setDapiUrls";
import {GetDapiUrlsHandler} from "./api/getDapiUrls";
import {GetActiveDapiUrlsHandler} from "./api/getActiveDapiUrls";
import {SetFiatCurrencyHandler} from "./api/setFiatCurrency";
import {SetPlatformFeeMultiplierHandler} from "./api/setPlatformFeeMultiplier";
import {SetCoreFeeMultiplierHandler} from "./api/setCoreFeeMultiplier";
import {SetConnectionTypeHandler} from "./api/setConnectionType";
import {WalletSyncService} from './services/core/WalletSyncService'
import {ShieldedService} from './services/platform/ShieldedService'
import {PlatformWorkerService} from './services/platform/PlatformWorkerService'
import {ShieldedNoteDAO} from './database/ShieldedNoteDAO'
import {ShieldedPoolDAO} from './database/ShieldedPoolDAO'
import {ShieldedAddressDAO} from './database/ShieldedAddressDAO'
import {GetShieldedStatusHandler} from './api/shielded/getShieldedStatus'
import {GetShieldedPoolInfoHandler} from './api/shielded/getShieldedPoolInfo'
import {GetShieldedNotesInfoHandler} from './api/shielded/getShieldedNotesInfo'
import {StartShieldedSyncHandler} from './api/shielded/startShieldedSync'
import {GetShieldedSyncStateHandler} from './api/shielded/getShieldedSyncState'
import {RefreshShieldedSpentNotesHandler} from './api/shielded/refreshShieldedSpentNotes'
import {StartShieldedTransferHandler} from './api/shielded/startShieldedTransfer'
import {StartShieldedUnshieldHandler} from './api/shielded/startShieldedUnshield'
import {StartShieldedWithdrawalHandler} from './api/shielded/startShieldedWithdrawal'
import {StartShieldedIdentityCreateHandler} from './api/shielded/startShieldedIdentityCreate'
import {GetShieldedSpendStateHandler} from './api/shielded/getShieldedSpendState'
import {GetShieldedAddressHandler} from './api/shielded/getShieldedAddress'
import {GetShieldedAddressesHandler} from './api/shielded/getShieldedAddresses'
import {AddShieldedAddressHandler} from './api/shielded/addShieldedAddress'
import {RatesService} from './services/app/RatesService'
import {DexService} from './services/app/DexService'
import {DexOrderDAO} from './database/DexOrderDAO'
import {GetDexAssetsHandler} from './api/dex/getDexAssets'
import {GetDexQuoteHandler} from './api/dex/getDexQuote'
import {CreateDexSwapOrderHandler} from './api/dex/createDexSwapOrder'
import {ExecuteDexSellSwapHandler} from './api/dex/executeDexSellSwap'
import {GetDexOrdersHandler} from './api/dex/getDexOrders'
import {RefreshDexOrderStatusHandler} from './api/dex/refreshDexOrderStatus'
import {GetExchangeRatesHandler} from './api/getExchangeRates'
import {ContactService} from './services/app/ContactService'
import {PaymentRequestService} from './services/wallet/PaymentRequestService'
import {CreatePaymentRequestHandler} from './api/paymentRequests/createPaymentRequest'
import {GetPaymentRequestsHandler} from './api/paymentRequests/getPaymentRequests'
import {DeletePaymentRequestHandler} from './api/paymentRequests/deletePaymentRequest'
import {GetContactsHandler} from './api/contacts/getContacts'
import {AddContactHandler} from './api/contacts/addContact'
import {DeleteContactHandler} from './api/contacts/deleteContact'
import {StartWalletSyncHandler} from './api/walletSync/startWalletSync'
import {StopWalletSyncHandler} from './api/walletSync/stopWalletSync'
import {ResetWalletSyncHandler} from './api/walletSync/resetWalletSync'
import {GetUtxosHandler} from './api/wallet/getUtxos'
import {SetUtxoLockedHandler} from './api/wallet/setUtxoLocked'
import {DISCOVERY_INTERVAL_MS} from './constants/addresses'
import {CoreDiscoveryService} from './services/core/CoreDiscoveryService'
import {MasternodeService} from './services/core/MasternodeService'
import {GovernanceService} from './services/core/GovernanceService'
import {ContestedResourceService} from './services/platform/ContestedResourceService'
import {MasternodeDAO} from './database/MasternodeDAO'
import {MasternodeIdentityDAO} from './database/MasternodeIdentityDAO'
import {WatchedMasternodeDAO} from './database/WatchedMasternodeDAO'
import {MasternodeWithdrawalDAO} from './database/MasternodeWithdrawalDAO'
import {CorePrevOutService} from './services/core/CorePrevOutService'
import {WalletCredentialsService} from './services/wallet/WalletCredentialsService'
import {IdentityService} from './services/platform/IdentityService'
import {UsernameMarketplaceService} from './services/platform/UsernameMarketplaceService'
import {CoreLockService} from './services/core/CoreLockService'
import {CoinJoinService} from './services/core/CoinJoinService'
import {CoreTransactionService} from './services/core/CoreTransactionService'
import {PsbtService} from './services/core/PsbtService'
import {MessageSigningService} from './services/core/MessageSigningService'
import {ConsoleService} from './services/app/ConsoleService'
import {WalletRepairService} from './services/core/WalletRepairService'
import {WalletProviderFactory} from './providers/WalletProviderFactory'
import {HasSyncProgressHandler} from './api/walletSync/hasSyncProgress'
import {BroadcastTransactionHandler} from './api/walletSync/broadcastTransaction'
import {LogService} from './services/app/LogService'
import {Bip70Service} from './services/core/Bip70Service'
import {QrScanService} from './services/app/QrScanService'
import {ParsePaymentUriHandler} from './api/uri/parsePaymentUri'
import {OpenBip70RequestHandler} from './api/bip70/openBip70Request'
import {SubmitBip70PaymentHandler} from './api/bip70/submitBip70Payment'
import {ScanQrFromFileHandler} from './api/qr/scanQrFromFile'
import {ScanQrFromImageHandler} from './api/qr/scanQrFromImage'
import {CaptureScreenForQrHandler} from './api/qr/captureScreenForQr'
import {GetExploreStatusHandler} from './api/explore/getExploreStatus'
import {SetExploreConsentHandler} from './api/explore/setExploreConsent'
import {SyncExploreDirectoryHandler} from './api/explore/syncExploreDirectory'
import {QueryExploreMerchantsHandler} from './api/explore/queryExploreMerchants'
import {QueryExploreAtmsHandler} from './api/explore/queryExploreAtms'
import {GetExploreMerchantDetailHandler} from './api/explore/getExploreMerchantDetail'
import {FetchExploreLogoHandler} from './api/explore/fetchExploreLogo'
import {FetchMapTileHandler} from './api/explore/fetchMapTile'
import {OpenExploreActionHandler} from './api/explore/openExploreAction'
import {OpenBuyDashProviderHandler} from './api/explore/openBuyDashProvider'
import {QueryExplorePlacesHandler} from './api/explore/queryExplorePlaces'
import {GiftCardDAO} from './database/GiftCardDAO'
import {GiftCardService} from './services/app/GiftCardService'
import {GetGiftCardProvidersHandler} from './api/giftCards/getGiftCardProviders'
import {SetGiftCardProviderEnabledHandler} from './api/giftCards/setGiftCardProviderEnabled'
import {GiftCardRequestAuthCodeHandler} from './api/giftCards/giftCardRequestAuthCode'
import {GiftCardVerifyAuthCodeHandler} from './api/giftCards/giftCardVerifyAuthCode'
import {GiftCardStartBitrefillOAuthHandler} from './api/giftCards/giftCardStartBitrefillOAuth'
import {GiftCardSignOutHandler} from './api/giftCards/giftCardSignOut'
import {GetGiftCardCatalogHandler} from './api/giftCards/getGiftCardCatalog'
import {CreateGiftCardQuoteHandler} from './api/giftCards/createGiftCardQuote'
import {PurchaseGiftCardHandler} from './api/giftCards/purchaseGiftCard'
import {GetGiftCardOrdersHandler} from './api/giftCards/getGiftCardOrders'
import {RefreshGiftCardOrderHandler} from './api/giftCards/refreshGiftCardOrder'
import {TrezorService} from './services/core/TrezorService'
import {ListConnectedTrezorDevicesHandler} from './api/trezor/listConnectedTrezorDevices'
import {PairTrezorWalletHandler} from './api/trezor/pairTrezorWallet'
import {VerifyTrezorAddressHandler} from './api/trezor/verifyTrezorAddress'
import {SignTrezorTransactionHandler} from './api/trezor/signTrezorTransaction'
import {SignTrezorMessageHandler} from './api/trezor/signTrezorMessage'
import {SubmitTrezorPinHandler} from './api/trezor/submitTrezorPin'
import {SubmitTrezorPassphraseHandler} from './api/trezor/submitTrezorPassphrase'
import {CancelTrezorRequestHandler} from './api/trezor/cancelTrezorRequest'
import {GetTrezorPromptStateHandler} from './api/trezor/getTrezorPromptState'
import {ListLogFiles} from './api/logs/listLogFiles'
import {GetLogFileHandler} from './api/logs/getLogFile'
import {ShowLogFileInFolderHandler} from './api/logs/showLogFileInFolder'
import {GetSecuritySettingsHandler} from './api/security/getSecuritySettings'
import {SetSecuritySettingsHandler} from './api/security/setSecuritySettings'
import {EnrollQuickUnlockHandler} from './api/security/enrollQuickUnlock'
import {DisableQuickUnlockHandler} from './api/security/disableQuickUnlock'
import {UnlockWithQuickAuthHandler} from './api/security/unlockWithQuickAuth'
import {CheckSessionSpendAuthorizationHandler} from './api/security/checkSessionSpendAuthorization'
import {ClearUnlockSessionHandler} from './api/security/clearUnlockSession'
import {registerHandler} from './utils/ipcHandler'
import {Logger} from './utils/logger'
import {Network} from './types/Network'
import type {SystemPowerLockReason} from './types/Security'

const prevout = new Logger('prevout')
const locks = new Logger('locks')
const discoveryLog = new Logger('discovery')
const shielded = new Logger('shielded')
const platformLog = new Logger('platform')

export class WalletBackend {
  private walletService?: WalletService
  private transactionNoteService?: TransactionNoteService
  private platformAddressService?: PlatformAddressService
  private platformHistoryService?: PlatformHistoryService
  private platformTokenService?: PlatformTokenService
  private platformTransferService?: PlatformTransferService
  private feeService?: FeeService
  private applicationService?: ApplicationService
  private walletSyncService?: WalletSyncService
  private ratesService?: RatesService
  private dexService?: DexService
  private contactService?: ContactService
  private paymentRequestService?: PaymentRequestService
  private identityRegistrationService?: IdentityRegistrationService
  private shieldedService?: ShieldedService
  private platformWorkerService?: PlatformWorkerService
  private assetLockService?: AssetLockService
  private coreDiscoveryService?: CoreDiscoveryService
  private coreLockService?: CoreLockService
  private coinJoinService?: CoinJoinService
  private masternodeService?: MasternodeService
  private governanceService?: GovernanceService
  private contestedResourceService?: ContestedResourceService
  private walletCredentialsService?: WalletCredentialsService
  private messageSigningService?: MessageSigningService
  private psbtService?: PsbtService
  private consoleService?: ConsoleService
  private backupService?: BackupService
  private walletRepairService?: WalletRepairService
  private identityService?: IdentityService
  private dashPaySocialService?: DashPaySocialService
  private usernameMarketplaceService?: UsernameMarketplaceService
  private walletConnectService?: WalletConnectService
  private logService?: LogService
  private updateService?: UpdateService
  private securityService?: SecurityService
  private pendingSystemLockListener?: (reason: SystemPowerLockReason) => void
  private bip70Service?: Bip70Service
  private qrScanService?: QrScanService
  private exploreDirectoryService?: ExploreDirectoryService
  private giftCardService?: GiftCardService
  private trezorService?: TrezorService

  setSystemLockListener(listener: (reason: SystemPowerLockReason) => void): void {
    this.pendingSystemLockListener = listener
    if (this.securityService) {
      this.securityService.onSystemLock = listener
    }
  }

  handleSystemPowerEvent(reason: SystemPowerLockReason): void {
    this.securityService?.handleSystemPowerEvent(reason)
    void this.walletConnectService?.handleWalletLock().catch(() => {})
  }

  private walletDAO?: WalletDAO
  private addressDAO?: AddressDAO
  private identityDAO?: IdentityDAO

  private initHandlers(): void {
    if (!this.walletService || !this.transactionNoteService || !this.platformAddressService || !this.platformHistoryService || !this.platformTokenService || !this.platformTransferService || !this.feeService || !this.applicationService || !this.walletSyncService || !this.ratesService || !this.dexService || !this.contactService || !this.shieldedService || !this.assetLockService || !this.addressDAO || !this.walletDAO || !this.identityDAO || !this.identityRegistrationService || !this.coreDiscoveryService || !this.coreLockService || !this.walletCredentialsService || !this.messageSigningService || !this.psbtService || !this.consoleService || !this.backupService || !this.walletRepairService || !this.identityService || !this.dashPaySocialService || !this.usernameMarketplaceService || !this.walletConnectService || !this.logService || !this.updateService || !this.securityService || !this.platformWorkerService || !this.masternodeService || !this.paymentRequestService || !this.governanceService || !this.contestedResourceService || !this.bip70Service || !this.qrScanService || !this.exploreDirectoryService || !this.giftCardService || !this.coinJoinService || !this.trezorService) {
      throw new Error('Services not initialized. Call start() first.')
    }

    registerHandler('createWallet', new CreateWalletHandler(this.walletService, this.shieldedService, this.backupService).handle)
    registerHandler('deleteWallet', new DeleteWalletHandler(this.walletService, this.masternodeService, this.walletConnectService).handle)
    registerHandler('getAllWallets', new GetAllWalletsHandler(this.walletService).handle)
    registerHandler('selectWallet', new SelectWallet(this.walletService, this.coreDiscoveryService, this.masternodeService, this.walletConnectService).handle)
    registerHandler('getWalletBalance', new GetWalletBalance(this.walletService).handle)
    registerHandler('getAddresses', new GetWalletAddressesHandler(this.walletService).handle)
    registerHandler('addWalletAddress', new AddWalletAddressHandler(this.walletService).handle)
    registerHandler('getReceiveAddress', new GetReceiveAddressHandler(this.walletService).handle)
    registerHandler('getStatus', new GetStatusHandler(this.walletService, this.applicationService, this.walletSyncService).handle)
    registerHandler('getTransactions', new GetTransactionsHandler(this.walletService).handle)
    registerHandler('getTransactionNotes', new GetTransactionNotesHandler(this.transactionNoteService).handle)
    registerHandler('setTransactionNote', new SetTransactionNoteHandler(this.transactionNoteService).handle)
    registerHandler('getCoinJoinStatus', new GetCoinJoinStatusHandler(this.coinJoinService).handle)
    registerHandler('getCoinJoinSettings', new GetCoinJoinSettingsHandler(this.coinJoinService).handle)
    registerHandler('setCoinJoinSettings', new SetCoinJoinSettingsHandler(this.coinJoinService).handle)
    registerHandler('startCoinJoinMixing', new StartCoinJoinMixingHandler(this.coinJoinService).handle)
    registerHandler('stopCoinJoinMixing', new StopCoinJoinMixingHandler(this.coinJoinService).handle)
    registerHandler('getMixedUtxos', new GetMixedUtxosHandler(this.coinJoinService).handle)
    registerHandler('getBalance', new GetBalance(this.walletService).handle)
    registerHandler("getTransactionByHash", new GetTransactionByHashHandler(this.walletService).handle)
    registerHandler('getIdentities', new GetIdentitiesHandler(this.identityService).handle)
    registerHandler('getMasternodes', new GetMasternodesHandler(this.masternodeService).handle)
    registerHandler('getMasternodeCollaterals', new GetMasternodeCollateralsHandler(this.masternodeService).handle)
    registerHandler('getImportedMasternodeKeys', new GetImportedMasternodeKeysHandler(this.masternodeService).handle)
    registerHandler('getUnmatchedImportedMasternodeKeys', new GetUnmatchedImportedMasternodeKeysHandler(this.masternodeService).handle)
    registerHandler('checkMasternodeKey', new CheckMasternodeKeyHandler(this.masternodeService).handle)
    registerHandler('importMasternodeKey', new ImportMasternodeKeyHandler(this.masternodeService).handle)
    registerHandler('removeMasternodeKey', new RemoveMasternodeKeyHandler(this.masternodeService).handle)
    registerHandler('previewMasternodeRegistration', new PreviewMasternodeRegistrationHandler(this.masternodeService).handle)
    registerHandler('signAndBroadcastMasternodeRegistration', new SignAndBroadcastMasternodeRegistrationHandler(this.masternodeService).handle)
    registerHandler('previewSharedMasternodeRegistration', new PreviewSharedMasternodeRegistrationHandler(this.masternodeService).handle)
    registerHandler('signSharedMasternodeRegistrationConsent', new SignSharedMasternodeRegistrationConsentHandler(this.masternodeService).handle)
    registerHandler('getMasternodeIdentities', new GetMasternodeIdentitiesHandler(this.identityService).handle)
    registerHandler('updateMasternodeRegistrar', new UpdateMasternodeRegistrarHandler(this.masternodeService).handle)
    registerHandler('updateMasternodeService', new UpdateMasternodeServiceHandler(this.masternodeService).handle)
    registerHandler('revokeMasternode', new RevokeMasternodeHandler(this.masternodeService).handle)
    registerHandler('dissolveSharedMasternode', new DissolveSharedMasternodeHandler(this.masternodeService).handle)
    registerHandler('addWatchedMasternode', new AddWatchedMasternodeHandler(this.masternodeService).handle)
    registerHandler('removeWatchedMasternode', new RemoveWatchedMasternodeHandler(this.masternodeService).handle)
    registerHandler('getMasternodeRewardsSummary', new GetMasternodeRewardsSummaryHandler(this.walletService).handle)
    registerHandler('withdrawAllMasternodeRewards', new WithdrawAllMasternodeRewardsHandler(this.walletService).handle)
    registerHandler('getMasternodeWithdrawals', new GetMasternodeWithdrawalsHandler(this.walletService).handle)
    registerHandler('createSharedStandbyDissolve', new CreateSharedStandbyDissolveHandler(this.masternodeService).handle)
    registerHandler('inspectSharedStandbyFile', new InspectSharedStandbyFileHandler(this.masternodeService).handle)
    registerHandler('broadcastSharedStandbyDissolve', new BroadcastSharedStandbyDissolveHandler(this.masternodeService).handle)
    registerHandler('previewMasternodeKeyRotation', new PreviewMasternodeKeyRotationHandler(this.masternodeService).handle)
    registerHandler('getGovernanceProposals', new GetGovernanceProposalsHandler(this.governanceService).handle)
    registerHandler('getProposalTally', new GetProposalTallyHandler(this.governanceService).handle)
    registerHandler('voteProposal', new VoteProposalHandler(this.governanceService).handle)
    registerHandler('refreshGovernance', new RefreshGovernanceHandler(this.governanceService).handle)
    registerHandler('getGovernanceClockInfo', new GetGovernanceClockInfoHandler(this.governanceService).handle)
    registerHandler('getMyProposals', new GetMyProposalsHandler(this.governanceService).handle)
    registerHandler('previewProposal', new PreviewProposalHandler(this.governanceService).handle)
    registerHandler('createProposal', new CreateProposalHandler(this.governanceService).handle)
    registerHandler('submitProposalObject', new SubmitProposalObjectHandler(this.governanceService).handle)
    registerHandler('dismissMyProposal', new DismissMyProposalHandler(this.governanceService).handle)
    registerHandler('getContestedResources', new GetContestedResourcesHandler(this.contestedResourceService).handle)
    registerHandler('voteContestedResource', new VoteContestedResourceHandler(this.contestedResourceService).handle)
    registerHandler('getUsernames', new GetUsernamesHandler(this.identityService).handle)
    registerHandler('refreshDashPay', new RefreshDashPayHandler(this.walletService).handle)
    registerHandler('registerUsername', new RegisterUsernameHandler(this.identityService).handle)
    registerHandler('updateIdentityKeys', new UpdateIdentityKeysHandler(this.identityService).handle)
    registerHandler('getIdentityPrivateKeys', new GetIdentityPrivateKeysHandler(this.identityService).handle)
    registerHandler('searchUsernames', new SearchUsernamesHandler(this.identityService).handle)
    registerHandler('browseMarketplaceUsernames', new BrowseMarketplaceUsernamesHandler(this.usernameMarketplaceService).handle)
    registerHandler('getUsernameMarketplaceDetail', new GetUsernameMarketplaceDetailHandler(this.usernameMarketplaceService).handle)
    registerHandler('setUsernamePrice', new SetUsernamePriceHandler(this.usernameMarketplaceService).handle)
    registerHandler('purchaseUsername', new PurchaseUsernameHandler(this.usernameMarketplaceService).handle)
    registerHandler('transferUsername', new TransferUsernameHandler(this.usernameMarketplaceService).handle)
    registerHandler('getDashPayContacts', new GetDashPayContactsHandler(this.identityService).handle)
    registerHandler('sendDashPayContactRequest', new SendDashPayContactRequestHandler(this.identityService).handle)
    registerHandler('sendDashPayPayment', new SendDashPayPaymentHandler(this.walletService).handle)
    registerHandler('getDashPayPayments', new GetDashPayPaymentsHandler(this.walletService).handle)
    registerHandler('getDashPayProfile', new GetDashPayProfileHandler(this.dashPaySocialService).handle)
    registerHandler('updateDashPayProfile', new UpdateDashPayProfileHandler(this.dashPaySocialService).handle)
    registerHandler('fetchAvatarPreview', new FetchAvatarPreviewHandler(this.dashPaySocialService).handle)
    registerHandler('getTipAddresses', new GetTipAddressesHandler(this.dashPaySocialService).handle)
    registerHandler('setTipAddress', new SetTipAddressHandler(this.dashPaySocialService).handle)
    registerHandler('getDashPayNotifications', new GetDashPayNotificationsHandler(this.dashPaySocialService).handle)
    registerHandler('markDashPayNotificationsRead', new MarkDashPayNotificationsReadHandler(this.dashPaySocialService).handle)
    registerHandler('inspectAppConnectUri', new InspectAppConnectUriHandler(this.dashPaySocialService).handle)
    registerHandler('approveAppConnect', new ApproveAppConnectHandler(this.dashPaySocialService).handle)
    registerHandler('getConnectedApps', new GetConnectedAppsHandler(this.dashPaySocialService).handle)
    registerHandler('disconnectApp', new DisconnectAppHandler(this.dashPaySocialService).handle)
    registerHandler('stashDashPayLink', new StashDashPayLinkHandler(this.dashPaySocialService).handle)
    registerHandler('listStashedLinks', new ListStashedLinksHandler(this.dashPaySocialService).handle)
    registerHandler('inspectInvitation', new InspectInvitationHandler(this.dashPaySocialService).handle)
    registerHandler('claimInvitation', new ClaimInvitationHandler(this.dashPaySocialService).handle)
    registerHandler('getIdentityBalance', new GetIdentityBalance(this.identityService).handle)
    registerHandler('getIdentityNonce', new GetIdentityNonce(this.identityService).handle)
    registerHandler('getIdentityTokenBalances', new GetIdentityTokenBalancesHandler(this.platformTokenService).handle)
    registerHandler('addWatchedToken', new AddWatchedTokenHandler(this.platformTokenService).handle)
    registerHandler('removeWatchedToken', new RemoveWatchedTokenHandler(this.platformTokenService).handle)
    registerHandler('getTokenTransferHistory', new GetTokenTransferHistoryHandler(this.platformTokenService).handle)
    registerHandler('transferPlatformToken', new TransferPlatformTokenHandler(this.platformTokenService).handle)
    registerHandler('getPlatformAddresses', new GetPlatformAddressesHandler(this.platformAddressService).handle)
    registerHandler('addPlatformAddress', new AddPlatformAddressHandler(this.platformAddressService).handle)
    registerHandler('setAddressLabel', new SetAddressLabel(this.walletService).handle)
    registerHandler('setWalletLabel', new SetWalletLabel(this.walletService).handle)
    registerHandler('sendTransaction', new SendTransactionHandler(this.walletService).handle)
    registerHandler('signTransaction', new SignTransactionHandler(this.walletService).handle)
    registerHandler('signMessage', new SignMessageHandler(this.messageSigningService).handle)
    registerHandler('verifyMessage', new VerifyMessageHandler(this.messageSigningService).handle)
    registerHandler('createPsbt', new CreatePsbtHandler(this.psbtService).handle)
    registerHandler('decodePsbt', new DecodePsbtHandler(this.psbtService).handle)
    registerHandler('signPsbt', new SignPsbtHandler(this.psbtService).handle)
    registerHandler('combinePsbts', new CombinePsbtsHandler(this.psbtService).handle)
    registerHandler('finalizePsbt', new FinalizePsbtHandler(this.psbtService).handle)
    registerHandler('broadcastPsbt', new BroadcastPsbtHandler(this.psbtService).handle)
    registerHandler('openPsbtFile', new OpenPsbtFileHandler(this.psbtService).handle)
    registerHandler('savePsbtFile', new SavePsbtFileHandler(this.psbtService).handle)
    registerHandler('executeConsoleCommand', new ExecuteConsoleCommandHandler(this.consoleService).handle)
    registerHandler('listConsoleCommands', new ListConsoleCommandsHandler(this.consoleService).handle)
    registerHandler('createWalletBackup', new CreateWalletBackupHandler(this.backupService).handle)
    registerHandler('inspectWalletFile', new InspectWalletFileHandler(this.backupService).handle)
    registerHandler('restoreWalletBackup', new RestoreWalletBackupHandler(this.backupService).handle)
    registerHandler('listAutomaticBackups', new ListAutomaticBackupsHandler(this.backupService).handle)
    registerHandler('getBackupPolicy', new GetBackupPolicyHandler(this.backupService).handle)
    registerHandler('setBackupPolicy', new SetBackupPolicyHandler(this.backupService).handle)
    registerHandler('openBackupsFolder', new OpenBackupsFolderHandler(this.backupService).handle)
    registerHandler('importDashCoreWallet', new ImportDashCoreWalletHandler(this.backupService).handle)
    registerHandler('exportDashCoreWallet', new ExportDashCoreWalletHandler(this.backupService).handle)
    registerHandler('getNodeInfo', new GetNodeInfoHandler(this.walletDAO, this.walletRepairService, this.platformWorkerService).handle)
    registerHandler('getDetailedPeers', new GetDetailedPeersHandler(this.walletRepairService).handle)
    registerHandler('rotatePeers', new RotatePeersHandler(this.walletRepairService).handle)
    registerHandler('startWalletRescan', new StartWalletRescanHandler(this.walletRepairService).handle)
    registerHandler('cancelWalletRescan', new CancelWalletRescanHandler(this.walletRepairService).handle)
    registerHandler('getRescanState', new GetRescanStateHandler(this.walletRepairService).handle)
    registerHandler('dropUnconfirmedTransactions', new DropUnconfirmedTransactionsHandler(this.walletRepairService).handle)
    registerHandler('abandonTransaction', new AbandonTransactionHandler(this.walletRepairService).handle)
    registerHandler('getTxLockStatus', new GetTxLockStatusHandler(this.coreLockService).handle)
    registerHandler('estimateFee', new EstimateFeeHandler(this.feeService).handle)
    registerHandler('previewTransaction', new PreviewTransactionHandler(this.feeService).handle)
    registerHandler('sendPlatformTransfer', new SendPlatformTransferHandler(this.platformTransferService).handle)
    registerHandler('topUpIdentityFromAddresses', new TopUpIdentityFromAddressesHandler(this.platformTransferService).handle)
    registerHandler('withdrawPlatformCredits', new WithdrawPlatformCreditsHandler(this.platformTransferService).handle)
    registerHandler('sendIdentityCredits', new SendIdentityCreditsHandler(this.platformTransferService).handle)
    registerHandler('transferIdentityCredits', new TransferIdentityCreditsHandler(this.platformTransferService).handle)
    registerHandler('withdrawIdentityCredits', new WithdrawIdentityCreditsHandler(this.platformTransferService).handle)
    registerHandler('createIdentityFromAddresses', new CreateIdentityFromAddressesHandler(this.platformTransferService).handle)
    registerHandler('startAssetLockFunding', new StartAssetLockFundingHandler(this.platformTransferService, this.shieldedService, this.identityRegistrationService).handle)
    registerHandler('getAssetLockFundingState', new GetAssetLockFundingStateHandler(this.assetLockService).handle)
    registerHandler('resumeAssetLockFunding', new ResumeAssetLockFundingHandler(this.assetLockService, this.platformTransferService, this.shieldedService, this.identityRegistrationService).handle)
    registerHandler('dismissAssetLockFunding', new DismissAssetLockFundingHandler(this.assetLockService).handle)
    registerHandler('shieldToPool', new ShieldToPoolHandler(this.platformTransferService).handle)
    registerHandler('verifyWalletPassword', new VerifyWalletPasswordHandler(this.walletCredentialsService, this.securityService, this.backupService).handle)
    registerHandler('exportMnemonic', new ExportMnemonicHandler(this.walletCredentialsService).handle)
    registerHandler('exportKeyByAddress', new ExportKeyByAddressHandler(this.walletCredentialsService).handle)
    registerHandler('verifyWalletMnemonic', new VerifyWalletMnemonicHandler(this.walletCredentialsService).handle)
    registerHandler('resetWalletPassword', new ResetWalletPasswordHandler(this.walletCredentialsService).handle)
    registerHandler('getPreferences', new GetPreferencesHandler(this.applicationService).handle)
    registerHandler('setLanguage', new SetLanguageHandler(this.applicationService).handle)
    registerHandler('setDisplayUnit', new SetDisplayUnitHandler(this.applicationService).handle)
    registerHandler('getUpdateSettings', new GetUpdateSettingsHandler(this.updateService).handle)
    registerHandler('setUpdateSettings', new SetUpdateSettingsHandler(this.updateService).handle)
    registerHandler('checkForUpdates', new CheckForUpdatesHandler(this.updateService).handle)
    registerHandler('getProtocolCompatibility', new GetProtocolCompatibilityHandler(this.updateService).handle)
    registerHandler('setLogLevel', new SetLogLevelHandler(this.applicationService, this.walletSyncService, this.platformWorkerService).handle)
    registerHandler('setFiatCurrency', new SetFiatCurrencyHandler(this.applicationService).handle)
    registerHandler('setPlatformFeeMultiplier', new SetPlatformFeeMultiplierHandler(this.applicationService).handle)
    registerHandler('setCoreFeeMultiplier', new SetCoreFeeMultiplierHandler(this.applicationService).handle)
    registerHandler('getCollectMetrics', new GetCollectMetricsHandler(this.applicationService).handle)
    registerHandler('setCollectMetrics', new SetCollectMetricsHandler(this.applicationService).handle)
    registerHandler('setConnectionType', new SetConnectionTypeHandler(this.applicationService, this.walletService, this.coreDiscoveryService, this.masternodeService).handle)
    registerHandler('getConnectedPeers', new GetConnectedPeersHandler(this.walletSyncService).handle)
    registerHandler('setPeerMode', new SetPeerModeHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('pushStaticPeer', new PushStaticPeerHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('removeStaticPeer', new RemoveStaticPeerHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('getStaticPeers', new GetStaticPeersHandler(this.applicationService).handle)
    registerHandler('setBannedPeers', new SetBannedPeersHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('getBannedPeers', new GetBannedPeersHandler(this.applicationService).handle)
    registerHandler('setDnsSeeds', new SetDnsSeedsHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('getDnsSeeds', new GetDnsSeedsHandler(this.applicationService).handle)
    registerHandler('setDynamicPeers', new SetDynamicPeersHandler(this.applicationService, this.walletSyncService).handle)
    registerHandler('getDynamicPeers', new GetDynamicPeersHandler(this.applicationService).handle)
    registerHandler('setDapiMode', new SetDapiModeHandler(this.applicationService, this.platformWorkerService).handle)
    registerHandler('setDapiUrls', new SetDapiUrlsHandler(this.applicationService, this.platformWorkerService).handle)
    registerHandler('getDapiUrls', new GetDapiUrlsHandler(this.applicationService).handle)
    registerHandler('getActiveDapiUrls', new GetActiveDapiUrlsHandler(this.platformWorkerService).handle)
    registerHandler('resetPreferences', new ResetPreferencesHandler(this.applicationService).handle)
    registerHandler('startWalletSync', new StartWalletSyncHandler(this.walletService).handle)
    registerHandler('stopWalletSync', new StopWalletSyncHandler(this.walletSyncService).handle)
    registerHandler('resetWalletSync', new ResetWalletSyncHandler(this.walletSyncService).handle)
    registerHandler('getUtxos', new GetUtxosHandler(this.walletService).handle)
    registerHandler('setUtxoLocked', new SetUtxoLockedHandler(this.walletService).handle)
    registerHandler('hasSyncProgress', new HasSyncProgressHandler(this.walletSyncService).handle)
    registerHandler('broadcastTransaction', new BroadcastTransactionHandler(this.walletSyncService).handle)
    registerHandler('getExchangeRates', new GetExchangeRatesHandler(this.ratesService).handle)
    registerHandler('getDexAssets', new GetDexAssetsHandler(this.dexService).handle)
    registerHandler('getDexQuote', new GetDexQuoteHandler(this.dexService).handle)
    registerHandler('createDexSwapOrder', new CreateDexSwapOrderHandler(this.dexService).handle)
    registerHandler('executeDexSellSwap', new ExecuteDexSellSwapHandler(this.dexService).handle)
    registerHandler('getDexOrders', new GetDexOrdersHandler(this.dexService).handle)
    registerHandler('refreshDexOrderStatus', new RefreshDexOrderStatusHandler(this.dexService).handle)
    registerHandler('getContacts', new GetContactsHandler(this.contactService).handle)
    registerHandler('addContact', new AddContactHandler(this.contactService).handle)
    registerHandler('deleteContact', new DeleteContactHandler(this.contactService).handle)
    registerHandler('createPaymentRequest', new CreatePaymentRequestHandler(this.paymentRequestService).handle)
    registerHandler('getPaymentRequests', new GetPaymentRequestsHandler(this.paymentRequestService).handle)
    registerHandler('deletePaymentRequest', new DeletePaymentRequestHandler(this.paymentRequestService).handle)
    registerHandler('getShieldedStatus', new GetShieldedStatusHandler(this.shieldedService).handle)
    registerHandler('getShieldedPoolInfo', new GetShieldedPoolInfoHandler(this.shieldedService).handle)
    registerHandler('getShieldedNotesInfo', new GetShieldedNotesInfoHandler(this.shieldedService).handle)
    registerHandler('startShieldedSync', new StartShieldedSyncHandler(this.shieldedService).handle)
    registerHandler('getShieldedSyncState', new GetShieldedSyncStateHandler(this.shieldedService).handle)
    registerHandler('refreshShieldedSpentNotes', new RefreshShieldedSpentNotesHandler(this.shieldedService).handle)
    registerHandler('startShieldedTransfer', new StartShieldedTransferHandler(this.shieldedService).handle)
    registerHandler('startShieldedUnshield', new StartShieldedUnshieldHandler(this.shieldedService).handle)
    registerHandler('startShieldedWithdrawal', new StartShieldedWithdrawalHandler(this.shieldedService).handle)
    registerHandler('startShieldedIdentityCreate', new StartShieldedIdentityCreateHandler(this.shieldedService).handle)
    registerHandler('getShieldedSpendState', new GetShieldedSpendStateHandler(this.shieldedService).handle)
    registerHandler('getShieldedAddress', new GetShieldedAddressHandler(this.shieldedService).handle)
    registerHandler('getShieldedAddresses', new GetShieldedAddressesHandler(this.shieldedService).handle)
    registerHandler('addShieldedAddress', new AddShieldedAddressHandler(this.shieldedService).handle)
    registerHandler('listLogFiles', new ListLogFiles(this.logService).handle)
    registerHandler('getLogFile', new GetLogFileHandler(this.logService).handle)
    registerHandler('showLogFileInFolder', new ShowLogFileInFolderHandler(this.logService).handle)
    registerHandler('getSecuritySettings', new GetSecuritySettingsHandler(this.securityService).handle)
    registerHandler('setSecuritySettings', new SetSecuritySettingsHandler(this.securityService).handle)
    registerHandler('enrollQuickUnlock', new EnrollQuickUnlockHandler(this.securityService).handle)
    registerHandler('disableQuickUnlock', new DisableQuickUnlockHandler(this.securityService).handle)
    registerHandler('unlockWithQuickAuth', new UnlockWithQuickAuthHandler(this.securityService).handle)
    registerHandler('checkSessionSpendAuthorization', new CheckSessionSpendAuthorizationHandler(this.securityService).handle)
    registerHandler('clearUnlockSession', new ClearUnlockSessionHandler(this.securityService, this.walletConnectService).handle)
    registerHandler('getWalletConnectStatus', new GetWalletConnectStatusHandler(this.walletConnectService).handle)
    registerHandler('setWalletConnectConfig', new SetWalletConnectConfigHandler(this.walletConnectService).handle)
    registerHandler('pairWalletConnectUri', new PairWalletConnectUriHandler(this.walletConnectService).handle)
    registerHandler('approveWalletConnectProposal', new ApproveWalletConnectProposalHandler(this.walletConnectService).handle)
    registerHandler('rejectWalletConnectProposal', new RejectWalletConnectProposalHandler(this.walletConnectService).handle)
    registerHandler('disconnectWalletConnectSession', new DisconnectWalletConnectSessionHandler(this.walletConnectService).handle)
    registerHandler('getWalletConnectSessions', new GetWalletConnectSessionsHandler(this.walletConnectService).handle)
    registerHandler('getPendingWalletConnectRequests', new GetPendingWalletConnectRequestsHandler(this.walletConnectService).handle)
    registerHandler('respondWalletConnectRequest', new RespondWalletConnectRequestHandler(this.walletConnectService).handle)
    registerHandler('parsePaymentUri', new ParsePaymentUriHandler().handle)
    registerHandler('openBip70Request', new OpenBip70RequestHandler(this.bip70Service).handle)
    registerHandler('submitBip70Payment', new SubmitBip70PaymentHandler(this.bip70Service).handle)
    registerHandler('scanQrFromFile', new ScanQrFromFileHandler(this.qrScanService).handle)
    registerHandler('scanQrFromImage', new ScanQrFromImageHandler(this.qrScanService).handle)
    registerHandler('captureScreenForQr', new CaptureScreenForQrHandler(this.qrScanService).handle)
    registerHandler('getExploreStatus', new GetExploreStatusHandler(this.exploreDirectoryService).handle)
    registerHandler('setExploreConsent', new SetExploreConsentHandler(this.exploreDirectoryService).handle)
    registerHandler('syncExploreDirectory', new SyncExploreDirectoryHandler(this.exploreDirectoryService).handle)
    registerHandler('queryExploreMerchants', new QueryExploreMerchantsHandler(this.exploreDirectoryService).handle)
    registerHandler('queryExploreAtms', new QueryExploreAtmsHandler(this.exploreDirectoryService).handle)
    registerHandler('getExploreMerchantDetail', new GetExploreMerchantDetailHandler(this.exploreDirectoryService).handle)
    registerHandler('fetchExploreLogo', new FetchExploreLogoHandler(this.exploreDirectoryService).handle)
    registerHandler('fetchMapTile', new FetchMapTileHandler(this.exploreDirectoryService).handle)
    registerHandler('openExploreAction', new OpenExploreActionHandler(this.exploreDirectoryService).handle)
    registerHandler('openBuyDashProvider', new OpenBuyDashProviderHandler(this.exploreDirectoryService).handle)
    registerHandler('queryExplorePlaces', new QueryExplorePlacesHandler(this.exploreDirectoryService).handle)
    registerHandler('getGiftCardProviders', new GetGiftCardProvidersHandler(this.giftCardService).handle)
    registerHandler('setGiftCardProviderEnabled', new SetGiftCardProviderEnabledHandler(this.giftCardService).handle)
    registerHandler('giftCardRequestAuthCode', new GiftCardRequestAuthCodeHandler(this.giftCardService).handle)
    registerHandler('giftCardVerifyAuthCode', new GiftCardVerifyAuthCodeHandler(this.giftCardService).handle)
    registerHandler('giftCardStartBitrefillOAuth', new GiftCardStartBitrefillOAuthHandler(this.giftCardService).handle)
    registerHandler('giftCardSignOut', new GiftCardSignOutHandler(this.giftCardService).handle)
    registerHandler('getGiftCardCatalog', new GetGiftCardCatalogHandler(this.giftCardService).handle)
    registerHandler('createGiftCardQuote', new CreateGiftCardQuoteHandler(this.giftCardService).handle)
    registerHandler('purchaseGiftCard', new PurchaseGiftCardHandler(this.giftCardService).handle)
    registerHandler('getGiftCardOrders', new GetGiftCardOrdersHandler(this.giftCardService).handle)
    registerHandler('refreshGiftCardOrder', new RefreshGiftCardOrderHandler(this.giftCardService).handle)
    registerHandler('listConnectedTrezorDevices', new ListConnectedTrezorDevicesHandler(this.trezorService).handle)
    registerHandler('pairTrezorWallet', new PairTrezorWalletHandler(this.trezorService).handle)
    registerHandler('verifyTrezorAddress', new VerifyTrezorAddressHandler(this.trezorService).handle)
    registerHandler('signTrezorTransaction', new SignTrezorTransactionHandler(this.trezorService).handle)
    registerHandler('signTrezorMessage', new SignTrezorMessageHandler(this.trezorService).handle)
    registerHandler('submitTrezorPin', new SubmitTrezorPinHandler(this.trezorService).handle)
    registerHandler('submitTrezorPassphrase', new SubmitTrezorPassphraseHandler(this.trezorService).handle)
    registerHandler('cancelTrezorRequest', new CancelTrezorRequestHandler(this.trezorService).handle)
    registerHandler('getTrezorPromptState', new GetTrezorPromptStateHandler(this.trezorService).handle)
  }

  async start(): Promise<void> {
    ensureDataFolder()

    // calibrate only on start and then using until wallet running
    const calibratedIterations = calibratePBKDF2Iterations(PBKDF2_TARGET_MS)

    const preferences = await Preferences.init(dataPath(PreferencesFilename))

    // The bootstrap in main/index.ts runs before preferences exist, so until
    // here everything is logged at the default level.
    applyLogLevel(preferences.general.logLevel)

    const knex = getKnex(dataPath(StorageFilename))

    await migrateKnex(knex)

    const walletDAO = new WalletDAO(knex)
    const dashPayCache = new DashPayCache()
    const addressDAO = new AddressDAO(knex, dashPayCache)
    const identityDAO = new IdentityDAO(knex)
    const transactionDAO = new TransactionDAO(knex)
    const transactionNoteDAO = new TransactionNoteDAO(knex)
    const contactDAO = new ContactDAO(knex)
    const paymentRequestDAO = new PaymentRequestDAO(knex)

    this.applicationService = new ApplicationService(preferences)
    this.walletSyncService = new WalletSyncService(walletDAO, addressDAO, transactionDAO, preferences, paymentRequestDAO)
    this.ratesService = new RatesService()
    this.contactService = new ContactService(contactDAO)
    this.logService = new LogService(dataPath(LogsFolderName))
    this.updateService = new UpdateService(preferences, walletDAO, this.walletSyncService)
    const shieldedAddressDAO = new ShieldedAddressDAO(knex)
    this.platformWorkerService = new PlatformWorkerService(preferences)
    this.platformWorkerService.start()

    const platformWorkerService = this.platformWorkerService
    this.walletSyncService.onEvonodeDapiUrls = (network, dapiUrls) => platformWorkerService.setEvonodeDapiUrls(network, dapiUrls)
    this.walletSyncService.onPlatformQuorums = (network, keys) => platformWorkerService.setQuorumKeys(network, keys)

    // Consumers depend on the asset lock primitive, never the other way round:
    // CoreLockService funds the L1 lock, AssetLockService turns it into a proof,
    // and each consumer settles that proof into its own transition.
    const prevOuts = new CorePrevOutService(walletDAO, transactionDAO)
    const masternodeDAO = new MasternodeDAO(knex)
    const masternodeIdentityDAO = new MasternodeIdentityDAO(knex)
    const watchedMasternodeDAO = new WatchedMasternodeDAO(knex)
    const masternodeWithdrawalDAO = new MasternodeWithdrawalDAO(knex)
    const proposalDAO = new ProposalDAO(knex)
    const providers = new WalletProviderFactory(walletDAO, addressDAO, transactionDAO, this.applicationService, this.walletSyncService, prevOuts, masternodeDAO)
    const coreTransactionService = new CoreTransactionService()
    const coinJoinDAO = new CoinJoinDAO(knex)
    this.coinJoinService = new CoinJoinService(walletDAO, coinJoinDAO, addressDAO, providers, this.walletSyncService, preferences)
    this.coreDiscoveryService = new CoreDiscoveryService(walletDAO, addressDAO, identityDAO, dashPayCache, transactionDAO, this.walletSyncService, providers)
    this.coreLockService = new CoreLockService(walletDAO, addressDAO, this.walletSyncService, coreTransactionService, providers, preferences)
    const masternodeKeyDAO = new MasternodeKeyDAO(knex)
    this.masternodeService = new MasternodeService(walletDAO, masternodeKeyDAO, masternodeDAO, masternodeIdentityDAO, transactionDAO, providers, addressDAO, coreTransactionService, this.walletSyncService, preferences, watchedMasternodeDAO)
    this.governanceService = new GovernanceService(walletDAO, providers, this.masternodeService, this.walletSyncService, proposalDAO, addressDAO, coreTransactionService, preferences)
    this.contestedResourceService = new ContestedResourceService(walletDAO, this.masternodeService, this.platformWorkerService)
    this.walletSyncService.watchedProvidersOf = async walletId => {
      const [followed, watched] = await Promise.all([
        masternodeDAO.getFollowedProTxHashes(walletId),
        watchedMasternodeDAO.getProTxHashes(walletId),
      ])
      return [...new Set([...followed, ...watched])]
    }
    const platformAddressDAO = new PlatformAddressDAO(knex)
    this.walletCredentialsService = new WalletCredentialsService(walletDAO, addressDAO, platformAddressDAO, masternodeKeyDAO, calibratedIterations)
    this.messageSigningService = new MessageSigningService(walletDAO, addressDAO, masternodeKeyDAO)
    this.walletRepairService = new WalletRepairService(walletDAO, transactionDAO, this.walletSyncService, preferences)
    this.securityService = new SecurityService(preferences, this.walletCredentialsService)
    if (this.pendingSystemLockListener) {
      this.securityService.onSystemLock = this.pendingSystemLockListener
    }
    this.psbtService = new PsbtService(walletDAO, addressDAO, masternodeKeyDAO, transactionDAO, providers, coreTransactionService, this.walletSyncService, preferences)
    const trezorDiscovery = this.coreDiscoveryService
    this.trezorService = new TrezorService(walletDAO, addressDAO, {
      onWalletPaired: async (walletId) => {
        try {
          await trezorDiscovery.discoverCoreAddresses(walletId)
        } catch (err) {
          discoveryLog.error('core address discovery after Trezor pairing failed:', err)
        }
      },
    })
    this.identityService = new IdentityService(walletDAO, identityDAO, masternodeIdentityDAO, dashPayCache, this.platformWorkerService)
    const watchedTokenDAO = new WatchedTokenDAO(knex)
    this.platformTokenService = new PlatformTokenService(walletDAO, identityDAO, watchedTokenDAO, this.platformWorkerService)
    this.usernameMarketplaceService = new UsernameMarketplaceService(walletDAO, identityDAO, this.identityService, this.platformWorkerService)
    const shieldedNoteDAO = new ShieldedNoteDAO(knex)
    const platformTransactionDAO = new PlatformTransactionDAO(knex)
    const shieldedPoolDAO = new ShieldedPoolDAO(knex)
    this.platformHistoryService = new PlatformHistoryService(walletDAO, identityDAO, platformAddressDAO, platformTransactionDAO, shieldedNoteDAO, shieldedPoolDAO)
    this.walletService = new WalletService(walletDAO, addressDAO, transactionDAO, paymentRequestDAO, identityDAO, platformTransactionDAO, shieldedAddressDAO, masternodeKeyDAO, masternodeDAO, this.identityService, this.platformHistoryService, this.walletSyncService, this.platformWorkerService, providers, this.coreDiscoveryService, coreTransactionService, preferences, calibratedIterations)
    const socialWalletService = this.walletService
    const dashPayNotificationDAO = new DashPayNotificationDAO(knex)
    const appConnectDAO = new AppConnectDAO(knex)
    const stashedLinkDAO = new StashedLinkDAO(knex)
    const avatarService = new AvatarService()
    this.dashPaySocialService = new DashPaySocialService(
      walletDAO,
      identityDAO,
      dashPayCache,
      dashPayNotificationDAO,
      appConnectDAO,
      stashedLinkDAO,
      this.platformWorkerService,
      avatarService,
      (walletId, identifier, contactId) => socialWalletService.getDashPayPayments(walletId, identifier, contactId),
    )
    const walletConnectDAO = new WalletConnectDAO(knex)
    this.walletConnectService = new WalletConnectService(
      walletDAO,
      identityDAO,
      dashPayCache,
      walletConnectDAO,
      this.dashPaySocialService,
      preferences,
    )
    this.transactionNoteService = new TransactionNoteService(walletDAO, transactionNoteDAO)
    this.dexService = new DexService(walletDAO, new DexOrderDAO(knex), this.walletService)
    this.consoleService = new ConsoleService(this.walletService, this.walletSyncService, this.masternodeService, this.governanceService, this.messageSigningService, this.applicationService)
    this.backupService = new BackupService(knex, walletDAO, addressDAO, this.walletCredentialsService, this.walletService, preferences)
    await this.backupService.cleanupExportStagingFiles()
    this.paymentRequestService = new PaymentRequestService(paymentRequestDAO, this.walletService.lockAddressUtxos)
    this.bip70Service = new Bip70Service(walletDAO, this.walletService)
    this.qrScanService = new QrScanService()
    this.exploreDirectoryService = new ExploreDirectoryService()
    const giftCardDAO = new GiftCardDAO(knex)
    this.giftCardService = new GiftCardService(walletDAO, giftCardDAO, preferences, this.walletService)
    this.assetLockService = new AssetLockService(walletDAO, new AssetLockDAO(knex), this.coreLockService, this.platformWorkerService)
    this.shieldedService = new ShieldedService(walletDAO, identityDAO, shieldedNoteDAO, shieldedPoolDAO, shieldedAddressDAO, this.platformWorkerService, this.assetLockService, this.platformHistoryService, preferences)
    this.platformAddressService = new PlatformAddressService(walletDAO, platformAddressDAO, this.platformWorkerService)
    this.feeService = new FeeService(walletDAO, addressDAO, this.platformAddressService, this.platformWorkerService, this.shieldedService, coreTransactionService, providers, preferences)
    this.identityRegistrationService = new IdentityRegistrationService(walletDAO, identityDAO, this.assetLockService, this.platformWorkerService, this.coreLockService, this.feeService)
    this.platformTransferService = new PlatformTransferService(walletDAO, identityDAO, this.masternodeService, masternodeIdentityDAO, this.assetLockService, this.platformWorkerService, this.shieldedService, this.platformAddressService, this.feeService, preferences)
    this.walletService.setMasternodeRewardsDeps(this.masternodeService, masternodeWithdrawalDAO, this.platformTransferService, this.feeService)
    this.walletDAO = walletDAO
    this.addressDAO = addressDAO
    this.identityDAO = identityDAO

    this.initHandlers()

    const discovery = this.coreDiscoveryService
    const masternodeService = this.masternodeService
    const governanceService = this.governanceService
    const walletService = this.walletService
    const walletSyncService = this.walletSyncService
    const applicationService = this.applicationService
    // A drain outlives the 3s activity debounce that triggers it, and every
    // overlapping one would re-read the same parents from DAPI.
    let resolvingPrevOuts = false
    // rpc mode reads whole transactions from the indexer, which already carries
    // what every input spends, and never displays the local rows this fills in.
    const resolvePrevOuts = (walletId: string): void => {
      if (applicationService.preferences.general.connectionType !== 'p2p' || resolvingPrevOuts) return
      resolvingPrevOuts = true
      prevOuts.resolveBacklog(walletId)
        .catch(err => prevout.error('input resolution failed:', err))
        .finally(() => { resolvingPrevOuts = false })
    }
    const discoverSelected = async (): Promise<void> => {
      const selected = await walletDAO.getSelectedWallet()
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
      await walletService.fetchContactRequestsAndDiscover(selected.walletId)
      resolvePrevOuts(selected.walletId)
      masternodeService.discover(selected.walletId).catch(err =>
        discoveryLog.error('masternode discovery failed:', err))
      governanceService.refresh(selected.walletId).catch(err =>
        discoveryLog.error('governance refresh failed:', err))
      governanceService.pollMyProposals(selected.walletId).catch(err =>
        discoveryLog.error('proposal polling failed:', err))
    }
    this.walletSyncService.onWalletActivity = (walletId) => {
      discovery.discoverCoreAddresses(walletId).catch(err =>
        discoveryLog.error('post-sync address discovery failed:', err))
      resolvePrevOuts(walletId)
    }
    // A p2p list arrives on its own schedule, with the block that changed a node, so it is matched at once.
    const rediscoverMasternodes = (network: Network): void => {
      walletDAO.getSelectedWallet()
        .then(selected => selected?.network === network ? masternodeService.rediscover(selected.walletId) : undefined)
        .catch(err => discoveryLog.error('masternode discovery failed:', err))
    }
    this.walletSyncService.onMasternodeList = rediscoverMasternodes
    this.walletSyncService.onListedMasternodes = rediscoverMasternodes
    // The scan is stopped until this answers, so it must not join a discovery
    // run that started before the block that exhausted the gap was persisted.
    const rediscoverAfterGap = async (walletId: string): Promise<void> => {
      try {
        await discovery.rediscoverCoreAddresses(walletId)
        await masternodeService.rediscover(walletId)
      } catch (err) {
        discoveryLog.error('gap-exhausted discovery failed:', err)
      }
    }
    this.walletSyncService.onGapExhausted = gap => {
      void rediscoverAfterGap(gap.walletId)
    }
    discoverSelected().catch(err => discoveryLog.error('startup address discovery failed:', err))
    setInterval(() => {
      discoverSelected().catch(err => discoveryLog.error('periodic address discovery failed:', err))
    }, DISCOVERY_INTERVAL_MS).unref()

    const shieldedService = this.shieldedService
    const fetchShieldedNotes = async (): Promise<void> => {
      const selected = await walletDAO.getSelectedWallet()
      if (selected != null) {
        await shieldedService.prefetchNotes(selected.walletId, selected.network)
      }
    }
    fetchShieldedNotes().catch(err => shielded.error('startup note fetch failed:', err))
    setInterval(() => {
      fetchShieldedNotes().catch(err => shielded.error('periodic note fetch failed:', err))
    }, SHIELDED_NOTES_CHECK_INTERVAL_MS).unref()

    // Refreshed here so a stalled explorer cannot hold up a read that shows L1.
    const platformHistoryService = this.platformHistoryService
    const refreshPlatformHistory = async (): Promise<void> => {
      const selected = await walletDAO.getSelectedWallet()
      if (selected != null) {
        await platformHistoryService.refresh(selected.walletId)
      }
    }
    refreshPlatformHistory().catch(err => platformLog.error('startup platform history refresh failed:', err))
    setInterval(() => {
      refreshPlatformHistory().catch(err => platformLog.error('periodic platform history refresh failed:', err))
    }, PLATFORM_HISTORY_REFRESH_INTERVAL_MS).unref()

    // The worker reports the broadcast, not which wallet sent: the selected one
    // is the only wallet the periodic refresh covers either.
    const refreshAfterBroadcast = async (): Promise<void> => {
      const selected = await walletDAO.getSelectedWallet()
      if (selected != null) {
        platformHistoryService.refreshAfterSend(selected.walletId)
      }
    }
    // A shielded transition says nothing to the addresses it touched beyond the
    // surplus it sent back. What it moved is in the notes a sync just decrypted.
    const shieldedHistoryService = this.platformHistoryService
    this.shieldedService.onNotesSynced(walletId => {
      shieldedHistoryService.readShieldedSides(walletId).catch(err =>
        platformLog.error('reading the shielded side of the history failed:', err))
    })

    this.platformWorkerService.onTransitionBroadcast(() => {
      refreshAfterBroadcast().catch(err => platformLog.error('platform history refresh after a broadcast failed:', err))
    })

    this.applicationService.markReady()
  }

  async shutdown(): Promise<void> {
    this.securityService?.shutdown()
    await this.exploreDirectoryService?.shutdown()
    await this.walletSyncService?.shutdown()
    await this.platformWorkerService?.shutdown()
  }
}
