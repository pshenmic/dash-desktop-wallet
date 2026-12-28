import { IpcMainInvokeEvent } from 'electron/utility'
import { AssetLockFundingState } from '../../types/AssetLockFunding'
import {AssetLockFundingProcess} from '../../processes/AssetLockFundingProcess'
import {AssetLockFundingKind} from '../../types/AssetLock'
import {CoreSpendSource} from '../../types/CoinSelection'
import {requireShieldedAddress} from '../../utils/shieldedAddress'

export class StartAssetLockFundingHandler {
  constructor(private readonly funding: AssetLockFundingProcess) {}

  handle = async (
    _event: IpcMainInvokeEvent,
    walletId: string,
    toPlatformAddress: string,
    amountDuffs: bigint,
    password: string,
    kind?: AssetLockFundingKind,
    source?: CoreSpendSource,
  ): Promise<AssetLockFundingState> => {
    if (amountDuffs <= 0n) {
      throw new Error('Amount must be greater than zero')
    }
    const fundingKind = kind ?? 'address'
    let destination = toPlatformAddress
    switch (fundingKind) {
      case 'shielded':
        destination = requireShieldedAddress(toPlatformAddress)
        break
      case 'identity':
        destination = ''
        break
      case 'identityTopUp':
        if (typeof toPlatformAddress !== 'string' || toPlatformAddress.trim().length === 0) {
          throw new Error('Identity identifier is required')
        }
        break
      case 'address':
        break
      default:
        throw new Error(`Unknown asset lock funding kind: ${kind}`)
    }
    return this.funding.start(walletId, password, {kind: fundingKind, destination, amountDuffs, source})
  }
}
