import {net} from 'electron'
import {Transaction} from 'dash-core-sdk'
import {
  DASHSCAN_ADDRESS_CHUNK,
  DASHSCAN_BASE_URLS,
  DASHSCAN_LOOKUP_TIMEOUT_MS,
  DASHSCAN_REQUEST_TIMEOUT_MS,
  DASHSCAN_RETRY_DELAYS_MS,
  DASHSCAN_SSE_WAIT_MS,
} from '../../constants/dashscan'
import {JsonRequest, JsonRequestError} from '../../types/JsonRequest'
import {Network} from '../../types/Network'
import {
  DashscanBroadcastResponse,
  DashscanDeployment,
  DashscanDeployments,
  DashscanMasternode,
  DashscanPage,
  DashscanTransaction,
  DashscanUTXO,
  DashscanVoteBody,
  DashscanVoteResponse,
} from '../../types/Dashscan'
import {requestJson} from '../../utils/requestJson'

// The rpc-mode transport for what the p2p pools used to carry: broadcast, the
// lock on a just-sent tx, and our governance votes.
export class DashscanClient {
  private readonly read: JsonRequest
  private readonly write: JsonRequest
  private readonly lookup: JsonRequest

  constructor(network: Network) {
    const baseUrl = DASHSCAN_BASE_URLS[network]
    this.read = {
      baseUrl,
      source: 'Dashscan',
      timeoutMs: DASHSCAN_REQUEST_TIMEOUT_MS,
      retryDelaysMs: DASHSCAN_RETRY_DELAYS_MS,
    }
    this.write = {...this.read, retryDelaysMs: []}
    this.lookup = {...this.read, timeoutMs: DASHSCAN_LOOKUP_TIMEOUT_MS, retryDelaysMs: []}
  }

  broadcast = async (txHex: string): Promise<string> => {
    try {
      const {txid} = await requestJson<DashscanBroadcastResponse>(this.write, '/transaction/broadcast', {hex: txHex})
      return txid
    } catch (err) {
      // A re-push of a tx the node already holds is delivered, not rejected.
      const message = err instanceof Error ? err.message : ''
      if ((err as JsonRequestError).status === 400 && /txn-already|already in (the )?(mempool|block ?chain)/i.test(message)) {
        return Transaction.fromHex(txHex).hash()
      }
      throw err
    }
  }

  transaction = async (txid: string): Promise<DashscanTransaction | null> => {
    try {
      return await requestJson<DashscanTransaction>(this.read, `/transaction/${txid}`)
    } catch (err) {
      if ((err as JsonRequestError).status === 404) return null
      throw err
    }
  }

  addressesUtxo = async (addresses: string[]): Promise<DashscanUTXO[]> => {
    const chunks: string[][] = []
    for (let i = 0; i < addresses.length; i += DASHSCAN_ADDRESS_CHUNK) {
      chunks.push(addresses.slice(i, i + DASHSCAN_ADDRESS_CHUNK))
    }
    const pages = await Promise.all(chunks.map(chunk =>
      requestJson<DashscanUTXO[]>(this.read, `/addresses/utxo?addresses=${chunk.join(',')}`)))
    return pages.flat()
  }

  // No page/limit: the endpoint answers the whole list, which is what
  // listedMasternodes needs.
  masternodes = async (): Promise<DashscanMasternode[]> =>
    (await requestJson<DashscanPage<DashscanMasternode>>(this.read, '/masternodes')).resultSet

  deployments = async (): Promise<DashscanDeployment[]> =>
    (await requestJson<DashscanDeployments>(this.read, '/chain/deployments')).deployments

  relayVote = async (proposalHash: string, body: DashscanVoteBody): Promise<void> => {
    const {result} = await requestJson<DashscanVoteResponse>(
      this.write, `/governance/proposal/${proposalHash}/vote`, body)
    if (result == null) throw new Error('Dashscan did not relay the vote')
  }

  // The SSE route has no getislocks catch-up and keeps the stream open, so the
  // client bounds it and reads the index around it. `checkFirst` is false only
  // when opening ahead of a broadcast.
  waitForInstantLock = async (txid: string, timeoutMs: number, checkFirst = true): Promise<string | null> => {
    try {
      if (checkFirst) {
        const known = await requestJson<DashscanTransaction>(this.lookup, `/transaction/${txid}`)
          .catch(() => null)
        if (known?.instantLock != null) return known.instantLock
      }
      const response = await net.fetch(`${this.read.baseUrl}/events/isdLock/${txid}`, {
        signal: AbortSignal.timeout(Math.min(timeoutMs, DASHSCAN_SSE_WAIT_MS)),
      })
      if (response.ok && response.body != null) {
        const lock = await readInstantLock(response.body)
        if (lock != null) return lock
      }
    } catch {
      // Fall through to the index: a closed stream is not an answer.
    }
    const late = await requestJson<DashscanTransaction>(this.lookup, `/transaction/${txid}`)
      .catch(() => null)
    return late?.instantLock ?? null
  }
}

async function readInstantLock(body: ReadableStream<Uint8Array>): Promise<string | null> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) return null
      buffer += decoder.decode(value, {stream: true})

      let end: number
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        const name = /^event:\s*(.+)$/m.exec(event)?.[1]
        const data = /^data:\s*(.+)$/m.exec(event)?.[1]
        if (name === 'timeout') return null
        if (name !== 'islock' || data == null) continue
        try {
          const lock = (JSON.parse(data) as {instantLock?: unknown}).instantLock
          if (typeof lock === 'string') return lock
        } catch {
          // A malformed event is not a lock; keep reading.
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}
