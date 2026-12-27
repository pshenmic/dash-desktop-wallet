import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

const electron = vi.hoisted(() => ({fork: vi.fn()}))

vi.mock('electron', () => ({utilityProcess: {fork: electron.fork}}))
vi.mock('../../src/main/src/logTransport', () => ({logChildOutput: vi.fn()}))

import {GovernanceVote as SDKGovernanceVote, Input, OutPoint, Output, Script, Transaction, VoteOutcome, VoteSignal} from 'dash-core-sdk'
import {Preferences} from '../../src/main/src/preferences'
import {WalletSyncService} from '../../src/main/src/services/core/WalletSyncService'
import type {DashscanClient} from '../../src/main/src/services/core/DashscanClient'

const TXID = 'ab'.repeat(32)
const PARENT = 'cd'.repeat(32)
const ADDRESS = 'yLQkj9a5TNjotA96dLkkEuc67JzLvi9DbJ'

const tx = (): Transaction => {
  const value = new Transaction()
  value.addInput(new Input(TXID, 0, new Script(), 0xffffffff))
  value.addOutput(Output.createP2PKH(100_000n, ADDRESS))
  return value
}

function fakeClient(): Record<string, ReturnType<typeof vi.fn>> {
  return {
    broadcast: vi.fn().mockResolvedValue(TXID),
    waitForInstantLock: vi.fn().mockResolvedValue('beef'),
    transaction: vi.fn().mockResolvedValue(null),
    addressesUtxo: vi.fn().mockResolvedValue([]),
    masternodes: vi.fn().mockResolvedValue([{
      proTxHash: TXID, address: '10.0.0.1:19999', status: 'ENABLED', type: 'Evo',
      platformHTTPPort: 443, platformNodeId: 'node', shares: [],
    }]),
    deployments: vi.fn().mockResolvedValue([{id: 'v24', active: true, status: 'active'}]),
    relayVote: vi.fn().mockResolvedValue(undefined),
  }
}

describe('rpc mode over Dashscan', () => {
  let service: WalletSyncService
  let client: ReturnType<typeof fakeClient>
  let transactionDAO: Record<string, ReturnType<typeof vi.fn>>
  let paymentRequestDAO: Record<string, ReturnType<typeof vi.fn>>
  let walletDAO: Record<string, ReturnType<typeof vi.fn>>

  beforeEach(() => {
    electron.fork.mockReset()
    client = fakeClient()
    transactionDAO = {
      markInstantLocked: vi.fn().mockResolvedValue(undefined),
      setUtxoLocked: vi.fn().mockResolvedValue(undefined),
      getPendingTxs: vi.fn().mockResolvedValue([]),
      recordPendingTx: vi.fn().mockResolvedValue(undefined),
    }
    paymentRequestDAO = {getLockIncomingAddresses: vi.fn().mockResolvedValue(new Set())}
    walletDAO = {
      getSelectedWallet: vi.fn().mockResolvedValue({walletId: 'w1', network: 'testnet'}),
      getWalletById: vi.fn().mockResolvedValue({walletId: 'w1', network: 'testnet'}),
    }
    service = new WalletSyncService(
      walletDAO as never,
      {getAddressesByWalletId: vi.fn().mockResolvedValue({receiving: [], change: [], dashPay: []})} as never,
      transactionDAO as never,
      Preferences.default(),
      paymentRequestDAO as never,
      () => client as unknown as DashscanClient,
    )
  })

  afterEach(async () => {
    await service.shutdown()
    vi.restoreAllMocks()
  })

  it('broadcasts over the API and reports the indexer as the delivery', async () => {
    vi.spyOn(service as unknown as {recordOptimisticSpend: (hex: string) => Promise<void>}, 'recordOptimisticSpend')
      .mockResolvedValue(undefined)

    const result = await service.broadcastTransaction(tx().hex())

    expect(client.broadcast).toHaveBeenCalledWith(tx().hex())
    expect(result).toMatchObject({txid: TXID, peersDelivered: ['dashscan']})
    expect(electron.fork).not.toHaveBeenCalled()
  })

  // The local SSE route has no getislocks catch-up, so it is opened before the
  // broadcast; the later waiter joins that stream.
  it('opens the lock stream before broadcasting', async () => {
    const order: string[] = []
    client.waitForInstantLock.mockImplementation(async () => {
      order.push('watch')
      return null
    })
    client.broadcast.mockImplementation(async () => {
      order.push('broadcast')
      return TXID
    })
    vi.spyOn(service as unknown as {recordOptimisticSpend: (hex: string) => Promise<void>}, 'recordOptimisticSpend')
      .mockResolvedValue(undefined)

    await service.broadcastTransaction(tx().hex())

    expect(order).toEqual(['watch', 'broadcast'])
  })

  it('takes the islock from the API and caches it', async () => {
    await expect(service.waitForInstantLock(TXID, 5_000)).resolves.toBe('beef')

    expect(client.waitForInstantLock).toHaveBeenCalledWith(TXID, 5_000, true)
    expect(service.hasInstantLock(TXID)).toBe(true)
    await vi.waitFor(() => expect(transactionDAO.markInstantLocked).toHaveBeenCalledWith(TXID))
  })

  it('maps a signed vote onto the API body', async () => {
    const signature = 'ef'.repeat(65)
    const vote = new SDKGovernanceVote(
      new OutPoint(TXID, 3), PARENT, VoteOutcome.YES, VoteSignal.FUNDING, 1_700_000_000, signature)

    await expect(service.relayVote(vote.bytes())).resolves.toEqual({peers: 1, accepted: 1})
    expect(client.relayVote).toHaveBeenCalledWith(PARENT, {
      collateralTxId: TXID,
      collateralIndex: 3,
      outcome: 'yes',
      time: 1_700_000_000,
      signature: Buffer.from(signature, 'hex').toString('base64'),
    })
  })

  it('publishes the masternode list and evonode urls from the API', async () => {
    const listed = vi.fn()
    const urls = vi.fn()
    service.onListedMasternodes = listed
    service.onEvonodeDapiUrls = urls

    await service.startLockListen('testnet', 'w1')

    await vi.waitFor(() => expect(listed).toHaveBeenCalledWith('testnet'))
    expect(service.getListedMasternodes('testnet')).toMatchObject({
      v24Active: true,
      proTxHashes: new Set([TXID]),
    })
    expect(urls).toHaveBeenCalledWith('testnet', ['https://10.0.0.1:443'])
    expect(electron.fork).not.toHaveBeenCalled()
  })

  it('locks new coins a payment request has to reserve', async () => {
    paymentRequestDAO.getLockIncomingAddresses.mockResolvedValue(new Set([ADDRESS]))
    client.addressesUtxo.mockResolvedValue([
      {prevTxHash: TXID, vOutIndex: 2, address: ADDRESS, blockHeight: null, confirmations: null},
    ])
    await service.startLockListen('testnet', 'w1')

    await vi.waitFor(() =>
      expect(transactionDAO.setUtxoLocked).toHaveBeenCalledWith('w1', TXID, 2, true))
  })

  it('does not start the p2p sync in rpc mode', async () => {
    await service.startSync('w1')

    expect(electron.fork).not.toHaveBeenCalled()
  })

  it('never starts the p2p transport from peer settings', async () => {
    await expect(service.probePeer('testnet', '10.0.0.1:19999')).resolves.toMatchObject({ok: false})
    await service.reloadPeerPreferences()
    await service.reloadBannedPeers()

    expect(electron.fork).not.toHaveBeenCalled()
  })
})
