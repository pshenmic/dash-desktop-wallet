import type { Bip70FailureReason, ParsedPaymentUri, PaymentUriRejectionReason } from '@renderer/api/types'
import { BIP70_FAILURE_MESSAGES, URI_REJECTION_MESSAGES } from '@renderer/constants/uri'
import { DestinationKind } from '@renderer/enums/DestinationKind'
import type { SendRecipientDraft } from '@renderer/types/SendDraft'
import type { RecipientDuplicateSummary, UriBannerData } from '@renderer/types/Uri'

export function isPaymentUriCandidate(text: string): boolean {
  return /^(dash|pay):/i.test(text.trim())
}

export function destinationKindForUriClass(
  addressClass: ParsedPaymentUri['addressClass'],
): DestinationKind {
  if (addressClass === 'platform') return DestinationKind.PlatformAddress
  if (addressClass === 'shielded') return DestinationKind.Shielded
  return DestinationKind.CoreAddress
}

export function uriRejectionMessage(reason: PaymentUriRejectionReason, detail?: string): string {
  const base = URI_REJECTION_MESSAGES[reason]
  return detail && reason === 'unparsable' ? `${base} (${detail})` : base
}

export function bip70FailureMessage(
  reason: Bip70FailureReason,
  expired?: boolean,
  detail?: string,
): string {
  if (reason === 'untrustedCertificate' && expired) {
    return 'The merchant certificate is expired or not yet valid.'
  }
  if (reason === 'wrongNetwork' && detail) {
    return `This payment request is for another network (${detail}).`
  }
  return BIP70_FAILURE_MESSAGES[reason]
}

export function formatBip70Expiry(expiresAtSecs: number | null, nowMs: number): string {
  if (expiresAtSecs === null) return 'No expiration'
  const remainingSecs = Math.floor(expiresAtSecs - nowMs / 1000)
  if (remainingSecs <= 0) return 'Expired'
  if (remainingSecs < 60) return `${remainingSecs}s remaining`
  const mins = Math.floor(remainingSecs / 60)
  const secs = remainingSecs % 60
  if (mins < 60) return `${mins}m ${secs.toString().padStart(2, '0')}s remaining`
  const hours = Math.floor(mins / 60)
  const remMins = mins % 60
  return `${hours}h ${remMins}m remaining`
}

export function extractUriBanner(uri: ParsedPaymentUri): UriBannerData | null {
  if (!uri.label && !uri.message && !uri.memo && !uri.user) return null
  return {
    label: uri.label,
    message: uri.message,
    memo: uri.memo,
    user: uri.user,
  }
}

export function findDuplicateRecipients(
  recipients: SendRecipientDraft[],
  caseInsensitive = false,
): RecipientDuplicateSummary {
  const counts = new Map<string, { display: string; count: number }>()
  for (const recipient of recipients) {
    const trimmed = recipient.address.trim()
    if (!trimmed) continue
    const key = caseInsensitive ? trimmed.toLowerCase() : trimmed
    const prev = counts.get(key)
    if (prev) {
      prev.count += 1
    } else {
      counts.set(key, { display: trimmed, count: 1 })
    }
  }
  const duplicates: string[] = []
  for (const entry of counts.values()) {
    if (entry.count > 1) duplicates.push(entry.display)
  }
  return { duplicates, hasDuplicates: duplicates.length > 0 }
}
