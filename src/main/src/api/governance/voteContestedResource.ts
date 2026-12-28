import { IpcMainInvokeEvent } from 'electron/utility'
import { ContestedResourceService } from '../../services/platform/ContestedResourceService'
import { ContestedResourceVoteChoice, ContestedResourceVoteRequest } from '../../types/Governance'
import { requireProTxHash } from '../../utils/providerTx'

export class VoteContestedResourceHandler {
  private contestedResources: ContestedResourceService

  constructor(contestedResources: ContestedResourceService) {
    this.contestedResources = contestedResources
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    proTxHash: string,
    resource: ContestedResourceVoteRequest,
    choice: ContestedResourceVoteChoice,
    password: string,
  ): Promise<{stHash: string}> => {
    requireProTxHash(proTxHash)
    return this.contestedResources.vote(walletId, proTxHash, resource, choice, password)
  }
}