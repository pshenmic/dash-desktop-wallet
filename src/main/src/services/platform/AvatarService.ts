import {nativeImage, net} from 'electron'
import {
  AVATAR_CACHE_MAX_ENTRIES,
  AVATAR_CACHE_TTL_MS,
  AVATAR_FETCH_TIMEOUT_MS,
  AVATAR_MAX_REDIRECTS,
  AVATAR_PREVIEW_SIZE_PX,
  MAX_AVATAR_BYTES,
} from '../../constants/dashPayEnhancements'
import type {AvatarPreview} from '../../types/DashPayEnhancements'
import {
  computeAvatarHash,
  computeDHashFromRgba,
  isAllowedAvatarMimeType,
  normalizeAvatarUrl,
} from '../../utils/dashPayProfile'

interface CachedAvatar {
  preview: AvatarPreview
  expiresAt: number
}

export class AvatarService {
  private readonly cache = new Map<string, CachedAvatar>()

  async fetchAndPreview(rawUrl: string): Promise<AvatarPreview> {
    const url = normalizeAvatarUrl(rawUrl)
    const now = Date.now()
    const cached = this.cache.get(url)
    if (cached != null && cached.expiresAt > now) {
      return cached.preview
    }

    const {bytes, mimeType} = await this.fetchImageBytes(url)
    const avatarHash = computeAvatarHash(bytes)
    let dataUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`
    let avatarFingerprint = avatarHash.slice(0, 16)
    let width: number | null = null
    let height: number | null = null

    try {
      const image = nativeImage.createFromBuffer(Buffer.from(bytes))
      if (!image.isEmpty()) {
        const size = image.getSize()
        width = size.width
        height = size.height

        const minSide = Math.min(size.width, size.height)
        const square = minSide > 0 && size.width !== size.height
          ? image.crop({
              x: Math.floor((size.width - minSide) / 2),
              y: Math.floor((size.height - minSide) / 2),
              width: minSide,
              height: minSide,
            })
          : image

        const resized = square.resize({width: AVATAR_PREVIEW_SIZE_PX, height: AVATAR_PREVIEW_SIZE_PX, quality: 'good'})
        const png = resized.toPNG()
        if (png.byteLength > 0) {
          dataUrl = `data:image/png;base64,${png.toString('base64')}`
        }

        const small = square.resize({width: 9, height: 8, quality: 'good'})
        const bitmap = small.toBitmap()
        if (bitmap.byteLength >= 9 * 8 * 4) {
          // Electron toBitmap() returns BGRA on Windows/Linux; swap R/B for luminance.
          const rgba = new Uint8Array(bitmap.byteLength)
          for (let i = 0; i < bitmap.byteLength; i += 4) {
            rgba[i] = bitmap[i + 2]
            rgba[i + 1] = bitmap[i + 1]
            rgba[i + 2] = bitmap[i]
            rgba[i + 3] = bitmap[i + 3]
          }
          avatarFingerprint = computeDHashFromRgba(rgba, 9, 8)
        }
      }
    } catch {
      // Fallback keeps the validated raw data URL and hash prefix when nativeImage is unavailable.
    }

    const preview: AvatarPreview = {
      url,
      dataUrl,
      mimeType,
      byteLength: bytes.byteLength,
      avatarHash,
      avatarFingerprint,
      width,
      height,
    }

    this.setCached(url, preview, now + AVATAR_CACHE_TTL_MS)
    return preview
  }

  getCachedDataUrl(rawUrl: string | null): string | null {
    if (!rawUrl) return null
    const cached = this.cache.get(rawUrl.trim())
    if (!cached || cached.expiresAt <= Date.now()) return null
    return cached.preview.dataUrl
  }

  private setCached(url: string, preview: AvatarPreview, expiresAt: number): void {
    if (this.cache.size >= AVATAR_CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value
      if (oldestKey != null) this.cache.delete(oldestKey)
    }
    this.cache.set(url, {preview, expiresAt})
  }

  private async fetchImageBytes(startUrl: string): Promise<{bytes: Uint8Array; mimeType: string}> {
    let currentUrl = startUrl
    for (let attempt = 0; attempt <= AVATAR_MAX_REDIRECTS; attempt++) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), AVATAR_FETCH_TIMEOUT_MS)
      try {
        const response = await net.fetch(currentUrl, {
          redirect: 'manual',
          signal: controller.signal,
        })

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location')
          if (!location) throw new Error('Avatar redirect missing location')
          currentUrl = normalizeAvatarUrl(new URL(location, currentUrl).toString())
          continue
        }

        if (!response.ok) {
          throw new Error(`Avatar fetch failed with HTTP ${response.status}`)
        }

        const contentType = response.headers.get('content-type') ?? ''
        if (!isAllowedAvatarMimeType(contentType)) {
          throw new Error('Avatar URL must return a PNG, JPEG, WebP, or GIF image')
        }
        const mimeType = contentType.split(';', 1)[0].trim().toLowerCase()

        const contentLength = Number(response.headers.get('content-length') ?? '0')
        if (Number.isFinite(contentLength) && contentLength > MAX_AVATAR_BYTES) {
          throw new Error('Avatar image exceeds 2 MB limit')
        }

        const arrayBuffer = await response.arrayBuffer()
        if (arrayBuffer.byteLength === 0) throw new Error('Avatar image is empty')
        if (arrayBuffer.byteLength > MAX_AVATAR_BYTES) {
          throw new Error('Avatar image exceeds 2 MB limit')
        }

        return {bytes: new Uint8Array(arrayBuffer), mimeType}
      } finally {
        clearTimeout(timer)
      }
    }
    throw new Error('Too many avatar redirects')
  }
}
