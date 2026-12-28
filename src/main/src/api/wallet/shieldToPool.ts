import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { PlatformHistoryService } from '../../services/platform/PlatformHistoryService'
import { PlatformTransferService } from '../../services/platform/PlatformTransferService'
import { PlatformWorkerService } from '../../services/platform/PlatformWorkerService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PlatformSpendSource } from '../../types/PlatformTransfer'
import { ShieldResult } from '../../types/ShieldResult'
import { Logger } from '../../utils/logger'
import { requireShieldedAddress } from '../../utils/shieldedAddress'

const log = new Logger('shielded')

export class ShieldToPoolHandler {
  constructor(
    private readonly wallets: WalletService,
    private readonly transfers: PlatformTransferService,
    private readonly platform: PlatformWorkerService,
    private readonly shielded: ShieldedService,
    private readonly history: PlatformHistoryService,
    private readonly fee: FeeService,
    private readonly addresses: PlatformAddressService,
  ) {}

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
    return this.wallets.withUnlockedWallet(walletId, password, async ({wallet, seed}) => {
      const candidates = await this.addresses.loadCandidates(wallet)
      const {plan} = await this.fee.shieldPlan(wallet, {amountCredits, recipient, platformSource: source}, candidates)
      const {fromAddress, request} = await this.transfers.prepareShield(recipient, amountCredits, plan)
      const {stHash} = await this.platform.request('shield', wallet.network, {seed, ...request})
      const record = await this.shielded.buildShieldRecord(walletId, stHash, {from: fromAddress, to: recipient, credits: amountCredits})
      await this.history.recordShieldedSend(walletId, record).catch(e => log.error('failed to record a sent shield', e))

      // The refresh outlives the unlock callback, which wipes the signing seed.
      const refreshSeed = new Uint8Array(seed)
      void this.shielded.refreshNotes(walletId, wallet.network, refreshSeed).finally(() => refreshSeed.fill(0))
      return {stHash, amountCredits, fromAddress}
    })
  }
}
