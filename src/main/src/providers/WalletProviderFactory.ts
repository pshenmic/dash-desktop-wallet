import {AddressDAO} from '../database/AddressDAO'
import {MasternodeDAO} from '../database/MasternodeDAO'
import {TransactionDAO} from '../database/TransactionDAO'
import {WalletDAO} from '../database/WalletDAO'
import type {Preferences} from '../preferences'
import type {PrevOutResolver} from './PrevOutResolver'
import {WalletSyncService} from '../services/core/WalletSyncService'
import {CoreSpendSource} from '../types/CoinSelection'
import {GeoIPLookup} from '../types/GeoIP'
import {Network} from '../types/Network'
import {UTXO} from '../types/UTXO'
import {withoutCollaterals} from '../utils/masternodes'
import {DashscanWalletProvider} from './DashscanWalletProvider'
import {P2PWalletProvider} from './P2PWalletProvider'
import {WalletProvider} from './WalletProvider'

export class WalletProviderFactory {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly addressDAO: AddressDAO,
    private readonly transactionDAO: TransactionDAO,
    private readonly preferences: Preferences,
    private readonly walletSyncService: WalletSyncService,
    private readonly prevOuts: PrevOutResolver,
    private readonly masternodeDAO: MasternodeDAO,
    private readonly geoIP: GeoIPLookup,
  ) {}

  forWallet(walletId: string, network: Network): WalletProvider {
    if (this.preferences.general.connectionType === 'p2p') {
      return new P2PWalletProvider(this.transactionDAO, walletId, this.walletSyncService, this.addressDAO, this.prevOuts, network, this.geoIP)
    }
    return new DashscanWalletProvider(
      network,
      walletId,
      this.addressDAO,
      this.walletDAO,
      this.transactionDAO,
      this.geoIP,
    )
  }

  // The coins a send, fee quote or asset lock selects from, in either mode.
  async spendableUtxos(walletId: string, network: Network, source?: CoreSpendSource): Promise<UTXO[]> {
    const [utxos, collaterals] = await Promise.all([
      this.forWallet(walletId, network).getWalletUtxos(),
      this.masternodeDAO.getCollaterals(walletId),
    ])
    return withoutCollaterals(utxos, collaterals, source)
  }
}
