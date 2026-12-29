import { CreateWalletHandler } from '../api/wallet/createWallet'
import { GetWalletAddressesHandler } from '../api/wallet/getAddresses'
import { GetReceiveAddressHandler } from '../api/wallet/getReceiveAddress'
import { GetStatusHandler } from '../api/getStatus'
import { GetAllWalletsHandler } from '../api/wallet/getAllWallets'
import { GetTransactionsHandler } from '../api/wallet/getTransactions'
import { GetIdentitiesHandler } from '../api/wallet/getIdentities'
import { GetMasternodesHandler } from '../api/masternodes/getMasternodes'
import { GetMasternodeStatsHandler } from '../api/masternodes/getMasternodeStats'
import { GetMasternodeHistoryHandler } from '../api/masternodes/getMasternodeHistory'
import { GetMasternodeCollateralsHandler } from '../api/masternodes/getMasternodeCollaterals'
import { GetImportedMasternodeKeysHandler } from '../api/masternodes/getImportedMasternodeKeys'
import { GetUnmatchedImportedMasternodeKeysHandler } from '../api/masternodes/getUnmatchedImportedMasternodeKeys'
import { CheckMasternodeKeyHandler } from '../api/masternodes/checkMasternodeKey'
import { ImportMasternodeKeyHandler } from '../api/masternodes/importMasternodeKey'
import { RemoveMasternodeKeyHandler } from '../api/masternodes/removeMasternodeKey'
import { SignAndBroadcastMasternodeRegistrationHandler } from '../api/masternodes/signAndBroadcastMasternodeRegistration'
import { PreviewMasternodeRegistrationHandler } from '../api/masternodes/previewMasternodeRegistration'
import { PreviewSharedMasternodeRegistrationHandler } from '../api/masternodes/previewSharedMasternodeRegistration'
import { SignSharedMasternodeRegistrationConsentHandler } from '../api/masternodes/signSharedMasternodeRegistrationConsent'
import { GetMasternodeIdentitiesHandler } from '../api/masternodes/getMasternodeIdentities'
import { UpdateMasternodeRegistrarHandler } from '../api/masternodes/updateMasternodeRegistrar'
import { UpdateMasternodeServiceHandler } from '../api/masternodes/updateMasternodeService'
import { RevokeMasternodeHandler } from '../api/masternodes/revokeMasternode'
import { DissolveSharedMasternodeHandler } from '../api/masternodes/dissolveSharedMasternode'
import { GetGovernanceProposalsHandler } from '../api/governance/getGovernanceProposals'
import { GetContestedResourcesHandler } from '../api/governance/getContestedResources'
import { VoteContestedResourceHandler } from '../api/governance/voteContestedResource'
import { GetProposalTallyHandler } from '../api/governance/getProposalTally'
import { VoteProposalHandler } from '../api/governance/voteProposal'
import { RefreshGovernanceHandler } from '../api/governance/refreshGovernance'
import { GetUsernamesHandler } from '../api/wallet/getUsernames'
import { RefreshDashPayHandler } from '../api/wallet/refreshDashPay'
import { RegisterUsernameHandler } from '../api/wallet/registerUsername'
import { DeleteUsernameHandler } from '../api/wallet/deleteUsername'
import { TombstoneUsernameHandler } from '../api/wallet/tombstoneUsername'
import { SetUsernamePriceHandler } from '../api/wallet/setUsernamePrice'
import { DelistUsernameHandler } from '../api/wallet/delistUsername'
import { TransferUsernameHandler } from '../api/wallet/transferUsername'
import { BuyUsernameHandler } from '../api/wallet/buyUsername'
import { UpdateIdentityKeysHandler } from '../api/wallet/updateIdentityKeys'
import { GetIdentityPrivateKeysHandler } from '../api/wallet/getIdentityPrivateKeys'
import { SearchUsernamesHandler } from '../api/wallet/searchUsernames'
import { GetUsernamesForSaleHandler } from '../api/wallet/getUsernamesForSale'
import { GetDashPayContactsHandler } from '../api/wallet/getDashPayContacts'
import { SendDashPayContactRequestHandler } from '../api/wallet/sendDashPayContactRequest'
import { SendDashPayPaymentHandler } from '../api/wallet/sendDashPayPayment'
import { GetDashPayPaymentsHandler } from '../api/wallet/getDashPayPayments'
import {GetIdentityBalance} from "../api/wallet/getIdentityBalance";
import {GetIdentityNonce} from "../api/wallet/getIdentityNonce";
import {GetPlatformAddressesHandler} from "../api/wallet/getPlatformAddresses";
import {AddPlatformAddressHandler} from "../api/wallet/addPlatformAddress";
import {AddWalletAddressHandler} from "../api/wallet/addWalletAddress";
import {GetTransactionByHashHandler} from "../api/wallet/getTransactionByHash";
import {GetBalance} from "../api/wallet/getBalance";
import {DeleteWalletHandler} from "../api/wallet/deleteWallet";
import {GetWalletBalance} from "../api/wallet/getWalletBalance";
import {SetAddressLabel} from "../api/wallet/setAddressLabel";
import {SetWalletLabel} from "../api/wallet/setWalletLabel";
import {SendTransactionHandler} from "../api/wallet/sendTransaction";
import {SignTransactionHandler} from "../api/wallet/signTransaction";
import {GetTxLockStatusHandler} from "../api/wallet/getTxLockStatus";
import {EstimateFeeHandler} from "../api/wallet/estimateFee";
import {PreviewTransactionHandler} from "../api/wallet/previewTransaction";
import {SendPlatformTransferHandler} from "../api/wallet/sendPlatformTransfer";
import {TopUpIdentityFromAddressesHandler} from "../api/wallet/topUpIdentityFromAddresses";
import {WithdrawPlatformCreditsHandler} from "../api/wallet/withdrawPlatformCredits";
import {SendIdentityCreditsHandler} from "../api/wallet/sendIdentityCredits";
import {TransferIdentityCreditsHandler} from "../api/wallet/transferIdentityCredits";
import {WithdrawIdentityCreditsHandler} from "../api/wallet/withdrawIdentityCredits";
import {CreateIdentityFromAddressesHandler} from "../api/wallet/createIdentityFromAddresses";
import {StartAssetLockFundingHandler} from "../api/wallet/startAssetLockFunding";
import {GetAssetLockFundingStateHandler} from "../api/wallet/getAssetLockFundingState";
import {ResumeAssetLockFundingHandler} from "../api/wallet/resumeAssetLockFunding";
import {DismissAssetLockFundingHandler} from '../api/wallet/dismissAssetLockFunding'
import {ShieldToPoolHandler} from "../api/wallet/shieldToPool";
import {SelectWallet} from "../api/wallet/selectWallet";
import {VerifyWalletPasswordHandler} from "../api/wallet/verifyWalletPassword";
import {ExportMnemonicHandler} from "../api/wallet/exportMnemonic";
import {ExportKeyByAddressHandler} from '../api/wallet/exportKeyByAddress'
import {VerifyWalletMnemonicHandler} from "../api/wallet/verifyWalletMnemonic";
import {ResetWalletPasswordHandler} from "../api/wallet/resetWalletPassword";
import {SetLanguageHandler} from "../api/setLanguage";
import {SetLogLevelHandler} from "../api/setLogLevel";
import {GetPreferencesHandler} from "../api/getPreferences";
import {ResetPreferencesHandler} from "../api/resetPreferences";
import {GetCollectMetricsHandler} from '../api/getCollectMetrics'
import {SetCollectMetricsHandler} from '../api/setCollectMetrics'
import {GetConnectedPeersHandler} from "../api/getConnectedPeers";
import {GetGeoInfoHandler} from '../api/getGeoInfo'
import {SetPeerModeHandler} from "../api/setPeerMode";
import {PushStaticPeerHandler} from "../api/pushStaticPeer";
import {RemoveStaticPeerHandler} from "../api/removeStaticPeer";
import {GetStaticPeersHandler} from "../api/getStaticPeers";
import {SetBannedPeersHandler} from "../api/setBannedPeers";
import {GetBannedPeersHandler} from "../api/getBannedPeers";
import {SetDnsSeedsHandler} from "../api/setDnsSeeds";
import {GetDnsSeedsHandler} from "../api/getDnsSeeds";
import {SetDynamicPeersHandler} from "../api/setDynamicPeers";
import {GetDynamicPeersHandler} from "../api/getDynamicPeers";
import {SetDapiModeHandler} from "../api/setDapiMode";
import {SetDapiUrlsHandler} from "../api/setDapiUrls";
import {GetDapiUrlsHandler} from "../api/getDapiUrls";
import {GetActiveDapiUrlsHandler} from "../api/getActiveDapiUrls";
import {SetFiatCurrencyHandler} from "../api/setFiatCurrency";
import {SetPlatformFeeMultiplierHandler} from "../api/setPlatformFeeMultiplier";
import {SetCoreFeeMultiplierHandler} from "../api/setCoreFeeMultiplier";
import {SetConnectionTypeHandler} from "../api/setConnectionType";
import {GetShieldedStatusHandler} from '../api/shielded/getShieldedStatus'
import {GetShieldedPoolInfoHandler} from '../api/shielded/getShieldedPoolInfo'
import {GetShieldedNotesInfoHandler} from '../api/shielded/getShieldedNotesInfo'
import {StartShieldedSyncHandler} from '../api/shielded/startShieldedSync'
import {GetShieldedSyncStateHandler} from '../api/shielded/getShieldedSyncState'
import {RefreshShieldedSpentNotesHandler} from '../api/shielded/refreshShieldedSpentNotes'
import {StartShieldedTransferHandler} from '../api/shielded/startShieldedTransfer'
import {StartShieldedUnshieldHandler} from '../api/shielded/startShieldedUnshield'
import {StartShieldedWithdrawalHandler} from '../api/shielded/startShieldedWithdrawal'
import {StartShieldedIdentityCreateHandler} from '../api/shielded/startShieldedIdentityCreate'
import {GetShieldedSpendStateHandler} from '../api/shielded/getShieldedSpendState'
import {GetShieldedAddressHandler} from '../api/shielded/getShieldedAddress'
import {GetShieldedAddressesHandler} from '../api/shielded/getShieldedAddresses'
import {AddShieldedAddressHandler} from '../api/shielded/addShieldedAddress'
import {GetExchangeRatesHandler} from '../api/getExchangeRates'
import {CreatePaymentRequestHandler} from '../api/paymentRequests/createPaymentRequest'
import {GetPaymentRequestsHandler} from '../api/paymentRequests/getPaymentRequests'
import {DeletePaymentRequestHandler} from '../api/paymentRequests/deletePaymentRequest'
import {GetContactsHandler} from '../api/contacts/getContacts'
import {AddContactHandler} from '../api/contacts/addContact'
import {DeleteContactHandler} from '../api/contacts/deleteContact'
import {StartWalletSyncHandler} from '../api/walletSync/startWalletSync'
import {StopWalletSyncHandler} from '../api/walletSync/stopWalletSync'
import {ResetWalletSyncHandler} from '../api/walletSync/resetWalletSync'
import {GetUtxosHandler} from '../api/wallet/getUtxos'
import {SetUtxoLockedHandler} from '../api/wallet/setUtxoLocked'
import {HasSyncProgressHandler} from '../api/walletSync/hasSyncProgress'
import {BroadcastTransactionHandler} from '../api/walletSync/broadcastTransaction'
import {ListLogFiles} from '../api/logs/listLogFiles'
import {GetLogFileHandler} from '../api/logs/getLogFile'
import {ShowLogFileInFolderHandler} from '../api/logs/showLogFileInFolder'
import {registerHandler} from '../utils/ipcHandler'
import type {Services} from './services'

export function registerWalletIpc(services: Services, beginWalletSession: () => boolean): void {
    registerHandler('createWallet', new CreateWalletHandler(
      services.walletService, services.shieldedService, services.coreDiscovery,
      services.walletSyncService, services.platformWorkerService,
    ).handle)
    registerHandler('deleteWallet', new DeleteWalletHandler(
      services.walletService, services.masternodeService, services.walletSyncService,
    ).handle)
    registerHandler('getAllWallets', new GetAllWalletsHandler(services.walletService).handle)
    registerHandler('selectWallet', new SelectWallet(
      services.walletService,
      services.coreDiscovery,
      services.masternodeDiscovery,
      services.walletSyncService,
      beginWalletSession,
    ).handle)
    registerHandler('getWalletBalance', new GetWalletBalance(
      services.walletService, services.identityService, services.coreDiscovery, services.applicationService.preferences,
    ).handle)
    registerHandler('getAddresses', new GetWalletAddressesHandler(services.walletService).handle)
    registerHandler('addWalletAddress', new AddWalletAddressHandler(services.walletService, services.walletSyncService).handle)
    registerHandler('getReceiveAddress', new GetReceiveAddressHandler(services.walletService).handle)
    registerHandler('getStatus', new GetStatusHandler(services.walletService, services.applicationService, services.walletSyncService).handle)
    registerHandler('getTransactions', new GetTransactionsHandler(
      services.walletService, services.platformHistoryService, services.shieldedService,
      services.coreDiscovery, services.applicationService.preferences,
    ).handle)
    registerHandler('getBalance', new GetBalance(services.walletService).handle)
    registerHandler("getTransactionByHash", new GetTransactionByHashHandler(services.walletService).handle)
    registerHandler('getIdentities', new GetIdentitiesHandler(services.identityService).handle)
    registerHandler('getMasternodes', new GetMasternodesHandler(services.masternodeService).handle)
    registerHandler('getMasternodeStats', new GetMasternodeStatsHandler(services.masternodeService).handle)
    registerHandler('getMasternodeHistory', new GetMasternodeHistoryHandler(services.masternodeService, services.masternodeDiscovery).handle)
    registerHandler('getMasternodeCollaterals', new GetMasternodeCollateralsHandler(services.masternodeService).handle)
    registerHandler('getImportedMasternodeKeys', new GetImportedMasternodeKeysHandler(services.masternodeService).handle)
    registerHandler('getUnmatchedImportedMasternodeKeys', new GetUnmatchedImportedMasternodeKeysHandler(services.masternodeService, services.masternodeDiscovery).handle)
    registerHandler('checkMasternodeKey', new CheckMasternodeKeyHandler(services.masternodeService, services.walletService).handle)
    registerHandler('importMasternodeKey', new ImportMasternodeKeyHandler(services.masternodeService, services.walletService, services.masternodeDiscovery).handle)
    registerHandler('removeMasternodeKey', new RemoveMasternodeKeyHandler(services.masternodeService, services.masternodeDiscovery).handle)
    registerHandler('previewMasternodeRegistration', new PreviewMasternodeRegistrationHandler(
      services.masternodeService, services.walletService, services.masternodeDiscovery,
    ).handle)
    registerHandler('signAndBroadcastMasternodeRegistration', new SignAndBroadcastMasternodeRegistrationHandler(
      services.masternodeService, services.walletService, services.walletSyncService, services.masternodeDiscovery,
    ).handle)
    registerHandler('previewSharedMasternodeRegistration', new PreviewSharedMasternodeRegistrationHandler(services.masternodeService).handle)
    registerHandler('signSharedMasternodeRegistrationConsent', new SignSharedMasternodeRegistrationConsentHandler(
      services.masternodeService, services.walletService,
    ).handle)
    registerHandler('getMasternodeIdentities', new GetMasternodeIdentitiesHandler(services.identityService).handle)
    registerHandler('updateMasternodeRegistrar', new UpdateMasternodeRegistrarHandler(
      services.masternodeService, services.walletService, services.walletSyncService, services.masternodeDiscovery,
    ).handle)
    registerHandler('updateMasternodeService', new UpdateMasternodeServiceHandler(
      services.masternodeService, services.walletService, services.walletSyncService, services.masternodeDiscovery,
    ).handle)
    registerHandler('revokeMasternode', new RevokeMasternodeHandler(
      services.masternodeService, services.walletService, services.walletSyncService, services.masternodeDiscovery,
    ).handle)
    registerHandler('dissolveSharedMasternode', new DissolveSharedMasternodeHandler(
      services.masternodeService, services.walletService, services.walletSyncService, services.masternodeDiscovery,
    ).handle)
    registerHandler('getGovernanceProposals', new GetGovernanceProposalsHandler(services.walletService, services.providers).handle)
    registerHandler('getProposalTally', new GetProposalTallyHandler(services.walletService, services.providers).handle)
    registerHandler('voteProposal', new VoteProposalHandler(
      services.governanceService, services.masternodeService, services.walletService, services.walletSyncService,
    ).handle)
    registerHandler('refreshGovernance', new RefreshGovernanceHandler(services.walletService, services.providers).handle)
    registerHandler('getContestedResources', new GetContestedResourcesHandler(services.contestedResourceService).handle)
    registerHandler('voteContestedResource', new VoteContestedResourceHandler(
      services.contestedResourceService, services.masternodeService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('getUsernames', new GetUsernamesHandler(services.identityService).handle)
    registerHandler('refreshDashPay', new RefreshDashPayHandler(
      services.identityService, services.coreDiscovery,
    ).handle)
    registerHandler('registerUsername', new RegisterUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('deleteUsername', new DeleteUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('tombstoneUsername', new TombstoneUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('setUsernamePrice', new SetUsernamePriceHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('delistUsername', new DelistUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('transferUsername', new TransferUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('buyUsername', new BuyUsernameHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('updateIdentityKeys', new UpdateIdentityKeysHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('getIdentityPrivateKeys', new GetIdentityPrivateKeysHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('searchUsernames', new SearchUsernamesHandler(services.identityService).handle)
    registerHandler('getUsernamesForSale', new GetUsernamesForSaleHandler(services.identityService).handle)
    registerHandler('getDashPayContacts', new GetDashPayContactsHandler(services.identityService).handle)
    registerHandler('sendDashPayContactRequest', new SendDashPayContactRequestHandler(
      services.identityService, services.walletService, services.platformWorkerService,
    ).handle)
    registerHandler('sendDashPayPayment', new SendDashPayPaymentHandler(
      services.walletService, services.identityService, services.coreDiscoveryService, services.walletSyncService,
    ).handle)
    registerHandler('getDashPayPayments', new GetDashPayPaymentsHandler(
      services.walletService, services.coreDiscovery, services.coreDiscoveryService, services.applicationService.preferences,
    ).handle)
    registerHandler('getIdentityBalance', new GetIdentityBalance(services.identityService).handle)
    registerHandler('getIdentityNonce', new GetIdentityNonce(services.identityService).handle)
    registerHandler('getPlatformAddresses', new GetPlatformAddressesHandler(services.platformAddressService).handle)
    registerHandler('addPlatformAddress', new AddPlatformAddressHandler(services.platformAddressService).handle)
    registerHandler('setAddressLabel', new SetAddressLabel(services.walletService).handle)
    registerHandler('setWalletLabel', new SetWalletLabel(services.walletService).handle)
    registerHandler('sendTransaction', new SendTransactionHandler(
      services.walletService, services.walletSyncService,
    ).handle)
    registerHandler('signTransaction', new SignTransactionHandler(services.walletService).handle)
    registerHandler('getTxLockStatus', new GetTxLockStatusHandler(services.coreLockService, services.walletSyncService).handle)
    registerHandler('estimateFee', new EstimateFeeHandler(
      services.feeService, services.walletService, services.shieldedService, services.platformAddressService,
    ).handle)
    registerHandler('previewTransaction', new PreviewTransactionHandler(
      services.feeService, services.walletService, services.shieldedService, services.platformAddressService,
    ).handle)
    registerHandler('sendPlatformTransfer', new SendPlatformTransferHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService, services.platformAddressService,
    ).handle)
    registerHandler('topUpIdentityFromAddresses', new TopUpIdentityFromAddressesHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService, services.platformAddressService,
    ).handle)
    registerHandler('withdrawPlatformCredits', new WithdrawPlatformCreditsHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService, services.platformAddressService,
    ).handle)
    registerHandler('sendIdentityCredits', new SendIdentityCreditsHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService,
    ).handle)
    registerHandler('transferIdentityCredits', new TransferIdentityCreditsHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService,
    ).handle)
    registerHandler('withdrawIdentityCredits', new WithdrawIdentityCreditsHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService, services.masternodeService,
    ).handle)
    registerHandler('createIdentityFromAddresses', new CreateIdentityFromAddressesHandler(
      services.platformTransferService, services.walletService, services.platformWorkerService, services.feeService, services.platformAddressService,
    ).handle)
    registerHandler('startAssetLockFunding', new StartAssetLockFundingHandler(services.assetLockFunding).handle)
    registerHandler('getAssetLockFundingState', new GetAssetLockFundingStateHandler(services.assetLockFunding).handle)
    registerHandler('resumeAssetLockFunding', new ResumeAssetLockFundingHandler(services.assetLockFunding).handle)
    registerHandler('dismissAssetLockFunding', new DismissAssetLockFundingHandler(services.assetLockFunding).handle)
    registerHandler('shieldToPool', new ShieldToPoolHandler(
      services.walletService, services.platformTransferService, services.platformWorkerService,
      services.shieldedService, services.platformHistoryService, services.feeService, services.platformAddressService,
    ).handle)
    registerHandler('verifyWalletPassword', new VerifyWalletPasswordHandler(services.walletCredentialsService).handle)
    registerHandler('exportMnemonic', new ExportMnemonicHandler(services.walletCredentialsService).handle)
    registerHandler('exportKeyByAddress', new ExportKeyByAddressHandler(services.walletCredentialsService).handle)
    registerHandler('verifyWalletMnemonic', new VerifyWalletMnemonicHandler(services.walletCredentialsService).handle)
    registerHandler('resetWalletPassword', new ResetWalletPasswordHandler(services.walletCredentialsService).handle)
    registerHandler('getPreferences', new GetPreferencesHandler(services.applicationService).handle)
    registerHandler('setLanguage', new SetLanguageHandler(services.applicationService).handle)
    registerHandler('setLogLevel', new SetLogLevelHandler(services.applicationService, services.walletSyncService, services.platformWorkerService).handle)
    registerHandler('setFiatCurrency', new SetFiatCurrencyHandler(services.applicationService).handle)
    registerHandler('setPlatformFeeMultiplier', new SetPlatformFeeMultiplierHandler(services.applicationService).handle)
    registerHandler('setCoreFeeMultiplier', new SetCoreFeeMultiplierHandler(services.applicationService).handle)
    registerHandler('getCollectMetrics', new GetCollectMetricsHandler(services.applicationService).handle)
    registerHandler('setCollectMetrics', new SetCollectMetricsHandler(services.applicationService).handle)
    registerHandler('setConnectionType', new SetConnectionTypeHandler(services.applicationService, services.walletService, services.coreDiscovery, services.masternodeDiscovery, services.walletSyncService).handle)
    registerHandler('getConnectedPeers', new GetConnectedPeersHandler(services.walletSyncService, services.geoIPService).handle)
    registerHandler('getGeoInfo', new GetGeoInfoHandler(services.geoIPService).handle)
    registerHandler('setPeerMode', new SetPeerModeHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('pushStaticPeer', new PushStaticPeerHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('removeStaticPeer', new RemoveStaticPeerHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('getStaticPeers', new GetStaticPeersHandler(services.applicationService).handle)
    registerHandler('setBannedPeers', new SetBannedPeersHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('getBannedPeers', new GetBannedPeersHandler(services.applicationService).handle)
    registerHandler('setDnsSeeds', new SetDnsSeedsHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('getDnsSeeds', new GetDnsSeedsHandler(services.applicationService).handle)
    registerHandler('setDynamicPeers', new SetDynamicPeersHandler(services.applicationService, services.walletSyncService).handle)
    registerHandler('getDynamicPeers', new GetDynamicPeersHandler(services.applicationService).handle)
    registerHandler('setDapiMode', new SetDapiModeHandler(services.applicationService, services.platformWorkerService).handle)
    registerHandler('setDapiUrls', new SetDapiUrlsHandler(services.applicationService, services.platformWorkerService).handle)
    registerHandler('getDapiUrls', new GetDapiUrlsHandler(services.applicationService).handle)
    registerHandler('getActiveDapiUrls', new GetActiveDapiUrlsHandler(services.platformWorkerService, services.geoIPService).handle)
    registerHandler('resetPreferences', new ResetPreferencesHandler(services.applicationService).handle)
    registerHandler('startWalletSync', new StartWalletSyncHandler(
      services.identityService, services.coreDiscovery, services.walletSyncService,
    ).handle)
    registerHandler('stopWalletSync', new StopWalletSyncHandler(services.walletSyncService).handle)
    registerHandler('resetWalletSync', new ResetWalletSyncHandler(services.walletSyncService).handle)
    registerHandler('getUtxos', new GetUtxosHandler(services.walletService).handle)
    registerHandler('setUtxoLocked', new SetUtxoLockedHandler(services.walletService).handle)
    registerHandler('hasSyncProgress', new HasSyncProgressHandler(services.walletSyncService).handle)
    registerHandler('broadcastTransaction', new BroadcastTransactionHandler(services.walletSyncService).handle)
    registerHandler('getExchangeRates', new GetExchangeRatesHandler(services.ratesService).handle)
    registerHandler('getContacts', new GetContactsHandler(services.contactService).handle)
    registerHandler('addContact', new AddContactHandler(services.contactService).handle)
    registerHandler('deleteContact', new DeleteContactHandler(services.contactService).handle)
    registerHandler('createPaymentRequest', new CreatePaymentRequestHandler(
      services.paymentRequestService, services.walletService,
    ).handle)
    registerHandler('getPaymentRequests', new GetPaymentRequestsHandler(services.paymentRequestService).handle)
    registerHandler('deletePaymentRequest', new DeletePaymentRequestHandler(services.paymentRequestService).handle)
    registerHandler('getShieldedStatus', new GetShieldedStatusHandler(services.shieldedService).handle)
    registerHandler('getShieldedPoolInfo', new GetShieldedPoolInfoHandler(services.shieldedService).handle)
    registerHandler('getShieldedNotesInfo', new GetShieldedNotesInfoHandler(services.shieldedService).handle)
    registerHandler('startShieldedSync', new StartShieldedSyncHandler(services.shieldedService).handle)
    registerHandler('getShieldedSyncState', new GetShieldedSyncStateHandler(services.shieldedService).handle)
    registerHandler('refreshShieldedSpentNotes', new RefreshShieldedSpentNotesHandler(services.shieldedService).handle)
    registerHandler('startShieldedTransfer', new StartShieldedTransferHandler(services.shieldedSpend).handle)
    registerHandler('startShieldedUnshield', new StartShieldedUnshieldHandler(services.shieldedSpend).handle)
    registerHandler('startShieldedWithdrawal', new StartShieldedWithdrawalHandler(services.shieldedSpend).handle)
    registerHandler('startShieldedIdentityCreate', new StartShieldedIdentityCreateHandler(services.shieldedSpend).handle)
    registerHandler('getShieldedSpendState', new GetShieldedSpendStateHandler(services.shieldedSpend).handle)
    registerHandler('getShieldedAddress', new GetShieldedAddressHandler(services.shieldedService).handle)
    registerHandler('getShieldedAddresses', new GetShieldedAddressesHandler(services.shieldedService).handle)
    registerHandler('addShieldedAddress', new AddShieldedAddressHandler(services.shieldedService).handle)
    registerHandler('listLogFiles', new ListLogFiles(services.logService).handle)
    registerHandler('getLogFile', new GetLogFileHandler(services.logService).handle)
    registerHandler('showLogFileInFolder', new ShowLogFileInFolderHandler(services.logService).handle)
}
