import {Script, utils as sdkUtils} from 'dash-core-sdk'
import {UTXO} from '../types/UTXO'
import {AddressInfo} from '../types/AddressInfo'
import {Transaction} from '../types/Transaction'
import {TransactionDAO} from '../database/TransactionDAO'
import {AddressDAO} from '../database/AddressDAO'
import {CorePrevOutService} from '../services/core/CorePrevOutService'
import {WalletSyncService} from '../services/core/WalletSyncService'
import {WalletProvider} from './WalletProvider'
import {TxLockStatus} from '../types/TxLockStatus'
import {confirmationsAt} from '../utils/confirmations'
import {dedupeTransactions} from '../utils/dedupeTransactions'
import {AddressUsage} from '../types/AddressDiscovery'
import {ConnectionStatus} from '../types/ConnectionStatus'
import {Masternode, MasternodeKeyFilter, MasternodeNetworkSnapshot, NetworkMasternode} from '../types/Masternode'
import {Network} from '../types/Network'
import {nodeKeyValues} from '../utils/masternodes'
import {registeredPlatformNodeIds} from '../utils/platformNodeKeys'
import {GovernanceVote, Proposal, ProposalTally} from '../types/Governance'
import {isStaleProposal, proposalTally} from '../utils/governance'
import {Logger} from '../utils/logger'

const log = new Logger('prevout')

const {addressToPublicKeyHash} = sdkUtils

// Reads wallet info from the local SQL database populated by SPV cfilter
// sync. Only knows about txs that touched our addresses.
export class P2PWalletProvider implements WalletProvider {
  constructor(
    private readonly transactionDAO: TransactionDAO,
    private readonly walletId: string,
    private readonly walletSyncService: WalletSyncService,
    private readonly addressDAO: AddressDAO,
    private readonly prevOutService: CorePrevOutService,
    private readonly network: Network,
  ) {}

  async getWalletTransactions(): Promise<Transaction[]> {
    const {tipHeight} = this.walletSyncService.getStatus()
    const transactions = await this.transactionDAO.getTransactionsByWallet(this.walletId)

    return dedupeTransactions(transactions.map(tx =>
      ({...tx, confirmations: confirmationsAt(tx.blockHeight, tipHeight)})))
  }

  async getAddressInfos(addresses: string[]): Promise<AddressInfo[]> {
    return this.transactionDAO.getAddressInfos(this.walletId, addresses)
  }

  async getWalletBalance(): Promise<bigint> {
    const {receiving, change, dashPay = []} = await this.addressDAO.getAddressesByWalletId(this.walletId)
    return this.transactionDAO.getBalanceForAddresses(this.walletId, [...receiving, ...change, ...dashPay].map(a => a.address))
  }

  async getBalance(address: string | string[]): Promise<bigint> {
    const addrs = Array.isArray(address) ? address : [address]
    return this.transactionDAO.getBalanceForAddresses(this.walletId, addrs)
  }

  async getTransactionByHash(txId: string): Promise<Transaction> {
    // The list view can live with blank senders until the sweep reaches them;
    // this is the view that cannot.
    await this.prevOutService.resolveTransaction(this.walletId, txId).catch(err =>
      log.warn(`on-demand resolution for ${txId} failed:`, err))

    const tx = await this.transactionDAO.getTransactionByTxid(this.walletId, txId)
    if (!tx) throw new Error(`Tx ${txId} not found in p2p store`)

    const {tipHeight} = this.walletSyncService.getStatus()
    return {...tx, confirmations: confirmationsAt(tx.blockHeight, tipHeight)}
  }

  async getWalletUtxos(): Promise<UTXO[]> {
    const {receiving, change, dashPay = []} = await this.addressDAO.getAddressesByWalletId(this.walletId)
    const addresses = [...receiving, ...change, ...dashPay].map(a => a.address)
    const [utxos, lockedOutpoints] = await Promise.all([
      this.transactionDAO.getUtxosByAddresses(this.walletId, addresses),
      this.transactionDAO.getLockedOutpoints(this.walletId),
    ])
    const locked = new Set(lockedOutpoints.map(({txid, vout}) => `${txid}:${vout}`))
    const {tipHeight} = this.walletSyncService.getStatus()
    return utxos.map(u => ({
      address: u.address,
      txId: u.txid,
      vOut: u.vout,
      satoshis: BigInt(u.satoshis),
      script: this.p2pkhScript(u.address),
      height: u.height,
      timestamp: new Date(u.blockTime * 1000),
      confirmations: confirmationsAt(u.height, tipHeight),
      isLocked: locked.has(`${u.txid}:${u.vout}`),
    }))
  }

  async getTxLockStatus(txid: string): Promise<TxLockStatus> {
    return this.transactionDAO.getTxLockStatus(this.walletId, txid)
  }

  async ensureReady(): Promise<void> {
    const status = this.walletSyncService.getStatus()
    if (status.phase !== 'synced' || status.walletId !== this.walletId) {
      throw new Error('Wallet sync is not complete — wait for sync to finish before sending')
    }
  }

  async ensureReadyToList(): Promise<void> {
    if (await this.getConnectionStatus() === 'syncing') {
      throw new Error('Wallet sync is not complete — wait for sync to finish before listing coins')
    }
  }

  async getConnectionStatus(): Promise<ConnectionStatus> {
    const status = this.walletSyncService.getStatus()
    if (status.walletId !== this.walletId || status.phase === 'idle' || status.phase === 'stopped') {
      return 'sync-stopped'
    }
    return status.phase === 'synced' ? 'synced' : 'syncing'
  }

  async nextUnusedAddress(exclude: Set<string> = new Set()): Promise<string> {
    const {receiving} = await this.addressDAO.getAddressesByWalletId(this.walletId)
    if (receiving.length === 0) throw new Error('Wallet has no receiving addresses')

    const used = new Set(
      await this.transactionDAO.getUsedAddresses(this.walletId, receiving.map(a => a.address)),
    )

    return (receiving.find(({address}) => !used.has(address) && !exclude.has(address)) ?? receiving[receiving.length - 1]).address
  }

  async getUsedAddresses(addresses: string[]): Promise<string[]> {
    return this.transactionDAO.getUsedAddresses(this.walletId, addresses)
  }

  // The local store only knows the addresses already derived into it, so it
  // cannot answer for indexes beyond the current window.
  async scanAddressUsage(): Promise<AddressUsage[] | null> {
    return null
  }

  // Answers from the proven list the p2p index last sent. A collateral created
  // outside its ProRegTx has no address there, so ours is filled in from the coin.
  async getMasternodes(filter: MasternodeKeyFilter, values: string[]): Promise<NetworkMasternode[] | null> {
    const list = this.walletSyncService.getMasternodeList(this.network)
    if (list == null) return null
    const wanted = new Set(values)
    const coins = filter === 'collateral'
      ? new Map((await this.getWalletUtxos()).map(({txId, vOut, address}) => [`${txId}:${vOut}`, address]))
      : new Map<string, string>()
    return list
      .map(node => node.collateralAddress != null ? node
        : {...node, collateralAddress: coins.get(`${node.collateralTxid}:${node.collateralVout}`) ?? null})
      .filter(node => nodeKeyValues(filter, node).some(key => wanted.has(key)))
  }

  async getMasternodeSnapshot(): Promise<MasternodeNetworkSnapshot | null> {
    const list = this.walletSyncService.getMasternodeList(this.network)
    if (list == null) return null
    let regular = 0
    let evo = 0
    let regularEnabled = 0
    let evoEnabled = 0
    for (const node of list) {
      const isEvo = node.type === 'Evo'
      if (isEvo) evo++
      else regular++
      if (node.status !== 'ENABLED') continue
      if (isEvo) evoEnabled++
      else regularEnabled++
    }
    return {
      total: list.length, regular, evo, regularEnabled, evoEnabled,
      ...await this.walletSyncService.getChainStats(),
    }
  }

  // The SML only carries nodes that still exist, so the wallet's own special-
  // transaction history is what remembers a revoked or dissolved one. Both are
  // chain data; neither is the local key table.
  async getRegisteredPlatformNodeIds(): Promise<Set<string> | null> {
    const status = this.walletSyncService.getStatus()
    if (status.phase !== 'synced' || status.walletId !== this.walletId) return null
    const list = this.walletSyncService.getMasternodeList(this.network)
    if (list == null) return null

    const ids = new Set(list.flatMap(({platformNodeId}) => platformNodeId == null ? [] : [platformNodeId]))
    for (const id of registeredPlatformNodeIds(await this.transactionDAO.getRawSpecialTransactions(this.walletId))) {
      ids.add(id)
    }
    return ids
  }

  // A fresh node not indexed yet has no height to rewind to, so it stays fresh.
  async watchMasternodes(owned: Masternode[], fresh: Masternode[]): Promise<string[]> {
    const rewound = fresh.filter(({registeredHeight}) => registeredHeight != null)
    await this.walletSyncService.watchProviders(this.walletId, owned.map(({proTxHash}) => proTxHash),
      rewound.length > 0 ? Math.min(...rewound.map(({registeredHeight}) => registeredHeight!)) : undefined)
    return rewound.map(({proTxHash}) => proTxHash)
  }

  // chain.db drops stale proposals as it opens; one that went stale since is dropped here.
  async getProposals(): Promise<Proposal[] | null> {
    const now = Math.floor(Date.now() / 1000)
    return this.walletSyncService.getProposals(this.network)?.filter(proposal => !isStaleProposal(proposal, now, this.network)) ?? null
  }

  // Each vote is checked against the proven list's current voting key.
  async getProposalTally(proposalHash: string): Promise<ProposalTally | null> {
    const votes = await this.getProposalVotes(proposalHash)
    const masternodes = this.walletSyncService.getMasternodeList(this.network)
    return votes == null || masternodes == null ? null : proposalTally(votes, masternodes)
  }

  async getProposalVotes(proposalHash: string): Promise<GovernanceVote[] | null> {
    return this.walletSyncService.getProposalVotes(this.network, proposalHash)
  }

  async refreshGovernance(proposalHash?: string): Promise<void> {
    this.walletSyncService.refreshGovernance(proposalHash)
  }

  private p2pkhScript(address: string): Script {
    const s = new Script()
    s.pushOpCode('OP_DUP')
    s.pushOpCode('OP_HASH160')
    s.pushOpCode('OP_PUSHBYTES_20', addressToPublicKeyHash(address))
    s.pushOpCode('OP_EQUALVERIFY')
    s.pushOpCode('OP_CHECKSIG')
    return s
  }
}
