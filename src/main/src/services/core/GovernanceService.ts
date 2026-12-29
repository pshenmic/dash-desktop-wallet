import {HDKey} from '@scure/bip32'
import {GovernanceVote, OutPoint, PrivateKey, utils as sdkUtils, VoteSignal} from 'dash-core-sdk'
import {WalletDAO} from '../../database/WalletDAO'
import type {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {HD_VERSIONS} from '../../constants/addresses'
import {VOTE_OUTCOME_CODE} from '../../constants/chain'
import {
  PreparedGovernanceVote,
  SignedGovernanceVote,
  VoteOutcome,
} from '../../types/Governance'
import {ImportedMasternodeKey, Masternode} from '../../types/Masternode'
import {requireVotingNode, signableImportedVotingKeys} from '../../utils/governance'
import {masternodeAccountPath} from '../../utils/masternodeKeys'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {requireWallet} from '../../utils/requireWallet'
import {derivePath256} from '../../utils/dashPayKeys'

export class GovernanceService {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly providers: WalletProviderFactory,
    private readonly keys: Pick<MasternodeKeyDAO, 'getImportedKeySecret'>,
  ) {}

  // Refused on the checks Core's own wallet runs before relaying; a vote Core
  // drops anyway comes back with accepted 0.
  async prepareVote(
    walletId: string,
    proposalHash: string,
    outcome: VoteOutcome,
    proTxHashes: string[],
    imported: ImportedMasternodeKey[],
    ownedPaths: Map<string, string>,
    owned: Masternode[] | null,
  ): Promise<PreparedGovernanceVote> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const provider = this.providers.forWallet(walletId, network)
    const [proposals, votes] = await Promise.all([
      provider.getProposals(),
      provider.getProposalVotes(proposalHash),
    ])
    if (proposals == null) throw new Error('The proposal list has not arrived yet')
    if (!proposals.some(({hash}) => hash === proposalHash)) throw new Error('Unknown proposal, or no superblock can pay it any more')
    if (owned == null) throw new Error('The masternode list has not arrived yet')
    const time = Math.floor(Date.now() / 1000)
    const signableImported = signableImportedVotingKeys(imported)
    const nodes = proTxHashes.map(proTxHash => requireVotingNode(owned, proTxHash, votes, time, signableImported, ownedPaths))

    // Read before the seed is unlocked, so no database work happens while it is held.
    const importedSecrets = new Map<string, string>()
    for (const node of nodes) {
      if (node.votingKeyIndex != null || ownedPaths.has(node.votingAddress)) continue
      const secret = await this.keys.getImportedKeySecret(walletId, 'voting', node.votingAddress)
      if (secret == null) throw new Error(`Masternode ${node.proTxHash} has no stored voting key to sign with`)
      importedSecrets.set(node.proTxHash, secret)
    }
    return {network, proposalHash, outcome, nodes, ownedPaths, importedSecrets, time}
  }

  signVotes(prepared: PreparedGovernanceVote, seed: Uint8Array): SignedGovernanceVote[] {
    const {network, proposalHash, outcome, nodes, ownedPaths, importedSecrets, time} = prepared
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
  }
}
