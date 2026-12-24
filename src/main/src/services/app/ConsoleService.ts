import { app } from 'electron'
import { bytesToHex } from '@noble/hashes/utils.js'
import { Output, Transaction as SDKTransaction, utils as sdkUtils } from 'dash-core-sdk'
import { CORE_TRANSACTION_TYPE_NAMES, DUFFS_PER_DASH } from '../../constants/chain'
import {
  CONSOLE_CATEGORIES,
  CONSOLE_COMMANDS,
  HELP_CONSOLE_TEXT,
  RPC_ERROR_CODE,
  SUPERBLOCK_CYCLE_BLOCKS,
} from '../../constants/console'
import { ApplicationService } from './ApplicationService'
import { GovernanceService } from '../core/GovernanceService'
import { MasternodeService } from '../core/MasternodeService'
import { MessageSigningService } from '../core/MessageSigningService'
import { WalletSyncService } from '../core/WalletSyncService'
import { WalletService } from '../wallet/WalletService'
import {
  ConsoleCommandError,
  type ConsoleCommandInfo,
  type ConsoleCommandSpec,
  type ConsoleExecuteResult,
  type ConsoleJsonValue,
} from '../../types/Console'
import type { NetworkMasternode } from '../../types/Masternode'
import type { Network } from '../../types/Network'
import type { Transaction } from '../../types/Transaction'
import {
  executeConsoleLine,
  isHexHash64,
  isHexString,
  jsonAmount,
  jsonNumber,
  jsonObject,
  parseConsoleBool,
  parseConsoleOutpoints,
  parseConsoleUInt,
  redactConsoleLine,
} from '../../utils/consoleParser'
import { coreFeePerByte } from '../../utils/coreFeeRate'
import { decodeDestination } from '../../utils/messageSigning'

const COMMAND_MAP = new Map<string, ConsoleCommandSpec>(
  CONSOLE_COMMANDS.map((spec) => [spec.name, spec]),
)

function rpcError(code: number, message: string): ConsoleCommandError {
  return new ConsoleCommandError('rpc', message, code)
}

function assertArity(spec: ConsoleCommandSpec, args: string[], min: number, max: number): void {
  if (args.length < min || args.length > max) {
    throw rpcError(RPC_ERROR_CODE.MISC_ERROR, spec.usage || spec.name)
  }
}

function formatHelpIndex(): string {
  const sections: string[] = []
  for (const category of CONSOLE_CATEGORIES) {
    const entries = CONSOLE_COMMANDS.filter((c) => c.category === category && c.available && c.usage !== '')
    if (entries.length === 0) continue
    sections.push(`== ${category} ==\n${entries.map((c) => c.usage).join('\n')}`)
  }
  return sections.join('\n\n')
}

function toSafeRedactedLine(line: string): string {
  try {
    return redactConsoleLine(line)
  } catch {
    const firstToken = line.trim().split(/[\s(,]+/)[0] ?? ''
    if (firstToken !== '' && COMMAND_MAP.get(firstToken.toLowerCase())?.sensitive) {
      return `${firstToken}(…)`
    }
    return line.trim()
  }
}

function mapServiceError(error: unknown): ConsoleCommandError {
  if (error instanceof ConsoleCommandError) return error
  const message = error instanceof Error ? error.message : String(error ?? 'Unknown error')
  const lower = message.toLowerCase()
  if (lower.includes('invalid wallet password') || lower.includes('invalid password')) {
    return rpcError(RPC_ERROR_CODE.WALLET_PASSPHRASE_INCORRECT, 'Error: The wallet passphrase entered was incorrect.')
  }
  if (lower.includes('wallet not found') || lower.includes('no selected wallet')) {
    return rpcError(RPC_ERROR_CODE.WALLET_NOT_FOUND, 'Requested wallet does not exist or is not loaded.')
  }
  if (lower.includes('insufficient')) {
    return rpcError(RPC_ERROR_CODE.WALLET_INSUFFICIENT_FUNDS, 'Insufficient funds.')
  }
  if (lower.includes('invalid address') || lower.includes('not a valid') || lower.includes('entered address is invalid')) {
    return rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, message)
  }
  if (lower.includes('private key for the entered address is not available') || lower.includes('does not refer to a key')) {
    return rpcError(RPC_ERROR_CODE.WALLET_ERROR, message)
  }
  if (lower.includes('not synced') || lower.includes('still syncing') || lower.includes('mid-scan')) {
    return rpcError(RPC_ERROR_CODE.WALLET_ERROR, message)
  }
  return rpcError(RPC_ERROR_CODE.MISC_ERROR, message)
}

function formatTxCategory(tx: Transaction): string {
  if (tx.type === 'COINBASE') {
    return tx.confirmations < 100 ? 'immature' : 'generate'
  }
  return tx.direction < 0 ? 'send' : 'receive'
}

function formatTransactionJson(tx: Transaction, labelMap: ReadonlyMap<string, string | null>): ConsoleJsonValue {
  const label = tx.address ? labelMap.get(tx.address) ?? null : null
  const entries: Array<[string, ConsoleJsonValue]> = []
  if (tx.address) entries.push(['address', tx.address])
  entries.push(['category', formatTxCategory(tx)])
  entries.push(['amount', jsonAmount(tx.transferAmount)])
  if (label) entries.push(['label', label])
  entries.push(['confirmations', jsonNumber(tx.confirmations)])
  entries.push(['instantlock', tx.instantLocked])
  entries.push(['chainlock', tx.chainlocked])
  if (tx.blockHeight > 0) entries.push(['blockheight', jsonNumber(tx.blockHeight)])
  entries.push(['txid', tx.txid])
  entries.push(['time', jsonNumber(Math.floor(new Date(tx.date).getTime() / 1000))])
  if (tx.type) entries.push(['type', tx.type])
  return jsonObject(entries)
}

function formatMasternodeJson(node: NetworkMasternode): ConsoleJsonValue {
  const entries: Array<[string, ConsoleJsonValue]> = [
    ['proTxHash', node.proTxHash],
    ['type', node.type],
    ['status', node.status],
    ['collateralHash', node.collateralTxid ?? null],
    ['collateralIndex', node.collateralVout != null ? jsonNumber(node.collateralVout) : null],
    ['collateralAddress', node.collateralAddress ?? null],
    ['service', node.serviceAddress ?? null],
    ['ownerAddress', node.ownerAddress ?? null],
    ['votingAddress', node.votingAddress],
    ['payee', node.payeeAddress ?? null],
    ['pubKeyOperator', node.operatorPublicKey],
    ['PoSePenalty', node.posePenaltyScore != null ? jsonNumber(node.posePenaltyScore) : null],
    ['lastPaidHeight', node.lastPaidBlock != null ? jsonNumber(node.lastPaidBlock) : null],
    ['lastPaidTime', node.lastPaidTime != null ? jsonNumber(node.lastPaidTime) : null],
    ['registeredHeight', node.registeredHeight != null ? jsonNumber(node.registeredHeight) : null],
  ]
  if (node.platformNodeId) entries.push(['platformNodeID', node.platformNodeId])
  if (node.platformP2PPort != null) entries.push(['platformP2PPort', jsonNumber(node.platformP2PPort)])
  if (node.platformHttpPort != null) entries.push(['platformHTTPPort', jsonNumber(node.platformHttpPort)])
  return jsonObject(entries)
}

function scriptPubKeyForAddress(address: string, network: Network): { hex: string; isScript: boolean } {
  const dest = decodeDestination(address, network)
  if (dest.kind === 'p2pkh') {
    const out = Output.createP2PKH(0n, address)
    return { hex: out.script.hex(), isScript: false }
  }
  if (dest.kind === 'p2sh') {
    const hashHex = bytesToHex(sdkUtils.addressToPublicKeyHash(address))
    return { hex: `a914${hashHex}87`, isScript: true }
  }
  return { hex: '', isScript: false }
}

function formatDecodedRawTx(tx: SDKTransaction, network: Network): ConsoleJsonValue {
  const sdkNetwork = sdkUtils.networkValueToEnumValue(network)
  const vin: ConsoleJsonValue[] = tx.inputs.map((input, index) => {
    const isCoinbase = input.txId === '0'.repeat(64) && input.vOut === 0xffffffff
    if (isCoinbase) {
      return jsonObject([
        ['coinbase', input.scriptSig.hex()],
        ['sequence', jsonNumber(input.sequence)],
      ])
    }
    return jsonObject([
      ['txid', input.txId],
      ['vout', jsonNumber(input.vOut)],
      ['scriptSig', jsonObject([
        ['asm', input.scriptSig.ASMString()],
        ['hex', input.scriptSig.hex()],
      ])],
      ['sequence', jsonNumber(input.sequence)],
      ['n', jsonNumber(index)],
    ])
  })

  const vout: ConsoleJsonValue[] = tx.outputs.map((output, n) => {
    let address: string | null = null
    try {
      const resolved = output.getAddress(sdkNetwork)
      if (typeof resolved === 'string' && resolved.length > 0) address = resolved
    } catch {
      address = null
    }
    const scriptEntries: Array<[string, ConsoleJsonValue]> = [
      ['asm', output.script.ASMString()],
      ['hex', output.script.hex()],
    ]
    if (address) {
      scriptEntries.push(['addresses', [address]])
      scriptEntries.push(['address', address])
    }
    return jsonObject([
      ['value', jsonAmount(output.satoshis)],
      ['valueDuffs', jsonNumber(output.satoshis)],
      ['n', jsonNumber(n)],
      ['scriptPubKey', jsonObject(scriptEntries)],
    ])
  })

  const bytes = tx.bytes()
  return jsonObject([
    ['txid', tx.hash()],
    ['size', jsonNumber(bytes.length)],
    ['version', jsonNumber(tx.version)],
    ['type', jsonNumber(tx.type)],
    ['typeName', CORE_TRANSACTION_TYPE_NAMES[tx.type] ?? 'UNKNOWN'],
    ['locktime', jsonNumber(tx.nLockTime instanceof Date ? Math.floor(tx.nLockTime.getTime() / 1000) : tx.nLockTime)],
    ['vin', vin],
    ['vout', vout],
  ])
}

export class ConsoleService {
  private readonly startedAtMs = Date.now()

  constructor(
    private readonly walletService: WalletService,
    private readonly walletSyncService: WalletSyncService,
    private readonly masternodeService: MasternodeService,
    private readonly governanceService: GovernanceService,
    private readonly messageSigningService: MessageSigningService,
    private readonly applicationService: ApplicationService,
  ) {}

  listCommands(): ConsoleCommandInfo[] {
    return CONSOLE_COMMANDS.map((cmd) => ({ ...cmd }))
  }

  async execute(walletId: string | null, line: string, password?: string): Promise<ConsoleExecuteResult> {
    const trimmed = line.trim()
    if (trimmed === '') {
      return { ok: true, value: '', isJson: false, redactedLine: '' }
    }
    if (trimmed === 'help-console') {
      return { ok: true, value: HELP_CONSOLE_TEXT, isJson: false, redactedLine: 'help-console' }
    }
    if (trimmed === 'clear') {
      return { ok: true, value: '', isJson: false, redactedLine: 'clear', clear: true }
    }

    let redactedLine: string
    try {
      redactedLine = redactConsoleLine(trimmed)
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Invalid Syntax'
      return {
        ok: false,
        kind: 'parse',
        message: msg,
        redactedLine: toSafeRedactedLine(trimmed),
      }
    }

    let cleared = false
    try {
      const parsed = await executeConsoleLine(trimmed, async (method, args) => {
        if (method === 'clear') {
          cleared = true
          return ''
        }
        return this.dispatch(walletId, method, args, password)
      })
      if (cleared) {
        return { ok: true, value: '', isJson: false, redactedLine, clear: true }
      }
      return {
        ok: true,
        value: parsed.value,
        isJson: parsed.isJson,
        redactedLine: parsed.filtered,
      }
    } catch (error) {
      const mapped = mapServiceError(error)
      return {
        ok: false,
        kind: mapped.kind,
        code: mapped.code,
        message: mapped.message,
        redactedLine,
        purpose: mapped.purpose,
      }
    }
  }

  private async requireWalletId(walletId: string | null): Promise<{ walletId: string; network: Network; label: string | null }> {
    const resolvedId = walletId ?? (await this.walletService.getSelectedWallet())?.walletId ?? null
    if (!resolvedId) {
      throw new ConsoleCommandError('walletRequired', 'No wallet selected.', RPC_ERROR_CODE.WALLET_NOT_FOUND)
    }
    const wallet = await this.walletService.getWalletById(resolvedId)
    if (!wallet) {
      throw rpcError(RPC_ERROR_CODE.WALLET_NOT_FOUND, 'Requested wallet does not exist or is not loaded.')
    }
    return { walletId: wallet.walletId, network: wallet.network, label: wallet.label }
  }

  private async activeNetwork(walletId: string | null): Promise<Network> {
    if (walletId) {
      const wallet = await this.walletService.getWalletById(walletId)
      if (wallet) return wallet.network
    }
    const selected = await this.walletService.getSelectedWallet()
    return selected?.network ?? this.walletSyncService.getStatus().network ?? 'mainnet'
  }

  private async buildLabelMap(walletId: string): Promise<Map<string, string | null>> {
    const grouped = await this.walletService.getAddressesByWalletId(walletId)
    const map = new Map<string, string | null>()
    for (const row of [...grouped.receiving, ...grouped.change]) {
      map.set(row.address, row.label)
    }
    return map
  }

  private async dispatch(
    walletId: string | null,
    method: string,
    args: string[],
    password?: string,
  ): Promise<ConsoleJsonValue> {
    const spec = COMMAND_MAP.get(method)
    if (!spec) {
      throw rpcError(RPC_ERROR_CODE.MISC_ERROR, `Method not found: ${method}`)
    }
    if (!spec.available) {
      throw rpcError(RPC_ERROR_CODE.MISC_ERROR, `${method} is not available in SPV mode.`)
    }

    switch (method) {
      case 'help': {
        assertArity(spec, args, 0, 1)
        if (args.length === 0) return formatHelpIndex()
        const target = COMMAND_MAP.get(args[0])
        if (!target) {
          throw rpcError(RPC_ERROR_CODE.MISC_ERROR, `help: unknown command: ${args[0]}`)
        }
        if (!target.available) {
          throw rpcError(RPC_ERROR_CODE.MISC_ERROR, `${target.name} is not available in SPV mode.`)
        }
        return target.usage
      }

      case 'help-console':
        return HELP_CONSOLE_TEXT

      case 'stop':
        throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Stopping the node is not supported in the desktop wallet.')

      case 'uptime': {
        assertArity(spec, args, 0, 0)
        return jsonNumber(Math.floor((Date.now() - this.startedAtMs) / 1000))
      }

      case 'getblockchaininfo': {
        assertArity(spec, args, 0, 0)
        const sync = this.walletSyncService.getStatus()
        const network = await this.activeNetwork(walletId)
        const estimated = Math.max(sync.estimatedChainHeight, sync.tipHeight)
        const progress = estimated > 0 ? Math.min(sync.tipHeight / estimated, 1) : 0
        return jsonObject([
          ['chain', network === 'mainnet' ? 'main' : 'test'],
          ['blocks', jsonNumber(sync.tipHeight)],
          ['headers', jsonNumber(sync.cfheadersHeight)],
          ['bestblockhash', sync.tipHash ?? null],
          ['verificationprogress', jsonNumber(progress.toFixed(6))],
          ['pruned', true],
          ['phase', sync.phase],
          ['cfilterscanheight', jsonNumber(sync.cfilterScanHeight)],
        ])
      }

      case 'getblockcount': {
        assertArity(spec, args, 0, 0)
        const sync = this.walletSyncService.getStatus()
        return jsonNumber(sync.tipHeight)
      }

      case 'getbestblockhash': {
        assertArity(spec, args, 0, 0)
        const sync = this.walletSyncService.getStatus()
        if (!sync.tipHash) {
          throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Best block hash is not known yet.')
        }
        return sync.tipHash
      }

      case 'getnetworkinfo': {
        assertArity(spec, args, 0, 0)
        const sync = this.walletSyncService.getStatus()
        const peers = await this.walletSyncService.getConnectedPeers()
        let appVersion = '0.0.0'
        try {
          appVersion = app.getVersion()
        } catch {
          appVersion = '0.0.0'
        }
        return jsonObject([
          ['subversion', `/DashDesktopWallet:${appVersion}/`],
          ['networkactive', sync.phase !== 'stopped'],
          ['connections', jsonNumber(peers.length || sync.peerCount)],
          ['connectionType', this.applicationService.preferences.general.connectionType],
          ['peerMode', this.applicationService.preferences.network.mode],
          ['localaddresses', []],
        ])
      }

      case 'getpeerinfo': {
        assertArity(spec, args, 0, 0)
        const peers = await this.walletSyncService.getConnectedPeers()
        return peers.map((peer, index) =>
          jsonObject([
            ['id', jsonNumber(index)],
            ['addr', `${peer.host}:${peer.port}`],
            ['pool', peer.pool],
            ['subver', peer.userAgent ?? ''],
            ['pingtime', peer.pingMs != null ? jsonNumber((peer.pingMs / 1000).toFixed(4)) : null],
          ]),
        )
      }

      case 'getconnectioncount': {
        assertArity(spec, args, 0, 0)
        const peers = await this.walletSyncService.getConnectedPeers()
        return jsonNumber(peers.length || this.walletSyncService.getStatus().peerCount)
      }

      case 'estimatesmartfee': {
        assertArity(spec, args, 0, 1)
        const blocks = args[0] != null ? Math.max(1, parseConsoleUInt(args[0])) : 2
        const ratePerByte = coreFeePerByte(this.applicationService.preferences.general.coreFeeMultiplier)
        const feerateDuffsPerKb = BigInt(ratePerByte) * 1000n
        return jsonObject([
          ['feerate', jsonAmount(feerateDuffsPerKb)],
          ['blocks', jsonNumber(blocks)],
        ])
      }

      case 'mnsync': {
        assertArity(spec, args, 1, 1)
        if (args[0] !== 'status') {
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'Only "mnsync status" is supported.')
        }
        const sync = this.walletSyncService.getStatus()
        const network = await this.activeNetwork(walletId)
        const blockchainSynced = sync.phase === 'synced'
        const mnListSynced = this.walletSyncService.getMasternodeList(network) !== null
        const isSynced = blockchainSynced && mnListSynced
        return jsonObject([
          ['AssetID', jsonNumber(isSynced ? 999 : blockchainSynced ? 4 : 1)],
          ['AssetName', isSynced ? 'MASTERNODE_SYNC_FINISHED' : blockchainSynced ? 'MASTERNODE_SYNC_GOVOBJ' : 'MASTERNODE_SYNC_WAITING'],
          ['IsBlockchainSynced', blockchainSynced],
          ['IsMasternodeListSynced', mnListSynced],
          ['IsSynced', isSynced],
        ])
      }

      case 'listwallets': {
        assertArity(spec, args, 0, 0)
        const wallets = await this.walletService.getAllWallets()
        return wallets.map((w) => w.label ?? w.walletId)
      }

      case 'getwalletinfo': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const [utxos, history] = await Promise.all([
          this.walletService.getUtxos(wallet.walletId).catch(() => null),
          this.walletService.getTransactions(wallet.walletId).catch(() => null),
        ])
        const sync = this.walletSyncService.getStatus()
        const scanning = sync.walletId === wallet.walletId && (
          sync.phase === 'syncing-headers'
          || sync.phase === 'syncing-cfheaders'
          || sync.phase === 'syncing-cfcheckpt'
          || sync.phase === 'syncing-cfilters'
        )
        const entries: Array<[string, ConsoleJsonValue]> = [
          ['walletname', wallet.label ?? wallet.walletId],
          ['walletid', wallet.walletId],
          ['network', wallet.network],
        ]
        if (utxos) {
          let confirmed = 0n
          let unconfirmed = 0n
          for (const u of utxos) {
            if (u.isLocked) continue
            if (u.confirmations >= 1) confirmed += u.satoshis
            else unconfirmed += u.satoshis
          }
          entries.push(['balance', jsonAmount(confirmed)])
          entries.push(['unconfirmed_balance', jsonAmount(unconfirmed)])
        }
        entries.push(['txcount', jsonNumber(history?.core.length ?? 0)])
        entries.push(['private_keys_enabled', true])
        entries.push([
          'scanning',
          scanning
            ? jsonObject([
                ['phase', sync.phase],
                ['height', jsonNumber(sync.cfilterScanHeight)],
                ['target', jsonNumber(sync.tipHeight)],
              ])
            : false,
        ])
        return jsonObject(entries)
      }

      case 'getbalance': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const utxos = await this.walletService.getUtxos(wallet.walletId)
        const confirmed = utxos
          .filter((u) => !u.isLocked && u.confirmations >= 1)
          .reduce((sum, u) => sum + u.satoshis, 0n)
        return jsonAmount(confirmed)
      }

      case 'getunconfirmedbalance': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const utxos = await this.walletService.getUtxos(wallet.walletId)
        const pending = utxos
          .filter((u) => !u.isLocked && u.confirmations === 0)
          .reduce((sum, u) => sum + u.satoshis, 0n)
        return jsonAmount(pending)
      }

      case 'getbalances': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const utxos = await this.walletService.getUtxos(wallet.walletId)
        let trusted = 0n
        let pending = 0n
        let locked = 0n
        for (const u of utxos) {
          if (u.isLocked) locked += u.satoshis
          else if (u.confirmations >= 1) trusted += u.satoshis
          else pending += u.satoshis
        }
        return jsonObject([
          ['mine', jsonObject([
            ['trusted', jsonAmount(trusted)],
            ['untrusted_pending', jsonAmount(pending)],
            ['locked', jsonAmount(locked)],
          ])],
        ])
      }

      case 'listunspent': {
        assertArity(spec, args, 0, 1)
        const wallet = await this.requireWalletId(walletId)
        const minconf = args[0] != null ? parseConsoleUInt(args[0]) : 1
        const utxos = await this.walletService.getUtxos(wallet.walletId)
        return utxos
          .filter((u) => !u.isLocked && u.confirmations >= minconf)
          .map((u) =>
            jsonObject([
              ['txid', u.txid],
              ['vout', jsonNumber(u.vout)],
              ['address', u.address],
              ['amount', jsonAmount(u.satoshis)],
              ['confirmations', jsonNumber(u.confirmations)],
              ['spendable', !u.collateral],
              ['collateral', u.collateral],
            ]),
          )
      }

      case 'listlockunspent': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const utxos = await this.walletService.getUtxos(wallet.walletId)
        return utxos
          .filter((u) => u.isLocked)
          .map((u) =>
            jsonObject([
              ['txid', u.txid],
              ['vout', jsonNumber(u.vout)],
            ]),
          )
      }

      case 'lockunspent': {
        assertArity(spec, args, 1, 2)
        const wallet = await this.requireWalletId(walletId)
        const unlock = parseConsoleBool(args[0])
        if (args[1] == null) {
          if (!unlock) {
            throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'Invalid parameter, expected outpoints array')
          }
          const locked = (await this.walletService.getUtxos(wallet.walletId)).filter((u) => u.isLocked)
          for (const u of locked) {
            await this.walletService.setUtxoLocked(wallet.walletId, u.txid, u.vout, false)
          }
          return true
        }
        const outpoints = parseConsoleOutpoints(args[1])
        for (const op of outpoints) {
          await this.walletService.setUtxoLocked(wallet.walletId, op.txid, op.vout, !unlock)
        }
        return true
      }

      case 'listtransactions': {
        assertArity(spec, args, 0, 3)
        const wallet = await this.requireWalletId(walletId)
        const labelFilter = args[0] ?? '*'
        const count = args[1] != null ? parseConsoleUInt(args[1]) : 10
        const skip = args[2] != null ? parseConsoleUInt(args[2]) : 0
        const [history, labelMap] = await Promise.all([
          this.walletService.getTransactions(wallet.walletId),
          this.buildLabelMap(wallet.walletId),
        ])
        const sorted = [...history.core].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        const filtered = labelFilter === '*'
          ? sorted
          : sorted.filter((tx) => (labelMap.get(tx.address) ?? null) === labelFilter)
        const end = Math.max(0, filtered.length - skip)
        const start = Math.max(0, end - count)
        return filtered.slice(start, end).map((tx) => formatTransactionJson(tx, labelMap))
      }

      case 'gettransaction': {
        assertArity(spec, args, 1, 1)
        const txid = args[0].trim().toLowerCase()
        if (!isHexHash64(txid)) {
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'txid must be hexadecimal string')
        }
        const wallet = await this.requireWalletId(walletId)
        const [history, labelMap] = await Promise.all([
          this.walletService.getTransactions(wallet.walletId),
          this.buildLabelMap(wallet.walletId),
        ])
        const match = history.core.find((tx) => tx.txid.toLowerCase() === txid)
        if (match) {
          return jsonObject([
            ['amount', jsonAmount(match.transferAmount)],
            ['confirmations', jsonNumber(match.confirmations)],
            ['instantlock', match.instantLocked],
            ['chainlock', match.chainlocked],
            ['blockheight', match.blockHeight > 0 ? jsonNumber(match.blockHeight) : null],
            ['txid', match.txid],
            ['time', jsonNumber(Math.floor(new Date(match.date).getTime() / 1000))],
            ['type', match.type ?? null],
            ['details', [formatTransactionJson(match, labelMap)]],
          ])
        }
        try {
          const remote = await this.walletService.getTransactionByHash(txid, wallet.network)
          return formatTransactionJson(remote, labelMap)
        } catch {
          throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, 'Invalid or non-wallet transaction id.')
        }
      }

      case 'getnewaddress': {
        assertArity(spec, args, 0, 1)
        const wallet = await this.requireWalletId(walletId)
        const address = await this.walletService.addAddress(wallet.walletId, false)
        const label = args[0]?.trim()
        if (label) {
          await this.walletService.setAddressLabel(wallet.walletId, address, label)
        }
        return address
      }

      case 'getaddressesbylabel': {
        assertArity(spec, args, 1, 1)
        const targetLabel = args[0]
        const wallet = await this.requireWalletId(walletId)
        const grouped = await this.walletService.getAddressesByWalletId(wallet.walletId)
        const entries: Array<[string, ConsoleJsonValue]> = []
        for (const row of grouped.receiving) {
          if (row.label === targetLabel) {
            entries.push([row.address, jsonObject([['purpose', 'receive']])])
          }
        }
        for (const row of grouped.change) {
          if (row.label === targetLabel) {
            entries.push([row.address, jsonObject([['purpose', 'change']])])
          }
        }
        return jsonObject(entries)
      }

      case 'listlabels': {
        assertArity(spec, args, 0, 0)
        const wallet = await this.requireWalletId(walletId)
        const grouped = await this.walletService.getAddressesByWalletId(wallet.walletId)
        const labels = new Set<string>()
        for (const row of [...grouped.receiving, ...grouped.change]) {
          if (row.label && row.label.trim() !== '') labels.add(row.label)
        }
        return [...labels].sort((a, b) => a.localeCompare(b))
      }

      case 'setlabel': {
        assertArity(spec, args, 2, 2)
        const wallet = await this.requireWalletId(walletId)
        const address = args[0].trim()
        const label = args[1]
        if (decodeDestination(address, wallet.network).kind === 'invalid') {
          throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, 'Invalid Dash address.')
        }
        const grouped = await this.walletService.getAddressesByWalletId(wallet.walletId)
        const exists = [...grouped.receiving, ...grouped.change].some((row) => row.address === address)
        if (!exists) {
          throw rpcError(RPC_ERROR_CODE.WALLET_ERROR, 'Address does not belong to this wallet.')
        }
        await this.walletService.setAddressLabel(wallet.walletId, address, label)
        return null
      }

      case 'validateaddress': {
        assertArity(spec, args, 1, 1)
        const address = args[0].trim()
        const network = await this.activeNetwork(walletId)
        const dest = decodeDestination(address, network)
        if (dest.kind === 'invalid') {
          return jsonObject([['isvalid', false]])
        }
        const { hex, isScript } = scriptPubKeyForAddress(address, network)
        return jsonObject([
          ['isvalid', true],
          ['address', address],
          ['scriptPubKey', hex],
          ['isscript', isScript],
        ])
      }

      case 'getaddressinfo': {
        assertArity(spec, args, 1, 1)
        const address = args[0].trim()
        const wallet = await this.requireWalletId(walletId)
        const dest = decodeDestination(address, wallet.network)
        if (dest.kind === 'invalid') {
          throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, 'Invalid Dash address.')
        }
        const { hex, isScript } = scriptPubKeyForAddress(address, wallet.network)
        const grouped = await this.walletService.getAddressesByWalletId(wallet.walletId)
        const match = [...grouped.receiving, ...grouped.change].find((row) => row.address === address)
        const entries: Array<[string, ConsoleJsonValue]> = [
          ['address', address],
          ['scriptPubKey', hex],
          ['isscript', isScript],
          ['ismine', match != null],
        ]
        if (match) {
          entries.push(['ischange', match.isChange])
          entries.push(['hdkeypath', match.derivationPath])
          if (match.label) {
            entries.push(['labels', [match.label]])
          } else {
            entries.push(['labels', []])
          }
        }
        return jsonObject(entries)
      }

      case 'signmessage': {
        assertArity(spec, args, 2, 2)
        const wallet = await this.requireWalletId(walletId)
        if (!password) {
          throw new ConsoleCommandError('authRequired', 'Wallet password required to sign message.', RPC_ERROR_CODE.WALLET_UNLOCK_NEEDED, 'signMessage')
        }
        return this.messageSigningService.signMessage(wallet.walletId, args[0], args[1], password)
      }

      case 'verifymessage': {
        assertArity(spec, args, 3, 3)
        const network = await this.activeNetwork(walletId)
        const result = this.messageSigningService.verifyMessage(args[0], args[2], args[1], network)
        if (result.outcome === 'verified') return true
        if (result.outcome === 'notSigned') return false
        if (result.outcome === 'addressNoKey') {
          throw rpcError(RPC_ERROR_CODE.TYPE_ERROR, result.message)
        }
        throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, result.message)
      }

      case 'decoderawtransaction': {
        assertArity(spec, args, 1, 1)
        const hex = args[0].trim()
        if (!isHexString(hex)) {
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'TX decode failed: expected hex string.')
        }
        const network = await this.activeNetwork(walletId)
        try {
          const tx = SDKTransaction.fromHex(hex)
          return formatDecodedRawTx(tx, network)
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error)
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, `TX decode failed: ${detail}`)
        }
      }

      case 'sendrawtransaction': {
        assertArity(spec, args, 1, 1)
        const hex = args[0].trim()
        if (!isHexString(hex)) {
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'TX decode failed: expected hex string.')
        }
        try {
          SDKTransaction.fromHex(hex)
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error)
          throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, `TX decode failed: ${detail}`)
        }
        const broadcast = await this.walletSyncService.broadcastTransaction(hex)
        return broadcast.txid
      }

      case 'decodepsbt':
      case 'combinepsbt':
      case 'finalizepsbt':
        throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, `${method} is not available in this build.`)

      case 'protx': {
        assertArity(spec, args, 1, 2)
        const sub = args[0]
        const network = await this.activeNetwork(walletId)
        if (sub === 'list') {
          const filter = args[1] ?? 'registered'
          if (filter === 'wallet') {
            const wallet = await this.requireWalletId(walletId)
            const mine = await this.masternodeService.getMasternodes(wallet.walletId)
            if (mine == null) {
              throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Masternode list has not arrived yet.')
            }
            return mine.map((node) => node.proTxHash)
          }
          const list = this.walletSyncService.getMasternodeList(network)
          if (list == null) {
            throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Masternode list has not arrived yet.')
          }
          if (filter === 'detailed') {
            return list.map(formatMasternodeJson)
          }
          if (filter === 'valid') {
            return list.filter((node) => node.status !== 'POSE_BANNED').map((node) => node.proTxHash)
          }
          return list.map((node) => node.proTxHash)
        }
        if (sub === 'info') {
          const hash = args[1]?.trim().toLowerCase()
          if (!hash || !isHexHash64(hash)) {
            throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'proTxHash must be a 64-character hex string.')
          }
          const list = this.walletSyncService.getMasternodeList(network)
          if (list == null) {
            throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Masternode list has not arrived yet.')
          }
          const node = list.find((item) => item.proTxHash.toLowerCase() === hash)
          if (!node) {
            throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, `Masternode ${hash} not found.`)
          }
          return formatMasternodeJson(node)
        }
        throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, `Unknown protx subcommand: ${sub}`)
      }

      case 'getgovernanceinfo': {
        assertArity(spec, args, 0, 0)
        const network = await this.activeNetwork(walletId)
        const wallet = await this.requireWalletId(walletId)
        const proposals = await this.governanceService.getProposals(wallet.walletId)
        const cycle = SUPERBLOCK_CYCLE_BLOCKS[network]
        const tipHeight = this.walletSyncService.getStatus().tipHeight
        const nextSuperblock = tipHeight > 0 ? Math.ceil((tipHeight + 1) / cycle) * cycle : cycle
        return jsonObject([
          ['superblockcycle', jsonNumber(cycle)],
          ['lastsuperblock', jsonNumber(Math.max(0, nextSuperblock - cycle))],
          ['nextsuperblock', jsonNumber(nextSuperblock)],
          ['proposalcount', jsonNumber(proposals?.length ?? 0)],
          ['governanceminquorum', jsonNumber(network === 'mainnet' ? 10 : 1)],
        ])
      }

      case 'gobject': {
        assertArity(spec, args, 1, 2)
        const sub = args[0]
        const wallet = await this.requireWalletId(walletId)
        const proposals = await this.governanceService.getProposals(wallet.walletId)
        if (proposals == null) {
          throw rpcError(RPC_ERROR_CODE.MISC_ERROR, 'Governance proposal list has not arrived yet.')
        }
        if (sub === 'count') {
          return jsonObject([
            ['total', jsonNumber(proposals.length)],
            ['proposals', jsonNumber(proposals.length)],
          ])
        }
        if (sub === 'list') {
          const entries: Array<[string, ConsoleJsonValue]> = proposals.map((p) => [
            p.hash,
            jsonObject([
              ['Hash', p.hash],
              ['name', p.name],
              ['url', p.url],
              ['payment_address', p.paymentAddress],
              ['payment_amount', jsonAmount(p.paymentDuffs)],
              ['start_epoch', jsonNumber(p.startEpoch)],
              ['end_epoch', jsonNumber(p.endEpoch)],
              ['CollateralHash', p.collateralHash],
            ]),
          ])
          return jsonObject(entries)
        }
        if (sub === 'get') {
          const hash = args[1]?.trim().toLowerCase()
          if (!hash || !isHexHash64(hash)) {
            throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, 'Governance object hash must be a 64-character hex string.')
          }
          const proposal = proposals.find((p) => p.hash.toLowerCase() === hash)
          if (!proposal) {
            throw rpcError(RPC_ERROR_CODE.INVALID_ADDRESS_OR_KEY, `Governance object ${hash} not found.`)
          }
          const tally = await this.governanceService.getProposalTally(wallet.walletId, proposal.hash).catch(() => null)
          return jsonObject([
            ['Hash', proposal.hash],
            ['name', proposal.name],
            ['url', proposal.url],
            ['payment_address', proposal.paymentAddress],
            ['payment_amount', jsonAmount(proposal.paymentDuffs)],
            ['start_epoch', jsonNumber(proposal.startEpoch)],
            ['end_epoch', jsonNumber(proposal.endEpoch)],
            ['CollateralHash', proposal.collateralHash],
            ['YesCount', jsonNumber(tally?.yes ?? 0)],
            ['NoCount', jsonNumber(tally?.no ?? 0)],
            ['AbstainCount', jsonNumber(tally?.abstain ?? 0)],
          ])
        }
        throw rpcError(RPC_ERROR_CODE.INVALID_PARAMETER, `Unknown gobject subcommand: ${sub}`)
      }

      default:
        throw rpcError(RPC_ERROR_CODE.MISC_ERROR, `${method} is not available in SPV mode.`)
    }
  }
}

export { DUFFS_PER_DASH }
