import { Script, Transaction, TransactionType, utils as sdkUtils } from 'dash-core-sdk'
import { OPCODES } from 'dash-core-sdk/src/constants.js'
import type {
  ImportedMasternodeKeyDto,
  ListedUtxo,
  Network,
  SignTransactionInputDto,
  WalletAddressDto,
} from '@renderer/api/types'
import {
  MIN_RAW_TX_HEX_LENGTH,
  OUTPUT_SCRIPT_LABELS,
  SIGNING_KEY_ROLE_LABELS,
  SIGN_TRANSACTION_COPY,
  TRANSACTION_TYPE_LABELS,
} from '@renderer/constants/signTransaction'
import type {
  DecodedOutputScriptKind,
  DecodedTransactionInput,
  DecodedTransactionOutput,
  DecodedTransactionResult,
  InputSigningAssignment,
  SignedTransactionResult,
  SigningKeyOption,
} from '@renderer/types/SignTransaction'

const COMPRESSED_PUBKEY_LENGTH = 33
const P2PKH_HASH_LENGTH = 20

export function normalizeTransactionHex(raw: string): string {
  return raw.trim().replace(/^0x/i, '').replace(/\s+/g, '')
}

export function isValidTransactionHex(hex: string): boolean {
  return hex.length >= MIN_RAW_TX_HEX_LENGTH
    && hex.length % 2 === 0
    && /^[0-9a-fA-F]+$/.test(hex)
}

export function transactionTypeLabel(type: TransactionType): string {
  return TRANSACTION_TYPE_LABELS[type] ?? `Type ${type}`
}

export function recoverScriptSigSignerAddress(scriptSig: Script, network: Network | null): string | null {
  try {
    const chunks = scriptSig.parsedScriptChunks
    for (let i = chunks.length - 1; i >= 0; i--) {
      const chunk = chunks[i]
      if (chunk.opcode !== OPCODES.OP_PUSHBYTES_33 || chunk.data == null) continue
      if (chunk.data.byteLength !== COMPRESSED_PUBKEY_LENGTH) continue
      const pubkey = new Uint8Array(chunk.data)
      if (pubkey[0] !== 0x02 && pubkey[0] !== 0x03) continue
      const hash160 = sdkUtils.SHA256RIPEMD160(pubkey)
      return sdkUtils.publicKeyHashToAddress(hash160, network ?? 'testnet')
    }
    return null
  } catch {
    return null
  }
}

export function classifyOutputScript(
  script: Script,
  network: Network | null,
): { address: string | null; scriptKind: DecodedOutputScriptKind; scriptLabel: string } {
  const sdkNetwork = network ?? 'testnet'
  if (script.isSharedCollateral()) {
    return {
      address: null,
      scriptKind: 'sharedCollateral',
      scriptLabel: OUTPUT_SCRIPT_LABELS.sharedCollateral,
    }
  }

  const chunks = script.parsedScriptChunks
  if (chunks.length > 0 && chunks[0].opcode === OPCODES.OP_RETURN) {
    return {
      address: null,
      scriptKind: 'opReturn',
      scriptLabel: OUTPUT_SCRIPT_LABELS.opReturn,
    }
  }

  const isP2PKH = chunks.length === 5
    && chunks[0].opcode === OPCODES.OP_DUP
    && chunks[1].opcode === OPCODES.OP_HASH160
    && chunks[2].opcode === OPCODES.OP_PUSHBYTES_20
    && chunks[2].data?.byteLength === P2PKH_HASH_LENGTH
    && chunks[3].opcode === OPCODES.OP_EQUALVERIFY
    && chunks[4].opcode === OPCODES.OP_CHECKSIG
  if (isP2PKH) {
    let address: string | null = null
    try {
      address = script.getAddress(sdkNetwork) ?? null
    } catch {
      address = null
    }
    return { address, scriptKind: 'p2pkh', scriptLabel: OUTPUT_SCRIPT_LABELS.p2pkh }
  }

  const isP2SH = chunks.length === 3
    && chunks[0].opcode === OPCODES.OP_HASH160
    && chunks[1].opcode === OPCODES.OP_PUSHBYTES_20
    && chunks[1].data?.byteLength === P2PKH_HASH_LENGTH
    && chunks[2].opcode === OPCODES.OP_EQUAL
  if (isP2SH) {
    let address: string | null = null
    try {
      address = script.getAddress(sdkNetwork) ?? null
    } catch {
      address = null
    }
    return { address, scriptKind: 'p2sh', scriptLabel: OUTPUT_SCRIPT_LABELS.p2sh }
  }

  let address: string | null = null
  try {
    address = script.getAddress(sdkNetwork) ?? null
  } catch {
    address = null
  }
  return { address, scriptKind: 'other', scriptLabel: OUTPUT_SCRIPT_LABELS.other }
}

export function decodeRawTransaction(rawHex: string, network: Network | null): DecodedTransactionResult {
  const normalized = normalizeTransactionHex(rawHex)
  if (normalized === '') {
    return { transaction: null, error: null }
  }
  if (!isValidTransactionHex(normalized)) {
    return { transaction: null, error: SIGN_TRANSACTION_COPY.invalidHexError }
  }

  try {
    const rawBytes = sdkUtils.hexToBytes(normalized)
    const tx = Transaction.fromBytes(rawBytes)
    if (tx.bytes().length !== rawBytes.length) {
      return { transaction: null, error: SIGN_TRANSACTION_COPY.invalidTransactionError }
    }

    const inputs: DecodedTransactionInput[] = tx.inputs.map((input, index) => {
      const scriptBytes = input.scriptSig.bytes()
      const isSigned = scriptBytes.length > 0
      return {
        index,
        txId: input.getTxIdHex(),
        vOut: input.vOut,
        sequence: input.sequence,
        scriptSigHex: sdkUtils.bytesToHex(scriptBytes),
        scriptSigAsm: input.scriptSig.ASMString(),
        isSigned,
        recoveredSignerAddress: isSigned ? recoverScriptSigSignerAddress(input.scriptSig, network) : null,
      }
    })

    const outputs: DecodedTransactionOutput[] = tx.outputs.map((output, index) => {
      const classified = classifyOutputScript(output.script, network)
      return {
        index,
        satoshis: output.satoshis,
        address: classified.address,
        scriptKind: classified.scriptKind,
        scriptLabel: classified.scriptLabel,
        scriptHex: output.script.hex(),
      }
    })

    const lockTime = tx.nLockTime instanceof Date ? tx.nLockTime.getTime() : tx.nLockTime

    return {
      transaction: {
        txid: tx.hash(),
        hex: tx.hex(),
        version: tx.version,
        type: tx.type,
        typeLabel: transactionTypeLabel(tx.type),
        nLockTime: lockTime,
        inputs,
        outputs,
      },
      error: null,
    }
  } catch {
    return { transaction: null, error: SIGN_TRANSACTION_COPY.invalidTransactionError }
  }
}

export function buildSigningKeyOptions(
  receiving: ReadonlyArray<Pick<WalletAddressDto, 'address' | 'derivationPath'>>,
  change: ReadonlyArray<Pick<WalletAddressDto, 'address' | 'derivationPath'>>,
  importedKeys: ReadonlyArray<ImportedMasternodeKeyDto>,
): SigningKeyOption[] {
  const byAddress = new Map<string, SigningKeyOption>()
  for (const entry of [...receiving, ...change]) {
    if (!byAddress.has(entry.address)) {
      byAddress.set(entry.address, {
        kind: 'derived',
        address: entry.address,
        path: entry.derivationPath,
        role: 'wallet',
      })
    }
  }
  for (const key of importedKeys) {
    if ((key.role !== 'owner' && key.role !== 'voting') || !key.hasPrivateKey) continue
    if (!byAddress.has(key.publicKey)) {
      byAddress.set(key.publicKey, {
        kind: 'imported',
        address: key.publicKey,
        path: null,
        role: key.role,
      })
    }
  }
  return [...byAddress.values()]
}

export function signingKeyId(key: SigningKeyOption): string {
  return `${key.kind}:${key.role}:${key.address}:${key.path ?? ''}`
}

export function isSameSigningKey(
  a: SigningKeyOption | null | undefined,
  b: SigningKeyOption | null | undefined,
): boolean {
  if (a == null && b == null) return true
  if (a == null || b == null) return false
  return signingKeyId(a) === signingKeyId(b)
}

export function matchUtxoForInput(
  input: Pick<DecodedTransactionInput, 'txId' | 'vOut'>,
  utxos: ReadonlyArray<ListedUtxo>,
): ListedUtxo | null {
  const inputTxId = input.txId.toLowerCase()
  return utxos.find(utxo => utxo.txid.toLowerCase() === inputTxId && utxo.vout === input.vOut) ?? null
}

export function buildInitialInputKeyAssignments(
  inputs: ReadonlyArray<DecodedTransactionInput>,
  utxos: ReadonlyArray<ListedUtxo>,
  signingKeys: ReadonlyArray<SigningKeyOption>,
): Record<number, SigningKeyOption | null> {
  const keysByAddress = new Map<string, SigningKeyOption>()
  for (const key of signingKeys) {
    if (!keysByAddress.has(key.address)) {
      keysByAddress.set(key.address, key)
    }
  }

  const assignments: Record<number, SigningKeyOption | null> = {}
  for (const input of inputs) {
    if (input.isSigned) {
      assignments[input.index] = null
      continue
    }
    const matchedUtxo = matchUtxoForInput(input, utxos)
    assignments[input.index] = matchedUtxo != null
      ? (keysByAddress.get(matchedUtxo.address) ?? null)
      : null
  }
  return assignments
}

export function resolveEffectiveInputKeyAssignments(
  inputs: ReadonlyArray<DecodedTransactionInput>,
  utxos: ReadonlyArray<ListedUtxo>,
  signingKeys: ReadonlyArray<SigningKeyOption>,
  manualOverrides: Readonly<Record<number, SigningKeyOption | null>>,
): Record<number, SigningKeyOption | null> {
  const initial = buildInitialInputKeyAssignments(inputs, utxos, signingKeys)
  const resolved: Record<number, SigningKeyOption | null> = {}
  for (const input of inputs) {
    if (Object.prototype.hasOwnProperty.call(manualOverrides, input.index)) {
      resolved[input.index] = manualOverrides[input.index] ?? null
    } else {
      resolved[input.index] = initial[input.index] ?? null
    }
  }
  return resolved
}

export function filterSigningKeys(
  keys: ReadonlyArray<SigningKeyOption>,
  query: string,
  labelsByAddress?: ReadonlyMap<string, string>,
): SigningKeyOption[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return [...keys]

  return keys.filter((key) => {
    const roleLabel = SIGNING_KEY_ROLE_LABELS[key.role].toLowerCase()
    const kindLabel = key.kind === 'imported' ? 'imported' : 'derived'
    const addressLabel = labelsByAddress?.get(key.address)?.trim().toLowerCase() ?? ''
    const path = key.path?.toLowerCase() ?? ''
    return key.address.toLowerCase().includes(needle)
      || key.role.toLowerCase().includes(needle)
      || roleLabel.includes(needle)
      || kindLabel.includes(needle)
      || (addressLabel !== '' && addressLabel.includes(needle))
      || (path !== '' && path.includes(needle))
  })
}

export function collectSelectedInputAssignments(
  inputs: ReadonlyArray<DecodedTransactionInput>,
  assignments: Readonly<Record<number, SigningKeyOption | null>>,
): InputSigningAssignment[] {
  const selected: InputSigningAssignment[] = []
  for (const input of inputs) {
    const key = assignments[input.index]
    if (key != null) {
      selected.push({ inputIndex: input.index, key })
    }
  }
  return selected.sort((a, b) => a.inputIndex - b.inputIndex)
}

export function countSignedInputs(inputs: ReadonlyArray<Pick<DecodedTransactionInput, 'isSigned'>>): number {
  let count = 0
  for (const input of inputs) {
    if (input.isSigned) count += 1
  }
  return count
}

export async function signSelectedTransactionInputs(params: {
  initialHex: string
  assignments: ReadonlyArray<InputSigningAssignment>
  network: Network | null
  signTransaction: (txHex: string, inputs: SignTransactionInputDto[]) => Promise<string>
}): Promise<SignedTransactionResult> {
  const ordered = [...params.assignments].sort((a, b) => a.inputIndex - b.inputIndex)
  if (ordered.length === 0) {
    throw new Error(SIGN_TRANSACTION_COPY.noInputsSelectedError)
  }

  const normalizedHex = normalizeTransactionHex(params.initialHex)
  const inputsToSign: SignTransactionInputDto[] = ordered.map(item => ({
    inputIndex: item.inputIndex,
    address: item.key.address,
  }))
  const signedHex = await params.signTransaction(normalizedHex, inputsToSign)
  const signedInputIndices = ordered.map(item => item.inputIndex)

  const decoded = decodeRawTransaction(signedHex, params.network)
  const totalInputs = decoded.transaction?.inputs.length ?? 0
  const signedCount = decoded.transaction != null
    ? countSignedInputs(decoded.transaction.inputs)
    : signedInputIndices.length
  const allInputsSigned = totalInputs > 0 && signedCount === totalInputs

  return {
    signedHex,
    signedInputIndices,
    signedCount,
    totalInputs,
    allInputsSigned,
  }
}

export function formatSignedInputIndices(indices: ReadonlyArray<number>): string {
  return indices.map(index => `#${index}`).join(', ')
}

export function formatSigningCompleteness(signedCount: number, totalInputs: number): string {
  if (totalInputs > 0 && signedCount >= totalInputs) {
    return SIGN_TRANSACTION_COPY.allInputsSigned
  }
  return SIGN_TRANSACTION_COPY.partialInputsSignedTemplate
    .replace('{signed}', String(signedCount))
    .replace('{total}', String(totalInputs))
}

export function formatSelectedToSignCount(selected: number, total: number): string {
  return SIGN_TRANSACTION_COPY.selectedToSignTemplate
    .replace('{selected}', String(selected))
    .replace('{total}', String(total))
}

export function formatSignButtonLabel(count: number, signing: boolean): string {
  if (signing) return SIGN_TRANSACTION_COPY.signingButton
  if (count <= 0) return SIGN_TRANSACTION_COPY.signButtonIdle
  return SIGN_TRANSACTION_COPY.signButtonTemplate
    .replace('{count}', String(count))
    .replace('{unit}', count === 1 ? 'input' : 'inputs')
}
