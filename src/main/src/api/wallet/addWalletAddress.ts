import { IpcMainInvokeEvent } from 'electron/utility'
import { WalletService } from '../../services/wallet/WalletService'
import { WalletSyncService } from '../../services/core/WalletSyncService'

export class AddWalletAddressHandler {
  constructor(
    private readonly walletService: WalletService,
    private readonly walletSyncService: WalletSyncService,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, isChange: boolean): Promise<string> => {
    const row = await this.walletService.addAddress(walletId, isChange)
    await this.walletSyncService.addWatchAddresses(walletId, [row], {forwardOnly: true})
    return row.address
  }
}
