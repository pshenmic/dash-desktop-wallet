import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSendResult } from '../../types/PlatformSendResult'
import { IdentityKeySource } from '../../../platform/types/messages'

export class WithdrawIdentityCreditsHandler {
  constructor(
    private readonly transfers: PlatformTransferService,
    private readonly wallets: WalletService,
    private readonly platform: PlatformWorkerService,
    private readonly fee: FeeService,
    private readonly masternodes: MasternodeService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    identityId: string,
    toCoreAddress: string,
    amountCredits: bigint,
    password: string,
  ): Promise<PlatformSendResult> => {
    if (amountCredits <= 0n) {
      throw new Error('Withdrawal amount must be greater than zero')
    }
    const wallet = await this.wallets.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const feeCredits = await this.fee.requireFee(wallet, 'identityWithdrawal', {
      amountCredits, recipient: toCoreAddress, identityId,
    })
    const prepared = await this.transfers.prepareIdentityWithdrawal(walletId, identityId, toCoreAddress, amountCredits, feeCredits)
    const {stHash} = await this.wallets.withUnlockedWallet(walletId, password, async ({seed}) => {
      const src = prepared.source
      const source: IdentityKeySource = src.kind === 'identity'
        ? {seed, identityIndex: src.identityIndex}
        : {privateKey: await this.requireMasternodeKey(walletId, src.publicKey, seed)}
      try {
        return await this.platform.request('identityWithdrawal', prepared.network, {
          source,
          ...prepared.request,
        })
      } finally {
        if ('privateKey' in source) source.privateKey.fill(0)
      }
    })
    return {
      stHash,
      amountCredits: prepared.amountCredits,
      feeCredits: prepared.feeCredits,
      fromAddress: prepared.fromAddress,
      toAddress: prepared.toAddress,
    }
  }

  // A masternode owner identity signs with the Core key Platform set as its
  // transfer key, which only this wallet's masternode keys can resolve.
  private async requireMasternodeKey(walletId: string, publicKey: Uint8Array, seed: Uint8Array): Promise<Uint8Array> {
    const key = await this.masternodes.identityKeyFor(walletId, publicKey, seed)
    if (key == null) throw new Error('This wallet does not hold the key that controls this masternode identity')
    return key
  }
}
