import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletProviderFactory } from '../../providers/WalletProviderFactory'
import { WalletService } from '../../services/wallet/WalletService'
import { isHash } from '../../utils/providerTx'

export class RefreshGovernanceHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly providers: WalletProviderFactory,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proposalHash?: string): Promise<void> => {
    if (proposalHash != null && !isHash(proposalHash)) {
      throw new Error('Not a proposal hash: 64 hex characters')
    }
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    await this.providers.forWallet(walletId, wallet.network).refreshGovernance(proposalHash)
  }
}
