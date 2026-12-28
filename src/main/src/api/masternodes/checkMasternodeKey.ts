import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletService } from '../../services/wallet/WalletService'
import { MasternodeKeyChain, NetworkMasternode } from '../../types/Masternode'
import { parseMasternodeKey } from '../../utils/masternodeKeys'

export class CheckMasternodeKeyHandler {
  private masternodes: MasternodeService
  private walletService: WalletService

  constructor(masternodes: MasternodeService, walletService: WalletService) {
    this.masternodes = masternodes
    this.walletService = walletService
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, role: MasternodeKeyChain, key: string): Promise<NetworkMasternode[] | null> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const {publicKey} = parseMasternodeKey(role, key, wallet.network)
    return this.masternodes.checkKey(walletId, role, publicKey)
  }
}
