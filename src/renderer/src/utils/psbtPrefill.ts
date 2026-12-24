import type { PsbtPrefill } from '@renderer/types/Psbt'

let pendingPrefill: PsbtPrefill | null = null

export function setPsbtPrefill(prefill: PsbtPrefill): void {
  pendingPrefill = prefill
}

export function consumePsbtPrefill(): PsbtPrefill | null {
  const value = pendingPrefill
  pendingPrefill = null
  return value
}
