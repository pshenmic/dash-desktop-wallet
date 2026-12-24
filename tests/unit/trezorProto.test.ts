import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js'
import { Base58Check } from 'dash-core-sdk/src/base58check.js'
import {
  TREZOR_COIN_CONFIG,
  TREZOR_HARDENED,
  TREZOR_MSG,
  TREZOR_TX_REQ,
} from '../../src/main/src/constants/trezor'
import { SIGHASH_ALL } from '../../src/main/src/constants/psbt'
import type { TrezorFeatures, TrezorLink, TrezorTransport } from '../../src/main/src/types/Trezor'
import { encodeP2pkhAddress, hash160 } from '../../src/main/src/utils/messageSigning'
import {
  createUnsignedPsbt,
  legacySighash,
  parseRawTx,
  serializePsbt,
  serializeRawTx,
} from '../../src/main/src/utils/psbt'
import {
  TrezorError,
  addressNToPath,
  answerTxRequest,
  assertAccountAddressPath,
  buildPreviousTxStream,
  buildSignTxPlan,
  checkTrezorFeatures,
  dechunkPackets,
  decodeAddress,
  decodeFeatures,
  decodeMessageSignature,
  decodePublicKey,
  decodeTxRequest,
  deriveAccountFingerprintHex,
  encodeAddressForTest,
  encodeFeaturesForTest,
  encodeGetAddress,
  encodeGetPublicKey,
  encodeInitialize,
  encodeMessageSignatureForTest,
  encodePassphraseAck,
  encodePinMatrixAck,
  encodePublicKeyForTest,
  encodeSignMessage,
  encodeSignTx,
  encodeTxAck,
  encodeTxRequestForTest,
  frameMessage,
  mapPinGridCell,
  normalizeTrezorPassphrase,
  normalizeTrezorXpub,
  pathToAddressN,
  validatePairPassphrase,
  validatePinPositions,
  validateTrezorMessage,
  validateTrezorPsbtShape,
  verifySignedTxLocally,
} from '../../src/main/src/utils/trezorProto'

function p2pkhScript(pubkey: Uint8Array): Uint8Array {
  return concatBytes(Uint8Array.of(0x76, 0xa9, 0x14), hash160(pubkey), Uint8Array.of(0x88, 0xac))
}

function makeRawTx(params: {
  version?: number
  type?: number
  prevTxid?: Uint8Array
  prevVout?: number
  value: bigint
  scriptPubKey: Uint8Array
  extraPayload?: Uint8Array | null
}): Uint8Array {
  return serializeRawTx({
    version: params.version ?? 1,
    type: params.type ?? 0,
    inputs: [
      {
        prevTxidBytes: params.prevTxid ?? new Uint8Array(32).fill(0x11),
        prevTxid: '',
        vout: params.prevVout ?? 0,
        scriptSig: new Uint8Array(0),
        sequence: 0xffff_ffff,
      },
    ],
    outputs: [
      {
        value: params.value,
        scriptPubKey: params.scriptPubKey,
      },
    ],
    lockTime: 0,
    extraPayload: params.extraPayload ?? null,
  })
}

function validModelOneFeatures(overrides: Partial<TrezorFeatures> = {}): TrezorFeatures {
  return {
    vendor: 'trezor.io',
    fwVendor: 'SatoshiLabs',
    model: '1',
    internalModel: 'T1B1',
    majorVersion: 1,
    minorVersion: 14,
    patchVersion: 2,
    bootloaderMode: false,
    pinProtection: false,
    passphraseProtection: false,
    initialized: true,
    unlocked: true,
    backupAvailability: 0,
    unfinishedBackup: false,
    noBackup: false,
    recoveryStatus: 0,
    capabilities: [1, 2],
    sessionId: new Uint8Array(32).fill(0xab),
    safetyChecks: 0,
    firmwareCorrupted: false,
    ...overrides,
  }
}

function makeValidXpub(version: number[], depth = 3, child = TREZOR_HARDENED): string {
  const raw = new Uint8Array(78)
  raw.set(version, 0)
  raw[4] = depth
  new DataView(raw.buffer).setUint32(9, child, false)
  raw.set(new Uint8Array(32).fill(0x22), 13)
  raw[45] = 0x02
  raw.set(new Uint8Array(32).fill(0x33), 46)
  return Base58Check.encode(raw)
}

describe('trezorProto wire framing', () => {
  it('chunks and dechunks small and multi-packet messages losslessly', () => {
    for (const size of [0, 1, 55, 56, 120, 1024]) {
      const payload = new Uint8Array(size)
      for (let i = 0; i < size; i++) payload[i] = i & 0xff
      const packets = frameMessage(TREZOR_MSG.TX_ACK, payload)
      expect(packets.length).toBeGreaterThanOrEqual(1)
      for (const packet of packets) {
        expect(packet.length).toBe(64)
        expect(packet[0]).toBe(0x3f)
      }
      const decoded = dechunkPackets(packets)
      expect(decoded.kind).toBe(TREZOR_MSG.TX_ACK)
      expect(bytesToHex(decoded.payload)).toBe(bytesToHex(payload))
    }
  })

  it('rejects malformed headers and truncated continuation streams', () => {
    expect(() => dechunkPackets([])).toThrow(TrezorError)
    const badHeader = new Uint8Array(64)
    badHeader[0] = 0x3f
    expect(() => dechunkPackets([badHeader])).toThrow(TrezorError)

    const payload = new Uint8Array(200).fill(0x55)
    const packets = frameMessage(TREZOR_MSG.FEATURES, payload)
    expect(() => dechunkPackets([packets[0]])).toThrow(TrezorError)
  })
})

describe('trezorProto protobuf codecs', () => {
  it('round-trips Features, PublicKey, Address, MessageSignature, and TxRequest', () => {
    const encodedFeatures = encodeFeaturesForTest(validModelOneFeatures())
    const features = decodeFeatures(encodedFeatures)
    expect(features.model).toBe('1')
    expect(features.internalModel).toBe('T1B1')
    expect(features.majorVersion).toBe(1)
    expect(features.minorVersion).toBe(14)
    expect(features.patchVersion).toBe(2)
    expect(features.capabilities).toEqual([1, 2])
    expect(features.sessionId?.length).toBe(32)

    const pk = decodePublicKey(encodePublicKeyForTest('xpub-sample', 0x12345678))
    expect(pk.xpub).toBe('xpub-sample')
    expect(pk.rootFingerprint).toBe(0x12345678)

    expect(decodeAddress(encodeAddressForTest('XyZAddress')).address).toBe('XyZAddress')

    const sig = new Uint8Array(65).fill(7)
    const msgSig = decodeMessageSignature(encodeMessageSignatureForTest('XyZAddress', sig))
    expect(msgSig.address).toBe('XyZAddress')
    expect(msgSig.signature.length).toBe(65)

    const txReq = decodeTxRequest(
      encodeTxRequestForTest({
        requestType: TREZOR_TX_REQ.TXEXTRADATA,
        details: { requestIndex: null, txHash: new Uint8Array(32).fill(9), extraDataLen: 32, extraDataOffset: 16 },
        serialized: { signatureIndex: 0, signature: new Uint8Array(70).fill(3), serializedTx: Uint8Array.of(1, 2) },
      }),
    )
    expect(txReq.requestType).toBe(TREZOR_TX_REQ.TXEXTRADATA)
    expect(txReq.details?.extraDataOffset).toBe(16)
    expect(txReq.details?.extraDataLen).toBe(32)
    expect(txReq.serialized?.signatureIndex).toBe(0)
    expect(txReq.serialized?.serializedTx).toEqual(Uint8Array.of(1, 2))
  })

  it('encodes request messages without throwing', () => {
    expect(encodeInitialize(null).length).toBe(0)
    expect(encodeInitialize(new Uint8Array(32).fill(1)).length).toBe(34)
    expect(encodePinMatrixAck('789').length).toBe(5)
    expect(encodePassphraseAck({ onDevice: true }).length).toBe(2)
    expect(encodePassphraseAck({ passphrase: 'secret' }).length).toBe(8)
    expect(encodeGetPublicKey({ addressN: [...TREZOR_COIN_CONFIG.mainnet.accountPath], coinName: 'Dash', ignoreXpubMagic: true }).length).toBeGreaterThan(10)
    expect(encodeGetAddress({ addressN: [...TREZOR_COIN_CONFIG.testnet.accountPath, 0, 0], coinName: 'Dash Testnet', showDisplay: true }).length).toBeGreaterThan(10)
    expect(encodeSignMessage({ addressN: [...TREZOR_COIN_CONFIG.mainnet.accountPath, 0, 0], message: new Uint8Array([0x41]), coinName: 'Dash' }).length).toBeGreaterThan(10)
    expect(encodeSignTx({ outputsCount: 1, inputsCount: 1, coinName: 'Dash', version: 1, lockTime: 0 }).length).toBeGreaterThan(5)
    expect(encodeTxAck({ version: 1, lockTime: 0, inputsCnt: 1, outputsCnt: 1, extraDataLen: 0 }).length).toBeGreaterThan(5)
  })
})

describe('trezorProto device, PIN, passphrase, and path validation', () => {
  it('validates Model One and Model T firmware and safety constraints', () => {
    expect(checkTrezorFeatures(validModelOneFeatures(), false)).toBe('trezor_one')
    expect(checkTrezorFeatures(validModelOneFeatures({ fwVendor: 'EMULATOR' }), false, true)).toBe('trezor_one')
    expect(() => checkTrezorFeatures(validModelOneFeatures({ fwVendor: 'EMULATOR' }), false, false)).toThrow(TrezorError)
    expect(() => checkTrezorFeatures(validModelOneFeatures({ minorVersion: 11 }), false)).toThrow(TrezorError)
    expect(() => checkTrezorFeatures(validModelOneFeatures({ capabilities: [1] }), false)).toThrow(TrezorError)
    expect(() => checkTrezorFeatures(validModelOneFeatures({ safetyChecks: 1 }), false)).toThrow(TrezorError)
    expect(() => checkTrezorFeatures(validModelOneFeatures({ noBackup: true }), false)).toThrow(TrezorError)

    const modelT = validModelOneFeatures({
      model: 'T',
      internalModel: 'T2T1',
      fwVendor: null,
      majorVersion: 2,
      minorVersion: 13,
      patchVersion: 1,
    })
    expect(checkTrezorFeatures(modelT, true)).toBe('trezor_t')
    expect(() => checkTrezorFeatures({ ...modelT, minorVersion: 8 }, false)).toThrow(TrezorError)
    expect(() => checkTrezorFeatures({ ...modelT, internalModel: 'T3T1' }, false)).toThrow(TrezorError)
  })

  it('maps the scrambled 3x3 Model One PIN grid and validates positions', () => {
    expect(mapPinGridCell(0, 0)).toBe(7)
    expect(mapPinGridCell(0, 2)).toBe(9)
    expect(mapPinGridCell(1, 1)).toBe(5)
    expect(mapPinGridCell(2, 0)).toBe(1)
    expect(mapPinGridCell(2, 2)).toBe(3)
    expect(validatePinPositions('7891')).toBe('7891')
    expect(() => validatePinPositions('')).toThrow(TrezorError)
    expect(() => validatePinPositions('0')).toThrow(TrezorError)
    expect(() => validatePinPositions('1a')).toThrow(TrezorError)
    expect(() => validatePinPositions('1'.repeat(51))).toThrow(TrezorError)
  })

  it('normalizes NFKD passphrases and rejects mismatches or oversized input', () => {
    expect(normalizeTrezorPassphrase('é')).toBe('e\u0301')
    expect(validatePairPassphrase(' é ', ' e\u0301 ')).toBe(' e\u0301 ')
    expect(validatePairPassphrase('', null)).toBe('')
    expect(() => validatePairPassphrase('alpha', 'beta')).toThrow(TrezorError)
    expect(() => normalizeTrezorPassphrase('a\0b')).toThrow(TrezorError)
    expect(() => normalizeTrezorPassphrase('é'.repeat(17))).toThrow(TrezorError)
  })

  it('validates message signing payloads and derivation paths', () => {
    expect(validateTrezorMessage('Hello Dash\n2026').length).toBe(15)
    expect(() => validateTrezorMessage('')).toThrow(TrezorError)
    expect(() => validateTrezorMessage('a'.repeat(1025))).toThrow(TrezorError)
    expect(() => validateTrezorMessage('non-ascii ✓')).toThrow(TrezorError)

    const addrN = assertAccountAddressPath("m/44'/5'/0'/0/7", 'mainnet')
    expect(addrN).toEqual([(44 | TREZOR_HARDENED) >>> 0, (5 | TREZOR_HARDENED) >>> 0, TREZOR_HARDENED, 0, 7])
    expect(addressNToPath(addrN)).toBe("m/44'/5'/0'/0/7")
    expect(pathToAddressN("m/44'/1'/0'/1/2")).toEqual([(44 | TREZOR_HARDENED) >>> 0, (1 | TREZOR_HARDENED) >>> 0, TREZOR_HARDENED, 1, 2])
    expect(() => assertAccountAddressPath("m/44'/1'/0'/0/0", 'mainnet')).toThrow(TrezorError)
    expect(() => assertAccountAddressPath("m/44'/5'/1'/0/0", 'mainnet')).toThrow(TrezorError)
  })

  it('normalizes Dash drkp mainnet xpubs and computes fingerprint hex', () => {
    const drkp = makeValidXpub([0x02, 0xfe, 0x52, 0xcc])
    const normalized = normalizeTrezorXpub(drkp, 'mainnet')
    expect(normalized.startsWith('xpub')).toBe(true)
    expect(deriveAccountFingerprintHex(normalized, 0x0a0b0c0d)).toBe('0a0b0c0d')
    expect(deriveAccountFingerprintHex(normalized).length).toBe(8)

    const tpub = makeValidXpub([0x04, 0x35, 0x87, 0xcf])
    expect(normalizeTrezorXpub(tpub, 'testnet').startsWith('tpub')).toBe(true)
    expect(() => normalizeTrezorXpub(tpub, 'mainnet')).toThrow(TrezorError)
  })
})

describe('trezorProto DIP-2 prevtx streaming, SignTx state machine, and local verification', () => {
  it('streams packed version/type and zeros AssetUnlock v2 quorum tail', () => {
    const quorumTail = new Uint8Array(160).fill(0xee)
    const header = new Uint8Array(20).fill(0x22)
    const extraPayload = concatBytes(header, quorumTail)
    const prevRaw = makeRawTx({
      version: 3,
      type: 9,
      value: 100_000n,
      scriptPubKey: p2pkhScript(secp256k1.getPublicKey(new Uint8Array(32).fill(1), true)),
      extraPayload,
    })

    const stream = buildPreviousTxStream(prevRaw)
    expect(stream.version).toBe((3 | (9 << 16)) >>> 0)
    // 2 bytes varint prefix for 180 + 180 payload bytes
    expect(stream.extraData.length).toBe(2 + 180)
    expect(stream.extraData.subarray(2 + 20).every(b => b === 0)).toBe(true)
    expect(stream.extraData.subarray(2, 22).every(b => b === 0x22)).toBe(true)
  })

  it('answers SignTx requests and verifies locally reconstructed transaction bytes', () => {
    const privKey = hexToBytes('01'.repeat(32))
    const pubKey = secp256k1.getPublicKey(privKey, true)
    const recipientPriv = hexToBytes('02'.repeat(32))
    const recipientPub = secp256k1.getPublicKey(recipientPriv, true)

    const prevRaw = makeRawTx({
      version: 1,
      type: 0,
      value: 500_000n,
      scriptPubKey: p2pkhScript(pubKey),
    })
    const prevDigest = new Uint8Array(createHash('sha256').update(createHash('sha256').update(prevRaw).digest()).digest())

    const linkedUnsigned = serializeRawTx({
      version: 1,
      type: 0,
      inputs: [
        {
          prevTxidBytes: prevDigest,
          prevTxid: '',
          vout: 0,
          scriptSig: new Uint8Array(0),
          sequence: 0xffff_ffff,
        },
      ],
      outputs: [
        { value: 490_000n, scriptPubKey: p2pkhScript(recipientPub) },
      ],
      lockTime: 0,
      extraPayload: null,
    })

    const psbt = createUnsignedPsbt(linkedUnsigned, [{ prevTxBytes: prevRaw }])
    expect(() => validateTrezorPsbtShape(psbt)).not.toThrow()
    expect(serializePsbt(psbt).length).toBeGreaterThan(50)

    const plan = buildSignTxPlan({
      psbt,
      network: 'mainnet',
      inputPaths: ["m/44'/5'/0'/0/0"],
      inputPubkeys: [pubKey],
    })
    expect(plan.request.coinName).toBe('Dash')
    expect(plan.inputs.length).toBe(1)
    expect(plan.outputs[0].address).toBe(encodeP2pkhAddress(hash160(recipientPub), 'mainnet'))

    const prevWireHash = prevDigest.slice().reverse()
    const metaAck = answerTxRequest(plan, {
      requestType: TREZOR_TX_REQ.TXMETA,
      details: { requestIndex: null, txHash: prevWireHash, extraDataLen: null, extraDataOffset: null },
      serialized: null,
    })
    expect(metaAck.inputsCnt).toBe(1)
    expect(metaAck.outputsCnt).toBe(1)

    const inputAck = answerTxRequest(plan, {
      requestType: TREZOR_TX_REQ.TXINPUT,
      details: { requestIndex: 0, txHash: null, extraDataLen: null, extraDataOffset: null },
      serialized: null,
    })
    expect(inputAck.inputs?.[0].amount).toBe(500_000n)

    const outputAck = answerTxRequest(plan, {
      requestType: TREZOR_TX_REQ.TXOUTPUT,
      details: { requestIndex: 0, txHash: null, extraDataLen: null, extraDataOffset: null },
      serialized: null,
    })
    expect(outputAck.outputs?.[0].amount).toBe(490_000n)

    const parsedUnsigned = parseRawTx(psbt.unsignedTx)
    const digest = legacySighash(parsedUnsigned, 0, p2pkhScript(pubKey), SIGHASH_ALL)
    const der = secp256k1.sign(digest, privKey, { format: 'der', prehash: false, lowS: true })
    const scriptSig = concatBytes(
      Uint8Array.of(der.length + 1),
      der,
      Uint8Array.of(SIGHASH_ALL),
      Uint8Array.of(pubKey.length),
      pubKey,
    )
    const deviceTx = serializeRawTx({
      ...parsedUnsigned,
      inputs: [{ ...parsedUnsigned.inputs[0], scriptSig }],
    })

    const verified = verifySignedTxLocally({
      psbt,
      inputPubkeys: [pubKey],
      derSignatures: [der],
      deviceSerializedTx: deviceTx,
    })
    expect(verified.rawTxHex).toBe(bytesToHex(deviceTx))
    expect(verified.txid.length).toBe(64)

    const tampered = deviceTx.slice()
    tampered[tampered.length - 1] ^= 0xff
    expect(() =>
      verifySignedTxLocally({
        psbt: createUnsignedPsbt(linkedUnsigned, [{ prevTxBytes: prevRaw }]),
        inputPubkeys: [pubKey],
        derSignatures: [der],
        deviceSerializedTx: tampered,
      }),
    ).toThrow(TrezorError)
  })
})

describe('TrezorTransport mock interface contract', () => {
  it('supports deterministic mock link send/receive', async () => {
    const sent: Uint8Array[] = []
    const link: TrezorLink = {
      send: async (pkt) => { sent.push(pkt) },
      receive: async () => frameMessage(TREZOR_MSG.SUCCESS, new Uint8Array(0))[0],
      close: async () => {},
    }
    const transport: TrezorTransport = {
      kind: 'mock',
      usbDriverAvailable: false,
      notice: null,
      listDevices: async () => [],
      open: async () => link,
    }
    const opened = await transport.open()
    await opened.send(frameMessage(TREZOR_MSG.INITIALIZE, new Uint8Array(0))[0], 500)
    const reply = await opened.receive(500)
    expect(sent.length).toBe(1)
    expect(dechunkPackets([reply]).kind).toBe(TREZOR_MSG.SUCCESS)
    await opened.close()
  })
})
