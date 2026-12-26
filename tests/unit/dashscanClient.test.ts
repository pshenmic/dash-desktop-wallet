import {beforeEach, describe, expect, it, vi} from 'vitest'
import {Input, Output, Script, Transaction} from 'dash-core-sdk'

const netFetch = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({net: {fetch: netFetch}}))

import {DashscanClient} from '../../src/main/src/services/core/DashscanClient'

const TXID = 'ab'.repeat(32)
const ADDRESS = 'yLQkj9a5TNjotA96dLkkEuc67JzLvi9DbJ'

const json = (body: unknown, status = 200): Response => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
} as Response)

const sse = (...chunks: string[]): Response => {
  const encoder = new TextEncoder()
  return {
    ok: true,
    status: 200,
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        controller.close()
      },
    }),
  } as unknown as Response
}

const tx = (): Transaction => {
  const value = new Transaction()
  value.addInput(new Input(TXID, 0, new Script(), 0xffffffff))
  value.addOutput(Output.createP2PKH(100_000n, ADDRESS))
  return value
}

describe('DashscanClient', () => {
  beforeEach(() => netFetch.mockReset())

  it('broadcasts a signed transaction', async () => {
    netFetch.mockResolvedValue(json({txid: TXID}))

    await expect(new DashscanClient('testnet').broadcast('00')).resolves.toBe(TXID)
    expect(String(netFetch.mock.calls[0][0])).toContain('/transaction/broadcast')
  })

  it('treats an already-known transaction as delivered', async () => {
    netFetch.mockResolvedValue(json({error: 'txn-already-in-mempool'}, 400))

    await expect(new DashscanClient('testnet').broadcast(tx().hex())).resolves.toBe(tx().hash())
  })

  it('answers an unknown transaction with null', async () => {
    netFetch.mockResolvedValue(json({error: 'Transaction not found'}, 404))

    await expect(new DashscanClient('testnet').transaction(TXID)).resolves.toBeNull()
  })

  it('reads an islock event from the sse stream', async () => {
    netFetch
      .mockResolvedValueOnce(json({error: 'Transaction not found'}, 404))
      .mockResolvedValueOnce(sse(`event: islock\ndata: {"tid":"${TXID}","instantLock":"beef"}\n\n`))

    await expect(new DashscanClient('testnet').waitForInstantLock(TXID, 60_000)).resolves.toBe('beef')
    expect(String(netFetch.mock.calls[1][0])).toContain(`/events/isdLock/${TXID}`)
  })

  // The pre-broadcast open cannot find the tx in the index yet.
  it('opens the stream without a lookup when asked', async () => {
    netFetch.mockResolvedValue(sse(`event: islock\ndata: {"instantLock":"beef"}\n\n`))

    await expect(new DashscanClient('testnet').waitForInstantLock(TXID, 60_000, false))
      .resolves.toBe('beef')
    expect(String(netFetch.mock.calls[0][0])).toContain(`/events/isdLock/${TXID}`)
  })

  it('reads the whole masternode list and deployments', async () => {
    netFetch
      .mockResolvedValueOnce(json({resultSet: [{proTxHash: TXID}]}))
      .mockResolvedValueOnce(json({deployments: [{id: 'v24', active: true}]}))

    const client = new DashscanClient('testnet')
    await expect(client.masternodes()).resolves.toEqual([{proTxHash: TXID}])
    await expect(client.deployments()).resolves.toEqual([{id: 'v24', active: true}])
  })

  it('relays a signed vote', async () => {
    netFetch.mockResolvedValue(json({result: 'Vote relayed'}))

    await new DashscanClient('testnet').relayVote('cd'.repeat(32), {
      collateralTxId: TXID, collateralIndex: 1, outcome: 'yes', time: 1, signature: 'AQ==',
    })

    const [url, init] = netFetch.mock.calls[0]
    expect(String(url)).toContain(`/governance/proposal/${'cd'.repeat(32)}/vote`)
    expect(init.method).toBe('POST')
  })
})
