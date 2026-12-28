import { IpcMainInvokeEvent } from 'electron/utility'
import { classifyAddress, requireChangeAddress } from '../../utils/coreAddress'
import { PlatformAddressService } from '../../services/platform/PlatformAddressService'
import { ShieldedService } from '../../services/platform/ShieldedService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PreviewParams, TransactionPreview } from '../../types/TransactionPreview'
import { FeeOperation, PoolSpendOperation } from '../../../platform/types/messages'
import { feeGroup } from '../../utils/feeGroup'
import { requireFeeOperation, validatePreviewTransactionRequest } from '../../utils/feeRequestValidation'

export class PreviewTransactionHandler {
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
    params: PreviewParams,
  ): Promise<TransactionPreview> => {
    const validOperation = requireFeeOperation(operation)
    validatePreviewTransactionRequest(validOperation, params)
    const wallet = await this.wallets.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    if (validOperation === 'coreSend') {
      for (const recipient of params.recipients) {
        classifyAddress(recipient.address, wallet.network)
      }
      if (params.changeTo != null) {
        requireChangeAddress(params.changeTo, wallet.network)
      }
    }

    const group = feeGroup(validOperation)
    const candidates = group === 'addressFunded' || group === 'shield'
      ? await this.addresses.loadCandidates(wallet)
      : []
    const shieldedPlan = group === 'shielded'
      ? await this.shielded.planSpend(
        walletId, validOperation as PoolSpendOperation, params.amountCredits, params.shieldedSource ?? null, params.recipients.length)
      : null
    return this.fee.previewTransaction(wallet, validOperation, params, candidates, shieldedPlan)
  }
}
