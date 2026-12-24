import { BrowserWindow, dialog } from 'electron'
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { bytesToHex } from '@noble/hashes/utils.js'
import { PrivateKey } from 'dash-core-sdk'
import { KeyPairController } from 'dash-platform-sdk/src/keyPair/index.js'
import { MASTERNODE_KEY_WINDOW } from '../../constants/addresses'
import { MAX_BROADCAST_FEE_PER_KB, MAX_PSBT_BYTES } from '../../constants/psbt'
import { AddressDAO } from '../../database/AddressDAO'
import { MasternodeKeyDAO } from '../../database/MasternodeKeyDAO'
import { TransactionDAO } from '../../database/TransactionDAO'
import { WalletDAO } from '../../database/WalletDAO'
import { Preferences } from '../../preferences'
import { WalletProviderFactory } from '../../providers/WalletProviderFactory'
import { CoreSpendSource } from '../../types/CoinSelection'
import { CoreRecipient } from '../../types/CoreTransaction'
import { Network } from '../../types/Network'
import {
  BroadcastPsbtResult,
  CreatePsbtInputData,
  CreatePsbtResult,
  DecodePsbtResult,
  FinalizePsbtResult,
  Psbt,
  PsbtFileResult,
  PsbtKeyRole,
  SignPsbtResult,
} from '../../types/Psbt'
import { SigningKey } from '../../types/SigningKey'
import { Wallet } from '../../types/Wallet'
import { coreFeeDuffsFor } from '../../utils/coreFeeRate'
import { coreSDK } from '../../utils/coreSDK'
import { derivePath256 } from '../../utils/dashPayKeys'
import { decryptImportedKey } from '../../utils/importedKeyEncryption'
import { masternodeKeyDeriver } from '../../utils/masternodeKeys'
import {
  analyzePsbt,
  combinePsbts,
  computeTxid,
  createUnsignedPsbt,
  extractP2pkhHash,
  finalizePsbt,
  isInputComplete,
  isSpecialTx,
  parsePsbt,
  parseRawTx,
  psbtToBase64,
  psbtToHex,
  scriptToAddress,
  serializePsbt,
  signPsbtInput,
  spentOutputOf,
} from '../../utils/psbt'
import { requireWallet } from '../../utils/requireWallet'
import { requireCoreRecipients, selectTransferInputs } from '../../utils/transferInputs'
import { withUnlockedWallet } from '../../utils/walletSeed'
import { CoreTransactionService } from './CoreTransactionService'
import { WalletSyncService } from './WalletSyncService'

interface WalletPsbtContext {
  network: Network
  ownedRoles: Map<string, PsbtKeyRole>
  signableAddresses: Set<string>
  signingKeys: Map<string, SigningKey>
  lockedOutpoints: Set<string>
}

export class PsbtService {
  private readonly keyPair = new KeyPairController()
  private readonly broadcastStates = new Map<string, 'pending' | 'sent' | 'unknown'>()

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly addressDAO: AddressDAO,
    private readonly masternodeKeyDAO: MasternodeKeyDAO,
    private readonly transactionDAO: TransactionDAO,
    private readonly providers: WalletProviderFactory,
    private readonly coreTransactionService: CoreTransactionService,
    private readonly walletSyncService: WalletSyncService,
    private readonly preferences: Preferences,
  ) {}

  async createPsbt(
    walletId: string,
    recipients: CoreRecipient[],
    source?: CoreSpendSource,
    changeTo?: string,
  ): Promise<CreatePsbtResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const amountDuffs = requireCoreRecipients(recipients)
    const outputs = recipients.map(recipient => ({
      ...recipient,
      recipientType: this.coreTransactionService.classifyAddress(recipient.address, wallet.network),
    }))
    if (changeTo != null) {
      this.coreTransactionService.requireChangeAddress(changeTo, wallet.network)
    }

    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const provider = this.providers.forWallet(walletId, wallet.network)
    await provider.ensureReady()
    const { coreFeeMultiplier } = this.preferences.general
    const { transferInputs, inputTotal, changeAddress, feeDuffs } = selectTransferInputs(
      grouped,
      await this.providers.spendableUtxos(walletId, wallet.network, source),
      amountDuffs,
      inputsCount => coreFeeDuffsFor(coreFeeMultiplier, inputsCount, outputs.length, true),
      source,
      changeTo,
    )

    const unsignedTx = this.coreTransactionService.buildTransfer({
      inputs: transferInputs,
      outputs,
      changeAddress,
      inputTotal,
      feeDuffs,
    })
    const rawTxBytes = Uint8Array.from(unsignedTx.bytes())

    const uniquePrevTxids = [...new Set(transferInputs.map(inp => inp.txId))]
    const prevTxBytesByTxid = new Map<string, Uint8Array>()
    await Promise.all(uniquePrevTxids.map(async (txid) => {
      const { transaction } = await coreSDK(wallet.network).getTransaction(txid)
      prevTxBytesByTxid.set(txid, Uint8Array.from(transaction))
    }))

    const inputData: CreatePsbtInputData[] = transferInputs.map(inp => {
      const prevTxBytes = prevTxBytesByTxid.get(inp.txId)
      if (prevTxBytes == null) {
        throw new Error(`Unable to fetch previous transaction ${inp.txId}`)
      }
      return { prevTxBytes }
    })

    const psbt = createUnsignedPsbt(rawTxBytes, inputData)
    const context = await this.buildWalletContext(wallet)
    const analysis = analyzePsbt(psbt, context)
    const psbtBytes = serializePsbt(psbt)

    return {
      psbtBase64: psbtToBase64(psbt),
      psbtHex: bytesToHex(psbtBytes),
      psbtBytes,
      unsignedTxid: analysis.unsignedTxid,
      analysis,
    }
  }

  async decodePsbt(walletId: string | null, input: string | Uint8Array): Promise<DecodePsbtResult> {
    const psbt = parsePsbt(input)
    const analysis = await this.analyzeForWallet(walletId, psbt)
    const psbtBytes = serializePsbt(psbt)
    return {
      psbtBase64: psbtToBase64(psbt),
      psbtHex: psbtToHex(psbt),
      psbtBytes,
      analysis,
    }
  }

  async signPsbt(walletId: string, input: string | Uint8Array, password: string): Promise<SignPsbtResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const psbt = parsePsbt(input)
    const tx = parseRawTx(psbt.unsignedTx)
    if (isSpecialTx(tx)) {
      throw new Error('Special transactions cannot be signed as PSBTs')
    }

    const context = await this.buildWalletContext(wallet)
    const preAnalysis = analyzePsbt(psbt, context)
    if (preAnalysis.feeDuffs == null) {
      throw new Error('Cannot sign PSBT: an input is missing its verified previous transaction')
    }

    const signedCount = await withUnlockedWallet(this.walletDAO, walletId, password, async ({ seed }) => {
      const hdKey = this.keyPair.seedToHdKey(seed, wallet.network)
      let signed = 0

      for (let i = 0; i < psbt.inputs.length; i++) {
        if (isInputComplete(psbt, tx, i)) continue
        const spent = spentOutputOf(psbt, i, tx)
        if (spent == null || extractP2pkhHash(spent.scriptPubKey) == null) continue
        const address = scriptToAddress(spent.scriptPubKey, wallet.network)
        if (address == null) continue
        const signingKey = context.signingKeys.get(address)
        if (signingKey == null) continue

        if (signingKey.kind === 'imported') {
          const secret = await this.masternodeKeyDAO.getImportedKeySecret(walletId, signingKey.role, signingKey.address)
          if (secret == null) continue
          const privateKey = PrivateKey.fromWIF(decryptImportedKey(secret, seed))
          const keyBytes = Uint8Array.from(privateKey.bytes())
          try {
            if (signPsbtInput(psbt, i, keyBytes, privateKey.compressed)) signed += 1
          } finally {
            keyBytes.fill(0)
          }
          continue
        }

        const derived = derivePath256(hdKey, signingKey.path)
        if (derived.privateKey == null) continue
        const keyBytes = Uint8Array.from(derived.privateKey)
        try {
          if (signPsbtInput(psbt, i, keyBytes, true)) signed += 1
        } finally {
          keyBytes.fill(0)
        }
      }

      return signed
    })

    const analysis = analyzePsbt(psbt, context)
    const psbtBytes = serializePsbt(psbt)
    return {
      psbtBase64: psbtToBase64(psbt),
      psbtHex: psbtToHex(psbt),
      psbtBytes,
      signedCount,
      complete: analysis.status === 'complete',
      analysis,
    }
  }

  async combinePsbts(walletId: string | null, inputs: Array<string | Uint8Array>): Promise<DecodePsbtResult> {
    if (inputs.length < 2) {
      throw new Error('Provide at least two PSBTs to combine')
    }
    const parsed = inputs.map(item => parsePsbt(item))
    const merged = combinePsbts(parsed)
    const analysis = await this.analyzeForWallet(walletId, merged)
    const psbtBytes = serializePsbt(merged)
    return {
      psbtBase64: psbtToBase64(merged),
      psbtHex: psbtToHex(merged),
      psbtBytes,
      analysis,
    }
  }

  async finalizePsbt(walletId: string | null, input: string | Uint8Array): Promise<FinalizePsbtResult> {
    const psbt = parsePsbt(input)
    const result = finalizePsbt(psbt)
    const analysis = await this.analyzeForWallet(walletId, result.psbt)
    const psbtBytes = serializePsbt(result.psbt)
    return {
      psbtBase64: psbtToBase64(result.psbt),
      psbtHex: psbtToHex(result.psbt),
      psbtBytes,
      complete: result.complete,
      rawTxHex: result.rawTxHex,
      txid: result.txid,
      analysis,
    }
  }

  async broadcastPsbt(walletId: string, input: string | Uint8Array): Promise<BroadcastPsbtResult> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    const psbt = parsePsbt(input)
    const unsignedTxid = computeTxid(psbt.unsignedTx)

    const existing = this.broadcastStates.get(unsignedTxid)
    if (existing === 'pending') {
      throw new Error('This PSBT is already being broadcast')
    }
    if (existing === 'sent') {
      throw new Error('This PSBT was already broadcast in this session')
    }
    if (existing === 'unknown') {
      throw new Error('Previous broadcast outcome for this PSBT is unknown')
    }

    const context = await this.buildWalletContext(wallet)
    const preAnalysis = analyzePsbt(psbt, context)
    if (preAnalysis.feeDuffs == null) {
      throw new Error('Cannot broadcast PSBT: an input is missing its verified previous transaction')
    }

    const finalized = finalizePsbt(psbt)
    if (!finalized.complete || finalized.rawTxHex == null) {
      throw new Error('PSBT is not fully signed and cannot be broadcast')
    }

    const rawSize = BigInt(finalized.rawTxHex.length / 2)
    const feeRatePerKb = rawSize > 0n ? (preAnalysis.feeDuffs * 1000n) / rawSize : 0n
    if (feeRatePerKb > MAX_BROADCAST_FEE_PER_KB) {
      throw new Error(`Fee rate (${feeRatePerKb} duffs/kB) exceeds the safety limit of ${MAX_BROADCAST_FEE_PER_KB} duffs/kB`)
    }

    this.broadcastStates.set(unsignedTxid, 'pending')
    try {
      const broadcast = await this.walletSyncService.broadcastTransaction(finalized.rawTxHex)
      this.broadcastStates.set(unsignedTxid, 'sent')
      return {
        txid: broadcast.txid,
        unsignedTxid,
        peersAcked: broadcast.peersDelivered.length,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (/no peers|not connected|rejected/i.test(message)) {
        this.broadcastStates.delete(unsignedTxid)
      } else {
        this.broadcastStates.set(unsignedTxid, 'unknown')
      }
      throw error
    }
  }

  async openPsbtFile(): Promise<PsbtFileResult | null> {
    const owner = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const options = {
      title: 'Open PSBT File',
      properties: ['openFile' as const],
      filters: [
        { name: 'PSBT Files', extensions: ['psbt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null

    const filePath = result.filePaths[0]
    const fileStat = await stat(filePath)
    if (fileStat.size >= MAX_PSBT_BYTES) {
      throw new Error(`PSBT file exceeds maximum size of ${MAX_PSBT_BYTES} bytes`)
    }
    const buf = await readFile(filePath)
    return {
      name: path.basename(filePath),
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice(),
    }
  }

  async savePsbtFile(bytes: Uint8Array, suggestedName: string): Promise<boolean> {
    const owner = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const defaultName = suggestedName.trim() !== '' ? suggestedName : 'transaction.psbt'
    const options = {
      title: 'Save PSBT File',
      defaultPath: defaultName,
      filters: [
        { name: 'PSBT Files', extensions: ['psbt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    }
    const result = owner
      ? await dialog.showSaveDialog(owner, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return false

    const targetPath = result.filePath
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`
    try {
      await writeFile(tmpPath, bytes)
      await rename(tmpPath, targetPath)
      return true
    } catch (error) {
      await unlink(tmpPath).catch(() => {})
      throw error
    }
  }

  private async analyzeForWallet(walletId: string | null, psbt: Psbt) {
    if (walletId == null) {
      const selected = await this.walletDAO.getSelectedWallet()
      return analyzePsbt(psbt, { network: selected?.network ?? 'mainnet' })
    }
    const wallet = await this.walletDAO.getWalletById(walletId)
    if (wallet == null) {
      return analyzePsbt(psbt, { network: 'mainnet' })
    }
    const context = await this.buildWalletContext(wallet)
    return analyzePsbt(psbt, context)
  }

  private async buildWalletContext(wallet: Wallet): Promise<WalletPsbtContext> {
    const [grouped, keys, imported, locked] = await Promise.all([
      this.addressDAO.getAddressesByWalletId(wallet.walletId),
      this.walletDAO.getMasternodeKeys(wallet.walletId),
      this.masternodeKeyDAO.getImportedKeys(wallet.walletId),
      this.transactionDAO.getLockedOutpoints(wallet.walletId),
    ])

    const ownedRoles = new Map<string, PsbtKeyRole>()
    const signableAddresses = new Set<string>()
    const signingKeys = new Map<string, SigningKey>()

    for (const row of grouped.receiving) {
      ownedRoles.set(row.address, 'wallet')
      signableAddresses.add(row.address)
      signingKeys.set(row.address, { kind: 'derived', address: row.address, path: row.derivationPath, role: 'wallet' })
    }
    for (const row of grouped.change) {
      ownedRoles.set(row.address, 'change')
      signableAddresses.add(row.address)
      signingKeys.set(row.address, { kind: 'derived', address: row.address, path: row.derivationPath, role: 'wallet' })
    }
    for (const row of grouped.dashPay ?? []) {
      ownedRoles.set(row.address, 'dashpay')
      signableAddresses.add(row.address)
      signingKeys.set(row.address, { kind: 'derived', address: row.address, path: row.derivationPath, role: 'wallet' })
    }

    if (keys != null) {
      for (const role of ['owner', 'voting', 'collateral'] as const) {
        const deriver = masternodeKeyDeriver(keys, wallet.network, role)
        for (let index = 0; index < MASTERNODE_KEY_WINDOW.gapLimit; index++) {
          const derived = deriver.derive(index)
          if (!ownedRoles.has(derived.address)) {
            ownedRoles.set(derived.address, role)
          }
          signableAddresses.add(derived.address)
          if (!signingKeys.has(derived.address)) {
            signingKeys.set(derived.address, {
              kind: 'derived',
              address: derived.address,
              path: derived.derivationPath,
              role,
            })
          }
        }
      }
    }

    for (const key of imported) {
      if (!key.hasPrivateKey || (key.role !== 'owner' && key.role !== 'voting')) continue
      if (!ownedRoles.has(key.publicKey)) {
        ownedRoles.set(key.publicKey, key.role)
      }
      signableAddresses.add(key.publicKey)
      if (!signingKeys.has(key.publicKey)) {
        signingKeys.set(key.publicKey, {
          kind: 'imported',
          address: key.publicKey,
          path: null,
          role: key.role,
        })
      }
    }

    const lockedOutpoints = new Set(locked.map(outpoint => `${outpoint.txid}:${outpoint.vout}`))
    return {
      network: wallet.network,
      ownedRoles,
      signableAddresses,
      signingKeys,
      lockedOutpoints,
    }
  }
}
