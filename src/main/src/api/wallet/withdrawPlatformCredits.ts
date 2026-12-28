import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { PlatformSpendSource } from '../../types/PlatformTransfer'

export class WithdrawPlatformCreditsHandler {
  constructor(
    private readonly transfers: PlatformTransferService,
    private readonly wallets: WalletService,
    private readonly platform: PlatformWorkerService,
    private readonly fee: FeeService,
    private readonly addresses: PlatformAddressService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    source: PlatformSpendSource | null,
    toCoreAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Withdrawal amount must be greater than zero')
    }
    return this.wallets.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const candidates = await this.addresses.loadCandidates(wallet)
      const {plan, error} = await this.fee.planInputs(wallet, 'addressWithdrawal', {
        amountCredits, recipient: toCoreAddress, platformSource: source,
      }, candidates)
      if (plan === null) throw new Error(error)
      const prepared = await this.transfers.preparePlatformWithdrawal(wallet, toCoreAddress, amountCredits, plan)
      const {stHash} = await this.platform.request('addressWithdrawal', prepared.network, {seed, ...prepared.request})
      return {
        stHash,
        amountCredits: prepared.amountCredits,
        feeCredits: prepared.feeCredits,
        fromAddress: prepared.fromAddress,
        toAddress: prepared.toAddress,
      }
    })
  }
}
