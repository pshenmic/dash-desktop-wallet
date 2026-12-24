import {Inventory} from 'dash-core-p2p'
import type {Peer} from 'dash-core-p2p'
import {GovernanceObject} from 'dash-core-sdk'
import {INV_GOVERNANCE_OBJECT, VOTE_CONFIRM_WINDOW_MS, VOTE_RELAY_WINDOW_MS} from '../constants'
import type {GovernanceOptions, InventoryMessage, RelayedGovObj} from '../types/governance'
import {displayHexToWire, wireToDisplayHex} from '../utils/byteOrder'
import {Logger} from '../../src/utils/logger'

const log = new Logger('governance')

export class GovObjRelay {
  private relays = new Map<string, RelayedGovObj>()

  constructor(private readonly opts: Pick<GovernanceOptions, 'pool' | 'events'>) {}

  resetPool(): void {
    this.relays.clear()
  }

  relay(requestId: string, payload: Uint8Array): void {
    const pool = this.opts.pool()
    if (pool == null || pool.readyPeers.size === 0) {
      this.opts.events.govObjRelayed(requestId, 0, 0, 'No peer is connected')
      return
    }
    const messages = pool.messages
    const object = GovernanceObject.fromBytes(payload)
    const hash = object.hash()
    const relay: RelayedGovObj = {payload, peers: new Set(), askedBack: new Set(), accepted: new Set()}
    this.relays.set(hash, relay)
    const inv = messages.Inventory([Inventory.forItem(INV_GOVERNANCE_OBJECT, hash)])
    for (const peer of pool.readyPeers) peer.sendMessage(inv)

    const askBack = (): void => {
      const getData = messages.GetData([{type: INV_GOVERNANCE_OBJECT, hash: displayHexToWire(hash)}])
      for (const peer of relay.peers) {
        if (!pool.readyPeers.has(peer)) continue
        relay.askedBack.add(peer)
        peer.sendMessage(getData)
      }
      setTimeout(report, VOTE_CONFIRM_WINDOW_MS).unref?.()
    }
    const report = (): void => {
      if (this.relays.get(hash) === relay) this.relays.delete(hash)
      log.info(`govobj ${hash}: ${relay.peers.size} peer(s) asked for it, ${relay.accepted.size} kept it`)
      this.opts.events.govObjRelayed(requestId, relay.peers.size, relay.accepted.size, null)
    }
    setTimeout(askBack, VOTE_RELAY_WINDOW_MS).unref?.()
  }

  onGetData = (peer: Peer, msg: InventoryMessage): void => {
    const pool = this.opts.pool()
    if (pool == null) return
    for (const item of msg.inventory ?? []) {
      const relay = item.type === INV_GOVERNANCE_OBJECT ? this.relays.get(wireToDisplayHex(item.hash)) : undefined
      if (relay == null || relay.peers.has(peer)) continue
      relay.peers.add(peer)
      peer.sendMessage(pool.messages.GovObj(GovernanceObject.fromBytes(relay.payload)))
    }
  }

  expects(peer: Peer, hash: string): boolean {
    const relay = this.relays.get(hash)
    return relay != null && relay.askedBack.has(peer)
  }

  confirmed(peer: Peer, hash: string): boolean {
    const relay = this.relays.get(hash)
    if (relay == null || !relay.askedBack.has(peer)) return false
    relay.accepted.add(peer)
    return true
  }
}
