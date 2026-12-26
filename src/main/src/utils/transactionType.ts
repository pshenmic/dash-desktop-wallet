import {CORE_TRANSACTION_TYPE_NAMES} from '../constants/chain'

export function coreTransactionType(raw: Uint8Array | null | undefined): string | null {
  if (raw == null || raw.byteLength < 4) return null
  const type = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint16(2, true)
  return CORE_TRANSACTION_TYPE_NAMES[type] ?? null
}
