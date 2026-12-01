import { hexToBytes } from '@noble/hashes/utils.js'
import { NetInfoPurpose, recoverHashSigner, Transaction, TransactionType, utils as sdkUtils } from 'dash-core-sdk'
import type { ProRegTX } from 'dash-core-sdk/src/types/ExtraPayload/ProRegTX.js'
import type {
  Network,
  SharedRegistrationFundingPreviewDto,
  SharedRegistrationSignatureDto,
  WalletAddressDto,
} from '@renderer/api/types'
import { UNASSIGNED_SERVICE_ADDRESS } from '@renderer/constants/masternodes'
import { MIN_SHARED_TX_HEX_LENGTH, SHARED_WIZARD_COPY } from '@renderer/constants/sharedRegistration'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type {
  EffectiveSharedSignability,
  ParsedSharedRegistrationInspection,
  SharedStageEligibility,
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

export function resolveEffectiveSharedSignability(
  preview: SharedRegistrationFundingPreviewDto | null,
  walletAddresses: readonly Pick<WalletAddressDto, 'address'>[],
): EffectiveSharedSignability {
  const walletAddressSet = new Set(walletAddresses.map(entry => entry.address))
  if (preview == null) {
    return {
      effectiveSignableShares: [],
      walletDerivedShareIndices: [],
      walletDerivedOwnerAddresses: [],
      walletAddressSet,
    }
  }
  const backendSet = new Set(preview.signableShares)
  const walletDerivedShares = preview.shares.filter(
    share => !backendSet.has(share.index) && walletAddressSet.has(share.ownerAddress),
  )
  const walletDerivedShareIndices = walletDerivedShares.map(share => share.index)
  const effectiveSignableShares = [...new Set([...preview.signableShares, ...walletDerivedShareIndices])]
    .sort((a, b) => a - b)
  const walletDerivedOwnerAddresses = [...new Set(walletDerivedShares.map(share => share.ownerAddress))]
  return {
    effectiveSignableShares,
    walletDerivedShareIndices,
    walletDerivedOwnerAddresses,
    walletAddressSet,
  }
}

export function recommendedSharedStage(
  preview: SharedRegistrationFundingPreviewDto | null,
  signability?: EffectiveSharedSignability | null,
  inspection?: ParsedSharedRegistrationInspection | null,
): SharedRegistrationStage {
  if (preview == null) return SharedRegistrationStage.Consent
  if (inspection?.allSharesConsented) return SharedRegistrationStage.Funding
  const signableCount = signability?.effectiveSignableShares.length ?? preview.signableShares.length
  if (signableCount > 0) return SharedRegistrationStage.Consent
  if (preview.fundingInputs.length > 0 && (inspection == null || inspection.allSharesConsented)) {
    return SharedRegistrationStage.Funding
  }
  return SharedRegistrationStage.Consent
}

export function canSignSharedStage(
  preview: SharedRegistrationFundingPreviewDto | null,
  stage: SharedRegistrationStage,
  signability?: EffectiveSharedSignability | null,
  inspection?: ParsedSharedRegistrationInspection | null,
): SharedStageEligibility {
  if (preview == null) return { canSign: false, reason: null }
  if (stage === SharedRegistrationStage.Consent) {
    const signableCount = signability?.effectiveSignableShares.length ?? preview.signableShares.length
    return signableCount > 0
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
  return signatures.map(entry => `${entry.shareIndex}: ${entry.signature}`).join('\n')
}
