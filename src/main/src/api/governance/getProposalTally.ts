import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletProviderFactory } from '../../providers/WalletProviderFactory'
import { WalletService } from '../../services/wallet/WalletService'
import { ProposalTally } from '../../types/Governance'

export class GetProposalTallyHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly providers: WalletProviderFactory,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proposalHash: string): Promise<ProposalTally | null> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const provider = this.providers.forWallet(walletId, wallet.network)
    const proposals = await provider.getProposals()
    if (proposals == null) return null
    if (!proposals.some(({hash}) => hash === proposalHash)) {
      throw new Error('Unknown proposal, or no superblock can pay it any more')
    }
    return provider.getProposalTally(proposalHash)
  }
}
