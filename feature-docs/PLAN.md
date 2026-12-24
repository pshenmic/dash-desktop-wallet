# Dash Desktop Wallet — Feature Parity & Expansion Plan

**Base branch:** `feat/new-features` (branched from `mn-design-update` `5c0bde9d` with PRs `#274`, `#275`, `#276`, `#284` merged)  
**Reference repository:** `C:\Users\Administrator\Downloads\temp-stuff\dashpay-desktop` (`e63a7564`)  
**Next SQLite migration number:** `0030_*` (latest on `feat/new-features` is `0029_platform_node_keys.ts`)

---

## 1. Already Present on `feat/new-features` (Do Not Duplicate)

Workers **must not** re-implement features already present in `dash-desktop-wallet` on `feat/new-features`:

- **PR `#274` Wallet Startup Warmup:** P2P warmup screen (`P2pWarmupScreen.tsx`, `useWarmupGate`).
- **PR `#275` Cross-Platform Application Menu:** Native/custom TitleBar, `File` / `Edit` / `View` / `Go` / `Tools` / `Help` menus, `AboutModal` with copy diagnostics, `Hide/Show Balances` toggle (`useBalanceVisibility`).
- **PR `#276` Fiat Amount Input Toggle:** Fiat/DASH input toggle (`useFiatAmountInput`, `AmountUnitSwitch`) across Send and Withdrawal forms.
- **PR `#284` Transaction Types History:** Classic & Special Core transaction type classification, badges, and filters.
- **Core L1 & Platform L2 Foundation:** Multi-wallet management, BIP-44 L1 addresses, P2P SPV + Dashscan RPC dual providers, lock pool (InstantSend + ChainLock), UTXO coin control + lock/unlock UTXOs, custom change address, Advanced multi-recipient sending (`SendRecipientsEditor`: Core up to 1,000, Platform 128, Shielded 5), raw unsigned transaction signing (`SignTransactionPanel`), basic Core CSV export (`useExportTransactions`), DIP-17 Platform addresses, Identity create/top-up/transfer/withdraw/key management, Orchard Shielded pool, basic DashPay (username register/search, contact requests, pay contact), Masternodes (solo register Regular/Evo, shared participate/dissolve, `ProUpRegTx`, `ProUpServTx`, `ProUpRevTx`, imported key management, single-identity reward withdrawal), DAO (proposal list/vote, contested username list/vote), basic Address Book (`ContactDAO`), Connection Settings, and Application Logs.

---

## 2. Architecture, Navigation & Engineering Rules (Mandatory for All Features)

### 2.1 Lean Sidebar & Grouped Tabbed Hubs
Match the visual design of `src/renderer/src/components/pages/masternodes/Page.tsx` (authoritative Figma reference: `https://www.figma.com/design/NhqAw92oD8z67Nj1H1kye5/Dash-Desktop-Wallet--Copy-?node-id=1650-4713`; also `RegisterMasternodeWizard.tsx`, `RegisterWizardSteps.tsx`, `NodeDetail.tsx`, `MasternodesEmptyState.tsx`, `MasternodesFilter.tsx` — `PageHeader` with title/subtitle/actions, `SURFACE_PANEL` rounded-3xl card, subtle translucent tints, hairline `h-px` dividers, 40×40 icon-led selectable option tiles with check circles, key-value spec rows with muted icon+label left and crisp value right, horizontal numbered steppers + segmented bottom progress bars for wizards, full-width primary CTAs, underline `role="tablist"` tabs with count pills, `DetailToken` cards, `CustomBadge`, `StatusPill`, `Alert`, `Modal`, `ModalActions`).

**Laconic, concise, non-verbose UI:** Keep headings short (1–3 words) and subtitles crisp/single-line only when genuinely needed — omit redundant card/field explanations and multi-sentence helper walls.

- **Compact new sidebar items** (added to `src/renderer/src/constants/navigation.ts` and `src/renderer/src/components/sidebar/index.tsx`):
  1. **`Tools`** (`/tools`) — grouped tabbed hub: `Sign & Verify`, `PSBT`, `Console`, `Information`, `Peers`, `Repair`, `Address Book`.
  2. **`Explore`** (`/explore`) — grouped tabbed hub: `Swap`, `Merchants`, `ATMs`, `Gift Cards`, `Buy Dash`.
  3. **`CoinJoin`** (`/coinjoin`) — mixing dashboard, round/amount controls, live sessions, move mixed funds.
  4. **`WalletConnect`** (`/walletconnect`) — `wc:` pairing, active sessions, proposal approval sheet.
- **Fold remaining features into existing pages** (do NOT add top-level sidebar bloat):
  - **`DashPay`** (`/dashpay`): Profile/Avatar editor, Notifications bell & feed, Share/QR modal, Tip Addresses, Invitations claim, App Connect & Signing, Username Marketplace & Transfer.
  - **`Identities`** (`/identities`): Dash Platform Tokens tab + per-identity token balances & transfer.
  - **`Transactions`** (`/transactions`): Enhanced CSV & Tax CSV export modal, inline Transaction Notes & Tax Categories + filtering.
  - **`Send`** (`/send`): BIP-21 (`dash:`/`pay:`) URI intake, QR code scanner (image/paste/screen/camera), BIP-70 payment requests, multi-recipient UX polish & Create Unsigned PSBT handoff.
  - **`DAO`** (`/dao`): Create Proposal 3-step wizard, My Proposals tracking, Governance Clock & Superblock Budget bar.
  - **`Masternodes`** (`/masternodes`): EvoNode Rewards view & Batch Withdraw All, Watch-Only ProTxHash tracking, Key Rotation wizard, Shared Masternode standby/key-change maintenance.
  - **`Settings`** (`/settings`): Encrypted `.dwbackup` & Automatic Backups, Dash Core Import/Export, Security & Unlocking (Auto-Lock, Unlock-Once spending limit, Quick Unlock / Windows Hello / PIN, Discreet Mode), Hardware Wallets (Trezor), Language i18n, Display Units (`DASH`/`mDASH`/`µDASH`/`duffs`), App Updates & Support Report.
- **App Menu Hook Points (PR `#275`):** Every new hub/tool must also wire into the cross-platform app menu across all 5 files:
  - `src/main/src/types/Menu.ts` (`AppMenuCommand`)
  - `src/preload/types.ts` (hand-mirrored `AppMenuCommand`)
  - `src/main/src/constants/menu.ts` (`GO_NAV_ITEMS`)
  - `src/main/src/utils/menuTemplate.ts` (`buildMenuTemplate` — `file`, `go`, `tools`, `help` submenus)
  - `src/renderer/src/constants/appMenu.ts` (`NAV_ITEM_COMMANDS`) & `src/renderer/src/hooks/useAppMenuCommands.ts`

### 2.2 Strict Repository & Security Invariants
- **5-Layer IPC (never miss a layer):**
  1. `src/main/src/api/...` handler class (`handle = async (event, ...args) => ...`)
  2. `src/main/src/WalletBackend.ts` (`start()` + `initHandlers()` via `registerHandler(...)`)
  3. `src/preload/definitions.ts` (`ipcRenderer.invoke(...)`)
  4. `src/preload/index.d.ts` (hand-maintained `Window.electronAPI`)
  5. `src/renderer/src/api/index.ts` (`API` class) + `src/renderer/src/api/types.ts`
- **Structured Clone Types:** `bigint` (duffs/credits) and `Uint8Array` cross IPC and utility-process ports as themselves — **never** stringify credits/duffs or hex-encode bytes across IPC.
- **CSP Enforcement:** `src/renderer/index.html` enforces `default-src 'self'`. All external HTTP fetches, tile fetches, file reads/writes, USB I/O, and WebSocket relays run in the **main process** (or utility process) behind IPC.
- **Layering:** `src/main/src/services/core/` imports nothing from `platform/`. Only `WalletService` (and `FeeService` for L2 fee quotes) spans L1 and L2. Pure, branch-free logic lives in `utils/` and is unit-tested in `tests/unit/`. Constants and types never live in the file that uses them.
- **Database & Paths:**
  - Every new migration in `src/main/migrations/` **must** be imported and appended manually in `src/main/src/utils/index.ts`.
  - Every new wallet-scoped table **must** be added to `WALLET_SCOPED_TABLES` in `src/main/src/constants/database.ts` (verified by `tests/api/deleteWallet.test.ts`).
  - All filesystem paths go through `dataPath(...segments)` in `src/main/src/utils/dataPath.ts`.
  - **Pre-assigned migration numbers (`0030`–`0039`)** are reserved per feature below so parallel branches never collide.
- **No Truncation of Identifiers:** All hashes (`ProTxHash`, `txid`, outpoints, proposal/ST hashes, token/contract IDs), addresses (Core/Platform/Shielded), identities, and public keys **must** render in full using `HighlightedIdentifier` (`break-all`) — never `.slice(...) + '…'` or CSS `truncate`.
- **Styling & Theme Parity:** Tailwind v4 utilities + `dash-ui-kit` + `dash-ui-kit-extended` (`@renderer/components/dash-ui-kit-extended`). Zero new per-component `.css` files. Full Dark and Light theme verification.
- **Package Manager & Commits:** Use `yarn` only (**never** `pnpm install`). Never add `Co-Authored-By:` trailers to commit messages.
- **Backend Fidelity & Graceful Fallbacks:** Implement real protocol/API logic wherever public endpoints or open libraries exist. Where physical hardware, third-party user accounts, or optional API keys (e.g., Reown Project ID) are absent locally, provide clean setup/empty states plus an ephemeral DevTools Console mock snippet for live CDP testing.
- **Green Gate (all 5 must pass before merging any feature):**
  1. `npx tsc --noEmit -p tsconfig.node.json`
  2. `npx tsc --noEmit -p tsconfig.web.json`
  3. `npx tsc --noEmit -p tests/tsconfig.json`
  4. `npx vitest run`
  5. `npx electron-vite build` (zero `didn't resolve at build time` warnings)

### 2.3 Per-Feature PR Documentation Format (`feature-docs/<slug>.md`)
Each feature branch writes `feature-docs/<slug>.md` and stores its Dark + Light CDP screenshots in `feature-docs/screenshots/<slug>/*.png`:
- **Title (`# ...`):** Plain, concise sentence expressing the single overall essence (no `"and"` conjunction, no `feat:` / `refactor:` prefix).
- **`## Summary`:** Short, scannable bullet list of user-facing product changes only — no internal component, hook, IPC channel, or file names.
- **`## Screenshots`:** Relative markdown image links (`./screenshots/<slug>/<name>-dark.png` and `-light.png`) covering all modified UI states in both Dark and Light themes.
- **Forbidden sections:** Never include `## Test Plan`, `## Testing`, or `## Verification`.

---

## 3. External Endpoints, Credentials & Blocker Matrix

| Feature | External Endpoint / Transport | Credentials / Blockers | Mitigation / Local Strategy |
|---|---|---|---|
| **DEX Cross-Chain Swaps** (`dex-swaps`) | NEAR Intents 1Click (`https://1click.chaindefuser.com/v0/*`), Maya Protocol (`https://mayanode.mayachain.info/mayachain/*`) | **None required** (both public). Optional `NEAR_INTENTS_JWT` env var for higher limits. | Real HTTP clients in main process + DevTools mock quotes/orders for offline CDP testing. |
| **Explore Directory** (`explore-directory`) | DCG Firebase Storage (`https://firebasestorage.googleapis.com/v0/b/dash-wallet-firebase.appspot.com/o/explore%2Fexplore-v4*.db`), OSM map tiles via main-process proxy, Buy Dash external links | **None required** (public bucket; WinZip AES-256 password is in public `Data-Checksum` metadata header). | Opt-in consent gate, local SQLite cache in `dataPath('explore')`, main-process tile proxy with offline list-only fallback. |
| **Gift Cards** (`gift-cards`) | CTX (`spend.ctx.com`), PiggyCards (`api.piggy.cards/dash/v1/`), CardsRelay (`api.cardsrelay.com`), Bitrefill (`api.bitrefill.com/mcp`, OAuth 2.1 PKCE) | **No proprietary developer keys** (uses public client IDs `dcg_ios` / `dcg_desktop` / dynamic OAuth 2.1 PKCE). Requires **end-user email OTP / login** to purchase. | Off by default per provider; real clients + graceful sign-in UI + DevTools mock catalog/checkout/barcode state for CDP screenshots. |
| **WalletConnect v2** (`walletconnect-v2`) | Reown Relay (`wss://relay.walletconnect.com`) | **Requires a Reown/WalletConnect Project ID** (`WALLETCONNECT_PROJECT_ID` env var or user-entered setting). No public anonymous relay. | Graceful "Configure Project ID" setup state when unset; real relay when configured; DevTools mock session/proposal for CDP verification. Unlike `dashpay-desktop` (which skips Windows), Electron + SQLite/`safeStorage` supports Windows, macOS, and Linux. |
| **Hardware Wallet (Trezor)** (`hardware-wallet-trezor`) | Direct USB HID / WebHID Trezor protobuf (`T1B1` Model One, `T2T1` Model T) | **No API key**, but requires physical Trezor USB device (or local Trezor emulator) for live signing. | Real USB protobuf transport + graceful "Connect Trezor" empty/disconnected state + emulator/DevTools mock device adapter for CDP & unit tests. |
| **CoinJoin Mixing** (`coinjoin-mixing`) | Dash Core P2P network (`dsa`/`dsi`/`dsf`/`dss`/`dsc`/`dssu`/`dsq`/`dstx`/`senddsq`) | **None** (native P2P protocol). Requires P2P mode active and sufficient balance (`>= 0.00140001 DASH`). | Off by default; real P2P protocol engine + unit tests + DevTools mock mixing session state for CDP screenshots. |
| **App Update Checker** (`i18n-updates-support`) | Public GitHub Releases API (`https://api.github.com/repos/pshenmic/dash-desktop-wallet/releases`) | **None** (public repo; 60 req/hr unauthenticated IP limit, opt-in check). | Opt-in check with graceful rate-limit/offline handling. |

---

## 4. Master Checklist & Parallel Batch Schedule

### Wave 1 — Core & Platform Native Wallet Features (13 Features, 4 Batches)

#### Batch 1 — Foundation & Hubs (4 parallel features)
- [x] **1.1** `tools-sign-verify` — Tools Hub shell & Sign / Verify Message *(no migration)*
- [x] **1.2** `tx-export-notes-tax` — Transaction Notes, Tax Categories & Enhanced CSV / Tax CSV Export *(migration `0030`)*
- [ ] **1.3** `send-uri-qr-bip70` — BIP-21 URI Handling, QR Scanner, BIP-70 Payment Requests & Multi-Recipient Send Polish *(no migration)*
- [ ] **1.4** `security-unlocking` — Auto-Lock, Unlock-Once Spending Limit, Quick Unlock (Windows Hello / Touch ID / PIN) & Full Discreet Mode *(no migration)*

#### Batch 2 — Tools Expansion & Backups (3 parallel features; after Batch 1 lands `Tools` hub)
- [ ] **1.5** `tools-psbt` — Full BIP-174 PSBT Operations (Create, Decode, Sign, Combine, Finalize, Broadcast) *(no migration)*
- [ ] **1.6** `tools-console` — Dash Core-Compatible Debug & Wallet Console *(no migration)*
- [ ] **1.7** `backups-core-compat` — Encrypted `.dwbackup` Backups, Automatic Backups & Dash Core Import/Export (`wallet.dat`, `dumpwallet`, `importdescriptors`) *(no migration)*

#### Batch 3 — Wallet Repair/Peers & DashPay / Platform Tokens (3 parallel features)
- [ ] **1.8** `wallet-tools-repair` — Node/Network Information, Live Peers Inspector, Wallet Repair (Rescan / Abandon / Stuck Locks) & Address Book Manager *(no migration)*
- [ ] **1.9** `dashpay-enhancements` — DashPay Profile/Avatar Editor, Notifications Feed, Share/QR, Tip Addresses, Invitations & App Connect / Signing *(migration `0031`)*
- [ ] **1.10** `platform-tokens` — Dash Platform Tokens Watchlist, Proved Balances, History & Transfer *(migration `0032`)*

#### Batch 4 — Marketplace, Governance & Masternodes (3 parallel features)
- [ ] **1.11** `username-marketplace` — DPNS Username Marketplace (Browse, List, Buy, Trade History) & Direct Transfer *(no migration)*
- [ ] **1.12** `governance-proposal-creation` — Governance Proposal Creation Wizard, My Proposals & Superblock Budget Clock *(migration `0033`)*
- [ ] **1.13** `masternode-enhancements` — EvoNode Rewards View & Batch Withdraw All, Watch-Only ProTxHash, Key Rotation Wizard & Shared Maintenance *(migration `0034`)*

### Wave 2 — Complex, External & Hardware Integrations (7 Features, 2 Batches)

#### Batch 5 — Privacy, Swaps, Explore Hub & Gift Cards (4 parallel features)
- [ ] **2.1** `coinjoin-mixing` — Native CoinJoin Mixing Protocol, Dashboard, Settings & Mixed-Coin Spending *(migration `0035`)*
- [ ] **2.2** `dex-swaps` — Explore Hub Shell & DEX Cross-Chain Swaps (NEAR Intents 1Click & Maya Protocol) *(migration `0036`)*
- [ ] **2.3** `explore-directory` — Explore Merchants Directory, Interactive ATMs Map & Buy Dash On-Ramps *(separate `explore/*.db`)*
- [ ] **2.4** `gift-cards` — Unified Gift Cards Store (CTX, PiggyCards, CardsRelay, Bitrefill) & Barcode Redemption *(migration `0037`)*

#### Batch 6 — WalletConnect, Hardware Wallet & App-Wide Polish (3 parallel features)
- [ ] **2.5** `walletconnect-v2` — WalletConnect v2 Pairing, Session Manager & DashPay App Connect Bridge *(migration `0038`)*
- [ ] **2.6** `hardware-wallet-trezor` — Trezor Hardware Wallet Support (Model One & Model T USB Pairing, Verify, Send, PSBT, Message Sign) *(migration `0039`)*
- [ ] **2.7** `i18n-updates-support` — Multi-Language i18n (12 Locales + RTL), Display Units (`DASH`/`mDASH`/`µDASH`/`duffs`), App Update Checker, Protocol Advisory Banner & Redacted Support Report *(no migration)*

---

## 5. Detailed Feature Specifications — Wave 1

### 1.1 `tools-sign-verify` — Tools Hub & Sign / Verify Message
- **Wave / Batch:** Wave 1, Batch 1
- **Branch:** `feat/tools-sign-verify`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-tools-sign-verify`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-message/src/lib.rs`
  - `rust/crates/dw-app/src/api/send.rs` (`sign_message`, `verify_message`)
  - `apps/desktop/src/screens/tools/ToolsPage.tsx`, `SignVerify.tsx`, `common.tsx`
  - `apps/desktop/src/tools/signVerify.ts`
- **Backend Scope:**
  - Pure utility `src/main/src/utils/messageSigning.ts`: Dash Core `DarkCoin Signed Message:\n` varint-prefixed double-SHA256 digest, secp256k1 recoverable compact signature (65-byte base64, header `27 + recId + 4` for compressed pubkey) using `@noble/curves/secp256k1` + `@noble/hashes/sha2`, and P2PKH address recovery/verification (mainnet `0x4c`, testnet `0x8c`).
  - Service `src/main/src/services/core/MessageSigningService.ts`: looks up derivation path for wallet receiving/change address (or imported masternode owner/voting key), unlocks seed via `walletSeed`, signs message, and verifies arbitrary `(address, message, signature)` without password.
  - 5-layer IPC: `signMessage(walletId, address, message, password)`, `verifyMessage(address, message, signature, network)`.
  - App menu: add `go-tools`, `tools-sign-verify` to `Menu.ts`, `preload/types.ts`, `menuTemplate.ts`, `useAppMenuCommands.ts`.
- **Frontend Scope:**
  - Create lean **`Tools` Hub** (`src/renderer/src/pages/Tools.tsx`, `src/renderer/src/components/pages/tools/Page.tsx`) following `MasternodesPage` design (`PageHeader` + `SURFACE_PANEL` + underline `tablist` keyed by `?tab=`). Add compact `Tools` nav entry to `navigation.ts` and `sidebar/index.tsx`.
  - Implement `SignVerifyTab.tsx`: two stacked `SURFACE_PANEL` / `SURFACE_ROW` cards (**Sign Message** with wallet address picker dropdown, message textarea, password confirmation, copyable Base64 signature output; **Verify Message** with address input, message textarea, signature input, and clear `Alert` valid/invalid result banner). All addresses displayed in full via `HighlightedIdentifier`.
- **Unit Tests:** `tests/unit/messageSigning.test.ts` (known Dash Core `signmessage`/`verifymessage` golden vectors on mainnet & testnet, compressed/uncompressed recovery, tampered message/signature rejection, wrong network prefix).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `tools-sign-verify-empty-{dark,light}.png` (Sign & Verify tab default state)
  - `tools-sign-verify-signed-{dark,light}.png` (signed message with generated signature + verified valid banner)
- **DevTools Mock Snippet:** Not needed (works directly with local dev wallet using `test1234`).

---

### 1.2 `tx-export-notes-tax` — Transaction Notes, Tax Categories & Enhanced CSV / Tax CSV Export
- **Wave / Batch:** Wave 1, Batch 1
- **Branch:** `feat/tx-export-notes-tax`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-tx-export-notes-tax`
- **Migration:** `0030_tx_notes_tax.ts` (`transaction_notes`: `wallet_id`, `txid`, `note`, `tax_category`, `updated_at`; primary key `(wallet_id, txid)`; add `'transaction_notes'` to `WALLET_SCOPED_TABLES`).
- **`dashpay-desktop` References:**
  - `rust/crates/dw-appdb/src/tx_notes.rs`
  - `rust/crates/dw-engine/src/csv_export.rs`
  - `rust/crates/dw-app/src/api/history.rs`
  - `apps/desktop/src/history/notes.ts`, `taxCategory.ts`, `exportCsv.ts`, `taxCsv.ts`
  - `apps/desktop/src/screens/ExportHistorySheet.tsx`, `TxDetailSheet.tsx`
- **Backend Scope:**
  - Migration `0030_tx_notes_tax.ts` registered in `src/main/src/utils/index.ts` + `WALLET_SCOPED_TABLES`.
  - DAO `src/main/src/database/TransactionNoteDAO.ts`: `listByWallet(walletId)`, `upsert(walletId, txid, note, taxCategory)`, `delete(walletId, txid)`.
  - Pure utils `src/renderer/src/utils/taxCsv.ts` (and `src/renderer/src/utils/csv.ts` extension): standard CSV (Core + Platform + Shielded rows with note & tax category) and Tax CSV (date ISO-8601, type, received/sent amount, fee, fiat spot/current value, tax category, txid, note; RFC 4180 escaping + formula-injection neutralization for leading `=+-@`).
  - 5-layer IPC: `getTransactionNotes(walletId)`, `setTransactionNote(walletId, txid, note, taxCategory)`.
- **Frontend Scope:**
  - **`Transactions` page (`TransactionsList.tsx`):** Add `Export…` button in `PageHeader` actions opening `ExportTransactionsModal.tsx` (format segmented toggle: Standard CSV vs Tax CSV; date range filter: All time / Current year / Last year / Custom; include Platform/Shielded toggle; row preview count; Export button calling `API.saveTextFile`). Wire `File > Export Transactions (CSV)…` app menu command to open this modal (or navigate to `/transactions?export=1`).
  - **`TransactionsFilter.tsx`:** Add Tax Category filter pill + search matching notes.
  - **`TransactionDetail.tsx` & `PlatformTransactionDetail.tsx`:** Add inline editable **Note** input and **Tax Category** selector (`None`, `Income`, `Expense`, `Masternode Reward`, `Transfer`, `Gift`, `Mining`, `Trading`) with save indicator. Display note/category badges on `TransactionCard.tsx`.
- **Unit Tests:** `tests/unit/taxCsv.test.ts` (RFC 4180 quoting, formula injection prevention, date-range filtering, Tax CSV schema, Core + Platform merge), `tests/api/transactionNotes.test.ts` (DAO CRUD + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `tx-notes-detail-{dark,light}.png` (Transaction detail with saved note + tax category)
  - `tx-export-modal-{dark,light}.png` (Export modal showing Standard vs Tax CSV + date range)
- **DevTools Mock Snippet:** Optional helper to inject sample Core + Platform transactions if dev wallet has empty history.

---

### 1.3 `send-uri-qr-bip70` — BIP-21 URI, QR Scanner, BIP-70 Payment Requests & Multi-Recipient Send Polish
- **Wave / Batch:** Wave 1, Batch 1
- **Branch:** `feat/send-uri-qr-bip70`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-send-uri-qr-bip70`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-uri/src/core.rs`, `deeplink.rs`, `qurl.rs`
  - `rust/crates/dw-bip70/src/lib.rs`, `proto.rs`, `x509.rs`
  - `rust/crates/dw-app/src/api/bip70.rs`, `bip70/transport.rs`, `scan.rs`, `send/uri.rs`
  - `apps/desktop/src/components/qrSources.tsx`, `CameraScanSheet.tsx`, `ScanScreen.tsx`
  - `apps/desktop/src/screens/pay/PaymentRequestPay.tsx`, `MoreRecipients.tsx`, `Pay.tsx`
- **Backend Scope:**
  - Packages: add `jsqr` (pure JS QR decoder, zero native deps) and `pngjs` / Electron `nativeImage` for image decoding in main process (verify with `yarn add`).
  - Pure utils `src/main/src/utils/bip21.ts` (parse/serialize `dash:` and `pay:` URIs: address, `amount`, `label`, `message`, `r` BIP-72 URL, network validation, redaction for logs) and `src/main/src/utils/bip70.ts` (protobuf decode for `PaymentRequest` / `PaymentDetails` / `Output` / `Payment` / `PaymentACK`, X.509 PKI signature verification using Node `crypto.X509Certificate`).
  - Service `src/main/src/services/core/Bip70Service.ts`: main-process HTTPS-only fetch (50 KB limit, 30s timeout, max 3 HTTPS redirects), verify expiry/network/outputs, track paid order keys in memory + `PaymentRequestDAO` / preference cache to prevent double payment, POST `Payment` after broadcast and parse `PaymentACK`.
  - Service `src/main/src/services/app/QrScanService.ts`: open image dialog (PNG/JPG/BMP), decode pasted/dropped image buffer, capture screen thumbnail via Electron `desktopCapturer` for region selection.
  - Deep-link registration in `src/main/index.ts` (`app.setAsDefaultProtocolClient('dash')`, `second-instance` / `open-url` forwarding to renderer).
  - 5-layer IPC: `parsePaymentUri`, `openBip70Request`, `submitBip70Payment`, `scanQrFromFile`, `scanQrFromImage`, `captureScreenForQr`.
  - App menu: add `File > Open URI…` (`CmdOrCtrl+O`).
- **Frontend Scope:**
  - **`Send` (`TransferHub.tsx`):**
    - Add **Scan QR** button beside recipient input opening `QrScanModal.tsx` with 3 tabs: **Upload / Paste Image**, **Capture Screen**, and **Camera** (`getUserMedia` + `jsqr` frame loop with graceful "No camera available" state).
    - Auto-parse pasted `dash:`/`pay:` URIs in `RecipientInput.tsx` to populate address, amount, label, and read-only URI memo banner. Support drag-and-drop `dash:` URI onto Send.
    - When a URI contains `r=`, fetch and display **`Bip70PaymentSheet.tsx`** (merchant verified/unverified badge, host, memo, full `HighlightedIdentifier` output addresses, expiry countdown, network fee preview, Broadcast + Merchant ACK status).
    - **Multi-Recipient Polish:** Add duplicate-recipient confirmation modal before send, explicit "Clear All" button when >1 recipient, and one-click "+ Add Recipient" trigger from Send header.
    - **`OpenUriModal.tsx`** reachable from `File > Open URI…` (routes `dash:`, `pay:`, and later `dashpay:`/`wc:` URIs).
- **Unit Tests:** `tests/unit/bip21.test.ts` (valid/invalid URIs, mainnet/testnet mismatch, special chars, `r=` extraction), `tests/unit/bip70.test.ts` (protobuf encode/decode round-trip, expired request rejection, output sum & script-to-address conversion).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `send-bip21-prefilled-{dark,light}.png` (Send populated via `dash:` URI with read-only message)
  - `send-qr-scanner-{dark,light}.png` (QR Scanner modal with Upload/Screen/Camera tabs)
  - `send-bip70-request-{dark,light}.png` (BIP-70 verified merchant request review sheet)
- **DevTools Mock Snippet:** Mock `API.openBip70Request` & `API.submitBip70Payment` returning a verified merchant payment request for CDP screenshots without a live merchant server.

---

### 1.4 `security-unlocking` — Auto-Lock, Unlock-Once Spending Limit, Quick Unlock & Discreet Mode
- **Wave / Batch:** Wave 1, Batch 1
- **Branch:** `feat/security-unlocking`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-security-unlocking`
- **Migration:** None (persisted in `preferences.json` under `security` section + OS credential wrapping via Electron `safeStorage`).
- **`dashpay-desktop` References:**
  - `rust/crates/dw-app/src/device_unlock.rs`, `pin_unlock.rs`, `shell/vault_lock.rs`, `shell/sleep.rs`
  - `apps/desktop/src/settings/autoLock.ts`, `security.ts`
  - `apps/desktop/src/screens/settings/Security.tsx`, `PinSheets.tsx`
  - `apps/desktop/src/components/PinPad.tsx`, `screens/LockScreen.tsx`
- **Backend Scope:**
  - Extend `src/main/src/preferences/general.ts` (or add `src/main/src/preferences/security.ts`) with Zod-validated fields: `autoLockMinutes` (`0 | 1 | 5 | 15 | 30 | 60`, default `15`), `lockOnSleep` (`boolean`, default `true`), `spendingLimitDuffs` (`number`, default `0` = always prompt; e.g. `1_000_000_000` = 10 DASH unlock-once session budget), `quickUnlockMode` (`'none' | 'os' | 'pin'`), `hideBalancesOnLaunch` (`boolean`, default `false`).
  - Service `src/main/src/services/app/SecurityService.ts`:
    - **Session Unlock & Spending Limit:** holds an in-memory per-wallet unlocked session grant (never persisted on disk, wiped on `lock()` or `powerMonitor.on('suspend')` / `lock-screen`). Tracks cumulative spend within the session against `spendingLimitDuffs`; allows routine sends under the limit without re-typing password while still requiring explicit password for secret reveals (mnemonic/key export/password change).
    - **Quick Unlock (OS Biometrics / Windows Hello / Touch ID):** uses Electron `safeStorage.encryptString` + `systemPreferences.promptTouchID` (macOS) or Windows Credential/Hello verification (`powershell` / native prompt fallback with graceful unavailability message) to wrap the unlock credential locally.
    - **PIN Unlock:** 6-digit PIN hashed with PBKDF2 + exponential lockout backoff after wrong attempts (5 tries -> 30s -> 2m -> wipe PIN requiring master password).
  - 5-layer IPC: `getSecuritySettings`, `setSecuritySettings`, `enrollQuickUnlock`, `disableQuickUnlock`, `unlockWithQuickAuth`, `checkSessionSpendAuthorization`, `clearUnlockSession`.
  - App menu: add `Discreet Mode` (`CmdOrCtrl+Shift+D`, wired to `useBalanceVisibility` + launch default).
- **Frontend Scope:**
  - **`Settings` page (`settings/Page.tsx`):** Add dedicated **Security & Unlocking** section (Auto-Lock timeout segmented control, Lock on System Sleep switch, Unlock-Once Spending Limit selector [`Always ask`, `0.1 DASH`, `1 DASH`, `5 DASH`, `10 DASH`, `Custom`], Quick Unlock toggle + Setup/Change PIN modal with `PinPad.tsx`, Hide Balances on Launch switch).
  - **`LoginPage` / Lock Screen:** Add Quick Unlock button (Windows Hello / Touch ID / PIN pad) alongside password input when enrolled.
  - **`AuthContext.tsx`:** Track user activity (`mousemove`/`keydown`/`pointerdown`) for idle Auto-Lock timer + listen to main-process `powerMonitor` lock events.
  - **Full Discreet Mode:** Audit Dashboard, Transactions, Send, Identities, Masternodes, and Receive so `SensitiveValue` masks all balances, fiat equivalents, and amounts consistently when Discreet Mode is active, and initialize visibility from `hideBalancesOnLaunch`.
- **Unit Tests:** `tests/unit/securityPolicy.test.ts` (auto-lock timer math, spending limit cap & cumulative tracking, PIN lockout backoff schedule, preferences schema round-trip).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `settings-security-{dark,light}.png` (Settings Security section with Auto-Lock, Spending Limit, Quick Unlock, Discreet Mode)
  - `security-pin-modal-{dark,light}.png` (PIN setup/unlock modal)
  - `discreet-mode-dashboard-{dark,light}.png` (Dashboard with Discreet Mode active masking all amounts)
- **DevTools Mock Snippet:** Not needed (works natively with `test1234`).

---

### 1.5 `tools-psbt` — Full BIP-174 PSBT Operations
- **Wave / Batch:** Wave 1, Batch 2 *(after Batch 1 lands `Tools` hub)*
- **Branch:** `feat/tools-psbt`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-tools-psbt`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-psbt/src/lib.rs`, `psbt/serialize.rs`, `psbt/map/*.rs`
  - `rust/crates/dw-engine/src/send/psbt.rs`
  - `apps/desktop/src/screens/tools/Psbt.tsx`, `apps/desktop/src/tools/psbt.ts`
  - `apps/desktop/src/screens/pay/UnsignedPsbt.tsx`
- **Backend Scope:**
  - Pure utility `src/main/src/utils/psbt.ts`: complete BIP-174 binary serializer/deserializer (magic `0x70736274ff`, global unsigned tx map, per-input `NON_WITNESS_UTXO`, `PARTIAL_SIG`, `SIGHASH_TYPE`, `REDEEM_SCRIPT`, `BIP32_DERIVATION`, `FINAL_SCRIPTSIG`; per-output maps), PSBT inspection (inputs, outpoints, amounts, outputs, fee, signability status, partial signature counts), `combinePsbts(psbts[])`, `finalizePsbt(psbt)` -> raw tx hex extraction.
  - Service `src/main/src/services/core/PsbtService.ts`:
    - `createPsbt(walletId, recipients, coinSelection, changeAddress)` using `WalletProviderFactory.forWallet()` + full prevtx fetch for `NON_WITNESS_UTXO` (works in both `rpc` and `p2p` modes).
    - `decodePsbt(walletId, psbtBase64OrHex)` matching inputs against wallet UTXOs/addresses/imported keys.
    - `signPsbt(walletId, psbtBase64, password)` signing owned & imported P2PKH inputs and inserting `PARTIAL_SIG`.
    - `combinePsbts(psbtList)` merging partial signatures across PSBTs for the same unsigned tx.
    - `finalizeAndExtractPsbt(psbtBase64)` verifying scriptSigs and returning final raw tx hex + txid.
    - `broadcastPsbt(walletId, psbtBase64)` finalizing and broadcasting via `walletSyncService.broadcastTransaction` with session double-broadcast guard.
  - 5-layer IPC: `createPsbt`, `decodePsbt`, `signPsbt`, `combinePsbts`, `finalizePsbt`, `broadcastPsbt`, `openPsbtFile`, `savePsbtFile`.
  - App menu: add `File > Load PSBT…` and `Tools > PSBT`.
- **Frontend Scope:**
  - **`Tools > PSBT` tab (`PsbtTab.tsx`):** Load PSBT from `.psbt` file or paste Base64/Hex, view decoded Inputs (outpoint, value, address, signed/unsigned badge, matching wallet key) and Outputs (full `HighlightedIdentifier` addresses, amounts, change badge), Fee summary, and action bar (**Sign**, **Combine with another PSBT**, **Finalize**, **Broadcast**, **Copy Base64**, **Save `.psbt`**).
  - **`Send` (`TransferHub.tsx`):** Add "Create Unsigned PSBT" secondary action in Advanced Send mode that builds an unsigned PSBT and navigates straight to `/tools?tab=psbt` with it preloaded.
- **Unit Tests:** `tests/unit/psbt.test.ts` (BIP-174 encode/decode round-trip, malformed magic/map rejection, partial sig signing & verification, combining 2 partial PSBTs, finalizing to valid Dash Core raw tx hex).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `tools-psbt-empty-{dark,light}.png` (PSBT tab load screen)
  - `tools-psbt-decoded-{dark,light}.png` (Decoded PSBT showing inputs, outputs, fee, Sign/Combine/Finalize/Broadcast actions)
- **DevTools Mock Snippet:** Helper generating a valid sample unsigned Dash PSBT Base64 string ready to paste/inspect if wallet has no UTXOs.

---

### 1.6 `tools-console` — Dash Core-Compatible Debug & Wallet Console
- **Wave / Batch:** Wave 1, Batch 2 *(after Batch 1 lands `Tools` hub)*
- **Branch:** `feat/tools-console`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-tools-console`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-console/src/lib.rs`, `parse.rs`, `exec.rs`, `governance.rs`, `json.rs`
  - `rust/crates/dw-app/src/api/console.rs`
  - `apps/desktop/src/screens/tools/Console.tsx`, `apps/desktop/src/tools/console.ts`
- **Backend Scope:**
  - Pure utility `src/main/src/utils/consoleParser.ts`: parses both Dash Core space/comma syntax (`gettransaction abc...`) and nested parenthesized syntax (`gettransaction(abc...)[confirmations]`), JSON/string/number/boolean arguments, bracket indexing, and sensitive-argument redaction for command history.
  - Service `src/main/src/services/app/ConsoleService.ts`: dispatches 35+ Dash Core RPC-named commands over existing `WalletService`, `WalletSyncService`, `FeeService`, `MasternodeService`, `GovernanceService`, `MessageSigningService`, `PsbtService`, and `ApplicationService`:
    - *Blockchain/Network:* `getblockchaininfo`, `getblockcount`, `getnetworkinfo`, `getpeerinfo`, `getconnectioncount`, `estimatesmartfee`, `mnsync status`.
    - *Wallet Read:* `getwalletinfo`, `getbalance`, `getbalances`, `listunspent`, `listtransactions`, `gettransaction`, `getnewaddress`, `getaddressesbylabel`, `listlabels`, `validateaddress`, `getaddressinfo`.
    - *Signing/Raw/PSBT:* `signmessage` (password-gated), `verifymessage`, `decoderawtransaction`, `decodepsbt`, `combinepsbt`, `finalizepsbt`, `sendrawtransaction`.
    - *Governance/Masternodes:* `protx list`, `protx info`, `gobject list`, `gobject count`.
    - *Utilities:* `help`, `help-console`, `clear`, `stop` (refused safely).
    - Uses Dash Core RPC error codes (`-1`, `-3`, `-4`, `-5`, `-6`, `-8`, `-13`, `-18`) and returns an `authRequired` signal for password-gated commands so renderer prompts for password cleanly.
  - 5-layer IPC: `executeConsoleCommand(walletId, line, password?)`, `listConsoleCommands()`.
  - App menu: add `Tools > Debug Console` (`CmdOrCtrl+Shift+C`).
- **Frontend Scope:**
  - **`Tools > Console` tab (`ConsoleTab.tsx`):** Terminal-styled output log inside `SURFACE_PANEL` (monospaced JSON syntax coloring in Dark & Light, copy output button, clear button, welcome banner with `help` / `help-console` hints), command input with Up/Down history navigation, Tab autocomplete dropdown from `listConsoleCommands()`, and inline password prompt modal when a command requires authorization.
- **Unit Tests:** `tests/unit/consoleParser.test.ts` (space/comma/nested-paren parsing, bracket field extraction, quoted strings, malformed syntax errors, secret redaction), `tests/unit/consoleCommands.test.ts` (command dispatch, RPC error code mapping).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `tools-console-output-{dark,light}.png` (Console showing `help`, `getwalletinfo`, `getblockchaininfo` formatted outputs + autocomplete)
- **DevTools Mock Snippet:** Not needed (works directly against local wallet backend).

---

### 1.7 `backups-core-compat` — Encrypted Backups (`.dwbackup`) & Dash Core Import/Export
- **Wave / Batch:** Wave 1, Batch 2
- **Branch:** `feat/backups-core-compat`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-backups-core-compat`
- **Migration:** None (backups written under `dataPath('backups')`; retention policy & failure tracking in `preferences.json`).
- **`dashpay-desktop` References:**
  - `docs/contracts/dwbackup-v1.md`
  - `rust/crates/dw-engine/src/backup.rs`, `compat.rs`
  - `rust/crates/dw-compat/src/bdb.rs`, `crypter.rs`, `walletdat.rs`, `dump.rs`, `descriptor.rs`
  - `rust/crates/dw-app/src/api/backup.rs`
  - `apps/desktop/src/screens/settings/Backups.tsx`, `apps/desktop/src/settings/files.ts`
- **Backend Scope:**
  - Pure utilities:
    - `src/main/src/utils/dwBackup.ts`: implements `.dwbackup` container (`DWBACKUP 1\n<header JSON>\n<body JSON>\n`), per-backup random 32-byte key, AES-256-GCM / scrypt-or-PBKDF2 key wrapping, authenticated header AAD, encrypt/decrypt wallet mnemonic + metadata (`addresses` labels, `payment_requests`, `locked_utxos`, `masternode_imported_keys`, `transaction_notes` if present), complete-file stream validator, and network mismatch / wrong-passphrase / corrupt error codes.
    - `src/main/src/utils/dashCoreCompat.ts`:
      - **Import:** Dash Core `dumpwallet` text parser (WIF keys + hdseed/hdchain + labels), `importdescriptors` JSON parser (`pkh(...)`, `xprv`/`xpub`), and Berkeley DB (`wallet.dat`) page/B-tree reader for `key`/`ckey`/`mkey`/`hdseed`/`hdchain`/`name` records with OpenSSL EVP_BytesToKey (`CCrypter`) AES-256-CBC decryption when encrypted!
      - **Export:** `dumpwallet` text writer, `importdescriptors` JSON writer (BIP-380 descriptors with checksums for `m/44'/5'/0'/0/*` & `1/*`), and legacy key bundle export.
  - Service `src/main/src/services/wallet/BackupService.ts`:
    - Manual backup creation (atomic temp-file write + fsync + exclusive rename to user-chosen `.dwbackup` path via Electron `dialog.showSaveDialog`).
    - Restore `.dwbackup` (inspect header first, prompt for backup passphrase, verify network, restore wallet + wallet-scoped metadata atomically).
    - **Automatic Backups:** runs on wallet create/import and once per session per wallet into `dataPath('backups', '<walletId>.YYYY-MM-DD-HH-MM.dwbackup')`, keeps newest `N` (0..10, default 10), never deletes incomplete files, records failure status for UI warning banner.
    - **Core Import/Export:** inspect wallet file (`dwbackup` / `wallet.dat` / `dumpwallet` / `descriptors`), import keys/seed into a new wallet (or watch-only xpub), export `dumpwallet` or `importdescriptors` JSON after password confirmation with staging-file cleanup.
  - 5-layer IPC: `createWalletBackup`, `inspectWalletFile`, `restoreWalletBackup`, `listAutomaticBackups`, `getBackupPolicy`, `setBackupPolicy`, `openBackupsFolder`, `importDashCoreWallet`, `exportDashCoreWallet`.
- **Frontend Scope:**
  - **`Settings` page (`settings/Page.tsx` -> `BackupsSection.tsx`):**
    - **Encrypted Backup (`.dwbackup`):** "Create Backup…" button (password confirmation + save dialog), "Restore from Backup…" button (file picker -> header inspection preview -> passphrase entry -> restore).
    - **Automatic Backups:** Retention count selector (`Off (0)` through `10`, default `10`), list of recent automatic backups with timestamps/sizes, "Open Backups Folder" button, and warning `Alert` if latest auto-backup failed.
    - **Dash Core Import & Export:** "Import Dash Core Wallet…" modal (supports `wallet.dat`, `dumpwallet`, `importdescriptors` JSON with detected file type badge) and "Export for Dash Core…" modal (format picker: `dumpwallet` or `importdescriptors` JSON, clear unencrypted-keys caution banner, password confirmation).
- **Unit Tests:** `tests/unit/dwBackup.test.ts` (round-trip encrypt/decrypt, header AAD tamper detection, wrong passphrase, network mismatch, rotation count), `tests/unit/dashCoreCompat.test.ts` (`dumpwallet` parse/export, BIP-380 descriptor checksums, BDB `wallet.dat` fixture parse + `CCrypter` decrypt).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `settings-backups-{dark,light}.png` (Settings Backups & Core Migration section with auto-backup list)
  - `settings-core-export-modal-{dark,light}.png` (Dash Core Export modal with format selector & security warning)
- **DevTools Mock Snippet:** Not needed (works directly with local dev wallet).

---

### 1.8 `wallet-tools-repair` — Node/Peers Information, Wallet Repair & Address Book Manager
- **Wave / Batch:** Wave 1, Batch 3
- **Branch:** `feat/wallet-tools-repair`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-wallet-tools-repair`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-engine/src/tools.rs`, `store_repair.rs`, `tx_actions.rs`
  - `apps/desktop/src/screens/tools/Information.tsx`, `Peers.tsx`, `Repair.tsx`, `DashPayInfo.tsx`, `AddressBook.tsx`
  - `apps/desktop/src/tools/information.ts`, `peers.ts`, `repair.ts`, `addressBook.ts`
- **Backend Scope:**
  - Extend `src/main/p2p/` (`types/messages.ts`, `net/pool.ts`, `sync/syncService.ts`): expose rich peer telemetry (`address`, `direction`, `userAgent`, `protocolVersion`, `startHeight`, `pingMs`, `connectedSince`, `bytesSent`, `bytesRecv`), `rotatePeers` command, and `rescanFromHeight(walletId, fromHeight)` with progress events & `cancelRescan`.
  - Service `src/main/src/services/core/WalletRepairService.ts`:
    - `getNodeInfo(walletId)`: app/Electron/SDK/protocol versions, connection mode (`p2p`/`rpc`), tip height/hash/time, header/cfilter sync phase, masternode list height, active DAPI URLs, Platform quorum status, highest-severity warning (e.g., prerelease build, stalled sync, no peers).
    - `getDetailedPeers(network)` & `rotatePeers(network)`.
    - `rescanWallet(walletId, { kind: 'birth' | 'height' | 'genesis', height? })` + `cancelRescan(walletId)` + `getRescanState(walletId)`.
    - `dropUnconfirmedTransactions(walletId)` / `abandonTransaction(walletId, txid)` (for unconfirmed local txs).
    - `listStuckAssetLocks(walletId)` & `resolveStuckAssetLock(walletId, fundingId)` (delegating to `AssetLockService`).
  - 5-layer IPC: `getNodeInfo`, `getDetailedPeers`, `rotatePeers`, `startWalletRescan`, `cancelWalletRescan`, `getRescanState`, `dropUnconfirmedTransactions`, `abandonTransaction`.
  - App menu: add `Tools > Information` (`CmdOrCtrl+Shift+I`), `Tools > Peers` (`CmdOrCtrl+Shift+P`), `Tools > Wallet Repair` (`CmdOrCtrl+Shift+R`), `Tools > Address Book`.
- **Frontend Scope:**
  - Plug 4 tabs into **`Tools` Hub** (`ToolsPage`):
    1. **`InformationTab.tsx`:** Warning banner (`Alert`), Client / Network / Blockchain / Platform & DashPay `DetailToken` cards, copyable best block hash via `HighlightedIdentifier`.
    2. **`PeersTab.tsx`:** Sortable peer table (`Address`, `Direction`, `User Agent`, `Version`, `Height`, `Ping`, `Connected`, `Traffic`), expandable peer detail card, **Rotate Peers** button, graceful RPC-mode notice noting `lockPool` peers.
    3. **`RepairTab.tsx`:** Rescan card (From Birth / From Custom Height / Date-to-Height estimator / Live progress bar + Cancel), Drop Unconfirmed Transactions (with confirmation modal), Reset Sync Data (with confirmation modal), and Stuck Asset Lock / Unfinished Transfer recovery list.
    4. **`AddressBookTab.tsx`:** Full CRUD manager over `API.getContacts` / `addContact` / `deleteContact` with search, copy, QR preview, and full `HighlightedIdentifier` addresses.
- **Unit Tests:** `tests/unit/walletRepair.test.ts` (height-from-date estimation, peer row formatting, warning severity precedence, abandon eligibility rules).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `tools-information-{dark,light}.png`
  - `tools-peers-{dark,light}.png`
  - `tools-repair-{dark,light}.png`
  - `tools-address-book-{dark,light}.png`
- **DevTools Mock Snippet:** Mock `API.getDetailedPeers` & `API.getNodeInfo` with 4 realistic mainnet/testnet peers for consistent CDP screenshots when offline/RPC.

---

### 1.9 `dashpay-enhancements` — Profile/Avatar Editor, Notifications, Share/QR, Tip Addresses, Invitations & App Connect
- **Wave / Batch:** Wave 1, Batch 3
- **Branch:** `feat/dashpay-enhancements`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-dashpay-enhancements`
- **Migration:** `0031_dashpay_enhancements.ts`:
  - `dashpay_notifications` (`wallet_id`, `id`, `identity_id`, `kind`, `title`, `body`, `counterparty_id`, `txid`, `read_at`, `created_at`)
  - `app_connect_grants` (`wallet_id`, `id`, `identity_id`, `app_name`, `origin`, `contract_id`, `key_ids_json`, `status`, `created_at`, `revoked_at`)
  - `stashed_links` (`network`, `id`, `kind`, `encrypted_uri`, `stashed_at`, `expires_at`)
  - Add `'dashpay_notifications'` and `'app_connect_grants'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-engine/src/platform/profile.rs`, `avatar.rs`, `notifications.rs`, `tips.rs`, `invitations.rs`, `app_connect.rs`, `app_sign.rs`
  - `apps/desktop/src/screens/dashpay/MyProfile.tsx`, `EditProfileSheet.tsx`, `ShareSheet.tsx`, `MyCode.tsx`, `TipAddresses.tsx`, `Claim.tsx`, `AppConnectSheet.tsx`, `AppSignSheet.tsx`, `ConnectAppSheet.tsx`
  - `apps/desktop/src/screens/notifications/Notifications.tsx`
- **Backend Scope:**
  - Platform utility-process operations (`src/main/platform/operations/dashpay/`):
    - `profile.ts`: fetch & publish DashPay `profile` document (`displayName`, `publicMessage`, `avatarUrl`, `avatarHash`, `avatarFingerprint`, plus `corePaymentAddress` / `platformPaymentAddress` / `shieldedPaymentAddress` tip fields) using `dash-platform-sdk` `documents.create` / `documents.createStateTransition`.
    - `appConnect.ts`: parse `dashpay://connect` & `dashpay://sign` URIs, inspect target data contract & requested key security level/purpose/bounds, derive scoped app key, publish `IdentityUpdate` + sealed `loginKeyResponse` document, and revoke/disable key on disconnect.
    - `invitation.ts`: validate `dashpay://invite` asset-lock proof & claim identity + username using inviter's funding.
  - Main-process avatar image fetcher & validator (`src/main/src/services/platform/AvatarService.ts` — fetches remote avatar URL via `net.fetch`, enforces size/MIME limits, computes SHA-256 `avatarHash` & perceptual dHash `avatarFingerprint`, caches PNG data URL locally so renderer CSP stays strict).
  - DAOs: `DashPayNotificationDAO.ts`, `AppConnectDAO.ts`, `StashedLinkDAO.ts`.
  - Service `src/main/src/services/platform/DashPaySocialService.ts` (notification synthesis from incoming contact requests, accepted contacts, incoming DashPay payments; profile/tip read & write; App Connect grant lifecycle; invitation stash & claim).
  - 5-layer IPC: `getDashPayProfile`, `updateDashPayProfile`, `fetchAvatarPreview`, `getTipAddresses`, `setTipAddress`, `getDashPayNotifications`, `markDashPayNotificationsRead`, `inspectAppConnectUri`, `approveAppConnect`, `getConnectedApps`, `disconnectApp`, `stashDashPayLink`, `listStashedLinks`, `inspectInvitation`, `claimInvitation`.
- **Frontend Scope:**
  - **`DashPay` page (`components/pages/dashpay/Page.tsx`):**
    - Add **Profile** header card & **`EditProfileModal.tsx`** (display name, bio/public message, avatar URL with live main-process preview & square cropper, fee preview, password confirm).
    - Add **Share Username** button opening **`ShareUsernameModal.tsx`** (`dashpay://user?...` QR code via `react-qr-code`, full identity ID via `HighlightedIdentifier`, copy username & copy link).
    - Add **Tip Addresses** card inside Overview/Profile (`TipAddressesCard.tsx`): configure public Core, Platform, and Shielded tip addresses with "Use wallet address" / "Clear" actions.
    - Add **Connected Apps** tab (`ConnectedAppsTab.tsx` + `AppConnectModal.tsx` + `AppSignModal.tsx`): paste or deep-link `dashpay://connect` URI, review requested permissions/contract bounds/keys, approve or deny, and disconnect active apps.
    - Add **Claim Invitation** action in Registration/Overview (`ClaimInvitationModal.tsx`) for `dashpay://invite` links.
  - **Notifications Bell (`SidebarHeader.tsx` / `Layout.tsx`):** Unread badge bell button opening **`NotificationsPopover.tsx`** (grouped feed of contact requests, accepted contacts, received DashPay payments; click to jump to contact/tx; Mark All Read).
- **Unit Tests:** `tests/unit/dashPayProfile.test.ts` (profile validation, avatar hash/dHash, tip address encoding), `tests/unit/appConnectUri.test.ts` (URI parser, permission bounds validation, expiry checks), `tests/api/dashPayEnhancements.test.ts` (notification/grant DAOs + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `dashpay-profile-editor-{dark,light}.png` (Profile & Avatar edit modal + Tip Addresses)
  - `dashpay-share-qr-{dark,light}.png` (Share Username & QR modal)
  - `dashpay-notifications-{dark,light}.png` (Notifications bell popover with unread feed)
  - `dashpay-app-connect-{dark,light}.png` (Connected Apps tab + App Connect approval sheet)
- **DevTools Mock Snippet:** Ephemeral mock overriding `API.getDashPayProfile`, `API.getDashPayNotifications`, `API.getConnectedApps`, and `API.inspectAppConnectUri` so all states render realistically without a live DashPay identity.

---

### 1.10 `platform-tokens` — Dash Platform Tokens (View, History & Transfer)
- **Wave / Batch:** Wave 1, Batch 3
- **Branch:** `feat/platform-tokens`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-platform-tokens`
- **Migration:** `0032_platform_tokens.ts`:
  - `watched_tokens` (`wallet_id`, `token_id`, `contract_id`, `position`, `name`, `plural_name`, `decimals`, `keeps_transfer_history`, `transferable`, `source`, `added_at`; primary key `(wallet_id, token_id)`).
  - Add `'watched_tokens'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-engine/src/platform/tokens.rs`, `tokens_net.rs`
  - `rust/crates/dw-app/src/api/identity/tokens.rs`
  - `apps/desktop/src/screens/dashpay/TokensCard.tsx`, `TokenSendSheet.tsx`
  - `apps/desktop/src/dashpay/tokens.ts`
- **Backend Scope:**
  - Platform utility-process operations (`src/main/platform/operations/tokens/`):
    - `info.ts`: fetch proved token configuration via `sdk.tokens.getTokenContractInfo(tokenId)` + `sdk.dataContracts.getDataContractByIdentifier(contractId)` + `sdk.tokens.getTokenTotalSupply(tokenId)`.
    - `balances.ts`: fetch proved balances via `sdk.tokens.getIdentityTokensBalances(identityId, tokenIds)`.
    - `history.ts`: query token history contract documents when `keepsTransferHistory` is true.
    - `transfer.ts`: build, sign, and broadcast token transfer state transition via `sdk.tokens.createStateTransition(...)` (using identity `AUTHENTICATION` / `TRANSFER` key).
  - DAO `src/main/src/database/WatchedTokenDAO.ts` + default network token shortlist in `src/main/src/constants/tokens.ts` (max 50 user-added tokens).
  - Service `src/main/src/services/platform/PlatformTokenService.ts`.
  - 5-layer IPC: `getIdentityTokenBalances(walletId, identityId)`, `addWatchedToken(walletId, tokenId)`, `removeWatchedToken(walletId, tokenId)`, `getTokenTransferHistory(walletId, identityId, tokenId)`, `transferPlatformToken(walletId, params, password)`. (All token base amounts typed as `bigint` across IPC!)
- **Frontend Scope:**
  - **`Identities` page (`components/pages/identities/Page.tsx` & `IdentityDetail.tsx`):**
    - Add **Tokens** tab on `IdentitiesPage` (aggregated across wallet identities with identity selector) AND a **Tokens** section inside `IdentityDetail.tsx`.
    - **`AddTokenModal.tsx`:** Paste Base58 Token ID (validates against Platform and previews token name, decimals, contract ID, position, transferability before saving).
    - **`TokenDetailModal.tsx` / expandable row:** Displays full Token ID & Contract ID with `HighlightedIdentifier` + copy, total supply, transferability badge, and transfer history table.
    - **`SendTokenModal.tsx`:** Recipient identity ID (or DashPay username lookup), decimal-aware token amount input with `Max`, optional public note, fee preview, and password confirmation.
- **Unit Tests:** `tests/unit/platformTokens.test.ts` (base-unit `bigint` <-> decimal string formatting/parsing for 0..18 decimals, Base58 token ID validation, transfer amount validation), `tests/api/watchedTokens.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `identities-tokens-list-{dark,light}.png` (Tokens tab with balances & Add Token action)
  - `identities-token-send-{dark,light}.png` (Send Token modal with full Token ID & amount preview)
- **DevTools Mock Snippet:** Mock `API.getIdentityTokenBalances` & `API.getTokenTransferHistory` with 3 realistic Platform tokens (`SatoshiUSD`, `DashCommunityToken`, `EvoReward`) for live CDP screenshots.

---

### 1.11 `username-marketplace` — DPNS Username Marketplace & Direct Transfer
- **Wave / Batch:** Wave 1, Batch 4
- **Branch:** `feat/username-marketplace`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-username-marketplace`
- **Migration:** None
- **`dashpay-desktop` References:**
  - `rust/crates/dw-engine/src/platform/marketplace.rs`
  - `rust/crates/dw-app/src/api/identity/marketplace.rs`
  - `apps/desktop/src/screens/marketplace/MarketplacePage.tsx`, `MarketplaceDetail.tsx`, `SellUsername.tsx`, `TradeSheets.tsx`, `TransferUsername.tsx`
  - `apps/desktop/src/dashpay/marketplace.ts`, `marketplaceList.ts`, `marketplaceTrade.ts`
- **Backend Scope:**
  - Platform utility-process operations (`src/main/platform/operations/marketplace/`):
    - `browse.ts`: query DPNS `domain` documents (paginated by `normalizedLabel` prefix and/or `price > 0` filter) + fetch document revision history for trade events (`Registered`, `PriceSet`, `Purchased`, `Transferred`).
    - `trade.ts`: build & broadcast DPP document state transitions (`updatePrice` to list/reprice/delist, `purchase` to buy listed name with credits, `transfer` to transfer ownership directly to a target identity ID).
  - Service `src/main/src/services/platform/UsernameMarketplaceService.ts`: orchestrates queries, fee + price credit checks (`price + feeReserve <= identityBalance`), and signing via `PlatformWorkerService`.
  - 5-layer IPC: `browseMarketplaceUsernames(walletId, query)`, `getUsernameMarketplaceDetail(walletId, normalizedLabel)`, `setUsernamePrice(walletId, identityId, documentId, priceCredits | null, password)`, `purchaseUsername(walletId, buyerIdentityId, documentId, priceCredits, password)`, `transferUsername(walletId, ownerIdentityId, documentId, recipientIdentityId, password)`.
- **Frontend Scope:**
  - **`DashPay` page (`components/pages/dashpay/Page.tsx`):**
    - Add **`Marketplace`** tab (`MarketplaceTab.tsx`): view toggle (`For Sale` / `All Names`), prefix search, paginated cards showing username, price in DASH + fiat, "Yours" badge, and "Sell a Username" button.
    - **`MarketplaceDetailModal.tsx` / detail view:** Full Document ID & Owner Identity ID (`HighlightedIdentifier`), current price, chronological trade history list, and context-aware actions (**Buy Username**, **Set / Update Price**, **Remove from Sale**, **Transfer Username**).
    - **`UsernamesTab.tsx`:** Add **Sell** and **Transfer** quick action buttons on owned usernames (with own-wallet identity picker or manual recipient identity ID in `TransferUsernameModal.tsx`).
- **Unit Tests:** `tests/unit/usernameMarketplace.test.ts` (credit-to-DASH price validation, `purchaseCredits` fee reserve math, list filtering/sorting, trade history formatting).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `dashpay-marketplace-list-{dark,light}.png` (Marketplace tab with for-sale username cards)
  - `dashpay-marketplace-detail-{dark,light}.png` (Name detail with trade history & Buy/List/Transfer actions)
- **DevTools Mock Snippet:** Mock `API.browseMarketplaceUsernames` & `API.getUsernameMarketplaceDetail` with stateful in-memory list/buy/transfer updates.

---

### 1.12 `governance-proposal-creation` — Governance Proposal Creation & Superblock Budget Clock
- **Wave / Batch:** Wave 1, Batch 4
- **Branch:** `feat/governance-proposal-creation`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-governance-proposal-creation`
- **Migration:** `0033_governance_proposals.ts`:
  - `my_proposals` (`wallet_id`, `id`, `proposal_hash`, `name`, `url`, `payment_address`, `payment_amount_duffs`, `payment_count`, `first_superblock_height`, `start_epoch`, `end_epoch`, `collateral_txid`, `govobj_hex`, `status`, `error`, `created_at`, `updated_at`).
  - Add `'my_proposals'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-governance/src/clock.rs`, `proposal.rs`, `validate.rs`, `params.rs`
  - `rust/crates/dw-engine/src/governance/proposals.rs`, `collateral.rs`
  - `apps/desktop/src/screens/masternodes/CreateProposalSheet.tsx`, `Mine.tsx`, `StatusItem.tsx`
  - `apps/desktop/src/governance/model.ts`
- **Backend Scope:**
  - Pure utilities `src/main/src/utils/governanceProposal.ts` & `src/main/src/utils/governanceClock.ts`:
    - Governance superblock cycle math (mainnet cycle = 16,616 blocks, testnet = 50 blocks; next superblock height, ETA, voting cutoff 1,662 blocks prior on mainnet, total superblock budget & % committed by passing proposals).
    - Proposal validation (name 1–40 chars `[a-zA-Z0-9_-]`, valid HTTP/HTTPS URL <= 255 chars, valid P2PKH/P2SH payment address, payment count 1..=12, start/end epoch calculation, canonical JSON `data_hex` serialization, Dash Core proposal hash `doubleSHA256(revision|time|dataHex)`).
    - 1 DASH collateral burn transaction (`OP_RETURN <32-byte proposalHash>` paying exactly `100_000_000` duffs).
  - DAO `src/main/src/database/ProposalDAO.ts`.
  - Extend `src/main/src/services/core/GovernanceService.ts` + `src/main/p2p/sync/governance.ts`:
    - `getGovernanceClockInfo(walletId)` (next superblock, voting cutoff, budget total/committed, upcoming superblock schedule).
    - `previewProposal(walletId, draft)` (validates fields, estimates 1 DASH collateral + L1 fee, returns `proposalHash` & epochs).
    - `createProposal(walletId, draft, password)` (broadcasts 1 DASH collateral burn tx, persists `my_proposals` row as `waiting_confirmations`).
    - Automatic background poller & manual `submitProposalObject(walletId, id)` (once collateral reaches 6 confirmations or ChainLock, broadcasts `govobj` via `lockPool` peers and transitions status to `submitted` / `active`).
  - 5-layer IPC: `getGovernanceClockInfo`, `getMyProposals`, `previewProposal`, `createProposal`, `submitProposalObject`, `dismissMyProposal`.
- **Frontend Scope:**
  - **`DAO` page (`components/pages/dao/Page.tsx` & `ProposalsTab.tsx`):**
    - Add **Governance Clock & Budget Bar** card above the proposals list (next superblock height + countdown, voting deadline status, visual budget progress bar showing committed vs available DASH).
    - Add **Create Proposal** primary button in `PageHeader` actions + **My Proposals** segment filter showing in-progress / submitted proposals with live confirmation progress and Resume/Submit action.
    - **`CreateProposalWizard.tsx`:** 3-step Masternodes-style wizard (1. Details: name & URL; 2. Payments: first superblock dropdown, payment count, DASH/fiat amount, payout address picker; 3. Review & Pay 1 DASH Collateral: full fee/burn summary, non-refundable 1 DASH notice, password confirm). Full `HighlightedIdentifier` for proposal hash & collateral txid.
- **Unit Tests:** `tests/unit/governanceProposal.test.ts` (canonical proposal JSON & hash vector, `OP_RETURN` burn output script, superblock cycle & voting cutoff calculations, field validation), `tests/api/myProposals.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `dao-governance-clock-{dark,light}.png` (DAO Proposals with Superblock Budget Clock & Create Proposal CTA)
  - `dao-create-proposal-wizard-{dark,light}.png` (Create Proposal wizard Step 2 & Review step)
- **DevTools Mock Snippet:** Mock `API.getGovernanceClockInfo` & `API.getMyProposals` with realistic cycle progress and a proposal awaiting confirmations.

---

### 1.13 `masternode-enhancements` — Rewards View, Batch Withdraw All, Watch-Only ProTx, Key Rotation & Shared Maintenance
- **Wave / Batch:** Wave 1, Batch 4
- **Branch:** `feat/masternode-enhancements`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-masternode-enhancements`
- **Migration:** `0034_masternode_enhancements.ts`:
  - `watched_masternodes` (`wallet_id`, `pro_tx_hash`, `label`, `added_at`; primary key `(wallet_id, pro_tx_hash)`).
  - `masternode_withdrawals` (`wallet_id`, `id`, `pro_tx_hash`, `identity_id`, `amount_credits`, `destination_address`, `status`, `transition_hash`, `error`, `created_at`, `updated_at`).
  - Add `'watched_masternodes'` and `'masternode_withdrawals'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-engine/src/masternodes/withdrawals.rs`, `follow.rs`, `protx/update.rs`, `shared/standby.rs`, `shared/key_change.rs`
  - `apps/desktop/src/screens/masternodes/Rewards.tsx`, `WithdrawAllSheet.tsx`, `ChangeKeysSheet.tsx`, `SharedMaintenance.tsx`, `tracking.tsx`
  - `apps/desktop/src/masternodes/withdrawAll.ts`, `changeKeys.ts`, `shared.ts`
- **Backend Scope:**
  - DAOs: `WatchedMasternodeDAO.ts`, `MasternodeWithdrawalDAO.ts`.
  - Extend `src/main/src/services/core/MasternodeService.ts` & `PlatformTransferService.ts`:
    - **Watch-Only ProTxHash:** `addWatchedMasternode(walletId, proTxHash, label?)`, `removeWatchedMasternode(walletId, proTxHash)` — merges watched ProTxHashes into `getMasternodes(walletId)` with `isWatchOnly: true`, adds them to `watchedProvidersOf` so P2P tracks status/payouts.
    - **EvoNode Rewards & Batch Withdraw All:** `getMasternodeRewardsSummary(walletId)` (reads Platform credit balances for all wallet EvoNode identities via `IdentityService`), `withdrawAllMasternodeRewards(walletId, items, destination, password)` (runs bounded concurrency withdrawals, persists `masternode_withdrawals` audit rows, continues remaining nodes if one fails), `getMasternodeWithdrawals(walletId, proTxHash?)`.
    - **Key Rotation Helper:** `previewMasternodeKeyRotation(walletId, proTxHash, nextKeys)` validating new owner/voting/operator/payout keys & estimating `ProUpRegTx` fee before signing.
    - **Shared Masternode Maintenance:** `createSharedStandbyDissolve(walletId, proTxHash, password)` (generates signed standby dissolve JSON bundle for export/backup), `inspectSharedStandbyFile(json)`, `broadcastSharedStandbyDissolve(walletId, json)` and collaborative operator/voting key-change envelope helpers.
  - 5-layer IPC: `addWatchedMasternode`, `removeWatchedMasternode`, `getMasternodeRewardsSummary`, `withdrawAllMasternodeRewards`, `getMasternodeWithdrawals`, `createSharedStandbyDissolve`, `inspectSharedStandbyFile`, `broadcastSharedStandbyDissolve`.
- **Frontend Scope:**
  - **`Masternodes` (`Page.tsx`, `NodesTab.tsx`, `NodeDetail.tsx`, `SharedTab.tsx`):**
    - Add **Watch ProTx** button & `WatchMasternodeModal.tsx` (enter 64-hex `ProTxHash` + optional label; displays `Watched` badge on list & detail rows).
    - Add **Rewards** column/chip on EvoNode rows in `NodesTab.tsx` + **Withdraw All Rewards** button in header opening **`WithdrawAllRewardsModal.tsx`** (selectable list of eligible EvoNodes with credit/DASH/fiat amounts, destination selector: each node's payout / wallet receive / custom address, single password confirmation, per-node live progress & partial-failure report).
    - Add **Rewards & Withdrawal History** card + **Rotate Keys** wizard button (`KeyRotationModal.tsx` with side-by-side current vs new keys & `HighlightedIdentifier`) on `NodeDetail.tsx`.
    - Add **Shared Maintenance** section (`SharedMaintenanceCard.tsx`) on shared `NodeDetail.tsx` for Standby Dissolve file create/export/verify/broadcast and collaborative key change.
- **Unit Tests:** `tests/unit/masternodeWithdrawAll.test.ts` (candidate selection, total credits math, partial failure isolation, watch-only ProTxHash validation, standby JSON schema), `tests/api/masternodeEnhancements.test.ts` (DAOs + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `masternodes-rewards-watch-{dark,light}.png` (Masternodes list with EvoNode rewards chips, Watched node badge, Withdraw All button)
  - `masternodes-withdraw-all-{dark,light}.png` (Withdraw All Rewards modal with multi-node review)
  - `masternodes-key-rotation-{dark,light}.png` (Key Rotation modal + Shared Standby maintenance card)
- **DevTools Mock Snippet:** Mock `API.getMasternodes`, `API.getMasternodeRewardsSummary`, and `API.withdrawAllMasternodeRewards` with 2 EvoNodes (with credit rewards), 1 Regular watched node, and 1 Shared node.

---

## 6. Detailed Feature Specifications — Wave 2

### 2.1 `coinjoin-mixing` — Native CoinJoin Mixing
- **Wave / Batch:** Wave 2, Batch 5
- **Branch:** `feat/coinjoin-mixing`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-coinjoin-mixing`
- **Migration:** `0035_coinjoin.ts`:
  - `coinjoin_settings` (`wallet_id`, `enabled`, `target_rounds`, `target_amount_duffs`, `multi_session`, `parallel_sessions`, `denomination_cap`, `salt_hex`, `updated_at`)
  - `coinjoin_utxo_rounds` (`wallet_id`, `txid`, `vout`, `denomination_duffs`, `rounds`, `is_collateral`, `updated_at`; primary key `(wallet_id, txid, vout)`)
  - Add `'coinjoin_settings'` and `'coinjoin_utxo_rounds'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-coinjoin/src/lib.rs`, `client.rs`, `denoms.rs`, `messages.rs`, `planner.rs`, `progress.rs`, `queue.rs`, `rounds.rs`, `bls.rs`, `status.rs`
  - `rust/crates/dw-engine/src/coinjoin.rs`
  - `apps/desktop/src/screens/coinjoin/CoinJoinPage.tsx`, `CoinJoinCard.tsx`, `MixAmountForm.tsx`, `MoveMixedSheet.tsx`, `CoinJoinExplainer.tsx`
  - `apps/desktop/src/screens/settings/CoinJoin.tsx`
- **Backend Scope:**
  - Pure utilities `src/main/src/utils/coinjoin.ts`: Dash Core denominations (`10.0001`, `1.00001`, `0.100001`, `0.0100001`, `0.00100001` DASH), exact dash-qt weighted mixing progress formula, per-wallet salt "fully mixed" coin-flip rule, denomination planner, and mixed-coin selection (no change output; excess becomes fee).
  - Utility process `src/main/p2p/coinjoin/`: wire codecs & session runner for `dsa`/`dsi`/`dsf`/`dss`/`dsc`/`dssu`/`dsq`/`dstx`/`senddsq` over `lockPool` / masternode peer connections, `dsq` BLS signature verification against proven masternode list, collateral tx construction, and `SIGHASH_ALL | SIGHASH_ANYONECANPAY` signing via main-process callback (never caching seed in `p2p/`).
  - Service `src/main/src/services/core/CoinJoinService.ts` + `CoinJoinDAO.ts`: off by default, enforces `>= 0.00140001 DASH` minimum balance, supports unlock-for-mixing-only session key scope, tracks live sessions per wallet, exposes mixed UTXOs to `CoreTransactionService` for Mixed-Only spends.
  - 5-layer IPC: `getCoinJoinStatus`, `getCoinJoinSettings`, `setCoinJoinSettings`, `startCoinJoinMixing`, `stopCoinJoinMixing`, `getMixedUtxos`.
  - App menu: add `Go > CoinJoin`.
- **Frontend Scope:**
  - Add compact **`CoinJoin`** sidebar item (`/coinjoin` -> `components/pages/coinjoin/Page.tsx`) following `MasternodesPage` aesthetic:
    - Opt-in **CoinJoin Explainer & Enable** card when disabled.
    - **Mixing Status Hero:** Mixed / Unmixed / Total balance, animated progress bar (exact weighted %), Target Amount & Rounds quick editor, **Start Mixing** / **Stop Mixing** buttons (prompts password for mixing-only unlock).
    - **Live Sessions Table:** Masternode IP:port, denomination, session state, round progress.
    - **Move Mixed Funds** modal & **Send** integration (`Send` gains a "Mixed Coins Only" source toggle showing leftover-as-fee warning and `>= 10` mixed-inputs privacy warning).
  - **`Settings > CoinJoin`** section: enable toggle, rounds (2–16, default 4), target amount (2–21M DASH), multi-session toggle, parallel sessions (1–10).
- **Unit Tests:** `tests/unit/coinjoin.test.ts` (golden progress % vectors, salt coin-flip rule, denomination breakdown, minimum balance gate, mixed-spend leftover fee calculation), `tests/api/coinjoin.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `coinjoin-setup-{dark,light}.png` (CoinJoin disabled/explainer state)
  - `coinjoin-active-{dark,light}.png` (Active mixing dashboard with progress bar, mixed balance, live sessions)
- **DevTools Mock Snippet:** Mock `API.getCoinJoinStatus` & `API.startCoinJoinMixing`/`stopCoinJoinMixing` with stateful live progress and active sessions.

---

### 2.2 `dex-swaps` — Explore Hub Shell & DEX Cross-Chain Swaps
- **Wave / Batch:** Wave 2, Batch 5
- **Branch:** `feat/dex-swaps`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-dex-swaps`
- **Migration:** `0036_dex_swaps.ts`:
  - `dex_orders` (`wallet_id`, `order_id`, `provider`, `direction`, `from_asset`, `from_chain`, `to_asset`, `to_chain`, `deposit_address`, `deposit_memo`, `refund_address`, `recipient_address`, `amount_in`, `expected_out`, `txid`, `status`, `expires_at`, `created_at`, `updated_at`).
  - Add `'dex_orders'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-app/src/api/dex/mod.rs`, `providers.rs`, `address.rs`, `known.rs`, `store.rs`
  - `apps/desktop/src/screens/dex/DexPage.tsx`, `apps/desktop/src/dex/*`
  - `apps/desktop/src/screens/explore/ExplorePage.tsx`
- **Backend Scope:**
  - Pure utils `src/main/src/utils/dex.ts`: asset catalog normalization, cross-chain address validation (BTC/ETH/SOL/NEAR/DASH/etc.), quote comparison (best output net of fees), quote expiry countdown.
  - Service `src/main/src/services/app/DexService.ts`:
    - Main-process `net.fetch` clients (no renderer fetches, zero API keys required):
      - **NEAR Intents 1Click** (`https://1click.chaindefuser.com/v0/tokens`, `POST /v0/quote`, `GET /v0/status`; optional `NEAR_INTENTS_JWT` bearer env var). Supports Buy DASH and Sell DASH.
      - **Maya Protocol** (`https://mayanode.mayachain.info/mayachain/pools`, `/quote/swap`, `/tx/...`). Supports Sell DASH.
    - For Sell DASH orders: builds, previews, and broadcasts the L1 DASH deposit tx directly from wallet (with `OP_RETURN` memo when Maya requires it) and saves the order in `DexOrderDAO`.
    - For Buy DASH orders: generates a fresh wallet receive address as destination, requests quote + external deposit address, persists order, and polls settlement status.
  - 5-layer IPC: `getDexAssets`, `getDexQuote`, `createDexSwapOrder`, `executeDexSellSwap`, `getDexOrders`, `refreshDexOrderStatus`.
  - App menu: add `Go > Explore` & `Go > Swap`.
- **Frontend Scope:**
  - Create lean **`Explore` Hub** (`src/renderer/src/pages/Explore.tsx`, `src/renderer/src/components/pages/explore/Page.tsx`) matching `MasternodesPage` underline-tab design with `Swap` as initial tab (slots ready for `Merchants`, `ATMs`, `Gift Cards`, `Buy Dash`). Add compact `Explore` sidebar item.
  - **`SwapTab.tsx`:** Buy/Sell DASH direction switcher, searchable external Asset + Chain picker, amount input with fiat equivalent & `Max`, live provider quote card (NEAR Intents vs Maya Protocol with rate, estimated time, fee breakdown, countdown timer), Sell confirmation modal (password + broadcast) or Buy deposit sheet (QR + full `HighlightedIdentifier` deposit address), and **Recent Swaps** status tracker.
- **Unit Tests:** `tests/unit/dex.test.ts` (NEAR & Maya quote parsing, address validation, expiry checks, best-quote ranking), `tests/api/dexOrders.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `explore-swap-quote-{dark,light}.png` (Swap tab with asset selector & live NEAR Intents / Maya quote)
  - `explore-swap-orders-{dark,light}.png` (Active/completed swap order tracker)
- **DevTools Mock Snippet:** Mock `API.getDexAssets`, `API.getDexQuote`, and `API.getDexOrders` for offline/testnet CDP testing (since NEAR Intents & Maya are mainnet-only).

---

### 2.3 `explore-directory` — Explore Merchants, ATMs Map & Buy Dash
- **Wave / Batch:** Wave 2, Batch 5 *(plugs into `Explore` hub; minimal overlap with `dex-swaps`)*
- **Branch:** `feat/explore-directory`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-explore-directory`
- **Migration:** None on `storage.db` (stores verified read-only directory DB under `dataPath('explore', '<network>.db')`).
- **`dashpay-desktop` References:**
  - `rust/crates/dw-explore/src/lib.rs`, `query.rs`
  - `rust/crates/dw-app/src/api/explore.rs`
  - `apps/desktop/src/screens/explore/Spend.tsx`, `Atms.tsx`, `BuyDash.tsx`, `MerchantDetail.tsx`, `DirectorySettings.tsx`, `map/PlaceMap.tsx`, `map/cluster.ts`
- **Backend Scope:**
  - Packages: add lightweight WinZip AES-256 zip extractor (e.g. `node-stream-zip` or `unzipper` / `@zip.js/zip.js`, verified via `yarn add` and unit test against DCG's archive format).
  - Service `src/main/src/services/app/ExploreDirectoryService.ts`:
    - Opt-in consent persisted in `dataPath('explore', 'consent.json')` (never contacts Firebase until user consents).
    - Downloads metadata + archive from `https://firebasestorage.googleapis.com/v0/b/dash-wallet-firebase.appspot.com/o/explore%2Fexplore-v4.db` (or `explore-v4-testnet.db`), checks size <= 64 MB, MD5, and `Data-Checksum`, unpacks AES-256 zip using `Data-Checksum` as password, validates SQLite schema, atomically swaps into `dataPath('explore', '<network>.db')`.
    - Read-only SQLite queries (`queryMerchants`, `queryAtms`, `getMerchantDetail`): text search, payment type (`dash`, `gift-card`), online vs physical, geo bounding box / radius sort.
    - Main-process logo & map-tile proxy (`fetchExploreLogo`, `fetchMapTile` with disk cache under `dataPath('explore-cache')` returning `data:` URLs so renderer CSP `default-src 'self'` is never weakened).
    - `openExploreExternal(action, itemId)` & `openBuyDashProvider(provider, network)`: opens verified website, `tel:`, maps directions, or Buy Dash site (Topper, Uphold, Coinbase, Kraken, Testnet Faucet) via `shell.openExternal` — never trusting raw URLs from renderer.
  - 5-layer IPC: `getExploreStatus`, `setExploreConsent`, `syncExploreDirectory`, `queryExploreMerchants`, `queryExploreAtms`, `getExploreMerchantDetail`, `fetchMapTile`, `openExploreAction`, `openBuyDashProvider`.
- **Frontend Scope:**
  - Plug 3 tabs into **`Explore` Hub**:
    1. **`MerchantsTab.tsx`:** Opt-in directory download card (if not consented), search bar, Online / Physical / Dash Direct / Gift Card filters, merchant cards with cached logos, and `MerchantDetailModal.tsx` (address, hours, website/call/directions actions).
    2. **`AtmsTab.tsx`:** Interactive zoom/pan Canvas/SVG cluster map (`PlaceMap.tsx` + `cluster.ts`) using main-process cached OSM tiles (with clean offline list-only fallback), Buy/Sell ATM filter, and ATM list/detail drawer.
    3. **`BuyDashTab.tsx`:** Swap shortcut hero, Testnet Faucet card (on testnet), Buy Dash provider rows (Topper, Uphold, Coinbase, Kraken — copies current receive address with toast before opening provider in system browser), and Find ATMs shortcut.
- **Unit Tests:** `tests/unit/exploreDirectory.test.ts` (Firebase metadata parser, bounding-box & Haversine distance sorting, map marker clustering, Buy Dash URL allowlist).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `explore-merchants-{dark,light}.png` (Merchants list + search/filters)
  - `explore-atms-map-{dark,light}.png` (ATMs tab with map clusters & list)
  - `explore-buy-dash-{dark,light}.png` (Buy Dash tab with providers & faucet)
- **DevTools Mock Snippet:** Mock `API.getExploreStatus`, `API.queryExploreMerchants`, and `API.queryExploreAtms` with sample merchants and ATM pins so screenshots work cleanly even without downloading the 14 MB Firebase DB.

---

### 2.4 `gift-cards` — Unified Gift Cards (CTX, PiggyCards, CardsRelay, Bitrefill) & Barcodes
- **Wave / Batch:** Wave 2, Batch 5
- **Branch:** `feat/gift-cards`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-gift-cards`
- **Migration:** `0037_gift_cards.ts`:
  - `gift_card_accounts` (`wallet_id`, `provider`, `email`, `encrypted_tokens`, `updated_at`; primary key `(wallet_id, provider)`)
  - `gift_card_orders` (`wallet_id`, `order_id`, `provider`, `merchant_id`, `merchant_name`, `face_cents`, `currency`, `dash_duffs`, `discount_bps`, `txid`, `status`, `encrypted_redemption`, `created_at`, `updated_at`; primary key `(wallet_id, provider, order_id)`)
  - Add `'gift_card_accounts'` and `'gift_card_orders'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `rust/crates/dw-app/src/api/gift_cards/mod.rs`, `ctx.rs`, `piggy.rs`, `cardsrelay.rs`, `bitrefill.rs`, `store.rs`, `logo.rs`
  - `apps/desktop/src/screens/giftCards/GiftCards.tsx`, `AccountForms.tsx`, `Checkout.tsx`, `PurchasePane.tsx`, `OrderPane.tsx`, `RedeemCard.tsx`, `Barcode.tsx`, `linearBarcode.ts`
- **Backend Scope:**
  - Pure utils `src/main/src/utils/giftCards.ts`: unified merchant catalog merge (matches brands across enabled providers, calculates effective discount net of PiggyCards 1.5% service fee, selects best offer automatically, validates fixed/range denominations up to $2,500) + `src/renderer/src/utils/linearBarcode.ts` (pure SVG encoders for Code 128, EAN-13, UPC-A, plus QR via `react-qr-code`).
  - Main-process provider clients (`src/main/src/services/app/giftCards/`):
    - `CtxClient.ts` (`https://spend.ctx.com/` / `staging.spend.ctx.com/`, `clientId: 'dcg_ios'`, email OTP auth, BIP-21/BIP-70 invoice).
    - `PiggyCardsClient.ts` (`https://api.piggy.cards/dash/v1/`, mainnet-only, email OTP auth, catalog + order).
    - `CardsRelayClient.ts` (`https://api.cardsrelay.com/` / staging, `X-Client-Id: dcg_desktop`, email 6-digit code auth).
    - `BitrefillClient.ts` (`https://api.bitrefill.com/mcp`, OAuth 2.1 PKCE via localhost loopback callback + dynamic registration at `oauth/mcp`).
  - Service `src/main/src/services/app/GiftCardService.ts` + `GiftCardDAO.ts`: all 4 providers **off by default** (opt-in toggles in `preferences.json`), tokens & redeemed codes encrypted via `safeStorage` / wallet-derived key, invoice verification (validates returned `dash:` address & exact duffs before wallet signs & broadcasts), order polling & redemption retrieval.
  - 5-layer IPC: `getGiftCardProviders`, `setGiftCardProviderEnabled`, `giftCardRequestAuthCode`, `giftCardVerifyAuthCode`, `giftCardStartBitrefillOAuth`, `giftCardSignOut`, `getGiftCardCatalog`, `createGiftCardQuote`, `purchaseGiftCard`, `getGiftCardOrders`, `refreshGiftCardOrder`.
- **Frontend Scope:**
  - Plug **`GiftCardsTab.tsx`** into **`Explore` Hub**:
    - Clean opt-in setup card when no provider is enabled (with per-provider switches for CTX, PiggyCards, CardsRelay, Bitrefill + sign-in modal).
    - Unified searchable merchant grid with best-discount badges, favorites star, category filter, and **My Orders** sub-view.
    - **`GiftCardCheckoutModal.tsx`:** Fixed/custom USD amount picker, provider badge & effective discount breakdown, live DASH quote, password confirmation & wallet payment.
    - **`GiftCardRedeemModal.tsx`:** Displays claim code, PIN, instructions, claim link, and scannable **SVG Barcode** (Code 128 / EAN-13 / UPC-A / QR) with copy buttons.
- **Unit Tests:** `tests/unit/giftCards.test.ts` (catalog merge & best-discount selection, PiggyCards fee deduction, denomination bounds), `tests/unit/linearBarcode.test.ts` (Code 128 / EAN-13 / UPC-A check digits & bar patterns), `tests/api/giftCards.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `explore-gift-cards-catalog-{dark,light}.png` (Unified merchant catalog with discount chips & provider badges)
  - `explore-gift-cards-redeem-{dark,light}.png` (Redeemed gift card modal showing barcode, code, PIN)
- **DevTools Mock Snippet:** Mock `API.getGiftCardProviders`, `API.getGiftCardCatalog`, `API.createGiftCardQuote`, and `API.getGiftCardOrders` with realistic merchants and a redeemed Code-128 barcode gift card.

---

### 2.5 `walletconnect-v2` — WalletConnect v2 Protocol
- **Wave / Batch:** Wave 2, Batch 6
- **Branch:** `feat/walletconnect-v2`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-walletconnect-v2`
- **Migration:** `0038_walletconnect.ts`:
  - `walletconnect_sessions` (`wallet_id`, `topic`, `peer_name`, `peer_url`, `peer_description`, `peer_icon`, `chains_json`, `methods_json`, `encrypted_session_blob`, `expiry`, `created_at`; primary key `(wallet_id, topic)`).
  - Add `'walletconnect_sessions'` to `WALLET_SCOPED_TABLES`.
- **`dashpay-desktop` References:**
  - `docs/walletconnect.md`
  - `rust/crates/dw-walletconnect/src/client.rs`, `protocol.rs`, `relay.rs`, `requests.rs`, `uri.rs`
  - `rust/crates/dw-app/src/api/walletconnect.rs`
  - `apps/desktop/src/walletconnect/WalletConnectPage.tsx`, `ProposalSheet.tsx`, `model.ts`
- **Backend Scope:**
  - Packages: add `@walletconnect/sign-client` (or `@reown/walletkit`) in main process via `yarn add` (check Electron Node 22 compatibility).
  - Service `src/main/src/services/platform/WalletConnectService.ts` + `WalletConnectDAO.ts`:
    - Reads Reown Project ID from `preferences.json` (`walletConnectProjectId`) or `process.env.WALLETCONNECT_PROJECT_ID`; disabled by default with explicit opt-in toggle.
    - Supports Windows, macOS, and Linux (session keys encrypted with `safeStorage` in SQLite `walletconnect_sessions`).
    - Handles CAIP-2 chains (`dashevo:dash-testnet-51`, `dashevo:evo1`, `bip122:...`), enforces active network match (rejects mismatched network proposals with code `5100`).
    - Supported JSON-RPC methods: `dashevo_getIdentities` (public identity IDs + usernames only) and `dashevo_appConnect` (bridges directly to `DashPaySocialService` App Connect approval flow). Explicitly rejects `dashevo_signStateTransition` / unsupported methods with code `5101`. Rejects expired/denied requests with `8000` / `5000`.
    - Cleanly disconnects & notifies peers (`wc_sessionDelete`, code `6000`) on wallet lock, switch, or delete.
  - 5-layer IPC: `getWalletConnectStatus`, `setWalletConnectConfig`, `pairWalletConnectUri`, `approveWalletConnectProposal`, `rejectWalletConnectProposal`, `disconnectWalletConnectSession`, `getWalletConnectSessions`, `getPendingWalletConnectRequests`, `respondWalletConnectRequest`.
  - App menu: add `Tools > WalletConnect`.
- **Frontend Scope:**
  - Add compact **`WalletConnect`** sidebar item (`/walletconnect` -> `components/pages/walletconnect/Page.tsx`) following `MasternodesPage` styling:
    - Setup/Configuration card when disabled or Project ID is missing (toggle + Project ID input + link to Reown Cloud).
    - **Pair dApp** bar: paste `wc:` v2 URI or open QR Scanner (`QrScanModal`).
    - **Active Sessions** list: dApp icon/name/origin, connected chains & methods, expiry, Disconnect button.
    - **`WalletConnectProposalModal.tsx`:** Displays dApp metadata, requested chains/methods, explicit "Domain unverified" caution notice, identity selector, Approve / Reject buttons.
    - Pending request banner routing `dashevo_appConnect` requests into `AppConnectModal`.
- **Unit Tests:** `tests/unit/walletConnect.test.ts` (WC v2 URI validation, CAIP-2 chain matching, method allowlist & error codes `5000`/`5100`/`5101`/`8000`), `tests/api/walletConnect.test.ts` (DAO + `deleteWallet` cascade).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `walletconnect-setup-{dark,light}.png` (Unconfigured / Project ID setup state)
  - `walletconnect-sessions-{dark,light}.png` (Active sessions + Pair URI bar)
  - `walletconnect-proposal-{dark,light}.png` (Incoming session proposal approval modal)
- **DevTools Mock Snippet:** Mock `API.getWalletConnectStatus`, `API.getWalletConnectSessions`, and `API.pairWalletConnectUri` triggering a realistic sample dApp proposal modal without needing a live Reown Project ID.

---

### 2.6 `hardware-wallet-trezor` — Hardware Wallet Support (Trezor Model One & Model T)
- **Wave / Batch:** Wave 2, Batch 6
- **Branch:** `feat/hardware-wallet-trezor`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-hardware-wallet-trezor`
- **Migration:** `0039_hardware_wallets.ts`:
  - Alter `wallet` table: add nullable columns `device_type` (`'trezor_one' | 'trezor_t' | null`), `device_fingerprint` (`text`), `is_watch_only` (`boolean default false`). (Rows live in `wallet`, already cleaned up by `deleteWallet`.)
- **`dashpay-desktop` References:**
  - `docs/hardware-wallets.md`
  - `rust/crates/dw-hw/src/lib.rs`, `proto.rs`, `wire.rs`, `transaction.rs`, `unlock.rs`
  - `rust/crates/dw-engine/src/trezor.rs`, `send/psbt/hardware.rs`
  - `apps/desktop/src/components/TrezorPrompt.tsx`, `trezorEntry.ts`, `screens/pay/trezor.ts`
- **Backend Scope:**
  - Packages: evaluate & add `@trezor/connect-common` + `usb` / `node-hid` (or pure-TS Trezor USB HID protobuf framing over `node-hid` matching `dw-hw/src/proto.rs` — zero proprietary API key, direct native USB transport in main process).
  - Pure utility `src/main/src/utils/trezorProto.ts`: protobuf message codecs for `Initialize`, `GetPublicKey`, `GetAddress`, `SignTx` / `TxRequest` / `TxAck`, `SignMessage`, `PinMatrixRequest` / `PinMatrixAck`, `PassphraseRequest` / `PassphraseAck`, `ButtonRequest`, and local signature/tx verification (`m/44'/5'/0'` mainnet, `m/44'/1'/0'` testnet; P2PKH <= 128 inputs/outputs, `SIGHASH_ALL`, streams full prevtx).
  - Service `src/main/src/services/core/TrezorService.ts`:
    - Device discovery & single-request mutex with 15-minute session timeout & cancellation.
    - Interactive PIN matrix & passphrase promise bridge (main process emits prompt events -> renderer submits PIN positions or passphrase -> never logged or saved).
    - `pairTrezorAccount(network, label)`: reads account xpub, displays first address on device for user confirmation, persists hardware wallet row (`is_watch_only = true`, `device_type`, `xpub` — no seed!).
    - `verifyTrezorAddress(walletId, addressIndex)`: displays receive address on Trezor screen.
    - `signTrezorTransaction(walletId, psbtOrTx)` & `signTrezorMessage(walletId, address, message)`.
  - 5-layer IPC: `listConnectedTrezorDevices`, `pairTrezorWallet`, `verifyTrezorAddress`, `signTrezorTransaction`, `signTrezorMessage`, `submitTrezorPin`, `submitTrezorPassphrase`, `cancelTrezorRequest`, `getTrezorPromptState`.
- **Frontend Scope:**
  - **`Settings > Hardware Wallets` & Onboarding / Add Wallet:** "Connect Hardware Wallet (Trezor)" flow showing supported models (Model One / Model T), USB status, interactive **`TrezorPromptModal.tsx`** (Model One 3x3 scrambled PIN matrix grid, optional hidden-wallet passphrase entry, "Confirm on your Trezor device" visual instruction, full first-address comparison via `HighlightedIdentifier`).
  - **`Receive`:** Add "Verify on Trezor" button beside address when active wallet is a Trezor wallet.
  - **`Send` & `Tools > PSBT` & `Tools > Sign & Verify`:** Detect hardware wallet and route signing to **Confirm on Trezor** (with clear notice that Platform/Shielded/CoinJoin require a software wallet).
- **Unit Tests:** `tests/unit/trezorProto.test.ts` (wire packet chunking/dechunking, `SignTx` request/ack state machine, DIP2 prevtx extra-payload streaming, PIN matrix mapping, local tx reconstruction verification).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `hardware-trezor-setup-{dark,light}.png` (Connect Trezor / Hardware Wallet setup panel)
  - `hardware-trezor-pin-confirm-{dark,light}.png` (Trezor PIN matrix & on-device confirmation modal)
- **DevTools Mock Snippet:** Mock `API.listConnectedTrezorDevices`, `API.pairTrezorWallet`, and `API.getTrezorPromptState` simulating a connected Trezor Model T / Model One PIN & confirm flow for CDP screenshots.

---

### 2.7 `i18n-updates-support` — Multi-Language i18n, Display Units, App Updates, Protocol Advisory & Support Report
- **Wave / Batch:** Wave 2, Batch 6
- **Branch:** `feat/i18n-updates-support`
- **Worktree:** `C:\Users\Administrator\Downloads\temp-stuff\dash-desktop-wallet-i18n-updates-support`
- **Migration:** None (uses `preferences.json`: `language` already exists; add `displayUnit`, `updateCheckEnabled`, `updateChannel`).
- **`dashpay-desktop` References:**
  - `apps/desktop/src/i18n/core.ts`, `en.ts`, `locales.ts`, `locales/{ar,de,es,fr,it,ja,ko,pt,ru,tr,zh}.ts`, `index.tsx`
  - `rust/crates/dw-units/src/lib.rs`, `apps/desktop/src/format/display.ts`
  - `rust/crates/dw-app/src/updates.rs`, `apps/desktop/src/screens/settings/Updates.tsx`
  - `apps/desktop/src/protocol/advisory.ts`, `screens/ProtocolAdvisoryBanner.tsx`
  - `apps/desktop/src/app/supportReport.ts`, `screens/settings/About.tsx`
- **Backend Scope:**
  - Extend `src/main/src/constants/app.ts` (`SUPPORTED_LANGUAGES` expanded to 12 locales: `en`, `es`, `pt-BR`, `de`, `fr`, `it`, `ru`, `tr`, `zh-Hans`, `ja`, `ko`, `ar`) and `src/main/src/preferences/general.ts` (add `displayUnit: 'DASH' | 'mDASH' | 'uDASH' | 'duffs'`, `updateCheckEnabled: boolean`, `updateChannel: 'stable' | 'candidate'`).
  - Pure utils `src/main/src/utils/updateVersion.ts` (semver compare, stable vs pre-release filtering) and `src/renderer/src/utils/supportReport.ts` (strict regex redaction of xpubs, WIF keys, 32+ hex hashes, Bech32/Base58 addresses, URIs, emails, `@usernames`, IPv4/IPv6, OS paths, and DASH amounts) and `src/renderer/src/utils/displayUnits.ts` (exact `DASH` / `mDASH` / `µDASH` / `duffs` + testnet `t`-prefix formatting).
  - Service `src/main/src/services/app/UpdateService.ts`: opt-in main-process `net.fetch` to `https://api.github.com/repos/pshenmic/dash-desktop-wallet/releases`, compares against `app.getVersion()`, caches result, exposes protocol compatibility check (`supportedProtocolVersion` vs peer/Platform version).
  - 5-layer IPC: `setDisplayUnit`, `getUpdateSettings`, `setUpdateSettings`, `checkForUpdates`, `getProtocolCompatibility`.
  - App menu: add `Help > Check for Updates…` and `Help > Generate Support Report…`.
- **Frontend Scope:**
  - **i18n Provider (`src/renderer/src/contexts/I18nContext.tsx`):** Loads selected locale from `API.getPreferences().general.language`, falls back cleanly to English for any untranslated key, sets `document.documentElement.lang` and `document.documentElement.dir = 'rtl'` for Arabic (`ar`), and localizes Sidebar, App Shell, Settings, Common actions, and key Page Headers across all 12 shipped locales.
  - **`Settings` page:** Add **Language** selector (12 locales with native names), **Display Unit** segmented control (`DASH` / `mDASH` / `µDASH` / `duffs`), and **Updates & Support** section (Auto-check toggle, Release Channel toggle `Stable` / `Release Candidates`, "Check for Updates" button with update status/download link, "Generate Support Report" button opening **`SupportReportModal.tsx`** showing the fully redacted text + Copy & Save to File).
  - **`Layout.tsx`:** Mount dismissible **`ProtocolAdvisoryBanner.tsx`** (when network protocol version exceeds supported version) and **`UpdateAvailableBanner.tsx`** (when a newer release is found).
- **Unit Tests:** `tests/unit/i18n.test.ts` (locale fallback, interpolation, RTL detection, key coverage), `tests/unit/displayUnits.test.ts` (all 4 units on mainnet & testnet, precision preservation), `tests/unit/supportReport.test.ts` (verifies every secret/address/hash/IP/path/amount pattern is redacted), `tests/unit/updateVersion.test.ts` (semver stable vs rc comparison).
- **Live CDP Verification & Screenshots (Dark + Light):**
  - `settings-i18n-units-{dark,light}.png` (Settings showing Language selector, Display Units, Updates & Support)
  - `i18n-rtl-arabic-{dark,light}.png` (App rendered in Arabic `dir="rtl"` verifying layout integrity)
  - `support-report-modal-{dark,light}.png` (Redacted Support Report modal + Protocol Advisory banner)
- **DevTools Mock Snippet:** Mock `API.checkForUpdates` & `API.getProtocolCompatibility` to preview both the Update Available and Protocol Advisory banners live in CDP.
