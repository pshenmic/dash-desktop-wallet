import { Network } from '../../types/Network'
import { WalletDAO } from '../../database/WalletDAO'
import { IdentityDAO } from '../../database/IdentityDAO'
import { ShieldedNoteDAO } from '../../database/ShieldedNoteDAO'
import { PersistNote } from '../../types/ShieldedNote'
import { ShieldedPoolDAO } from '../../database/ShieldedPoolDAO'
import { ShieldedAddressDAO } from '../../database/ShieldedAddressDAO'
import {SHIELDED_TRANSITION_TYPES} from '../../constants/platformExplorer'
import {ShieldedSend} from '../../types/PlatformTransaction'
import { unlockWallet, withUnlockedWallet, zeroSeed } from '../../utils/walletSeed'
import { UnlockedWallet } from '../../types/UnlockedWallet'
import {SHIELDED_ADDRESS_WINDOW} from '../../constants/addresses'
import {CREDITS_PER_DUFF, MAX_SPEND_NOTES, SHIELDED_NOTES_FETCH_BATCH} from '../../constants/credits'
import { identityPath } from '../../utils/identityKeys'
import { findNextIdentityIndex } from '../../protocol/identityScan'
import {coreFeePerByte} from '../../utils/coreFeeRate'
import {platformAccountXpub, platformAddressDeriver} from '../../utils/platformAddress'
import {shieldedAddressDeriver} from '../../utils/shieldedAddress'
import {runAddressWindow} from '../../utils/addressWindow'
import {AddressWindowStore, DerivedAddress, UsageOracle} from '../../types/AddressWindow'
import {ShieldedAddressRow} from '../../types/ShieldedAddress'
import {Preferences} from '../../preferences'
import { creditsAfterFee, lockedDuffsFor } from '../../utils/assetLockTx'
import { PlatformWorkerService } from './PlatformWorkerService'
import {
  ShieldedNoteInfo,
  ShieldedPoolInfo,
  ShieldedNotesInfo,
  ShieldedSpendPlan,
  ShieldedSpendRequest,
  ShieldedStatus,
  ShieldedSyncPhase,
  ShieldedSyncState,
} from '../../types/Shielded'
import {OperationFee} from '../../types/Fee'
import {
  NoteSelectionResult,
  SelectableNote,
  ShieldedSpendSource,
  SpendFeeForCount,
} from '../../types/ShieldedNoteSelection'
import {
  bundleActions,
  maxSpendableCredits,
  selectableNotes,
  selectSpendNotes,
} from '../../utils/shieldedNoteSelection'
import {requireWallet} from '../../utils/requireWallet'
import {
  PlatformPayload,
  PlatformPhase,
  PoolSpendOperation,
} from '../../../platform/types/messages'
import {AssetLockFundingRow, FundingContext, FundingRequest, FundingTransition} from '../../types/AssetLock'
import {Logger} from '../../utils/logger'

const log = new Logger('shielded')

type SpendPayload = PlatformPayload<'spend'>

const hexOf = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')

function syncPhase(phase: PlatformPhase): ShieldedSyncPhase | null {
  return phase === 'recovering' ? 'recovering' : null
}

export class ShieldedService {
  private walletDAO: WalletDAO
  private identityDAO: IdentityDAO
  private shieldedNoteDAO: ShieldedNoteDAO
  private shieldedPoolDAO: ShieldedPoolDAO
  private shieldedAddressDAO: ShieldedAddressDAO
  private platform: PlatformWorkerService
  private preferences: Preferences
  private notesSynced?: (walletId: string) => void
  private syncStates = new Map<string, ShieldedSyncState>()
  private addresses = new Map<string, string[]>()
  private noteFetches = new Map<Network, Promise<void>>()
  private feeCurves = new Map<string, bigint[]>()
  private addQueue = new Map<string, Promise<unknown>>()

  constructor(walletDAO: WalletDAO, identityDAO: IdentityDAO, shieldedNoteDAO: ShieldedNoteDAO, shieldedPoolDAO: ShieldedPoolDAO, shieldedAddressDAO: ShieldedAddressDAO, platform: PlatformWorkerService, preferences: Preferences) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.shieldedNoteDAO = shieldedNoteDAO
    this.shieldedPoolDAO = shieldedPoolDAO
    this.shieldedAddressDAO = shieldedAddressDAO
    this.platform = platform
    this.preferences = preferences
  }

  async persistCreatedIdentity(context: {walletId: string; identityIndex: number; network: Network}, identifier: string): Promise<void> {
    const existing = await this.identityDAO.getByIdentifier(context.walletId, identifier)
    if (existing != null) return
    await this.identityDAO.insertIdentity({
      walletId: context.walletId,
      identityIndex: context.identityIndex,
      identifier,
      derivationPath: identityPath(context.network, context.identityIndex),
    }, null)
  }

  private failed(state: {phase: string; error: string | null}, e: unknown): void {
    log.error(`${state.phase} failed:`, e)
    state.phase = 'error'
    state.error = e instanceof Error ? e.message : String(e)
  }

  getStatus(): ShieldedStatus {
    const {prover, proverError} = this.platform.getStatus()
    return {prover, ready: prover === 'ready', error: proverError}
  }

  async getAddress(walletId: string, password?: string): Promise<string | null> {
    const list = await this.getAddresses(walletId, password)
    return list != null && list.length > 0 ? list[0] : null
  }

  async getAddresses(walletId: string, password?: string): Promise<string[] | null> {
    const cached = this.addresses.get(walletId)
    if (cached != null) return cached

    const persisted = await this.shieldedAddressDAO.getAddresses(walletId)
    if (persisted.length > 0) return this.cacheList(walletId, persisted)

    if (password == null || password.length === 0) return null

    return withUnlockedWallet(this.walletDAO, walletId, password, ({wallet: {network}, seed}) =>
      this.revealWindow(walletId, seed, network))
  }

  // Serialised per wallet rather than joined: two clicks should reveal two
  // addresses, but the second has to read the count the first wrote or one of
  // them is silently lost.
  async addAddress(walletId: string, password: string): Promise<string[]> {
    const prior = this.addQueue.get(walletId) ?? Promise.resolve()
    const run = prior.catch(() => {}).then(() => this.revealNextAddress(walletId, password))
    this.addQueue.set(walletId, run)
    try {
      return await run
    } finally {
      if (this.addQueue.get(walletId) === run) this.addQueue.delete(walletId)
    }
  }

  // One index past the frontier. The walk already extended the window so a full
  // gap of unused diversifiers follows the last used one, which is what makes
  // the next index safe to hand out without re-checking it.
  private revealNextAddress(walletId: string, password: string): Promise<string[]> {
    return withUnlockedWallet(this.walletDAO, walletId, password, async ({wallet: {network}, seed}) => {
      // The used flags come from decrypted notes, so a wallet behind the pool
      // cannot tell a fresh diversifier from one that already received. Revealing
      // on that answer is how a restored wallet hands out an address twice.
      if (await this.undecodedCount(walletId, network) > 0) {
        throw new Error('Sync the shielded pool before revealing a new address')
      }

      const rows = await this.shieldedAddressDAO.getAddresses(walletId)
      const next = rows.reduce((max, row) => Math.max(max, row.index), -1) + 1
      const derived = shieldedAddressDeriver(seed, network).derive(next)
      await this.shieldedAddressDAO.insertAddresses([this.addressRow(walletId, derived)])

      return this.revealWindow(walletId, seed, network)
    })
  }

  // The same gap walk L1 and platform run. The oracle is the decrypted-note set
  // rather than a chain query, and the deriver needs the seed — ZIP-32 has no
  // watch-only key — so this only ever runs inside an already-unlocked
  // operation, on the seed that operation is holding anyway.
  private async revealWindow(walletId: string, seed: Uint8Array, network: Network): Promise<string[]> {
    await runAddressWindow(
      shieldedAddressDeriver(seed, network),
      this.shieldedOracle(walletId),
      this.shieldedStore(walletId),
      SHIELDED_ADDRESS_WINDOW,
    )
    return this.cacheList(walletId, await this.shieldedAddressDAO.getAddresses(walletId))
  }

  // Every diversified address of the account shares one incoming viewing key, so
  // a note proves its own address was used and nothing has to be asked of the
  // network.
  private shieldedOracle(walletId: string): UsageOracle {
    let used: Set<string> | null = null
    return {
      scan: async () => null,
      probe: async addresses => {
        used ??= await this.shieldedNoteDAO.getUsedAddresses(walletId)
        return addresses.map(entry => ({index: entry.index, isUsed: used!.has(entry.address)}))
      },
    }
  }

  private shieldedStore(walletId: string): AddressWindowStore {
    return {
      known: async () => {
        const rows = await this.shieldedAddressDAO.getAddresses(walletId)
        return rows.map(row => ({index: row.index, isUsed: row.isUsed}))
      },
      reveal: addresses => this.shieldedAddressDAO.insertAddresses(
        addresses.map(derived => this.addressRow(walletId, derived)),
      ),
      markUsed: indexes => this.shieldedAddressDAO.markAddressesUsed(walletId, indexes),
    }
  }

  private addressRow(walletId: string, derived: DerivedAddress): ShieldedAddressRow {
    return {
      walletId,
      index: derived.index,
      address: derived.address,
      isUsed: false,
    }
  }

  private cacheList(walletId: string, rows: ShieldedAddressRow[]): string[] {
    const list = rows.map(row => row.address)
    this.addresses.set(walletId, list)
    return list
  }

  async getPoolInfo(network: Network): Promise<ShieldedPoolInfo> {
    const {poolState, notesCount} = await this.platform.request('poolInfo', network, {})
    return {
      poolState,
      notesCount,
    }
  }

  // No password needed — the payloads are network state, trial-decrypted later
  // when the user unlocks a sync. Deduped per network, so wallets sharing one
  // share the download.
  private checkForNewNotes(network: Network, onProgress?: (fetched: number, total: number) => void): Promise<void> {
    const inFlight = this.noteFetches.get(network)
    if (inFlight != null) return inFlight
    const fetch = this.fetchNewNotes(network, onProgress)
      .finally(() => this.noteFetches.delete(network))
    this.noteFetches.set(network, fetch)
    return fetch
  }

  // Cannot detect incoming notes on its own — that needs trial-decryption, so a
  // password — which is why a wallet that never opened the feature polls nothing.
  async prefetchNotes(walletId: string, network: Network): Promise<void> {
    const decoded = await this.walletDAO.getShieldedDecodedCount(walletId)
    if (decoded === 0) return
    await this.checkForNewNotes(network)
  }

  private async fetchNewNotes(network: Network, onProgress?: (fetched: number, total: number) => void): Promise<void> {
    const {count} = await this.platform.request('notesCount', network, {})
    const total = count != null ? Number(count) : 0
    const stored = await this.shieldedPoolDAO.getCount(network)
    if (stored >= total) return

    const missing = total - stored
    let cursor = Math.floor(stored / SHIELDED_NOTES_FETCH_BATCH) * SHIELDED_NOTES_FETCH_BATCH
    let downloaded = 0
    onProgress?.(0, missing)
    while (cursor < total) {
      const batchSize = Math.min(SHIELDED_NOTES_FETCH_BATCH, total - cursor)
      const {notes} = await this.platform.request('encryptedNotes', network, {startIndex: cursor, count: batchSize})
      if (notes.length === 0) break
      await this.shieldedPoolDAO.saveEncryptedNotes(network, notes)
      downloaded += notes.length
      cursor += notes.length
      onProgress?.(Math.min(downloaded, missing), missing)
      if (notes.length < batchSize) break
    }

    // A short pool witnesses against an expired anchor, so callers must not
    // proceed on a partial download.
    if (await this.shieldedPoolDAO.getCount(network) < total) {
      throw new Error('Could not download new shielded notes. Check your connection and try again.')
    }
  }

  async getNotesInfo(walletId: string): Promise<ShieldedNotesInfo> {
    const wallet = await this.walletDAO.getWalletById(walletId)
    if (wallet == null) return {undecodedCount: 0}
    return {undecodedCount: await this.undecodedCount(walletId, wallet.network)}
  }

  // How far this wallet is behind the pool. Decoding always runs as a prefix, so
  // anything above the cursor is a note it has never trial-decrypted.
  private async undecodedCount(walletId: string, network: Network): Promise<number> {
    const stored = await this.shieldedPoolDAO.getCount(network)
    const decoded = await this.walletDAO.getShieldedDecodedCount(walletId)
    return Math.max(stored - decoded, 0)
  }

  private idleSyncState(): ShieldedSyncState {
    return { phase: 'idle', fetched: 0, total: 0, balance: null, notes: [], error: null, syncedAt: null }
  }

  // Short of the gas and of any change note until a sync reads what the
  // transition did: the row is there the moment the send is.
  async buildSpendRecord(
    walletId: string,
    hash: string,
    payload: SpendPayload,
    spentIndexes: number[],
    identityId: string | null,
  ): Promise<ShieldedSend | null> {
    const notes = await this.shieldedNoteDAO.getOwnedNotes(walletId)
    const spent = notes.filter(note => spentIndexes.includes(note.index))
    // One address funds a spend in all but the widest selections, and the note
    // side replaces these rows rather than adding to them.
    const from = spent[0]?.address
    if (from == null) return null

    const paid = payload.recipients[0]
      ?? (identityId == null ? null : {address: identityId, amountCredits: payload.amountCredits})
    const ours = paid != null && await this.ownsShieldedAddress(walletId, paid.address)

    return {
      hash,
      type: SHIELDED_TRANSITION_TYPES[payload.kind],
      sides: [
        {address: from, credits: -payload.amountCredits},
        // Paid to a shielded address of ours: the credits never left, so the
        // send costs the fee and nothing else.
        ...(ours ? [{address: paid.address, credits: paid.amountCredits}] : []),
      ],
      paid: ours || paid == null ? null : {source: paid.address, amount: paid.amountCredits},
    }
  }

  // Shielding to anybody else's address is a payment out, so only the address
  // it spent is this wallet's side of it.
  async buildShieldRecord(
    walletId: string,
    hash: string,
    shield: {from: string, to: string, credits: bigint},
  ): Promise<ShieldedSend> {
    const ours = await this.ownsShieldedAddress(walletId, shield.to)

    return {
      hash,
      type: SHIELDED_TRANSITION_TYPES.shield,
      sides: [
        {address: shield.from, credits: -shield.credits},
        ...(ours ? [{address: shield.to, credits: shield.credits}] : []),
      ],
      paid: ours ? null : {source: shield.to, amount: shield.credits},
    }
  }

  private async ownsShieldedAddress(walletId: string, address: string): Promise<boolean> {
    const ours = await this.shieldedAddressDAO.getAddresses(walletId)
    return ours.some(row => row.address === address)
  }

  // Nothing outside a sync can read a note: the password lives no longer.
  onNotesSynced(listener: (walletId: string) => void): void {
    this.notesSynced = listener
  }

  getSyncState(walletId: string): ShieldedSyncState {
    return this.syncStates.get(walletId) ?? this.idleSyncState()
  }

  // Returns the in-flight state when a sync is already running for this wallet,
  // otherwise installs a fresh one.
  private beginSync(walletId: string): {state: ShieldedSyncState; running: boolean} {
    const current = this.syncStates.get(walletId)
    if (current != null && (current.phase === 'syncing' || current.phase === 'recovering')) {
      return {state: current, running: true}
    }
    const state: ShieldedSyncState = {
      phase: 'syncing', fetched: 0, total: 0, balance: null, notes: [], error: null, syncedAt: null
    }
    this.syncStates.set(walletId, state)
    return {state, running: false}
  }

  async startSync(walletId: string, password: string): Promise<ShieldedSyncState> {
    const {state, running} = this.beginSync(walletId)
    if (running) return state

    let unlocked: UnlockedWallet | null = null
    try {
      unlocked = await unlockWallet(this.walletDAO, walletId, password)
      const {wallet: {network}, seed} = unlocked

      // The scan outlives this method, so it owns the seed and zeroes it however
      // it settles.
      const held = unlocked
      this.syncNotes(walletId, network, seed, state)
        .catch(e => this.failed(state, e))
        .finally(() => zeroSeed(held))
    } catch (e) {
      if (unlocked != null) zeroSeed(unlocked)
      this.failed(state, e)
    }
    return state
  }

  // A spend's change note and a shield's new note are indistinguishable from
  // anyone else's until they are trial-decrypted, so a refresh that holds no
  // seed leaves the balance stale and the note list short. Never rejects: the
  // outcome belongs to the sync state, and callers run inside jobs that would
  // otherwise report their own success as a failure.
  async refreshNotes(walletId: string, network: Network, seed: Uint8Array): Promise<void> {
    const {state, running} = this.beginSync(walletId)
    if (running) return

    try {
      await this.syncNotes(walletId, network, seed, state)
    } catch (e) {
      this.failed(state, e)
    }
  }

  // Projects away the nullifier: it belongs to the note tables, and the sync
  // state is what the renderer polls.
  private settleSync(state: ShieldedSyncState, notes: PersistNote[]): void {
    let balance = 0n
    for (const note of notes) {
      if (!note.spent) balance += note.amount
    }
    state.balance = balance
    state.notes = notes.map(({index, amount, spent, address}) => ({index, amount, spent, address}))
    state.phase = 'done'
    state.syncedAt = Date.now()
  }

  private async syncNotes(
    walletId: string,
    network: Network,
    seed: Uint8Array,
    state: ShieldedSyncState,
  ): Promise<void> {
    await this.checkForNewNotes(network, (fetched, total) => {
      state.fetched = fetched
      state.total = total
    })

    const priorNotes = await this.shieldedNoteDAO.getOwnedNotes(walletId)
    const decodedFrom = await this.walletDAO.getShieldedDecodedCount(walletId)
    const fresh = await this.shieldedPoolDAO.getEncryptedNotesFrom(network, decodedFrom)

    if (fresh.length === 0) {
      this.settleSync(state, priorNotes)
      // A sync that found nothing new still leaves notes to count into any
      // transition the history walked since the last one.
      this.notesSynced?.(walletId)
      await this.revealWindow(walletId, seed, network)
      return
    }

    const owned = await this.shieldedPoolDAO.getEncryptedNotes(network, priorNotes.map(note => note.index))
    const decodedUpTo = fresh[fresh.length - 1].index + 1
    const result = await this.platform.request('sync', network, {seed, notes: [...owned, ...fresh]}, {
      onProgress: phase => { state.phase = syncPhase(phase) ?? state.phase },
    })

    const all: PersistNote[] = result.notes.map(note => ({
      index: note.index,
      amount: note.amount,
      spent: note.spent,
      address: note.address,
      nullifier: note.nullifier,
    })).sort((a, b) => b.index - a.index)
    this.settleSync(state, all)
    await this.shieldedNoteDAO.upsertNotes(walletId, all)
    await this.walletDAO.setShieldedDecodedCount(walletId, decodedUpTo)
    this.notesSynced?.(walletId)

    // Only now can the window be judged: it reads used flags off the notes this
    // sync just wrote. Runs on the seed the sync is already holding, and is done
    // with it before the caller zeroes it.
    await this.revealWindow(walletId, seed, network)
  }

  async prepareSpend(
    {wallet, seed}: UnlockedWallet,
    request: ShieldedSpendRequest,
    onProgress: (fetched: number, total: number) => void,
  ): Promise<SpendPayload> {
    const {walletId, network} = wallet
    await this.revealWindow(walletId, seed, network)
    // The prover rebuilds the commitment tree from the complete pool at a fresh anchor.
    await this.checkForNewNotes(network, onProgress)
    const notes = await this.shieldedPoolDAO.getAllEncryptedNotes(network)
    const coreFee = coreFeePerByte(this.preferences.general.coreFeeMultiplier)
    if (request.kind !== 'identityCreateFromShielded') {
      return {
        seed, notes, kind: request.kind, recipients: request.recipients,
        amountCredits: request.recipients.reduce((sum, recipient) => sum + recipient.amountCredits, 0n),
        source: request.source ?? null, identityIndex: null, failureAddress: null, coreFeePerByte: coreFee,
      }
    }

    const localIdentities = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const startIndex = localIdentities.reduce((max, identity) => Math.max(max, identity.identityIndex + 1), 0)
    const identityIndex = await findNextIdentityIndex(this.platform, seed, startIndex, network)
    const xpub = await platformAccountXpub(this.walletDAO, wallet, seed)
    return {
      seed, notes, kind: request.kind, recipients: [], amountCredits: request.denominationCredits,
      source: null, identityIndex, failureAddress: platformAddressDeriver(xpub, network).derive(0).address,
      coreFeePerByte: coreFee,
    }
  }

  async prepareFunding(_unlocked: UnlockedWallet, {amountDuffs}: FundingRequest, ctx: FundingContext) {
    return {amountDuffs: lockedDuffsFor(amountDuffs, ctx.feeCredits)}
  }

  async prepareFundingTransition({wallet, seed}: UnlockedWallet, row: AssetLockFundingRow, ctx: FundingContext): Promise<FundingTransition> {
    const {txid, outputIndex, creditDerivationPath, toPlatformAddress: recipient} = row
    const shieldAmountCredits = creditsAfterFee(row.amountDuffs, ctx.feeCredits)
    return async assetLockProof => {
      const {stHash} = await this.platform.request('shieldFromAssetLock', wallet.network, {
        seed, txid, outputIndex, assetLockProof, creditDerivationPath, recipient, shieldAmountCredits, surplusAddress: null,
      })
      return {stHash, shieldAmountCredits}
    }
  }

  buildFundingRecord(row: AssetLockFundingRow, stHash: string, credits: bigint): ShieldedSend {
    // The L1 lock that funded it is no participant in an L2 transition.
    return {
      hash: stHash,
      type: SHIELDED_TRANSITION_TYPES.shieldFromAssetLock,
      sides: [{address: row.toPlatformAddress, credits}],
      paid: null,
    }
  }

  // The raw pool fee for an asset-lock shield: the orchestrator quotes it and
  // hands it back in the funding context, so this stays a worker query.
  async fundingFee(network: Network, amountDuffs: bigint, recipient: string): Promise<bigint> {
    const {feeCredits} = await this.platform.request('transitionFee', network, {
      operation: 'assetLockShield',
      params: {
        amountCredits: amountDuffs * CREDITS_PER_DUFF,
        recipient,
        inputCount: 1,
        coreFeePerByte: coreFeePerByte(this.preferences.general.coreFeeMultiplier),
      },
    })
    return feeCredits
  }

  // The fee and the note count define each other: the fee scales with how many
  // notes are spent, and covering a larger fee can pull in another note. The
  // spend resolves that with these same two helpers over these same values, so
  // quoting it anywhere else would be a second implementation of the answer.
  async estimateSpendFee(
    walletId: string,
    kind: PoolSpendOperation,
    amountCredits: bigint,
    source: ShieldedSpendSource | null,
    outputCount = 1,
  ): Promise<OperationFee> {
    const {candidates, feeForCount, selection} =
      await this.spendSelection(walletId, kind, amountCredits, source, outputCount)

    return {
      feeCredits: selection?.feeCredits ?? feeForCount(1),
      feeDuffs: null,
      maxDuffs: null,
      maxPerTx: maxSpendableCredits(candidates, MAX_SPEND_NOTES, feeForCount, source),
      noteLimit: MAX_SPEND_NOTES,
    }
  }

  // The same selection reported rather than priced. A quote answers an amount
  // it cannot fund with a floor; a preview of one has no notes to show, so it
  // refuses in the words the spend itself would.
  async planSpend(
    walletId: string,
    kind: PoolSpendOperation,
    amountCredits: bigint,
    source: ShieldedSpendSource | null,
    outputCount = 1,
  ): Promise<ShieldedSpendPlan> {
    const {notes, candidates, feeForCount, selection} =
      await this.spendSelection(walletId, kind, amountCredits, source, outputCount)

    if (selection === null) {
      const max = maxSpendableCredits(candidates, MAX_SPEND_NOTES, feeForCount, source)
      throw new Error(
        `Amount plus the network fee exceeds what ${MAX_SPEND_NOTES} notes can cover; the most spendable now is ${max} credits`,
      )
    }

    const addressOf = new Map(notes.map(note => [note.index, note.address]))
    return {
      notes: selection.selected.map(note => ({
        index: note.index,
        address: addressOf.get(note.index) ?? '',
        amountCredits: note.value,
      })),
      feeCredits: selection.feeCredits,
      totalCredits: selection.total,
    }
  }

  private async spendSelection(
    walletId: string,
    kind: PoolSpendOperation,
    amountCredits: bigint,
    source: ShieldedSpendSource | null,
    outputCount: number,
  ): Promise<{
    notes: ShieldedNoteInfo[]
    candidates: SelectableNote[]
    feeForCount: SpendFeeForCount
    selection: NoteSelectionResult | null
  }> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const curve = await this.spendFeeCurve(wallet.network, kind)
    // Only a pool-to-pool transfer writes its payouts as Orchard outputs.
    const outputs = kind === 'shieldedTransfer' ? outputCount : 0
    const feeForCount = (numSpends: number): bigint =>
      curve[Math.min(bundleActions(numSpends, outputs), curve.length) - 1]

    const notes = this.syncStates.get(walletId)?.notes ?? []
    const candidates = selectableNotes(
      notes.map(note => ({index: note.index, value: note.amount, spent: note.spent})),
      source,
    )

    const selection = amountCredits > 0n
      ? selectSpendNotes(candidates, amountCredits, MAX_SPEND_NOTES, feeForCount, source)
      : null

    return {notes, candidates, feeForCount, selection}
  }

  // Fixed per network and spend kind: the protocol minimum for each note count.
  private async spendFeeCurve(network: Network, kind: PoolSpendOperation): Promise<bigint[]> {
    const key = `${network}:${kind}`
    const cached = this.feeCurves.get(key)
    if (cached != null) return cached

    const {feeCredits} = await this.platform.request('spendFeeCurve', network, {kind})
    this.feeCurves.set(key, feeCredits)
    return feeCredits
  }

  // The chain is the only authority on whether a note is spent, and everything
  // before the spend itself reads our own flags. Nullifiers are persisted at
  // sync time, so this catches them up without the seed decoding a note needs.
  async refreshSpentFlags(walletId: string): Promise<ShieldedSyncState> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const pending = (await this.shieldedNoteDAO.getOwnedNotes(walletId))
      .filter((note): note is PersistNote & {nullifier: Uint8Array} => !note.spent && note.nullifier != null)
    if (pending.length === 0) return this.getSyncState(walletId)

    const {spent} = await this.platform.request('checkNullifiers', wallet.network, {
      nullifiers: pending.map(note => note.nullifier),
    })

    const spentKeys = new Set(spent.map(hexOf))
    const indexes = pending.filter(note => spentKeys.has(hexOf(note.nullifier))).map(note => note.index)
    if (indexes.length > 0) await this.markNotesSpent(walletId, indexes)

    return this.getSyncState(walletId)
  }

  async markNotesSpent(walletId: string, indexes: number[]): Promise<void> {
    await this.shieldedNoteDAO.markSpent(walletId, indexes)
    const sync = this.syncStates.get(walletId)
    if (sync == null || sync.phase !== 'done') return
    const spent = new Set(indexes)
    let balance = sync.balance ?? 0n
    for (const note of sync.notes) {
      if (!note.spent && spent.has(note.index)) {
        note.spent = true
        balance -= note.amount
      }
    }
    sync.balance = balance > 0n ? balance : 0n
  }

}
