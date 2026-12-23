import { API } from '@renderer/api'
import type { MasternodeUpdateResult } from '@renderer/api/types'
import { DISSOLVE_SHARED_COPY } from '@renderer/constants/sharedDissolve'
import type {
  SharedDissolveApiContract,
  SharedDissolveConsentResultDto,
  SharedDissolvePreviewDto,
} from '@renderer/types/SharedDissolve'

function resolveHandler<K extends keyof SharedDissolveApiContract>(
  name: K,
): SharedDissolveApiContract[K] | null {
  const apiRecord = API as unknown as Partial<SharedDissolveApiContract>
  if (typeof apiRecord[name] === 'function') {
    return apiRecord[name]!.bind(API) as SharedDissolveApiContract[K]
  }
  if (typeof window === 'undefined') return null
  const electronRecord = window.electronAPI as unknown as Partial<SharedDissolveApiContract> | undefined
  if (electronRecord != null && typeof electronRecord[name] === 'function') {
    return electronRecord[name]!.bind(electronRecord) as SharedDissolveApiContract[K]
  }
  return null
}

export function hasUnilateralDissolveBackend(): boolean {
  return resolveHandler('previewDissolveSharedMasternode') != null
    && resolveHandler('dissolveSharedMasternode') != null
}

export function hasCooperativeDissolveBackend(): boolean {
  return resolveHandler('signSharedMasternodeDissolve') != null
}

export async function previewSharedMasternodeDissolve(
  walletId: string,
  proTxHash: string,
  actorIndex: number,
): Promise<SharedDissolvePreviewDto | null> {
  const handler = resolveHandler('previewDissolveSharedMasternode')
  if (handler == null) return null
  return handler(walletId, proTxHash, actorIndex)
}

export async function dissolveSharedMasternode(
  walletId: string,
  proTxHash: string,
  actorIndex: number,
  password: string,
): Promise<MasternodeUpdateResult> {
  const handler = resolveHandler('dissolveSharedMasternode')
  if (handler == null) {
    throw new Error(DISSOLVE_SHARED_COPY.backendUnavailableUnilateralError)
  }
  return handler(walletId, proTxHash, actorIndex, password)
}

export async function signSharedMasternodeDissolve(
  walletId: string,
  txHex: string,
  password: string,
): Promise<SharedDissolveConsentResultDto> {
  const handler = resolveHandler('signSharedMasternodeDissolve')
  if (handler == null) {
    throw new Error(DISSOLVE_SHARED_COPY.backendUnavailableCooperativeError)
  }
  return handler(walletId, txHex, password)
}
