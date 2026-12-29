import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { IdentityCreateResult } from '../../types/IdentityCreateResult'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { MIN_IDENTITY_FUNDING_CREDITS } from '../../constants/credits'

export class CreateIdentityFromAddressesHandler {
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
    amountCredits: bigint,
    password: string,
  ): Promise<IdentityCreateResult> => {
    if (amountCredits < MIN_IDENTITY_FUNDING_CREDITS) {
      throw new Error(`Minimum identity funding is ${MIN_IDENTITY_FUNDING_CREDITS.toString()} credits`)
    }
    const created = await this.wallets.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const candidates = await this.addresses.loadCandidates(wallet)
      const {plan, error} = await this.fee.planInputs(wallet, 'identityCreate', {
        amountCredits, recipient: '', platformSource: source,
      }, candidates)
      if (plan === null) throw new Error(error)
      const prepared = await this.transfers.prepareIdentityCreate(wallet, amountCredits, plan)
      const {stHash, identifier} = await this.platform.request('identityCreateFromAddresses', prepared.network, {seed, ...prepared.request})
      return {
        network: prepared.network,
        identityIndex: prepared.identityIndex,
        amountCredits: prepared.amountCredits,
        feeCredits: prepared.feeCredits,
        fromAddress: prepared.fromAddress,
        stHash,
        identifier,
      }
    })
    await this.transfers.recordCreatedIdentity(
      walletId,
      created.network,
      created.identityIndex,
      created.identifier,
    )
    return {
      identifier: created.identifier,
      identityIndex: created.identityIndex,
      stHash: created.stHash,
      amountCredits: created.amountCredits,
      feeCredits: created.feeCredits,
      fromAddress: created.fromAddress,
    }
  }
}
