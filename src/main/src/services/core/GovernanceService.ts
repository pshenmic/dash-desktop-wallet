import {HDKey} from '@scure/bip32'
import {GovernanceVote, OutPoint, PrivateKey, utils as sdkUtils, VoteSignal} from 'dash-core-sdk'
import {WalletDAO} from '../../database/WalletDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {HD_VERSIONS} from '../../constants/addresses'
import {VOTE_OUTCOME_CODE} from '../../constants/chain'
import {Proposal, ProposalTally, VoteOutcome, VoteResult} from '../../types/Governance'
import {requireVoteRequest, requireVotingNode, signableImportedVotingKeys} from '../../utils/governance'
import {masternodeAccountPath} from '../../utils/masternodeKeys'
import {isHash} from '../../utils/providerTx'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {requireWallet} from '../../utils/requireWallet'
import {withUnlockedWallet} from '../../utils/walletSeed'
import {derivePath256} from '../../utils/dashPayKeys'
import {Logger} from '../../utils/logger'
import {MasternodeService} from './MasternodeService'
import {WalletSyncService} from './WalletSyncService'

const log = new Logger('governance')

export class GovernanceService {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly providers: WalletProviderFactory,
    private readonly masternodeService: MasternodeService,
    private readonly walletSyncService: WalletSyncService,
  ) {}

  async getProposals(walletId: string): Promise<Proposal[] | null> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    return this.providers.forWallet(walletId, network).getProposals()
  }

  async refresh(walletId: string, proposalHash?: string): Promise<void> {
    if (proposalHash != null && !isHash(proposalHash)) throw new Error('Not a proposal hash: 64 hex characters')
    const {network} = await requireWallet(this.walletDAO, walletId)
    await this.providers.forWallet(walletId, network).refreshGovernance(proposalHash)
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
