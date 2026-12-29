import {WalletDAO} from '../../database/WalletDAO'
import {IdentityDAO} from '../../database/IdentityDAO'
import {MasternodeIdentityDAO} from '../../database/MasternodeIdentityDAO'
import {PlatformWorkerService} from './PlatformWorkerService'
import {UnlockedWallet} from '../../types/UnlockedWallet'
import {Network} from '../../types/Network'
import {Wallet} from '../../types/Wallet'
import {Identity} from '../../types/Identity'
import {identityPath} from '../../utils/identityKeys'
import {fundingRemainderAddress, selectShieldInputs, toAddressInput} from '../../utils/platformTransfer'
import {creditsAfterFee, lockedDuffsFor} from '../../utils/assetLockTx'
import {coreFeePerByte} from '../../utils/coreFeeRate'
import {Preferences} from '../../preferences'
import {requireWallet} from '../../utils/requireWallet'
import {AssetLockFundingRow, FundingContext, FundingRequest, FundingTransition} from '../../types/AssetLock'
import {PlatformInputPlan, ShieldInputPlan} from '../../types/PlatformTransfer'
import {Recipient} from '../../../platform/types/messages'
import {hexToBytes} from '@noble/hashes/utils.js'

type IdentitySource =
  | {kind: 'identity'; identityIndex: number}
  | {kind: 'masternode'; publicKey: Uint8Array}

// Every way credits move on L2: between platform addresses, to and from
// identities, out to L1, into the shielded pool, and in from an L1 asset lock.
// The L1 counterpart is protocol/core/transactions.ts.
//
// This class owns the wallet side only — mapping a chosen input plan to a
// transition request, balance checks and DAO writes. The plan and fee arrive
// from the API (FeeService over PlatformAddressService candidates); every key
// derivation for signing, transition build, broadcast and wait is a platform
// worker request; no state transition is built on the main event loop.
export class PlatformTransferService {
  private walletDAO: WalletDAO
  private identityDAO: IdentityDAO
  private masternodeIdentities: MasternodeIdentityDAO
  private platform: PlatformWorkerService
  private preferences: Preferences

  constructor(
    walletDAO: WalletDAO,
    identityDAO: IdentityDAO,
    masternodeIdentities: MasternodeIdentityDAO,
    platform: PlatformWorkerService,
    preferences: Preferences,
  ) {
    this.walletDAO = walletDAO
    this.identityDAO = identityDAO
    this.masternodeIdentities = masternodeIdentities
    this.platform = platform
    this.preferences = preferences
  }

  // One transition pays many addresses: consensus keys its outputs by address,
  // and every extra one costs another balance write rather than another fee.
  async preparePlatformTransfer(
    wallet: Wallet,
    recipients: Recipient[],
    plan: PlatformInputPlan,
  ) {
    const amountCredits = recipients.reduce((sum, recipient) => sum + recipient.amountCredits, 0n)
    return {
      network: wallet.network,
      request: {
        inputs: plan.inputs.map(({candidate, credits}) => toAddressInput(candidate, credits)),
        feeStrategy: plan.feeStrategy,
        recipients,
      },
      amountCredits,
      feeCredits: plan.feeCredits,
      fromAddress: plan.inputs[0].candidate.platformAddress,
      toAddress: recipients[0].address,
    }
  }

  async prepareIdentityCreditsToAddresses(
    walletId: string,
    identityIdentifier: string,
    recipients: Array<{address: string; amountCredits: bigint}>,
    feeCredits: bigint,
  ) {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const totalCredits = recipients.reduce((sum, recipient) => sum + recipient.amountCredits, 0n)
    const identity = await this.requireIdentity(walletId, identityIdentifier)
    await this.requireIdentityBalance(network, identityIdentifier, totalCredits + feeCredits, 'transfer')

    return {
      network,
      request: {
        identifier: identityIdentifier,
        identityIndex: identity.identityIndex,
        recipients,
      },
      amountCredits: totalCredits,
      feeCredits,
      fromAddress: identityIdentifier,
      toAddress: recipients[0].address,
    }
  }

  async prepareIdentityCreditTransfer(
    walletId: string,
    fromIdentityIdentifier: string,
    toIdentityIdentifier: string,
    amountCredits: bigint,
    feeCredits: bigint,
  ) {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const identity = await this.requireIdentity(walletId, fromIdentityIdentifier)
    await this.requireIdentityBalance(network, fromIdentityIdentifier, amountCredits + feeCredits, 'transfer')

    return {
      network,
      request: {
        identifier: fromIdentityIdentifier,
        identityIndex: identity.identityIndex,
        recipientIdentifier: toIdentityIdentifier,
        amountCredits,
      },
      amountCredits,
      feeCredits,
      fromAddress: fromIdentityIdentifier,
      toAddress: toIdentityIdentifier,
    }
  }

  async prepareIdentityCreate(
    wallet: Wallet,
    amountCredits: bigint,
    plan: PlatformInputPlan,
  ) {
    const walletId = wallet.walletId
    const existing = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const identityIndex = existing.reduce((max, identity) => Math.max(max, identity.identityIndex), -1) + 1

    return {
      network: wallet.network,
      identityIndex,
      request: {
        identityIndex,
        inputs: plan.inputs.map(({candidate, credits}) => toAddressInput(candidate, credits)),
        feeStrategy: plan.feeStrategy,
      },
      amountCredits,
      feeCredits: plan.feeCredits,
      fromAddress: plan.inputs[0].candidate.platformAddress,
    }
  }

  async recordCreatedIdentity(walletId: string, network: Network, identityIndex: number, identifier: string): Promise<void> {
    await this.identityDAO.insertIdentities([{
      walletId,
      identityIndex,
      derivationPath: identityPath(network, identityIndex),
      identifier,
    }])
  }

  async prepareIdentityTopUp(
    wallet: Wallet,
    identityId: string,
    amountCredits: bigint,
    plan: PlatformInputPlan,
  ) {
    const {exists} = await this.platform.request('identityExists', wallet.network, {identifier: identityId})
    if (!exists) throw new Error('Identity not found on Platform')

    return {
      network: wallet.network,
      request: {
        identifier: identityId,
        inputs: plan.inputs.map(({candidate, credits}) => toAddressInput(candidate, credits)),
        feeStrategy: plan.feeStrategy,
      },
      amountCredits,
      feeCredits: plan.feeCredits,
      fromAddress: plan.inputs[0].candidate.platformAddress,
      toAddress: identityId,
    }
  }

  async preparePlatformWithdrawal(
    wallet: Wallet,
    toCoreAddress: string,
    amountCredits: bigint,
    plan: PlatformInputPlan,
  ) {
    return {
      network: wallet.network,
      request: {
        inputs: plan.inputs.map(({candidate, credits}) => toAddressInput(candidate, credits)),
        feeStrategy: plan.feeStrategy,
        coreAddress: toCoreAddress,
        coreFeePerByte: coreFeePerByte(this.preferences.general.coreFeeMultiplier),
      },
      amountCredits,
      feeCredits: plan.feeCredits,
      fromAddress: plan.inputs[0].candidate.platformAddress,
      toAddress: toCoreAddress,
    }
  }

  async prepareIdentityWithdrawal(
    walletId: string,
    identityIdentifier: string,
    toCoreAddress: string,
    amountCredits: bigint,
    feeCredits: bigint,
  ) {
    const {network} = await requireWallet(this.walletDAO, walletId)
    const source = await this.identityKeySource(walletId, identityIdentifier, network)
    await this.requireIdentityBalance(network, identityIdentifier, amountCredits + feeCredits, 'withdrawal')

    return {
      network,
      source,
      request: {
        identifier: identityIdentifier,
        amountCredits,
        coreAddress: toCoreAddress,
        coreFeePerByte: coreFeePerByte(this.preferences.general.coreFeeMultiplier),
      },
      amountCredits,
      feeCredits,
      fromAddress: identityIdentifier,
      toAddress: toCoreAddress,
    }
  }

  async prepareShield(
    recipient: string,
    amountCredits: bigint,
    plan: ShieldInputPlan,
  ) {
    const inputs = selectShieldInputs(plan, amountCredits)
    return {
      fromAddress: inputs[0].candidate.platformAddress,
      request: {
        inputs: inputs.map(({candidate, credits}) => toAddressInput(candidate, credits)),
        recipient,
        amountCredits,
      },
    }
  }

  async prepareFunding(_unlocked: UnlockedWallet, {amountDuffs}: FundingRequest, ctx: FundingContext) {
    return {amountDuffs: lockedDuffsFor(amountDuffs, ctx.feeCredits)}
  }

  // The row keeps only what was locked, so the recipient's share is the lock
  // less the fee re-quoted now.
  async prepareFundingTransition({wallet, seed}: UnlockedWallet, row: AssetLockFundingRow, ctx: FundingContext): Promise<FundingTransition> {
    const {txid, outputIndex, creditDerivationPath, toPlatformAddress: recipient} = row
    const recipientCredits = creditsAfterFee(row.amountDuffs, ctx.feeCredits)
    const remainderAddress = fundingRemainderAddress(ctx.candidates, recipient)
    return assetLockProof => this.platform.request('addressFundingFromAssetLock', wallet.network, {
      seed, txid, outputIndex, assetLockProof, creditDerivationPath, recipient, recipientCredits, remainderAddress,
    })
  }

  // A normal identity signs from the seed; a masternode owner identity signs
  // with the Core key Platform set as its transfer key, which is its payout key.
  private async identityKeySource(
    walletId: string,
    identifier: string,
    network: Network,
  ): Promise<IdentitySource> {
    const identity = await this.identityDAO.getByIdentifier(walletId, identifier)
    if (identity != null) return {kind: 'identity', identityIndex: identity.identityIndex}

    const node = (await this.masternodeIdentities.getByWalletId(walletId))
      .find(entry => entry.identifier === identifier)
    if (node == null) throw new Error('Identity not found in this wallet')
    if (node.role !== 'owner') throw new Error('Only a masternode owner identity can spend credits')

    const {infos} = await this.platform.request('identityInfos', network, {identifiers: [identifier], skipDPNS: true})
    const transfer = infos[0]?.keys.find(key => key.purpose === 'TRANSFER' && key.disabledAt == null)
    if (transfer == null) {
      throw new Error('This masternode identity has no active transfer key: its payout is split or not a single P2PKH address')
    }
    return {kind: 'masternode', publicKey: hexToBytes(transfer.data)}
  }

  private async requireIdentity(walletId: string, identifier: string): Promise<Identity> {
    const identities = await this.identityDAO.getIdentitiesByWalletId(walletId)
    const identity = identities.find(entry => entry.identifier === identifier)
    if (identity == null) {
      throw new Error('Identity not found in this wallet')
    }
    return identity
  }

  private async requireIdentityBalance(network: Network, identifier: string, needed: bigint, action: string): Promise<void> {
    const {credits} = await this.platform.request('identityBalance', network, {identifier})
    if (credits < needed) {
      throw new Error(`Identity has insufficient credits for this ${action} plus fee`)
    }
  }
}
