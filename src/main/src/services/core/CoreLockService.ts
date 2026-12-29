import {AddressDAO} from '../../database/AddressDAO'
import {WalletDAO} from '../../database/WalletDAO'
import {WalletProviderFactory} from '../../providers/WalletProviderFactory'
import {BuiltAssetLock} from '../../types/AssetLock'
import {TxLockStatus} from '../../types/TxLockStatus'
import {pickSecondOutputAddress, selectTransferInputs} from '../../utils/transferInputs'
import {ASSET_LOCK_PAYLOAD_BYTES} from '../../constants/chain'
import {CoreSpendSource} from '../../types/CoinSelection'
import {coreFeeDuffsFor} from '../../utils/coreFeeRate'
import {Preferences} from '../../preferences'
import {requireWallet} from '../../utils/requireWallet'
import {coreTransactions} from '../../protocol/core/transactions'

export class CoreLockService {
  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly addressDAO: AddressDAO,
    private readonly providers: WalletProviderFactory,
    private readonly preferences: Preferences,
  ) {}

  async buildAssetLock(
    walletId: string,
    amountDuffs: bigint,
    seed: Uint8Array,
    credit?: {address: string; derivationPath: string},
    source?: CoreSpendSource,
  ): Promise<BuiltAssetLock> {
    const network = (await requireWallet(this.walletDAO, walletId)).network

    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const provider = this.providers.forWallet(walletId, network)
    await provider.ensureReady()
    const {coreFeeMultiplier} = this.preferences.general
    const {transferInputs, inputTotal, changeAddress, feeDuffs} =
      selectTransferInputs(
        grouped,
        await this.providers.spendableUtxos(walletId, network, source),
        amountDuffs,
        inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, 1, true, ASSET_LOCK_PAYLOAD_BYTES),
        source,
      )

    const creditTarget = credit ?? pickSecondOutputAddress(grouped, changeAddress)

    const tx = await coreTransactions.buildSignedAssetLock({
      inputs: transferInputs,
      amountDuffs,
      creditAddress: creditTarget.address,
      changeAddress,
      inputTotal,
      feeDuffs,
      seed,
      network,
    })

    return {
      tx,
      txid: tx.hash(),
      creditAddress: creditTarget.address,
      creditDerivationPath: creditTarget.derivationPath,
      inputAddresses: transferInputs.map(input => input.address),
    }
  }

  async getTxLockStatus(walletId: string, txid: string): Promise<TxLockStatus> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    return this.providers.forWallet(walletId, wallet.network).getTxLockStatus(txid)
  }
}
