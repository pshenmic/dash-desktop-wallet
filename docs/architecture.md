# Main process, layers, and where declarations live

## Main process (`src/main/`)

`src/main/index.ts` creates the `BrowserWindow`, registers the `dark-mode:*` and
`saveTextFile` handlers, then calls `WalletBackend.start()`.
`src/main/src/WalletBackend.ts` starts the modules in `bootstrap/`. Storage
opens the database and runs migrations, `services.ts` wires shared instances,
`walletRuntime.ts` owns the wallet session and `ipc.ts` registers handlers.

Two subsystems run in their own **Electron utility process**, talking to main by
message passing. A new utility-process entry must be added to the `input` map in
`electron.vite.config.ts`.

- `src/main/p2p/` — SPV: two peer pools, header/cfilter sync, broadcast.
  `p2p/types/messages.ts`.
- `src/main/platform/` — all L2 work off the main thread: identity, asset lock,
  address, fee, broadcast, and the Orchard shielded engine (Halo2 prover, note
  trial-decryption, proof building, ST broadcast) under `operations/`. The
  main-process `PlatformWorkerService` forwards commands to the worker.
  `ShieldedService` handles note sync, spend preparation and building the
  history records its orchestrators write.
  `platform/types/messages.ts`.

**Layers (`src/main/src/`):** `api/` (one handler class per channel, each
`handle = async (event, ...args) => …`, constructed and registered in
`bootstrap/ipc.ts`; controllers validate, normalize and compose service calls) → `services/`
(business logic, auth and wallet/chain state over their own DAOs only) →
`database/` (Knex DAOs,
plain SQL, plus `DashPayCache`: DashPay and DPNS state held in memory only,
refetched by `refreshDashPay`). Alongside: `utils/` (pure, unit-tested helpers — a helper-only
module goes here, NOT in `services/`), `providers/`, `types/` (domain types with
`fromRow` factories).

The four shielded spend handlers and the state query share one
`ShieldedSpendProcess`. It tracks one active spend per wallet in memory,
returns progress while proving runs and keeps the wallet unlocked through
post-spend note recovery. Preparation failures appear in the spend state.

All four asset-lock IPC handlers share one `AssetLockFundingProcess` in
`processes/`. It serializes starts, resumes and dismissals per wallet,
owns the progress visible to IPC, and keeps the wallet unlocked through the
last seed-dependent step. Preparation errors reject the IPC call. After the
start returns, errors appear in the funding state.

The process asks `CoreLockService` to build the signed transaction, records it
through `AssetLockService` before broadcast and sends it via `WalletSyncService`.
`AssetLockService` obtains and validates proofs. If it recognizes and clears
a stale instant proof, the process retries once with a chain lock.
The destination service prepares the funding amount and keys, then supplies a
transition that can be sent with either proof. It never drives the funding
lifecycle. A confirmed result awaiting local writes can be retried in memory
without another broadcast. After a restart only the stored funding row is
available. Shielded history and note refresh run after the funding is saved
and have independent error handling.

`services/` has four groups: `wallet/` (the wallet record and the aggregate over
it), `core/` (L1), `platform/` (L2), `app/` (process-wide, wallet-agnostic).

- **`core/` imports nothing from `platform/`.** That direction is the hard rule;
  keep it.
- **A service does not drive another service.** Cross-layer answers are composed
  by the API: the `getWalletBalance` handler adds the L1 total
  (`WalletService.getCoreBalance`) to the L2 identity credits
  (`IdentityService.totalCredits`); `getTransactions` folds the core, platform
  and shielded reads; `getDashPayPayments` pairs core history with the discovery
  chains. Handlers and processes gather quotes and candidates for transfers.
- `CoreDiscoveryProcess` and `MasternodeDiscoveryProcess` share in-flight scans
  between IPC and the wallet runtime. They coordinate watch updates and list
  refreshes. The services own address derivation and masternode matching.
  `providers/PrevOutResolver` fills the P2P cache on demand and drains the
  backlog when invoked by the wallet runtime.
- Services may use `WalletSyncService`, `PlatformWorkerService` and
  `DashscanClient` as transports. Keep shared SDK operations in `protocol/`,
  including Core transaction construction and signing in `protocol/core/transactions.ts`.
  `tests/unit/serviceBoundaries.test.ts` checks the import boundaries.
- `WalletCredentialsService` owns the mnemonic and password and touches no
  chain, which is why it is not in `core/`. `IdentityService` reads identities;
  `IdentityRegistrationService` creates them by funding an asset lock.
  `PlatformAddressService` reads — which addresses exist and what they hold;
  `PlatformTransferService` prepares L2 transfers.
- Three kinds share the `Service` suffix and fail differently: **process
  supervisors** (`WalletSyncService`, `PlatformWorkerService`) own a
  `UtilityProcess`; **shielded sync** (`ShieldedService`) owns
  keyed state that outlives the method that started it; the rest are
  request/response.
- `requireWallet`/`requireSelectedWallet` and `walletSeed` sit in `utils/` but
  take a `WalletDAO` — the one impure exception, so a guard or an unlock is
  written once instead of at every call site.

## Preload (`src/preload/`)

`index.ts` exposes via `contextBridge`: `window.electron`
(`@electron-toolkit/preload`), `window.electronAPI` (from `definitions.ts`),
`window.darkMode`. `definitions.ts` holds typed `ipcRenderer.invoke(channel,
...)` wrappers. `index.d.ts` is the `Window.electronAPI` type and is
**hand-maintained, not generated — keep it in sync with `definitions.ts`**.

## Where constants and types live

A bundle's constants and types are **private to it** — never import them across
these boundaries:

| Bundle | Constants | Types |
|---|---|---|
| `src/main/src/**` | `src/main/src/constants/*.ts` | `src/main/src/types/*.ts` |
| `src/main/p2p/**` | `src/main/p2p/constants.ts` | `src/main/p2p/types/*.ts` |
| `src/main/platform/**` | `src/main/platform/constants.ts` | `src/main/platform/types/*.ts` |

`src/main/src/constants/` is split by domain (`addresses`, `app`, `chain`,
`credits`, `dashscan`, `database`) with **no barrel** — import the domain file
directly (`from '../constants/addresses'`), and a name may be exported by only
one of them. Fee-calculation numbers live in `fee/`, one file per layer:
`fee/platform` for what a transition costs, `fee/core` for L1 fee rates. Type
files are named for the domain, not the type: `AssetLock.ts` holds
`AssetLockFundingRow`, `FundingContext`, `AcquireParams`… A DAO's row type, a
service's params, a worker's event map all go there, not beside the class.

### What crosses the bundle boundary on purpose

Three things are shared deliberately: `src/types/Network`, and the protocol
numbers in `src/constants/credits`, `src/constants/fee/platform` and
`src/constants/addresses` (`COIN_TYPE`, `PLATFORM_ACCOUNT`, `SHIELDED_ACCOUNT`),
all read by `platform/`, plus `src/types/IdentityKeys` in the identity-key
operations. Separately, `platform/` reaches into a few `src/utils/` helpers —
`addressOrder`, `coreScript`, `dashPayKeys`, `identityKeys`, `sdkErrors`,
`shieldedNoteSelection`. That is pure shared logic, not the rule's subject, but
do not read the rule as "nothing crosses". `p2p/` does the same with
`src/utils/governance` (the govobj and vote codecs main signs with), and types
what it posts to main with `src/types/Masternode` and `src/types/Governance`.

### Declarations that legitimately stay in the file that uses them

Moving these would break something rather than tidy it:

1. **Local aliases into a central type** — `type Payload =
   PlatformOperations['spend']['payload']`. The type is already central.
2. **Types inferred from a value in the same file** — `z.infer<typeof Schema>`,
   `ReturnType<...>` aliases.
3. **A type that is the file's whole purpose** — `providers/WalletProvider.ts`.
4. **Values computed at module load, not literals** — `DEDUCT_FROM_FIRST` in
   `platform/operations/address/signInputs.ts` (constructs a WASM object at
   import time; relocating it changes WASM init order in that bundle).
