import type {CoreLockService} from '../services/core/CoreLockService'
import type {WalletSyncService} from '../services/core/WalletSyncService'
import type {WalletProviderFactory} from '../providers/WalletProviderFactory'
import type {AssetLockService} from '../services/platform/AssetLockService'
import type {IdentityRegistrationService} from '../services/platform/IdentityRegistrationService'
import type {PlatformAddressService} from '../services/platform/PlatformAddressService'
import type {PlatformHistoryService} from '../services/platform/PlatformHistoryService'
import type {PlatformTransferService} from '../services/platform/PlatformTransferService'
import type {ShieldedService} from '../services/platform/ShieldedService'
import type {FeeService} from '../services/wallet/FeeService'
import type {WalletService} from '../services/wallet/WalletService'
import type {
  AcquireParams,
  AcquiredAssetLock,
  AssetLockFundingKind,
  AssetLockFundingRow,
  AssetLockProgress,
  FundingContext,
  FundingRequest,
  FundingResult,
} from '../types/AssetLock'
import type {AssetLockFundingState} from '../types/AssetLockFunding'
import type {UnlockedWallet} from '../types/UnlockedWallet'
import type {Wallet} from '../types/Wallet'
import type {AssetLockFeeOperation, AssetLockProofParams} from '../../platform/types/messages'
import {CREDITS_PER_DUFF} from '../constants/credits'
import {Logger} from '../utils/logger'

const log = new Logger('assetLock')

export async function acquireAssetLock(
  core: CoreLockService,
  locks: AssetLockService,
  sync: WalletSyncService,
  report: AssetLockProgress,
  params: AcquireParams,
): Promise<AcquiredAssetLock> {
  const {seed, ...funding} = params
  const {walletId, amountDuffs, credit, source} = funding
  const built = await core.buildAssetLock(walletId, amountDuffs, seed, credit, source)
  // A lost broadcast response is ambiguous. The signed transaction must already be resumable.
  await locks.recordFunding(funding, built)
  report({phase: 'broadcastingL1', txid: built.txid})
  const txHex = built.tx.hex()
  await sync.broadcastTransaction(txHex).catch(error => {
    log.error('asset lock broadcast failed, rawtx:', txHex)
    throw error
  })
  log.info(`${built.txid}: L1 lock broadcast, credit ${built.creditAddress}`)
  const row = await locks.getResumable(walletId)
  if (row == null || row.txid !== built.txid) throw new Error('Funding record not found after broadcast')
  report({phase: 'waitingChainLock'})
  return {row, proof: await locks.awaitProof(row, {live: built.tx})}
}

export async function broadcastWithProof<T>(
  locks: AssetLockService,
  report: AssetLockProgress,
  row: AssetLockFundingRow,
  proof: AssetLockProofParams,
  broadcast: (proof: AssetLockProofParams) => Promise<T>,
): Promise<T> {
  const send = async (current: AssetLockProofParams): Promise<T> => {
    report({phase: 'broadcastingST', proof: current})
    await locks.markTransitionBroadcast(row)
    return broadcast(current)
  }
  try {
    return await send(proof)
  } catch (error) {
    await locks.discardStaleProof(row, proof, error)
    report({phase: 'waitingChainLock'})
    return send(await locks.awaitProof(row, {chainLockOnly: true}))
  }
}

export class AssetLockFundingProcess {
  private readonly states = new Map<string, AssetLockFundingState>()
  private readonly preparing = new Set<string>()
  private readonly pendingCommits = new Map<string, {txid: string; result: FundingResult}>()

  constructor(
    private readonly wallets: WalletService,
    private readonly locks: AssetLockService,
    private readonly transfers: PlatformTransferService,
    private readonly identities: IdentityRegistrationService,
    private readonly shielded: ShieldedService,
    private readonly history: PlatformHistoryService,
    private readonly fee: FeeService,
    private readonly addresses: PlatformAddressService,
    private readonly coreLock: CoreLockService,
    private readonly sync: WalletSyncService,
    private readonly providers: WalletProviderFactory,
  ) {}

  async getState(walletId: string): Promise<AssetLockFundingState> {
    const current = this.states.get(walletId)
    if (current != null) return {...current}

    const row = await this.locks.getResumable(walletId)
    const state = this.states.get(walletId) ?? this.initialState(row)
    return {...state}
  }

  async dismiss(walletId: string): Promise<AssetLockFundingState> {
    if (this.preparing.has(walletId) || this.active(walletId)) {
      throw new Error('Cannot dismiss funding while it is running')
    }

    this.preparing.add(walletId)
    try {
      await this.locks.dismiss(walletId)
      this.states.delete(walletId)
      this.pendingCommits.delete(walletId)
      return this.initialState(null)
    } finally {
      this.preparing.delete(walletId)
    }
  }

  start(walletId: string, password: string, request: FundingRequest): Promise<AssetLockFundingState> {
    return this.launch(walletId, password, request)
  }

  async resume(walletId: string, password: string): Promise<AssetLockFundingState> {
    const current = this.active(walletId)
    return current == null ? this.launch(walletId, password, null) : {...current}
  }

  private active(walletId: string): AssetLockFundingState | undefined {
    const state = this.states.get(walletId)
    switch (state?.phase) {
      case 'building':
      case 'broadcastingL1':
      case 'waitingChainLock':
      case 'broadcastingST':
        return state
      default:
        return undefined
    }
  }

  private initialState(input: FundingRequest | AssetLockFundingRow | null): AssetLockFundingState {
    const stored = input != null && 'txid' in input
    return {
      phase: input == null ? 'idle' : stored ? 'resumable' : 'building',
      kind: input?.kind ?? 'address',
      txid: stored ? input.txid : null,
      toPlatformAddress: stored ? input.toPlatformAddress : input?.destination ?? null,
      amountDuffs: input?.amountDuffs ?? null,
      txHeight: null,
      chainLockedHeight: null,
      lockKind: null,
      stHash: null,
      identityIdentifier: null,
      error: null,
    }
  }

  private async launch(
    walletId: string,
    password: string,
    request: FundingRequest | null,
  ): Promise<AssetLockFundingState> {
    if (this.preparing.has(walletId) || this.active(walletId)) {
      throw new Error('Funding is already in progress')
    }
    this.preparing.add(walletId)
    try {
      const stored = await this.locks.getResumable(walletId)
      if (request != null && stored != null) {
        throw new Error('A previous funding is still in progress — resume it first')
      }
      const input = request ?? stored
      if (input == null) throw new Error('No funding to resume')

      // IPC waits for preparation. The unlock scope lasts through settlement and note recovery.
      const started = Promise.withResolvers<AssetLockFundingState>()
      void this.wallets.withUnlockedWallet(
        walletId,
        password,
        async unlocked => {
          const funding = await this.prepare(unlocked, input)
          const state = this.initialState(funding)
          if (stored != null) state.phase = 'waitingChainLock'
          this.states.set(walletId, state)
          started.resolve({...state})
          await this.run(unlocked, state, funding)
        },
        input.kind === 'address',
      ).catch(started.reject)
      return await started.promise
    } finally {
      this.preparing.delete(walletId)
    }
  }

  private async run(
    unlocked: UnlockedWallet,
    state: AssetLockFundingState,
    funding: AcquireParams | AssetLockFundingRow,
  ): Promise<void> {
    const report: AssetLockProgress = event => {
      state.phase = event.phase
      if (event.phase === 'broadcastingL1') {
        state.txid = event.txid
      }
      if (event.phase === 'broadcastingST') {
        state.lockKind = event.proof.type === 'chainLock' ? 'chain' : 'instant'
        state.chainLockedHeight = event.proof.type === 'chainLock'
          ? event.proof.coreChainLockedHeight
          : null
      }
    }

    try {
      const pending = this.pendingCommits.get(funding.walletId)
      if ('txid' in funding && pending?.txid === funding.txid) {
        await this.finish(unlocked, state, funding, pending.result)
        return
      }

      const {row, proof} = 'txid' in funding
        ? await this.locks.reacquire(funding)
        : await acquireAssetLock(this.coreLock, this.locks, this.sync, report, funding)
      const ctx = await this.fundingContext(unlocked.wallet, row.kind, row.toPlatformAddress, row.amountDuffs, row.kind === 'address' || row.kind === 'shielded')
      const transition = await this.destination(row.kind).prepareFundingTransition(unlocked, row, ctx)
      const result = await broadcastWithProof(this.locks, report, row, proof, transition)

      // A local write failure must not trigger a second Platform submission on resume.
      this.pendingCommits.set(row.walletId, {txid: row.txid, result})
      await this.finish(unlocked, state, row, result)
    } catch (error) {
      state.error = error instanceof Error ? error.message : String(error)
      state.phase = state.txid == null ? 'error' : 'resumable'
      log.error(`${state.txid ?? state.kind}: ${state.phase} — ${state.error}`)
    }
  }

  private async prepare(
    unlocked: UnlockedWallet,
    input: FundingRequest | AssetLockFundingRow,
  ): Promise<AcquireParams | AssetLockFundingRow> {
    const destination = this.destination(input.kind)
    if ('txid' in input) {
      if (
        (input.kind === 'identity' || input.kind === 'identityTopUp') &&
        input.identityIndex == null
      ) {
        throw new Error('Funding record is missing the identity index')
      }
      return input
    }

    const ctx = await this.fundingContext(unlocked.wallet, input.kind, input.destination, input.amountDuffs, true)
    const plan = await destination.prepareFunding(unlocked, input, ctx)
    return {
      ...input,
      ...plan,
      walletId: unlocked.wallet.walletId,
      seed: unlocked.seed,
    }
  }

  // Gathers what a destination needs to price and select, so the service computes
  // over inputs rather than calling another service. The fee is only quoted where
  // the step uses it: an identity settle signs from the seed and prices nothing.
  private async fundingContext(
    wallet: Wallet,
    kind: AssetLockFundingKind,
    destination: string,
    amountDuffs: bigint,
    quoteFee: boolean,
  ): Promise<FundingContext> {
    let feeCredits = 0n
    if (quoteFee) {
      feeCredits = kind === 'shielded'
        ? await this.shielded.fundingFee(wallet.network, amountDuffs, destination)
        : await this.fee.lockTransitionFee(wallet, this.lockFeeOperation(kind), {
          amountCredits: amountDuffs * CREDITS_PER_DUFF,
          recipient: destination,
        })
    }
    const candidates = kind === 'address' ? await this.addresses.loadCandidates(wallet) : []
    return {
      feeCredits,
      candidates,
      getUsedAddresses: addresses => this.providers.forWallet(wallet.walletId, wallet.network).getUsedAddresses(addresses),
    }
  }

  private lockFeeOperation(kind: AssetLockFundingKind): AssetLockFeeOperation {
    switch (kind) {
      case 'address': return 'assetLockFunding'
      case 'identity': return 'identityRegister'
      case 'identityTopUp': return 'identityTopUpL1'
      case 'shielded': return 'assetLockShield'
    }
  }

  private destination(kind: AssetLockFundingKind):  PlatformTransferService | ShieldedService | IdentityRegistrationService {
    switch (kind) {
      case 'address':
        return this.transfers
      case 'shielded':
        return this.shielded
      case 'identity':
      case 'identityTopUp':
        return this.identities
      default:
        throw new Error(`Unknown asset lock funding kind: ${kind}`)
    }
  }

  private async finish(
    {wallet, seed}: UnlockedWallet,
    state: AssetLockFundingState,
    row: AssetLockFundingRow,
    result: FundingResult,
  ): Promise<void> {
    const {stHash, identifier, shieldAmountCredits} = result
    state.stHash = stHash

    if (row.kind === 'identity') {
      if (identifier == null) throw new Error('Missing created identity identifier')
      await this.identities.recordCreatedIdentity(wallet.network, row, identifier)
      state.identityIdentifier = identifier
    } else if (row.kind === 'identityTopUp') {
      state.identityIdentifier = row.toPlatformAddress
    }

    await this.locks.done(row, stHash)
    this.pendingCommits.delete(row.walletId)
    state.phase = 'done'

    if (shieldAmountCredits != null) {
      const record = this.shielded.buildFundingRecord(row, stHash, shieldAmountCredits)
      await this.history.recordShieldedSend(row.walletId, record)
        .catch(error => log.error('failed to record a sent shield', error))
      await this.shielded.refreshNotes(row.walletId, wallet.network, seed)
        .catch(error => log.error('failed to refresh shielded notes', error))
    }
  }
}
