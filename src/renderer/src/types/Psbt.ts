import type { PsbtAnalysis } from '@renderer/api/types'

export interface PsbtPrefill {
  input: string | Uint8Array
  label?: string
  notice?: string
}

export interface PsbtBroadcastEntry {
  kind: 'pending' | 'sent' | 'unknown'
  txid?: string
  peersAcked?: number
}

export interface LoadedPsbtState {
  psbtBase64: string
  psbtHex: string
  psbtBytes: Uint8Array
  analysis: PsbtAnalysis
  rawTxHex: string | null
  finalizedTxid: string | null
}

export interface PsbtActionBanner {
  tone: 'success' | 'warning' | 'error' | 'info'
  text: string
}

export interface PsbtTabProps {
  walletId: string | null
}
