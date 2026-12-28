# Connection modes (p2p vs rpc)

Read this before any wallet data feature.

`WalletProviderFactory.forWallet()` returns one of two `WalletProvider`
implementations based on the `connectionType` preference. It is resolved per
call, never cached on a service, because the preference changes at runtime:

- **`rpc`** (default) → `DashscanWalletProvider`: hits the Dashscan REST API
  (`DASHSCAN_BASE_URLS`). Mostly xpub-scoped and cursor-paginated —
  `/xpub/transactions`, `/xpub/utxo`, `/xpub/addresses` — and the provider walks
  every page. `/addresses/info` is the one address-batch endpoint, chunked by
  `DASHSCAN_ADDRESS_CHUNK` (100). Before an RPC balance or history read,
  `CoreDiscoveryProcess` checks the age of the last xpub scan.
  `CoreDiscoveryService` materializes usage into `addresses` when needed,
  deriving every row locally from the persisted xpub rather than trusting a
  server-supplied address string. Wire shapes live in `types/Dashscan.ts`, the
  mapping to our `Transaction` in `utils/dashscanTransactions.ts`.
- **`p2p`** → `P2PWalletProvider`: reads the local SPV store.

Write wallet features against the `WalletProvider` interface so they work in
both modes. **The source decides the address set, not the caller** — that is why
the method is `getWalletTransactions()` and takes no addresses: Dashscan
resolves the xpub server-side, P2P reads by wallet. Both de-dupe by txid, since
one tx touches several owned addresses — see `dedupeTransactions`.
`vin[].value` / `vout[].value` are **DASH decimal strings** in both providers;
duffs live in `inAmount` / `outAmount` / `transferAmount` as `bigint`.

## The lock pool is p2p only — rpc uses Dashscan

The p2p utility process owns **two pools**, and `connectionType` decides whether
they exist:

| Source | Carries | Lifetime |
|---|---|---|
| `lockPool` (relay=**true**) | broadcast, InstantSend (`isdlock`)/ChainLock (`clsig`) watching, incoming mempool txs | `p2p` only |
| `bulkPool` (relay=false) | headers, cfilters, blocks | `p2p` only |
| Dashscan REST + SSE | broadcast, the sent tx's islock, lock status, pending/UTXO, masternode list | `rpc`, no p2p process |

`startLockListen(network)` is called from `WalletBackend` at boot to warm only
the network lock pool, without a wallet id or watch addresses. Every
wallet-scoped task — `startLockListen(network, walletId)` with the watch set,
DashPay/address discovery, prevout/masternode/governance refresh, platform
history and shielded note prefetch — waits for the first authenticated wallet
selection, which starts the selected-wallet session. The `SelectWallet` handler also
calls `startLockListen` on later wallet selects. `startSync` is a no-op in
`rpc`.

- **Locally-signed transactions** go over the p2p lock pool, or to
  `POST /transaction/broadcast` in rpc. The rpc client subscribes to
  `GET /events/isdLock/:hash` **before** sending and falls back to
  `GET /transaction/:hash`'s raw `instantLock`.
- **A tx must be armed** with `watchForInstantLock` before its lock can arrive —
  in p2p only; the rpc stream is pre-subscribed.
- **Never use `coreSDK.subscribeToTransactions`** for a transaction this wallet
  broadcast; DAPI does not deliver that lock in either mode. Use
  `WalletSyncService.waitForInstantLock(txid, timeoutMs)`.
- **ChainLocks** feed the p2p waiter and `markChainlockedUpTo`; rpc reads
  `chainLocked` for display but its asset-lock proof polls DAPI.
- **Governance votes** relay over the p2p lock pool or Dashscan's
  `POST /governance/proposal/:hash/vote`; proposal reads stay on the provider.

## Locked UTXOs

A lock is an outpoint in `locked_utxos` (`TransactionDAO.setUtxoLocked`), not a
property of the address or of `transaction_outputs` — rpc-mode coins have no
local output row, and rewind/abandon rewrite the rows they do have. Both
providers read the set when they assemble UTXOs and mark matching coins
`isLocked: true`; every selection path (`selectCoins`, `maxSelectableAmount`,
`selectTransferInputs`) skips them. Unlocking one outpoint leaves every other
coin on the address alone.

A payment request can carry `lockIncoming`: while it is set, each coin on its
address is locked by outpoint. In p2p the lock pool's mempool `incomingTx` or an
applied block supplies it; in rpc `WalletSyncService` polls `/addresses/utxo`
for those addresses and locks every unspent output. Creating the request also
locks the coins already on the address through `WalletService.lockAddressUtxos`.
Deleting the request does not unlock them; spending one is an explicit
`setUtxoLocked(false)` for that outpoint.

## Incoming mempool txs (p2p lock pool)

> In rpc, Dashscan indexes the mempool and `/xpub/transactions` /
> `/addresses/utxo` carry pending rows; the wallet writes no local pending tx
> for display. Only `lockIncoming` is polled, as above.

Payments are spotted before any block carries them: `SyncService` matches TX invs
on the lock pool against the addresses shipped in the `listen` command and emits
`incomingTx`; `WalletSyncService.recordIncomingTx` writes the tx at
`block_height = 0` with `is_local = false`, then arms `watchForInstantLock`. Its
committed write and each committed matching cfilter block advance the selected
wallet's data revision, so the renderer's existing status poll refreshes the
affected Core caches without waiting for their normal refresh intervals.

At cfilter startup and reorg reseed, the main process also supplies the inputs
of every stored zero-height transaction. They are match-only outpoints: they
never enter the UTXO map or affect balance. When a cfilter block spends one,
the ordinary `AppliedTx`/`AppliedSpend` path writes the transaction's real
height.

- **An `isdlock` cannot tell you a tx pays you.** It carries `inputs`, `txid`,
  `cycleHash` and `sig` — no outputs, no addresses — and its inv hash is not the
  txid. It is the *finality* signal; discovery has to come from the TX inv, which
  means fetching the tx to see its outputs. Matching happens in the child so the
  mempool never crosses the process boundary.
- **`is_local` is why the migration exists.** `rebroadcastPending` re-pushes
  every unconfirmed tx on a timer; without the filter the wallet would relay a
  stranger's transaction for as long as it stayed unconfirmed.
  `refreshWatchedTxids` deliberately does *not* filter — arming incoming txs is
  what captures their lock.
- **Both stop at `PENDING_TX_TTL_MS` after `first_seen_at`.** Core sends no
  reject, so a tx that was mined while the scan missed it, or silently dropped,
  would otherwise be re-pushed every minute forever — and keep the watch set
  non-empty, which makes the worker fetch every isdlock on the network. The row
  stays at `block_height = 0`; its inputs still reach the cfilter scan. Rows the
  scan wrote have no `first_seen_at`, so an orphaned one is never re-pushed —
  Core returns a disconnected block's txs to its own mempool. Every peer announces the same tx (~9x measured), so
  `mempoolSeen` dedupes the `getdata`. `[locks] mempool watch: …` reports counts
  every 5 min; `watching 0 address(es)` is what a wallet that never supplied its
  addresses looks like, and is otherwise silent.
- **A peer announces a tx once, so the mempool is asked for outright.** An inv
  goes out at first sight and never again, leaving a tx that arrived before the
  wallet opened invisible until a block carries it. A bounded
  `MEMPOOL_SNAPSHOT_PEERS` quorum is queried whenever the active address window
  changes; a disconnected queried peer is replaced. The full responses are still
  matched locally — no BIP37 filter is loaded, so wallet addresses are not
  published to peers. **A peer advertising no `NODE_BLOOM` is passed over**,
  since a node started with bloom filters off disconnects on the request rather
  than answering it.
- **The answer is an ordinary inv, and its fetches are paced.** It can carry the
  peer's whole pool, and each entry costs a getdata to see whose it is, so TX
  hashes queue and leave `MEMPOOL_FETCH_BATCH` at a time — one getdata past 50k
  entries is refused anyway. `clsig` and `isdlock` skip the queue: a delayed one
  is a delayed confirmation. A queued tx whose announcing peer disconnects
  leaves `mempoolSeen` with it, so the next announcement is fetched rather than
  skipped as a duplicate.
- **In `rpc` mode the local row is written but not read back.**
  `DashscanWalletProvider` does not read local SQL and nothing merges pending
  rows into its result — pending transactions reach the UI from Dashscan, which
  reports them itself. Nothing moves the local rows off `block_height = 0` in
  that mode either (no cfilter scan), so they stay unconfirmed in SQL; the
  `PENDING_TX_TTL_MS` cutoff keeps them out of the isdlock watch set.
