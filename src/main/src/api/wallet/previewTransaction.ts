import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreTransactionService } from '../../services/core/CoreTransactionService'
import { FeeService } from '../../services/wallet/FeeService'
import { WalletService } from '../../services/wallet/WalletService'
import { PreviewParams, TransactionPreview } from '../../types/TransactionPreview'
import { FeeOperation } from '../../../platform/types/messages'
import { requireFeeOperation, validatePreviewTransactionRequest } from '../../utils/feeRequestValidation'

export class PreviewTransactionHandler {
  private feeService: FeeService
  private walletService: WalletService
  private coreTransactionService: CoreTransactionService

  constructor(
    feeService: FeeService,
    walletService: WalletService,
    coreTransactionService: CoreTransactionService,
  ) {
    this.feeService = feeService
    this.walletService = walletService
    this.coreTransactionService = coreTransactionService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    operation: FeeOperation,
    params: PreviewParams,
  ): Promise<TransactionPreview> => {
    const validOperation = requireFeeOperation(operation)
    validatePreviewTransactionRequest(validOperation, params)
    if (validOperation === 'coreSend') {
      const wallet = await this.walletService.getWalletById(walletId)
      if (wallet != null) {
        for (const recipient of params.recipients) {
          this.coreTransactionService.classifyAddress(recipient.address, wallet.network)
        }
        if (params.changeTo != null) {
          this.coreTransactionService.requireChangeAddress(params.changeTo, wallet.network)
        }
      }
    }
    return this.feeService.previewTransaction(walletId, validOperation, params)
  }
}
