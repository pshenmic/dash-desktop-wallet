import {Transaction as SDKTransaction} from 'dash-core-sdk'
import {IpcMainInvokeEvent} from 'electron/utility'
import {WalletService} from '../../services/wallet/WalletService'
import {SignTransactionInput} from '../../types/SigningKey'

export class SignTransactionHandler {
  private walletService: WalletService

  constructor(walletService: WalletService) {
    this.walletService = walletService
  }

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    txHex: string,
    inputs: SignTransactionInput[],
    password: string,
  ): Promise<string> => {
    if (inputs.length === 0) throw new Error('No inputs selected to sign')
    const transaction = SDKTransaction.fromHex(txHex)
    const seen = new Set<number>()
    for (const {inputIndex} of inputs) {
      if (!Number.isInteger(inputIndex) || inputIndex < 0 || inputIndex >= transaction.inputs.length) {
        throw new Error(`Input ${inputIndex} is not in the transaction`)
      }
      if (seen.has(inputIndex)) throw new Error(`Input ${inputIndex} is listed twice`)
      seen.add(inputIndex)
    }
    return this.walletService.withUnlockedWallet(walletId, password, ({wallet, seed}) =>
      this.walletService.signTransaction(wallet, txHex, inputs, seed))
  }
}
