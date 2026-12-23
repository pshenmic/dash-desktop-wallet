import {describe, expect, it} from 'vitest'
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
  utils as sdkUtils,
} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {bytesToHex} from '@noble/hashes/utils.js'
import {EMPTY_COMPACT_SIGNATURE_HEX, SEQUENCE_FINAL} from '../../src/main/src/constants/chain'
import {sharedRegistrationShares, unilateralDissolveOutputs} from '../../src/main/src/utils/sharedMasternodeSigning'

const DASH = 100_000_000n
const OWNER = PrivateKey.fromBytes(new Uint8Array(32).fill(11), 'testnet', true)
const OTHER = PrivateKey.fromBytes(new Uint8Array(32).fill(22), 'testnet', true)
const REFUND_1 = PrivateKey.fromBytes(new Uint8Array(32).fill(31), 'testnet', true).getAddress()
const REFUND_2 = PrivateKey.fromBytes(new Uint8Array(32).fill(32), 'testnet', true).getAddress()
const VOTING = PrivateKey.fromBytes(new Uint8Array(32).fill(33), 'testnet', true).getAddress()

function registrationTx(): Transaction {
  const shares = [
    new CollateralShare(600n * DASH, Output.createP2PKH(0n, REFUND_1).script, new Script(), OWNER.getPublicKey().getPublicKeyHash()),
    new CollateralShare(400n * DASH, Output.createP2PKH(0n, REFUND_2).script, new Script(), OTHER.getPublicKey().getPublicKeyHash()),
  ]
  const payload = new ProRegTX(
    3, 0, 0, new OutPoint('00'.repeat(32), 0), undefined, undefined,
    '00'.repeat(20), 'ab'.repeat(48), bytesToHex(sdkUtils.addressToPublicKeyHash(VOTING)),
    500, new Script(), '00'.repeat(32), undefined, undefined, undefined, '',
    {
      netInfo: new ExtNetInfo(),
      payouts: [],
      shares,
      joinSigs: shares.map(() => EMPTY_COMPACT_SIGNATURE_HEX),
      earlyPeriodBlocks: 100,
      earlyPenalty: 5n * DASH,
    },
  )
  return new Transaction(
    [new Input('aa'.repeat(32), 0, new Script(), SEQUENCE_FINAL)],
    [new Output(1_000n * DASH, Script.sharedCollateral())],
    0, 3, TransactionType.TRANSACTION_PROVIDER_REGISTER, payload,
  )
}

describe('unilateralDissolveOutputs', () => {
  it('redistributes the early penalty and pays the actor last', () => {
    const shares = sharedRegistrationShares(registrationTx(), 'testnet')
    expect(unilateralDissolveOutputs(shares, 0, 100, 5n * DASH, 100, 150, 1_000n)).toEqual([
      {address: REFUND_2, amountDuffs: 405n * DASH},
      {address: REFUND_1, amountDuffs: 595n * DASH - 1_000n},
    ])
  })

  it('charges no penalty after the early period', () => {
    const shares = sharedRegistrationShares(registrationTx(), 'testnet')
    expect(unilateralDissolveOutputs(shares, 0, 100, 5n * DASH, 100, 300, 1_000n)).toEqual([
      {address: REFUND_2, amountDuffs: 400n * DASH},
      {address: REFUND_1, amountDuffs: 600n * DASH - 1_000n},
    ])
  })

  it('rejects an actor share that cannot cover the penalty and fee', () => {
    const shares = sharedRegistrationShares(registrationTx(), 'testnet')
    expect(() => unilateralDissolveOutputs(shares, 0, 100, 600n * DASH, 100, 150, 1_000n))
      .toThrow('leave nothing')
  })
})
