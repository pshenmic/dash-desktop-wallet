import { IpcMainInvokeEvent } from 'electron/utility'
import { GovernanceService } from '../../services/core/GovernanceService'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { VoteOutcome, VoteResult } from '../../types/Governance'
import { requireVoteRequest } from '../../utils/governance'
import { Logger } from '../../utils/logger'

const log = new Logger('governance')

export class VoteProposalHandler {
  constructor(
    private readonly governance: GovernanceService,
    private readonly masternodes: MasternodeService,
    private readonly walletService: WalletService,
    private readonly walletSyncService: WalletSyncService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proposalHash: string, outcome: VoteOutcome, proTxHashes: string[], password: string): Promise<VoteResult[]> => {
    requireVoteRequest(proposalHash, outcome, proTxHashes)
    const [imported, ownedPaths, owned] = await Promise.all([
      this.masternodes.getImportedKeys(walletId),
      this.masternodes.getOwnedAddressPaths(walletId),
      this.masternodes.getMasternodes(walletId),
    ])
    const prepared = await this.governance.prepareVote(
      walletId, proposalHash, outcome, proTxHashes, imported, ownedPaths, owned,
    )
    const signed = await this.walletService.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.governance.signVotes(prepared, seed))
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
