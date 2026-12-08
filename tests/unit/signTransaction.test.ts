import { describe, expect, it, vi } from 'vitest'
import {
  CollateralShare,
  ExtNetInfo,
  Input,
  OutPoint,
  Output,
  PrivateKey,
  Script,
  Transaction,
  TransactionType,
} from 'dash-core-sdk'
import type { OPCODES_ENUM } from 'dash-core-sdk/src/constants.js'
import { ProRegTX } from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import type { ListedUtxo, SignTransactionInputDto } from '@renderer/api/types'
import { SIGN_TRANSACTION_COPY } from '@renderer/constants/signTransaction'
import type { SigningKeyOption } from '@renderer/types/SignTransaction'
import {
  buildInitialInputKeyAssignments,
  buildSigningKeyOptions,
  collectSelectedInputAssignments,
  decodeRawTransaction,
  filterSigningKeys,
  formatSelectedToSignCount,
  formatSignButtonLabel,
  formatSignedInputIndices,
  formatSigningCompleteness,
  isValidTransactionHex,
  normalizeTransactionHex,
  resolveEffectiveInputKeyAssignments,
  signSelectedTransactionInputs,
} from '@renderer/utils/signTransaction'

const KEY_A = PrivateKey.fromBytes(new Uint8Array(32).fill(3), 'testnet')
const KEY_B = PrivateKey.fromBytes(new Uint8Array(32).fill(5), 'testnet')
const KEY_C = PrivateKey.fromBytes(new Uint8Array(32).fill(9), 'mainnet')

function buildSignedScriptSig(privateKey: PrivateKey): Script {
  const script = new Script()
  const fakeSig = new Uint8Array(71).fill(0x30)
  fakeSig[fakeSig.length - 1] = 0x01
  script.pushOpCode(`OP_PUSHBYTES_${fakeSig.length}` as OPCODES_ENUM, fakeSig)
  script.pushOpCode('OP_PUSHBYTES_33', privateKey.getPublicKey().inner)
  return script
}

function buildStandardTxHex(signedInputs: Set<number> = new Set()): string {
  const opReturn = new Script()
  opReturn.pushOpCode('OP_RETURN')
  opReturn.pushOpCode('OP_PUSHBYTES_4', new Uint8Array([0xde, 0xad, 0xbe, 0xef]))

  const p2sh = Script.fromHex(`a914${'22'.repeat(20)}87`)

  const tx = new Transaction(
    [
      new Input('aa'.repeat(32), 0, signedInputs.has(0) ? buildSignedScriptSig(KEY_A) : new Script(), 0xffffffff),
      new Input('bb'.repeat(32), 1, signedInputs.has(1) ? buildSignedScriptSig(KEY_B) : new Script(), 0xffffffff),
    ],
    [
      Output.createP2PKH(50_000_000n, KEY_A.getAddress()),
      new Output(0n, opReturn),
      new Output(10_000_000n, p2sh),
    ],
    0,
    2,
    TransactionType.TRANSACTION_NORMAL,
  )
  return tx.hex()
}

function buildProRegTxHex(): string {
  const p2pkh = (hash: string) => Script.fromHex(`76a914${hash}88ac`)
  const shares = [
    new CollateralShare(600_000_00000n, p2pkh('f5e39ebf4b0ede3685a8de904d71bea7c71a5f9d'), new Script(), KEY_C.getPublicKey().getPublicKeyHash()),
    new CollateralShare(400_000_00000n, p2pkh('92cc55887af36a89aa15f3b4b9b10511d2fe557d'), new Script(), '4a3d03d232aa03e67ec79a8325c61645602d2c16'),
  ]
  const payload = new ProRegTX(
    3,
    0,
    0,
    new OutPoint('00'.repeat(32), 1),
    undefined,
    undefined,
    '00'.repeat(20),
    'b1861e7cebdb77ae860788edf2d8b80fda62bcd4647a4cee6841b753b7c438b4c084554b2d71703891092b6d9e509f05',
    '40660b7a7c0ef6cd15a5cb8912cc86326661e19b',
    500,
    new Script(),
    '00'.repeat(32),
    undefined,
    undefined,
    undefined,
    '',
    {
      netInfo: new ExtNetInfo(),
      payouts: [],
      shares,
      joinSigs: shares.map(() => '00'.repeat(65)),
      earlyPeriodBlocks: 17280,
      earlyPenalty: 500_000_000n,
    },
  )
  const tx = new Transaction(
    [new Input('cc'.repeat(32), 2, new Script(), 0xffffffff)],
    [
      new Output(100_000_000_000n, Script.sharedCollateral()),
      Output.createP2PKH(25_000_000n, KEY_C.getAddress()),
    ],
    0,
    3,
    TransactionType.TRANSACTION_PROVIDER_REGISTER,
    payload,
  )
  return tx.hex()
}

describe('signTransaction utilities', () => {
  it('normalizes 0x prefixes and whitespace and validates transaction hex', () => {
    const rawHex = buildStandardTxHex()
    const messy = `  0X${rawHex.slice(0, 16)}\n  ${rawHex.slice(16)} \t `
    const normalized = normalizeTransactionHex(messy)

    expect(normalized).toBe(rawHex)
    expect(isValidTransactionHex(normalized)).toBe(true)
    expect(isValidTransactionHex('0102')).toBe(false)
    expect(isValidTransactionHex(`${rawHex}a`)).toBe(false)
    expect(isValidTransactionHex(`${rawHex.slice(0, -2)}zz`)).toBe(false)
  })

  it('decodes standard transactions with P2PKH, OP_RETURN, and P2SH outputs', () => {
    const rawHex = buildStandardTxHex()
    const result = decodeRawTransaction(`0x${rawHex}`, 'testnet')

    expect(result.error).toBeNull()
    expect(result.transaction).not.toBeNull()
    const tx = result.transaction!

    expect(tx.version).toBe(2)
    expect(tx.type).toBe(TransactionType.TRANSACTION_NORMAL)
    expect(tx.typeLabel).toBe('Standard')
    expect(tx.txid).toHaveLength(64)
    expect(tx.inputs).toHaveLength(2)
    expect(tx.inputs[0]).toMatchObject({
      index: 0,
      txId: 'aa'.repeat(32),
      vOut: 0,
      isSigned: false,
      recoveredSignerAddress: null,
    })
    expect(tx.outputs).toHaveLength(3)
    expect(tx.outputs[0]).toMatchObject({
      index: 0,
      satoshis: 50_000_000n,
      address: KEY_A.getAddress(),
      scriptKind: 'p2pkh',
      scriptLabel: 'P2PKH',
    })
    expect(tx.outputs[1]).toMatchObject({
      index: 1,
      satoshis: 0n,
      address: null,
      scriptKind: 'opReturn',
      scriptLabel: 'OP_RETURN',
    })
    expect(tx.outputs[2]).toMatchObject({
      index: 2,
      satoshis: 10_000_000n,
      scriptKind: 'p2sh',
      scriptLabel: 'P2SH',
    })
    expect(tx.outputs[2].address).toBeTruthy()
  })

  it('decodes ProRegTx transactions including Shared collateral outputs', () => {
    const proRegHex = buildProRegTxHex()
    const result = decodeRawTransaction(proRegHex, 'mainnet')

    expect(result.error).toBeNull()
    expect(result.transaction).not.toBeNull()
    const tx = result.transaction!

    expect(tx.type).toBe(TransactionType.TRANSACTION_PROVIDER_REGISTER)
    expect(tx.typeLabel).toBe('ProRegTx')
    expect(tx.version).toBe(3)
    expect(tx.outputs).toHaveLength(2)
    expect(tx.outputs[0]).toMatchObject({
      satoshis: 100_000_000_000n,
      address: null,
      scriptKind: 'sharedCollateral',
      scriptLabel: 'Shared collateral',
    })
    expect(tx.outputs[1]).toMatchObject({
      satoshis: 25_000_000n,
      address: KEY_C.getAddress(),
      scriptKind: 'p2pkh',
      scriptLabel: 'P2PKH',
    })
  })

  it('detects signed inputs and recovers compressed 33-byte pubkey P2PKH signer addresses', () => {
    const partialHex = buildStandardTxHex(new Set([0]))
    const result = decodeRawTransaction(partialHex, 'testnet')

    expect(result.error).toBeNull()
    const inputs = result.transaction!.inputs
    expect(inputs[0].isSigned).toBe(true)
    expect(inputs[0].recoveredSignerAddress).toBe(KEY_A.getAddress())
    expect(inputs[1].isSigned).toBe(false)
    expect(inputs[1].recoveredSignerAddress).toBeNull()
  })

  it('handles empty, invalid, and truncated/trailing-garbage raw tx hex cleanly', () => {
    expect(decodeRawTransaction('   ', 'testnet')).toEqual({ transaction: null, error: null })
    expect(decodeRawTransaction('0x123', 'testnet')).toEqual({
      transaction: null,
      error: SIGN_TRANSACTION_COPY.invalidHexError,
    })
    expect(decodeRawTransaction('zz'.repeat(16), 'testnet')).toEqual({
      transaction: null,
      error: SIGN_TRANSACTION_COPY.invalidHexError,
    })
    const valid = buildStandardTxHex()
    expect(decodeRawTransaction(`${valid}deadbeef`, 'testnet')).toEqual({
      transaction: null,
      error: SIGN_TRANSACTION_COPY.invalidTransactionError,
    })
    expect(decodeRawTransaction(valid.slice(0, 24), 'testnet')).toEqual({
      transaction: null,
      error: SIGN_TRANSACTION_COPY.invalidTransactionError,
    })
  })

  it('builds deduplicated signing key options from derived addresses and signable imported masternode keys', () => {
    const addrA = KEY_A.getAddress()
    const addrB = KEY_B.getAddress()
    const options = buildSigningKeyOptions(
      [{ address: addrA, derivationPath: "m/44'/1'/0'/0/0" }],
      [{ address: addrA, derivationPath: "m/44'/1'/0'/1/0" }],
      [
        { role: 'owner', publicKey: addrA, hasPrivateKey: true },
        { role: 'owner', publicKey: addrB, hasPrivateKey: true },
        { role: 'voting', publicKey: 'yWatchOnly', hasPrivateKey: false },
        { role: 'operator', publicKey: '89'.repeat(48), hasPrivateKey: true },
      ],
    )
    expect(options).toEqual([
      { kind: 'derived', address: addrA, path: "m/44'/1'/0'/0/0", role: 'wallet' },
      { kind: 'imported', address: addrB, path: null, role: 'owner' },
    ])
  })

  it('auto-matches unsigned inputs to wallet UTXOs and signingKeys, respecting signed status and manual overrides', () => {
    const partialHex = buildStandardTxHex(new Set([0]))
    const decoded = decodeRawTransaction(partialHex, 'testnet').transaction!

    const keyA: SigningKeyOption = {
      kind: 'derived',
      address: KEY_A.getAddress(),
      path: "m/44'/1'/0'/0/0",
      role: 'wallet',
    }
    const keyB: SigningKeyOption = {
      kind: 'imported',
      address: KEY_B.getAddress(),
      path: null,
      role: 'owner',
    }
    const utxos: ListedUtxo[] = [
      {
        txid: 'AA'.repeat(32),
        vout: 0,
        satoshis: 20_000_000n,
        address: keyA.address,
        height: 100,
        timestamp: null,
        confirmations: 5,
        isLocked: false,
        collateral: false,
      },
      {
        txid: 'bb'.repeat(32),
        vout: 1,
        satoshis: 45_000_000n,
        address: keyB.address,
        height: 101,
        timestamp: null,
        confirmations: 4,
        isLocked: true,
        collateral: false,
      },
    ]

    const initial = buildInitialInputKeyAssignments(decoded.inputs, utxos, [keyA, keyB])
    expect(initial[0]).toBeNull()
    expect(initial[1]).toEqual(keyB)

    const overridden = resolveEffectiveInputKeyAssignments(
      decoded.inputs,
      utxos,
      [keyA, keyB],
      { 0: keyA, 1: null },
    )
    expect(overridden[0]).toEqual(keyA)
    expect(overridden[1]).toBeNull()
    expect(collectSelectedInputAssignments(decoded.inputs, overridden)).toEqual([
      { inputIndex: 0, key: keyA },
    ])
  })

  it('filters signing keys by address, label, role, and imported status', () => {
    const keys: SigningKeyOption[] = [
      { kind: 'derived', address: 'yWalletAddr111', path: "m/44'/1'/0'/0/0", role: 'wallet' },
      { kind: 'derived', address: 'yChangeAddr222', path: "m/44'/1'/0'/1/0", role: 'wallet' },
      { kind: 'imported', address: 'yOwnerImported333', path: null, role: 'owner' },
      { kind: 'imported', address: 'yVotingImported444', path: null, role: 'voting' },
    ]
    const labels = new Map<string, string>([
      ['yWalletAddr111', 'Treasury Hot'],
      ['yOwnerImported333', 'Alpha MN'],
    ])

    expect(filterSigningKeys(keys, '', labels)).toHaveLength(4)
    expect(filterSigningKeys(keys, 'treasury', labels)).toEqual([keys[0]])
    expect(filterSigningKeys(keys, 'm/44\'/1\'/0\'/1/0', labels)).toEqual([keys[1]])
    expect(filterSigningKeys(keys, 'imported', labels)).toEqual([keys[2], keys[3]])
    expect(filterSigningKeys(keys, 'alpha', labels)).toEqual([keys[2]])
    expect(filterSigningKeys(keys, 'voting444', labels)).toEqual([])
    expect(filterSigningKeys(keys, '444', labels)).toEqual([keys[3]])
  })

  it('signs selected inputs in one signTransaction call and reports partial vs full completion', async () => {
    const unsignedHex = buildStandardTxHex()
    const keyA: SigningKeyOption = {
      kind: 'derived',
      address: KEY_A.getAddress(),
      path: "m/44'/1'/0'/0/0",
      role: 'wallet',
    }
    const keyB: SigningKeyOption = {
      kind: 'imported',
      address: KEY_B.getAddress(),
      path: null,
      role: 'owner',
    }

    const calls: Array<{ hex: string; inputs: SignTransactionInputDto[] }> = []
    const signTransaction = vi.fn(async (txHex: string, inputs: SignTransactionInputDto[]) => {
      calls.push({ hex: txHex, inputs })
      const tx = Transaction.fromHex(txHex)
      for (const { inputIndex } of inputs) {
        tx.inputs[inputIndex].scriptSig = buildSignedScriptSig(inputIndex === 0 ? KEY_A : KEY_B)
      }
      return tx.hex()
    })

    const partial = await signSelectedTransactionInputs({
      initialHex: unsignedHex,
      assignments: [{ inputIndex: 1, key: keyB }],
      network: 'testnet',
      signTransaction,
    })

    expect(calls).toEqual([{
      hex: unsignedHex,
      inputs: [{ inputIndex: 1, address: KEY_B.getAddress() }],
    }])
    expect(partial.signedInputIndices).toEqual([1])
    expect(partial.signedCount).toBe(1)
    expect(partial.totalInputs).toBe(2)
    expect(partial.allInputsSigned).toBe(false)
    expect(formatSigningCompleteness(partial.signedCount, partial.totalInputs)).toBe(
      'Partially signed — 1 of 2 inputs signed',
    )

    calls.length = 0
    const full = await signSelectedTransactionInputs({
      initialHex: unsignedHex,
      assignments: [
        { inputIndex: 1, key: keyB },
        { inputIndex: 0, key: keyA },
      ],
      network: 'testnet',
      signTransaction,
    })

    expect(calls).toEqual([{
      hex: unsignedHex,
      inputs: [
        { inputIndex: 0, address: KEY_A.getAddress() },
        { inputIndex: 1, address: KEY_B.getAddress() },
      ],
    }])
    expect(full.signedInputIndices).toEqual([0, 1])
    expect(full.signedCount).toBe(2)
    expect(full.totalInputs).toBe(2)
    expect(full.allInputsSigned).toBe(true)
    expect(formatSignedInputIndices(full.signedInputIndices)).toBe('#0, #1')
    expect(formatSigningCompleteness(full.signedCount, full.totalInputs)).toBe('All inputs signed')
  })

  it('rejects signing when zero inputs are selected and formats UI labels', async () => {
    await expect(
      signSelectedTransactionInputs({
        initialHex: buildStandardTxHex(),
        assignments: [],
        network: 'testnet',
        signTransaction: vi.fn(),
      }),
    ).rejects.toThrow(SIGN_TRANSACTION_COPY.noInputsSelectedError)

    expect(formatSelectedToSignCount(1, 3)).toBe('1 of 3')
    expect(formatSelectedToSignCount(1, 1)).toBe('1 of 1')
    expect(formatSignButtonLabel(0, false)).toBe('Sign inputs')
    expect(formatSignButtonLabel(1, false)).toBe('Sign 1 input')
    expect(formatSignButtonLabel(2, false)).toBe('Sign 2 inputs')
    expect(formatSignButtonLabel(2, true)).toBe('Signing…')
  })
})
