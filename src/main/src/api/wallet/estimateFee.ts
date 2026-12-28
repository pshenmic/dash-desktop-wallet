import { IpcMainInvokeEvent } from 'electron/utility'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { OperationFee } from '../../types/Fee'
import { FeeOperation, FeeParams, PoolSpendOperation } from '../../../platform/types/messages'
import { feeGroup } from '../../utils/feeGroup'
import { requireFeeOperation, validateEstimateFeeRequest } from '../../utils/feeRequestValidation'

export class EstimateFeeHandler {
  constructor(
    private readonly fee: FeeService,
    private readonly wallets: WalletService,
    private readonly shielded: ShieldedService,
    private readonly addresses: PlatformAddressService,
  ) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    operation: FeeOperation,
    params: FeeParams,
  ): Promise<OperationFee> => {
    const validOperation = requireFeeOperation(operation)
    validateEstimateFeeRequest(validOperation, params)
    const wallet = await this.wallets.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')

    const group = feeGroup(validOperation)
    // Priced by the pool, which carves the fee to the credit.
    if (group === 'shielded') {
      const outputCount = Array.isArray(params.recipient) ? Math.max(params.recipient.length, 1) : 1
      return this.shielded.estimateSpendFee(
        walletId, validOperation as PoolSpendOperation, params.amountCredits, params.shieldedSource ?? null, outputCount)
    }
    const candidates = group === 'addressFunded' || group === 'shield'
      ? await this.addresses.loadCandidates(wallet)
      : []
    return this.fee.estimateFee(wallet, validOperation, params, candidates)
  }
}
