# API handlers

Inventory and audit of every wallet IPC handler registered in
`src/main/src/bootstrap/ipc.ts`. Every channel below was checked.

- `moved` — input-data validation was moved from the service into this handler
  (or the service was changed to receive already-validated values).
- `already` — the handler already validated its input before this pass.
- `kept` — the listed checks are authentication, wallet/chain state, business
  invariants or protocol integrity and stay in the service.
- `checked` — no input-data validation existed to move (no inputs, or only
  state/business checks). Known gaps are noted in the notes column.

Total: 139 handlers.

| # | Channel | Handler | Arguments | Status | Notes |
|---:|---|---|---|---|---|
| | **api/wallet** | | | | |
| 1 | `createWallet` | `CreateWalletHandler` | `seedphrase: string, network: Network, password: string` | moved | seedphrase word count (12/15/18/21/24) and network enum; handler orchestrates core discovery, lock listener, seed-scoped identity scan and shielded addresses |
| 2 | `deleteWallet` | `DeleteWalletHandler` | `walletId: string` | moved | wallet sync cleanup and survivor lock listener moved to handler; DAO deletion stays |
| 3 | `getAllWallets` | `GetAllWalletsHandler` | `` | checked | no inputs |
| 4 | `selectWallet` | `SelectWallet` | `walletId: string` | moved | lock listener start moved to handler; DAO selection stays |
| 5 | `getWalletBalance` | `GetWalletBalance` | `walletId: string` | checked | no input validation |
| 6 | `getAddresses` | `GetWalletAddressesHandler` | `walletId: string` | checked | no input validation |
| 7 | `addWalletAddress` | `AddWalletAddressHandler` | `walletId: string, isChange: boolean` | checked | no input validation existed (isChange not runtime-checked) |
| 8 | `getReceiveAddress` | `GetReceiveAddressHandler` | `walletId: string` | checked | no input validation |
| 9 | `getTransactions` | `GetTransactionsHandler` | `walletId: string` | checked | no input validation |
| 10 | `getBalance` | `GetBalance` | `address: string \| string[], network: Network` | moved | network enum |
| 11 | `getTransactionByHash` | `GetTransactionByHashHandler` | `hash: string, network: Network` | moved | network enum (hash format still unchecked) |
| 12 | `getIdentities` | `GetIdentitiesHandler` | `walletId: string` | checked | no input validation |
| 13 | `getUsernames` | `GetUsernamesHandler` | `walletId: string` | checked | no input validation |
| 14 | `refreshDashPay` | `RefreshDashPayHandler` | `walletId: string` | moved | identity refresh and address rediscovery now orchestrated by handler |
| 15 | `registerUsername` | `RegisterUsernameHandler` | `walletId: string, identifier: string, label: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks, requests the transition and records the cache entry |
| 16 | `deleteUsername` | `DeleteUsernameHandler` | `walletId: string, identifier: string, label: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks, requests the transition and drops the cache entry |
| 17 | `tombstoneUsername` | `TombstoneUsernameHandler` | `walletId: string, identifier: string, label: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks, requests the transition and drops the cache entry |
| 18 | `setUsernamePrice` | `SetUsernamePriceHandler` | `walletId: string, identifier: string, label: string, price: bigint, password: string` | checked | identity ownership and password auth are state checks; handler unlocks and requests the transition |
| 19 | `delistUsername` | `DelistUsernameHandler` | `walletId: string, identifier: string, label: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks and requests the transition |
| 20 | `transferUsername` | `TransferUsernameHandler` | `walletId: string, identifier: string, label: string, recipient: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks, requests the transition and moves the cache entry |
| 21 | `buyUsername` | `BuyUsernameHandler` | `walletId: string, identifier: string, label: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks, requests the transition and records the cache entry |
| 22 | `updateIdentityKeys` | `UpdateIdentityKeysHandler` | `walletId: string, identifier: string, update: IdentityKeysUpdate, password: string` | moved | non-empty update, add/disable count limits, duplicate disable ids; handler unlocks and requests the transition |
| 23 | `getIdentityPrivateKeys` | `GetIdentityPrivateKeysHandler` | `walletId: string, identifier: string, password: string` | checked | identity ownership and password auth are state checks; handler unlocks and requests the keys |
| 24 | `searchUsernames` | `SearchUsernamesHandler` | `walletId: string, prefix: string` | checked | no input validation |
| 25 | `getUsernamesForSale` | `GetUsernamesForSaleHandler` | `walletId: string` | checked | no input validation |
| 26 | `getDashPayContacts` | `GetDashPayContactsHandler` | `walletId: string` | checked | no input validation |
| 27 | `sendDashPayContactRequest` | `SendDashPayContactRequestHandler` | `walletId: string, identifier: string, recipient: string, password: string` | moved | self-request check; handler unlocks, sends the request, records the xpub and refreshes/decrypts contact keys |
| 28 | `sendDashPayPayment` | `SendDashPayPaymentHandler` | `walletId: string, identifier: string, contactId: string, amountDuffs: bigint, password: string` | moved | minimum dust amount; recipient resolution, signing and broadcast orchestrated by handler |
| 29 | `getDashPayPayments` | `GetDashPayPaymentsHandler` | `walletId: string, identifier: string, contactId: string` | checked | no input validation |
| 30 | `getIdentityBalance` | `GetIdentityBalance` | `identityId: string` | checked | no input validation |
| 31 | `getIdentityNonce` | `GetIdentityNonce` | `identityId: string` | checked | no input validation |
| 32 | `getPlatformAddresses` | `GetPlatformAddressesHandler` | `walletId: string` | checked | no input validation |
| 33 | `addPlatformAddress` | `AddPlatformAddressHandler` | `walletId: string` | checked | derived-xpub availability is state |
| 34 | `setAddressLabel` | `SetAddressLabel` | `walletId: string, address: string, label: string` | checked | address/wallet existence is state |
| 35 | `setWalletLabel` | `SetWalletLabel` | `walletId: string, label: string \| null` | checked | wallet existence is state |
| 36 | `sendTransaction` | `SendTransactionHandler` | `walletId: string, recipients: CoreRecipient[], password: string, source?: CoreSpendSource, changeTo?: string` | moved | recipient count and dust minimum, recipient address network check, P2PKH change address; prepare, sign and broadcast orchestrated by handler |
| 37 | `signTransaction` | `SignTransactionHandler` | `walletId: string, txHex: string, inputs: SignTransactionInput[], password: string` | moved | non-empty inputs, transaction hex parse, input index bounds and duplicates; handler unlocks and passes the seed to signing |
| 38 | `getTxLockStatus` | `GetTxLockStatusHandler` | `walletId: string, txid: string` | checked | no input validation existed (txid format unchecked) |
| 39 | `estimateFee` | `EstimateFeeHandler` | `walletId: string, operation: FeeOperation, params: FeeParams` | moved | operation enum and automatic/coin-control source rules |
| 40 | `previewTransaction` | `PreviewTransactionHandler` | `walletId: string, operation: FeeOperation, params: PreviewParams` | moved | operation enum, non-empty recipients, source rules, Core dust/address/change checks, identity id required, positive shield amount |
| 41 | `sendPlatformTransfer` | `SendPlatformTransferHandler` | `walletId: string, source: PlatformSpendSource \| null, recipients: Recipient[], password: string` | moved | recipient count, unique addresses and minimum output credits; handler prepares, submits with unlocked seed and returns result |
| 42 | `topUpIdentityFromAddresses` | `TopUpIdentityFromAddressesHandler` | `walletId: string, identityId: string, source: PlatformSpendSource \| null, amountCredits: bigint, password: string` | moved | positive amount; handler prepares and submits the transition |
| 43 | `withdrawPlatformCredits` | `WithdrawPlatformCreditsHandler` | `walletId: string, source: PlatformSpendSource \| null, toCoreAddress: string, amountCredits: bigint, password: string` | moved | positive amount; handler prepares and submits the transition |
| 44 | `sendIdentityCredits` | `SendIdentityCreditsHandler` | `walletId: string, identityId: string, toAddress: string, amountCredits: bigint, password: string` | moved | recipient minimum output credits and count; handler prepares and submits the transition |
| 45 | `transferIdentityCredits` | `TransferIdentityCreditsHandler` | `walletId: string, fromIdentityId: string, toIdentityId: string, amountCredits: bigint, password: string` | moved | positive amount and distinct source/recipient identities; handler prepares and submits the transition |
| 46 | `withdrawIdentityCredits` | `WithdrawIdentityCreditsHandler` | `walletId: string, identityId: string, toCoreAddress: string, amountCredits: bigint, password: string` | moved | positive amount; handler resolves the key source under the unlocked seed, submits the transition and zeroes private keys |
| 47 | `createIdentityFromAddresses` | `CreateIdentityFromAddressesHandler` | `walletId: string, source: PlatformSpendSource \| null, amountCredits: bigint, password: string` | moved | minimum identity funding credits; handler submits with unlocked seed and records the identity after broadcast |
| 48 | `startAssetLockFunding` | `StartAssetLockFundingHandler` | `walletId: string, toPlatformAddress: string, amountDuffs: bigint, password: string, kind?: AssetLockFundingKind, source?: CoreSpendSource` | moved | positive amount, funding kind allowlist, shielded recipient required/valid, identity id required |
| 49 | `getAssetLockFundingState` | `GetAssetLockFundingStateHandler` | `walletId: string` | checked | no input validation existed |
| 50 | `resumeAssetLockFunding` | `ResumeAssetLockFundingHandler` | `walletId: string, password: string` | kept | resumable-funding presence is state; wallet/password are auth |
| 51 | `dismissAssetLockFunding` | `DismissAssetLockFundingHandler` | `walletId: string` | kept | active-funding check is state |
| 52 | `shieldToPool` | `ShieldToPoolHandler` | `walletId: string, source: PlatformSpendSource \| null, toAddress: string, amountCredits: bigint, password: string` | moved | positive amount and required valid shielded address |
| 53 | `verifyWalletPassword` | `VerifyWalletPasswordHandler` | `walletId: string, password: string` | kept | password verification is auth |
| 54 | `exportMnemonic` | `ExportMnemonicHandler` | `walletId: string, password: string` | kept | wallet/password verification is auth |
| 55 | `exportKeyByAddress` | `ExportKeyByAddressHandler` | `walletId: string, address: string, password: string` | kept | address ownership is state; password auth |
| 56 | `verifyWalletMnemonic` | `VerifyWalletMnemonicHandler` | `walletId: string, mnemonic: string` | kept | wallet existence and mnemonic match are state |
| 57 | `resetWalletPassword` | `ResetWalletPasswordHandler` | `walletId: string, mnemonic: string, newPassword: string` | kept | mnemonic match and password update are state/auth |
| 58 | `getUtxos` | `GetUtxosHandler` | `walletId: string` | checked | no input validation |
| 59 | `setUtxoLocked` | `SetUtxoLockedHandler` | `walletId: string, txid: string, vout: number, locked: boolean` | checked | no input validation existed (txid/vout/flag unchecked) |
| | **api** | | | | |
| 60 | `getStatus` | `GetStatusHandler` | `` | checked | no inputs |
| 61 | `getPreferences` | `GetPreferencesHandler` | `` | checked | no inputs |
| 62 | `setLanguage` | `SetLanguageHandler` | `language: string` | kept | value validated by the Preferences schema invariant |
| 63 | `setLogLevel` | `SetLogLevelHandler` | `logLevel: LogLevel` | kept | value validated by the Preferences schema invariant |
| 64 | `setFiatCurrency` | `SetFiatCurrencyHandler` | `currency: string` | kept | value validated by the Preferences schema invariant |
| 65 | `setPlatformFeeMultiplier` | `SetPlatformFeeMultiplierHandler` | `operation: TransitionFeeOperation, multiplier: number` | kept | operation and multiplier validated by the Preferences schema invariant |
| 66 | `setCoreFeeMultiplier` | `SetCoreFeeMultiplierHandler` | `coreFeeMultiplier: number` | kept | multiplier validated by the Preferences schema invariant |
| 67 | `getCollectMetrics` | `GetCollectMetricsHandler` | `` | checked | no inputs |
| 68 | `setCollectMetrics` | `SetCollectMetricsHandler` | `collectMetrics: boolean` | kept | value validated by the Preferences schema invariant |
| 69 | `setConnectionType` | `SetConnectionTypeHandler` | `connectionType: ConnectionType` | kept | value validated by the Preferences schema invariant |
| 70 | `getConnectedPeers` | `GetConnectedPeersHandler` | `` | checked | no inputs |
| 71 | `getGeoInfo` | `GetGeoInfoHandler` | `addresses: unknown` | already | handler already validates an array of strings |
| 72 | `setPeerMode` | `SetPeerModeHandler` | `mode: unknown` | already | handler already validates the mode enum |
| 73 | `pushStaticPeer` | `PushStaticPeerHandler` | `network: unknown, peer: unknown` | already | handler already validates network/peer syntax; reachability is state |
| 74 | `removeStaticPeer` | `RemoveStaticPeerHandler` | `network: unknown, peer: unknown` | already | handler already validates network/peer; static-mode invariant stays |
| 75 | `getStaticPeers` | `GetStaticPeersHandler` | `network: unknown` | already | handler already validates the network enum |
| 76 | `setBannedPeers` | `SetBannedPeersHandler` | `network: unknown, peers: unknown` | already | handler already validates network and ip:port entries |
| 77 | `getBannedPeers` | `GetBannedPeersHandler` | `network: unknown` | already | handler already validates the network enum |
| 78 | `setDnsSeeds` | `SetDnsSeedsHandler` | `network: unknown, seeds: unknown` | already | handler already validates network and hostnames |
| 79 | `getDnsSeeds` | `GetDnsSeedsHandler` | `network: unknown` | already | handler already validates the network enum |
| 80 | `setDynamicPeers` | `SetDynamicPeersHandler` | `network: unknown, peers: unknown` | already | handler already validates network and peer syntax |
| 81 | `getDynamicPeers` | `GetDynamicPeersHandler` | `network: unknown` | already | handler already validates the network enum |
| 82 | `setDapiMode` | `SetDapiModeHandler` | `mode: unknown` | already | handler already validates the mode enum |
| 83 | `setDapiUrls` | `SetDapiUrlsHandler` | `network: unknown, dapiUrls: unknown` | already | handler already validates network and DAPI URL formats |
| 84 | `getDapiUrls` | `GetDapiUrlsHandler` | `network: unknown` | already | handler already validates the network enum |
| 85 | `getActiveDapiUrls` | `GetActiveDapiUrlsHandler` | `network: unknown` | already | handler already validates the network enum |
| 86 | `resetPreferences` | `ResetPreferencesHandler` | `` | checked | no external inputs |
| 87 | `getExchangeRates` | `GetExchangeRatesHandler` | `` | checked | no inputs |
| | **api/masternodes** | | | | |
| 88 | `getMasternodes` | `GetMasternodesHandler` | `walletId: string` | checked | no input validation |
| 89 | `getMasternodeStats` | `GetMasternodeStatsHandler` | `walletId: string` | checked | no input validation |
| 90 | `getMasternodeHistory` | `GetMasternodeHistoryHandler` | `walletId: string, proTxHash: string` | moved | proTxHash format |
| 91 | `getMasternodeCollaterals` | `GetMasternodeCollateralsHandler` | `walletId: string` | checked | no input validation |
| 92 | `getImportedMasternodeKeys` | `GetImportedMasternodeKeysHandler` | `walletId: string` | checked | no input validation |
| 93 | `getUnmatchedImportedMasternodeKeys` | `GetUnmatchedImportedMasternodeKeysHandler` | `walletId: string` | checked | no input validation |
| 94 | `checkMasternodeKey` | `CheckMasternodeKeyHandler` | `walletId: string, role: MasternodeKeyChain, key: string` | moved | role and key format parsed in handler |
| 95 | `importMasternodeKey` | `ImportMasternodeKeyHandler` | `walletId: string, role: MasternodeKeyChain, key: string, password?: string` | moved | role/key format and password required for private keys |
| 96 | `removeMasternodeKey` | `RemoveMasternodeKeyHandler` | `walletId: string, key: ImportedMasternodeKey` | checked | no input validation existed |
| 97 | `previewMasternodeRegistration` | `PreviewMasternodeRegistrationHandler` | `walletId: string, registration: MasternodeRegistration` | moved | registration fields, collateral shape, reward range, service address/ports, platform fields, payout/owner/voting address formats, operator BLS key, funding source kind |
| 98 | `signAndBroadcastMasternodeRegistration` | `SignAndBroadcastMasternodeRegistrationHandler` | `walletId: string, unsignedHex: string, password: string` | kept | transaction rebuild/matching and ownership/key/fee checks are protocol and state validation; handler signs with unlocked seed, broadcasts, then records post-broadcast state |
| 99 | `previewSharedMasternodeRegistration` | `PreviewSharedMasternodeRegistrationHandler` | `walletId: string, txHex: string` | kept | transaction parse/share-sum/shared-kind validation is domain integrity |
| 100 | `signSharedMasternodeRegistrationConsent` | `SignSharedMasternodeRegistrationConsentHandler` | `walletId: string, txHex: string, password: string` | kept | transaction integrity and share owner key checks are domain/state; handler unlocks and delegates seed signing |
| 101 | `getMasternodeIdentities` | `GetMasternodeIdentitiesHandler` | `walletId: string` | checked | no input validation |
| 102 | `updateMasternodeRegistrar` | `UpdateMasternodeRegistrarHandler` | `walletId: string, proTxHash: string, update: MasternodeRegistrarUpdate, password: string` | moved | proTxHash and operator/voting choice validation, external key/address formats, payout address; handler signs and broadcasts |
| 103 | `updateMasternodeService` | `UpdateMasternodeServiceHandler` | `walletId: string, proTxHash: string, update: MasternodeServiceUpdate, password: string` | moved | handler checks proTxHash, service and payout address formats and coordinates signing and broadcast. Node-type rules stay in the service |
| 104 | `revokeMasternode` | `RevokeMasternodeHandler` | `walletId: string, proTxHash: string, reason: RevocationReason, password: string` | moved | proTxHash and revocation reason allowlist; handler signs and broadcasts |
| 105 | `dissolveSharedMasternode` | `DissolveSharedMasternodeHandler` | `walletId: string, proTxHash: string, password: string` | moved | proTxHash; handler prepares, signs under unlock and broadcasts |
| | **api/governance** | | | | |
| 106 | `getGovernanceProposals` | `GetGovernanceProposalsHandler` | `walletId: string` | checked | no input validation; handler resolves the wallet and calls the provider |
| 107 | `getProposalTally` | `GetProposalTallyHandler` | `walletId: string, proposalHash: string` | checked | no format validation existed (proposal hash not checked); handler resolves the wallet and orchestrates the provider reads |
| 108 | `voteProposal` | `VoteProposalHandler` | `walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string` | moved | proposal hash, outcome, non-empty unique proTxHashes; handler orchestrates seed signing and vote relay |
| 109 | `refreshGovernance` | `RefreshGovernanceHandler` | `walletId: string, proposalHash?: string` | moved | optional proposal hash format; handler resolves the wallet and calls provider.refreshGovernance |
| 110 | `getContestedResources` | `GetContestedResourcesHandler` | `walletId: string` | checked | no input validation |
| 111 | `voteContestedResource` | `VoteContestedResourceHandler` | `walletId: string, proTxHash: string, resource: ContestedResourceVoteRequest, choice: ContestedResourceVoteChoice, password: string` | moved | proTxHash format (resource/choice still unvalidated); handler derives the voting key under the unlocked seed and sends the Platform request |
| | **api/walletSync** | | | | |
| 112 | `startWalletSync` | `StartWalletSyncHandler` | `walletId: unknown` | moved | non-empty walletId check plus DashPay request discovery and sync start moved to handler |
| 113 | `stopWalletSync` | `StopWalletSyncHandler` | `` | checked | no inputs |
| 114 | `resetWalletSync` | `ResetWalletSyncHandler` | `network: 'mainnet' \| 'testnet'` | checked | no input validation existed (network enum unchecked) |
| 115 | `hasSyncProgress` | `HasSyncProgressHandler` | `walletId: string` | checked | no input validation |
| 116 | `broadcastTransaction` | `BroadcastTransactionHandler` | `txHex: string` | checked | no input validation existed (txHex unchecked) |
| | **api/contacts** | | | | |
| 117 | `getContacts` | `GetContactsHandler` | `network?: Network` | checked | no service-side validation existed (network optional unchecked) |
| 118 | `addContact` | `AddContactHandler` | `label: string, address: string, network: Network` | moved | label/address required and trimmed, network enum |
| 119 | `deleteContact` | `DeleteContactHandler` | `id: number` | checked | contact not-found is DAO state |
| | **api/paymentRequests** | | | | |
| 120 | `createPaymentRequest` | `CreatePaymentRequestHandler` | `walletId: string, address: string, amountDuffs: bigint \| null, label: string \| null, message: string \| null, lockIncoming = false` | moved | address required/trimmed, positive amount, label/message normalization, existing-UTXO lock after create |
| 121 | `getPaymentRequests` | `GetPaymentRequestsHandler` | `walletId: string` | checked | no input validation |
| 122 | `deletePaymentRequest` | `DeletePaymentRequestHandler` | `walletId: string, id: number` | checked | request not-found is DAO state |
| | **api/shielded** | | | | |
| 123 | `getShieldedStatus` | `GetShieldedStatusHandler` | `` | checked | no inputs |
| 124 | `getShieldedPoolInfo` | `GetShieldedPoolInfoHandler` | `network: Network` | checked | no input validation existed (network unchecked) |
| 125 | `getShieldedNotesInfo` | `GetShieldedNotesInfoHandler` | `walletId: string` | checked | no input validation |
| 126 | `startShieldedSync` | `StartShieldedSyncHandler` | `walletId: string, password: string` | checked | wallet/password are auth |
| 127 | `getShieldedSyncState` | `GetShieldedSyncStateHandler` | `walletId: string` | checked | no input validation |
| 128 | `refreshShieldedSpentNotes` | `RefreshShieldedSpentNotesHandler` | `walletId: string` | checked | no input validation |
| 129 | `startShieldedTransfer` | `StartShieldedTransferHandler` | `walletId: string, recipients: ShieldedRecipient[], password: string, source?: ShieldedSpendSource` | moved | recipient count and positive amounts |
| 130 | `startShieldedUnshield` | `StartShieldedUnshieldHandler` | `walletId: string, outputAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource` | moved | positive amount |
| 131 | `startShieldedWithdrawal` | `StartShieldedWithdrawalHandler` | `walletId: string, coreAddress: string, amountCredits: bigint, password: string, source?: ShieldedSpendSource` | moved | positive amount |
| 132 | `startShieldedIdentityCreate` | `StartShieldedIdentityCreateHandler` | `walletId: string, denominationCredits: bigint, password: string` | moved | positive denomination |
| 133 | `getShieldedSpendState` | `GetShieldedSpendStateHandler` | `walletId: string` | checked | no input validation |
| 134 | `getShieldedAddress` | `GetShieldedAddressHandler` | `walletId: string, password?: string` | checked | wallet/password are auth |
| 135 | `getShieldedAddresses` | `GetShieldedAddressesHandler` | `walletId: string, password?: string` | checked | wallet/password are auth |
| 136 | `addShieldedAddress` | `AddShieldedAddressHandler` | `walletId: string, password: string` | kept | wallet/password auth and sync-state guard are state |
| | **api/logs** | | | | |
| 137 | `listLogFiles` | `ListLogFiles` | `` | checked | no inputs |
| 138 | `getLogFile` | `GetLogFileHandler` | `name: string` | moved | log filename pattern/path traversal guard |
| 139 | `showLogFileInFolder` | `ShowLogFileInFolderHandler` | `name: string` | moved | log filename pattern/path traversal guard |

## Remaining validation in services

What remains in services is not request-data validation:

- Authentication: wallet existence, password decryption, signing keys.
- State/business rules: insufficient funds, identity/contact/request lookup,
  masternode ownership/list freshness, pending registrations, asset-lock state.
- Protocol/domain integrity: rebuilding a submitted registration transaction
  from the wallet’s coins, signature recovery, transaction/address ledger matching,
  service/platform fee quotes and protocol minimums that depend on live quotes.
- Preference-document schema validation in `Preferences.apply`, which protects
  the persisted file for every writer, not just IPC callers.

Known input gaps that had no validation before this pass and are deliberately
left for the next pass: `resetWalletSync` network enum, `setUtxoLocked` outpoint
shape, `broadcastTransaction` hex, `hasSyncProgress` walletId, `getTxLockStatus`
txid, `getProposalTally` proposal hash format, `removeMasternodeKey` shape,
`voteContestedResource` resource/choice shape, and `getShieldedPoolInfo` network.

## Shared processes and service responsibilities

Asset-lock handlers delegate start, state, resume and dismissal to the shared
`AssetLockFundingProcess`. Shielded spend handlers share `ShieldedSpendProcess`,
which keeps the wallet unlocked through proving and note refresh.
`ShieldToPoolHandler` gives the background refresh its own seed copy and wipes
it on completion. `ShieldedService` still owns the background sync lifecycle.

`CoreDiscoveryProcess` coordinates address scans with the watch set.
`MasternodeDiscoveryProcess` coordinates list refreshes and watches.
The balance handler combines Core funds with identity credits. Services own
authentication, fee and selection rules, protocol checks and DAO writes.
Core transaction builders and signers live in `protocol/core/transactions.ts`.
