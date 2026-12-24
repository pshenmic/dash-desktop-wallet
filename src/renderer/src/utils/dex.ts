import type { DexOrderDto, DexQuoteDto } from '@renderer/api/types'

export function formatDexDuration(seconds: number | null): string {
  if (seconds == null || seconds <= 0) return '—'
  if (seconds < 60) return `~${Math.round(seconds)}s`
  return `~${Math.max(1, Math.round(seconds / 60))} min`
}

export function formatDexCountdown(expiresAt: number | null, nowSecs: number): string | null {
  if (expiresAt == null) return null
  const remaining = expiresAt - nowSecs
  if (remaining <= 0) return 'Expired'
  const mins = Math.floor(remaining / 60)
  const secs = remaining % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function formatDexUsd(amount: string, priceUsd: number): string | null {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return null
  const total = n * priceUsd
  if (total < 0.01) return '<$0.01'
  return `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatDexUnitPrice(priceUsd: number): string {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return '—'
  if (priceUsd >= 1000) return `$${Math.round(priceUsd).toLocaleString('en-US')}`
  if (priceUsd >= 1) return `$${priceUsd.toFixed(2)}`
  return `$${priceUsd.toFixed(4)}`
}

export function formatDexRate(quote: DexQuoteDto): string {
  const from = Number(quote.fromAmount)
  const to = Number(quote.expectedToAmount)
  if (!Number.isFinite(from) || !Number.isFinite(to) || from <= 0 || to <= 0) return '—'
  const ratio = to / from
  const formatted = ratio >= 100
    ? ratio.toFixed(2)
    : ratio >= 1
      ? ratio.toFixed(4)
      : ratio.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
  return `1 ${quote.fromAsset} ≈ ${formatted} ${quote.toAsset}`
}

export function formatOrderPairTitle(order: DexOrderDto): string {
  return `${order.amountIn} ${order.fromAsset} → ${order.actualOut ?? order.expectedOut} ${order.toAsset}`
}

export function formatOrderTimestamp(unixSecs: number): string {
  return new Date(unixSecs * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
