import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import type { MasternodeDiscoveryProcess } from '../../processes/MasternodeDiscoveryProcess'
import { WalletService } from '../../services/wallet/WalletService'
import { Masternode, MasternodeKeyChain } from '../../types/Masternode'
import { parseMasternodeKey } from '../../utils/masternodeKeys'

export class ImportMasternodeKeyHandler {
  constructor(
    private readonly masternodes: MasternodeService,
    private readonly walletService: WalletService,
    private readonly discovery: MasternodeDiscoveryProcess,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string, role: MasternodeKeyChain, key: string, password?: string): Promise<Masternode[] | null> => {
    const wallet = await this.walletService.getWalletById(walletId)
    if (wallet == null) throw new Error('Wallet not found')
    const {publicKey, secret} = parseMasternodeKey(role, key, wallet.network)
    if (secret != null && (password == null || password.length === 0)) {
      throw new Error('A wallet password is required to save an imported masternode key')
    }
    await this.masternodes.importKey(walletId, role, publicKey, secret, password)
    await this.discovery.rediscover(walletId)
    return this.masternodes.nodesForKey(walletId, {role, publicKey})
  }
}
