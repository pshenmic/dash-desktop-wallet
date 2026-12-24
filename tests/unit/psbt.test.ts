import { describe, expect, it } from 'vitest'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js'
import { Transaction as SDKTransaction } from 'dash-core-sdk'
import {
  analyzePsbt,
  combinePsbts,
  computeTxid,
  createUnsignedPsbt,
  extractTx,
  finalizePsbt,
  formatBip32Path,
  legacySighash,
  parsePsbt,
  parseRawTx,
  psbtToBase64,
  psbtToHex,
  scriptToAddress,
  serializePsbt,
  serializeRawTx,
  signPsbtInput,
  spentOutputOf,
  verifyPartialSig,
} from '../../src/main/src/utils/psbt'
import { hash160 } from '../../src/main/src/utils/messageSigning'
import {
  HARDENED_OFFSET,
  PSBT_IN_WITNESS_UTXO,
  PSBT_MAGIC,
  SCRIPT_OP_CHECKSIG,
  SCRIPT_OP_DUP,
  SCRIPT_OP_EQUAL,
  SCRIPT_OP_EQUALVERIFY,
  SCRIPT_OP_HASH160,
  SIGHASH_ALL,
  SIGHASH_NONE,
} from '../../src/main/src/constants/psbt'
import type { ParsedTx, Psbt, PsbtKeyRole } from '../../src/main/src/types/Psbt'

const KEY_A = hexToBytes('0101010101010101010101010101010101010101010101010101010101010101')
const KEY_B = hexToBytes('0202020202020202020202020202020202020202020202020202020202020202')
const KEY_C = hexToBytes('0303030303030303030303030303030303030303030303030303030303030303')

const PUB_A = secp256k1.getPublicKey(KEY_A, true)
const PUB_B = secp256k1.getPublicKey(KEY_B, true)
const PUB_C = secp256k1.getPublicKey(KEY_C, true)

function p2pkhScript(pubkey: Uint8Array): Uint8Array {
  return concatBytes(
    Uint8Array.of(SCRIPT_OP_DUP, SCRIPT_OP_HASH160, 20),
    hash160(pubkey),
    Uint8Array.of(SCRIPT_OP_EQUALVERIFY, SCRIPT_OP_CHECKSIG),
  )
}

function p2shScript(hash: Uint8Array): Uint8Array {
  return concatBytes(
    Uint8Array.of(SCRIPT_OP_HASH160, 20),
    hash,
    Uint8Array.of(SCRIPT_OP_EQUAL),
  )
}

function txidToInternal(txidHex: string): Uint8Array {
  const raw = hexToBytes(txidHex)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw[raw.length - 1 - i]
  return out
}

function buildFundingTx(pubkey: Uint8Array, valueDuffs: bigint, seedByte: number): { bytes: Uint8Array; txid: string } {
  const prevTxidBytes = new Uint8Array(32).fill(seedByte)
  const tx: ParsedTx = {
    version: 2,
    type: 0,
    inputs: [{
      prevTxidBytes,
      prevTxid: bytesToHex(prevTxidBytes.slice().reverse()),
      vout: 0,
      scriptSig: new Uint8Array([0x00]),
      sequence: 0xffffffff,
    }],
    outputs: [
      { value: valueDuffs, scriptPubKey: p2pkhScript(pubkey) },
      { value: 5_000n, scriptPubKey: p2pkhScript(PUB_C) },
    ],
    lockTime: 0,
    extraPayload: null,
  }
  const bytes = serializeRawTx(tx)
  return { bytes, txid: computeTxid(bytes) }
}

function buildTwoInputUnsigned(): {
  psbt: Psbt
  fundingA: { bytes: Uint8Array; txid: string }
  fundingB: { bytes: Uint8Array; txid: string }
  addrA: string
  addrB: string
  addrC: string
} {
  const fundingA = buildFundingTx(PUB_A, 100_000_000n, 0xaa)
  const fundingB = buildFundingTx(PUB_B, 50_000_000n, 0xbb)
  const tx: ParsedTx = {
    version: 2,
    type: 0,
    inputs: [
      {
        prevTxidBytes: txidToInternal(fundingA.txid),
        prevTxid: fundingA.txid,
        vout: 0,
        scriptSig: new Uint8Array(0),
        sequence: 0xffffffff,
      },
      {
        prevTxidBytes: txidToInternal(fundingB.txid),
        prevTxid: fundingB.txid,
        vout: 0,
        scriptSig: new Uint8Array(0),
        sequence: 0xffffffff,
      },
    ],
    outputs: [
      { value: 140_000_000n, scriptPubKey: p2pkhScript(PUB_C) },
      { value: 9_990_000n, scriptPubKey: p2pkhScript(PUB_A) },
    ],
    lockTime: 0,
    extraPayload: null,
  }
  const psbt = createUnsignedPsbt(
    serializeRawTx(tx),
    [
      {
        prevTxBytes: fundingA.bytes,
        derivation: {
          pubkey: PUB_A,
          fingerprint: Uint8Array.of(0xde, 0xad, 0xbe, 0xef),
          path: [44 + HARDENED_OFFSET, 5 + HARDENED_OFFSET, 0 + HARDENED_OFFSET, 0, 0],
        },
      },
      {
        prevTxBytes: fundingB.bytes,
        derivation: {
          pubkey: PUB_B,
          fingerprint: Uint8Array.of(0xde, 0xad, 0xbe, 0xef),
          path: [44 + HARDENED_OFFSET, 5 + HARDENED_OFFSET, 0 + HARDENED_OFFSET, 0, 1],
        },
      },
    ],
    [
      null,
      {
        pubkey: PUB_A,
        fingerprint: Uint8Array.of(0xde, 0xad, 0xbe, 0xef),
        path: [44 + HARDENED_OFFSET, 5 + HARDENED_OFFSET, 0 + HARDENED_OFFSET, 1, 0],
      },
    ],
  )
  return {
    psbt,
    fundingA,
    fundingB,
    addrA: scriptToAddress(p2pkhScript(PUB_A), 'mainnet')!,
    addrB: scriptToAddress(p2pkhScript(PUB_B), 'mainnet')!,
    addrC: scriptToAddress(p2pkhScript(PUB_C), 'mainnet')!,
  }
}

describe('BIP-174 PSBT utility', () => {
  it('round-trips binary, base64 (with whitespace), and hex encodings with derivations', () => {
    const { psbt } = buildTwoInputUnsigned()
    const raw = serializePsbt(psbt)
    expect(raw.subarray(0, 5)).toEqual(PSBT_MAGIC)

    const b64 = psbtToBase64(psbt)
    const spacedB64 = `  ${b64.slice(0, 20)}\n${b64.slice(20)}  `
    const hex = psbtToHex(psbt)

    const fromRaw = parsePsbt(raw)
    const fromB64 = parsePsbt(spacedB64)
    const fromHex = parsePsbt(hex)

    expect(serializePsbt(fromRaw)).toEqual(raw)
    expect(serializePsbt(fromB64)).toEqual(raw)
    expect(serializePsbt(fromHex)).toEqual(raw)
    expect(formatBip32Path(fromB64.inputs[0].bip32Derivations[0].path)).toBe("m/44'/5'/0'/0/0")
    expect(formatBip32Path(fromB64.outputs[1].bip32Derivations[0].path)).toBe("m/44'/5'/0'/1/0")
  })

  it('preserves unknown global, input, and output pairs across round-trip', () => {
    const { psbt } = buildTwoInputUnsigned()
    psbt.globalUnknowns.push({ key: Uint8Array.of(0xfc, 0x01, 0xaa), value: Uint8Array.of(0x11, 0x22) })
    psbt.inputs[0].unknowns.push({ key: Uint8Array.of(0xfc, 0x02, 0xbb), value: Uint8Array.of(0x33) })
    psbt.outputs[0].unknowns.push({ key: Uint8Array.of(0xfc, 0x03, 0xcc), value: Uint8Array.of(0x44, 0x55) })

    const parsed = parsePsbt(serializePsbt(psbt))
    expect(parsed.globalUnknowns).toEqual(psbt.globalUnknowns)
    expect(parsed.inputs[0].unknowns).toEqual(psbt.inputs[0].unknowns)
    expect(parsed.outputs[0].unknowns).toEqual(psbt.outputs[0].unknowns)
  })

  it('rejects invalid magic, truncated data, duplicate keys, and non-empty unsigned scriptSig', () => {
    expect(() => parsePsbt(Uint8Array.of(0x01, 0x02, 0x03))).toThrow(/magic/i)
    expect(() => parsePsbt('not-valid-base64!!!')).toThrow(/encoding/i)

    const { psbt } = buildTwoInputUnsigned()
    const raw = serializePsbt(psbt)
    expect(() => parsePsbt(raw.subarray(0, raw.length - 5))).toThrow(/end of data/i)

    // Duplicate global unsigned tx key
    const dup = concatBytes(
      PSBT_MAGIC,
      Uint8Array.of(0x01, 0x00, 0x01, 0xaa, 0x01, 0x00, 0x01, 0xbb, 0x00),
    )
    expect(() => parsePsbt(dup)).toThrow(/duplicate/i)

    // Non-empty scriptSig inside global unsigned tx
    const tx = parseRawTx(psbt.unsignedTx)
    tx.inputs[0].scriptSig = Uint8Array.of(0x01, 0x51)
    const badPsbt: Psbt = { ...psbt, unsignedTx: serializeRawTx(tx) }
    expect(() => parsePsbt(serializePsbt(badPsbt))).toThrow(/non-empty scriptSig/i)
  })

  it('rejects mismatched NON_WITNESS_UTXO and out-of-range vout', () => {
    const { psbt, fundingB } = buildTwoInputUnsigned()
    psbt.inputs[0].nonWitnessUtxo = fundingB.bytes
    expect(() => parsePsbt(serializePsbt(psbt))).toThrow(/does not match/i)

    const { psbt: psbt2 } = buildTwoInputUnsigned()
    const tx = parseRawTx(psbt2.unsignedTx)
    tx.inputs[0].vout = 9
    psbt2.unsignedTx = serializeRawTx(tx)
    expect(() => parsePsbt(serializePsbt(psbt2))).toThrow(/out of range/i)
  })

  it('ignores WITNESS_UTXO for Dash legacy amounts, fees, and signing', () => {
    const { psbt } = buildTwoInputUnsigned()
    psbt.inputs[0].nonWitnessUtxo = null
    psbt.inputs[0].witnessUtxo = Uint8Array.of(0x00, 0x00, 0x00, 0x00)
    expect(spentOutputOf(psbt, 0)).toBeNull()

    const analysis = analyzePsbt(psbt, { network: 'mainnet' })
    expect(analysis.status).toBe('missingInputInfo')
    expect(analysis.totalInputDuffs).toBeNull()
    expect(analysis.feeDuffs).toBeNull()
    expect(() => signPsbtInput(psbt, 0, KEY_A, true)).toThrow(/missing its previous transaction/i)

    // Ensure WITNESS_UTXO key is still preserved on round-trip
    const reparsed = parsePsbt(serializePsbt(psbt))
    expect(reparsed.inputs[0].witnessUtxo).toEqual(Uint8Array.of(0x00, 0x00, 0x00, 0x00))
    expect(PSBT_IN_WITNESS_UTXO).toBe(0x01)
  })

  it('signs inputs, rejects wrong key and non-SIGHASH_ALL, combines partials, and finalizes to valid SDK tx', () => {
    const { psbt, addrA, addrB } = buildTwoInputUnsigned()
    expect(() => signPsbtInput(psbt, 0, KEY_B, true)).toThrow(/does not match/i)

    psbt.inputs[0].sighashType = SIGHASH_NONE
    expect(() => signPsbtInput(psbt, 0, KEY_A, true)).toThrow(/unsupported sighash/i)
    psbt.inputs[0].sighashType = SIGHASH_ALL

    const copyA = parsePsbt(serializePsbt(psbt))
    const copyB = parsePsbt(serializePsbt(psbt))

    expect(signPsbtInput(copyA, 0, KEY_A, true)).toBe(true)
    expect(signPsbtInput(copyB, 1, KEY_B, true)).toBe(true)

    const ownedRoles = new Map<string, PsbtKeyRole>([
      [addrA, 'wallet'],
      [addrB, 'wallet'],
    ])
    const analysisA = analyzePsbt(copyA, {
      network: 'mainnet',
      ownedRoles,
      signableAddresses: new Set([addrA, addrB]),
    })
    expect(analysisA.status).toBe('needsSignatures')
    expect(analysisA.feeDuffs).toBe(10_000n)
    expect(analysisA.walletOutflowDuffs).toBe(140_010_000n)

    const tx = parseRawTx(copyA.unsignedTx)
    expect(verifyPartialSig(
      tx,
      0,
      p2pkhScript(PUB_A),
      copyA.inputs[0].partialSigs[0].key,
      copyA.inputs[0].partialSigs[0].value,
    )).toBe(true)

    // Combine the two partial PSBTs
    const combined = combinePsbts([copyA, copyB])
    expect(combined.inputs[0].partialSigs).toHaveLength(1)
    expect(combined.inputs[1].partialSigs).toHaveLength(1)

    const combinedAnalysis = analyzePsbt(combined, {
      network: 'mainnet',
      ownedRoles,
      signableAddresses: new Set([addrA, addrB]),
    })
    expect(combinedAnalysis.status).toBe('complete')

    // Incomplete PSBT cannot extract
    expect(() => extractTx(copyA)).toThrow(/not finalized/i)

    // Finalize combined PSBT and verify raw hex decodes cleanly in dash-core-sdk
    const finalized = finalizePsbt(combined)
    expect(finalized.complete).toBe(true)
    expect(finalized.rawTxHex).not.toBeNull()
    expect(finalized.txid).toHaveLength(64)

    const sdkTx = SDKTransaction.fromHex(finalized.rawTxHex!)
    expect(sdkTx.hash()).toBe(finalized.txid)
    expect(sdkTx.inputs).toHaveLength(2)
    expect(sdkTx.outputs).toHaveLength(2)
  })

  it('refuses combining PSBTs with different unsigned transactions', () => {
    const { psbt } = buildTwoInputUnsigned()
    const tx = parseRawTx(psbt.unsignedTx)
    tx.lockTime = 42
    const different: Psbt = { ...psbt, unsignedTx: serializeRawTx(tx) }
    expect(() => combinePsbts([psbt, different])).toThrow(/does not match/i)
  })

  it('refuses signing DIP-2 special transactions', () => {
    const funding = buildFundingTx(PUB_A, 10_000_000n, 0xcc)
    const specialTx: ParsedTx = {
      version: 3,
      type: 1,
      inputs: [{
        prevTxidBytes: txidToInternal(funding.txid),
        prevTxid: funding.txid,
        vout: 0,
        scriptSig: new Uint8Array(0),
        sequence: 0xffffffff,
      }],
      outputs: [{ value: 9_990_000n, scriptPubKey: p2pkhScript(PUB_C) }],
      lockTime: 0,
      extraPayload: Uint8Array.of(0x01, 0x02, 0x03),
    }
    const psbt = createUnsignedPsbt(serializeRawTx(specialTx), [{ prevTxBytes: funding.bytes }])
    const analysis = analyzePsbt(psbt, {
      network: 'mainnet',
      ownedRoles: new Map([[scriptToAddress(p2pkhScript(PUB_A), 'mainnet')!, 'wallet']]),
      signableAddresses: new Set([scriptToAddress(p2pkhScript(PUB_A), 'mainnet')!]),
    })
    expect(analysis.isSpecial).toBe(true)
    expect(analysis.signability).toBe('specialTransaction')
    expect(() => signPsbtInput(psbt, 0, KEY_A, true)).toThrow(/special/i)
  })

  it('produces P2PKH and P2SH addresses for mainnet and testnet and deterministic legacy sighash', () => {
    const mainnetP2pkh = scriptToAddress(p2pkhScript(PUB_A), 'mainnet')
    const testnetP2pkh = scriptToAddress(p2pkhScript(PUB_A), 'testnet')
    const mainnetP2sh = scriptToAddress(p2shScript(hash160(PUB_A)), 'mainnet')
    const testnetP2sh = scriptToAddress(p2shScript(hash160(PUB_A)), 'testnet')

    expect(mainnetP2pkh?.startsWith('X')).toBe(true)
    expect(testnetP2pkh?.startsWith('y')).toBe(true)
    expect(mainnetP2sh?.startsWith('7')).toBe(true)
    expect(testnetP2sh?.startsWith('8') || testnetP2sh?.startsWith('9')).toBe(true)

    const { psbt } = buildTwoInputUnsigned()
    const tx = parseRawTx(psbt.unsignedTx)
    const h1 = legacySighash(tx, 0, p2pkhScript(PUB_A), SIGHASH_ALL)
    const h2 = legacySighash(tx, 0, p2pkhScript(PUB_A), SIGHASH_ALL)
    const hOther = legacySighash(tx, 1, p2pkhScript(PUB_B), SIGHASH_ALL)
    expect(h1).toEqual(h2)
    expect(h1).not.toEqual(hOther)
  })
})
