import { hexToBytes } from '@noble/hashes/utils.js'
import { NetInfoPurpose, recoverHashSigner, Transaction, TransactionType, utils as sdkUtils } from 'dash-core-sdk'
import type { ProRegTX } from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import type {
  ImportedMasternodeKeyDto,
  Network,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationSignatureDto,
  WalletAddressDto,
} from '@renderer/api/types'
import { UNASSIGNED_SERVICE_ADDRESS } from '@renderer/constants/masternodes'
import { MIN_SHARED_TX_HEX_LENGTH, SHARED_WIZARD_COPY } from '@renderer/constants/sharedRegistration'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type {
  ParsedSharedRegistrationInspection,
  SharedStageEligibility,
  SharedWalletOwnership,
} from '@renderer/types/SharedRegistration'

export function normalizeSharedTxHex(raw: string): string {
  return raw.trim().replace(/^0x/i, '').replace(/\s+/g, '')
}

export function isPlausibleTxHex(hex: string): boolean {
  return hex.length >= MIN_SHARED_TX_HEX_LENGTH
    && hex.length % 2 === 0
    && /^[0-9a-fA-F]+$/.test(hex)
}

function extractProRegServiceAddress(payload: ProRegTX): string | null {
  const fromNetInfo = payload.netInfo?.getPrimary(NetInfoPurpose.CORE_P2P)?.trim() ?? ''
  if (fromNetInfo !== '' && fromNetInfo !== UNASSIGNED_SERVICE_ADDRESS) return fromNetInfo
  const ip = payload.ipAddress?.trim() ?? ''
  const port = payload.port ?? 0
  if (ip === '' || port <= 0) return null
  const formatted = `${ip}:${port}`
  return formatted === UNASSIGNED_SERVICE_ADDRESS ? null : formatted
}

export function inspectSharedRegistrationHex(
  txHex: string,
  network: Network,
): ParsedSharedRegistrationInspection | null {
  try {
    const tx = Transaction.fromHex(txHex)
    if (tx.type !== TransactionType.TRANSACTION_PROVIDER_REGISTER || !tx.isSharedRegistration()) {
      return null
    }
    const payload = tx.extraPayload as ProRegTX
    const sdkNetwork = sdkUtils.networkValueToEnumValue(network)
    const digest = hexToBytes(tx.consentHash()).toReversed()
    const shares = payload.shares ?? []
    const joinSigs = payload.joinSigs ?? []
    const shareConsentValid = shares.map((share, index) => {
      const sigHex = joinSigs[index]
      if (sigHex == null || !/[1-9a-f]/i.test(sigHex)) return false
      try {
        const signer = recoverHashSigner(digest, hexToBytes(sigHex)).getAddress(sdkNetwork)
        return signer === share.getOwnerAddress(sdkNetwork)
      } catch {
        return false
      }
    })
    const consentedShareCount = shareConsentValid.filter(Boolean).length
    const signedInputIndices = tx.inputs.flatMap((input, index) =>
      input.scriptSig.bytes().byteLength > 0 ? [index] : [],
    )
    return {
      nodeType: payload.type === 1 ? 'Evo' : 'Regular',
      serviceAddress: extractProRegServiceAddress(payload),
      votingAddress: payload.getVotingAddress(sdkNetwork),
      operatorPublicKey: payload.pubKeyOperator ?? '',
      shareConsentValid,
      consentedShareCount,
      allSharesConsented: shares.length > 0 && consentedShareCount === shares.length,
      signedInputIndices,
    }
  } catch {
    return null
  }
}

export function resolveSharedWalletOwnership(
  preview: SharedRegistrationFundingPreviewDto | null,
  walletAddresses: readonly Pick<WalletAddressDto, 'address'>[],
  importedKeys: readonly Pick<ImportedMasternodeKeyDto, 'role' | 'publicKey'>[] = [],
): SharedWalletOwnership {
  const walletAddressSet = new Set(walletAddresses.map(entry => entry.address))
  if (preview == null) {
    return {
      walletAddressSet,
      walletOwnedShareIndices: [],
      untrackedWalletOwnerAddresses: [],
    }
  }
  const signableSet = new Set(preview.signableShares)
  const importedOwnerSet = new Set(
    importedKeys.filter(key => key.role === 'owner').map(key => key.publicKey),
  )
  const walletOwnedShareIndices = preview.shares
    .filter(share => walletAddressSet.has(share.ownerAddress))
    .map(share => share.index)
  const untrackedWalletOwnerAddresses = [...new Set(
    preview.shares
      .filter(share =>
        signableSet.has(share.index)
        && walletAddressSet.has(share.ownerAddress)
        && !importedOwnerSet.has(share.ownerAddress),
      )
      .map(share => share.ownerAddress),
  )]
  return {
    walletAddressSet,
    walletOwnedShareIndices,
    untrackedWalletOwnerAddresses,
  }
}

export function recommendedSharedStage(
  preview: SharedRegistrationFundingPreviewDto | null,
  inspection?: ParsedSharedRegistrationInspection | null,
): SharedRegistrationStage {
  if (preview == null) return SharedRegistrationStage.Consent
  if (inspection?.allSharesConsented) return SharedRegistrationStage.Funding
  if (preview.signableShares.length > 0) return SharedRegistrationStage.Consent
  if (preview.fundingInputs.length > 0 && (inspection == null || inspection.allSharesConsented)) {
    return SharedRegistrationStage.Funding
  }
  return SharedRegistrationStage.Consent
}

export function canSignSharedStage(
  preview: SharedRegistrationFundingPreviewDto | null,
  stage: SharedRegistrationStage,
  inspection?: ParsedSharedRegistrationInspection | null,
): SharedStageEligibility {
  if (preview == null) return { canSign: false, reason: null }
  if (stage === SharedRegistrationStage.Consent) {
    return preview.signableShares.length > 0
      ? { canSign: true, reason: null }
      : { canSign: false, reason: SHARED_WIZARD_COPY.noSignableShares }
  }
  if (inspection != null && !inspection.allSharesConsented) {
    return {
      canSign: false,
      reason: SHARED_WIZARD_COPY.incompleteJoinSigsTemplate
        .replace('{consented}', String(inspection.consentedShareCount))
        .replace('{total}', String(preview.shares.length)),
    }
  }
  return preview.fundingInputs.length > 0
    ? { canSign: true, reason: null }
    : { canSign: false, reason: SHARED_WIZARD_COPY.noFundingInputs }
}

export function formatConsentSignaturesForCopy(signatures: SharedRegistrationSignatureDto[]): string {
  if (signatures.length === 1) return signatures[0].signature
  return signatures.map(entry => `${SHARED_WIZARD_COPY.shareSignatureLabelPrefix}${entry.shareIndex + 1}: ${entry.signature}`).join('\n')
}

export function resolveNextFundingTxHex(
  currentFundingHex: string,
  consentHex: string,
  allSharesConsented: boolean,
): string {
  if (allSharesConsented) {
    return currentFundingHex.trim() === '' && consentHex.trim() !== ''
      ? consentHex
      : currentFundingHex
  }
  const normalizedFunding = normalizeSharedTxHex(currentFundingHex)
  if (normalizedFunding !== '' && normalizedFunding === normalizeSharedTxHex(consentHex)) {
    return ''
  }
  return currentFundingHex
}
