import type { IpcMainInvokeEvent } from 'electron'
import { QrScanService } from '../../services/app/QrScanService'
import type { QrScanResult } from '../../types/PaymentUri'

export class ScanQrFromImageHandler {
  constructor(private readonly qrScanService: QrScanService) {}

  handle = async (_event: IpcMainInvokeEvent, data: Uint8Array): Promise<QrScanResult> => {
    return this.qrScanService.decodeImageBuffer(data)
  }
}
