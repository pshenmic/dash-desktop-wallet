import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { ShieldResult } from '../../types/ShieldResult'
import { requireShieldedAddress } from '../../utils/shieldedAddress'

export class ShieldToPoolHandler {
  private platformTransferService: PlatformTransferService

  constructor(platformTransferService: PlatformTransferService) {
    this.platformTransferService = platformTransferService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    source: PlatformSpendSource | null,
    toAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<ShieldResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Shield amount must be greater than zero')
    }
    const recipient = requireShieldedAddress(toAddress)
    return this.platformTransferService.shieldToPool(walletId, source, recipient, amountCredits, password)
  }
}
