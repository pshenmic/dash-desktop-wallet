import {randomUUID} from 'node:crypto'
import {HDKey} from '@scure/bip32'
import {GovernanceObject, GovernanceVote, OutPoint, PrivateKey, utils as sdkUtils, VoteSignal} from 'dash-core-sdk'
import {AddressDAO} from '../../database/AddressDAO'
import {ProposalDAO} from '../../database/ProposalDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {HD_VERSIONS} from '../../constants/addresses'
import {VOTE_OUTCOME_CODE} from '../../constants/chain'
import {
  FALLBACK_TIP_HEIGHT,
  GOVERNANCE_PARAMS,
  PROPOSAL_FEE_CONFIRMATIONS,
  PROPOSAL_FEE_DUFFS,
  PROPOSAL_MIN_SUBMIT_CONFIRMATIONS,
} from '../../constants/governance'
import {Preferences} from '../../preferences'
import {
  GovernanceClockInfo,
  MyProposal,
  Proposal,
  ProposalDraft,
  ProposalPreview,
  ProposalTally,
  VoteOutcome,
  VoteResult,
} from '../../types/Governance'
import {Network} from '../../types/Network'
import {coreFeeDuffsFor} from '../../utils/coreFeeRate'
import {requireVoteRequest, requireVotingNode, signableImportedVotingKeys} from '../../utils/governance'
import {computeGovernanceClock} from '../../utils/governanceClock'
import {
  buildProposalDataJson,
  buildProposalGovObject,
  deriveProposalStatus,
  proposalHasFullConfirmations,
  validateProposalDraft,
} from '../../utils/governanceProposal'
import {masternodeAccountPath} from '../../utils/masternodeKeys'
import {isHash} from '../../utils/providerTx'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {requireWallet} from '../../utils/requireWallet'
import {selectTransferInputs} from '../../utils/transferInputs'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {derivePath256} from '../../utils/dashPayKeys'
import {Logger} from '../../utils/logger'
import {CoreTransactionService} from './CoreTransactionService'
import {MasternodeService} from './MasternodeService'
import {WalletSyncService} from './WalletSyncService'

const log = new Logger('governance')

const PROPOSAL_COLLATERAL_SCRIPT_BYTES = 34

export class GovernanceService {
  private readonly polling = new Set<string>()

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly providers: WalletProviderFactory,
    private readonly masternodeService: MasternodeService,
    private readonly walletSyncService: WalletSyncService,
    private readonly proposalDAO?: ProposalDAO,
    private readonly addressDAO?: AddressDAO,
    private readonly coreTransactionService?: CoreTransactionService,
    private readonly preferences?: Preferences,
  ) {}

  private requireCreationDeps(): {
    proposalDAO: ProposalDAO
    addressDAO: AddressDAO
    coreTransactionService: CoreTransactionService
    preferences: Preferences
  } {
    if (!this.proposalDAO || !this.addressDAO || !this.coreTransactionService || !this.preferences) {
      throw new Error('Proposal creation services are not configured')
    }
    return {
      proposalDAO: this.proposalDAO,
      addressDAO: this.addressDAO,
      coreTransactionService: this.coreTransactionService,
      preferences: this.preferences,
    }
  }

  private getTipInfo(network: Network): {tipHeight: number; tipTime: number} {
    const tipTime = Math.floor(Date.now() / 1000)
    const status = this.walletSyncService.getStatus?.()
    if (status != null && status.network === network && status.tipHeight > 0) {
      return {tipHeight: status.tipHeight, tipTime}
    }
    const chainlocked = this.walletSyncService.chainlockedHeight?.(network) ?? 0
    if (chainlocked > 0) {
      return {tipHeight: chainlocked, tipTime}
    }
    return {tipHeight: FALLBACK_TIP_HEIGHT[network], tipTime}
  }

  async getProposals(walletId: string): Promise<Proposal[] | null> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    return this.providers.forWallet(walletId, network).getProposals()
  }

  async refresh(walletId: string, proposalHash?: string): Promise<void> {
    if (proposalHash != null && !isHash(proposalHash)) throw new Error('Not a proposal hash: 64 hex characters')
    const {network} = await requireWallet(this.walletDAO, walletId)
    await this.providers.forWallet(walletId, network).refreshGovernance(proposalHash)
  }

  async getGovernanceClockInfo(walletId: string): Promise<GovernanceClockInfo> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {tipHeight, tipTime} = this.getTipInfo(network)
    const params = GOVERNANCE_PARAMS[network]
    const provider = this.providers.forWallet(walletId, network)
    const proposals = await provider.getProposals().catch(() => null)
    const baseClock = computeGovernanceClock(network, tipHeight, tipTime)

    let committedDuffs = 0n
    let passingCount = 0
    if (proposals != null && proposals.length > 0) {
      const relevant = proposals.filter(p => p.startEpoch <= baseClock.superblockEta && p.endEpoch >= baseClock.superblockEta)
      const tallies = await Promise.all(
        relevant.map(p => provider.getProposalTally(p.hash).catch(() => null)),
      )
      for (let i = 0; i < relevant.length; i++) {
        const tally = tallies[i]
        if (tally == null) continue
        if (tally.yes - tally.no >= params.minQuorum) {
          committedDuffs += relevant[i].paymentDuffs
          passingCount += 1
        }
      }
    }

    return computeGovernanceClock(network, tipHeight, tipTime, committedDuffs, passingCount)
  }

  async getMyProposals(walletId: string): Promise<MyProposal[]> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {proposalDAO} = this.requireCreationDeps()
    const rows = await proposalDAO.listByWallet(walletId)
    if (rows.length === 0) return []

    const provider = this.providers.forWallet(walletId, network)
    const publicProposals = await provider.getProposals().catch(() => null)
    const publicHashes = new Set((publicProposals ?? []).map(p => p.hash))

    return Promise.all(rows.map(async row => {
      let confirmations = row.confirmations
      if (row.collateralTxid != null && !publicHashes.has(row.proposalHash) && row.status !== 'failed') {
        try {
          const tx = await provider.getTransactionByHash(row.collateralTxid)
          confirmations = tx.confirmations ?? (tx.chainlocked ? PROPOSAL_FEE_CONFIRMATIONS : 0)
        } catch {
          confirmations = 0
        }
      }
      const isPublic = publicHashes.has(row.proposalHash)
      const nextStatus = deriveProposalStatus(row.status, confirmations, isPublic)
      if (nextStatus !== row.status) {
        await proposalDAO.update(walletId, row.id, {
          status: nextStatus,
          error: isPublic ? null : row.error,
        })
      }
      return {
        ...row,
        status: nextStatus,
        error: isPublic ? null : row.error,
        confirmations,
        requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS,
      }
    }))
  }

  async previewProposal(walletId: string, draft: ProposalDraft): Promise<ProposalPreview> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {addressDAO, preferences} = this.requireCreationDeps()
    const {tipHeight, tipTime} = this.getTipInfo(network)

    const trimmedDraft: ProposalDraft = {
      ...draft,
      name: draft.name.trim(),
      url: draft.url.trim(),
      paymentAddress: draft.paymentAddress.trim(),
    }
    const invalidFields = validateProposalDraft(network, trimmedDraft, tipHeight, tipTime)
    if (invalidFields.length > 0) {
      throw new Error(`Invalid proposal field(s): ${invalidFields.join(', ')}`)
    }

    const createdAt = tipTime
    const govObj = buildProposalGovObject(network, trimmedDraft, tipHeight, tipTime, createdAt)
    const dataJson = buildProposalDataJson(network, trimmedDraft, tipHeight, tipTime)
    const parsed = JSON.parse(dataJson) as {start_epoch?: number; end_epoch?: number}
    const proposalHash = govObj.hash()

    const [grouped, utxos] = await Promise.all([
      addressDAO.getAddressesByWalletId(walletId),
      this.providers.spendableUtxos(walletId, network),
    ])
    const {coreFeeMultiplier} = preferences.general
    const source = trimmedDraft.coins != null && trimmedDraft.coins.length > 0
      ? {kind: 'outpoints' as const, outpoints: trimmedDraft.coins}
      : undefined
    const selection = selectTransferInputs(
      grouped,
      utxos,
      PROPOSAL_FEE_DUFFS,
      inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, 1, true, PROPOSAL_COLLATERAL_SCRIPT_BYTES),
      source,
    )

    return {
      proposalHash,
      dataJson,
      dataHex: govObj.data,
      govObjHex: govObj.hex(),
      startEpoch: parsed.start_epoch ?? 0,
      endEpoch: parsed.end_epoch ?? 0,
      collateralFeeDuffs: PROPOSAL_FEE_DUFFS,
      networkFeeDuffs: selection.feeDuffs,
      totalDuffs: PROPOSAL_FEE_DUFFS + selection.feeDuffs,
      createdAt,
    }
  }

  async createProposal(walletId: string, draft: ProposalDraft, password: string): Promise<MyProposal> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {proposalDAO, addressDAO, coreTransactionService, preferences} = this.requireCreationDeps()
    const {tipHeight, tipTime} = this.getTipInfo(network)

    const trimmedDraft: ProposalDraft = {
      ...draft,
      name: draft.name.trim(),
      url: draft.url.trim(),
      paymentAddress: draft.paymentAddress.trim(),
    }
    const invalidFields = validateProposalDraft(network, trimmedDraft, tipHeight, tipTime)
    if (invalidFields.length > 0) {
      throw new Error(`Invalid proposal field(s): ${invalidFields.join(', ')}`)
    }

    const existing = await proposalDAO.listByWallet(walletId)
    const duplicate = existing.find(p =>
      p.status !== 'failed' && p.name.toLowerCase() === trimmedDraft.name.toLowerCase(),
    )
    if (duplicate != null) {
      throw new Error(`A proposal named "${trimmedDraft.name}" is already in progress`)
    }

    const createdAt = tipTime
    const unsignedGovObj = buildProposalGovObject(network, trimmedDraft, tipHeight, tipTime, createdAt)
    const dataJson = buildProposalDataJson(network, trimmedDraft, tipHeight, tipTime)
    const parsed = JSON.parse(dataJson) as {start_epoch?: number; end_epoch?: number}
    const proposalHash = unsignedGovObj.hash()

    const [grouped, utxos] = await Promise.all([
      addressDAO.getAddressesByWalletId(walletId),
      this.providers.spendableUtxos(walletId, network),
    ])
    const {coreFeeMultiplier} = preferences.general
    const source = trimmedDraft.coins != null && trimmedDraft.coins.length > 0
      ? {kind: 'outpoints' as const, outpoints: trimmedDraft.coins}
      : undefined
    const selection = selectTransferInputs(
      grouped,
      utxos,
      PROPOSAL_FEE_DUFFS,
      inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, 1, true, PROPOSAL_COLLATERAL_SCRIPT_BYTES),
      source,
    )

    const signedTx = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) =>
      coreTransactionService.buildSignedProposalCollateral({
        inputs: selection.transferInputs,
        proposalHash,
        amountDuffs: PROPOSAL_FEE_DUFFS,
        changeAddress: selection.changeAddress,
        inputTotal: selection.inputTotal,
        feeDuffs: selection.feeDuffs,
        seed,
        network,
      }),
    )

    const collateralTxid = signedTx.hash()
    const finalizedGovObj = buildProposalGovObject(network, trimmedDraft, tipHeight, tipTime, createdAt, collateralTxid)
    const id = randomUUID()
    const record: Omit<MyProposal, 'confirmations' | 'requiredConfirmations'> = {
      walletId,
      id,
      proposalHash: finalizedGovObj.hash(),
      name: trimmedDraft.name,
      url: trimmedDraft.url,
      paymentAddress: trimmedDraft.paymentAddress,
      paymentAmountDuffs: trimmedDraft.paymentAmountDuffs,
      paymentCount: trimmedDraft.paymentCount,
      firstSuperblockHeight: trimmedDraft.firstSuperblockHeight,
      startEpoch: parsed.start_epoch ?? 0,
      endEpoch: parsed.end_epoch ?? 0,
      collateralTxid,
      govobjHex: finalizedGovObj.hex(),
      status: 'waiting_confirmations',
      error: null,
      createdAt,
      updatedAt: createdAt,
    }

    await proposalDAO.insert(record)

    try {
      await this.walletSyncService.broadcastTransaction(signedTx.hex())
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      log.error(`proposal collateral broadcast failed for ${id}:`, message)
      await proposalDAO.update(walletId, id, {status: 'failed', error: message})
      return {
        ...record,
        status: 'failed',
        error: message,
        confirmations: 0,
        requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS,
      }
    }

    return {
      ...record,
      confirmations: 0,
      requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS,
    }
  }

  async submitProposalObject(walletId: string, id: string): Promise<MyProposal> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {proposalDAO} = this.requireCreationDeps()
    const row = await proposalDAO.getById(walletId, id)
    if (row == null) throw new Error('Proposal not found')
    if (row.govobjHex == null) throw new Error('Proposal object bytes are missing')
    if (row.status === 'failed') throw new Error('Cannot submit a proposal whose collateral transaction failed')

    const provider = this.providers.forWallet(walletId, network)
    let confirmations = 0
    if (row.collateralTxid != null) {
      try {
        const tx = await provider.getTransactionByHash(row.collateralTxid)
        confirmations = tx.confirmations ?? (tx.chainlocked ? PROPOSAL_FEE_CONFIRMATIONS : 0)
      } catch {
        confirmations = 0
      }
    }
    if (confirmations < PROPOSAL_MIN_SUBMIT_CONFIRMATIONS) {
      throw new Error(`Collateral transaction needs at least ${PROPOSAL_MIN_SUBMIT_CONFIRMATIONS} confirmation before submitting`)
    }

    const bytes = GovernanceObject.fromHex(row.govobjHex).bytes()
    const result = await this.walletSyncService.relayGovObj(bytes)
    if (result.peers === 0) {
      const error = 'No connected peer requested the proposal object yet'
      await proposalDAO.update(walletId, id, {status: 'ready_to_submit', error})
      return {...row, status: 'ready_to_submit', error, confirmations, requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS}
    }

    await proposalDAO.update(walletId, id, {status: 'submitted', error: null})
    return {...row, status: 'submitted', error: null, confirmations, requiredConfirmations: PROPOSAL_FEE_CONFIRMATIONS}
  }

  async dismissMyProposal(walletId: string, id: string): Promise<boolean> {
    await requireWallet(this.walletDAO, walletId)
    const {proposalDAO} = this.requireCreationDeps()
    return proposalDAO.delete(walletId, id)
  }

  async pollMyProposals(walletId: string): Promise<void> {
    if (!this.proposalDAO || this.polling.has(walletId)) return
    this.polling.add(walletId)
    try {
      const proposals = await this.getMyProposals(walletId)
      for (const proposal of proposals) {
        if (proposal.status === 'ready_to_submit' && proposalHasFullConfirmations(proposal.confirmations)) {
          await this.submitProposalObject(walletId, proposal.id).catch(err => {
            log.warn(`auto-submit failed for proposal ${proposal.id}:`, err)
          })
        }
      }
    } catch (err) {
      log.warn(`pollMyProposals failed for ${walletId}:`, err)
    } finally {
      this.polling.delete(walletId)
    }
  }

  // Null while the list, the votes or the masternodes they are checked against arrive.
  async getProposalTally(walletId: string, proposalHash: string): Promise<ProposalTally | null> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const provider = this.providers.forWallet(walletId, network)
    const proposals = await provider.getProposals()
    if (proposals == null) return null
    if (!proposals.some(({hash}) => hash === proposalHash)) throw new Error('Unknown proposal, or no superblock can pay it any more')
    return provider.getProposalTally(proposalHash)
  }

  // Refused on the checks Core's own wallet runs before relaying; a vote Core
  // drops anyway comes back with accepted 0.
  async vote(walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string): Promise<VoteResult[]> {
    requireVoteRequest(proposalHash, outcome, proTxHashes)
    const {network} = await requireWallet(this.walletDAO, walletId)
    const provider = this.providers.forWallet(walletId, network)
    const [proposals, votes, imported, ownedPaths] = await Promise.all([
      provider.getProposals(),
      provider.getProposalVotes(proposalHash),
      this.masternodeService.getImportedKeys(walletId),
      this.masternodeService.getOwnedAddressPaths(walletId),
    ])
    if (proposals == null) throw new Error('The proposal list has not arrived yet')
    if (!proposals.some(({hash}) => hash === proposalHash)) throw new Error('Unknown proposal, or no superblock can pay it any more')

    const owned = await this.masternodeService.getMasternodes(walletId)
    if (owned == null) throw new Error('The masternode list has not arrived yet')
    const time = Math.floor(Date.now() / 1000)
    const signableImported = signableImportedVotingKeys(imported)
    const nodes = proTxHashes.map(proTxHash => requireVotingNode(owned, proTxHash, votes, time, signableImported, ownedPaths))

    // Read before the seed is unlocked, so no database work happens while it is held.
    const importedSecrets = new Map<string, string>()
    for (const node of nodes) {
      if (node.votingKeyIndex != null || ownedPaths.has(node.votingAddress)) continue
      const secret = await this.masternodeService.getImportedKeySecret(walletId, 'voting', node.votingAddress)
      if (secret == null) throw new Error(`Masternode ${node.proTxHash} has no stored voting key to sign with`)
      importedSecrets.set(node.proTxHash, secret)
    }

    const signed = await withUnlockedWallet(this.walletDAO, walletId, password, async ({seed}) => {
      const root = HDKey.fromMasterSeed(seed, HD_VERSIONS[network])
      const account = root.derive(masternodeAccountPath(network, 'voting'))
      return nodes.map(({proTxHash, votingKeyIndex, votingAddress, collateralTxid, collateralVout}) => {
        const vote = new GovernanceVote(new OutPoint(collateralTxid, collateralVout), proposalHash, VOTE_OUTCOME_CODE[outcome], VoteSignal.FUNDING, time)
        const path = ownedPaths.get(votingAddress)
        const key = votingKeyIndex != null
          ? PrivateKey.fromBytes(account.deriveChild(votingKeyIndex).privateKey!, network)
          : path != null
            ? PrivateKey.fromBytes(derivePath256(root, path).privateKey!, network)
            : PrivateKey.fromWIF(decryptImportedKey(importedSecrets.get(proTxHash)!, seed))
        vote.sign(key, network)
        const signer = vote.recoverSigner(network).getAddress(sdkUtils.networkValueToEnumValue(network))
        if (signer !== votingAddress) throw new Error(`Masternode ${proTxHash} lists voting key ${votingAddress}, not ${signer}`)
        return {proTxHash, bytes: vote.bytes()}
      })
    })

    log.info(`vote ${outcome} on ${proposalHash} with ${signed.length} masternode(s)`)
    return Promise.all(signed.map(async ({proTxHash, bytes}) => {
      const {peers, accepted} = await this.walletSyncService.relayVote(bytes)
      const line = `vote of ${proTxHash} on ${proposalHash}: ${peers} peer(s) asked for it, ${accepted} kept it`
      if (accepted === 0) log.warn(line)
      else log.info(line)
      return {proTxHash, peers, accepted}
    }))
  }
}
