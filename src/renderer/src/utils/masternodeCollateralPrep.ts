import { API } from '@renderer/api'
import type { SelectableUtxo, WalletAddressDto } from '@renderer/api/types'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  COLLATERAL_PREP_FEE_BUFFER_DUFFS,
  MASTERNODE_COLLATERAL_PREP_COPY,
} from '@renderer/constants/masternodeCollateralPrep'
import { UNLOCK_REGISTRATION_COINS_COPY } from '@renderer/constants/masternodeRegistration'
import { EVO_MASTERNODE_TYPE, MASTERNODE_COLLATERAL_DUFFS } from '@renderer/constants/masternodes'
import { invalidateAsyncCache } from '@renderer/hooks/useAsyncWithCache'
import type {
  CollateralInvoiceSyncPlan,
  CollateralPrepCoinMode,
  CollateralPrepSummary,
} from '@renderer/types/MasternodeCollateralPrep'
import type {
  FeeSelectableUtxo,
  MasternodeType,
  RegistrationCoinsUnlockResult,
  RegistrationLockedCoinsSummary,
} from '@renderer/types/MasternodeRegistrationWizard'
import type { ReceiveRequestDto } from '@renderer/types/ReceiveRequest'
import { davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { isConfirmingUtxo } from '@renderer/utils/masternodeActions'
import { receiveCoreAddresses } from '@renderer/utils/receiveDefaults'

export function requiredCollateralDuffs(type: MasternodeType): bigint {
  return MASTERNODE_COLLATERAL_DUFFS[type]
}

export function prepOutpointKey(utxo: Pick<SelectableUtxo, 'txid' | 'vout'>): string {
  return `${utxo.txid}:${utxo.vout}`
}

export function isExactCollateralCoin(coin: FeeSelectableUtxo, requiredDuffs: bigint): boolean {
  return coin.collateral !== true && coin.satoshis === requiredDuffs
}

export function isSufficientPrepCoin(
  coin: FeeSelectableUtxo,
  requiredDuffs: bigint,
  feeBufferDuffs: bigint = COLLATERAL_PREP_FEE_BUFFER_DUFFS,
): boolean {
  return !coin.isLocked && coin.collateral !== true && coin.satoshis >= requiredDuffs + feeBufferDuffs
}

export function isSuitableGreenUtxo(
  coin: FeeSelectableUtxo,
  requiredDuffs: bigint,
  feeBufferDuffs: bigint = COLLATERAL_PREP_FEE_BUFFER_DUFFS,
): boolean {
  return isExactCollateralCoin(coin, requiredDuffs) || isSufficientPrepCoin(coin, requiredDuffs, feeBufferDuffs)
}

export function unifiedCollateralStepCoins(
  utxos: FeeSelectableUtxo[],
  requiredDuffs: bigint,
): FeeSelectableUtxo[] {
  const exact = utxos.filter(coin => isExactCollateralCoin(coin, requiredDuffs))
  const exactSorted = [
    ...exact.filter(coin => !isConfirmingUtxo(coin)),
    ...exact.filter(coin => isConfirmingUtxo(coin)),
  ]
  const exactKeys = new Set(exactSorted.map(prepOutpointKey))
  const remaining = spendablePrepUtxos(utxos).filter(coin => !exactKeys.has(prepOutpointKey(coin)))
  return [...exactSorted, ...remaining]
}

export function spendablePrepUtxos(utxos: FeeSelectableUtxo[]): FeeSelectableUtxo[] {
  return utxos
    .filter(utxo => !utxo.isLocked && utxo.collateral !== true)
    .sort((a, b) => {
      const confDiff = (!isConfirmingUtxo(b) ? 1 : 0) - (!isConfirmingUtxo(a) ? 1 : 0)
      if (confDiff !== 0) return confDiff
      return a.satoshis < b.satoshis ? 1 : a.satoshis > b.satoshis ? -1 : 0
    })
}

export function spendablePrepTotal(utxos: FeeSelectableUtxo[]): bigint {
  return spendablePrepUtxos(utxos).reduce((sum, utxo) => sum + utxo.satoshis, 0n)
}

function pickUtxosToTarget(
  ordered: ReadonlyArray<FeeSelectableUtxo>,
  targetWithFee: bigint,
): { keys: string[]; total: bigint } {
  const keys: string[] = []
  let total = 0n
  for (const utxo of ordered) {
    keys.push(prepOutpointKey(utxo))
    total += utxo.satoshis
    if (total >= targetWithFee) break
  }
  return { keys, total }
}

export function autoSelectCollateralPrepUtxos(
  utxos: FeeSelectableUtxo[],
  requiredDuffs: bigint,
  feeBufferDuffs: bigint = COLLATERAL_PREP_FEE_BUFFER_DUFFS,
): string[] {
  const candidates = spendablePrepUtxos(utxos)
  const targetWithFee = requiredDuffs + feeBufferDuffs
  const confirmed = candidates.filter(utxo => !isConfirmingUtxo(utxo))
  const confirmedPick = pickUtxosToTarget(confirmed, targetWithFee)
  if (confirmedPick.total >= targetWithFee) {
    return confirmedPick.keys
  }

  const byAmountDesc = [...candidates].sort((a, b) => {
    if (a.satoshis !== b.satoshis) return a.satoshis < b.satoshis ? 1 : -1
    return (!isConfirmingUtxo(b) ? 1 : 0) - (!isConfirmingUtxo(a) ? 1 : 0)
  })
  return pickUtxosToTarget(byAmountDesc, targetWithFee).keys
}

export function resolveCollateralPrepSelectedKeys(
  mode: CollateralPrepCoinMode,
  coins: FeeSelectableUtxo[],
  requiredDuffs: bigint,
  manualKeys: ReadonlyArray<string>,
): string[] {
  if (mode === 'auto') {
    return autoSelectCollateralPrepUtxos(coins, requiredDuffs)
  }
  const validKeys = new Set(coins.map(prepOutpointKey))
  return manualKeys.filter(key => validKeys.has(key))
}

export function summarizeCollateralPrepSelection(
  utxos: FeeSelectableUtxo[],
  selectedKeys: ReadonlySet<string>,
  requiredDuffs: bigint,
  feeDuffs: bigint | null,
): CollateralPrepSummary {
  const selected = utxos.filter(utxo => selectedKeys.has(prepOutpointKey(utxo)))
  const selectedTotal = selected.reduce((sum, utxo) => sum + utxo.satoshis, 0n)

  if (selectedTotal < requiredDuffs) {
    return {
      requiredDuffs,
      selectedCount: selected.length,
      selectedTotal,
      feeDuffs,
      changeDuffs: null,
      shortfallDuffs: requiredDuffs - selectedTotal,
      enough: false,
    }
  }

  if (feeDuffs == null) {
    return {
      requiredDuffs,
      selectedCount: selected.length,
      selectedTotal,
      feeDuffs: null,
      changeDuffs: null,
      shortfallDuffs: 0n,
      enough: false,
    }
  }

  const needed = requiredDuffs + feeDuffs
  if (selectedTotal < needed) {
    return {
      requiredDuffs,
      selectedCount: selected.length,
      selectedTotal,
      feeDuffs,
      changeDuffs: null,
      shortfallDuffs: needed - selectedTotal,
      enough: false,
    }
  }

  return {
    requiredDuffs,
    selectedCount: selected.length,
    selectedTotal,
    feeDuffs,
    changeDuffs: selectedTotal - needed,
    shortfallDuffs: 0n,
    enough: true,
  }
}

export function resolveCreatedCollateralOutpoint(
  txid: string,
  requiredDuffs: bigint,
  updatedUtxos: ReadonlyArray<Pick<SelectableUtxo, 'txid' | 'vout' | 'satoshis'>>,
): string {
  const exact = updatedUtxos.find(utxo => utxo.txid === txid && utxo.satoshis === requiredDuffs)
  return exact != null ? `${exact.txid}:${exact.vout}` : `${txid}:0`
}

export function defaultCollateralLabel(type: MasternodeType): string {
  return type === EVO_MASTERNODE_TYPE
    ? MASTERNODE_COLLATERAL_PREP_COPY.defaultEvoLabel
    : MASTERNODE_COLLATERAL_PREP_COPY.defaultRegularLabel
}

export function pickFreshCollateralTargetAddress(
  receiving: ReadonlyArray<WalletAddressDto>,
  claimedAddresses: ReadonlySet<string>,
  labelsByAddress: ReadonlyMap<string, string>,
): string | null {
  const clean = receiveCoreAddresses([...receiving]).find(addr =>
    !claimedAddresses.has(addr.address)
    && !labelsByAddress.has(addr.address),
  )
  return clean?.address ?? null
}

export function fallbackCollateralTargetAddress(receiving: ReadonlyArray<WalletAddressDto>): string {
  return receiveCoreAddresses([...receiving])[0]?.address
    ?? receiving[0]?.address
    ?? ''
}

export function nextCollateralLabelOnAddressChange(
  prevAddress: string,
  nextAddress: string,
  currentLabel: string,
  badgeFor: (address: string) => string | undefined,
  type: MasternodeType,
): string {
  const nextExisting = badgeFor(nextAddress.trim())?.trim() ?? ''
  if (nextExisting !== '') return nextExisting

  const prevExisting = badgeFor(prevAddress.trim())?.trim() ?? ''
  const trimmedCurrent = currentLabel.trim()
  if (trimmedCurrent === '' || trimmedCurrent === prevExisting) {
    return defaultCollateralLabel(type)
  }
  return currentLabel
}

export function planCollateralInvoiceSync(
  address: string,
  label: string,
  requiredDuffs: bigint,
  requests: ReadonlyArray<Pick<ReceiveRequestDto, 'id' | 'address' | 'label' | 'amountDuffs'>>,
): CollateralInvoiceSyncPlan {
  const trimmedAddress = address.trim()
  const trimmedLabel = label.trim()
  const existing = requests.find(req => req.address === trimmedAddress) ?? null

  if (existing == null) {
    return {
      deleteRequestId: null,
      createRequest: trimmedLabel !== '' ? { label: trimmedLabel, amountDuffs: requiredDuffs } : null,
    }
  }

  const existingLabel = existing.label?.trim() ?? ''
  if (trimmedLabel === existingLabel) {
    return { deleteRequestId: null, createRequest: null }
  }

  return {
    deleteRequestId: existing.id,
    createRequest: trimmedLabel !== ''
      ? { label: trimmedLabel, amountDuffs: existing.amountDuffs ?? requiredDuffs }
      : null,
  }
}

export async function setCollateralOutpointLocked(
  walletId: string,
  params: { txid: string; vout: number },
  locked: boolean,
): Promise<void> {
  await API.setUtxoLocked(walletId, params.txid, params.vout, locked)
  invalidateAsyncCache('receiveAddress', walletId)
}

export function lockCollateralOutpoint(
  walletId: string,
  params: { txid: string; vout: number },
): Promise<void> {
  return setCollateralOutpointLocked(walletId, params, true)
}

export function unlockCollateralOutpoint(
  walletId: string,
  params: { txid: string; vout: number },
): Promise<void> {
  return setCollateralOutpointLocked(walletId, params, false)
}

export function markOutpointLockedInUtxos<T extends Pick<SelectableUtxo, 'txid' | 'vout' | 'isLocked'>>(
  utxos: T[],
  txid: string,
  vout: number,
): T[] {
  return utxos.map(utxo =>
    utxo.txid === txid && utxo.vout === vout ? { ...utxo, isLocked: true } : utxo,
  )
}

export function ensurePreparedCollateralUtxo(
  utxos: SelectableUtxo[],
  params: { txid: string; vout: number; address: string; satoshis: bigint },
): SelectableUtxo[] {
  const locked = markOutpointLockedInUtxos(utxos, params.txid, params.vout)
  if (locked.some(utxo => utxo.txid === params.txid && utxo.vout === params.vout)) {
    return locked
  }
  return [
    {
      txid: params.txid,
      vout: params.vout,
      address: params.address,
      satoshis: params.satoshis,
      height: 0,
      timestamp: null,
      confirmations: 0,
      isLocked: true,
    },
    ...locked,
  ]
}

export function displayedCollateralCoinsSelection(
  activeExactCoin: Pick<SelectableUtxo, 'satoshis'> | null,
  activeExactOutpoint: string | null,
  summary: Pick<CollateralPrepSummary, 'selectedCount' | 'selectedTotal'>,
): { count: number; totalDuffs: bigint } {
  if (activeExactOutpoint != null) {
    return {
      count: activeExactCoin != null ? 1 : 0,
      totalDuffs: activeExactCoin?.satoshis ?? 0n,
    }
  }
  return {
    count: summary.selectedCount,
    totalDuffs: summary.selectedTotal,
  }
}

export function orderRegistrationLockedUtxos(
  utxos: readonly FeeSelectableUtxo[],
): FeeSelectableUtxo[] {
  return utxos
    .filter(utxo => utxo.isLocked)
    .sort((a, b) => {
      const collatDiff = (a.collateral === true ? 1 : 0) - (b.collateral === true ? 1 : 0)
      if (collatDiff !== 0) return collatDiff
      const confDiff = (!isConfirmingUtxo(b) ? 1 : 0) - (!isConfirmingUtxo(a) ? 1 : 0)
      if (confDiff !== 0) return confDiff
      return a.satoshis < b.satoshis ? 1 : a.satoshis > b.satoshis ? -1 : 0
    })
}

export function analyzeRegistrationLockedCoins(
  utxos: readonly FeeSelectableUtxo[],
  requiredDuffs: bigint,
  feeExtraDuffs: bigint = 0n,
): RegistrationLockedCoinsSummary {
  const unlockedSpendableDuffs = utxos
    .filter(utxo => !utxo.isLocked && utxo.collateral !== true)
    .reduce((sum, utxo) => sum + utxo.satoshis, 0n)
  const lockedUtxos = orderRegistrationLockedUtxos(utxos)
  const lockedNonCollateralUtxos = lockedUtxos.filter(utxo => utxo.collateral !== true)
  const lockedCollateralUtxos = lockedUtxos.filter(utxo => utxo.collateral === true)
  const lockedNonCollateralDuffs = lockedNonCollateralUtxos.reduce((sum, utxo) => sum + utxo.satoshis, 0n)
  const lockedCollateralDuffs = lockedCollateralUtxos.reduce((sum, utxo) => sum + utxo.satoshis, 0n)
  const totalLockedDuffs = lockedNonCollateralDuffs + lockedCollateralDuffs
  const targetDuffs = requiredDuffs + feeExtraDuffs
  const shortfallDuffs = unlockedSpendableDuffs < targetDuffs ? targetDuffs - unlockedSpendableDuffs : 0n
  const nonCollateralCoversShortfall = shortfallDuffs > 0n && lockedNonCollateralDuffs >= shortfallDuffs
  const totalLockedCoversShortfall = shortfallDuffs > 0n && totalLockedDuffs >= shortfallDuffs

  return {
    unlockedSpendableDuffs,
    lockedNonCollateralDuffs,
    lockedCollateralDuffs,
    totalLockedDuffs,
    requiredDuffs,
    shortfallDuffs,
    lockedUtxos,
    lockedNonCollateralUtxos,
    lockedCollateralUtxos,
    nonCollateralCoversShortfall,
    totalLockedCoversShortfall,
    shouldShowNotice: shortfallDuffs > 0n && lockedUtxos.length > 0,
  }
}

export function buildEffectiveLockedCoinsSummary(
  summary: RegistrationLockedCoinsSummary,
  effectiveShortfall: bigint,
): RegistrationLockedCoinsSummary {
  const shortfallDuffs = effectiveShortfall > 0n ? effectiveShortfall : 0n
  return {
    ...summary,
    shortfallDuffs,
    nonCollateralCoversShortfall: shortfallDuffs > 0n && summary.lockedNonCollateralDuffs >= shortfallDuffs,
    totalLockedCoversShortfall: shortfallDuffs > 0n && summary.totalLockedDuffs >= shortfallDuffs,
    shouldShowNotice: shortfallDuffs > 0n && summary.lockedUtxos.length > 0,
  }
}

export function formatRegistrationLockedCoinsNotice(
  summary: Pick<
    RegistrationLockedCoinsSummary,
    'totalLockedDuffs' | 'shortfallDuffs' | 'nonCollateralCoversShortfall' | 'totalLockedCoversShortfall'
  >,
): string {
  const lockedText = `${davToDash(summary.totalLockedDuffs)} ${DASH_UNIT}`
  const shortfallText = `${davToDash(summary.shortfallDuffs)} ${DASH_UNIT}`
  if (summary.nonCollateralCoversShortfall) {
    return `${lockedText} ${UNLOCK_REGISTRATION_COINS_COPY.coversMiddle} ${shortfallText} ${UNLOCK_REGISTRATION_COINS_COPY.coversSuffix}`
  }
  if (summary.totalLockedCoversShortfall) {
    return `${lockedText} ${UNLOCK_REGISTRATION_COINS_COPY.coversWithActiveCollateralMiddle} ${shortfallText} ${UNLOCK_REGISTRATION_COINS_COPY.coversSuffix}`
  }
  const remaining = summary.shortfallDuffs > summary.totalLockedDuffs
    ? summary.shortfallDuffs - summary.totalLockedDuffs
    : 0n
  return `${lockedText} ${UNLOCK_REGISTRATION_COINS_COPY.partialMiddle} ${davToDash(remaining)} ${DASH_UNIT} ${UNLOCK_REGISTRATION_COINS_COPY.partialSuffix}`
}

export function preselectRegistrationLockedCoins(
  utxos: readonly FeeSelectableUtxo[],
  shortfallDuffs: bigint,
): string[] {
  if (shortfallDuffs <= 0n) return []
  const nonCollateralLocked = orderRegistrationLockedUtxos(utxos).filter(utxo => utxo.collateral !== true)
  const keys: string[] = []
  let total = 0n
  for (const utxo of nonCollateralLocked) {
    keys.push(prepOutpointKey(utxo))
    total += utxo.satoshis
    if (total >= shortfallDuffs) break
  }
  return keys
}

export function calculateSelectedUnlockTotal(
  utxos: readonly FeeSelectableUtxo[],
  selectedKeys: ReadonlySet<string>,
): { count: number; totalDuffs: bigint; hasActiveCollateral: boolean; selectedCoins: FeeSelectableUtxo[] } {
  const selectedCoins = orderRegistrationLockedUtxos(utxos).filter(utxo => selectedKeys.has(prepOutpointKey(utxo)))
  const totalDuffs = selectedCoins.reduce((sum, utxo) => sum + utxo.satoshis, 0n)
  const hasActiveCollateral = selectedCoins.some(utxo => utxo.collateral === true)
  return {
    count: selectedCoins.length,
    totalDuffs,
    hasActiveCollateral,
    selectedCoins,
  }
}

export async function unlockSelectedRegistrationCoins(
  walletId: string,
  coins: readonly FeeSelectableUtxo[],
): Promise<RegistrationCoinsUnlockResult> {
  const unlockedCoins: FeeSelectableUtxo[] = []
  const failed: Array<{ coin: FeeSelectableUtxo; error: string }> = []

  for (const coin of coins) {
    try {
      await API.setUtxoLocked(walletId, coin.txid, coin.vout, false)
      unlockedCoins.push(coin)
    } catch (err) {
      failed.push({ coin, error: getErrorMessage(err) })
    }
  }

  if (unlockedCoins.length > 0) {
    invalidateAsyncCache('receiveAddress', walletId)
  }

  const unlockedDuffs = unlockedCoins.reduce((sum, coin) => sum + coin.satoshis, 0n)
  return { unlockedCoins, unlockedDuffs, failed }
}
