import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { Outpoint } from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  CopyIcon,
  HighlightedIdentifier,
  InfoCircleIcon,
  InfoTooltip,
  KeyIcon,
  LockIcon,
  PercentIcon,
  PlusIcon,
  ReceiveIcon,
  ServerIcon,
  SignIcon,
  SuccessIcon,
  Text,
  TransactionsIcon,
  WalletIcon,
} from '@renderer/components/dash-ui-kit-extended'
import { BoxIcon, CoinControlListIcon, CopyIcon2 } from '@renderer/components/dash-ui-kit-extended/icons'
import MasternodeFieldInput from '@renderer/components/pages/masternodes/nodes/MasternodeFieldInput'
import MasternodeTypeIcon from '@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import CheckRow from '@renderer/components/ui/CheckRow'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyOnContextMenu from '@renderer/components/ui/CopyOnContextMenu'
import CopyableError from '@renderer/components/ui/CopyableError'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import FadingScrollArea from '@renderer/components/ui/FadingScrollArea'
import HashField from '@renderer/components/ui/HashField'
import PasswordField from '@renderer/components/ui/PasswordField'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import ShareBar from '@renderer/components/ui/ShareBar'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import Spinner from '@renderer/components/ui/Spinner'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import { ADDRESS_ROW_IDENTIFIER_CLASS } from '@renderer/constants/addressRow'
import { DASH_UNIT } from '@renderer/constants/balance'
import { CLIPBOARD_COPY } from '@renderer/constants/clipboard'
import { MASTERNODE_YOUR_ADDRESSES_HEADING } from '@renderer/constants/masternodeAddresses'
import {
  COLLATERAL_PREP_UTXO_LIST_CLASS,
  MASTERNODE_COLLATERAL_PREP_COPY,
} from '@renderer/constants/masternodeCollateralPrep'
import { REGISTER_WIZARD_COPY, WIZARD_SECTION_ICON_CHIP } from '@renderer/constants/masternodeRegistration'
import { PROREG_DUST_THRESHOLD_DUFFS } from '@renderer/constants/masternodes'
import { RECEIVE_LABEL_MAX_LENGTH } from '@renderer/constants/receivePage'
import {
  POOL_PREP_MODE_OPTIONS,
  POOL_PREP_ROLE_META,
  SHARED_COIN_MODE_OPTIONS,
  SHARED_CREATE_MODE_OPTIONS,
  SHARED_FUNDING_MODE_OPTIONS,
  SHARED_OWNER_RECIPIENT_COPY,
  SHARED_REFUND_RECIPIENT_COPY,
  SHARED_REWARD_RECIPIENT_COPY,
  SHARED_WIZARD_COPY,
  SHARED_WIZARD_TOOLTIPS,
} from '@renderer/constants/sharedRegistration'
import { CHIP_ACTION, FIELD_COMPACT, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { TransferOperation } from '@renderer/enums/TransferOperation'
import { refreshAddresses } from '@renderer/hooks/useAdresses'
import { invalidateAsyncCache } from '@renderer/hooks/useAsyncWithCache'
import { addReceiveRequest, deleteReceiveRequest } from '@renderer/hooks/useReceiveRequests'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type {
  SharedCoinSelectionMode,
  SharedPreviewViewState,
  SharedStepAddressesProps,
  SharedStepConsentProps,
  SharedStepFundingProps,
  SharedStepPrepareWalletProps,
  SharedWizardDoneProps,
} from '@renderer/types/SharedRegistration'
import { isValidDashAddress, isValidDashChangeAddress } from '@renderer/utils/address'
import { dashToDuffs, davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'
import { isConfirmingUtxo } from '@renderer/utils/masternodeActions'
import {
  autoSelectCollateralPrepUtxos,
  pickFreshCollateralTargetAddress,
  planCollateralInvoiceSync,
  prepOutpointKey,
  resolveCollateralPrepSelectedKeys,
  resolveCreatedCollateralOutpoint,
  spendablePrepUtxos,
  summarizeCollateralPrepSelection,
} from '@renderer/utils/masternodeCollateralPrep'
import { formatSharePercent, masternodeChainBadge, shareRatio } from '@renderer/utils/masternodeNodes'
import {
  allSharedFundingCoins,
  formatPreparedPoolCopyText,
  resolvePoolAddresses,
} from '@renderer/utils/sharedPoolPrep'
import { formatConsentSignaturesForCopy } from '@renderer/utils/sharedRegistration'

function WizardSectionTitle({
  icon,
  title,
  tooltip,
  tooltipAriaLabel,
}: {
  icon: ReactNode
  title: string
  tooltip?: string
  tooltipAriaLabel?: string
}): React.JSX.Element {
  return (
    <div className={'flex items-center gap-2'}>
      <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>{icon}</span>
      <Text size={12} weight={'bold'} color={'brand'}>{title}</Text>
      {tooltip != null && (
        <InfoTooltip
          content={tooltip}
          ariaLabel={tooltipAriaLabel ?? title}
          className={'size-4 [&_svg]:size-3.5'}
        />
      )}
    </div>
  )
}

function SharedTxPreviewCards({ state }: { state: SharedPreviewViewState }): React.JSX.Element | null {
  const { preview, inspection, ownership } = state
  if (preview == null) return null

  const nodeTypeBadge = inspection != null ? masternodeChainBadge(inspection.nodeType) : null
  const signableShareSet = new Set(preview.signableShares)
  const walletOwnedShareSet = new Set(ownership.walletOwnedShareIndices)
  const orderedShares = [...preview.shares].sort((a, b) => {
    const aOwned = signableShareSet.has(a.index) ? 0 : 1
    const bOwned = signableShareSet.has(b.index) ? 0 : 1
    if (aOwned !== bOwned) return aOwned - bOwned
    return a.index - b.index
  })
  const fundingCount = preview.fundingInputs.length
  const fundingDisplay = fundingCount === 0
    ? SHARED_WIZARD_COPY.zeroFundingInputsValue
    : `${fundingCount} ${fundingCount === 1 ? 'input' : 'inputs'} · ${davToDash(preview.fundingTotalDuffs)} ${DASH_UNIT}`

  return (
    <>
      {preview.warning != null && (
        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={preview.warning}
        />
      )}

      <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
        <WizardSectionTitle
          icon={<ServerIcon size={12} color={'currentColor'} />}
          title={SHARED_WIZARD_COPY.summarySection}
        />
        {inspection != null && nodeTypeBadge != null && (
          <>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.nodeTypeLabel}</Text>
              <CustomBadge text={nodeTypeBadge.text} size={'s'} className={nodeTypeBadge.className} />
            </div>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.serviceLabel}</Text>
              <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                {inspection.serviceAddress ?? SHARED_WIZARD_COPY.unassignedService}
              </Text>
            </div>
          </>
        )}
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.consentHashLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            <HighlightedIdentifier className={'min-w-0 text-xs!'}>{preview.consentHash}</HighlightedIdentifier>
            <CopyButton text={preview.consentHash} className={'shrink-0'} />
          </div>
        </div>
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.collateralLabel}</Text>
          <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
            {`${davToDash(preview.collateralDuffs)} ${DASH_UNIT}`}
          </Text>
        </div>
        {inspection != null && (
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.consentedSharesLabel}</Text>
            <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
              {`${inspection.consentedShareCount} / ${preview.shares.length}`}
            </Text>
          </div>
        )}
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.signableSharesLabel}</Text>
          <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
            {`${preview.signableShares.length} / ${preview.shares.length}`}
          </Text>
        </div>
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.walletFundingLabel}</Text>
          <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
            {fundingDisplay}
          </Text>
        </div>
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.otherInputsLabel}</Text>
          <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{String(preview.unresolvedInputs)}</Text>
        </div>
      </div>

      <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
        <WizardSectionTitle
          icon={<PercentIcon size={12} color={'currentColor'} />}
          title={SHARED_WIZARD_COPY.sharesSection}
        />
        <div className={'flex flex-col gap-1.5'}>
          {orderedShares.map((share) => {
            const owned = signableShareSet.has(share.index)
            const walletDerived = walletOwnedShareSet.has(share.index)
            const consented = inspection?.shareConsentValid[share.index] === true
            const ratio = shareRatio(share.amountDuffs, preview.collateralDuffs)
            return (
              <div key={share.index} className={`flex flex-col gap-2 ${SURFACE_ROW}`}>
                <div className={'flex min-w-0 flex-wrap items-center justify-between gap-2'}>
                  <div className={'flex min-w-0 flex-1 flex-wrap items-center gap-1.5'}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 tabular-nums'}>
                      {`#${share.index + 1}`}
                    </Text>
                    <CustomBadge
                      variant={owned ? 'accent' : 'muted'}
                      text={owned ? SHARED_WIZARD_COPY.yourShareBadge : SHARED_WIZARD_COPY.participantBadge}
                      className={'shrink-0'}
                    />
                    {walletDerived && (
                      <CustomBadge
                        variant={'default'}
                        text={SHARED_WIZARD_COPY.walletAddressBadge}
                        className={'shrink-0'}
                      />
                    )}
                    {inspection != null && (
                      <CustomBadge
                        variant={consented ? 'accent' : 'muted'}
                        text={consented ? SHARED_WIZARD_COPY.consentedBadge : SHARED_WIZARD_COPY.awaitingConsentBadge}
                        className={'shrink-0'}
                      />
                    )}
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-medium!'}>{share.ownerAddress}</HighlightedIdentifier>
                  </div>
                  <div className={'flex shrink-0 items-baseline gap-2'}>
                    <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {`${davToDash(share.amountDuffs)} ${DASH_UNIT}`}
                    </Text>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                      {formatSharePercent(ratio)}
                    </Text>
                  </div>
                </div>
                {(share.rewardAddress != null || share.refundAddress != null) && (
                  <div className={'flex flex-col gap-1 text-[0.6875rem]'}>
                    {share.rewardAddress != null && (
                      <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
                        <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                          {SHARED_WIZARD_COPY.rewardAddressPrefix}
                        </Text>
                        <HighlightedIdentifier className={'min-w-0 text-[0.625rem]!'}>{share.rewardAddress}</HighlightedIdentifier>
                        {ownership.walletAddressSet.has(share.rewardAddress) && (
                          <CustomBadge variant={'default'} text={SHARED_WIZARD_COPY.thisWalletBadge} className={'shrink-0'} />
                        )}
                      </div>
                    )}
                    {share.refundAddress != null && (
                      <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
                        <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                          {SHARED_WIZARD_COPY.refundAddressPrefix}
                        </Text>
                        <HighlightedIdentifier className={'min-w-0 text-[0.625rem]!'}>{share.refundAddress}</HighlightedIdentifier>
                        {ownership.walletAddressSet.has(share.refundAddress) && (
                          <CustomBadge variant={'default'} text={SHARED_WIZARD_COPY.thisWalletBadge} className={'shrink-0'} />
                        )}
                      </div>
                    )}
                  </div>
                )}
                <ShareBar share={ratio} />
              </div>
            )
          })}
        </div>
      </div>

      <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
        <WizardSectionTitle
          icon={<TransactionsIcon size={12} color={'currentColor'} />}
          title={SHARED_WIZARD_COPY.fundingAndOutputsSection}
        />
        <Text size={12} weight={'bold'} color={'brand'} opacity={70}>{SHARED_WIZARD_COPY.fundingInputsSection}</Text>
        {preview.fundingInputs.length === 0 ? (
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            {SHARED_WIZARD_COPY.noWalletFundingInputs}
          </Text>
        ) : (
          <div className={'flex flex-col gap-1.5'}>
            {preview.fundingInputs.map(input => (
              <div key={input.index} className={`flex items-center justify-between gap-3 ${SURFACE_ROW}`}>
                <div className={'flex min-w-0 items-center gap-2'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0 tabular-nums'}>
                    {`#${input.index}`}
                  </Text>
                  <HighlightedIdentifier className={'min-w-0 text-xs! font-medium!'}>{input.address}</HighlightedIdentifier>
                </div>
                <Text size={12} weight={'extrabold'} color={'brand'} className={'shrink-0 tabular-nums'}>
                  {`${davToDash(input.amountDuffs)} ${DASH_UNIT}`}
                </Text>
              </div>
            ))}
          </div>
        )}

        <Text size={12} weight={'bold'} color={'brand'} opacity={70} className={'pt-1'}>
          {SHARED_WIZARD_COPY.outputsSection}
        </Text>
        <div className={'flex flex-col gap-1.5'}>
          {preview.outputs.map((output, idx) => (
            <div key={`${idx}:${output.address ?? 'collateral'}`} className={`flex items-center justify-between gap-3 ${SURFACE_ROW}`}>
              <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
                {output.collateral && (
                  <CustomBadge variant={'accent'} text={SHARED_WIZARD_COPY.collateralOutputBadge} className={'shrink-0'} />
                )}
                {output.address != null ? (
                  <>
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-medium!'}>{output.address}</HighlightedIdentifier>
                    {ownership.walletAddressSet.has(output.address) && (
                      <CustomBadge variant={'default'} text={SHARED_WIZARD_COPY.thisWalletBadge} className={'shrink-0'} />
                    )}
                  </>
                ) : (
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                    {output.collateral ? SHARED_WIZARD_COPY.collateralScriptDescription : SHARED_WIZARD_COPY.changeOutputFallback}
                  </Text>
                )}
              </div>
              <Text size={12} weight={'bold'} color={'brand'} className={'shrink-0 tabular-nums'}>
                {`${davToDash(output.amountDuffs)} ${DASH_UNIT}`}
              </Text>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

export function SharedStepPrepareWallet({
  walletId,
  network,
  draft,
  updateDraft,
  utxos,
  utxosLoading,
  utxosError,
  onRetryUtxos,
  receiving,
  requests,
  claimedAddresses,
  labelsByAddress,
  badgeFor,
  addressesLoading,
  addressesError,
  onRetryAddresses,
  onSkipToSign,
  onPreparedOutpoint,
}: SharedStepPrepareWalletProps): React.JSX.Element {
  const passwordId = useId()
  const addressNetwork = network ?? undefined
  const allCoins = useMemo(() => allSharedFundingCoins(utxos), [utxos])
  const spendableCoins = useMemo(() => spendablePrepUtxos(utxos), [utxos])
  const coinByKey = useMemo(() => new Map(spendableCoins.map(coin => [prepOutpointKey(coin), coin])), [spendableCoins])
  const selectedEntry = useMemo(
    () => allCoins.find(option => option.outpoint === draft.selectedOutpoint) ?? allCoins[0] ?? null,
    [allCoins, draft.selectedOutpoint],
  )

  const [unlockingKey, setUnlockingKey] = useState<string | null>(null)
  const [creatingAddress, setCreatingAddress] = useState(false)
  const [deriveError, setDeriveError] = useState<string | null>(null)
  const [savingLabel, setSavingLabel] = useState(false)
  const [labelSaved, setLabelSaved] = useState(false)
  const [feeDuffs, setFeeDuffs] = useState<bigint | null>(null)
  const [feeEstimating, setFeeEstimating] = useState(false)
  const [feeError, setFeeError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const autoDerivedRef = useRef(false)

  useEffect(() => {
    if (draft.fundingMode !== 'existing' || draft.selectedOutpoint !== '' || allCoins.length === 0) return
    const unlockedConfirmed = allCoins.find(option => !option.utxo.isLocked && option.utxo.height > 0)
    if (unlockedConfirmed != null) {
      updateDraft({ selectedOutpoint: unlockedConfirmed.outpoint })
    }
  }, [draft.fundingMode, draft.selectedOutpoint, allCoins])

  useEffect(() => {
    if (draft.fundingMode !== 'create' || addressesLoading || draft.depositAddress !== '' || creatingAddress) return
    const freshClean = pickFreshCollateralTargetAddress(receiving, claimedAddresses, labelsByAddress)
    if (freshClean != null) {
      setDeriveError(null)
      updateDraft({ depositAddress: freshClean })
      return
    }
    if (!autoDerivedRef.current && addressesError == null) {
      autoDerivedRef.current = true
      setCreatingAddress(true)
      void API.addWalletAddress(walletId, false)
        .then((created) => {
          updateDraft({ depositAddress: created })
          invalidateAsyncCache('receiveAddress', walletId)
          void refreshAddresses(walletId)
        })
        .catch((err) => {
          setDeriveError(getErrorMessage(err))
        })
        .finally(() => {
          setCreatingAddress(false)
        })
    }
  }, [
    draft.fundingMode,
    draft.depositAddress,
    addressesLoading,
    addressesError,
    creatingAddress,
    receiving,
    claimedAddresses,
    labelsByAddress,
    walletId,
  ])

  const isConsolidate = draft.fundingMode === 'create' && draft.createMode === 'consolidate'
  const stakeDuffs = useMemo(() => {
    if (!isConsolidate || draft.stakeAmountDash.trim() === '') return 0n
    return dashToDuffs(draft.stakeAmountDash)
  }, [isConsolidate, draft.stakeAmountDash])
  const hasValidStakeAmount = stakeDuffs >= PROREG_DUST_THRESHOLD_DUFFS

  const selectedKeys = useMemo(
    () => (hasValidStakeAmount
      ? resolveCollateralPrepSelectedKeys(draft.coinSelectionMode, spendableCoins, stakeDuffs, draft.manualCoinKeys)
      : []),
    [hasValidStakeAmount, draft.coinSelectionMode, spendableCoins, stakeDuffs, draft.manualCoinKeys],
  )
  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys])
  const selectedOutpoints = useMemo<Outpoint[]>(
    () => selectedKeys.flatMap((key) => {
      const coin = coinByKey.get(key)
      return coin != null ? [{ txid: coin.txid, vout: coin.vout }] : []
    }),
    [selectedKeys, coinByKey],
  )
  const selectedTotal = useMemo(
    () => selectedKeys.reduce((sum, key) => sum + (coinByKey.get(key)?.satoshis ?? 0n), 0n),
    [selectedKeys, coinByKey],
  )
  const targetValid = isValidDashChangeAddress(draft.depositAddress, addressNetwork)

  useEffect(() => {
    if (!isConsolidate || !hasValidStakeAmount || !targetValid || selectedOutpoints.length === 0 || selectedTotal < stakeDuffs) {
      setFeeDuffs(null)
      setFeeEstimating(false)
      setFeeError(null)
      return
    }
    let cancelled = false
    setFeeEstimating(true)
    setFeeError(null)
    void API.estimateFee(walletId, TransferOperation.CoreSend, {
      amountCredits: 0n,
      recipient: draft.depositAddress.trim(),
      amountDuffs: stakeDuffs,
      coreSource: { kind: 'outpoints', outpoints: selectedOutpoints },
    })
      .then((quote) => {
        if (!cancelled) setFeeDuffs(quote.feeDuffs)
      })
      .catch((err) => {
        if (!cancelled) {
          setFeeDuffs(null)
          setFeeError(getErrorMessage(err))
        }
      })
      .finally(() => {
        if (!cancelled) setFeeEstimating(false)
      })
    return () => {
      cancelled = true
    }
  }, [isConsolidate, draft.depositAddress, walletId, hasValidStakeAmount, targetValid, selectedOutpoints, selectedTotal, stakeDuffs])

  const summary = useMemo(
    () => summarizeCollateralPrepSelection(spendableCoins, selectedKeySet, stakeDuffs, feeDuffs),
    [spendableCoins, selectedKeySet, stakeDuffs, feeDuffs],
  )

  const handleCoinModeChange = (nextMode: SharedCoinSelectionMode): void => {
    setSubmitError(null)
    if (nextMode === 'manual' && draft.coinSelectionMode === 'auto' && hasValidStakeAmount) {
      updateDraft({
        coinSelectionMode: nextMode,
        manualCoinKeys: autoSelectCollateralPrepUtxos(spendableCoins, stakeDuffs),
      })
      return
    }
    updateDraft({ coinSelectionMode: nextMode })
  }

  const toggleManualCoin = (key: string, checked: boolean): void => {
    if (draft.coinSelectionMode !== 'manual') return
    setSubmitError(null)
    const next = checked
      ? (draft.manualCoinKeys.includes(key) ? draft.manualCoinKeys : [...draft.manualCoinKeys, key])
      : draft.manualCoinKeys.filter(item => item !== key)
    updateDraft({ manualCoinKeys: next })
  }

  const handleUnlockCoin = async (txid: string, vout: number): Promise<void> => {
    const key = `${txid}:${vout}`
    setUnlockingKey(key)
    try {
      await API.setUtxoLocked(walletId, txid, vout, false)
      onRetryUtxos()
    } finally {
      setUnlockingKey(null)
    }
  }

  const handleSaveDepositLabel = async (): Promise<void> => {
    if (savingLabel || !targetValid) return
    setSavingLabel(true)
    setSubmitError(null)
    try {
      const addr = draft.depositAddress.trim()
      const desiredLabel = draft.depositLabel.trim() || SHARED_WIZARD_COPY.defaultStakeLabel
      const existing = requests.find(req => req.address === addr)
      if (existing != null) await deleteReceiveRequest(walletId, existing.id)
      await addReceiveRequest(walletId, addr, desiredLabel, hasValidStakeAmount ? stakeDuffs : null)
      setLabelSaved(true)
    } catch (err) {
      setSubmitError(getErrorMessage(err))
    } finally {
      setSavingLabel(false)
    }
  }

  const canCreateTransfer = !submitting
    && !creatingAddress
    && !feeEstimating
    && targetValid
    && hasValidStakeAmount
    && selectedOutpoints.length > 0
    && summary.enough
    && password.length > 0

  const handleCreateTransfer = async (): Promise<void> => {
    if (!canCreateTransfer) return
    const trimmedAddress = draft.depositAddress.trim()
    const trimmedLabel = draft.depositLabel.trim() || SHARED_WIZARD_COPY.defaultStakeLabel
    setSubmitting(true)
    setPasswordInvalid(false)
    setSubmitError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        setPasswordInvalid(true)
        return
      }
      const invoiceSync = planCollateralInvoiceSync(trimmedAddress, trimmedLabel, stakeDuffs, requests)
      if (invoiceSync.deleteRequestId != null) {
        await deleteReceiveRequest(walletId, invoiceSync.deleteRequestId)
      }
      if (invoiceSync.createRequest != null) {
        await addReceiveRequest(walletId, trimmedAddress, invoiceSync.createRequest.label, invoiceSync.createRequest.amountDuffs)
      }
      const sent = await API.sendTransaction(
        walletId,
        [{ address: trimmedAddress, amountDuffs: stakeDuffs }],
        password,
        { kind: 'outpoints', outpoints: selectedOutpoints },
      )
      const refreshed = await API.getUtxos(walletId).catch(() => [])
      const createdOutpoint = resolveCreatedCollateralOutpoint(sent.txid, stakeDuffs, refreshed)
      invalidateAsyncCache('receiveAddress', walletId)
      void refreshAddresses(walletId)
      void refreshBalance(walletId)
      onRetryUtxos()
      setPassword('')
      autoDerivedRef.current = false
      onPreparedOutpoint(createdOutpoint)
    } catch (err) {
      setSubmitError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const selectedCoinReady = selectedEntry != null && !selectedEntry.utxo.isLocked && !isConfirmingUtxo(selectedEntry.utxo)

  return (
    <div className={'flex flex-col gap-3'}>
      <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<BoxIcon size={12} color={'currentColor'} />}
            title={SHARED_WIZARD_COPY.fundingSectionTitle}
            tooltip={SHARED_WIZARD_TOOLTIPS.fundingStep}
          />
          <div className={'flex flex-wrap items-center gap-2'}>
            <button type={'button'} onClick={onSkipToSign} className={CHIP_ACTION}>
              {SHARED_WIZARD_COPY.skipToSignAction}
            </button>
            <SegmentedControl
              appearance={SegmentedControlAppearance.Pill}
              ariaLabel={SHARED_WIZARD_COPY.fundingSectionTitle}
              options={SHARED_FUNDING_MODE_OPTIONS}
              value={draft.fundingMode}
              onChange={fundingMode => updateDraft({ fundingMode })}
              disabled={submitting}
            />
          </div>
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'leading-[135%]'}>
          {draft.fundingMode === 'existing'
            ? SHARED_WIZARD_COPY.fundingSelectDescription
            : SHARED_WIZARD_COPY.fundingCreateDescription}
        </Text>
      </div>

      {draft.fundingMode === 'existing' ? (
        <>
          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <WizardSectionTitle
              icon={<CoinControlListIcon width={12} height={12} />}
              title={SHARED_WIZARD_COPY.coinsSectionTitle}
              tooltip={SHARED_WIZARD_TOOLTIPS.coinsSelection}
            />
            {utxosLoading && allCoins.length === 0 ? (
              <ListSkeleton rows={2} rowClassName={'h-14 rounded-[.875rem]'} />
            ) : utxosError != null && allCoins.length === 0 ? (
              <Alert
                tone={AlertTone.Warning}
                icon={<InfoCircleIcon size={14} />}
                title={utxosError}
                actions={(
                  <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onRetryUtxos}>
                    {REGISTER_WIZARD_COPY.retryButton}
                  </Button>
                )}
              />
            ) : allCoins.length === 0 ? (
              <div className={'flex flex-wrap items-center justify-between gap-3 rounded-[.875rem] dash-block px-3.5 py-3'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'min-w-0 flex-1'}>
                  {SHARED_WIZARD_COPY.noWalletCoins}
                </Text>
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary-light'}
                  onClick={() => updateDraft({ fundingMode: 'create' })}
                  className={'shrink-0 rounded-[.75rem]'}
                >
                  {SHARED_WIZARD_COPY.switchToCreateAction}
                </Button>
              </div>
            ) : (
              <>
                <FadingScrollArea enabled className={COLLATERAL_PREP_UTXO_LIST_CLASS}>
                  <div className={'flex flex-col gap-2 pr-0.5'}>
                    {allCoins.map(({ utxo, outpoint }) => {
                      const checked = selectedEntry?.outpoint === outpoint
                      const addrBadge = badgeFor(utxo.address)
                      const confirming = isConfirmingUtxo(utxo)
                      const isSuccessTone = !utxo.isLocked && !confirming
                      return (
                        <CheckRow
                          key={outpoint}
                          label={`Select ${utxo.address}, ${outpoint}`}
                          checked={checked}
                          disabled={submitting}
                          dimChildren={false}
                          tone={isSuccessTone ? 'success' : 'default'}
                          onChange={() => updateDraft({ selectedOutpoint: outpoint })}
                        >
                          <div className={'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5'}>
                            <div className={'flex min-w-0 flex-wrap items-center gap-1.5'}>
                              <HighlightedIdentifier className={ADDRESS_ROW_IDENTIFIER_CLASS}>
                                {utxo.address}
                              </HighlightedIdentifier>
                              {addrBadge && <CustomBadge variant={'accent'} size={'xs'} text={addrBadge} className={'shrink-0'} />}
                              {confirming && (
                                <CustomBadge variant={'warning'} size={'xs'} text={SHARED_WIZARD_COPY.confirmingBadge} className={'shrink-0'} />
                              )}
                              {utxo.isLocked && (
                                <>
                                  <CustomBadge
                                    variant={'warning'}
                                    size={'xs'}
                                    icon={<LockIcon size={9} color={'currentColor'} />}
                                    text={SHARED_WIZARD_COPY.lockedBadge}
                                    className={'shrink-0'}
                                  />
                                  <button
                                    type={'button'}
                                    disabled={unlockingKey === outpoint}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      void handleUnlockCoin(utxo.txid, utxo.vout)
                                    }}
                                    className={CHIP_ACTION}
                                  >
                                    {unlockingKey === outpoint ? SHARED_WIZARD_COPY.unlockingCoin : SHARED_WIZARD_COPY.unlockCoinAction}
                                  </button>
                                </>
                              )}
                            </div>
                            <Text
                              reset
                              size={14}
                              weight={'bold'}
                              color={'brand'}
                              className={`whitespace-nowrap text-right tabular-nums ${isSuccessTone ? 'text-dash-green!' : ''}`}
                            >
                              {`${davToDash(utxo.satoshis)} ${DASH_UNIT}`}
                            </Text>
                            <CopyOnContextMenu
                              text={outpoint}
                              title={CLIPBOARD_COPY.rightClickCopyUtxo}
                              className={'pointer-events-auto col-span-2 w-fit max-w-full cursor-context-menu'}
                            >
                              <HighlightedIdentifier className={'min-w-0 font-mono! text-[0.625rem]! leading-[1.1rem]! break-all opacity-60'}>
                                {outpoint}
                              </HighlightedIdentifier>
                            </CopyOnContextMenu>
                          </div>
                        </CheckRow>
                      )
                    })}
                  </div>
                </FadingScrollArea>
                <div className={'flex items-center justify-between gap-4 border-t border-dash-primary-dark-blue/8 pt-2.5 dark:border-white/10'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                    {SHARED_WIZARD_COPY.selectedUtxoLabel}
                  </Text>
                  <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                    {selectedEntry != null
                      ? `${davToDash(selectedEntry.utxo.satoshis)} ${DASH_UNIT}`
                      : SHARED_WIZARD_COPY.noneSelectedValue}
                  </Text>
                </div>
              </>
            )}
          </div>

          {selectedEntry != null && (
            <>
              {selectedEntry.utxo.isLocked ? (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<LockIcon size={14} color={'currentColor'} />}
                  title={SHARED_WIZARD_COPY.lockedWarningTitle}
                  description={SHARED_WIZARD_COPY.lockedWarningDescription}
                  actions={(
                    <Button
                      type={'button'}
                      size={'compact'}
                      colorScheme={'primary-light'}
                      disabled={unlockingKey === selectedEntry.outpoint}
                      onClick={() => { void handleUnlockCoin(selectedEntry.utxo.txid, selectedEntry.utxo.vout) }}
                    >
                      {unlockingKey === selectedEntry.outpoint ? SHARED_WIZARD_COPY.unlockingCoin : SHARED_WIZARD_COPY.unlockCoinAction}
                    </Button>
                  )}
                />
              ) : isConfirmingUtxo(selectedEntry.utxo) ? (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={14} />}
                  title={SHARED_WIZARD_COPY.confirmingWarningTitle}
                  description={SHARED_WIZARD_COPY.confirmingWarningDescription}
                />
              ) : (
                <Alert
                  tone={AlertTone.Success}
                  icon={<CheckIcon size={14} className={'[&_circle]:hidden'} />}
                  title={SHARED_WIZARD_COPY.readyUtxoTitle}
                  description={SHARED_WIZARD_COPY.readyUtxoDescription}
                />
              )}

              {selectedCoinReady && (
                <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
                  <div className={'flex flex-col gap-1'}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.fundingAddressField}</Text>
                    <div className={'flex items-center justify-between gap-2 rounded-[.875rem] dash-block px-3.5 py-2.5'}>
                      <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! font-mono! break-all'}>
                        {selectedEntry.utxo.address}
                      </HighlightedIdentifier>
                      <CopyButton text={selectedEntry.utxo.address} className={'shrink-0'} />
                    </div>
                  </div>
                  <div className={'flex flex-col gap-1'}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.fundingOutpointField}</Text>
                    <div className={'flex items-center justify-between gap-2 rounded-[.875rem] dash-block px-3.5 py-2.5'}>
                      <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! font-mono! break-all'}>
                        {selectedEntry.outpoint}
                      </HighlightedIdentifier>
                      <CopyButton text={selectedEntry.outpoint} className={'shrink-0'} />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
            <div className={'flex flex-wrap items-center justify-between gap-2'}>
              <WizardSectionTitle
                icon={<ReceiveIcon size={12} color={'currentColor'} />}
                title={SHARED_WIZARD_COPY.destinationAddressTitle}
                tooltip={SHARED_WIZARD_TOOLTIPS.destinationAddress}
              />
              <SegmentedControl
                appearance={SegmentedControlAppearance.Pill}
                ariaLabel={SHARED_WIZARD_COPY.destinationAddressTitle}
                options={SHARED_CREATE_MODE_OPTIONS}
                value={draft.createMode}
                onChange={(createMode) => {
                  setSubmitError(null)
                  updateDraft({ createMode })
                }}
                disabled={submitting}
              />
            </div>

            {(addressesLoading || creatingAddress) && draft.depositAddress === '' ? (
              <ListSkeleton rows={1} rowClassName={'h-[3.25rem] rounded-2xl'} />
            ) : (addressesError ?? deriveError) != null && draft.depositAddress === '' ? (
              <Alert
                tone={AlertTone.Warning}
                icon={<InfoCircleIcon size={14} />}
                title={(addressesError ?? deriveError)!}
                actions={(
                  <Button
                    type={'button'}
                    size={'compact'}
                    colorScheme={'primary-light'}
                    onClick={() => {
                      setDeriveError(null)
                      autoDerivedRef.current = false
                      onRetryAddresses()
                    }}
                  >
                    {REGISTER_WIZARD_COPY.retryButton}
                  </Button>
                )}
              />
            ) : (
              <div className={'min-h-[3.25rem] flex items-center justify-between gap-2 rounded-2xl dash-block px-4 py-2.5'}>
                <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                  {draft.depositAddress}
                </HighlightedIdentifier>
                <CopyButton text={draft.depositAddress} className={'shrink-0'} />
              </div>
            )}

            <div className={`grid grid-cols-1 ${isConsolidate ? 'sm:grid-cols-2' : ''} gap-3`}>
              <div className={'flex flex-col gap-1.5'}>
                <div className={'flex items-center justify-between gap-2'}>
                  <Text size={12} weight={'bold'} color={'brand'}>{SHARED_WIZARD_COPY.labelField}</Text>
                  <button
                    type={'button'}
                    disabled={savingLabel || !targetValid || submitting}
                    onClick={() => { void handleSaveDepositLabel() }}
                    className={CHIP_ACTION}
                  >
                    {savingLabel
                      ? SHARED_WIZARD_COPY.savingLabel
                      : labelSaved
                        ? SHARED_WIZARD_COPY.labelSaved
                        : SHARED_WIZARD_COPY.saveLabelAction}
                  </button>
                </div>
                <MasternodeFieldInput
                  value={draft.depositLabel}
                  onChange={(depositLabel) => {
                    setLabelSaved(false)
                    updateDraft({ depositLabel })
                  }}
                  maxLength={RECEIVE_LABEL_MAX_LENGTH}
                  ariaLabel={SHARED_WIZARD_COPY.labelField}
                  placeholder={SHARED_WIZARD_COPY.labelPlaceholder}
                  disabled={submitting}
                />
              </div>
              {isConsolidate && (
                <div className={'flex flex-col gap-1.5'}>
                  <Text size={12} weight={'bold'} color={'brand'}>{SHARED_WIZARD_COPY.stakeAmountLabel}</Text>
                  <MasternodeFieldInput
                    value={draft.stakeAmountDash}
                    onChange={(stakeAmountDash) => {
                      setSubmitError(null)
                      updateDraft({ stakeAmountDash })
                    }}
                    ariaLabel={SHARED_WIZARD_COPY.stakeAmountLabel}
                    placeholder={SHARED_WIZARD_COPY.stakeAmountPlaceholder}
                    tabular
                    suffix={DASH_UNIT}
                    disabled={submitting}
                    invalid={draft.stakeAmountDash.trim() !== '' && !hasValidStakeAmount}
                  />
                </div>
              )}
            </div>

            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'leading-[135%]'}>
              {isConsolidate ? SHARED_WIZARD_COPY.consolidateHint : SHARED_WIZARD_COPY.externalDepositHint}
            </Text>
          </div>

          {isConsolidate && hasValidStakeAmount && (
            <>
              <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
                <div className={'flex flex-wrap items-center justify-between gap-2'}>
                  <WizardSectionTitle
                    icon={<CoinControlListIcon width={12} height={12} />}
                    title={MASTERNODE_COLLATERAL_PREP_COPY.coinsSection}
                  />
                  <SegmentedControl
                    appearance={SegmentedControlAppearance.Pill}
                    ariaLabel={MASTERNODE_COLLATERAL_PREP_COPY.coinModeAriaLabel}
                    options={SHARED_COIN_MODE_OPTIONS}
                    value={draft.coinSelectionMode}
                    onChange={handleCoinModeChange}
                    disabled={submitting}
                  />
                </div>
                {spendableCoins.length === 0 ? (
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                    {MASTERNODE_COLLATERAL_PREP_COPY.noSpendableCoins}
                  </Text>
                ) : (
                  <FadingScrollArea enabled className={COLLATERAL_PREP_UTXO_LIST_CLASS}>
                    <div className={`flex flex-col gap-2 pr-0.5 ${draft.coinSelectionMode === 'auto' ? 'opacity-65' : ''}`}>
                      {spendableCoins.map((coin) => {
                        const key = prepOutpointKey(coin)
                        const checked = selectedKeySet.has(key)
                        return (
                          <CheckRow
                            key={key}
                            label={`Select ${coin.address}, ${key}`}
                            checked={checked}
                            disabled={submitting}
                            dimChildren={false}
                            onChange={(nextChecked) => {
                              if (draft.coinSelectionMode === 'auto') {
                                updateDraft({ coinSelectionMode: 'manual', manualCoinKeys: [key] })
                                return
                              }
                              toggleManualCoin(key, nextChecked)
                            }}
                          >
                            <div className={'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5'}>
                              <HighlightedIdentifier className={ADDRESS_ROW_IDENTIFIER_CLASS}>{coin.address}</HighlightedIdentifier>
                              <Text reset size={14} weight={'bold'} color={'brand'} className={'whitespace-nowrap text-right tabular-nums'}>
                                {`${davToDash(coin.satoshis)} ${DASH_UNIT}`}
                              </Text>
                              <HighlightedIdentifier className={'col-span-2 min-w-0 font-mono! text-[0.625rem]! break-all opacity-60'}>
                                {key}
                              </HighlightedIdentifier>
                            </div>
                          </CheckRow>
                        )
                      })}
                    </div>
                  </FadingScrollArea>
                )}
              </div>

              <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
                <WizardSectionTitle
                  icon={<TransactionsIcon size={12} color={'currentColor'} />}
                  title={SHARED_WIZARD_COPY.createTransferSummary}
                />
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.stakeOutputLabel}</Text>
                  <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>{`${davToDash(stakeDuffs)} ${DASH_UNIT}`}</Text>
                </div>
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.selectedInputsLabel}</Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                    {`${summary.selectedCount} · ${davToDash(summary.selectedTotal)} ${DASH_UNIT}`}
                  </Text>
                </div>
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.networkFeeLabel}</Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                    {feeEstimating ? SHARED_WIZARD_COPY.estimatingFee : summary.feeDuffs != null ? `${davToDash(summary.feeDuffs)} ${DASH_UNIT}` : '—'}
                  </Text>
                </div>
                {summary.changeDuffs != null && (
                  <div className={'flex items-center justify-between gap-4'}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{SHARED_WIZARD_COPY.changeReturnedLabel}</Text>
                    <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{`${davToDash(summary.changeDuffs)} ${DASH_UNIT}`}</Text>
                  </div>
                )}
              </div>

              {summary.shortfallDuffs > 0n && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={16} color={'currentColor'} />}
                  title={`${SHARED_WIZARD_COPY.insufficientFundsPrefix} ${davToDash(summary.shortfallDuffs)} ${SHARED_WIZARD_COPY.insufficientFundsSuffix}`}
                />
              )}
              {feeError != null && summary.shortfallDuffs === 0n && (
                <Alert tone={AlertTone.Warning} icon={<InfoCircleIcon size={16} color={'currentColor'} />} title={feeError} />
              )}
              {submitError != null && <CopyableError message={submitError} />}

              <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
                <WizardSectionTitle
                  icon={<LockIcon size={12} color={'currentColor'} />}
                  title={SHARED_WIZARD_COPY.createTransferAuthorize}
                />
                <PasswordField
                  id={passwordId}
                  hideLabel
                  value={password}
                  onChange={(value) => {
                    setPasswordInvalid(false)
                    setSubmitError(null)
                    setPassword(value)
                  }}
                  onSubmit={() => { void handleCreateTransfer() }}
                  error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
                  disabled={submitting}
                  autoFocus={false}
                />
                <Button
                  type={'button'}
                  colorScheme={'primary'}
                  size={'md'}
                  disabled={!canCreateTransfer}
                  onClick={() => { void handleCreateTransfer() }}
                  className={'mt-1 w-full rounded-[.9375rem] gap-2'}
                >
                  {submitting && <Spinner size={16} className={'text-current'} />}
                  {submitting ? SHARED_WIZARD_COPY.creatingTransfer : SHARED_WIZARD_COPY.createTransferButton}
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

export function SharedStepAddresses({
  walletId,
  network,
  draft,
  updateDraft,
  selectedCoin,
  receiving,
  requests,
  claimedAddresses,
  addressOptions,
  badgeFor,
  addressesLoading,
  addressesError,
  onRetryAddresses,
}: SharedStepAddressesProps): React.JSX.Element {
  const addressNetwork = network ?? undefined
  const [revealing, setRevealing] = useState(false)
  const [savingLabels, setSavingLabels] = useState(false)
  const [labelsSaved, setLabelsSaved] = useState(false)
  const [copiedAll, setCopiedAll] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const claimed = useMemo(() => new Set(claimedAddresses), [claimedAddresses])
  const explicitFundingAddress = selectedCoin?.address ?? (draft.depositAddress.trim() || null)
  const { addresses, missingCount } = useMemo(
    () => resolvePoolAddresses({
      mode: draft.addressLayout,
      receiving,
      claimedAddresses: claimed,
      selectedFundingAddress: explicitFundingAddress,
      pinnedAddresses: draft.pinnedWalletAddresses,
    }),
    [draft.addressLayout, receiving, claimed, explicitFundingAddress, draft.pinnedWalletAddresses],
  )

  useEffect(() => {
    const pinned = draft.pinnedWalletAddresses
    const nextFunding = explicitFundingAddress ?? pinned.funding
    const nextOwner = addresses.owner ?? pinned.owner
    const nextReward = addresses.reward ?? pinned.reward
    const nextRefund = addresses.refund ?? pinned.refund
    if (
      nextFunding !== pinned.funding
      || nextOwner !== pinned.owner
      || nextReward !== pinned.reward
      || nextRefund !== pinned.refund
    ) {
      updateDraft({
        pinnedWalletAddresses: {
          funding: nextFunding,
          owner: nextOwner,
          reward: nextReward,
          refund: nextRefund,
        },
      })
    }
  }, [explicitFundingAddress, addresses.owner, addresses.reward, addresses.refund, draft.pinnedWalletAddresses])

  const resolvedOwner = draft.addressLayout === 'single'
    ? addresses.owner
    : draft.ownerMode === 'wallet'
      ? addresses.owner
      : draft.customOwnerAddress.trim() || null
  const resolvedReward = draft.addressLayout === 'single'
    ? addresses.reward
    : draft.rewardMode === 'wallet'
      ? addresses.reward
      : draft.customRewardAddress.trim() || null
  const resolvedRefund = draft.addressLayout === 'single'
    ? addresses.refund
    : draft.refundMode === 'wallet'
      ? addresses.refund
      : draft.customRefundAddress.trim() || null

  const handleGenerateAddresses = async (): Promise<void> => {
    if (revealing) return
    setRevealing(true)
    setActionError(null)
    try {
      const count = Math.max(1, missingCount)
      for (let i = 0; i < count; i++) {
        await API.addWalletAddress(walletId, false)
      }
      await refreshAddresses(walletId)
      setLabelsSaved(false)
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setRevealing(false)
    }
  }

  const handleSaveLabels = async (): Promise<void> => {
    if (savingLabels) return
    setSavingLabels(true)
    setActionError(null)
    try {
      const existingByAddr = new Set(requests.map(req => req.address))
      if (draft.addressLayout === 'single') {
        if (resolvedOwner != null && !existingByAddr.has(resolvedOwner)) {
          await addReceiveRequest(walletId, resolvedOwner, 'Pool · Shared Masternode', null)
        }
      } else {
        const pairs: Array<[string | null, string]> = [
          [addresses.funding, POOL_PREP_ROLE_META.funding.label],
          [resolvedOwner, POOL_PREP_ROLE_META.owner.label],
          [resolvedReward, POOL_PREP_ROLE_META.reward.label],
          [resolvedRefund, POOL_PREP_ROLE_META.refund.label],
        ]
        for (const [addr, label] of pairs) {
          if (addr == null || existingByAddr.has(addr)) continue
          existingByAddr.add(addr)
          await addReceiveRequest(walletId, addr, label, null)
        }
      }
      setLabelsSaved(true)
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setSavingLabels(false)
    }
  }

  const handleCopyAll = (): void => {
    const text = formatPreparedPoolCopyText(
      draft.addressLayout,
      {
        funding: addresses.funding,
        owner: resolvedOwner,
        reward: resolvedReward,
        refund: resolvedRefund,
      },
      selectedCoin,
    )
    if (text === '') return
    void navigator.clipboard.writeText(text)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 1500)
  }

  const renderWalletAddressBox = (value: string | null, note: string): React.JSX.Element => (
    <>
      {addressesLoading && value == null ? (
        <ListSkeleton rows={1} rowClassName={'h-11 rounded-[.875rem]'} />
      ) : value != null ? (
        <div className={'flex items-center justify-between gap-2 rounded-[.875rem] dash-block px-3.5 py-2.5'}>
          <div className={'flex min-w-0 flex-1 items-center gap-2'}>
            <HighlightedIdentifier className={'min-w-0 flex-1 text-xs! font-mono! break-all'}>
              {value}
            </HighlightedIdentifier>
            {badgeFor(value) && <CustomBadge text={badgeFor(value)!} variant={'accent'} size={'xs'} className={'shrink-0'} />}
          </div>
          <CopyButton text={value} className={'shrink-0'} />
        </div>
      ) : (
        <div className={'flex items-center justify-between gap-2 rounded-[.875rem] dash-block px-3.5 py-2.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            {SHARED_WIZARD_COPY.generateMoreAddressesAction}
          </Text>
          <button
            type={'button'}
            disabled={revealing}
            onClick={() => { void handleGenerateAddresses() }}
            className={`${CHIP_ACTION} inline-flex items-center gap-1`}
          >
            {revealing ? <Spinner size={12} /> : <PlusIcon size={12} color={'currentColor'} />}
            {revealing ? SHARED_WIZARD_COPY.generatingAddresses : SHARED_WIZARD_COPY.generateMoreAddressesAction}
          </button>
        </div>
      )}
      <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
        {note}
      </Text>
    </>
  )

  return (
    <div className={'flex flex-col gap-3'}>
      <div className={'flex flex-col gap-2.5 px-1'}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <div className={'flex items-center gap-1.5'}>
            <Text size={12} weight={'bold'} color={'brand'}>{SHARED_WIZARD_COPY.addressesHeader}</Text>
            <InfoTooltip
              content={SHARED_WIZARD_TOOLTIPS.addressesStep}
              ariaLabel={SHARED_WIZARD_COPY.addressesHeader}
              className={'size-4 [&_svg]:size-3.5'}
            />
          </div>
          <SegmentedControl
            appearance={SegmentedControlAppearance.Pill}
            ariaLabel={SHARED_WIZARD_COPY.addressLayoutLabel}
            options={POOL_PREP_MODE_OPTIONS}
            value={draft.addressLayout}
            onChange={(addressLayout) => {
              setLabelsSaved(false)
              updateDraft({ addressLayout })
            }}
          />
        </div>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            {draft.addressLayout === 'single' ? SHARED_WIZARD_COPY.singleAddressNote : POOL_PREP_ROLE_META.owner.description}
          </Text>
          <div className={'flex flex-wrap items-center gap-2'}>
            {missingCount > 0 && (
              <button
                type={'button'}
                disabled={revealing}
                onClick={() => { void handleGenerateAddresses() }}
                className={`${CHIP_ACTION} inline-flex items-center gap-1`}
              >
                {revealing ? <Spinner size={11} /> : <PlusIcon size={11} color={'currentColor'} />}
                {revealing ? SHARED_WIZARD_COPY.generatingAddresses : SHARED_WIZARD_COPY.generateMoreAddressesAction}
              </button>
            )}
            <button
              type={'button'}
              disabled={savingLabels}
              onClick={() => { void handleSaveLabels() }}
              className={`${CHIP_ACTION} inline-flex items-center gap-1`}
            >
              {labelsSaved && <CheckIcon size={11} color={'currentColor'} className={'[&_circle]:hidden'} />}
              {savingLabels ? SHARED_WIZARD_COPY.savingLabels : labelsSaved ? SHARED_WIZARD_COPY.labelsSaved : SHARED_WIZARD_COPY.saveLabelsButton}
            </button>
            <button
              type={'button'}
              onClick={handleCopyAll}
              className={`${CHIP_ACTION} inline-flex items-center gap-1`}
            >
              <CopyIcon size={11} color={'currentColor'} />
              {copiedAll ? SHARED_WIZARD_COPY.copiedAllButton : SHARED_WIZARD_COPY.copyAllButton}
            </button>
          </div>
        </div>
      </div>

      {addressesError != null && (
        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={14} />}
          title={addressesError}
          actions={(
            <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onRetryAddresses}>
              {REGISTER_WIZARD_COPY.retryButton}
            </Button>
          )}
        />
      )}

      {actionError != null && <CopyableError message={actionError} />}

      {addresses.funding != null && (
        <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
          <WizardSectionTitle
            icon={<BoxIcon size={12} color={'currentColor'} />}
            title={POOL_PREP_ROLE_META.funding.title}
          />
          {renderWalletAddressBox(addresses.funding, SHARED_WIZARD_COPY.fundingReferenceNote)}
        </div>
      )}

      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<KeyIcon size={12} color={'currentColor'} />}
            title={POOL_PREP_ROLE_META.owner.title}
            tooltip={SHARED_WIZARD_TOOLTIPS.ownerAddress}
          />
          {draft.addressLayout === 'separate' && (
            <Checkbox
              appearance={'subtle'}
              className={'flex-row-reverse!'}
              checked={draft.ownerMode === 'external'}
              onChange={checked => updateDraft({ ownerMode: checked ? 'external' : 'wallet' })}
              label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.customAddressCheckbox}</Text>}
            />
          )}
        </div>
        {draft.addressLayout === 'single' || draft.ownerMode === 'wallet' ? (
          renderWalletAddressBox(addresses.owner, SHARED_WIZARD_COPY.ownerNote)
        ) : (
          <RecipientInput
            compact
            value={draft.customOwnerAddress}
            valueBadge={badgeFor(draft.customOwnerAddress)}
            onChange={customOwnerAddress => updateDraft({ customOwnerAddress })}
            data={SHARED_OWNER_RECIPIENT_COPY}
            ariaLabel={POOL_PREP_ROLE_META.owner.title}
            validate={addr => isValidDashChangeAddress(addr, addressNetwork)}
            ownOptions={addressOptions}
            ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
            ownOptionsLoading={addressesLoading}
            ownOptionsError={addressesError}
            onRetryOwnOptions={onRetryAddresses}
          />
        )}
      </div>

      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<WalletIcon size={12} color={'currentColor'} />}
            title={POOL_PREP_ROLE_META.reward.title}
            tooltip={SHARED_WIZARD_TOOLTIPS.rewardAddress}
          />
          {draft.addressLayout === 'separate' && (
            <Checkbox
              appearance={'subtle'}
              className={'flex-row-reverse!'}
              checked={draft.rewardMode === 'external'}
              onChange={checked => updateDraft({ rewardMode: checked ? 'external' : 'wallet' })}
              label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.customAddressCheckbox}</Text>}
            />
          )}
        </div>
        {draft.addressLayout === 'single' || draft.rewardMode === 'wallet' ? (
          renderWalletAddressBox(addresses.reward, SHARED_WIZARD_COPY.rewardNote)
        ) : (
          <RecipientInput
            compact
            value={draft.customRewardAddress}
            valueBadge={badgeFor(draft.customRewardAddress)}
            onChange={customRewardAddress => updateDraft({ customRewardAddress })}
            data={SHARED_REWARD_RECIPIENT_COPY}
            ariaLabel={POOL_PREP_ROLE_META.reward.title}
            validate={addr => isValidDashAddress(addr, addressNetwork)}
            ownOptions={addressOptions}
            ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
            ownOptionsLoading={addressesLoading}
            ownOptionsError={addressesError}
            onRetryOwnOptions={onRetryAddresses}
          />
        )}
      </div>

      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<ReceiveIcon size={12} color={'currentColor'} />}
            title={POOL_PREP_ROLE_META.refund.title}
            tooltip={SHARED_WIZARD_TOOLTIPS.refundAddress}
          />
          {draft.addressLayout === 'separate' && (
            <Checkbox
              appearance={'subtle'}
              className={'flex-row-reverse!'}
              checked={draft.refundMode === 'external'}
              onChange={checked => updateDraft({ refundMode: checked ? 'external' : 'wallet' })}
              label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.customAddressCheckbox}</Text>}
            />
          )}
        </div>
        {draft.addressLayout === 'single' || draft.refundMode === 'wallet' ? (
          renderWalletAddressBox(addresses.refund, SHARED_WIZARD_COPY.refundNote)
        ) : (
          <RecipientInput
            compact
            value={draft.customRefundAddress}
            valueBadge={badgeFor(draft.customRefundAddress)}
            onChange={customRefundAddress => updateDraft({ customRefundAddress })}
            data={SHARED_REFUND_RECIPIENT_COPY}
            ariaLabel={POOL_PREP_ROLE_META.refund.title}
            validate={addr => isValidDashAddress(addr, addressNetwork)}
            ownOptions={addressOptions}
            ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
            ownOptionsLoading={addressesLoading}
            ownOptionsError={addressesError}
            onRetryOwnOptions={onRetryAddresses}
          />
        )}
      </div>
    </div>
  )
}

export function SharedStepConsent({
  draft,
  updateDraft,
  state,
  consentResult,
  alreadyConsentedInHex,
  password,
  onPasswordChange,
  passwordInvalid,
  signError,
  signing,
  canSignConsent,
  onSignConsent,
  onSwitchToFunding,
  onOpenKeys,
}: SharedStepConsentProps): React.JSX.Element {
  const inputId = useId()
  const passwordId = useId()
  const [copiedAll, setCopiedAll] = useState(false)

  const handleCopyAllConsent = (): void => {
    if (consentResult == null) return
    void navigator.clipboard.writeText(formatConsentSignaturesForCopy(consentResult.signatures))
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 1500)
  }

  const handlePasteConsent = async (): Promise<void> => {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim() !== '') updateDraft({ consentTxHex: text })
    } catch {
    }
  }

  return (
    <div className={'flex flex-col gap-3'}>
      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<SignIcon size={12} color={'currentColor'} />}
            title={SHARED_WIZARD_COPY.preparedTxHexTitle}
            tooltip={SHARED_WIZARD_TOOLTIPS.consentHex}
          />
          <div className={'flex items-center gap-1.5'}>
            <button
              type={'button'}
              disabled={signing}
              onClick={() => { void handlePasteConsent() }}
              className={CHIP_ACTION}
            >
              {SHARED_WIZARD_COPY.pasteAction}
            </button>
            {draft.consentTxHex !== '' && (
              <button
                type={'button'}
                disabled={signing}
                onClick={() => updateDraft({ consentTxHex: '' })}
                className={CHIP_ACTION}
              >
                {SHARED_WIZARD_COPY.clearAction}
              </button>
            )}
          </div>
        </div>
        <div className={`flex w-full flex-col items-stretch py-3 ${FIELD_COMPACT} ${state.previewError != null ? FIELD_INVALID : ''}`}>
          <textarea
            id={inputId}
            aria-label={SHARED_WIZARD_COPY.preparedTxHexTitle}
            rows={4}
            value={draft.consentTxHex}
            onChange={event => updateDraft({ consentTxHex: event.target.value })}
            placeholder={SHARED_WIZARD_COPY.txHexPlaceholder}
            autoComplete={'off'}
            autoCorrect={'off'}
            autoCapitalize={'off'}
            spellCheck={false}
            disabled={signing}
            className={'min-h-[5.5rem] w-full resize-y bg-transparent p-0 font-mono text-xs leading-relaxed outline-none dash-text-default placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40'}
          />
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'leading-[135%]'}>
          {SHARED_WIZARD_COPY.consentHint}
        </Text>
      </div>

      {state.previewLoading && (
        <div className={'flex items-center gap-2.5 px-1'} role={'status'}>
          <Spinner size={16} className={'dash-text-primary'} />
          <Text size={12} weight={'medium'} color={'brand'} opacity={70}>{SHARED_WIZARD_COPY.previewLoading}</Text>
        </div>
      )}

      {!state.previewLoading && state.previewError != null && <CopyableError message={state.previewError} />}

      {consentResult != null && (
        <div className={'flex flex-col gap-3'}>
          <Alert
            tone={AlertTone.Success}
            icon={<CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />}
            title={SHARED_WIZARD_COPY.consentDoneHeadline}
            description={SHARED_WIZARD_COPY.consentDoneDescription}
          />
          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <div className={'flex items-center justify-between gap-2'}>
              <WizardSectionTitle
                icon={<SignIcon size={12} color={'currentColor'} />}
                title={SHARED_WIZARD_COPY.consentSignaturesCardTitle}
              />
              {consentResult.signatures.length > 1 && (
                <button type={'button'} onClick={handleCopyAllConsent} className={CHIP_ACTION}>
                  {copiedAll ? SHARED_WIZARD_COPY.copiedAllSignatures : SHARED_WIZARD_COPY.copyAllSignatures}
                </button>
              )}
            </div>
            <div className={'flex flex-col gap-2'}>
              {consentResult.signatures.map((entry) => {
                const ownerAddress = state.preview?.shares.find(share => share.index === entry.shareIndex)?.ownerAddress
                const baseLabel = `${SHARED_WIZARD_COPY.shareSignatureLabelPrefix}${entry.shareIndex + 1}`
                return (
                  <HashField
                    key={entry.shareIndex}
                    label={ownerAddress != null ? `${baseLabel} · ${ownerAddress}` : baseLabel}
                    hash={entry.signature}
                  />
                )
              })}
            </div>
          </div>
        </div>
      )}

      {!state.previewLoading && state.preview != null && consentResult == null && alreadyConsentedInHex && (
        <Alert
          tone={AlertTone.Success}
          icon={<CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />}
          title={SHARED_WIZARD_COPY.alreadyConsentedTitle}
          description={SHARED_WIZARD_COPY.alreadyConsentedDescription}
          actions={(
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'lightBlue-mint'}
              onClick={onSwitchToFunding}
              className={'rounded-[.75rem]'}
            >
              {SHARED_WIZARD_COPY.switchToFundingAction}
            </Button>
          )}
        />
      )}

      {!state.previewLoading && state.preview != null && consentResult == null && !alreadyConsentedInHex && !state.eligibility.canSign && state.eligibility.reason != null && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={state.eligibility.reason}
          actions={(
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary-light'}
              onClick={onOpenKeys}
              className={'inline-flex items-center gap-1.5'}
            >
              <KeyIcon size={12} color={'currentColor'} />
              {SHARED_WIZARD_COPY.importKeysAction}
            </Button>
          )}
        />
      )}

      {!state.previewLoading && state.preview != null && consentResult == null && !alreadyConsentedInHex && state.eligibility.canSign && (
        <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
          <WizardSectionTitle
            icon={<LockIcon size={12} color={'currentColor'} />}
            title={SHARED_WIZARD_COPY.authorizeConsentLabel}
            tooltip={SHARED_WIZARD_TOOLTIPS.authorizeConsent}
          />
          {signError != null && <CopyableError message={signError} />}
          <PasswordField
            id={passwordId}
            hideLabel
            value={password}
            onChange={onPasswordChange}
            onSubmit={onSignConsent}
            error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
            disabled={signing}
            autoFocus={false}
          />
          <Button
            type={'button'}
            colorScheme={'primary'}
            size={'md'}
            disabled={!canSignConsent}
            onClick={onSignConsent}
            className={'w-full rounded-[.9375rem] gap-2'}
          >
            {signing && <Spinner size={16} className={'text-current'} />}
            {signing ? SHARED_WIZARD_COPY.signingConsent : SHARED_WIZARD_COPY.signConsentButton}
          </Button>
        </div>
      )}

      {!state.previewLoading && state.preview != null && <SharedTxPreviewCards state={state} />}
    </div>
  )
}

export function SharedStepFunding({
  draft,
  updateDraft,
  state,
  autoSwitchedNotice,
  password,
  onPasswordChange,
  passwordInvalid,
  signError,
  signing,
  onSubmit,
  onSwitchToConsent,
  onOpenKeys,
}: SharedStepFundingProps): React.JSX.Element {
  const inputId = useId()
  const passwordId = useId()

  const handlePasteFunding = async (): Promise<void> => {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim() !== '') updateDraft({ fundingTxHex: text })
    } catch {
    }
  }

  return (
    <div className={'flex flex-col gap-3'}>
      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <WizardSectionTitle
            icon={<TransactionsIcon size={12} color={'currentColor'} />}
            title={SHARED_WIZARD_COPY.combinedTxHexTitle}
            tooltip={SHARED_WIZARD_TOOLTIPS.fundingHex}
          />
          <div className={'flex items-center gap-1.5'}>
            <button
              type={'button'}
              disabled={signing}
              onClick={() => { void handlePasteFunding() }}
              className={CHIP_ACTION}
            >
              {SHARED_WIZARD_COPY.pasteAction}
            </button>
            {draft.fundingTxHex !== '' && (
              <button
                type={'button'}
                disabled={signing}
                onClick={() => updateDraft({ fundingTxHex: '' })}
                className={CHIP_ACTION}
              >
                {SHARED_WIZARD_COPY.clearAction}
              </button>
            )}
          </div>
        </div>
        <div className={`flex w-full flex-col items-stretch py-3 ${FIELD_COMPACT} ${state.previewError != null ? FIELD_INVALID : ''}`}>
          <textarea
            id={inputId}
            aria-label={SHARED_WIZARD_COPY.combinedTxHexTitle}
            rows={4}
            value={draft.fundingTxHex}
            onChange={event => updateDraft({ fundingTxHex: event.target.value })}
            placeholder={SHARED_WIZARD_COPY.txHexPlaceholder}
            autoComplete={'off'}
            autoCorrect={'off'}
            autoCapitalize={'off'}
            spellCheck={false}
            disabled={signing}
            className={'min-h-[5.5rem] w-full resize-y bg-transparent p-0 font-mono text-xs leading-relaxed outline-none dash-text-default placeholder:font-sans placeholder:text-sm placeholder:text-current placeholder:opacity-40'}
          />
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'leading-[135%]'}>
          {SHARED_WIZARD_COPY.fundingHint}
        </Text>
      </div>

      {autoSwitchedNotice && (
        <Alert
          tone={AlertTone.Info}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={SHARED_WIZARD_COPY.autoSwitchedToFundingNote}
        />
      )}

      {state.previewLoading && (
        <div className={'flex items-center gap-2.5 px-1'} role={'status'}>
          <Spinner size={16} className={'dash-text-primary'} />
          <Text size={12} weight={'medium'} color={'brand'} opacity={70}>{SHARED_WIZARD_COPY.previewLoading}</Text>
        </div>
      )}

      {!state.previewLoading && state.previewError != null && <CopyableError message={state.previewError} />}

      {!state.previewLoading && state.preview != null && (
        <>
          {!state.eligibility.canSign && state.eligibility.reason != null ? (
            <Alert
              tone={state.inspection != null && !state.inspection.allSharesConsented ? AlertTone.Warning : AlertTone.Info}
              icon={<InfoCircleIcon size={16} color={'currentColor'} />}
              title={state.eligibility.reason}
              actions={state.inspection != null && !state.inspection.allSharesConsented ? (
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary-light'}
                  onClick={onSwitchToConsent}
                  className={'rounded-[.75rem]'}
                >
                  {SHARED_WIZARD_COPY.switchToConsentAction}
                </Button>
              ) : (
                <Button
                  type={'button'}
                  size={'compact'}
                  colorScheme={'primary-light'}
                  onClick={onOpenKeys}
                  className={'inline-flex items-center gap-1.5'}
                >
                  <KeyIcon size={12} color={'currentColor'} />
                  {SHARED_WIZARD_COPY.importKeysAction}
                </Button>
              )}
            />
          ) : (
            <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
              <WizardSectionTitle
                icon={<LockIcon size={12} color={'currentColor'} />}
                title={SHARED_WIZARD_COPY.authorizeFundingLabel}
                tooltip={SHARED_WIZARD_TOOLTIPS.authorizeFunding}
              />
              {signError != null && <CopyableError message={signError} />}
              <PasswordField
                id={passwordId}
                hideLabel
                value={password}
                onChange={onPasswordChange}
                onSubmit={onSubmit}
                error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
                disabled={signing}
                autoFocus={false}
              />
            </div>
          )}

          <SharedTxPreviewCards state={state} />
        </>
      )}
    </div>
  )
}

export function SharedWizardDone({
  result,
  inspection,
  onDone,
}: SharedWizardDoneProps): React.JSX.Element {
  const nodeType = inspection?.nodeType ?? 'Regular'
  const signedHexId = useId()
  const [copiedHex, setCopiedHex] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(copyTimerRef.current), [])

  const handleCopySignedHex = (): void => {
    void navigator.clipboard.writeText(result.signedHex)
    setCopiedHex(true)
    clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopiedHex(false), 1500)
  }

  return (
    <div className={'flex flex-col gap-5 py-2'}>
      <div className={'flex flex-col items-center text-center gap-2'}>
        <div className={'success-pop'}>
          <SuccessIcon size={56} />
        </div>
        <Text size={18} weight={'extrabold'} color={'brand'}>{SHARED_WIZARD_COPY.fundingDoneHeadline}</Text>
        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'max-w-lg leading-[140%]'}>
          {SHARED_WIZARD_COPY.fundingDoneDescription}
        </Text>
      </div>

      <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <MasternodeTypeIcon type={nodeType} size={'sm'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.nodeTypeLabel}</Text>
          </div>
          <Text size={12} weight={'extrabold'} color={'brand'}>{nodeType}</Text>
        </div>
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <TransactionsIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.signedInputsLabel}</Text>
          </div>
          <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
            {result.signedInputs.map(idx => `#${idx}`).join(', ')}
          </Text>
        </div>
        <div className={'flex flex-col gap-1.5'}>
          <div className={'flex items-center justify-between gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{SHARED_WIZARD_COPY.signedHexLabel}</Text>
            <CopyButton text={result.signedHex} />
          </div>
          <div className={`flex w-full flex-col items-stretch py-2.5 ${FIELD_COMPACT}`}>
            <textarea
              id={signedHexId}
              readOnly
              rows={4}
              aria-label={SHARED_WIZARD_COPY.signedHexLabel}
              value={result.signedHex}
              className={'w-full resize-y bg-transparent p-0 font-mono text-xs leading-relaxed break-all outline-none dash-text-default'}
            />
          </div>
        </div>
      </div>

      <div className={'flex flex-wrap gap-2'}>
        <Button
          type={'button'}
          variant={'outline'}
          colorScheme={'primary-light'}
          size={'md'}
          onClick={onDone}
          className={'flex-1 rounded-[.9375rem] normal-case!'}
        >
          {SHARED_WIZARD_COPY.backToShared}
        </Button>
        <Button
          type={'button'}
          colorScheme={'lightBlue-mint'}
          size={'md'}
          onClick={handleCopySignedHex}
          className={'flex-1 rounded-[.9375rem] gap-2 normal-case!'}
        >
          {copiedHex
            ? <CheckIcon size={14} color={'currentColor'} className={'[&_circle]:hidden'} />
            : <CopyIcon2 size={14} color={'currentColor'} />}
          {copiedHex ? SHARED_WIZARD_COPY.copiedSignedHexButton : SHARED_WIZARD_COPY.copySignedHexButton}
        </Button>
      </div>
    </div>
  )
}
