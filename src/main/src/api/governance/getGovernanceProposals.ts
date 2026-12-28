import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletProviderFactory } from '../../providers/WalletProviderFactory'
import { WalletService } from '../../services/wallet/WalletService'
import { Proposal } from '../../types/Governance'

export class GetGovernanceProposalsHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly providers: WalletProviderFactory,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<Proposal[] | null> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    return this.providers.forWallet(walletId, wallet.network).getProposals()
  }
}
