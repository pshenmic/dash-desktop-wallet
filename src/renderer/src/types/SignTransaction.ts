import type { TransactionType } from 'dash-core-sdk'
import type { Network, SigningKeyDto } from '@renderer/api/types'

export type TransferPageMode = 'send' | 'sign'

export interface SignTransactionPanelProps {
  walletId: string | null
  network: Network | null
}

export type DecodedOutputScriptKind = 'p2pkh' | 'p2sh' | 'sharedCollateral' | 'opReturn' | 'other'

export interface DecodedTransactionInput {
  index: number
  txId: string
  vOut: number
  sequence: number
  scriptSigHex: string
  scriptSigAsm: string
  isSigned: boolean
  recoveredSignerAddress: string | null
}

export interface DecodedTransactionOutput {
  index: number
  satoshis: bigint
  address: string | null
  scriptKind: DecodedOutputScriptKind
  scriptLabel: string
  scriptHex: string
}

export interface DecodedTransaction {
  txid: string
  hex: string
  version: number
  type: TransactionType
  typeLabel: string
  nLockTime: number
  inputs: DecodedTransactionInput[]
  outputs: DecodedTransactionOutput[]
}

export type DecodedTransactionResult =
  | { transaction: DecodedTransaction; error: null }
  | { transaction: null; error: string | null }

export interface InputSigningAssignment {
  inputIndex: number
  key: SigningKeyDto
}

export interface SignedTransactionResult {
  signedHex: string
  signedInputIndices: number[]
  signedCount: number
  totalInputs: number
  allInputsSigned: boolean
}
