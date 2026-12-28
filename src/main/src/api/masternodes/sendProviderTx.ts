import { Logger } from '../../utils/logger'
import { MasternodeService } from '../../services/core/MasternodeService'
import { WalletSyncService } from '../../services/core/WalletSyncService'
import { WalletService } from '../../services/wallet/WalletService'
import { PreparedProviderTx } from '../../types/Masternode'

const log = new Logger('masternodes')

export async function broadcastProviderTx(
  walletSyncService: WalletSyncService,
  txHex: string,
  fee: bigint,
): Promise<{txid: string; fee: bigint; peersAcked: number}> {
  log.info(`provider tx (fee ${fee} duffs): broadcasting`)
  // Peers drop an invalid tx without a reason, so the bytes are the only trace.
  const broadcast = await walletSyncService.broadcastTransaction(txHex).catch(error => {
    log.error(`provider tx broadcast failed, rawtx: ${txHex}`)
    throw error
  })
  log.info(`provider tx ${broadcast.txid} delivered to ${broadcast.peersDelivered.length} peer(s)`)
  return {txid: broadcast.txid, fee, peersAcked: broadcast.peersDelivered.length}
}

export async function sendProviderTx(
  masternodes: MasternodeService,
  walletService: WalletService,
  walletSyncService: WalletSyncService,
  walletId: string,
  password: string,
  prepared: PreparedProviderTx,
): Promise<{txid: string; fee: bigint; peersAcked: number}> {
  const signed = await walletService.withUnlockedWallet(walletId, password, async ({seed}) =>
    masternodes.signProviderTx(prepared, seed))
  return broadcastProviderTx(walletSyncService, signed.txHex, signed.fee)
}
