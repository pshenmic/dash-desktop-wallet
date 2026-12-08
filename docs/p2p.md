# p2p invariants (`src/main/p2p/`)

Four directories, split by what a thing *is*, not what it is about. `utils/` is
pure functions (byte order, x11, pow, header validation, locators) and `store/`
is chain.db plus the in-memory structures over it; neither knows a peer exists.
`net/` (pools, broadcast, peer selection) imports nothing. `sync/` is the only
layer that touches the others, and the only one holding timers and retry state.
`index.ts` is the IPC adapter and holds no logic.

Things the code cannot tell you, and that a plausible-looking change breaks:

- **chain.db is network-scoped and nothing under `p2p/` opens SQLite.** Wallet
  state arrives in the `start` command (`seedUtxos`, `cfilterCursor`) and leaves
  as `blockApplied` / `cursorAdvanced` for main to persist.
- **Only a scan may raise a cursor.** A `null` `cfilterCursor` means genesis. A
  new-address floor (`addWatchAddresses`'s `fromHeight` — a DashPay chain's
  contact-request height) may lower an existing cursor, never create one: on a
  wallet that has never scanned it would start the first scan above the wallet's
  older history, which then never loads.
- **The cfilter drain stays synchronous.** `applyBlock` only emits, so there is
  nothing to wait for. One socket read dispatches several blocks in a row: an
  `await` between applies defers the rest of the drain past that read, the
  blocks it delivers meanwhile land on a drain already in progress, and their
  own `maybeDrainAndFinish` calls return on `draining`. Nothing re-triggers the
  drain, so the matched blocks sit unapplied and the scan stays on 'syncing'
  until the next tip extension.
- **An address belongs to exactly one pool.** `PoolService.takeAddresses()`
  *moves* rather than copies, because a node dialled twice from one host drops
  both connections.
- **A pool resting under its ready target is intended.** Dead gossip addresses
  are the majority, and their socket setup and teardown run on the thread
  parsing sync responses. Do not fix it by dialling harder.
- **One ready peer is not discovery.** A VPN's fake-IP DNS resolves every seed
  to one address; that peer completes the handshake, gossips nothing, and the
  pool then sits on it while looking alive. Below `POOL_FALLBACK_MIN_READY` the
  built-in list is dialled once — the one source that needs neither DNS nor a
  peer's `addr` reply.
- **A broadcast on a pool too small to spare a witness settles on delivery.**
  With `minPeerAcks + 1` peers or fewer, reserving a witness would leave the tx
  unannounced, and Core never relays it back to the peer that announced it, so
  no evidence beyond the write can exist. Waiting instead fails sends that did
  reach the network.
- **No hardcoded block hashes.** Trust anchors come from `cfcheckpt` or
  `GENESIS`; do not add a checkpoint table.
- **x11 comes from `crypto-toothpick`** (native, WASM fallback) and resolves its
  addon at runtime, so it must stay in `external` in `electron.vite.config.ts`.
  Digests are in wire byte order — convert with `byteOrder.ts`.
- **`FilterMatcher` caches the watch set natively**, so anything mutating
  `WatchSet.items` must leave `revision` bumped.

## Trust anchors and block contents

- **A cfcheckpt vector is checked for length before anything trusts it.** The
  stop hash covers exactly `stopHeight / 1000` anchors; a short one — an empty
  one most of all — leaves every check under it comparing against nothing and
  passing. Agreement across peers is preferred but cannot be required: some +CF
  peers never answer `getcfcheckpt` at all, so one uncontradicted answer
  proceeds with a warning, while contradicting answers keep asking rather than
  picking a side. A pinned pool takes that answer at once — waiting out the race
  would wait on a peer that cannot join.
- **The filter-header walk starts at the checkpoint below the scan cursor, not
  at genesis**, and the scan holds at any height with no filter header. A
  cursor rewound below that checkpoint (new addresses, a followed masternode)
  therefore has to restart the walk from its own checkpoint, or the scan waits
  forever without a log line. A full filter-header cache hides this.
- **A ChainLock is a statement about a block, not about a height.** `clsig`
  carries the locked hash. Flooring the reorg depth on the height alone pins us
  to whatever branch we happen to hold there, and since the floor then sits at or
  above our tip, every fork is refused and nothing can correct it afterwards —
  restarts included. The hash is compared with ours at that height: matching
  raises `finalityHeight`, differing rewinds, and a lock above our tip is held
  until the tip reaches it. `finalityHeight` only ever names a height we checked.
- **The getheaders locator is never clamped by the ChainLock height.** Locks run
  at or one behind the tip in normal operation, so clamping leaves a locator of
  one hash — our own tip, the single hash a peer that left our branch cannot
  place. It answers from genesis instead, and `ChainWindow.floor()` exists to
  stop that.
- **A batch anchored where we have never been is an answer, not silence.**
  Leaving that peer in the race reads as unresponsive, marks the peers that did
  answer silent, and re-asks the same orphan tip every `HEADER_SYNC_TIMEOUT_MS`
  for as long as the wallet runs. `ORPHAN_VOTE_PEERS` of them rewind a reorg
  window instead — the only signal there is when a lost branch still validates
  and still carries work. Capped by the ready pool, or a pinned one peer wide
  could never reach the quorum and would stay stuck.
- **A block hash proves the header, not the transactions under it.**
  `block.hash()` covers the 80 bytes alone, so a fetched block is checked
  against its merkle root (`utils/merkle.ts`) before it is applied, and refused
  where a duplicated odd tail lets a second transaction list reach that root.

## Masternode list (`sync/providerRegistry.ts`)

- **The wallet's masternodes come from a list proven against our own header
  chain**, never from the DAPI-url refresh's check alone: the header at the
  coinbase height must hash to the diff's block, carry the coinbase's merkle
  root, and that coinbase's `merkleRootMNList` must cover every entry.
- **The list follows the tip block by block, as a diff.** The full list
  (~500 KB mainnet) is asked once, of one peer at a time with another after
  `MNLIST_REPLY_TIMEOUT_MS`; then each new tip asks several peers for the diff
  from the block the list is proven at (a few KB), applies it, and proves the
  result the same way; the quorums ride the same diff. Only a rewind below that
  block asks for the full list again. A diff based on a list already replaced
  is dropped, since several peers answer each ask.
- **Which nodes still exist comes from the lock pool, in both modes.** Every
  list proven at the tip, and every full list the hourly DAPI-url refresh
  verifies (rpc mode has no chain to follow), goes to main as its set of
  proTxHashes (`listedMasternodes`), once, with when that list was asked for
  (kept per block hash; 0 for one nobody asked for, which can drop no node). A
  block that changed no node sends nothing, since main rediscovers on every list.
  The same message says whether v24 is active — Core requires coinbase payload
  version 4 exactly then — which decides an Evo service update's version: v24
  refuses one below v3 and nothing before it accepts v3. Dashscan keeps
  the row of a node whose collateral was spent, frozen in its last state, so
  discovery drops an owned node once a list asked for after the node was first
  seen does not carry it; one missing from an older list makes main send
  `refreshMasternodes`, which asks at the newest announced block. A ProUpRegTx,
  ProUpServTx or ProUpRevTx is refused for a node that list does not carry —
  Core drops it as `bad-protx-hash`, and peers send no reason.
- **A list entry has no owner key, collateral or payout.** Those live only in the
  ProRegTx, read once from the block at `height(confirmedHash) − N` (Core's
  `nMasternodeMinimumConfirmations`: 15 mainnet, 1 testnet) and kept in chain.db
  under `r:`. The tx is accepted only if its hash is the proTxHash; a node whose
  ProRegTx is not there is skipped, never guessed.
- **A shared registration carries its share table.** The index keeps each
  share's owner address and amount, and the owner search matches them too — a
  shared node has no top-level owner key. Entries indexed before the share table
  was kept are read again once.
- **The type comes from the ProRegTx when it is known.** Core resets a banned
  evonode's operator state and its entry drops to version 1, which reads as
  Regular.
- **A payout changed after registration is only known for the wallet's own
  nodes**: their proTxHashes are in the filter watch set, since Core puts a
  ProUpRegTx's proTxHash in the block filter. A node the wallet starts following
  rewinds the scan to its registration once.

## Governance (`sync/governance.ts`, `sync/voteRelay.ts`)

- **Proposals and votes come from peers with `govsync`, in p2p mode only**, and
  live in chain.db (`g:` objects, `v:<proposal>:` votes). Main's reads answer
  what the child last sent and never fetch; `refreshGovernance`, from the
  discovery tick and the renderer, is what asks (a proposal's votes only when
  it names one). rpc mode reads Dashscan
  and never asks a peer. dash-core-p2p parses `govsync`, `govobj` and
  `govobjvote` natively into the SDK's governance types, and the pool forwards
  them like any other command; a payload it cannot parse never reaches sync.
- **Core scores a peer that asks twice within an hour**, for the list or for one
  proposal's votes, so who was asked when is persisted and no peer is asked
  twice in that hour. A sync counts as done only once it is answered: until
  then other peers are asked, a reply window apart. `GovSyncMessage` defaults
  the bloom filter per request: an empty one for the object list, a one-byte
  filter beside a proposal hash, which Core reads as a fetch of the object
  alone.
- **Nothing checks a proposal's collateral**, so one peer could invent one: an
  object is fetched once `PROPOSAL_ANNOUNCERS` hosts announced it (fewer only
  when the pool holds fewer; counted by host, so a reconnect is not a second
  one). A vote whose signature recovers to no key is not
  kept, and a proposal holds at most `PROPOSAL_VOTES_MAX`.
- **A vote counts only where its signature recovers to the node's current voting
  key**, the node found by collateral outpoint in the proven list. Mainnet signs
  a message (`txid-vout|parent|signal|outcome|time`), testnet the hash.
- **A vote goes out as an `inv`, and only a peer's `getdata` gets the vote**:
  Core drops one it neither requested nor saw announced. It also drops a node's
  new vote within an hour of its last on the same proposal, and says nothing —
  so main refuses that case first, as Core's own wallet does, and the relay then
  sends each peer that took the vote a `getdata` for it. Core serves a vote only
  from the ones it kept, so a peer serving it back is the proof, and only then
  is our vote counted locally.
- **A proposal is dropped once its end is a superblock cycle behind**, on open
  and in what the providers answer: no superblock left can pay it.

## Difficulty (`utils/difficulty.ts`)

- **Every header's `nBits` is checked against the retarget rule for its era**:
  interval retarget, then KGW, then DGW v3, at the heights in `constants.ts`.
  Three things there look like bugs and are not. The interval retarget spans the
  full interval except at its very first application (Litecoin's correction to
  Bitcoin's off-by-one). Mainnet at or below `DGW_TOLERANCE_HEIGHT` is checked
  against a ±50% band, not for equality, because DGW v1/v2 ran in x87
  `long double` — Dash Core does the same in `ContextualCheckBlockHeader`. And
  testnet has *two* min-difficulty rules with different thresholds, one either
  side of `KGW_ACTIVATION_HEIGHT`.
- **Difficulty is a relative rule, not a trust anchor.** It makes a cheap tail
  spliced onto the real chain unmineable at any depth, which the
  `REORG_MAX_DEPTH` work comparison only covered near the tip. It does not stop
  a chain fabricated from genesis at `POW_LIMIT`.
- **v3 crosses to `crypto-toothpick` once per batch, never per header**
  (`expectedBitsForRange`). A per-block call costs the WASM fallback ~30s over a
  sync. The era dispatch, the min-difficulty branch and `bitsAccepted` stay in
  JS — the last two because they read each header's own gap and a `double`.
- **`DifficultyWindow` is not `ChainWindow`** — far deeper, and seeded with
  blocks 0 and 1, which never arrive over the wire because `GENESIS` anchors the
  chain at height 1.
