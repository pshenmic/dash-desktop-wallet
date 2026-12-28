import { IpcMainInvokeEvent } from 'electron/utility'
import { MasternodeService } from '../../services/core/MasternodeService'
import { MasternodeUpdateResult, RevocationReason } from '../../types/Masternode'
import { REVOCATION_REASON_CODE } from '../../constants/chain'
import { requireProTxHash } from '../../utils/providerTx'

export class RevokeMasternodeHandler {
  private masternodes: MasternodeService

  constructor(masternodes: MasternodeService) {
    this.masternodes = masternodes
  }

  handle = async (_event: IpcMainInvokeEvent, walletId: string, proTxHash: string, reason: RevocationReason, password: string): Promise<MasternodeUpdateResult> => {
    requireProTxHash(proTxHash)
    if (typeof reason !== 'string' || !Object.hasOwn(REVOCATION_REASON_CODE, reason)) {
      throw new Error(`Unknown revocation reason: ${reason}`)
    }
    return this.masternodes.revoke(walletId, proTxHash, reason, password)
  }
}
