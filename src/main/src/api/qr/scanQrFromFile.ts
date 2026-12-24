import { BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { QrScanService } from '../../services/app/QrScanService'
import type { QrScanResult } from '../../types/PaymentUri'

export class ScanQrFromFileHandler {
  constructor(private readonly qrScanService: QrScanService) {}

  handle = async (event: IpcMainInvokeEvent): Promise<QrScanResult | null> => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    return this.qrScanService.scanFromFile(owner)
  }
}
