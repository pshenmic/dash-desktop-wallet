import { BrowserWindow, desktopCapturer, dialog, nativeImage } from 'electron'
import { readFile, stat } from 'fs/promises'
import jsQR from 'jsqr'
import {
  QR_ALLOWED_EXTENSIONS,
  QR_MAX_IMAGE_BYTES,
  QR_MAX_IMAGE_PIXELS,
  QR_SCREEN_MAX_HEIGHT,
  QR_SCREEN_MAX_WIDTH,
} from '../../constants/bip70'
import type { QrScanResult, ScreenCaptureResult } from '../../types/PaymentUri'

function bgraToRgbaClamped(bgra: Buffer, pixelCount: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(pixelCount * 4)
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4
    rgba[o] = bgra[o + 2]
    rgba[o + 1] = bgra[o + 1]
    rgba[o + 2] = bgra[o]
    rgba[o + 3] = bgra[o + 3]
  }
  return rgba
}

export class QrScanService {
  decodeImageBuffer(data: Uint8Array): QrScanResult {
    if (data.byteLength === 0) {
      throw new Error('Image data is empty')
    }
    if (data.byteLength > QR_MAX_IMAGE_BYTES) {
      throw new Error('Image file is too large (max 20 MB)')
    }

    const image = nativeImage.createFromBuffer(Buffer.from(data))
    if (image.isEmpty()) {
      throw new Error('Could not read image. Use a PNG, JPEG, or BMP file.')
    }

    const { width, height } = image.getSize()
    if (width <= 0 || height <= 0 || width * height > QR_MAX_IMAGE_PIXELS) {
      throw new Error('Image dimensions are unsupported or exceed 40 MP')
    }

    const bitmap = image.toBitmap()
    const pixelCount = width * height
    if (bitmap.byteLength < pixelCount * 4) {
      throw new Error('Decoded image bitmap is incomplete')
    }

    const rgba = bgraToRgbaClamped(bitmap, pixelCount)
    const code = jsQR(rgba, width, height, { inversionAttempts: 'attemptBoth' })
    if (!code || code.data.length === 0) {
      throw new Error('No QR code found in the image')
    }

    return { texts: [code.data] }
  }

  async scanFromFile(owner: BrowserWindow | null): Promise<QrScanResult | null> {
    const options = {
      title: 'Select QR code image',
      properties: ['openFile'] as Array<'openFile'>,
      filters: [
        { name: 'Images', extensions: QR_ALLOWED_EXTENSIONS },
        { name: 'All Files', extensions: ['*'] },
      ],
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    const filePath = result.filePaths[0]
    const info = await stat(filePath)
    if (info.size > QR_MAX_IMAGE_BYTES) {
      throw new Error('Image file is too large (max 20 MB)')
    }
    const bytes = await readFile(filePath)
    return this.decodeImageBuffer(bytes)
  }

  async captureScreen(): Promise<ScreenCaptureResult | null> {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: QR_SCREEN_MAX_WIDTH, height: QR_SCREEN_MAX_HEIGHT },
    })
    const primary = sources[0]
    if (!primary || primary.thumbnail.isEmpty()) {
      return null
    }
    const size = primary.thumbnail.getSize()
    return {
      dataUrl: primary.thumbnail.toDataURL(),
      width: size.width,
      height: size.height,
    }
  }
}
