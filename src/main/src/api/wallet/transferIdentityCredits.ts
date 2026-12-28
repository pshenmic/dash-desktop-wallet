import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSendResult } from '../../types/PlatformSendResult'

export class TransferIdentityCreditsHandler {
  constructor(
    private readonly transfers: PlatformTransferService,
    private readonly wallets: WalletService,
    private readonly platform: PlatformWorkerService,
    private readonly fee: FeeService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    fromIdentityId: string,
    toIdentityId: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Transfer amount must be greater than zero')
    }
    if (toIdentityId === fromIdentityId) {
      throw new Error('Recipient identity must be different from the source identity')
    }
    const wallet = await this.wallets.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const feeCredits = await this.fee.requireFee(wallet, 'identityToIdentity', {
      amountCredits, recipient: toIdentityId, identityId: fromIdentityId,
    })
    const prepared = await this.transfers.prepareIdentityCreditTransfer(walletId, fromIdentityId, toIdentityId, amountCredits, feeCredits)
    const {stHash} = await this.wallets.withUnlockedWallet(walletId, password, async ({seed}) =>
      this.platform.request('identityCreditTransfer', prepared.network, {seed, ...prepared.request}))
    return {
      stHash,
      amountCredits: prepared.amountCredits,
      feeCredits: prepared.feeCredits,
      fromAddress: prepared.fromAddress,
      toAddress: prepared.toAddress,
    }
  }
}
