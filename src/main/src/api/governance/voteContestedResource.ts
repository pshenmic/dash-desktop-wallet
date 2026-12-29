import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { ContestedResourceService } from '../../services/platform/ContestedResourceService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { WalletService } from '../../services/wallet/WalletService'
import { ContestedResourceVoteChoice, ContestedResourceVoteRequest } from '../../types/Governance'
import { Logger } from '../../utils/logger'
import { requireProTxHash } from '../../utils/providerTx'

const log = new Logger('governance')

export class VoteContestedResourceHandler {
  constructor(
    private readonly contestedResources: ContestedResourceService,
    private readonly masternodes: MasternodeService,
    private readonly walletService: WalletService,
    private readonly platformWorkerService: PlatformWorkerService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash: string,
    resource: ContestedResourceVoteRequest,
    choice: ContestedResourceVoteChoice,
    password: string,
  ): Promise<{stHash: string}> => {
    requireProTxHash(proTxHash)
    const [owned, imported, ownedPaths] = await Promise.all([
      this.masternodes.getMasternodes(walletId),
      this.masternodes.getImportedKeys(walletId),
      this.masternodes.getOwnedAddressPaths(walletId),
    ])
    const prepared = await this.contestedResources.prepareVote(
      walletId, proTxHash, owned, imported, ownedPaths,
    )
    const votingKey = await this.walletService.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.contestedResources.deriveVotingKey(prepared, seed))
    try {
      const {stHash} = await this.platformWorkerService.request('contestedResourceVote', prepared.network, {
        votingKey,
        proTxHash,
        ...resource,
        choice,
      })
      const voted = choice.kind === 'towardsIdentity' ? choice.identifier : choice.kind
      log.info(`${proTxHash} voted ${voted} on ${resource.contractId}/${resource.documentTypeName}/${resource.indexName} in ${stHash}`)
      return {stHash}
    } finally {
      votingKey.fill(0)
    }
  }
}
