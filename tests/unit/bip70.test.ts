import { describe, expect, it } from 'vitest'
import {
  addressToScriptPubKey,
  bip70DustThreshold,
  buildBip70PaymentMessage,
  checkBip70Url,
  computeBip70OrderKey,
  decodePayment,
  decodePaymentAck,
  decodePaymentDetails,
  decodePaymentRequest,
  encodePaymentAck,
  encodePaymentDetails,
  encodePaymentRequest,
  parseBip70Ack,
  scriptPubKeyToAddress,
  stripSignatureField,
  verifyBip70Request,
} from '../../src/main/src/utils/bip70'

const MAINNET_ADDR_1 = 'XwnLY9Tf7Zsef8gMGL2fhWA9ZmMjt4KPwg'
const MAINNET_ADDR_2 = 'XsG3P5n3t6Z6oA6T6f7k9Y1q5E9v3a2r8T'
const NOW = 1_700_000_000

function p2pkhScript(address: string): Uint8Array {
  const script = addressToScriptPubKey(address, 'mainnet')
  if (!script) throw new Error(`Expected valid script for ${address}`)
  return script
}

function buildUnsignedRequest(overrides: Partial<Parameters<typeof encodePaymentDetails>[0]> = {}): Uint8Array {
  const detailsBytes = encodePaymentDetails({
    network: 'main',
    outputs: [{ amount: 50_000_000n, script: p2pkhScript(MAINNET_ADDR_1) }],
    time: BigInt(NOW - 10),
    expires: BigInt(NOW + 900),
    memo: 'Invoice #1042',
    paymentUrl: 'https://merchant.example/bip70/pay',
    merchantData: new Uint8Array([1, 2, 3, 4]),
    ...overrides,
  })
  return encodePaymentRequest({
    paymentDetailsVersion: 1,
    pkiType: 'none',
    pkiData: null,
    serializedPaymentDetails: detailsBytes,
    signature: null,
  })
}

describe('bip70 utilities', () => {
  it('round-trips PaymentRequest and PaymentDetails protobuf messages', () => {
    const raw = buildUnsignedRequest()
    const req = decodePaymentRequest(raw)
    expect(req.paymentDetailsVersion).toBe(1)
    expect(req.pkiType).toBe('none')

    const details = decodePaymentDetails(req.serializedPaymentDetails)
    expect(details.network).toBe('main')
    expect(details.memo).toBe('Invoice #1042')
    expect(details.paymentUrl).toBe('https://merchant.example/bip70/pay')
    expect(details.outputs).toHaveLength(1)
    expect(details.outputs[0].amount).toBe(50_000_000n)
    expect(scriptPubKeyToAddress(details.outputs[0].script, 'mainnet')).toBe(MAINNET_ADDR_1)
  })

  it('replaces signature bytes with empty value while preserving unknown fields', () => {
    const req = encodePaymentRequest({
      paymentDetailsVersion: 1,
      pkiType: 'x509+sha256',
      pkiData: new Uint8Array([1, 2, 3]),
      serializedPaymentDetails: new Uint8Array(16).fill(9),
      signature: new Uint8Array(32).fill(7),
    })
    const withUnknown = new Uint8Array([...req, 0x38, 0x01])
    const expected = new Uint8Array([
      ...encodePaymentRequest({
        paymentDetailsVersion: 1,
        pkiType: 'x509+sha256',
        pkiData: new Uint8Array([1, 2, 3]),
        serializedPaymentDetails: new Uint8Array(16).fill(9),
        signature: new Uint8Array(),
      }),
      0x38,
      0x01,
    ])
    expect(stripSignatureField(withUnknown)).toEqual(expected)
  })

  it('verifies a valid unsigned BIP-70 request and sums outputs', () => {
    const raw = buildUnsignedRequest()
    const res = verifyBip70Request(raw, 'mainnet', NOW)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.request.merchant).toEqual({ kind: 'unverified' })
      expect(res.request.totalDuffs).toBe(50_000_000n)
      expect(res.request.outputs).toEqual([
        { address: MAINNET_ADDR_1, amountDuffs: 50_000_000n },
      ])
      expect(res.request.memo).toBe('Invoice #1042')
      expect(res.request.expiresAt).toBe(NOW + 900)
    }
  })

  it('rejects expired requests, wrong networks, dust amounts, and insecure payment URLs', () => {
    const expired = verifyBip70Request(
      buildUnsignedRequest({ time: BigInt(NOW - 100), expires: BigInt(NOW - 1) }),
      'mainnet',
      NOW,
    )
    expect(expired.ok).toBe(false)
    if (!expired.ok) expect(expired.reason).toBe('expired')

    const wrongNet = verifyBip70Request(buildUnsignedRequest(), 'testnet', NOW)
    expect(wrongNet.ok).toBe(false)
    if (!wrongNet.ok) expect(wrongNet.reason).toBe('wrongNetwork')

    const dust = verifyBip70Request(
      buildUnsignedRequest({
        outputs: [{ amount: bip70DustThreshold(25) - 1n, script: p2pkhScript(MAINNET_ADDR_1) }],
      }),
      'mainnet',
      NOW,
    )
    expect(dust.ok).toBe(false)
    if (!dust.ok) expect(dust.reason).toBe('invalidAmount')

    const httpUrl = verifyBip70Request(
      buildUnsignedRequest({ paymentUrl: 'http://merchant.example/pay' }),
      'mainnet',
      NOW,
    )
    expect(httpUrl.ok).toBe(false)
    if (!httpUrl.ok) expect(httpUrl.reason).toBe('insecureUrl')
  })

  it('rejects duplicate outputs and unsupported PKI types', () => {
    const dup = verifyBip70Request(
      buildUnsignedRequest({
        outputs: [
          { amount: 10_000n, script: p2pkhScript(MAINNET_ADDR_1) },
          { amount: 20_000n, script: p2pkhScript(MAINNET_ADDR_1) },
        ],
      }),
      'mainnet',
      NOW,
    )
    expect(dup.ok).toBe(false)
    if (!dup.ok) expect(dup.reason).toBe('unsupportedOutput')

    const badPki = encodePaymentRequest({
      paymentDetailsVersion: 1,
      pkiType: 'unknown+algo',
      pkiData: null,
      serializedPaymentDetails: encodePaymentDetails({
        network: 'main',
        outputs: [{ amount: 50_000n, script: p2pkhScript(MAINNET_ADDR_1) }],
        time: BigInt(NOW - 10),
        expires: null,
        memo: null,
        paymentUrl: null,
        merchantData: null,
      }),
      signature: null,
    })
    const badPkiRes = verifyBip70Request(badPki, 'mainnet', NOW)
    expect(badPkiRes.ok).toBe(false)
    if (!badPkiRes.ok) expect(badPkiRes.reason).toBe('unsupportedSignature')
  })

  it('checks HTTPS URL policy and builds/parses Payment and PaymentACK messages', () => {
    expect(checkBip70Url('https://merchant.example/pay')?.hostname).toBe('merchant.example')
    expect(checkBip70Url('http://merchant.example/pay')).toBeNull()
    expect(checkBip70Url('https://user:pass@merchant.example/pay')).toBeNull()
    expect(checkBip70Url('http://127.0.0.1:8080/pay', true)?.hostname).toBe('127.0.0.1')

    const paymentBytes = buildBip70PaymentMessage({
      merchantData: new Uint8Array([9, 8, 7]),
      transaction: new Uint8Array([0xaa, 0xbb, 0xcc]),
      refundAddress: MAINNET_ADDR_1,
      refundAmountDuffs: 50_000_000n,
      network: 'mainnet',
    })
    const payment = decodePayment(paymentBytes)
    expect(payment.merchantData).toEqual(new Uint8Array([9, 8, 7]))
    expect(payment.transactions).toEqual([new Uint8Array([0xaa, 0xbb, 0xcc])])
    expect(payment.refundTo[0].amount).toBe(50_000_000n)

    const ackBytes = encodePaymentAck({ payment, memo: 'Thanks!\u202e' })
    const decodedAck = decodePaymentAck(ackBytes)
    expect(decodedAck.memo).toBe('Thanks!\u202e')
    expect(parseBip70Ack(ackBytes)).toBe('Thanks!')
  })

  it('computes stable order keys separating distinct invoices', () => {
    const key1 = computeBip70OrderKey({
      url: 'https://merchant.example/pay#frag1',
      merchantData: new Uint8Array([1, 2]),
      outputs: [{ address: MAINNET_ADDR_1, amountDuffs: 100_000n }],
      network: 'mainnet',
    })
    const key2 = computeBip70OrderKey({
      url: 'https://merchant.example/pay#frag2',
      merchantData: new Uint8Array([1, 2]),
      outputs: [{ address: MAINNET_ADDR_1, amountDuffs: 100_000n }],
      network: 'mainnet',
    })
    const key3 = computeBip70OrderKey({
      url: 'https://merchant.example/pay',
      merchantData: null,
      outputs: [{ address: MAINNET_ADDR_1, amountDuffs: 100_000n }],
      network: 'mainnet',
    })
    expect(key1).toBe(key2)
    expect(key1).not.toBe(key3)
    expect(scriptPubKeyToAddress(new Uint8Array([0x6a, 0x01, 0x00]), 'mainnet')).toBeNull()
    expect(MAINNET_ADDR_2.length).toBeGreaterThan(0)
  })
})
