import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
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
import { ProRegTX } from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import { API } from '@renderer/api'
import type {
  ImportedMasternodeKeyDto,
  ListedUtxo,
  SharedRegistrationFundingPreviewDto,
  SigningKeyDto,
} from '@renderer/api/types'
import { SHARED_REGISTRATION_NO_PENALTY_WARNING, SHARED_WIZARD_COPY } from '@renderer/constants/sharedRegistration'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import {
  buildSigningKeyMap,
  buildUniversalSharedPreview,
  canSignSharedStage,
  filterActiveUnmatchedPreRegistrationKeys,
  formatConsentSignaturesForCopy,
  isPlausibleTxHex,
  normalizeSharedTxHex,
  previewSharedRegistrationUniversal,
  prunePendingPreRegistrationKeys,
  readPendingPreRegistrationKeys,
  recordPendingPreRegistrationKey,
  signSharedConsentUniversal,
  signSharedFundingUniversal,
} from '@renderer/utils/sharedRegistration'

function makePreview(overrides: Partial<SharedRegistrationFundingPreviewDto> = {}): SharedRegistrationFundingPreviewDto {
  return {
    consentHash: 'ab'.repeat(32),
    shares: [
      {
        index: 0,
        amountDuffs: 60_000_000_000n,
        ownerAddress: 'Xowner0',
        refundAddress: 'Xrefund0',
        rewardAddress: 'Xreward0',
      },
      {
        index: 1,
        amountDuffs: 40_000_000_000n,
        ownerAddress: 'Xowner1',
        refundAddress: null,
        rewardAddress: null,
      },
    ],
    signableShares: [0],
    outputs: [
      { address: null, amountDuffs: 100_000_000_000n, collateral: true },
    ],
    collateralDuffs: 100_000_000_000n,
    warning: null,
    fundingInputs: [
      { index: 0, address: 'Xfund0', amountDuffs: 60_000_000_000n },
    ],
    fundingTotalDuffs: 60_000_000_000n,
    unresolvedInputs: 1,
    ...overrides,
  }
}

describe('sharedRegistration helpers', () => {
  it('normalizes whitespace and 0x prefixes from pasted tx hex and validates hex shape', () => {
    const sample = 'aa'.repeat(32)
    expect(normalizeSharedTxHex(` 0x${sample.slice(0, 10)}\n${sample.slice(10)} `)).toBe(sample)
    expect(isPlausibleTxHex(sample)).toBe(true)
    expect(isPlausibleTxHex('abcd')).toBe(false)
    expect(isPlausibleTxHex('ab'.repeat(31) + 'a')).toBe(false)
    expect(isPlausibleTxHex('zz'.repeat(32))).toBe(false)
  })

  it('determines signing eligibility separately for Consent and Funding stages', () => {
    expect(canSignSharedStage(null, SharedRegistrationStage.Consent)).toEqual({ canSign: false, reason: null })

    const fullPreview = makePreview()
    expect(canSignSharedStage(fullPreview, SharedRegistrationStage.Consent)).toEqual({ canSign: true, reason: null })
    expect(canSignSharedStage(fullPreview, SharedRegistrationStage.Funding)).toEqual({ canSign: true, reason: null })

    const noShares = makePreview({ signableShares: [] })
    expect(canSignSharedStage(noShares, SharedRegistrationStage.Consent)).toEqual({
      canSign: false,
      reason: SHARED_WIZARD_COPY.noSignableShares,
    })
    expect(canSignSharedStage(noShares, SharedRegistrationStage.Funding)).toEqual({ canSign: true, reason: null })

    const noFunding = makePreview({ fundingInputs: [], fundingTotalDuffs: 0n })
    expect(canSignSharedStage(noFunding, SharedRegistrationStage.Funding)).toEqual({
      canSign: false,
      reason: SHARED_WIZARD_COPY.noFundingInputs,
    })
  })

  it('formats single and multi-share consent signatures cleanly for clipboard copy', () => {
    expect(formatConsentSignaturesForCopy([{ shareIndex: 0, signature: 'sig0==' }])).toBe('sig0==')
    expect(formatConsentSignaturesForCopy([
      { shareIndex: 0, signature: 'sig0==' },
      { shareIndex: 2, signature: 'sig2==' },
    ])).toBe('0: sig0==\n2: sig2==')
  })

  describe('pending pre-registration key tracking', () => {
    const walletId = 'wallet-prereg'

    beforeEach(() => {
      const store = new Map<string, string>()
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
        clear: () => store.clear(),
      })
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('suppresses pre-registration owner keys until they are no longer unmatched', () => {
      const now = 1_000_000
      recordPendingPreRegistrationKey(walletId, { role: 'owner', publicKey: 'yOwner1' }, now)
      expect(readPendingPreRegistrationKeys(walletId, now)).toHaveLength(1)

      const unmatched: ImportedMasternodeKeyDto[] = [
        { role: 'owner', publicKey: 'yOwner1', hasPrivateKey: true },
        { role: 'voting', publicKey: 'yOtherUnmatched', hasPrivateKey: true },
      ]
      const filtered = filterActiveUnmatchedPreRegistrationKeys(
        unmatched,
        readPendingPreRegistrationKeys(walletId, now),
      )
      expect(filtered).toEqual([
        { role: 'voting', publicKey: 'yOtherUnmatched', hasPrivateKey: true },
      ])

      prunePendingPreRegistrationKeys(walletId, [{ role: 'voting', publicKey: 'yOtherUnmatched', hasPrivateKey: true }], now)
      expect(readPendingPreRegistrationKeys(walletId, now)).toEqual([])
    })
  })
})

const TEST_OWNER = PrivateKey.fromBytes(new Uint8Array(32).fill(7), 'mainnet')
const TEST_FUNDING_KEY = PrivateKey.fromBytes(new Uint8Array(32).fill(9), 'mainnet')
const TEST_TXID_0 = '11'.repeat(32)
const TEST_TXID_1 = '22'.repeat(32)
const TEST_TXID_2 = '33'.repeat(32)

function makeSharedProRegTx(options: {
  earlyPenalty?: bigint
  joinSigs?: string[]
  collateralSats?: bigint
} = {}): Transaction {
  const p2pkh = (hash: string) => Script.fromHex(`76a914${hash}88ac`)
  const shares = [
    new CollateralShare(
      60_000_000_000n,
      p2pkh('f5e39ebf4b0ede3685a8de904d71bea7c71a5f9d'),
      p2pkh('868a3bf8d8cf221118b526b9c6b114dc3b18e4d7'),
      TEST_OWNER.getPublicKey().getPublicKeyHash(),
    ),
    new CollateralShare(
      40_000_000_000n,
      p2pkh('92cc55887af36a89aa15f3b4b9b10511d2fe557d'),
      new Script(),
      '4a3d03d232aa03e67ec79a8325c61645602d2c16',
    ),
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
      joinSigs: options.joinSigs ?? shares.map(() => '00'.repeat(65)),
      earlyPeriodBlocks: 17280,
      earlyPenalty: options.earlyPenalty ?? 500_000_000n,
    },
  )
  const inputs = [
    new Input(TEST_TXID_0, 0, new Script(), 0xffffffff),
    new Input(TEST_TXID_1, 1, new Script(), 0xffffffff),
    new Input(TEST_TXID_2, 0, new Script(), 0xffffffff),
  ]
  const outputs = [
    new Output(options.collateralSats ?? 100_000_000_000n, Script.sharedCollateral()),
  ]
  return new Transaction(inputs, outputs, 0, 3, TransactionType.TRANSACTION_PROVIDER_REGISTER, payload)
}

function makeUtxo(overrides: Partial<ListedUtxo> = {}): ListedUtxo {
  return {
    txid: TEST_TXID_0,
    vout: 0,
    satoshis: 30_000_000_000n,
    address: TEST_FUNDING_KEY.getAddress(),
    height: 100,
    timestamp: null,
    confirmations: 10,
    isLocked: false,
    collateral: false,
    ...overrides,
  }
}

describe('universal shared registration preview & signing', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('prefers derived signing keys over imported keys deterministically', () => {
    const addr = TEST_OWNER.getAddress()
    const imported: SigningKeyDto = { kind: 'imported', address: addr, path: null, role: 'owner' }
    const derived: SigningKeyDto = { kind: 'derived', address: addr, path: "m/44'/5'/0'/0/0", role: 'owner' }

    const map = buildSigningKeyMap([imported, derived])
    expect(map.get(addr)).toEqual(derived)
  })

  it('decodes shared ProRegTx preview, matches signable shares & funding UTXOs, and detects zero-penalty warning', () => {
    const tx = makeSharedProRegTx({ earlyPenalty: 0n })
    const ownerAddress = TEST_OWNER.getAddress()
    const fundAddress = TEST_FUNDING_KEY.getAddress()
    const ownerKey: SigningKeyDto = { kind: 'derived', address: ownerAddress, path: "m/44'/5'/0'/2/0", role: 'owner' }
    const fundKey0: SigningKeyDto = { kind: 'derived', address: fundAddress, path: "m/44'/5'/0'/0/0", role: 'wallet' }
    const utxos: ListedUtxo[] = [
      makeUtxo({ txid: TEST_TXID_0, vout: 0, satoshis: 25_000_000_000n, address: fundAddress }),
      makeUtxo({ txid: TEST_TXID_2, vout: 0, satoshis: 35_000_000_000n, address: ownerAddress }),
    ]

    const preview = buildUniversalSharedPreview(tx.hex(), 'mainnet', [ownerKey, fundKey0], utxos)
    expect(preview.consentHash).toBe(tx.consentHash())
    expect(preview.collateralDuffs).toBe(100_000_000_000n)
    expect(preview.warning).toBe(SHARED_REGISTRATION_NO_PENALTY_WARNING)
    expect(preview.signableShares).toEqual([0])
    expect(preview.shares[0].ownerAddress).toBe(ownerAddress)
    expect(preview.fundingInputs).toEqual([
      { index: 0, address: fundAddress, amountDuffs: 25_000_000_000n, signingKey: fundKey0 },
      { index: 2, address: ownerAddress, amountDuffs: 35_000_000_000n, signingKey: ownerKey },
    ])
    expect(preview.fundingTotalDuffs).toBe(60_000_000_000n)
    expect(preview.unresolvedInputs).toBe(1)
  })

  it('throws when a funding UTXO is locked or transaction is not a shared ProRegTx', () => {
    const tx = makeSharedProRegTx()
    const fundAddress = TEST_FUNDING_KEY.getAddress()
    const fundKey: SigningKeyDto = { kind: 'derived', address: fundAddress, path: "m/44'/5'/0'/0/0", role: 'wallet' }
    const lockedUtxo = makeUtxo({ txid: TEST_TXID_0, vout: 0, address: fundAddress, isLocked: true })

    expect(() => buildUniversalSharedPreview(tx.hex(), 'mainnet', [fundKey], [lockedUtxo]))
      .toThrow(`The registration spends a coin this wallet has locked: ${fundAddress}`)

    const normalTx = new Transaction([], [new Output(1_000_000n, Script.fromHex(`76a914${'11'.repeat(20)}88ac`))])
    expect(() => buildUniversalSharedPreview(normalTx.hex(), 'mainnet', [fundKey], []))
      .toThrow('Not a shared masternode registration')
  })

  it('loads signing keys and UTXOs for previewSharedRegistrationUniversal', async () => {
    const tx = makeSharedProRegTx()
    const ownerAddress = TEST_OWNER.getAddress()
    const ownerKey: SigningKeyDto = { kind: 'imported', address: ownerAddress, path: null, role: 'owner' }
    vi.spyOn(API, 'getSigningKeys').mockResolvedValue([ownerKey])
    vi.spyOn(API, 'getUtxos').mockResolvedValue([])

    const preview = await previewSharedRegistrationUniversal('wallet-1', tx.hex(), 'mainnet')
    expect(preview.signableShares).toEqual([0])
    expect(preview.warning).toBeNull()
  })

  it('signs consent via API.signData with internal-order consent digest hex and links share owners', async () => {
    const tx = makeSharedProRegTx()
    const ownerAddress = TEST_OWNER.getAddress()
    const ownerKey: SigningKeyDto = { kind: 'derived', address: ownerAddress, path: "m/44'/5'/0'/2/0", role: 'owner' }
    const expectedDigestHex = bytesToHex(hexToBytes(tx.consentHash()).toReversed())

    vi.spyOn(API, 'getSigningKeys').mockResolvedValue([ownerKey])
    const signDataSpy = vi.spyOn(API, 'signData').mockResolvedValue('base64-sig-0==')
    vi.spyOn(API, 'getAddresses').mockResolvedValue({ receiving: [], change: [] })
    vi.spyOn(API, 'getImportedMasternodeKeys').mockResolvedValue([])

    const result = await signSharedConsentUniversal('wallet-1', tx.hex(), 'mainnet', 'secret')
    expect(signDataSpy).toHaveBeenCalledTimes(1)
    expect(signDataSpy).toHaveBeenCalledWith('wallet-1', expectedDigestHex, ownerKey, 'secret')
    expect(result.signatures).toEqual([{ shareIndex: 0, signature: 'base64-sig-0==' }])
    expect(result.preview.consentHash).toBe(tx.consentHash())
  })

  it('refuses funding signing when any joinSig is missing or zero, and signs matched inputs sequentially', async () => {
    const unconsentedTx = makeSharedProRegTx({ joinSigs: ['11'.repeat(65), '00'.repeat(65)] })
    await expect(signSharedFundingUniversal('wallet-1', unconsentedTx.hex(), 'mainnet', 'secret'))
      .rejects.toThrow("The registration has not collected share 1's consent yet")

    const consentedTx = makeSharedProRegTx({ joinSigs: ['11'.repeat(65), '22'.repeat(65)] })
    const initialHex = consentedTx.hex()
    const ownerAddress = TEST_OWNER.getAddress()
    const fundAddress = TEST_FUNDING_KEY.getAddress()
    const ownerKey: SigningKeyDto = { kind: 'derived', address: ownerAddress, path: "m/44'/5'/0'/2/0", role: 'owner' }
    const fundKey: SigningKeyDto = { kind: 'derived', address: fundAddress, path: "m/44'/5'/0'/0/0", role: 'wallet' }
    const utxos: ListedUtxo[] = [
      makeUtxo({ txid: TEST_TXID_0, vout: 0, satoshis: 40_000_000_000n, address: fundAddress }),
      makeUtxo({ txid: TEST_TXID_2, vout: 0, satoshis: 60_000_000_000n, address: ownerAddress }),
    ]

    vi.spyOn(API, 'getSigningKeys').mockResolvedValue([ownerKey, fundKey])
    vi.spyOn(API, 'getUtxos').mockResolvedValue(utxos)
    vi.spyOn(API, 'getAddresses').mockResolvedValue({ receiving: [], change: [] })
    vi.spyOn(API, 'getImportedMasternodeKeys').mockResolvedValue([])
    const signInputSpy = vi.spyOn(API, 'signTransactionInput')
      .mockResolvedValueOnce('signed-step-0')
      .mockResolvedValueOnce('signed-step-2')

    const result = await signSharedFundingUniversal('wallet-1', initialHex, 'mainnet', 'secret')
    expect(signInputSpy).toHaveBeenNthCalledWith(1, 'wallet-1', initialHex, 0, fundKey, 'secret')
    expect(signInputSpy).toHaveBeenNthCalledWith(2, 'wallet-1', 'signed-step-0', 2, ownerKey, 'secret')
    expect(result.signedInputs).toEqual([0, 2])
    expect(result.signedHex).toBe('signed-step-2')
  })
})
