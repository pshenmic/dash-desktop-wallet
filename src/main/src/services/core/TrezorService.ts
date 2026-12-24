import { randomBytes } from 'node:crypto'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { CORE_ADDRESS_WINDOW } from '../../constants/addresses'
import {
  TREZOR_CLEANUP_TIMEOUT_MS,
  TREZOR_COIN_CONFIG,
  TREZOR_FAILURE,
  TREZOR_MAX_EXCHANGE_STEPS,
  TREZOR_MAX_SIGNED_TX_BYTES,
  TREZOR_MAX_UNLOCK_STEPS,
  TREZOR_MSG,
  TREZOR_PACKET_TIMEOUT_MS,
  TREZOR_PIN_KIND_CURRENT,
  TREZOR_PROMPT_TIMEOUT_MS,
  TREZOR_SESSION_TIMEOUT_MS,
  TREZOR_TX_REQ,
} from '../../constants/trezor'
import { AddressDAO } from '../../database/AddressDAO'
import { WalletDAO } from '../../database/WalletDAO'
import type { Address } from '../../types/Address'
import type { Network } from '../../types/Network'
import type {
  HardwareDeviceType,
  TrezorDiscoveryResult,
  TrezorFeatures,
  TrezorLink,
  TrezorOperationKind,
  TrezorPairResult,
  TrezorPromptKind,
  TrezorPromptState,
  TrezorSignTransactionResult,
  TrezorTransport,
  TrezorTxRequest,
  TrezorVerifyAddressResult,
} from '../../types/Trezor'
import type { Wallet } from '../../types/Wallet'
import { coreAccountPath, coreAddressDeriver, deriveCorePublicKey } from '../../utils/addressDiscovery'
import { encodeBase64, verifyMessage } from '../../utils/messageSigning'
import {
  extractP2pkhHash,
  parsePsbt,
  parseRawTx,
  psbtToBase64,
  psbtToHex,
  scriptToAddress,
  serializePsbt,
  spentOutputOf,
} from '../../utils/psbt'
import { requireWallet } from '../../utils/requireWallet'
import {
  TrezorError,
  answerTxRequest,
  assertAccountAddressPath,
  buildSignTxPlan,
  checkTrezorFeatures,
  dechunkPackets,
  decodeAddress,
  decodeFailure,
  decodeFeatures,
  decodeMessageSignature,
  decodePinMatrixRequest,
  decodePublicKey,
  decodeTxRequest,
  deriveAccountFingerprintHex,
  encodeGetAddress,
  encodeGetPublicKey,
  encodeInitialize,
  encodePassphraseAck,
  encodePinMatrixAck,
  encodeSignMessage,
  encodeSignTx,
  encodeTxAck,
  frameMessage,
  normalizeTrezorXpub,
  parseFirstPacketHeader,
  trezorModelLabel,
  validatePairPassphrase,
  validatePinPositions,
  validateTrezorMessage,
  normalizeTrezorPassphrase,
  verifySignedTxLocally,
} from '../../utils/trezorProto'
import { UdpEmulatorTransport } from './trezorTransport'

interface PendingPromptResolver {
  promptId: string
  kind: TrezorPromptKind
  resolve: (value: string) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

interface UnlockState {
  pin: boolean
  passphrase: boolean
  pairing: boolean
  asked: boolean
  onDevice: boolean
}

const IDLE_PROMPT: TrezorPromptState = {
  active: false,
  operationId: null,
  operation: null,
  promptId: null,
  kind: null,
  deviceModel: null,
  deviceLabel: null,
  address: null,
  message: null,
  deadlineMs: null,
  error: null,
}

export class TrezorService {
  private transport: TrezorTransport
  private activeOperationId: string | null = null
  private cancelled = false
  private promptState: TrezorPromptState = { ...IDLE_PROMPT }
  private pendingPrompt: PendingPromptResolver | null = null
  private onWalletPaired?: (walletId: string) => Promise<void> | void
  private readonly allowEmulator: boolean

  constructor(
    private readonly walletDAO: WalletDAO,
    private readonly addressDAO: AddressDAO,
    options?: {
      transport?: TrezorTransport
      allowEmulator?: boolean
      onWalletPaired?: (walletId: string) => Promise<void> | void
    },
  ) {
    this.transport = options?.transport ?? new UdpEmulatorTransport()
    this.allowEmulator = options?.allowEmulator ?? true
    this.onWalletPaired = options?.onWalletPaired
  }

  setTransportForTests(transport: TrezorTransport): void {
    this.transport = transport
  }

  async listConnectedDevices(): Promise<TrezorDiscoveryResult> {
    const devices = await this.transport.listDevices()
    return {
      devices,
      usbDriverAvailable: this.transport.usbDriverAvailable,
      notice: this.transport.notice,
    }
  }

  getPromptState(): TrezorPromptState {
    return { ...this.promptState }
  }

  submitPin(promptId: string, positions: string): void {
    const pending = this.pendingPrompt
    if (pending == null || pending.promptId !== promptId || pending.kind !== 'pin') {
      throw new TrezorError('invalid_input', 'No active PIN prompt.')
    }
    const validated = validatePinPositions(positions)
    this.clearPendingPrompt()
    this.updatePrompt({ kind: 'confirm_device', promptId: null, address: null, message: 'Checking PIN on Trezor…' })
    pending.resolve(validated)
  }

  submitPassphrase(promptId: string, passphrase: string, confirmation?: string | null): void {
    const pending = this.pendingPrompt
    if (
      pending == null
      || pending.promptId !== promptId
      || (pending.kind !== 'passphrase' && pending.kind !== 'pair_passphrase')
    ) {
      throw new TrezorError('invalid_input', 'No active passphrase prompt.')
    }
    const value = pending.kind === 'pair_passphrase'
      ? validatePairPassphrase(passphrase, confirmation)
      : normalizeTrezorPassphrase(passphrase)
    this.clearPendingPrompt()
    this.updatePrompt({ kind: 'confirm_device', promptId: null, address: null, message: 'Unlocking on Trezor…' })
    pending.resolve(value)
  }

  cancelRequest(promptId?: string | null): void {
    if (promptId != null && this.pendingPrompt != null && this.pendingPrompt.promptId !== promptId) {
      return
    }
    this.cancelled = true
    const pending = this.pendingPrompt
    this.clearPendingPrompt()
    if (pending) {
      pending.reject(new TrezorError('cancelled'))
    }
    this.promptState = { ...IDLE_PROMPT }
  }

  async pairWallet(network: Network, label?: string | null): Promise<TrezorPairResult> {
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new TrezorError('unsupported')
    }
    const walletLabel = label?.trim() ? label.trim() : null

    return this.runSession('pair', network, null, async (session) => {
      const accountPath = TREZOR_COIN_CONFIG[network].accountPath
      const firstPath = [...accountPath, 0, 0]
      const firstAddress = coreAddressDeriver(session.coreXpub, network, false).derive(0).address

      this.updatePrompt({
        kind: 'pair_address',
        promptId: null,
        address: firstAddress,
        message: 'Compare the full address with your Trezor screen and confirm on the device.',
      })

      const shown = await session.call(
        TREZOR_MSG.GET_ADDRESS,
        encodeGetAddress({
          addressN: firstPath,
          coinName: TREZOR_COIN_CONFIG[network].coinName,
          showDisplay: true,
        }),
        TREZOR_MSG.ADDRESS,
      )
      const decodedAddress = decodeAddress(shown)
      if (decodedAddress.address !== firstAddress) {
        throw new TrezorError('mismatch')
      }

      const walletId = randomBytes(4).toString('hex')
      const resolvedLabel = walletLabel ?? trezorModelLabel(session.model)
      await this.walletDAO.saveHardwareWallet({
        walletId,
        network,
        label: resolvedLabel,
        coreXpub: session.coreXpub,
        deviceType: session.model,
        deviceFingerprint: session.fingerprint,
      })

      const addresses: Address[] = []
      for (const isChange of [false, true]) {
        const deriver = coreAddressDeriver(session.coreXpub, network, isChange)
        for (let index = 0; index < CORE_ADDRESS_WINDOW.gapLimit; index++) {
          const derived = deriver.derive(index)
          addresses.push({
            walletId,
            accountId: 0,
            address: derived.address,
            derivationPath: derived.derivationPath,
            index,
            isChange,
            isUsed: false,
            label: null,
          })
        }
      }
      await this.addressDAO.insertAddresses(addresses)

      if (this.onWalletPaired) {
        await this.onWalletPaired(walletId)
      }

      return {
        walletId,
        network,
        label: resolvedLabel,
        deviceType: session.model,
        deviceFingerprint: session.fingerprint,
        firstAddress,
        coreXpub: session.coreXpub,
      }
    })
  }

  async verifyAddress(walletId: string, addressIndex: number): Promise<TrezorVerifyAddressResult> {
    const wallet = await this.requireHardwareWallet(walletId)
    if (!Number.isInteger(addressIndex) || addressIndex < 0) {
      throw new TrezorError('invalid_input', 'Invalid address index.')
    }
    const derived = coreAddressDeriver(wallet.coreXpub!, wallet.network, false).derive(addressIndex)
    const addressN = assertAccountAddressPath(derived.derivationPath, wallet.network)

    return this.runSession('verify_address', wallet.network, wallet.coreXpub!, async (session) => {
      this.updatePrompt({
        kind: 'pair_address',
        promptId: null,
        address: derived.address,
        message: 'Confirm this address matches your Trezor screen.',
      })
      const payload = await session.call(
        TREZOR_MSG.GET_ADDRESS,
        encodeGetAddress({
          addressN,
          coinName: TREZOR_COIN_CONFIG[wallet.network].coinName,
          showDisplay: true,
        }),
        TREZOR_MSG.ADDRESS,
      )
      const shown = decodeAddress(payload)
      if (shown.address !== derived.address) {
        throw new TrezorError('mismatch')
      }
      return {
        address: derived.address,
        derivationPath: derived.derivationPath,
        verified: true,
      }
    })
  }

  async signTransaction(walletId: string, psbtInput: string | Uint8Array): Promise<TrezorSignTransactionResult> {
    const wallet = await this.requireHardwareWallet(walletId)
    const psbt = parsePsbt(psbtInput)
    const tx = parseRawTx(psbt.unsignedTx)
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const byAddress = new Map<string, { path: string; isChange: boolean; index: number }>()
    for (const row of grouped.receiving) {
      byAddress.set(row.address, { path: row.derivationPath, isChange: false, index: row.index })
    }
    for (const row of grouped.change) {
      byAddress.set(row.address, { path: row.derivationPath, isChange: true, index: row.index })
    }

    const inputPaths: string[] = []
    const inputPubkeys: Uint8Array[] = []
    for (let i = 0; i < tx.inputs.length; i++) {
      const spent = spentOutputOf(psbt, i, tx)
      if (spent == null || extractP2pkhHash(spent.scriptPubKey) == null) {
        throw new TrezorError('unsupported', `Input #${i} must be a standard P2PKH output from this wallet.`)
      }
      const address = scriptToAddress(spent.scriptPubKey, wallet.network)
      const match = address ? byAddress.get(address) : undefined
      if (!match) {
        throw new TrezorError('unsupported', `Input #${i} does not belong to this Trezor wallet.`)
      }
      inputPaths.push(match.path)
      inputPubkeys.push(deriveCorePublicKey(wallet.coreXpub!, wallet.network, match.isChange, match.index))
    }

    let changeOutputIndex: number | null = null
    let changePath: string | null = null
    if (tx.outputs.length > 1) {
      for (let i = 0; i < tx.outputs.length; i++) {
        const address = scriptToAddress(tx.outputs[i].scriptPubKey, wallet.network)
        const match = address ? byAddress.get(address) : undefined
        if (match?.isChange) {
          changeOutputIndex = i
          changePath = match.path
          break
        }
      }
    }

    const plan = buildSignTxPlan({
      psbt,
      network: wallet.network,
      inputPaths,
      inputPubkeys,
      changeOutputIndex,
      changePath,
    })

    return this.runSession('sign_tx', wallet.network, wallet.coreXpub!, async (session) => {
      this.updatePrompt({
        kind: 'confirm_device',
        promptId: null,
        address: null,
        message: 'Confirm recipients, amounts, and fee on your Trezor.',
      })

      const signatures: Array<Uint8Array | null> = new Array(plan.inputPubkeys.length).fill(null)
      const serializedParts: Uint8Array[] = []
      let totalSerialized = 0

      let reqPayload = await session.call(TREZOR_MSG.SIGN_TX, encodeSignTx(plan.request), TREZOR_MSG.TX_REQUEST)
      let finished = false

      for (let step = 0; step < TREZOR_MAX_EXCHANGE_STEPS; step++) {
        const txRequest: TrezorTxRequest = decodeTxRequest(reqPayload)
        if (txRequest.serialized != null) {
          if (txRequest.serialized.serializedTx != null && txRequest.serialized.serializedTx.length > 0) {
            totalSerialized += txRequest.serialized.serializedTx.length
            if (totalSerialized > TREZOR_MAX_SIGNED_TX_BYTES) {
              throw new TrezorError('protocol', 'Signed transaction exceeded maximum size.')
            }
            serializedParts.push(txRequest.serialized.serializedTx)
          }
          const sigIndex = txRequest.serialized.signatureIndex
          const sigBytes = txRequest.serialized.signature
          if (sigIndex != null && sigBytes != null) {
            if (sigIndex < 0 || sigIndex >= signatures.length || signatures[sigIndex] != null) {
              throw new TrezorError('protocol', 'Invalid or duplicate signature index from Trezor.')
            }
            signatures[sigIndex] = sigBytes
          } else if (sigIndex != null || sigBytes != null) {
            throw new TrezorError('protocol', 'Incomplete signature chunk from Trezor.')
          }
        }

        if (txRequest.requestType === TREZOR_TX_REQ.TXFINISHED) {
          finished = true
          break
        }
        const ackBody = answerTxRequest(plan, txRequest)
        reqPayload = await session.call(TREZOR_MSG.TX_ACK, encodeTxAck(ackBody), TREZOR_MSG.TX_REQUEST)
      }

      if (!finished) {
        throw new TrezorError('protocol', 'Trezor SignTx exchange did not finish.')
      }

      const deviceSerializedTx = new Uint8Array(totalSerialized)
      let offset = 0
      for (const part of serializedParts) {
        deviceSerializedTx.set(part, offset)
        offset += part.length
      }

      const verified = verifySignedTxLocally({
        psbt,
        inputPubkeys: plan.inputPubkeys,
        derSignatures: signatures,
        deviceSerializedTx,
      })
      const psbtBytes = serializePsbt(verified.psbt)
      return {
        psbtBase64: psbtToBase64(verified.psbt),
        psbtHex: psbtToHex(verified.psbt),
        psbtBytes,
        rawTxHex: verified.rawTxHex,
        txid: verified.txid,
        signedCount: plan.inputPubkeys.length,
      }
    })
  }

  async signMessage(walletId: string, address: string, message: string): Promise<string> {
    const wallet = await this.requireHardwareWallet(walletId)
    const msgBytes = validateTrezorMessage(message)
    const trimmedAddress = address.trim()
    const grouped = await this.addressDAO.getAddressesByWalletId(walletId)
    const match = [...grouped.receiving, ...grouped.change].find(row => row.address === trimmedAddress)
    if (!match) {
      throw new TrezorError('unsupported', 'Address does not belong to this Trezor wallet.')
    }
    const addressN = assertAccountAddressPath(match.derivationPath, wallet.network)

    return this.runSession('sign_message', wallet.network, wallet.coreXpub!, async (session) => {
      this.updatePrompt({
        kind: 'confirm_device',
        promptId: null,
        address: trimmedAddress,
        message: 'Confirm the message on your Trezor device.',
      })
      const payload = await session.call(
        TREZOR_MSG.SIGN_MESSAGE,
        encodeSignMessage({
          addressN,
          message: msgBytes,
          coinName: TREZOR_COIN_CONFIG[wallet.network].coinName,
        }),
        TREZOR_MSG.MESSAGE_SIGNATURE,
      )
      const signed = decodeMessageSignature(payload)
      if (signed.address !== trimmedAddress || signed.signature.length === 0) {
        throw new TrezorError('mismatch')
      }
      const header = signed.signature[0]
      if (header < 31 || header > 34) {
        throw new TrezorError('mismatch')
      }
      const base64Sig = encodeBase64(signed.signature)
      const verified = verifyMessage(trimmedAddress, message, base64Sig, wallet.network)
      if (!verified.valid) {
        throw new TrezorError('protocol', 'Trezor message signature failed local verification.')
      }
      return base64Sig
    })
  }

  private async requireHardwareWallet(walletId: string): Promise<Wallet> {
    const wallet = await requireWallet(this.walletDAO, walletId)
    if (!wallet.isWatchOnly || wallet.deviceType == null || wallet.coreXpub == null) {
      throw new TrezorError('unsupported', 'Selected wallet is not a paired Trezor hardware wallet.')
    }
    return wallet
  }

  private updatePrompt(patch: Partial<TrezorPromptState>): void {
    this.promptState = { ...this.promptState, ...patch }
  }

  private clearPendingPrompt(): void {
    if (this.pendingPrompt) {
      clearTimeout(this.pendingPrompt.timer)
      this.pendingPrompt = null
    }
  }

  private requestHostPrompt(kind: 'pin' | 'passphrase' | 'pair_passphrase', deadlineMs: number): Promise<string> {
    if (this.cancelled) {
      return Promise.reject(new TrezorError('cancelled'))
    }
    const promptId = randomBytes(8).toString('hex')
    const waitMs = Math.max(1_000, Math.min(TREZOR_PROMPT_TIMEOUT_MS, deadlineMs - Date.now()))
    const promptDeadline = Date.now() + waitMs
    this.updatePrompt({
      kind,
      promptId,
      address: null,
      message: kind === 'pin'
        ? 'Enter your PIN using the scrambled grid on your Trezor.'
        : 'Choose standard wallet or enter your hidden wallet passphrase.',
      deadlineMs: promptDeadline,
    })

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingPrompt?.promptId === promptId) {
          this.pendingPrompt = null
        }
        reject(new TrezorError('transport', 'Timed out waiting for input.'))
      }, waitMs)
      this.pendingPrompt = { promptId, kind, resolve, reject, timer }
    })
  }

  private async runSession<T>(
    operation: TrezorOperationKind,
    network: Network,
    expectedXpub: string | null,
    work: (session: {
      model: HardwareDeviceType
      coreXpub: string
      fingerprint: string
      call: (kind: number, payload: Uint8Array, expect: number) => Promise<Uint8Array>
    }) => Promise<T>,
  ): Promise<T> {
    if (this.activeOperationId != null) {
      throw new TrezorError('busy')
    }
    const operationId = randomBytes(6).toString('hex')
    this.activeOperationId = operationId
    this.cancelled = false
    const deadlineMs = Date.now() + TREZOR_SESSION_TIMEOUT_MS
    this.promptState = {
      active: true,
      operationId,
      operation,
      promptId: null,
      kind: 'connecting',
      deviceModel: null,
      deviceLabel: null,
      address: null,
      message: 'Connecting to Trezor…',
      deadlineMs,
      error: null,
    }

    let link: TrezorLink | null = null
    let failed = false
    let buttons = 0

    try {
      link = await this.transport.open()
      const activeLink = link

      const remaining = (): number => {
        const left = deadlineMs - Date.now()
        if (left <= 0) throw new TrezorError('transport', 'Trezor session timed out.')
        return left
      }

      const sendMessage = async (kind: number, payload: Uint8Array, timeoutCap = TREZOR_PACKET_TIMEOUT_MS): Promise<void> => {
        if (this.cancelled) throw new TrezorError('cancelled')
        for (const packet of frameMessage(kind, payload)) {
          await activeLink.send(packet, Math.min(remaining(), timeoutCap))
        }
      }

      const readMessage = async (afterPin: boolean): Promise<{ kind: number; payload: Uint8Array }> => {
        const waitMs = afterPin
          ? remaining()
          : Math.min(remaining(), TREZOR_PROMPT_TIMEOUT_MS)
        let first: Uint8Array
        try {
          first = await activeLink.receive(waitMs)
        } catch (err) {
          if (afterPin && Date.now() >= deadlineMs) {
            throw new TrezorError('pin_timeout')
          }
          throw err
        }
        const header = parseFirstPacketHeader(first)
        const packets: Uint8Array[] = [first]
        let collected = Math.max(0, first.length - 9)
        while (collected < header.length) {
          const next = await activeLink.receive(Math.min(remaining(), TREZOR_PACKET_TIMEOUT_MS))
          packets.push(next)
          collected += Math.max(0, next.length - 1)
        }
        const decoded = dechunkPackets(packets)
        if (decoded.kind === TREZOR_MSG.FAILURE) {
          const failure = decodeFailure(decoded.payload)
          if (failure.code === TREZOR_FAILURE.ACTION_CANCELLED || failure.code === TREZOR_FAILURE.PIN_CANCELLED) {
            throw new TrezorError('cancelled')
          }
          if (failure.code === TREZOR_FAILURE.PIN_INVALID) {
            throw new TrezorError('wrong_pin')
          }
          throw new TrezorError('refused', failure.message ?? undefined)
        }
        return decoded
      }

      const exchange = async (
        kind: number,
        payload: Uint8Array,
        expect: number,
        unlock?: UnlockState,
      ): Promise<Uint8Array> => {
        await sendMessage(kind, payload)
        let afterPin = false
        for (let step = 0; step < TREZOR_MAX_UNLOCK_STEPS; step++) {
          const reply = await readMessage(afterPin)
          afterPin = false
          if (reply.kind === TREZOR_MSG.BUTTON_REQUEST) {
            buttons += 1
            await sendMessage(TREZOR_MSG.BUTTON_ACK, new Uint8Array(0))
            continue
          }
          if (reply.kind === TREZOR_MSG.PIN_MATRIX_REQUEST) {
            if (!unlock?.pin) throw new TrezorError('protocol')
            const req = decodePinMatrixRequest(reply.payload)
            if (req.kind !== TREZOR_PIN_KIND_CURRENT) throw new TrezorError('protocol')
            unlock.pin = false
            const pinPositions = await this.requestHostPrompt('pin', deadlineMs)
            await sendMessage(TREZOR_MSG.PIN_MATRIX_ACK, encodePinMatrixAck(pinPositions))
            afterPin = true
            continue
          }
          if (reply.kind === TREZOR_MSG.PASSPHRASE_REQUEST) {
            if (!unlock || unlock.pin || unlock.asked) throw new TrezorError('protocol')
            unlock.asked = true
            if (unlock.onDevice) {
              await sendMessage(TREZOR_MSG.PASSPHRASE_ACK, encodePassphraseAck({ onDevice: true }))
            } else {
              const value = await this.requestHostPrompt(
                unlock.pairing ? 'pair_passphrase' : 'passphrase',
                deadlineMs,
              )
              await sendMessage(TREZOR_MSG.PASSPHRASE_ACK, encodePassphraseAck({ passphrase: value }))
            }
            continue
          }
          if (reply.kind === expect) {
            return reply.payload
          }
          throw new TrezorError('protocol', `Unexpected Trezor message type ${reply.kind}.`)
        }
        throw new TrezorError('protocol', 'Exceeded Trezor interaction limit.')
      }

      const init = async (sessionId?: Uint8Array | null): Promise<{ model: HardwareDeviceType; features: TrezorFeatures }> => {
        const payload = await exchange(TREZOR_MSG.INITIALIZE, encodeInitialize(sessionId), TREZOR_MSG.FEATURES)
        const features = decodeFeatures(payload)
        const model = checkTrezorFeatures(features, sessionId != null, this.allowEmulator)
        if (features.sessionId == null || features.sessionId.length !== 32) {
          throw new TrezorError('protocol', 'Trezor returned an invalid session ID.')
        }
        if (sessionId != null && bytesToHex(sessionId) !== bytesToHex(features.sessionId)) {
          throw new TrezorError('mismatch')
        }
        return { model, features }
      }

      const { model, features } = await init(null)
      this.updatePrompt({
        deviceModel: model,
        deviceLabel: trezorModelLabel(model),
      })

      const pinNeeded = model === 'trezor_one' && features.pinProtection && !features.unlocked
      const unlock: UnlockState = {
        pin: pinNeeded,
        passphrase: model === 'trezor_one' && (features.passphraseProtection || pinNeeded),
        pairing: expectedXpub == null,
        asked: false,
        onDevice: model === 'trezor_t',
      }

      const readAccount = async (withUnlock?: UnlockState): Promise<{ xpub: string; fingerprint: string }> => {
        const cfg = TREZOR_COIN_CONFIG[network]
        const pkPayload = await exchange(
          TREZOR_MSG.GET_PUBLIC_KEY,
          encodeGetPublicKey({
            addressN: [...cfg.accountPath],
            coinName: cfg.coinName,
            ignoreXpubMagic: true,
          }),
          TREZOR_MSG.PUBLIC_KEY,
          withUnlock,
        )
        const pk = decodePublicKey(pkPayload)
        const xpub = normalizeTrezorXpub(pk.xpub, network)
        const fingerprint = deriveAccountFingerprintHex(xpub, pk.rootFingerprint)
        return { xpub, fingerprint }
      }

      const account = await readAccount(unlock)
      const resume = async (): Promise<void> => {
        const resumed = await init(features.sessionId)
        if (
          resumed.model !== model
          || unlock.pin
          || (model === 'trezor_one'
            && (resumed.features.passphraseProtection !== unlock.asked
              || (features.passphraseProtection && !unlock.asked)))
        ) {
          throw new TrezorError('mismatch')
        }
      }
      await resume()

      if (expectedXpub != null && account.xpub !== expectedXpub) {
        throw new TrezorError('mismatch')
      }

      const buttonsBefore = buttons
      const result = await work({
        model,
        coreXpub: account.xpub,
        fingerprint: account.fingerprint,
        call: (kind, payload, expect) => exchange(kind, payload, expect),
      })

      if (buttons === buttonsBefore) {
        throw new TrezorError('protocol', 'Trezor did not require physical confirmation.')
      }
      await resume()
      const finalCheck = await readAccount()
      if (finalCheck.xpub !== account.xpub) {
        throw new TrezorError('mismatch')
      }

      return result
    } catch (error) {
      failed = true
      throw error
    } finally {
      this.clearPendingPrompt()
      if (link != null) {
        try {
          if (failed) {
            for (const pkt of frameMessage(TREZOR_MSG.CANCEL, new Uint8Array(0))) {
              await link.send(pkt, TREZOR_CLEANUP_TIMEOUT_MS).catch(() => {})
            }
          }
          for (const pkt of frameMessage(TREZOR_MSG.END_SESSION, new Uint8Array(0))) {
            await link.send(pkt, TREZOR_CLEANUP_TIMEOUT_MS).catch(() => {})
          }
        } catch {
          // Best-effort cleanup on disconnect/cancel
        }
        await link.close().catch(() => {})
      }
      this.activeOperationId = null
      this.cancelled = false
      this.promptState = { ...IDLE_PROMPT }
    }
  }
}

export { coreAccountPath, hexToBytes }
