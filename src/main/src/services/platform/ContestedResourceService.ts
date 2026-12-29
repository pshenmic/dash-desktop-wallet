import {HDKey} from '@scure/bip32'
import {PrivateKey} from 'dash-core-sdk'
import {HD_VERSIONS} from '../../constants/addresses'
import {POSE_BANNED_STATUS} from '../../constants/chain'
import {WalletDAO} from '../../database/WalletDAO'
import type {MasternodeKeyDAO} from '../../database/MasternodeKeyDAO'
import {
  ContestedResource,
  ContestedResourceVoteKey,
} from '../../types/Governance'
import {ImportedMasternodeKey, Masternode} from '../../types/Masternode'
import {decryptImportedKey} from '../../utils/importedKeyEncryption'
import {signableImportedVotingKeys, votingKeyOf} from '../../utils/governance'
import {masternodeAccountPath} from '../../utils/masternodeKeys'
import {requireWallet} from '../../utils/requireWallet'
import {derivePath256} from '../../utils/dashPayKeys'
import {PlatformWorkerService} from './PlatformWorkerService'

// Platform-side governance: reads the open vote polls and casts a masternode
// vote signed with its Core voting key. Core/GovernanceService cannot own this,
// because its layer never reaches into platform/.
export class ContestedResourceService {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly platform: PlatformWorkerService,
    private readonly keys: Pick<MasternodeKeyDAO, 'getImportedKeySecret'>,
  ) {}

  // Every poll still open, across all contracts. Index values stay base64 of
  // their serialized form, which is what a vote transition carries.
  async getContestedResources(walletId: string): Promise<ContestedResource[]> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const {resources} = await this.platform.request('contestedResources', network, {})
    return resources
  }

  async prepareVote(
    walletId: string,
    proTxHash: string,
    owned: Masternode[] | null,
    imported: ImportedMasternodeKey[],
    ownedPaths: Map<string, string>,
  ): Promise<ContestedResourceVoteKey> {
    const {network} = await requireWallet(this.walletDAO, walletId)
    if (owned == null) throw new Error('The masternode list has not arrived yet')

    const signableImported = signableImportedVotingKeys(imported)
    const {node, key} = votingKeyOf(owned, proTxHash, signableImported, ownedPaths)
    if (node.status === POSE_BANNED_STATUS) throw new Error(`Masternode ${proTxHash} is PoSe-banned`)
    const path = key.votingKeyIndex == null ? ownedPaths.get(key.votingAddress) ?? null : null
    const secret = key.votingKeyIndex == null && path == null
      ? await this.keys.getImportedKeySecret(walletId, 'voting', key.votingAddress)
      : null
    if (key.votingKeyIndex == null && path == null && secret == null) {
      throw new Error(`Masternode ${proTxHash} has no stored voting key to sign with`)
    }
    return {
      network,
      proTxHash,
      votingKeyIndex: key.votingKeyIndex,
      votingAddress: key.votingAddress,
      path,
      secret,
    }
  }

  deriveVotingKey(prepared: ContestedResourceVoteKey, seed: Uint8Array): Uint8Array {
    const {network, proTxHash, votingKeyIndex, path, secret} = prepared
    if (path != null) {
      const derived = derivePath256(HDKey.fromMasterSeed(seed, HD_VERSIONS[network]), path).privateKey
      if (derived == null) throw new Error(`Failed to derive the voting key of ${proTxHash}`)
      return derived
    }
    if (votingKeyIndex == null) return PrivateKey.fromWIF(decryptImportedKey(secret!, seed)).bytes()
    const account = HDKey.fromMasterSeed(seed, HD_VERSIONS[network]).derive(masternodeAccountPath(network, 'voting'))
    const derived = account.deriveChild(votingKeyIndex).privateKey
    if (derived == null) throw new Error(`Failed to derive the voting key of ${proTxHash}`)
    return derived
  }
}
