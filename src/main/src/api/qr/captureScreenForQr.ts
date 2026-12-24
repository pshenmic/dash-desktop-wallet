import type { IpcMainInvokeEvent } from 'electron'
import { QrScanService } from '../../services/app/QrScanService'
import type { ScreenCaptureResult } from '../../types/PaymentUri'

export class CaptureScreenForQrHandler {
  constructor(private readonly qrScanService: QrScanService) {}

  handle = async (_event: IpcMainInvokeEvent): Promise<ScreenCaptureResult | null> => {
    return this.qrScanService.captureScreen()
  }
}
