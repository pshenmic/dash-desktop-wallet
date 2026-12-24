import { net } from 'electron'
import {
  GIFT_CARD_HTTP_TIMEOUT_MS,
  GIFT_CARD_MAX_ERROR_BYTES,
  GIFT_CARD_MAX_RESPONSE_BYTES,
} from '../../../constants/giftCards'

export interface HttpResponseResult {
  status: number
  ok: boolean
  text: string
  url: string
}

export class GiftCardHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly bodyText: string,
  ) {
    super(message)
    this.name = 'GiftCardHttpError'
  }
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get('content-length')
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new Error('The provider returned an oversized response.')
  }
  if (!response.body) {
    return ''
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new Error('The provider returned an oversized response.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined)
}

export async function giftCardFetch(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = GIFT_CARD_HTTP_TIMEOUT_MS,
): Promise<HttpResponseResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await net.fetch(url, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    })
    if (response.status >= 300 && response.status < 400) {
      throw new GiftCardHttpError('Provider returned an unexpected redirect.', response.status, '')
    }
    const maxBytes = response.ok ? GIFT_CARD_MAX_RESPONSE_BYTES : GIFT_CARD_MAX_ERROR_BYTES
    const text = await readBoundedText(response, maxBytes)
    return {
      status: response.status,
      ok: response.ok,
      text,
      url: response.url || url,
    }
  } finally {
    clearTimeout(timer)
  }
}

export function buildProviderUrl(
  base: string,
  segments: readonly string[],
  query: Record<string, string | number | undefined> = {},
): string {
  const url = new URL(base)
  const basePath = url.pathname.replace(/\/+$/, '')
  const encoded = segments.map(s => encodeURIComponent(s)).join('/')
  url.pathname = encoded ? `${basePath}/${encoded}` : `${basePath}/`
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) {
      url.searchParams.set(k, String(v))
    }
  }
  return url.toString()
}

export function sanitizeProviderError(raw: string, maxLen = 160): string | null {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
  return cleaned.length > 0 ? cleaned : null
}
