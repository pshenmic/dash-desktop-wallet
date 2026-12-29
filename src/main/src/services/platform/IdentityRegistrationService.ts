import {PrivateKeyWASM} from 'dash-platform-sdk/types.js'
import {KeyPairController} from 'dash-platform-sdk/src/keyPair/index.js'
import {IdentityDAO} from '../../database/IdentityDAO'
import {Network} from '../../types/Network'
import {PlatformWorkerService} from './PlatformWorkerService'
import {identityPath} from '../../utils/identityKeys'
import {findNextIdentityIndex} from '../../protocol/identityScan'
import {COIN_TYPE, TOPUP_KEY_GAP_LIMIT, TOPUP_KEY_SCAN_LIMIT} from '../../constants/addresses'
import {AssetLockFundingRow, FundingContext, FundingRequest, FundingTransition} from '../../types/AssetLock'
import {UnlockedWallet} from '../../types/UnlockedWallet'
import {requireAboveFee} from '../../utils/assetLockTx'

export class IdentityRegistrationService {
  // Derivation only — a DashPlatformSDK would build a gRPC pool and fetch the
  // evonode list to do local maths.
  private readonly keyPair = new KeyPairController()

  constructor(
    private readonly identityDAO: IdentityDAO,
    private readonly platform: PlatformWorkerService,
  ) {}

  registrationKeyPath(identityIndex: number, network: Network): string {
    return this.fundingKeyPath(1, identityIndex, network)
  }

  topUpKeyPath(index: number, network: Network): string {
    return this.fundingKeyPath(2, index, network)
  }

  // DIP-0013 identity funding branch m/9'/coin'/5'/usage'/index: usage 1 funds
  // registrations, usage 2 funds top-ups.
  private fundingKeyPath(usage: number, index: number, network: Network): string {
    return `m/9'/${COIN_TYPE[network]}'/5'/${usage}'/${index}`
  }

  // Registration key (DIP-0013 m/9'/coin'/5'/1'/index): owns the asset-lock
  // credit output and signs the IdentityCreateTransition. Derived from seed, so
  // recoverable without local storage.
  async deriveRegistrationKey(seed: Uint8Array, identityIndex: number, network: Network): Promise<PrivateKeyWASM> {
    return this.deriveFundingKey(seed, this.registrationKeyPath(identityIndex, network), network)
  }

  async deriveTopUpKey(seed: Uint8Array, index: number, network: Network): Promise<PrivateKeyWASM> {
    return this.deriveFundingKey(seed, this.topUpKeyPath(index, network), network)
  }

  private async deriveFundingKey(seed: Uint8Array, path: string, network: Network): Promise<PrivateKeyWASM> {
    const hdKey = this.keyPair.seedToHdKey(seed, network)
    const {privateKey} = await this.keyPair.derivePath(hdKey, path)
    if (privateKey == null) {
      throw new Error(`Could not derive identity funding key at ${path} from wallet hd key`)
    }
    return PrivateKeyWASM.fromBytes(privateKey, network)
  }

  async prepareFunding(unlocked: UnlockedWallet, request: FundingRequest, ctx: FundingContext) {
    const {wallet} = unlocked
    const {kind, amountDuffs} = request
    const prepared = kind === 'identity'
      ? await this.prepareRegistration(wallet.walletId, unlocked)
      : await this.prepareTopUp(unlocked, ctx.getUsedAddresses)
    requireAboveFee(amountDuffs, ctx.feeCredits)
    return {amountDuffs, ...prepared}
  }

  prepareFundingTransition({wallet, seed}: UnlockedWallet, row: AssetLockFundingRow): FundingTransition {
    const {txid, outputIndex, creditDerivationPath, identityIndex} = row
    if (identityIndex == null) throw new Error('Funding record is missing the identity index')
    if (row.kind === 'identityTopUp') {
      return assetLockProof =>
        this.platform.request('identityTopUpFromAssetLock', wallet.network, {
          seed,
          txid,
          outputIndex,
          assetLockProof,
          creditDerivationPath,
          identifier: row.toPlatformAddress,
        })
    }
    return assetLockProof =>
      this.platform.request('identityCreateFromAssetLock', wallet.network, {
        seed,
        txid,
        outputIndex,
        assetLockProof,
        creditDerivationPath,
        identityIndex,
      })
  }

  async recordCreatedIdentity(network: Network, row: AssetLockFundingRow, identifier: string): Promise<void> {
    const {walletId, identityIndex} = row
    if (identityIndex == null) throw new Error('Funding record is missing the identity index')
    const existing = await this.identityDAO.getByIdentifier(walletId, identifier)
    if (existing == null) {
      await this.identityDAO.insertIdentity({
        walletId,
        identityIndex,
        identifier,
        derivationPath: identityPath(network, identityIndex),
      }, row.txid)
    }
  }

  private async prepareRegistration(walletId: string, unlocked: UnlockedWallet) {
    const {wallet: {network}, seed} = unlocked
    const localIdentities = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const startIndex = localIdentities.reduce((max, identity) => Math.max(max, identity.identityIndex + 1), 0)
    const identityIndex = await findNextIdentityIndex(this.platform, seed, startIndex, network)

    const registrationKey = await this.deriveRegistrationKey(seed, identityIndex, network)

    return {
      identityIndex,
      credit: {
        address: this.keyPair.p2pkhAddress(registrationKey.getPublicKey().bytes(), network),
        derivationPath: this.registrationKeyPath(identityIndex, network),
      },
    }
  }

  // The chain, not a local row count: every index this wallet used paid an asset
  // lock to its credit address, so the history is on L1 and survives a restore
  // that leaves asset_lock_fundings empty. Mirrors findNextIdentityIndex, which
  // asks Platform the same question for registration keys.
  async findNextTopUpIndex(seed: Uint8Array, network: Network, getUsedAddresses: (addresses: string[]) => Promise<string[]>): Promise<number> {
    let gap = 0
    let firstFree: number | null = null

    for (let index = 0; index < TOPUP_KEY_SCAN_LIMIT && gap < TOPUP_KEY_GAP_LIMIT; index += TOPUP_KEY_GAP_LIMIT) {
      const batch: string[] = []
      for (let i = index; i < index + TOPUP_KEY_GAP_LIMIT; i++) {
        const key = await this.deriveTopUpKey(seed, i, network)
        batch.push(this.keyPair.p2pkhAddress(key.getPublicKey().bytes(), network))
      }

      const used = new Set(await getUsedAddresses(batch))
      batch.forEach((address, i) => {
        if (used.has(address)) {
          gap = 0
          firstFree = null
        } else {
          gap++
          firstFree ??= index + i
        }
      })
    }

    if (firstFree == null) {
      throw new Error(`No unused top-up funding index within ${TOPUP_KEY_SCAN_LIMIT} attempts`)
    }
    return firstFree
  }

  private async prepareTopUp(unlocked: UnlockedWallet, getUsedAddresses: (addresses: string[]) => Promise<string[]>) {
    const {wallet: {network}, seed} = unlocked
    const topUpIndex = await this.findNextTopUpIndex(seed, network, getUsedAddresses)
    const fundingKey = await this.deriveTopUpKey(seed, topUpIndex, network)

    return {
      identityIndex: topUpIndex,
      credit: {
        address: this.keyPair.p2pkhAddress(fundingKey.getPublicKey().bytes(), network),
        derivationPath: this.topUpKeyPath(topUpIndex, network),
      },
    }
  }
}
