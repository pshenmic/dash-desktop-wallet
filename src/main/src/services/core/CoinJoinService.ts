import { randomBytes } from 'node:crypto'
import { PrivateKey, Script, Transaction as SDKTransaction } from 'dash-core-sdk'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { utils as sdkUtils } from 'dash-core-sdk'
import type { OPCODES_ENUM } from 'dash-core-sdk/src/constants.js'
import {
  COINJOIN_DENOMINATIONS,
  COINJOIN_MIN_MIXING_BALANCE,
  COINJOIN_SIGHASH_ALL_ANYONECANPAY,
} from '../../constants/coinjoin'
import { DUFFS_PER_DASH } from '../../constants/chain'
import { AddressDAO } from '../../database/AddressDAO'
import { CoinJoinDAO } from '../../database/CoinJoinDAO'
import { WalletDAO } from '../../database/WalletDAO'
import { Preferences } from '../../preferences'
import { WalletProviderFactory } from '../../providers/WalletProviderFactory'
import type {
  CoinJoinBalances,
  CoinJoinSessionInfo,
  CoinJoinSettings,
  CoinJoinSettingsPatch,
  CoinJoinState,
  CoinJoinStatus,
  CoinJoinUtxoRound,
  MixedUtxo,
} from '../../types/CoinJoin'
import {
  averageAnonymizedRounds,
  cappedRounds,
  computeCoinJoinProgress,
  defaultCoinJoinSettings,
  isCollateralAmount,
  isDenominated,
  isFullyMixed,
  normalizedAnonymizedBalance,
  validateCoinJoinSettings,
} from '../../utils/coinjoin'
import { requireWallet } from '../../utils/requireWallet'
import { withUnlockedWallet } from '../../utils/walletSeed'
import { WalletSyncService } from './WalletSyncService'

function randomSaltHex(): string {
  return randomBytes(32).toString('hex')
}

export function signTransactionInputAnyoneCanPay(
  transaction: SDKTransaction,
  index: number,
  privateKey: PrivateKey,
  prevoutScript: Script,
): Uint8Array {
  const clone = SDKTransaction.fromBytes(transaction.bytes())
  clone.inputs = [clone.inputs[index]]
  clone.inputs[0].scriptSig = prevoutScript
  const txBytes = clone.bytes()
  const sighashBytes = new Uint8Array(txBytes.length + 4)
  sighashBytes.set(txBytes)
  new DataView(sighashBytes.buffer).setUint32(txBytes.length, COINJOIN_SIGHASH_ALL_ANYONECANPAY, true)
  const der = secp256k1.sign(sdkUtils.doubleSHA256(sighashBytes), privateKey.key, {
    format: 'der',
    prehash: false,
    lowS: true,
  })
  const signatureWithSighash = new Uint8Array(der.length + 1)
  signatureWithSighash.set(der)
  signatureWithSighash[der.length] = COINJOIN_SIGHASH_ALL_ANYONECANPAY
  const scriptSig = new Script()
  scriptSig.pushOpCode(`OP_PUSHBYTES_${signatureWithSighash.length}` as unknown as OPCODES_ENUM, signatureWithSighash)
  scriptSig.pushOpCode('OP_PUSHBYTES_33', privateKey.getPublicKey().inner)
  return scriptSig.bytes()
}

export class CoinJoinService {
  private unlockedWallets = new Set<string>()
  private lastErrors = new Map<string, string | null>()

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly coinJoinDAO: CoinJoinDAO,
    private readonly addressDAO: AddressDAO,
    private readonly providers: WalletProviderFactory,
    private readonly walletSyncService: WalletSyncService,
    private readonly preferences: Preferences,
  ) {}

  async getSettings(walletId: string): Promise<CoinJoinSettings> {
    await requireWallet(this.walletDAO, walletId)
    const existing = await this.coinJoinDAO.getSettings(walletId)
    if (existing) return existing
    return defaultCoinJoinSettings(walletId, randomSaltHex())
  }

  async setSettings(walletId: string, patch: CoinJoinSettingsPatch): Promise<CoinJoinSettings> {
    await requireWallet(this.walletDAO, walletId)
    const current = await this.getSettings(walletId)
    const next: CoinJoinSettings = {
      walletId,
      enabled: patch.enabled ?? current.enabled,
      targetRounds: patch.targetRounds ?? current.targetRounds,
      targetAmountDuffs: patch.targetAmountDuffs ?? current.targetAmountDuffs,
      multiSession: patch.multiSession ?? current.multiSession,
      parallelSessions: patch.parallelSessions ?? current.parallelSessions,
      denominationCap: patch.denominationCap ?? current.denominationCap,
      denominationGoal: patch.denominationGoal ?? current.denominationGoal,
      saltHex: current.saltHex,
      updatedAt: Date.now(),
    }
    validateCoinJoinSettings(next)
    await this.coinJoinDAO.upsertSettings(next)
    if (!next.enabled && this.unlockedWallets.has(walletId)) {
      await this.stopMixing(walletId)
    }
    return next
  }

  async getStatus(walletId: string): Promise<CoinJoinStatus> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const settings = await this.getSettings(walletId)
    const connectionMode = this.preferences.general.connectionType
    const roundRows = await this.coinJoinDAO.getUtxoRounds(walletId)
    const roundMap = new Map<string, CoinJoinUtxoRound>(
      roundRows.map(row => [`${row.txid.toLowerCase()}:${row.vout}`, row]),
    )

    let totalDuffs = 0n
    let denominatedDuffs = 0n
    let mixedDuffs = 0n
    let partiallyMixedDuffs = 0n
    let collateralDuffs = 0n
    const cappedList: number[] = []
    const normCoins: Array<{ valueDuffs: bigint; rounds: number }> = []

    try {
      const [grouped, utxos] = await Promise.all([
        this.addressDAO.getAddressesByWalletId(walletId),
        this.providers.forWallet(walletId, wallet.network).getWalletUtxos(),
      ])
      const owned = new Set([...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])].map(a => a.address))
      for (const utxo of utxos) {
        if (!owned.has(utxo.address) || utxo.isLocked) continue
        totalDuffs += utxo.satoshis
        const row = roundMap.get(`${utxo.txId.toLowerCase()}:${utxo.vOut}`)
        const isCollateral = row?.isCollateral ?? isCollateralAmount(utxo.satoshis)
        if (isCollateral) {
          collateralDuffs += utxo.satoshis
          continue
        }
        const denom = isDenominated(utxo.satoshis)
        if (!denom) continue
        denominatedDuffs += utxo.satoshis
        const rounds = row?.rounds ?? 0
        if (rounds <= 0) continue
        const capped = cappedRounds(rounds, settings.targetRounds)
        cappedList.push(capped)
        normCoins.push({ valueDuffs: utxo.satoshis, rounds: capped })
        if (isFullyMixed(rounds, settings.targetRounds, utxo.txId, utxo.vOut, settings.saltHex)) {
          mixedDuffs += utxo.satoshis
        } else {
          partiallyMixedDuffs += utxo.satoshis
        }
      }
    } catch {
      // Wallet sync may still be initializing; return zeroed balance snapshot cleanly.
    }

    const anonymizableDuffs = totalDuffs > mixedDuffs + collateralDuffs
      ? totalDuffs - mixedDuffs - collateralDuffs
      : 0n
    const unmixedDuffs = totalDuffs > mixedDuffs + partiallyMixedDuffs + collateralDuffs
      ? totalDuffs - mixedDuffs - partiallyMixedDuffs - collateralDuffs
      : 0n
    const normalizedAnonymizedDuffs = normalizedAnonymizedBalance(normCoins, settings.targetRounds)
    const targetDash = Number(settings.targetAmountDuffs / DUFFS_PER_DASH)
    const progress = computeCoinJoinProgress({
      balanceDuffs: totalDuffs,
      anonymizableDuffs,
      anonymizedDuffs: mixedDuffs,
      denominatedDuffs,
      normalizedAnonymizedDuffs,
      rounds: settings.targetRounds,
      targetDash,
    })

    const balances: CoinJoinBalances = {
      totalDuffs,
      anonymizableDuffs,
      mixedDuffs,
      partiallyMixedDuffs,
      denominatedDuffs,
      unmixedDuffs,
      collateralDuffs,
      normalizedAnonymizedDuffs,
    }

    const runner = this.walletSyncService.getCoinJoinStatus()
    const isRunnerForWallet = runner.walletId === walletId
    const unlockedForMixing = this.unlockedWallets.has(walletId)
    const mixingActive = unlockedForMixing && isRunnerForWallet && runner.active
    const minimumBalanceMet = totalDuffs >= COINJOIN_MIN_MIXING_BALANCE
    const sessions: CoinJoinSessionInfo[] = isRunnerForWallet ? runner.sessions : []
    const lastError = this.lastErrors.get(walletId) ?? (isRunnerForWallet ? runner.lastError : null)

    let state: CoinJoinState
    let statusMessage: string
    if (!settings.enabled) {
      state = 'disabled'
      statusMessage = 'CoinJoin is disabled.'
    } else if (connectionMode === 'rpc') {
      state = 'rpc_mode'
      statusMessage = 'Switch to P2P mode to start mixing.'
    } else if (!minimumBalanceMet) {
      state = 'not_enough_funds'
      statusMessage = 'Not enough funds to mix.'
    } else if (mixingActive) {
      const hasSigning = sessions.some(s => s.state === 'signing')
      state = 'mixing'
      statusMessage = hasSigning ? 'Found enough users, signing…' : 'Mixing in progress…'
    } else if (lastError) {
      state = 'error'
      statusMessage = lastError
    } else {
      state = 'idle'
      statusMessage = 'CoinJoin is idle.'
    }

    return {
      walletId,
      state,
      statusMessage,
      connectionMode,
      unlockedForMixing,
      minimumBalanceDuffs: COINJOIN_MIN_MIXING_BALANCE,
      minimumBalanceMet,
      progress,
      averageRounds: averageAnonymizedRounds(cappedList),
      balances,
      queueSize: isRunnerForWallet ? runner.queueSize : 0,
      submittedDenominations: isRunnerForWallet ? runner.submittedDenominations : [],
      sessions,
      settings,
      lastError,
    }
  }

  async startMixing(walletId: string, password: string): Promise<CoinJoinStatus> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const settings = await this.getSettings(walletId)
    if (!settings.enabled) {
      throw new Error('Enable CoinJoin in settings before starting mixing')
    }

    await withUnlockedWallet(this.walletDAO, walletId, password, async () => true)

    if (this.preferences.general.connectionType !== 'p2p') {
      throw new Error('CoinJoin mixing requires P2P connection mode')
    }

    const [grouped, utxos] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(walletId),
      this.providers.forWallet(walletId, wallet.network).getWalletUtxos(),
    ])
    const owned = new Set([...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])].map(a => a.address))
    const spendableTotal = utxos
      .filter(u => owned.has(u.address) && !u.isLocked)
      .reduce((sum, u) => sum + u.satoshis, 0n)
    if (spendableTotal < COINJOIN_MIN_MIXING_BALANCE) {
      throw new Error('Not enough funds to mix. At least 0.00140001 DASH is required.')
    }

    // Persist settings row on first start so the per-wallet salt remains stable.
    await this.coinJoinDAO.upsertSettings({ ...settings, updatedAt: Date.now() })

    this.lastErrors.set(walletId, null)
    this.unlockedWallets.add(walletId)
    this.walletSyncService.startCoinJoin({
      walletId,
      targetRounds: settings.targetRounds,
      multiSession: settings.multiSession,
      parallelSessions: settings.parallelSessions,
      denominations: [...COINJOIN_DENOMINATIONS],
    })
    return this.getStatus(walletId)
  }

  async stopMixing(walletId: string): Promise<CoinJoinStatus> {
    await requireWallet(this.walletDAO, walletId)
    this.unlockedWallets.delete(walletId)
    this.walletSyncService.stopCoinJoin(walletId)
    return this.getStatus(walletId)
  }

  async getMixedUtxos(walletId: string): Promise<MixedUtxo[]> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const settings = await this.getSettings(walletId)
    const [grouped, utxos, roundRows] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(walletId),
      this.providers.forWallet(walletId, wallet.network).getWalletUtxos(),
      this.coinJoinDAO.getUtxoRounds(walletId),
    ])
    const owned = new Set([...grouped.receiving, ...grouped.change, ...(grouped.dashPay ?? [])].map(a => a.address))
    const roundMap = new Map<string, CoinJoinUtxoRound>(
      roundRows.map(row => [`${row.txid.toLowerCase()}:${row.vout}`, row]),
    )

    const result: MixedUtxo[] = []
    for (const utxo of utxos) {
      if (!owned.has(utxo.address) || utxo.isLocked) continue
      const row = roundMap.get(`${utxo.txId.toLowerCase()}:${utxo.vOut}`)
      if (!row || row.isCollateral || row.rounds <= 0) continue
      result.push({
        txid: utxo.txId,
        vout: utxo.vOut,
        satoshis: utxo.satoshis,
        address: utxo.address,
        height: utxo.height,
        timestamp: utxo.timestamp,
        confirmations: utxo.confirmations,
        isLocked: utxo.isLocked,
        denominationDuffs: row.denominationDuffs,
        rounds: row.rounds,
        isFullyMixed: isFullyMixed(row.rounds, settings.targetRounds, utxo.txId, utxo.vOut, settings.saltHex),
        isCollateral: false,
      })
    }
    return result
  }

  forgetWallet(walletId: string): void {
    this.unlockedWallets.delete(walletId)
    this.lastErrors.delete(walletId)
    this.walletSyncService.stopCoinJoin(walletId)
  }
}
