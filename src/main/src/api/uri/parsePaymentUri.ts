import type { IpcMainInvokeEvent } from 'electron'
import type { Network } from '../../types/Network'
import type { PaymentUriParseResult } from '../../types/PaymentUri'
import { parsePaymentUri } from '../../utils/bip21'

export class ParsePaymentUriHandler {
  handle = async (
    _event: IpcMainInvokeEvent,
    uri: string,
    network: Network,
  ): Promise<PaymentUriParseResult> => {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }
    return parsePaymentUri(uri, network)
  }
}
