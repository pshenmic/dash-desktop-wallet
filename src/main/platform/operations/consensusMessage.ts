import {decode} from 'cbor2'
import {deserializeConsensusError} from 'dash-platform-sdk/src/utils/deserializeConsensusError.js'

import {BASE64_ERROR_PAYLOAD, CONSENSUS_DATA} from '../constants'

function encodedPayload(message: string): string | null {
  const prefixed = CONSENSUS_DATA.exec(message)?.[1]
  if (prefixed != null) return prefixed
  const trimmed = message.trim()
  return BASE64_ERROR_PAYLOAD.test(trimmed) ? trimmed : null
}

function decodePayload(encoded: string): string | null {
  try {
    const decoded = deserializeConsensusError(encoded)
    if (decoded.length > 0) return decoded
  } catch {
    // Newer DAPI errors carry a CBOR platform error instead of a bincode consensus error.
  }
  try {
    const decoded: unknown = decode(Buffer.from(encoded, 'base64'))
    if (decoded != null && typeof decoded === 'object' && !Array.isArray(decoded)) {
      const message = (decoded as {message?: unknown}).message
      if (typeof message === 'string' && message.length > 0) return message
    }
  } catch {
    // Not every binary payload is an error we know how to read.
  }
  return null
}

export function consensusMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const encoded = encodedPayload(message)
  if (encoded == null) return message
  return decodePayload(encoded) ?? message
}
