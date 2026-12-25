import {bytesToHex, hexToBytes} from '@noble/hashes/utils.js'
import {bls, Transaction, TransactionType, utils as sdkUtils} from 'dash-core-sdk'
import {ProRegTX} from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import {MASTERNODE_KEY_CHAINS} from '../constants/addresses'
import {
  DUFFS_PER_DASH,
  MASTERNODE_COLLATERAL_DUFFS,
  MASTERNODE_TYPE_CODE,
  REGISTERING_MASTERNODE_STATUS,
  UNKNOWN_MASTERNODE_STATUS,
  UNKNOWN_MASTERNODE_TYPE,
} from '../constants/chain'
import {DerivedAddress} from '../types/AddressWindow'
import {DashscanDeployment, DashscanMasternode} from '../types/Dashscan'
import {CoreSpendSource, ListedUtxo, SelectableUtxo} from '../types/CoinSelection'
import {
  ImportedMasternodeKey,
  ListedMasternodes,
  Masternode,
  MasternodeCollateral,
  MasternodeKeyChain,
  MasternodeKeyFilter,
  MasternodeKeyFields,
  MasternodeRegistration,
  MasternodeRegistrationClaim,
  MasternodeShare,
  NetworkMasternode,
  OwnedCollateral,
  OwnedMasternodeShare,
  ParsedMasternodeRegistration,
  PendingMasternodeRegistration,
} from '../types/Masternode'
import {Network} from '../types/Network'
import {UTXO} from '../types/UTXO'
import {requireBasicOperatorKey} from './masternodeKeys'

export function networkMasternode(row: DashscanMasternode): NetworkMasternode {
  const [collateralTxid, collateralVout] = row.outpoint?.split('-') ?? []
  const owners = row.ownerAddress == null ? []
    : typeof row.ownerAddress === 'string'
      ? row.ownerAddress.split(',').map(owner => owner.trim()).filter(Boolean)
      : row.ownerAddress
  const indexedShares = row.shares?.map(({ownerAddress, amountDuffs}) => ({ownerAddress, amountDuffs: BigInt(amountDuffs)})) ?? null
  // An indexer without the share table serves a shared node's owners
  // comma-joined; keep them as zero-amount shares so key matching still works.
  const shares = indexedShares != null && (indexedShares.length > 0 || owners.length <= 1)
    ? indexedShares
    : owners.length > 1 ? owners.map(ownerAddress => ({ownerAddress, amountDuffs: 0n})) : null
  const shared = owners.length > 1 || (shares?.length ?? 0) > 0
  return {
    proTxHash: row.proTxHash,
    type: row.type,
    status: row.status,
    posePenaltyScore: row.posPenaltyScore,
    collateralTxid: collateralTxid ?? null,
    collateralVout: collateralVout == null ? null : Number(collateralVout),
    collateralAddress: row.collateralAddress === 'UNKNOWN' ? null : row.collateralAddress,
    serviceAddress: row.address,
    countryCode: row.geoIpInfo?.countryCode ?? null,
    payeeAddress: row.payee,
    // A shared registration has no top-level owner key.
    ownerAddress: shared ? null : owners[0] ?? null,
    votingAddress: row.votingAddress,
    operatorPublicKey: row.pubKeyOperator.toLowerCase(),
    platformNodeId: row.platformNodeId,
    platformP2PPort: row.platformP2PPort,
    platformHttpPort: row.platformHTTPPort,
    lastPaidBlock: row.lastPaidBlock,
    lastPaidTime: Math.floor(Date.parse(row.lastPaidTime) / 1000),
    registeredHeight: null,
    isShared: shared,
    shares,
  }
}

// What a derived key is listed as. An operator key may be registered in either
// BLS encoding, so both are searched.
export function masternodeFilterValues(chain: MasternodeKeyFilter, address: string): string[] {
  return chain === 'operator' ? [address, bytesToHex(bls.basicToLegacyPublicKey(hexToBytes(address)))] : [address]
}

// The values a filter searches the node by. The owner chain also searches the
// share table: a shared registration has no top-level owner key.
export function nodeKeyValues(filter: MasternodeKeyFilter, node: MasternodeKeyFields): string[] {
  switch (filter) {
    case 'owner':
      return [node.ownerAddress, ...(node.shares ?? []).map(({ownerAddress}) => ownerAddress)]
        .filter((address): address is string => address != null)
    case 'collateral':
      return node.collateralAddress == null ? [] : [node.collateralAddress]
    case 'voting':
      return [node.votingAddress]
    case 'operator':
      return [node.operatorPublicKey]
  }
}

// proTxHash → the index of our key that the node carries for this chain.
export function matchMasternodeKeys(chain: MasternodeKeyFilter, derived: DerivedAddress[], nodes: NetworkMasternode[]): Map<string, number> {
  const indexByValue = new Map(derived.flatMap(({index, address}) =>
    masternodeFilterValues(chain, address).map(value => [value, index] as const)))
  const matches = new Map<string, number>()
  for (const node of nodes) {
    for (const key of nodeKeyValues(chain, node)) {
      const index = indexByValue.get(key)
      if (index != null) {
        matches.set(node.proTxHash, index)
        break
      }
    }
  }
  return matches
}

// A registration read back from a ProRegTx, whether it is about to be signed or
// already broadcast but unconfirmed.
export function registrationFromPayload(payload: ProRegTX, network: Network): ParsedMasternodeRegistration {
  const payoutAddress = payload.getPayoutAddress(network)
  if (payoutAddress == null) throw new Error('The registration has no payout address')
  return {
    type: payload.type === MASTERNODE_TYPE_CODE.Evo ? 'Evo' : 'Regular',
    collateral: {txid: payload.collateralOutpoint.txId, vout: payload.collateralOutpoint.vOut},
    internalCollateral: !payload.hasExternalCollateral(),
    serviceAddress: payload.ipAddress == null ? null : `${payload.ipAddress}:${payload.port}`,
    payoutAddress,
    operatorReward: payload.operatorReward,
    ownerAddress: payload.getOwnerAddress(network),
    votingAddress: payload.getVotingAddress(network),
    operatorPublicKey: requireBasicOperatorKey(payload.pubKeyOperator),
    platformNodeId: payload.platformNodeID ?? null,
    platformP2PPort: payload.platformP2PPort ?? null,
    platformHttpPort: payload.platformHTTPPort ?? null,
  }
}

// Locally broadcast registrations that have not confirmed yet, with the rows
// that could not be read counted rather than silently dropped.
export function pendingRegistrations(
  rawTxs: Uint8Array[],
  network: Network,
): {registrations: PendingMasternodeRegistration[]; skipped: number} {
  const registrations: PendingMasternodeRegistration[] = []
  let skipped = 0
  for (const raw of rawTxs) {
    try {
      const tx = Transaction.fromBytes(new Uint8Array(raw))
      if (tx.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER) continue
      const payload = tx.extraPayload
      if (!(payload instanceof ProRegTX)) {
        skipped++
        continue
      }
      const txid = tx.hash()
      const registration = registrationFromPayload(payload, network)
      // The payload names its own output with a zero txid; the final outpoint is
      // the hash of the signed transaction that carries it.
      registrations.push({
        proTxHash: txid,
        ...registration,
        collateral: registration.internalCollateral
          ? {txid, vout: registration.collateral.vout}
          : registration.collateral,
      })
    } catch {
      skipped++
    }
  }
  return {registrations, skipped}
}

// What Core's mempool calls `protx-dup`: a value another pending registration
// already claims. Voting and payout keys are not unique and are left out.
export function pendingRegistrationConflict(
  registration: MasternodeRegistrationClaim,
  pending: ParsedMasternodeRegistration[],
): 'collateral' | 'service address' | 'platform node id' | 'owner key' | 'operator key' | null {
  const operator = masternodeFilterValues('operator', registration.operatorPublicKey)
  const platformNodeId = registration.platformNodeId?.toLowerCase() ?? null
  for (const node of pending) {
    if (registration.collateral != null &&
        node.collateral.txid === registration.collateral.txid && node.collateral.vout === registration.collateral.vout) {
      return 'collateral'
    }
    if (registration.serviceAddress != null && node.serviceAddress === registration.serviceAddress) {
      return 'service address'
    }
    if (platformNodeId != null && node.platformNodeId?.toLowerCase() === platformNodeId) {
      return 'platform node id'
    }
    if (node.ownerAddress === registration.ownerAddress) return 'owner key'
    if (nodeKeyValues('operator', node).some(value => operator.includes(value))) return 'operator key'
  }
  return null
}

// Shared registrations the wallet has seen before the network list carries
// their share table, so their shares can still be matched to wallet keys.
export function localSharedRegistrations(
  rawTxs: Uint8Array[],
  network: Network,
  countryCode: (serviceAddress: string | null) => string | null = () => null,
): NetworkMasternode[] {
  const registrations: NetworkMasternode[] = []
  const sdkNetwork = sdkUtils.networkValueToEnumValue(network)
  for (const raw of rawTxs) {
    try {
      const tx = Transaction.fromBytes(new Uint8Array(raw))
      if (tx.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER) continue
      const payload = tx.extraPayload
      if (!(payload instanceof ProRegTX)) continue
      const shares = payload.shares ?? []
      if (shares.length === 0) continue
      const proTxHash = tx.hash()
      const internal = !payload.hasExternalCollateral()
      const {txId, vOut} = payload.collateralOutpoint
      const serviceAddress = payload.ipAddress == null ? null : `${payload.ipAddress}:${payload.port}`
      registrations.push({
        proTxHash,
        type: payload.type === MASTERNODE_TYPE_CODE.Evo ? 'Evo' : 'Regular',
        status: REGISTERING_MASTERNODE_STATUS,
        posePenaltyScore: null,
        collateralTxid: internal ? proTxHash : txId,
        collateralVout: vOut,
        collateralAddress: internal ? tx.outputs[vOut]?.getAddress(sdkNetwork) ?? null : null,
        serviceAddress,
        countryCode: countryCode(serviceAddress),
        payeeAddress: null,
        ownerAddress: null,
        votingAddress: payload.getVotingAddress(sdkNetwork),
        operatorPublicKey: requireBasicOperatorKey(payload.pubKeyOperator),
        platformNodeId: payload.platformNodeID ?? null,
        platformP2PPort: payload.platformP2PPort ?? null,
        platformHttpPort: payload.platformHTTPPort ?? null,
        lastPaidBlock: null,
        lastPaidTime: null,
        registeredHeight: null,
        isShared: true,
        shares: shares.map(share => ({
          ownerAddress: share.getOwnerAddress(sdkNetwork),
          amountDuffs: share.amount,
        })),
      })
    } catch {
      // Unreadable rows are skipped.
    }
  }
  return registrations
}

// The iOS wallet's rule: the lowest index no listed node carries on any of `chains`.
// Every node carrying a derived key is one of ours, so ours are the ones to read.
export function unusedKeyIndex(owned: Masternode[], ...chains: MasternodeKeyChain[]): number {
  const used = new Set(owned.flatMap(node => chains.map(chain => node[`${chain}KeyIndex` as const])))
  let index = 0
  while (used.has(index)) index++
  return index
}

// Dashscan keeps a row for every node it ever listed, so the network's own list
// decides. Only one asked for after the node was first seen can say it is gone.
export function existingMasternodes(
  owned: Masternode[],
  listed: ListedMasternodes | null,
  firstSeen: Map<string, number>,
): {existing: Masternode[]; unsettled: boolean} {
  const isListed = (node: Masternode): boolean => listed?.proTxHashes.has(node.proTxHash) ?? false
  const decided = (node: Masternode): boolean => listed != null && listed.askedAt > (firstSeen.get(node.proTxHash) ?? Infinity)
  const existing = owned.filter(node => isListed(node) || !decided(node))
  return {existing, unsettled: existing.some(node => !isListed(node))}
}

// A registration's collateral: an unspent coin of this wallet at the exact
// amount of the node's type. Core's own rule — a collateral comes from the UTXO
// set alone, never the mempool — is the sign step's to enforce, so a preview may
// price a registration over a coin the wallet just created.
export function requireCollateral(
  utxos: UTXO[],
  collaterals: MasternodeCollateral[],
  {type, collateral: {txid, vout}}: {type: MasternodeRegistration['type']; collateral: {txid: string; vout: number}},
): UTXO {
  const coin = utxos.find(({txId, vOut}) => txId === txid && vOut === vout)
  if (coin == null) throw new Error('The collateral is not an unspent coin of this wallet')
  if (coin.satoshis !== MASTERNODE_COLLATERAL_DUFFS[type]) {
    throw new Error(`A ${type} masternode's collateral is exactly ${MASTERNODE_COLLATERAL_DUFFS[type] / DUFFS_PER_DASH} DASH`)
  }
  if (collaterals.some(row => row.txid === txid && row.vout === vout)) throw new Error('This coin is already a masternode collateral')
  return coin
}

// Null is a payout the list has not given yet, which an update would have to restate.
export function requirePayout(payoutAddress: string | null, ownerAddress: string, votingAddress: string): string {
  if (payoutAddress == null) throw new Error('The current payout is not known yet; pass a payout address')
  if (payoutAddress === ownerAddress || payoutAddress === votingAddress) throw new Error('The payout may not pay the owner or voting key')
  return payoutAddress
}

// A node whose owner key this wallet can sign with, which is what lets it sign
// as owner. `ownedAddresses` is the address book, for keys held on an ordinary
// chain. A shared node's registrar rotates only by every share owner signing together.
export function ownerNode(owned: Masternode[], proTxHash: string, ownedAddresses: ReadonlyMap<string, string> = new Map()): Masternode {
  const node = owned.find(entry => entry.proTxHash === proTxHash)
  if (node == null) throw new Error('Not a masternode of this wallet')
  const derived = node.ownerKeyIndex != null || (node.ownerAddress != null && ownedAddresses.has(node.ownerAddress))
  if (!derived) throw new Error("This wallet does not derive the masternode's owner key")
  if (node.isShared) throw new Error('A shared masternode needs every share owner to sign an update')
  return node
}

// A node whose service the operator signs for. The key may be seed-derived or
// imported, so the index is not required here; the signer decides.
export function operatedNode(owned: Masternode[], proTxHash: string): Masternode {
  const node = owned.find(entry => entry.proTxHash === proTxHash)
  if (node == null) throw new Error('Not a masternode of this wallet')
  return node
}

// A revoked shared node's registrar comes back only by every share owner
// signing a ProUpSharedRegTx, which this wallet cannot do.
export function revocableNode(owned: Masternode[], proTxHash: string): Masternode {
  const node = operatedNode(owned, proTxHash)
  if (node.isShared) throw new Error('A shared masternode cannot be revoked: restoring it needs every share owner')
  return node
}

export function carriesKey(node: NetworkMasternode, {role, publicKey}: Pick<ImportedMasternodeKey, 'role' | 'publicKey'>): boolean {
  const values = masternodeFilterValues(role, publicKey)
  return nodeKeyValues(role, node).some(key => values.includes(key))
}

// The imported keys none of the listed nodes carries. A key can be unmatched
// while its registration is still indexing, so this is advisory — the UI offers
// removal rather than dropping the key silently.
export function unmatchedImportedKeys(imported: ImportedMasternodeKey[], nodes: NetworkMasternode[]): ImportedMasternodeKey[] {
  return imported.filter(key => !nodes.some(node => carriesKey(node, key)))
}

export function collateralUtxos(utxos: UTXO[]): UTXO[] {
  return utxos.filter(utxo => Object.values(MASTERNODE_COLLATERAL_DUFFS).includes(utxo.satoshis))
}

// What a discovery run stores for each owned node. A p2p list knows a node's
// collateral only once its registration is indexed, so a stored one is kept until
// then; followed, once set, stays set.
export function collateralsToStore(owned: Masternode[], stored: MasternodeCollateral[], followedNow: string[]): MasternodeCollateral[] {
  const storedByProTxHash = new Map(stored.map(row => [row.proTxHash, row]))
  const followed = new Set(followedNow)
  return owned.flatMap(({proTxHash, collateralTxid, collateralVout, type, isShared, shares, platformNodeId}) => {
    const row = storedByProTxHash.get(proTxHash)
    const txid = collateralTxid ?? row?.txid
    const vout = collateralVout ?? row?.vout
    if (txid == null || vout == null) return []
    return [{
      proTxHash, txid, vout,
      followed: (row?.followed ?? false) || followed.has(proTxHash),
      type,
      isShared: isShared ?? row?.isShared ?? null,
      shares: shares ?? row?.shares ?? null,
      platformNodeId: platformNodeId ?? row?.platformNodeId ?? null,
    }]
  })
}

// By outpoint, so a node whose collateral moved since the list was read keeps no stale address.
export function ownedCollaterals(stored: MasternodeCollateral[], listed: Masternode[]): OwnedCollateral[] {
  const addresses = new Map(listed.map(node => [`${node.collateralTxid}:${node.collateralVout}`, node.collateralAddress]))
  return stored.map(({proTxHash, txid, vout}) => ({proTxHash, txid, vout, address: addresses.get(`${txid}:${vout}`) ?? null}))
}

// A share row crosses to its column as JSON, a bigint being no JSON type.
export function sharesToColumn(shares: OwnedMasternodeShare[] | null): string | null {
  if (shares == null) return null
  return JSON.stringify(shares.map(({amountDuffs, ...share}) => ({...share, amountDuffs: amountDuffs.toString()})))
}

export function sharesFromColumn(raw: unknown): OwnedMasternodeShare[] | null {
  if (typeof raw !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    return parsed.map(({ownerAddress, amountDuffs, keyIndex, imported, canSign}) => ({
      ownerAddress,
      amountDuffs: BigInt(amountDuffs),
      keyIndex: keyIndex ?? null,
      imported: imported === true,
      canSign: canSign === true,
    }))
  } catch {
    return null
  }
}

// The nodes a previous run stored, for display while this run's list has not
// answered. The type and shares are the registration's own, so a stored row
// still tells the truth about them; the status and service are the network's
// to give: unknown, not stale.
export function storedMasternodes(stored: MasternodeCollateral[]): Masternode[] {
  return stored.map(({proTxHash, txid, vout, type, isShared, shares, platformNodeId}) => ({
    proTxHash,
    type: type ?? UNKNOWN_MASTERNODE_TYPE,
    status: UNKNOWN_MASTERNODE_STATUS,
    posePenaltyScore: null,
    collateralTxid: txid,
    collateralVout: vout,
    collateralAddress: null,
    serviceAddress: null,
    countryCode: null,
    payeeAddress: null,
    ownerAddress: null,
    votingAddress: '',
    operatorPublicKey: '',
    platformNodeId,
    platformP2PPort: null,
    platformHttpPort: null,
    lastPaidBlock: null,
    lastPaidTime: null,
    registeredHeight: null,
    isShared,
    shares,
    ownerKeyIndex: null,
    votingKeyIndex: null,
    operatorKeyIndex: null,
    importedRoles: [],
    importedSigningRoles: [],
  }))
}

// By outpoint: another output of the same transaction is an ordinary coin.
function collateralOutpoints(collaterals: MasternodeCollateral[]): Set<string> {
  return new Set(collaterals.map(({txid, vout}) => `${txid}:${vout}`))
}

// A selection never takes a collateral on its own, since spending it drops the
// node; a coin-control pick of one is the user's call and stays.
export function withoutCollaterals(utxos: UTXO[], collaterals: MasternodeCollateral[], source?: CoreSpendSource): UTXO[] {
  if (source?.kind === 'outpoints') return utxos
  const locked = collateralOutpoints(collaterals)
  return utxos.filter(({txId, vOut}) => !locked.has(`${txId}:${vOut}`))
}

export function withCollateralFlag(utxos: SelectableUtxo[], collaterals: MasternodeCollateral[]): ListedUtxo[] {
  const locked = collateralOutpoints(collaterals)
  return utxos.map(utxo => ({...utxo, collateral: locked.has(`${utxo.txid}:${utxo.vout}`)}))
}

// A node is ours when it carries one of our derived or imported keys, or spends
// from one of our collateral outpoints or collateral-chain addresses; one listed
// by several searches appears once.
export function ownedMasternodes(
  nodes: NetworkMasternode[],
  matches: Record<MasternodeKeyFilter, Map<string, number>>,
  imported: ImportedMasternodeKey[],
  collateral: UTXO[],
  ownerIndexes: Map<string, number>,
  ownedAddresses: ReadonlyMap<string, string> = new Map(),
): Masternode[] {
  const outpoints = new Set(collateral.map(({txId, vOut}) => `${txId}:${vOut}`))
  const matched = new Set(Object.values(matches).flatMap(byNode => [...byNode.keys()]))
  const importedOwners = new Map(imported
    .filter(({role}) => role === 'owner')
    .map(key => [key.publicKey, key]))

  const ownedShare = (share: MasternodeShare): OwnedMasternodeShare => {
    const keyIndex = ownerIndexes.get(share.ownerAddress) ?? null
    const importedKey = importedOwners.get(share.ownerAddress)
    const canSign = keyIndex != null || importedKey?.hasPrivateKey === true || ownedAddresses.has(share.ownerAddress)
    return {...share, keyIndex, imported: importedKey != null, canSign}
  }

  const unique = new Map(nodes.map(node => [node.proTxHash, node]))
  return [...unique.values()]
    .map(node => {
      const carried = imported.filter(key => carriesKey(node, key))
      return {
        ...node,
        ownerKeyIndex: matches.owner.get(node.proTxHash) ?? null,
        votingKeyIndex: matches.voting.get(node.proTxHash) ?? null,
        operatorKeyIndex: matches.operator.get(node.proTxHash) ?? null,
        importedRoles: MASTERNODE_KEY_CHAINS.filter(role => carried.some(key => key.role === role)),
        importedSigningRoles: MASTERNODE_KEY_CHAINS.filter(role => carried.some(key => key.role === role && key.hasPrivateKey)),
        shares: node.shares?.map(ownedShare) ?? null,
      }
    })
    .filter(node => outpoints.has(`${node.collateralTxid}:${node.collateralVout}`)
      || nodeKeyValues('owner', node).some(address => ownedAddresses.has(address))
      || ownedAddresses.has(node.votingAddress)
      || node.importedRoles.length > 0
      || matched.has(node.proTxHash))
}

// The evonode DAPI urls rpc mode gets from the indexer, which carries no list
// the wallet can prove against its own chain.
export function dashscanEvonodeDapiUrls(rows: DashscanMasternode[]): string[] {
  const urls = rows.flatMap(row => {
    if ((row.type ?? '').toLowerCase() !== 'evo' || row.status !== 'ENABLED' || row.platformHTTPPort == null) return []
    const host = row.address == null ? null : serviceHost(row.address)
    return host == null ? [] : [`https://${host.includes(':') ? `[${host}]` : host}:${row.platformHTTPPort}`]
  })
  return [...new Set(urls)].sort()
}

export function dashscanV24Active(deployments: DashscanDeployment[]): boolean {
  const v24 = deployments.find(({id}) => id === 'v24')
  if (v24?.active != null) return v24.active
  return v24?.status === 'active'
}

// Core reports a service address as host:port, a bracketed IPv6 host included.
function serviceHost(address: string): string | null {
  const value = address.trim()
  if (value === '' || value === '[::]:0') return null
  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    return end > 1 ? value.slice(1, end) : null
  }
  const colon = value.lastIndexOf(':')
  return colon > 0 ? value.slice(0, colon) : value
}
