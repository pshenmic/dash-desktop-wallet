import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreLockService } from '../../services/core/CoreLockService'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { TxLockStatus } from '../../types/TxLockStatus'

export class GetTxLockStatusHandler {
  constructor(
    private readonly coreLockService: CoreLockService,
    private readonly sync: WalletSyncService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    txid: string,
  ): Promise<TxLockStatus> => {
    const status = await this.coreLockService.getTxLockStatus(walletId, txid)
    if (status.instantLocked) return status
    return {...status, instantLocked: this.sync.hasInstantLock(txid)}
  }
}
