import type { PsbtAnalysis, PsbtInputAnalysis, PsbtStatus } from '@renderer/api/types'
import { PSBT_COPY } from '@renderer/constants/psbt'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { PsbtBroadcastEntry } from '@renderer/types/Psbt'

const sessionBroadcasts = new Map<string, PsbtBroadcastEntry>()

export function getSessionPsbtBroadcast(unsignedTxid: string): PsbtBroadcastEntry | null {
  return sessionBroadcasts.get(unsignedTxid) ?? null
}

export function setSessionPsbtBroadcast(unsignedTxid: string, entry: PsbtBroadcastEntry | null): void {
  if (entry == null) sessionBroadcasts.delete(unsignedTxid)
  else sessionBroadcasts.set(unsignedTxid, entry)
}

export function psbtStatusTone(status: PsbtStatus): StatusPillTone {
  switch (status) {
    case 'complete':
      return StatusPillTone.Success
    case 'needsSignatures':
      return StatusPillTone.Warning
    case 'missingInputInfo':
      return StatusPillTone.Danger
  }
}

export function psbtInputBadge(input: PsbtInputAnalysis): { tone: StatusPillTone; label: string } {
  if (!input.hasPrevTx) {
    return { tone: StatusPillTone.Danger, label: PSBT_COPY.missingPrevTxBadge }
  }
  if (input.signed) {
    return { tone: StatusPillTone.Success, label: PSBT_COPY.signedInputBadge }
  }
  if (input.partialSigCount > 0) {
    return { tone: StatusPillTone.Accent, label: `${input.partialSigCount} sig` }
  }
  return { tone: StatusPillTone.Inactive, label: PSBT_COPY.unsignedInputBadge }
}

export function psbtStatusNotice(analysis: PsbtAnalysis): string | null {
  if (analysis.status === 'missingInputInfo') return PSBT_COPY.missingPrevTxNotice
  if (analysis.signability === 'specialTransaction') return PSBT_COPY.specialTxNotice
  if (analysis.status === 'complete') return null
  if (analysis.signability === 'noWallet') return PSBT_COPY.noWalletNotice
  if (analysis.signability === 'noMatchingKeys') return PSBT_COPY.noMatchingKeysNotice
  return null
}

export function psbtBroadcastNotice(entry: PsbtBroadcastEntry | null): string | null {
  if (entry == null) return null
  if (entry.kind === 'pending') return PSBT_COPY.broadcastAlreadyPending
  if (entry.kind === 'sent') return PSBT_COPY.broadcastAlreadySent
  return PSBT_COPY.broadcastOutcomeUnknown
}

export function suggestedPsbtFilename(analysis: PsbtAnalysis): string {
  const shortId = analysis.unsignedTxid.slice(0, 12)
  return `transaction-${shortId}.psbt`
}

export function formatPsbtError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const lower = raw.toLowerCase()
  if (lower.includes('invalid wallet password') || lower.includes('invalid password')) {
    return PSBT_COPY.invalidPasswordError
  }
  return raw !== '' ? raw : fallback
}

export function formatFeeRatePerByte(duffsPerKb: bigint | null): string {
  if (duffsPerKb == null) return PSBT_COPY.unknownValue
  const whole = duffsPerKb / 1000n
  const frac = ((duffsPerKb % 1000n) / 10n).toString().padStart(2, '0')
  return `${whole}.${frac} duff/B`
}
