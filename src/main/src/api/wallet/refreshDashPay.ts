import { IpcMainInvokeEvent } from 'electron/utility'
import { CoreDiscoveryProcess } from '../../processes/CoreDiscoveryProcess'
import { IdentityService } from '../../services/platform/IdentityService'

export class RefreshDashPayHandler {
  constructor(
    private readonly identityService: IdentityService,
    private readonly discovery: CoreDiscoveryProcess,
  ) {}

  handle = async (_event: IpcMainInvokeEvent, walletId: string): Promise<void> => {
    await this.identityService.refreshDashPay(walletId)
    await this.discovery.rediscoverCoreAddresses(walletId)
  }
}
