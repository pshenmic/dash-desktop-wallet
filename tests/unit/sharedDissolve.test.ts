import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ExtraPayload,
  Input,
  Output,
  PrivateKey,
  Script,
  Transaction,
  TransactionType,
} from 'dash-core-sdk'
import { API } from '@renderer/api'
import type { MasternodeDto, MasternodeUpdateResult } from '@renderer/api/types'
import { NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTERING_MASTERNODE_STATUS } from '@renderer/constants/masternodes'
import {
  COMPACT_SIGNATURE_HEX_LENGTH,
  DISSOLVE_SHARED_COPY,
} from '@renderer/constants/sharedDissolve'
import { SharedDissolveMode } from '@renderer/enums/Masternodes'
import type {
  SharedDissolveApiContract,
  SharedDissolveConsentResultDto,
  SharedDissolvePreviewDto,
} from '@renderer/types/SharedDissolve'
import {
  canDissolveSharedNode,
  decodeSharedDissolveTransaction,
  dissolveSharedNodeDisabledReason,
  formatDissolveSignaturesForCopy,
  isFilledCompactSignature,
  isPlausibleDissolveTxHex,
  signableShareActors,
  validateDecodedDissolveTx,
} from '@renderer/utils/sharedDissolve'
import {
  dissolveSharedMasternode,
  hasCooperativeDissolveBackend,
  hasUnilateralDissolveBackend,
  previewSharedMasternodeDissolve,
  signSharedMasternodeDissolve,
} from '@renderer/utils/sharedDissolveApi'

const PRO_TX_HASH = '58842219'.repeat(8)
const COLLATERAL_TXID = 'aa'.repeat(32)
const KEY_1 = PrivateKey.fromBytes(new Uint8Array(32).fill(11), 'testnet', true)
const KEY_2 = PrivateKey.fromBytes(new Uint8Array(32).fill(22), 'testnet', true)
const ADDR_1 = KEY_1.getAddress()
const ADDR_2 = KEY_2.getAddress()
const EMPTY_SIG = '00'.repeat(65)
const FILLED_SIG = '1b' + 'cd'.repeat(64)

function makeSharedNode(overrides: Partial<MasternodeDto> = {}): MasternodeDto {
  return {
    proTxHash: PRO_TX_HASH,
    type: 'Regular',
    status: 'ENABLED',
    posePenaltyScore: 0,
    collateralTxid: COLLATERAL_TXID,
    collateralVout: 0,
    collateralAddress: null,
    serviceAddress: '198.51.100.10:19999',
    payeeAddress: null,
    ownerAddress: null,
    votingAddress: ADDR_1,
    operatorPublicKey: 'ab'.repeat(48),
    ownerKeyIndex: null,
    votingKeyIndex: 0,
    operatorKeyIndex: 0,
    importedRoles: [],
    importedSigningRoles: [],
    platformNodeId: null,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: 1000,
    lastPaidTime: 1700000000,
    registeredHeight: 900,
    isShared: true,
    shares: [
      { ownerAddress: ADDR_1, amountDuffs: 600_00000000n, keyIndex: 0, imported: false, canSign: true },
      { ownerAddress: ADDR_2, amountDuffs: 400_00000000n, keyIndex: null, imported: false, canSign: false },
    ],
    ...overrides,
  }
}

function buildProDisTx({
  proTxHash = PRO_TX_HASH,
  collateralTxid = COLLATERAL_TXID,
  collateralVout = 0,
  actorIndex = 0,
  sigs = [EMPTY_SIG],
}: {
  proTxHash?: string
  collateralTxid?: string
  collateralVout?: number
  actorIndex?: number
  sigs?: string[]
} = {}): Transaction {
  const payload = new ExtraPayload.ProDisTx(1, proTxHash, actorIndex, sigs)
  return new Transaction(
    [new Input(collateralTxid, collateralVout, new Script(), 0xffffffff)],
    [
      Output.createP2PKH(600_00000000n, ADDR_1),
      Output.createP2PKH(399_99900000n, ADDR_2),
    ],
    0,
    3,
    TransactionType.TRANSACTION_PROVIDER_DISSOLVE,
    payload,
  )
}

function clearMockedApiHandlers(): void {
  const record = API as unknown as Partial<SharedDissolveApiContract>
  delete record.previewDissolveSharedMasternode
  delete record.dissolveSharedMasternode
  delete record.signSharedMasternodeDissolve
}

afterEach(() => {
  clearMockedApiHandlers()
})

describe('shared masternode dissolve eligibility', () => {
  it('detects signable actors across derived, imported, and wallet address shares', () => {
    const node = makeSharedNode({
      shares: [
        { ownerAddress: ADDR_1, amountDuffs: 250_00000000n, keyIndex: 0, imported: false, canSign: true },
        { ownerAddress: ADDR_2, amountDuffs: 250_00000000n, keyIndex: null, imported: true, canSign: true },
        { ownerAddress: 'yWatchOnlyAddress', amountDuffs: 250_00000000n, keyIndex: null, imported: true, canSign: false },
        { ownerAddress: 'yWalletChainAddress', amountDuffs: 250_00000000n, keyIndex: null, imported: false, canSign: false },
      ],
    })
    const walletAddresses = new Set(['yWalletChainAddress'])

    expect(signableShareActors(node, walletAddresses)).toEqual([
      { actorIndex: 0, ownerAddress: ADDR_1, amountDuffs: 250_00000000n, ratio: 0.25, origin: 'wallet' },
      { actorIndex: 1, ownerAddress: ADDR_2, amountDuffs: 250_00000000n, ratio: 0.25, origin: 'imported' },
      { actorIndex: 3, ownerAddress: 'yWalletChainAddress', amountDuffs: 250_00000000n, ratio: 0.25, origin: 'wallet' },
    ])
    expect(canDissolveSharedNode(node, walletAddresses)).toBe(true)
    expect(dissolveSharedNodeDisabledReason(node, walletAddresses)).toBeUndefined()
  })

  it('disables dissolve for solo, registering, unindexed, or watch-only shared nodes', () => {
    const solo = makeSharedNode({ isShared: false, shares: null })
    expect(canDissolveSharedNode(solo)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(solo)).toBeUndefined()

    const registering = makeSharedNode({ status: REGISTERING_MASTERNODE_STATUS })
    expect(canDissolveSharedNode(registering)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(registering)).toBe(NODE_DETAIL_COPY.pendingRegistrationSecondary)

    const pendingShares = makeSharedNode({ shares: null })
    expect(canDissolveSharedNode(pendingShares)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(pendingShares)).toBe(DISSOLVE_SHARED_COPY.sharesPendingReason)

    const watchOnly = makeSharedNode({
      shares: [
        { ownerAddress: ADDR_1, amountDuffs: 1000_00000000n, keyIndex: null, imported: true, canSign: false },
      ],
    })
    expect(canDissolveSharedNode(watchOnly)).toBe(false)
    expect(dissolveSharedNodeDisabledReason(watchOnly)).toBe(DISSOLVE_SHARED_COPY.shareOwnerKeyRequired)
  })
})

describe('ProDisTx decoding and validation', () => {
  it('validates signature slot hex helpers', () => {
    expect(isFilledCompactSignature(EMPTY_SIG)).toBe(false)
    expect(isFilledCompactSignature(FILLED_SIG)).toBe(true)
    expect(FILLED_SIG).toHaveLength(COMPACT_SIGNATURE_HEX_LENGTH)
    expect(isFilledCompactSignature('zz'.repeat(65))).toBe(false)
    expect(isPlausibleDissolveTxHex('0102')).toBe(false)
    expect(isPlausibleDissolveTxHex('ab'.repeat(40))).toBe(true)
  })

  it('decodes a unilateral ProDisTx with exact dissolveSignHash and refund outputs', () => {
    const node = makeSharedNode()
    const tx = buildProDisTx({ actorIndex: 0, sigs: [EMPTY_SIG] })
    const decoded = decodeSharedDissolveTransaction(tx.hex(), 'testnet', node)

    expect(decoded.version).toBe(1)
    expect(decoded.proTxHash).toBe(PRO_TX_HASH)
    expect(decoded.actorIndex).toBe(0)
    expect(decoded.sigCount).toBe(1)
    expect(decoded.signedSigCount).toBe(0)
    expect(decoded.inferredMode).toBe(SharedDissolveMode.Unilateral)
    expect(decoded.dissolveSignHash).toBe(tx.dissolveSignHash())
    expect(decoded.matchesNodeProTxHash).toBe(true)
    expect(decoded.spendsNodeCollateral).toBe(true)
    expect(decoded.totalOutputDuffs).toBe(999_99900000n)
    expect(decoded.outputs.map(output => output.address)).toEqual([ADDR_1, ADDR_2])
    expect(validateDecodedDissolveTx(decoded, node)).toBeNull()
  })

  it('decodes a cooperative ProDisTx with partial compact signatures', () => {
    const node = makeSharedNode()
    const tx = buildProDisTx({ actorIndex: 1, sigs: [FILLED_SIG, EMPTY_SIG] })
    const decoded = decodeSharedDissolveTransaction(`0x${tx.hex()}`, 'testnet', node)

    expect(decoded.inferredMode).toBe(SharedDissolveMode.Cooperative)
    expect(decoded.sigCount).toBe(2)
    expect(decoded.signedSigCount).toBe(1)
    expect(decoded.actorIndex).toBe(1)
    expect(validateDecodedDissolveTx(decoded, node)).toBeNull()
  })

  it('rejects non-ProDisTx payloads and mismatched node fields', () => {
    const node = makeSharedNode()
    const normalTx = new Transaction(
      [new Input(COLLATERAL_TXID, 0, new Script(), 0xffffffff)],
      [Output.createP2PKH(50_000000n, ADDR_1)],
      0,
      2,
      TransactionType.TRANSACTION_NORMAL,
    )

    expect(() => decodeSharedDissolveTransaction('not-hex', 'testnet', node)).toThrow(DISSOLVE_SHARED_COPY.invalidHexError)
    expect(() => decodeSharedDissolveTransaction(normalTx.hex(), 'testnet', node)).toThrow(DISSOLVE_SHARED_COPY.notDissolveTxError)

    const wrongHash = decodeSharedDissolveTransaction(
      buildProDisTx({ proTxHash: '11'.repeat(32) }).hex(),
      'testnet',
      node,
    )
    expect(validateDecodedDissolveTx(wrongHash, node)).toBe(DISSOLVE_SHARED_COPY.proTxHashMismatchError)

    const wrongCollateral = decodeSharedDissolveTransaction(
      buildProDisTx({ collateralTxid: 'bb'.repeat(32) }).hex(),
      'testnet',
      node,
    )
    expect(validateDecodedDissolveTx(wrongCollateral, node)).toBe(DISSOLVE_SHARED_COPY.collateralMismatchError)

    const zeroSigs = decodeSharedDissolveTransaction(
      buildProDisTx({ sigs: [] }).hex(),
      'testnet',
      node,
    )
    expect(validateDecodedDissolveTx(zeroSigs, node)).toBe(DISSOLVE_SHARED_COPY.emptySignaturesError)

    const outOfRangeActor = decodeSharedDissolveTransaction(
      buildProDisTx({ actorIndex: 5 }).hex(),
      'testnet',
      node,
    )
    expect(validateDecodedDissolveTx(outOfRangeActor, node)).toBe(DISSOLVE_SHARED_COPY.actorIndexOutOfRangeError)
  })

  it('formats single and multiple compact signatures for copy', () => {
    expect(formatDissolveSignaturesForCopy([{ shareIndex: 0, signature: FILLED_SIG }])).toBe(FILLED_SIG)
    expect(formatDissolveSignaturesForCopy([
      { shareIndex: 0, signature: FILLED_SIG },
      { shareIndex: 1, signature: EMPTY_SIG },
    ])).toBe(`0: ${FILLED_SIG}\n1: ${EMPTY_SIG}`)
  })
})

describe('sharedDissolveApi adapter', () => {
  it('fails gracefully when backend IPC handlers are not yet wired', async () => {
    expect(hasUnilateralDissolveBackend()).toBe(false)
    expect(hasCooperativeDissolveBackend()).toBe(false)
    await expect(previewSharedMasternodeDissolve('w1', PRO_TX_HASH, 0)).resolves.toBeNull()
    await expect(dissolveSharedMasternode('w1', PRO_TX_HASH, 0, 'pw')).rejects.toThrow(
      DISSOLVE_SHARED_COPY.backendUnavailableUnilateralError,
    )
    await expect(signSharedMasternodeDissolve('w1', 'ab'.repeat(40), 'pw')).rejects.toThrow(
      DISSOLVE_SHARED_COPY.backendUnavailableCooperativeError,
    )
  })

  it('delegates directly once backend IPC handlers are attached to API', async () => {
    const previewMock: SharedDissolvePreviewDto = {
      proTxHash: PRO_TX_HASH,
      actorIndex: 0,
      mode: SharedDissolveMode.Unilateral,
      dissolveSignHash: 'cc'.repeat(32),
      collateralOutpoint: `${COLLATERAL_TXID}:0`,
      earlyPeriodBlocks: 1000,
      blocksRemainingInEarlyPeriod: 200,
      earlyPenaltyDuffs: 10_00000000n,
      feeDuffs: 500n,
      outputs: [],
      unsignedHex: 'dd'.repeat(60),
    }
    const updateMock: MasternodeUpdateResult = { txid: 'ee'.repeat(32), fee: 500n, peersAcked: 3 }
    const consentMock: SharedDissolveConsentResultDto = {
      proTxHash: PRO_TX_HASH,
      dissolveSignHash: 'cc'.repeat(32),
      signatures: [{ shareIndex: 0, signature: FILLED_SIG }],
    }

    const record = API as unknown as Partial<SharedDissolveApiContract>
    record.previewDissolveSharedMasternode = vi.fn().mockResolvedValue(previewMock)
    record.dissolveSharedMasternode = vi.fn().mockResolvedValue(updateMock)
    record.signSharedMasternodeDissolve = vi.fn().mockResolvedValue(consentMock)

    expect(hasUnilateralDissolveBackend()).toBe(true)
    expect(hasCooperativeDissolveBackend()).toBe(true)
    await expect(previewSharedMasternodeDissolve('w1', PRO_TX_HASH, 0)).resolves.toEqual(previewMock)
    await expect(dissolveSharedMasternode('w1', PRO_TX_HASH, 0, 'pw')).resolves.toEqual(updateMock)
    await expect(signSharedMasternodeDissolve('w1', 'ab'.repeat(40), 'pw')).resolves.toEqual(consentMock)
  })
})
