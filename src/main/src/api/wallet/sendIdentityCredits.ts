import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { requireRecipients } from '../../utils/platformTransfer'

export class SendIdentityCreditsHandler {
  constructor(
    private readonly transfers: PlatformTransferService,
    private readonly wallets: WalletService,
    private readonly platform: PlatformWorkerService,
    private readonly fee: FeeService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    toAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    const recipients = [{address: toAddress, amountCredits}]
    requireRecipients(recipients)
    const wallet = await this.wallets.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const feeCredits = await this.fee.requireFee(wallet, 'identityToAddress', {
      amountCredits, recipient: [toAddress], identityId,
    })
    const prepared = await this.transfers.prepareIdentityCreditsToAddresses(walletId, identityId, recipients, feeCredits)
    const {stHash} = await this.wallets.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.platform.request('identityCreditsToAddresses', prepared.network, {seed, ...prepared.request}))
    return {
      stHash,
      amountCredits: prepared.amountCredits,
      feeCredits: prepared.feeCredits,
      fromAddress: prepared.fromAddress,
      toAddress: prepared.toAddress,
    }
  }
}
