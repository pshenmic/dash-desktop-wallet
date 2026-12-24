import {Logger, configureLogger} from '../src/utils/logger'
import {SyncService} from './sync/SyncService'
import {P2PCommand, P2PEvent} from './types/messages'

// The parent re-logs this process's stdout, so every line carries its level.
configureLogger({levelPrefix: true})

const log = new Logger('p2p')

process.title = 'dash-p2p'

// Without these the parent sees only `exit code=1` with no cause. Logged (for
// the parent's stderr tail) *and* forwarded as an `error` event, so the cause
// is recorded even when no one is watching the terminal.
function reportFatal(label: string, value: unknown): void {
  const detail = value instanceof Error ? (value.stack ?? value.message) : String(value)
  log.error(`${label}:`, value)
  try {
    process.parentPort.postMessage({type: 'error', message: `${label}: ${detail}`})
  } catch {
    // parentPort may already be torn down during shutdown — the log.error above still lands.
  }
}
process.on('uncaughtException', (err) => {
  reportFatal('uncaughtException', err)
})
process.on('unhandledRejection', (reason) => {
  reportFatal('unhandledRejection', reason)
})

// Pure IPC adapter — every concern lives in SyncService and below. Keep logic
// out of this file.

declare const process: NodeJS.Process & {
  parentPort: {
    on: (event: 'message', listener: (msg: { data: P2PCommand }) => void) => void
    postMessage: (msg: P2PEvent) => void
  }
}

const sync = new SyncService({
  status: status => process.parentPort.postMessage({type: 'status', status}),
  blockApplied: block => process.parentPort.postMessage({type: 'blockApplied', block}),
  cursorAdvanced: (walletId, height) =>
    process.parentPort.postMessage({type: 'cursorAdvanced', walletId, height}),
  cursorReset: (walletId, height) =>
    process.parentPort.postMessage({type: 'cursorReset', walletId, height}),
  chainRewound: (walletId, height) =>
    process.parentPort.postMessage({type: 'chainRewound', walletId, height}),
  incomingTx: (walletId, tx) =>
    process.parentPort.postMessage({type: 'incomingTx', walletId, tx}),
  gapExhausted: gap => process.parentPort.postMessage({type: 'gapExhausted', gap}),
  error: message => process.parentPort.postMessage({type: 'error', message}),
  broadcastResult: (requestId, ok, result, errorMessage) =>
    process.parentPort.postMessage({type: 'broadcastResult', requestId, ok, result, errorMessage}),
  txInstantLocked: (txid, islockHex) =>
    process.parentPort.postMessage({type: 'txInstantLocked', txid, islockHex}),
  chainLocked: (network, height) =>
    process.parentPort.postMessage({type: 'chainLocked', network, height}),
  evonodeDapiUrls: (network, dapiUrls) =>
    process.parentPort.postMessage({type: 'evonodeDapiUrls', network, dapiUrls}),
  platformQuorums: (network, keys) =>
    process.parentPort.postMessage({type: 'platformQuorums', network, keys}),
  masternodeList: (network, masternodes) =>
    process.parentPort.postMessage({type: 'masternodeList', network, masternodes}),
  listedMasternodes: (network, proTxHashes, askedAt, v24Active) =>
    process.parentPort.postMessage({type: 'listedMasternodes', network, proTxHashes, askedAt, v24Active}),
  proposals: (network, proposals) =>
    process.parentPort.postMessage({type: 'proposals', network, proposals}),
  proposalVotes: (network, proposalHash, votes) =>
    process.parentPort.postMessage({type: 'proposalVotes', network, proposalHash, votes}),
  voteRelayed: (requestId, peers, accepted, errorMessage) =>
    process.parentPort.postMessage({type: 'voteRelayed', requestId, peers, accepted, errorMessage}),
  rescanProgress: (walletId, active, fromHeight, currentHeight, targetHeight, startedAt) =>
    process.parentPort.postMessage({type: 'rescanProgress', walletId, active, fromHeight, currentHeight, targetHeight, startedAt}),
  govObjRelayed: (requestId, peers, accepted, errorMessage) =>
    process.parentPort.postMessage({type: 'govObjRelayed', requestId, peers, accepted, errorMessage}),
  coinJoinStatus: status =>
    process.parentPort.postMessage({type: 'coinJoinStatus', status}),
  coinJoinSignRequest: request =>
    process.parentPort.postMessage({type: 'coinJoinSignRequest', request}),
  coinJoinComplete: (walletId, sessionId, message) =>
    process.parentPort.postMessage({type: 'coinJoinComplete', walletId, sessionId, message}),
})

process.parentPort.on('message', ({data}) => {
  switch (data.type) {
    case 'start':
      sync.start(data).catch(err => {
        const message = err instanceof Error ? err.message : String(err)
        process.parentPort.postMessage({type: 'error', message})
      })
      return
    case 'listen':
      sync.listen(data).catch(err => {
        const message = err instanceof Error ? err.message : String(err)
        process.parentPort.postMessage({type: 'error', message})
      })
      return
    case 'stop':
      sync.stop().catch(err => {
        const message = err instanceof Error ? err.message : String(err)
        process.parentPort.postMessage({type: 'error', message})
      })
      return
    case 'addWatchAddresses':
      sync.addWatchAddresses(data)
      return
    case 'watchProviders':
      sync.watchProviders(data)
      return
    case 'broadcast':
      sync.broadcast(data)
      return
    case 'watchTxs':
      sync.watchTxs(data)
      return
    case 'reseedUtxos':
      sync.reseedUtxos(data)
      return
    case 'setLogLevel':
      configureLogger({level: data.level})
      return
    case 'banPeers':
      sync.setBannedPeers(data.banned)
      return
    case 'getConnectedPeers':
      process.parentPort.postMessage({type: 'peers', requestId: data.requestId, peers: sync.getConnectedPeers()})
      return
    case 'getDetailedPeers':
      process.parentPort.postMessage({type: 'detailedPeers', requestId: data.requestId, peers: sync.getDetailedPeers()})
      return
    case 'rotatePeers':
      process.parentPort.postMessage({type: 'rotatePeersResult', requestId: data.requestId, droppedCount: sync.rotatePeers()})
      return
    case 'rescanFromHeight':
      sync.rescanFromHeight(data)
      return
    case 'cancelRescan':
      sync.cancelRescan(data)
      return
    case 'refreshMasternodes':
      sync.refreshMasternodes()
      return
    case 'syncProposals':
      sync.syncProposals()
      return
    case 'syncProposalVotes':
      sync.syncProposalVotes(data.proposalHash)
      return
    case 'relayVote':
      sync.relayVote(data)
      return
    case 'relayGovObj':
      sync.relayGovObj(data)
      return
    case 'coinJoinStart':
      sync.startCoinJoin(data)
      return
    case 'coinJoinStop':
      sync.stopCoinJoin(data)
      return
    case 'coinJoinSignedInputs':
      sync.submitCoinJoinSignedInputs(data)
      return
    case 'probePeer':
      sync.probePeer(data.peer, data.network).then(result =>
        process.parentPort.postMessage({type: 'peerProbe', requestId: data.requestId, result}))
      return
  }
})

// Push the initial 'idle' state to the parent.
process.parentPort.postMessage({type: 'status', status: sync.getStatus()})
