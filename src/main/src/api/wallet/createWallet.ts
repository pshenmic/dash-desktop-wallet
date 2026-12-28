import { IpcMainInvokeEvent } from 'electron/utility'
import { Network } from '../../types/Network'
import { WalletService } from '../../services/wallet/WalletService'
import { ShieldedService } from '../../services/platform/ShieldedService'

export class CreateWalletHandler {
  private walletService: WalletService
  private shieldedService: ShieldedService

  constructor(walletService: WalletService, shieldedService: ShieldedService) {
    this.walletService = walletService
    this.shieldedService = shieldedService
  }

  handle = async (_event: IpcMainInvokeEvent, seedphrase: string, network: Network, password: string): Promise<string> => {
    const wordCount = seedphrase.trim().split(/\s+/).length
    if (![12, 15, 18, 21, 24].includes(wordCount)) {
      throw new Error('Seedphrase must be 12, 15, 18, 21, or 24 words')
    }
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error('Invalid network ("mainnet", "testnet")')
    }

    const walletId = await this.walletService.createWallet(seedphrase, network, password)
    // Derives and persists the shielded address list for the new wallet.
    await this.shieldedService.getAddresses(walletId, password)
    return walletId
  }
}