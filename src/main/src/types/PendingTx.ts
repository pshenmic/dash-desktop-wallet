// A tx still awaiting confirmation, ours or an incoming one the lock pool saw.
// raw is replayed for rebroadcast.
export interface PendingTx {
  txid: string
  raw: Uint8Array
  instantLocked: boolean
  // Only our own broadcasts may be re-pushed.
  isLocal: boolean
}