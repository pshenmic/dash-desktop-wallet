import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { Recipient } from '../../../platform/types/messages'
import { requireRecipients } from '../../utils/platformTransfer'

export class SendPlatformTransferHandler {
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
    recipients: Recipient[],
    password: string,
  ): Promise<PlatformSendResult> => {
    requireRecipients(recipients)
    return this.wallets.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const amountCredits = recipients.reduce((sum, recipient) => sum + recipient.amountCredits, 0n)
      const candidates = await this.addresses.loadCandidates(wallet)
      const {plan, error} = await this.fee.planInputs(wallet, 'addressFundsTransfer', {
        amountCredits, recipient: recipients.map(recipient => recipient.address), platformSource: source,
      }, candidates)
      if (plan === null) throw new Error(error)
      const prepared = await this.transfers.preparePlatformTransfer(wallet, recipients, plan)
      const {stHash} = await this.platform.request('addressTransfer', prepared.network, {seed, ...prepared.request})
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
