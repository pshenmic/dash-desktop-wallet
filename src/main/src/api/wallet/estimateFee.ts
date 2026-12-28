import { IpcMainInvokeEvent } from 'electron/utility'
import { FeeService } from '../../services/wallet/FeeService'
import { OperationFee } from '../../types/Fee'
import { FeeOperation, FeeParams } from '../../../platform/types/messages'
import { requireFeeOperation, validateEstimateFeeRequest } from '../../utils/feeRequestValidation'

export class EstimateFeeHandler {
  private feeService: FeeService

  constructor(feeService: FeeService) {
    this.feeService = feeService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    operation: FeeOperation,
    params: FeeParams,
  ): Promise<OperationFee> => {
    const validOperation = requireFeeOperation(operation)
    validateEstimateFeeRequest(validOperation, params)
    return this.feeService.estimateFee(walletId, validOperation, params)
  }
}
