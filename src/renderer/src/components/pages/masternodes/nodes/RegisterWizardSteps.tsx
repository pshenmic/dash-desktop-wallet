import { useMemo, type ReactNode } from 'react'
import {
  Button,
  HighlightedIdentifier,
  InfoCircleIcon,
  InfoTooltip,
  SuccessIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import {
  BallotVoteIcon,
  BoxIcon,
  CollateralLockHashIcon,
  EvoNodeLayersIcon,
  EvoServerIcon,
  InfoBadgeIcon,
  KeyIcon,
  LockIcon,
  ManualFormEditIcon,
  MasternodeCubeIcon,
  NetworkSignalIcon,
  OwnerPortraitIcon,
  PendingIcon,
  PieChartIcon,
  RewardsCoinIcon,
  SegmentedCheckIcon,
  ServerIcon,
  TransactionsIcon,
  VotingWeightBadgeIcon,
  WalletIcon,
  WebIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import RecipientInput from '@renderer/components/pages/transfer/RecipientInput'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyableError from '@renderer/components/ui/CopyableError'
import CountryFlag from '@renderer/components/ui/CountryFlag'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import HashField from '@renderer/components/ui/HashField'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MASTERNODE_FEE_SOURCE_RECIPIENT_COPY,
  MASTERNODE_FUNDED_ADDRESSES_HEADING,
  MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_OWNER_RECIPIENT_COPY,
  MASTERNODE_PAYOUT_RECIPIENT_COPY,
  MASTERNODE_VOTING_RECIPIENT_COPY,
  MASTERNODE_YOUR_ADDRESSES_HEADING,
} from '@renderer/constants/masternodeAddresses'
import { MASTERNODE_COLLATERAL_PREP_COPY } from '@renderer/constants/masternodeCollateralPrep'
import { NODE_DETAIL_COPY, REGISTER_MASTERNODE_COPY } from '@renderer/constants/masternodeNodes'
import {
  COMBINE_COLLATERAL_SELECTION,
  MASTERNODE_TYPE_CARDS,
  OPERATOR_REWARD_PRESETS,
  REGISTER_WIZARD_COPY,
  REGISTER_WIZARD_PANEL_CLASSES,
  REGISTER_WIZARD_TOOLTIPS,
  TIER_SPEC_LABELS,
  WIZARD_SECTION_ICON_CHIP,
} from '@renderer/constants/masternodeRegistration'
import {
  EVO_MASTERNODE_TYPE,
  MAINNET_PLATFORM_HTTP_PORT,
  MAINNET_PLATFORM_P2P_PORT,
  UNASSIGNED_SERVICE_ADDRESS,
} from '@renderer/constants/masternodes'
import { CHIP_ACTION, SURFACE_ROW } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useGeoInfo } from '@renderer/hooks/useGeoInfo'
import type {
  MasternodeType,
  RegisterStepAddressesProps,
  RegisterStepCollateralProps,
  RegisterStepNetworkProps,
  RegisterStepNodeTypeProps,
  RegisterStepReviewProps,
  RegisterWizardDoneProps,
  RegistrationKeySource,
} from '@renderer/types/MasternodeRegistrationWizard'
import {
  isValidDashAddress,
  isValidDashChangeAddress,
} from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { transactionUrl } from '@renderer/utils/explorer'
import {
  isConfirmingUtxo,
  isPlatformPortInvalid,
  isValidBlsPublicKey,
  isValidPlatformNodeId,
  isValidServiceIp,
  isValidServicePort,
  parseOperatorRewardBps,
  parseOutpoint,
  resolveRegistrationBroadcastGate,
  splitIpPortInput,
} from '@renderer/utils/masternodeActions'
import MasternodeFieldInput from './MasternodeFieldInput'
import MasternodeTypeIcon from './MasternodeTypeIcon'

function MasternodeTierPill({ type }: { type: MasternodeType }): React.JSX.Element {
  const isEvo = type === EVO_MASTERNODE_TYPE
  return (
    <span className={REGISTER_WIZARD_PANEL_CLASSES.tierPill}>
      <span className={'text-dash-brand dark:text-dash-mint inline-flex shrink-0'}>
        {isEvo ? <EvoNodeLayersIcon size={16} color={'currentColor'} /> : <MasternodeCubeIcon size={16} color={'currentColor'} />}
      </span>
      <span>{isEvo ? REGISTER_WIZARD_COPY.evoTitle : REGISTER_WIZARD_COPY.regularTitle}</span>
    </span>
  )
}

function WizardStepHeader({
  title,
  subtitle,
  type,
}: {
  title: string
  subtitle: ReactNode
  type?: MasternodeType
}): React.JSX.Element {
  return (
    <div className={'flex items-start justify-between gap-4'}>
      <div className={'flex min-w-0 flex-col gap-1'}>
        <h2 className={REGISTER_WIZARD_PANEL_CLASSES.stepHeading}>{title}</h2>
        <p className={REGISTER_WIZARD_PANEL_CLASSES.stepSubtitle}>{subtitle}</p>
      </div>
      {type != null && <MasternodeTierPill type={type} />}
    </div>
  )
}

function WizardInfoFooter({ text }: { text: string }): React.JSX.Element {
  return (
    <div className={'flex items-center gap-3'}>
      <InfoBadgeIcon
        size={20}
        color={'currentColor'}
        className={'shrink-0 text-dash-primary-dark-blue/48 dark:text-white/48'}
      />
      <p className={'text-[0.625rem] font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
        {text}
      </p>
    </div>
  )
}

function CircularCopyButton({ text, label }: { text: string; label?: string }): React.JSX.Element {
  return (
    <CopyButton
      text={text}
      label={label}
      className={`shrink-0 ${REGISTER_WIZARD_PANEL_CLASSES.copyCircle}`}
    />
  )
}

function CheckCircle({ active }: { active: boolean }): React.JSX.Element {
  return (
    <span
      aria-hidden={'true'}
      className={active ? REGISTER_WIZARD_PANEL_CLASSES.checkCircleActive : REGISTER_WIZARD_PANEL_CLASSES.checkCircleInactive}
    >
      {active && <SegmentedCheckIcon size={10} color={'currentColor'} className={'shrink-0'} />}
    </span>
  )
}

function FieldModeToggle({
  value,
  onChange,
  compact = false,
  autoLabel = REGISTER_WIZARD_COPY.modeAuto,
  customLabel = REGISTER_WIZARD_COPY.modeCustom,
}: {
  value: RegistrationKeySource
  onChange: (next: RegistrationKeySource) => void
  compact?: boolean
  autoLabel?: string
  customLabel?: string
}): React.JSX.Element {
  const wrapClass = compact ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedWrap : REGISTER_WIZARD_PANEL_CLASSES.segmentedWrap
  const activeClass = compact ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedActive : REGISTER_WIZARD_PANEL_CLASSES.segmentedActive
  const inactiveClass = compact ? REGISTER_WIZARD_PANEL_CLASSES.compactSegmentedInactive : REGISTER_WIZARD_PANEL_CLASSES.segmentedInactive
  const isAuto = value === 'wallet'

  return (
    <div className={wrapClass}>
      <button
        type={'button'}
        aria-pressed={isAuto}
        onClick={() => onChange('wallet')}
        className={isAuto ? activeClass : inactiveClass}
      >
        {!compact && isAuto && <SegmentedCheckIcon size={10} color={'currentColor'} className={'shrink-0 opacity-48'} />}
        <span>{autoLabel}</span>
      </button>
      <button
        type={'button'}
        aria-pressed={!isAuto}
        onClick={() => onChange('external')}
        className={!isAuto ? activeClass : inactiveClass}
      >
        {!compact && !isAuto && <SegmentedCheckIcon size={10} color={'currentColor'} className={'shrink-0 opacity-48'} />}
        <span>{customLabel}</span>
      </button>
    </div>
  )
}

function WizardInfoTooltip({
  content,
  ariaLabel,
  small = false,
}: {
  content: string
  ariaLabel: string
  small?: boolean
}): React.JSX.Element {
  return (
    <InfoTooltip
      content={content}
      ariaLabel={ariaLabel}
      icon={<InfoBadgeIcon size={small ? 16 : 18} color={'currentColor'} />}
      className={small ? REGISTER_WIZARD_PANEL_CLASSES.infoTooltipSm : REGISTER_WIZARD_PANEL_CLASSES.infoTooltip}
    />
  )
}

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
        <WizardInfoTooltip
          content={tooltip}
          ariaLabel={tooltipAriaLabel ?? title}
          small
        />
      )}
    </div>
  )
}

function DerivedValueInline({
  value,
  keyIndex,
  keyPreviewLoading,
  confirmingCollateral,
  keyPreviewError,
  compactText = false,
}: {
  value: string | null
  keyIndex: number | null
  keyPreviewLoading: boolean
  confirmingCollateral: boolean
  keyPreviewError: string | null
  compactText?: boolean
}): React.JSX.Element {
  if (value != null) {
    return (
      <div className={'flex min-w-0 items-center gap-2'}>
        <HighlightedIdentifier
          className={
            compactText
              ? 'min-w-0 text-[0.625rem]! font-medium! leading-[1.2]! break-all dash-text-default'
              : 'min-w-0 text-xs! font-medium! leading-[1.3]! break-all dash-text-default'
          }
        >
          {value}
        </HighlightedIdentifier>
        {keyIndex != null && (
          <CustomBadge
            variant={'accent'}
            size={'xs'}
            text={`${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}${keyIndex}`}
            className={'shrink-0'}
          />
        )}
        <CircularCopyButton text={value} />
      </div>
    )
  }
  if (confirmingCollateral) {
    return (
      <div className={'flex items-center gap-1.5'}>
        <PendingIcon size={13} className={'shrink-0'} />
        <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/60 dark:text-white/60'}>
          {REGISTER_WIZARD_COPY.keyPreviewConfirmingLabel}
        </span>
      </div>
    )
  }
  if (keyPreviewLoading) {
    return (
      <div className={'flex items-center gap-1.5'} role={'status'}>
        <Spinner size={12} className={'dash-text-primary shrink-0'} />
        <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/60 dark:text-white/60'}>
          {REGISTER_WIZARD_COPY.keyPreviewLoadingLabel}
        </span>
      </div>
    )
  }
  return (
    <div className={'flex min-w-0 flex-col gap-0.5'}>
      <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/60 dark:text-white/60'}>
        {REGISTER_WIZARD_COPY.walletDerivedFallbackLabel}
      </span>
      {keyPreviewError != null && (
        <span className={'text-[0.625rem] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
          {keyPreviewError}
        </span>
      )}
    </div>
  )
}

export function RegisterStepNodeType({
  draft,
  updateDraft,
}: RegisterStepNodeTypeProps): React.JSX.Element {
  const selectedCard = MASTERNODE_TYPE_CARDS.find(card => card.type === draft.type) ?? MASTERNODE_TYPE_CARDS[0]
  const specRows = [
    { icon: <VotingWeightBadgeIcon size={13} color={'currentColor'} />, label: TIER_SPEC_LABELS.votingWeight, value: selectedCard.votingWeight },
    { icon: <RewardsCoinIcon size={14} color={'currentColor'} />, label: TIER_SPEC_LABELS.rewards, value: selectedCard.rewardsValue },
    { icon: <NetworkSignalIcon size={13} color={'currentColor'} />, label: TIER_SPEC_LABELS.network, value: selectedCard.networkValue },
    { icon: <PieChartIcon size={13} color={'currentColor'} />, label: TIER_SPEC_LABELS.estimatedApy, value: selectedCard.estimatedApy },
  ]

  return (
    <div className={'flex flex-1 flex-col justify-between gap-6'}>
      <WizardStepHeader
        title={REGISTER_WIZARD_COPY.nodeTypeHeading}
        subtitle={REGISTER_WIZARD_COPY.nodeTypeStepDescription}
      />

      <div className={'grid grid-cols-1 md:grid-cols-[1fr_1px_1fr]! gap-5 items-stretch'}>
        <div className={'flex flex-col gap-3'}>
          {MASTERNODE_TYPE_CARDS.map(card => {
            const active = draft.type === card.type
            return (
              <button
                key={card.type}
                type={'button'}
                aria-pressed={active}
                onClick={() => updateDraft({ type: card.type })}
                className={`${REGISTER_WIZARD_PANEL_CLASSES.tierCardBase} ${active ? REGISTER_WIZARD_PANEL_CLASSES.tierCardActive : REGISTER_WIZARD_PANEL_CLASSES.tierCardInactive}`}
              >
                <div className={'flex items-center gap-3 min-w-0'}>
                  <MasternodeTypeIcon type={card.type} size={'md'} active={active} />
                  <div className={'flex flex-col gap-1 min-w-0'}>
                    <span className={'text-base font-extrabold leading-[1.2] dash-text-default'}>
                      {card.title}
                    </span>
                    <span className={'text-xs font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
                      {card.collateralSublabel}
                    </span>
                  </div>
                </div>
                <CheckCircle active={active} />
              </button>
            )
          })}
        </div>

        <div aria-hidden={'true'} className={REGISTER_WIZARD_PANEL_CLASSES.dividerV} />

        <div className={'flex flex-col gap-5'}>
          <div className={'flex items-center gap-2'}>
            <span className={'text-base font-extrabold leading-[1.2] dash-text-default'}>
              {selectedCard.title}
            </span>
            <span className={REGISTER_WIZARD_PANEL_CLASSES.pillBadge}>
              {selectedCard.layerBadge}
            </span>
          </div>
          <div className={'flex flex-col gap-3.5'}>
            {specRows.map((row, idx) => (
              <div key={row.label} className={'flex flex-col gap-3.5'}>
                {idx > 0 && <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />}
                <div className={'flex items-center justify-between gap-3'}>
                  <span className={'inline-flex items-center gap-2 text-xs font-medium leading-none text-dash-primary-dark-blue/48 dark:text-white/48'}>
                    <span aria-hidden={'true'} className={'inline-flex shrink-0 text-dash-primary-dark-blue/40 dark:text-white/40'}>
                      {row.icon}
                    </span>
                    <span>{row.label}</span>
                  </span>
                  <span className={'text-xs font-extrabold leading-none dash-text-default text-right'}>
                    {row.value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <WizardInfoFooter text={REGISTER_WIZARD_COPY.apyDisclaimer} />
    </div>
  )
}

export function RegisterStepCollateral({
  draft,
  updateDraft,
  validation,
  resolvedCollateralSource,
  utxosLoading,
  utxosError,
  preparedOutpoint,
  prepareSection,
  onRetryUtxos,
  autoAuthorizeModal = null,
}: RegisterStepCollateralProps): React.JSX.Element {
  const isEvo = draft.type === EVO_MASTERNODE_TYPE
  const isAuto = resolvedCollateralSource === 'auto'
  const isManualPrepare = resolvedCollateralSource === 'prepare'
  const confirming = validation.selectedCoin != null && isConfirmingUtxo(validation.selectedCoin)
  const autoShortfall = validation.autoCollateralShortfallDuffs ?? 0n
  const autoPreparedSelected = isAuto
    && validation.selectedCoin != null
    && preparedOutpoint != null
    && `${validation.selectedCoin.txid}:${validation.selectedCoin.vout}` === preparedOutpoint

  return (
    <div className={'flex flex-1 flex-col justify-between gap-5'}>
      <WizardStepHeader
        title={REGISTER_WIZARD_COPY.collateralHeading}
        type={draft.type}
        subtitle={(
          <>
            {isEvo ? REGISTER_WIZARD_COPY.collateralSubtitleEvoLead : REGISTER_WIZARD_COPY.collateralSubtitleRegularLead}
            <strong className={'font-extrabold dash-text-default'}>
              {isEvo ? REGISTER_WIZARD_COPY.collateralSubtitleEvoAmount : REGISTER_WIZARD_COPY.collateralSubtitleRegularAmount}
            </strong>
            {REGISTER_WIZARD_COPY.collateralSubtitleTail}
          </>
        )}
      />

      <div className={'flex flex-col gap-4'}>
        <div className={'grid grid-cols-1 sm:grid-cols-2! gap-3'}>
          <button
            type={'button'}
            aria-pressed={isAuto}
            onClick={() => updateDraft({
              collateralSource: 'auto',
              selectedCollateral: draft.selectedCollateral === COMBINE_COLLATERAL_SELECTION ? '' : draft.selectedCollateral,
            })}
            className={`${REGISTER_WIZARD_PANEL_CLASSES.modeCardBase} ${isAuto ? REGISTER_WIZARD_PANEL_CLASSES.modeCardActive : REGISTER_WIZARD_PANEL_CLASSES.modeCardInactive}`}
          >
            <span className={'absolute right-4 top-5'}>
              <CheckCircle active={isAuto} />
            </span>
            <span aria-hidden={'true'} className={isAuto ? REGISTER_WIZARD_PANEL_CLASSES.modeIconActive : REGISTER_WIZARD_PANEL_CLASSES.modeIconInactive}>
              <WalletIcon size={18} color={'currentColor'} />
            </span>
            <span className={'text-xl font-extrabold leading-[1.2] dash-text-default'}>
              {REGISTER_WIZARD_COPY.collateralAutomaticTitle}
            </span>
            <span className={'text-xs font-medium leading-[1.3] text-dash-primary-dark-blue/48 dark:text-white/48'}>
              {REGISTER_WIZARD_COPY.collateralAutomaticDescription}
            </span>
          </button>

          <button
            type={'button'}
            aria-pressed={!isAuto}
            onClick={() => {
              if (isAuto) updateDraft({ collateralSource: 'prepare' })
            }}
            className={`${REGISTER_WIZARD_PANEL_CLASSES.modeCardBase} ${!isAuto ? REGISTER_WIZARD_PANEL_CLASSES.modeCardActive : REGISTER_WIZARD_PANEL_CLASSES.modeCardInactive}`}
          >
            <span className={'absolute right-4 top-5'}>
              <CheckCircle active={!isAuto} />
            </span>
            <span aria-hidden={'true'} className={!isAuto ? REGISTER_WIZARD_PANEL_CLASSES.modeIconActive : REGISTER_WIZARD_PANEL_CLASSES.modeIconInactive}>
              <ManualFormEditIcon size={18} color={'currentColor'} />
            </span>
            <div className={'flex items-center gap-3'}>
              <span className={'text-xl font-extrabold leading-[1.2] dash-text-default'}>
                {REGISTER_WIZARD_COPY.collateralManualTitle}
              </span>
              <span className={REGISTER_WIZARD_PANEL_CLASSES.pillBadge}>
                {REGISTER_WIZARD_COPY.collateralManualBadge}
              </span>
            </div>
            <span className={'text-xs font-medium leading-[1.3] text-dash-primary-dark-blue/48 dark:text-white/48'}>
              {REGISTER_WIZARD_COPY.collateralManualDescription}
            </span>
          </button>
        </div>

        {isAuto ? (
          utxosError != null ? (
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
          ) : !utxosLoading && autoShortfall > 0n ? (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={14} />}
              title={`${REGISTER_WIZARD_COPY.autoInsufficientBalancePrefix} ${davToDash(autoShortfall)} ${REGISTER_WIZARD_COPY.autoInsufficientBalanceSuffix}`}
            />
          ) : autoPreparedSelected ? (
            <div className={'flex flex-col gap-3'}>
              <Alert
                tone={AlertTone.Success}
                icon={<InfoCircleIcon size={14} />}
                title={MASTERNODE_COLLATERAL_PREP_COPY.preparedTitle}
                description={MASTERNODE_COLLATERAL_PREP_COPY.preparedDescription}
              />
              {confirming && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={14} />}
                  title={REGISTER_MASTERNODE_COPY.confirmingCollateralTitle}
                  description={REGISTER_MASTERNODE_COPY.confirmingCollateralDescription}
                />
              )}
            </div>
          ) : null
        ) : (
          <div className={'flex flex-col gap-3'}>
            <div className={'flex items-center'}>
              <FieldModeToggle
                value={isManualPrepare ? 'wallet' : 'external'}
                onChange={next => updateDraft({ collateralSource: next === 'wallet' ? 'prepare' : 'manual' })}
                autoLabel={REGISTER_WIZARD_COPY.manualModePrepareCoins}
                customLabel={REGISTER_WIZARD_COPY.manualModeExistingOutpoint}
              />
            </div>

            {isManualPrepare ? (
              prepareSection
            ) : (
              <div className={`${REGISTER_WIZARD_PANEL_CLASSES.reviewCard} gap-3`}>
                <div className={'grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_10rem]! sm:items-end! gap-3'}>
                  <div className={'flex flex-col gap-1.5'}>
                    <div className={'flex items-center gap-1.5'}>
                      <span className={'text-xs font-semibold dash-text-default'}>
                        {REGISTER_WIZARD_COPY.manualTxidLabel}
                      </span>
                      <WizardInfoTooltip
                        content={REGISTER_WIZARD_TOOLTIPS.manualTxid}
                        ariaLabel={REGISTER_WIZARD_COPY.manualTxidLabel}
                        small
                      />
                    </div>
                    <MasternodeFieldInput
                      value={draft.manualTxid}
                      onChange={manualTxid => updateDraft({ manualTxid })}
                      ariaLabel={REGISTER_WIZARD_COPY.manualTxidLabel}
                      placeholder={REGISTER_WIZARD_COPY.manualTxidPlaceholder}
                      invalid={draft.manualTxid.trim() !== '' && parseOutpoint(`${draft.manualTxid.trim()}:0`) == null}
                    />
                  </div>
                  <div className={'flex flex-col gap-1.5'}>
                    <div className={'flex items-center gap-1.5'}>
                      <span className={'text-xs font-semibold dash-text-default'}>
                        {REGISTER_WIZARD_COPY.manualVoutLabel}
                      </span>
                      <WizardInfoTooltip
                        content={REGISTER_WIZARD_TOOLTIPS.manualVout}
                        ariaLabel={REGISTER_WIZARD_COPY.manualVoutLabel}
                        small
                      />
                    </div>
                    <MasternodeFieldInput
                      value={draft.manualVout}
                      onChange={manualVout => updateDraft({ manualVout })}
                      ariaLabel={REGISTER_WIZARD_COPY.manualVoutLabel}
                      placeholder={REGISTER_WIZARD_COPY.manualVoutPlaceholder}
                      tabular
                      invalid={draft.manualVout.trim() !== '' && parseOutpoint(`${'0'.repeat(64)}:${draft.manualVout.trim()}`) == null}
                    />
                  </div>
                </div>

                {confirming && (
                  <Alert
                    tone={AlertTone.Warning}
                    icon={<InfoCircleIcon size={14} />}
                    title={REGISTER_MASTERNODE_COPY.confirmingCollateralTitle}
                    description={REGISTER_MASTERNODE_COPY.confirmingCollateralDescription}
                  />
                )}

                {validation.manualOutpointMissingFromWallet && (
                  <Alert
                    tone={AlertTone.Info}
                    icon={<InfoCircleIcon size={14} />}
                    title={REGISTER_WIZARD_COPY.manualOutpointMissingTitle}
                    description={REGISTER_WIZARD_COPY.manualOutpointMissingDescription}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <WizardInfoFooter text={REGISTER_WIZARD_COPY.collateralFooterNote} />

      {autoAuthorizeModal != null && autoAuthorizeModal.open && (() => {
        const insufficientForFee = autoAuthorizeModal.feeDuffs != null
          && autoAuthorizeModal.selectedTotalDuffs < autoAuthorizeModal.requiredDuffs + autoAuthorizeModal.feeDuffs
        const shortfallDuffs = insufficientForFee && autoAuthorizeModal.feeDuffs != null
          ? (autoAuthorizeModal.requiredDuffs + autoAuthorizeModal.feeDuffs) - autoAuthorizeModal.selectedTotalDuffs
          : 0n
        const feeBlocked = autoAuthorizeModal.feeEstimating
          || autoAuthorizeModal.feeError != null
          || autoAuthorizeModal.feeDuffs == null
          || insufficientForFee
        return (
          <Modal
            open
            onClose={autoAuthorizeModal.onClose}
            title={REGISTER_WIZARD_COPY.autoModalTitle}
            size={ModalSize.Md}
            dismissible={!autoAuthorizeModal.busy}
          >
            <div className={'mt-3 flex flex-col gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                {autoAuthorizeModal.type === EVO_MASTERNODE_TYPE
                  ? REGISTER_WIZARD_COPY.autoModalSubtitleEvo
                  : REGISTER_WIZARD_COPY.autoModalSubtitleRegular}
              </Text>

              <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>
                    {MASTERNODE_COLLATERAL_PREP_COPY.collateralOutputLabel}
                  </Text>
                  <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                    {`${davToDash(autoAuthorizeModal.requiredDuffs)} ${DASH_UNIT}`}
                  </Text>
                </div>
                <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>
                    {MASTERNODE_COLLATERAL_PREP_COPY.targetAddressSection}
                  </Text>
                  {autoAuthorizeModal.targetAddress != null ? (
                    <div className={'flex min-w-0 items-center gap-2'}>
                      <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>
                        {autoAuthorizeModal.targetAddress}
                      </HighlightedIdentifier>
                      <CircularCopyButton text={autoAuthorizeModal.targetAddress} />
                    </div>
                  ) : (
                    <Text size={12} weight={'medium'} color={'brand'} opacity={60}>—</Text>
                  )}
                </div>
                <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>
                    {MASTERNODE_COLLATERAL_PREP_COPY.selectedInputsLabel}
                  </Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                    {`${autoAuthorizeModal.selectedCount} · ${davToDash(autoAuthorizeModal.selectedTotalDuffs)} ${DASH_UNIT}`}
                  </Text>
                </div>
                <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>
                    {MASTERNODE_COLLATERAL_PREP_COPY.networkFeeLabel}
                  </Text>
                  <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                    {autoAuthorizeModal.feeEstimating
                      ? MASTERNODE_COLLATERAL_PREP_COPY.estimatingFee
                      : autoAuthorizeModal.feeDuffs != null
                        ? `${davToDash(autoAuthorizeModal.feeDuffs)} ${DASH_UNIT}`
                        : '—'}
                  </Text>
                </div>
              </div>

              {insufficientForFee && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={14} />}
                  title={`${REGISTER_WIZARD_COPY.autoModalInsufficientFeePrefix} ${davToDash(shortfallDuffs)} ${REGISTER_WIZARD_COPY.autoModalInsufficientFeeSuffix}`}
                />
              )}

              {autoAuthorizeModal.feeError != null && !insufficientForFee && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={14} />}
                  title={autoAuthorizeModal.feeError}
                />
              )}

              {autoAuthorizeModal.submitError != null && (
                <CopyableError message={autoAuthorizeModal.submitError} />
              )}

              <PasswordField
                id={'auto-collateral-password'}
                label={MASTERNODE_COLLATERAL_PREP_COPY.authorizeLabel}
                value={autoAuthorizeModal.password}
                onChange={autoAuthorizeModal.onPasswordChange}
                onSubmit={autoAuthorizeModal.onSubmit}
                error={autoAuthorizeModal.passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
                disabled={autoAuthorizeModal.busy}
              />

              <ModalActions
                secondary={{
                  label: REGISTER_WIZARD_COPY.cancel,
                  onClick: autoAuthorizeModal.onClose,
                  disabled: autoAuthorizeModal.busy,
                }}
                primary={{
                  label: autoAuthorizeModal.busy
                    ? REGISTER_WIZARD_COPY.autoModalSubmitting
                    : REGISTER_WIZARD_COPY.autoModalConfirm,
                  onClick: autoAuthorizeModal.onSubmit,
                  disabled: autoAuthorizeModal.busy
                    || autoAuthorizeModal.password.length === 0
                    || autoAuthorizeModal.selectedCount === 0
                    || feeBlocked,
                  loading: autoAuthorizeModal.busy,
                }}
              />
            </div>
          </Modal>
        )
      })()}
    </div>
  )
}

export function RegisterStepAddresses({
  draft,
  updateDraft,
  validation,
  network,
  defaultPayoutAddress,
  addressOptions,
  badgeFor,
  addressesLoading,
  addressesError,
  onRetryAddresses,
  keyPreview,
  keyPreviewLoading,
  keyPreviewError,
  autoCollateralAddress = null,
}: RegisterStepAddressesProps): React.JSX.Element {
  const addressNetwork = network ?? undefined
  const walletPayoutBadge = defaultPayoutAddress != null ? badgeFor(defaultPayoutAddress) : undefined
  const confirmingCollateral = validation.selectedCoin != null && isConfirmingUtxo(validation.selectedCoin)
  const collateralAddress = validation.selectedCoin?.address ?? autoCollateralAddress ?? null
  const manualOutpoint = draft.collateralSource === 'manual'
    ? parseOutpoint(`${draft.manualTxid.trim()}:${draft.manualVout.trim()}`)
    : null
  const manualOutpointText = manualOutpoint != null ? `${manualOutpoint.txid}:${manualOutpoint.vout}` : null

  return (
    <div className={'flex flex-1 flex-col justify-between gap-5'}>
      <WizardStepHeader
        title={REGISTER_WIZARD_COPY.addressesHeading}
        subtitle={REGISTER_WIZARD_COPY.addressesSubtitle}
        type={draft.type}
      />

      <div className={'flex flex-col gap-3'}>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.rowCard}>
          <div className={'flex flex-wrap items-center justify-between gap-3 min-h-[2.375rem]'}>
            <div className={'flex min-w-0 flex-1 items-center gap-3'}>
              <span aria-hidden={'true'} className={REGISTER_WIZARD_PANEL_CLASSES.rowIconActive}>
                <WalletIcon size={15} color={'currentColor'} />
              </span>
              <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                <div className={'flex items-center gap-2'}>
                  <span className={'text-xs font-extrabold leading-[1.2] dash-text-default'}>
                    {REGISTER_WIZARD_COPY.payoutKeyLabel}
                  </span>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.payoutKey}
                    ariaLabel={REGISTER_WIZARD_COPY.payoutKeyLabel}
                  />
                </div>
                {draft.payoutMode === 'wallet' && (
                  defaultPayoutAddress != null ? (
                    <div className={'flex min-w-0 items-center gap-2'}>
                      <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! font-medium! leading-[1.2]! break-all dash-text-default'}>
                        {defaultPayoutAddress}
                      </HighlightedIdentifier>
                      {walletPayoutBadge && <CustomBadge text={walletPayoutBadge} variant={'accent'} size={'xs'} className={'shrink-0'} />}
                      <CircularCopyButton text={defaultPayoutAddress} />
                    </div>
                  ) : (
                    <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/55 dark:text-white/55'}>
                      {REGISTER_WIZARD_COPY.payoutWalletEmpty}
                    </span>
                  )
                )}
              </div>
            </div>
            <FieldModeToggle
              value={draft.payoutMode}
              onChange={payoutMode => updateDraft({ payoutMode })}
            />
          </div>
          {draft.payoutMode === 'external' && (
            <div className={'pb-1.5 pt-0.5'}>
              <RecipientInput
                compact
                value={draft.payoutAddress}
                valueBadge={badgeFor(draft.payoutAddress)}
                onChange={payoutAddress => updateDraft({ payoutAddress })}
                data={MASTERNODE_PAYOUT_RECIPIENT_COPY}
                ariaLabel={REGISTER_MASTERNODE_COPY.payoutLabel}
                validate={addr => isValidDashAddress(addr, addressNetwork)}
                ownOptions={addressOptions}
                ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
                ownOptionsLoading={addressesLoading}
                ownOptionsError={addressesError}
                onRetryOwnOptions={onRetryAddresses}
              />
            </div>
          )}
        </div>

        <div className={REGISTER_WIZARD_PANEL_CLASSES.rowCard}>
          <div className={'flex flex-wrap items-center justify-between gap-3 min-h-[2.375rem]'}>
            <div className={'flex min-w-0 flex-1 items-center gap-3'}>
              <span aria-hidden={'true'} className={REGISTER_WIZARD_PANEL_CLASSES.rowIconActive}>
                <OwnerPortraitIcon size={15} color={'currentColor'} />
              </span>
              <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                <div className={'flex items-center gap-2'}>
                  <span className={'text-xs font-extrabold leading-[1.2] dash-text-default'}>
                    {REGISTER_WIZARD_COPY.ownerKeyLabel}
                  </span>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.ownerKey}
                    ariaLabel={REGISTER_WIZARD_COPY.ownerKeyLabel}
                  />
                </div>
                {draft.ownerMode === 'wallet' && (
                  <DerivedValueInline
                    compactText
                    value={keyPreview?.ownerAddress ?? null}
                    keyIndex={keyPreview?.ownerKeyIndex ?? null}
                    keyPreviewLoading={keyPreviewLoading}
                    confirmingCollateral={confirmingCollateral}
                    keyPreviewError={keyPreviewError}
                  />
                )}
              </div>
            </div>
            <FieldModeToggle
              value={draft.ownerMode}
              onChange={ownerMode => updateDraft({ ownerMode })}
            />
          </div>
          {draft.ownerMode === 'external' && (
            <div className={'pb-1.5 pt-0.5'}>
              <RecipientInput
                compact
                value={draft.ownerAddress}
                valueBadge={badgeFor(draft.ownerAddress)}
                onChange={ownerAddress => updateDraft({ ownerAddress })}
                data={MASTERNODE_OWNER_RECIPIENT_COPY}
                ariaLabel={REGISTER_WIZARD_COPY.ownerKeyLabel}
                validate={addr => isValidDashChangeAddress(addr, addressNetwork)}
                ownOptions={addressOptions}
                ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
                ownOptionsLoading={addressesLoading}
                ownOptionsError={addressesError}
                onRetryOwnOptions={onRetryAddresses}
              />
            </div>
          )}
        </div>

        <div className={REGISTER_WIZARD_PANEL_CLASSES.rowCard}>
          <div className={'flex flex-wrap items-center justify-between gap-3 min-h-[2.375rem]'}>
            <div className={'flex min-w-0 flex-1 items-center gap-3'}>
              <span aria-hidden={'true'} className={REGISTER_WIZARD_PANEL_CLASSES.rowIconActive}>
                <BallotVoteIcon size={15} color={'currentColor'} />
              </span>
              <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                <div className={'flex items-center gap-2'}>
                  <span className={'text-xs font-extrabold leading-[1.2] dash-text-default'}>
                    {REGISTER_WIZARD_COPY.votingKeyLabel}
                  </span>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.votingKey}
                    ariaLabel={REGISTER_WIZARD_COPY.votingKeyLabel}
                  />
                </div>
                {draft.votingMode === 'wallet' && (
                  <DerivedValueInline
                    compactText
                    value={keyPreview?.votingAddress ?? null}
                    keyIndex={keyPreview?.votingKeyIndex ?? null}
                    keyPreviewLoading={keyPreviewLoading}
                    confirmingCollateral={confirmingCollateral}
                    keyPreviewError={keyPreviewError}
                  />
                )}
              </div>
            </div>
            <FieldModeToggle
              value={draft.votingMode}
              onChange={votingMode => updateDraft({ votingMode })}
            />
          </div>
          {draft.votingMode === 'external' && (
            <div className={'pb-1.5 pt-0.5'}>
              <RecipientInput
                compact
                value={draft.votingAddress}
                valueBadge={badgeFor(draft.votingAddress)}
                onChange={votingAddress => updateDraft({ votingAddress })}
                data={MASTERNODE_VOTING_RECIPIENT_COPY}
                ariaLabel={REGISTER_WIZARD_COPY.votingKeyLabel}
                validate={addr => isValidDashChangeAddress(addr, addressNetwork)}
                ownOptions={addressOptions}
                ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
                ownOptionsLoading={addressesLoading}
                ownOptionsError={addressesError}
                onRetryOwnOptions={onRetryAddresses}
              />
            </div>
          )}
        </div>
      </div>

      <div className={'rounded-2xl bg-dash-primary-dark-blue/4 dark:bg-white/6 px-3 py-2 flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex items-center gap-2.5 shrink-0'}>
          <span aria-hidden={'true'} className={REGISTER_WIZARD_PANEL_CLASSES.rowIconMuted}>
            <CollateralLockHashIcon size={15} color={'currentColor'} />
          </span>
          <div className={'flex flex-col gap-0.5'}>
            <div className={'flex items-center gap-2'}>
              <span className={'text-xs font-extrabold leading-[1.2] dash-text-default'}>
                {REGISTER_WIZARD_COPY.collateralAddressLabel}
              </span>
              <WizardInfoTooltip
                content={REGISTER_WIZARD_TOOLTIPS.collateralStep}
                ariaLabel={REGISTER_WIZARD_COPY.collateralAddressLabel}
              />
            </div>
            <span className={'text-[0.625rem] font-medium leading-[1.2] text-dash-primary-dark-blue/48 dark:text-white/48'}>
              {REGISTER_WIZARD_COPY.collateralSetByWallet}
            </span>
          </div>
        </div>
        {collateralAddress != null ? (
          <div className={'flex min-w-0 items-center justify-end gap-2'}>
            <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! font-medium! leading-[1.2]! break-all text-right text-dash-primary-dark-blue/64! dark:text-white/64!'}>
              {collateralAddress}
            </HighlightedIdentifier>
            <CircularCopyButton text={collateralAddress} />
          </div>
        ) : manualOutpointText != null ? (
          <div className={'flex min-w-0 items-center justify-end gap-2'}>
            <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! font-medium! leading-[1.2]! break-all text-right text-dash-primary-dark-blue/64! dark:text-white/64!'}>
              {manualOutpointText}
            </HighlightedIdentifier>
            <CircularCopyButton text={manualOutpointText} />
          </div>
        ) : (
          <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
            {REGISTER_WIZARD_COPY.collateralExternalOutpoint}
          </span>
        )}
      </div>
    </div>
  )
}

export function RegisterStepNetwork({
  draft,
  updateDraft,
  validation,
  network,
  addressOptions,
  badgeFor,
  addressesLoading,
  addressesError,
  onRetryAddresses,
  keyPreview,
  keyPreviewLoading,
  keyPreviewError,
  platformNodeIdMode,
  derivedPlatformNodeId,
  platformNodeIdLoading,
  platformNodeIdError,
  onPlatformNodeIdChange,
  onUseWalletPlatformNodeId,
}: RegisterStepNetworkProps): React.JSX.Element {
  const addressNetwork = network ?? undefined
  const isEvo = draft.type === EVO_MASTERNODE_TYPE
  const walletNodeMode = platformNodeIdMode === 'wallet'
  const matchesWalletDerived = walletNodeMode
    && derivedPlatformNodeId != null
    && draft.platformNodeId.trim().toLowerCase() === derivedPlatformNodeId.toLowerCase()
  const nodeIdPlaceholder = platformNodeIdLoading
    ? REGISTER_WIZARD_COPY.platformNodeIdDerivingPlaceholder
    : REGISTER_WIZARD_COPY.platformNodeIdAutoPlaceholder
  const rewardBps = parseOperatorRewardBps(draft.operatorRewardPercent)
  const confirmingCollateral = validation.selectedCoin != null && isConfirmingUtxo(validation.selectedCoin)
  const portPlaceholder = network === 'testnet'
    ? REGISTER_WIZARD_COPY.servicePortPlaceholderTestnet
    : REGISTER_WIZARD_COPY.servicePortPlaceholderMainnet
  const operatorInvalid = draft.operatorMode === 'external'
    && draft.operatorPublicKey.trim() !== ''
    && !isValidBlsPublicKey(draft.operatorPublicKey)
  const rewardInvalid = draft.operatorRewardPercent.trim() !== '' && rewardBps == null
  const ipInvalid = draft.serviceIp.trim() !== '' && !isValidServiceIp(draft.serviceIp)
  const portInvalid = draft.serviceMode === 'now'
    && draft.servicePort.trim() !== ''
    && !isValidServicePort(draft.servicePort, network)
  const geoIp = isValidServiceIp(draft.serviceIp) ? draft.serviceIp.trim() : ''
  const geoAddresses = useMemo(() => (geoIp ? [geoIp] : []), [geoIp])
  const geoInfo = useGeoInfo(geoAddresses)
  const serviceCountryCode = geoIp ? geoInfo[geoIp] : null

  const handlePasteIp = (): void => {
    if (typeof navigator === 'undefined' || navigator.clipboard?.readText == null) return
    void navigator.clipboard.readText().then(raw => {
      const parsed = splitIpPortInput(raw)
      const trimmedIp = parsed.ip.trim()
      if (parsed.port != null) {
        updateDraft({
          serviceIp: trimmedIp,
          servicePort: parsed.port,
          serviceMode: trimmedIp !== '' ? 'now' : 'later',
        })
        return
      }
      updateDraft({
        serviceIp: trimmedIp,
        serviceMode: trimmedIp !== '' ? 'now' : 'later',
      })
    }).catch(() => {})
  }

  return (
    <div className={'flex flex-1 flex-col justify-between gap-5'}>
      <WizardStepHeader
        title={isEvo ? REGISTER_WIZARD_COPY.serviceHeadingEvo : REGISTER_WIZARD_COPY.serviceHeadingCore}
        subtitle={REGISTER_WIZARD_COPY.serviceSubtitle}
        type={draft.type}
      />

      <div className={'flex flex-col gap-3'}>
        <div className={'flex flex-col gap-2'}>
          <div className={'flex items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2'}>
              <span className={'text-xs font-semibold leading-[1.3] dash-text-default'}>
                {REGISTER_WIZARD_COPY.operatorKeyLabel}
              </span>
              <WizardInfoTooltip
                content={REGISTER_WIZARD_TOOLTIPS.operatorKey}
                ariaLabel={REGISTER_WIZARD_COPY.operatorKeyLabel}
                small
              />
            </div>
            <FieldModeToggle
              compact
              value={draft.operatorMode}
              onChange={operatorMode => updateDraft({ operatorMode })}
            />
          </div>
          {draft.operatorMode === 'wallet' ? (
            <div className={`${REGISTER_WIZARD_PANEL_CLASSES.fieldBox} min-h-[2.75rem] flex items-center`}>
              <DerivedValueInline
                value={keyPreview?.operatorPublicKey ?? null}
                keyIndex={keyPreview?.operatorKeyIndex ?? null}
                keyPreviewLoading={keyPreviewLoading}
                confirmingCollateral={confirmingCollateral}
                keyPreviewError={keyPreviewError}
              />
            </div>
          ) : (
            <div className={`${REGISTER_WIZARD_PANEL_CLASSES.fieldBox} ${operatorInvalid ? REGISTER_WIZARD_PANEL_CLASSES.fieldBoxInvalid : ''}`}>
              <input
                type={'text'}
                value={draft.operatorPublicKey}
                onChange={e => updateDraft({ operatorPublicKey: e.target.value })}
                aria-label={REGISTER_WIZARD_COPY.operatorKeyLabel}
                placeholder={REGISTER_WIZARD_COPY.operatorExternalPlaceholder}
                className={'w-full bg-transparent font-mono text-xs font-medium dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 outline-none'}
              />
            </div>
          )}
        </div>

        <div className={'flex flex-col gap-2'}>
          <div className={'flex items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2'}>
              <span className={'text-xs font-semibold leading-[1.3] dash-text-default'}>
                {REGISTER_MASTERNODE_COPY.operatorRewardLabel}
              </span>
              <WizardInfoTooltip
                content={REGISTER_WIZARD_TOOLTIPS.operatorReward}
                ariaLabel={REGISTER_MASTERNODE_COPY.operatorRewardLabel}
                small
              />
            </div>
            <div className={'flex items-center gap-1.5'}>
              {OPERATOR_REWARD_PRESETS.map(preset => {
                const isActive = draft.operatorRewardPercent.trim() === preset
                return (
                  <button
                    key={preset}
                    type={'button'}
                    aria-pressed={isActive}
                    onClick={() => updateDraft({ operatorRewardPercent: preset })}
                    className={isActive ? REGISTER_WIZARD_PANEL_CLASSES.presetChipActive : REGISTER_WIZARD_PANEL_CLASSES.presetChip}
                  >
                    {`${preset}%`}
                  </button>
                )
              })}
            </div>
          </div>
          <div className={`${REGISTER_WIZARD_PANEL_CLASSES.fieldBox} flex items-center justify-between gap-2 ${rewardInvalid ? REGISTER_WIZARD_PANEL_CLASSES.fieldBoxInvalid : ''}`}>
            <input
              type={'text'}
              inputMode={'decimal'}
              value={draft.operatorRewardPercent}
              onChange={e => updateDraft({ operatorRewardPercent: e.target.value })}
              aria-label={REGISTER_MASTERNODE_COPY.operatorRewardLabel}
              placeholder={REGISTER_MASTERNODE_COPY.operatorRewardPlaceholder}
              className={'min-w-0 flex-1 bg-transparent text-xs font-medium tabular-nums dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 outline-none'}
            />
            <span className={'text-xs font-semibold text-dash-primary-dark-blue/48 dark:text-white/48 shrink-0'}>%</span>
          </div>

          {rewardBps != null && rewardBps > 0 && (
            <div className={'mt-1 flex flex-col gap-1.5 rounded-2xl bg-dash-primary-dark-blue/4 dark:bg-white/6 p-3'}>
              <div className={'flex items-center gap-1.5'}>
                <span className={'text-xs font-semibold dash-text-default'}>
                  {MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY.label}
                </span>
                <WizardInfoTooltip
                  content={REGISTER_WIZARD_TOOLTIPS.operatorPayout}
                  ariaLabel={MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY.label}
                  small
                />
              </div>
              <RecipientInput
                compact
                value={draft.operatorPayoutAddress}
                valueBadge={badgeFor(draft.operatorPayoutAddress)}
                onChange={operatorPayoutAddress => updateDraft({ operatorPayoutAddress })}
                data={MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY}
                ariaLabel={MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY.label}
                validate={addr => addr.trim() === '' || isValidDashAddress(addr, addressNetwork)}
                ownOptions={addressOptions}
                ownOptionsHeading={MASTERNODE_YOUR_ADDRESSES_HEADING}
                ownOptionsLoading={addressesLoading}
                ownOptionsError={addressesError}
                onRetryOwnOptions={onRetryAddresses}
              />
              <span className={'text-[0.6875rem] font-medium text-dash-primary-dark-blue/48 dark:text-white/48'}>
                {REGISTER_WIZARD_COPY.operatorPayoutHint}
              </span>
            </div>
          )}
        </div>

        <div className={'grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_12rem]! gap-3'}>
          <div className={'flex min-w-0 flex-1 flex-col gap-2'}>
            <div className={'flex min-h-4 items-center justify-between gap-2'}>
              <span className={'text-xs font-semibold leading-[1.3] dash-text-default'}>
                {REGISTER_WIZARD_COPY.serviceIpLabel}{' '}
                <span className={'text-dash-primary-dark-blue/48 dark:text-white/48'}>{REGISTER_WIZARD_COPY.optionalTag}</span>
              </span>
              {serviceCountryCode && (
                <CountryFlag
                  code={serviceCountryCode}
                  size={'sm'}
                  showLabel
                  className={'shrink-0 text-xs font-medium text-dash-primary-dark-blue/70 dark:text-white/70'}
                />
              )}
            </div>
            <div className={`${REGISTER_WIZARD_PANEL_CLASSES.fieldBox} flex items-center justify-between gap-2 ${ipInvalid ? REGISTER_WIZARD_PANEL_CLASSES.fieldBoxInvalid : ''}`}>
              <input
                type={'text'}
                value={draft.serviceIp}
                onChange={e => {
                  const parsed = splitIpPortInput(e.target.value)
                  const hasIp = parsed.ip.trim() !== ''
                  updateDraft(parsed.port != null
                    ? { serviceIp: parsed.ip, servicePort: parsed.port, serviceMode: hasIp ? 'now' : 'later' }
                    : { serviceIp: parsed.ip, serviceMode: hasIp ? 'now' : 'later' })
                }}
                aria-label={REGISTER_WIZARD_COPY.serviceIpLabel}
                placeholder={REGISTER_WIZARD_COPY.serviceIpPlaceholder}
                className={'min-w-0 flex-1 bg-transparent text-xs font-medium dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 outline-none'}
              />
              <button
                type={'button'}
                onClick={handlePasteIp}
                className={'shrink-0 text-xs font-semibold text-dash-brand hover:opacity-80 dark:text-dash-mint cursor-pointer transition-opacity'}
              >
                {REGISTER_WIZARD_COPY.pasteButton}
              </button>
            </div>
          </div>

          <div className={'flex min-w-0 flex-col gap-2'}>
            <div className={'flex items-center gap-2'}>
              <span className={'text-xs font-semibold leading-[1.3] dash-text-default whitespace-nowrap'}>
                {REGISTER_WIZARD_COPY.servicePortLabel}{' '}
                <span className={'text-dash-primary-dark-blue/48 dark:text-white/48'}>{REGISTER_WIZARD_COPY.optionalTag}</span>
              </span>
              <WizardInfoTooltip
                content={REGISTER_WIZARD_TOOLTIPS.serviceEndpoint}
                ariaLabel={REGISTER_WIZARD_COPY.servicePortLabel}
                small
              />
            </div>
            <div className={`${REGISTER_WIZARD_PANEL_CLASSES.fieldBox} ${portInvalid ? REGISTER_WIZARD_PANEL_CLASSES.fieldBoxInvalid : ''}`}>
              <input
                type={'text'}
                inputMode={'numeric'}
                value={draft.servicePort}
                onChange={e => {
                  const nextPort = e.target.value
                  const hasIp = draft.serviceIp.trim() !== ''
                  updateDraft({
                    servicePort: nextPort,
                    serviceMode: hasIp ? 'now' : 'later',
                  })
                }}
                aria-label={REGISTER_WIZARD_COPY.servicePortLabel}
                placeholder={portPlaceholder}
                className={'w-full bg-transparent text-xs font-medium tabular-nums dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 outline-none'}
              />
            </div>
          </div>
        </div>

        {isEvo && (
          <div className={`${REGISTER_WIZARD_PANEL_CLASSES.reviewCard} gap-3 mt-1`}>
            <WizardSectionTitle
              icon={<EvoServerIcon size={12} color={'currentColor'} />}
              title={REGISTER_WIZARD_COPY.platformSectionLabel}
              tooltip={REGISTER_WIZARD_TOOLTIPS.platformPorts}
            />
            <div className={'flex flex-col gap-1.5'}>
              <div className={'flex flex-wrap items-center justify-between gap-2'}>
                <div className={'flex items-center gap-1.5'}>
                  <Text size={12} weight={'bold'} color={'brand'}>{REGISTER_MASTERNODE_COPY.platformNodeIdLabel}</Text>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.platformNodeId}
                    ariaLabel={REGISTER_MASTERNODE_COPY.platformNodeIdLabel}
                    small
                  />
                </div>
                {matchesWalletDerived ? (
                  <CustomBadge
                    variant={'accent'}
                    size={'xs'}
                    text={REGISTER_WIZARD_COPY.walletDerivedValue}
                    className={'shrink-0'}
                  />
                ) : !walletNodeMode ? (
                  <button
                    type={'button'}
                    onClick={onUseWalletPlatformNodeId}
                    className={CHIP_ACTION}
                  >
                    {REGISTER_WIZARD_COPY.useWalletPlatformNodeIdButton}
                  </button>
                ) : null}
              </div>
              <MasternodeFieldInput
                value={draft.platformNodeId}
                onChange={onPlatformNodeIdChange}
                ariaLabel={REGISTER_MASTERNODE_COPY.platformNodeIdLabel}
                placeholder={nodeIdPlaceholder}
                invalid={draft.platformNodeId.trim() !== '' && !isValidPlatformNodeId(draft.platformNodeId)}
              />
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                {REGISTER_WIZARD_COPY.platformNodeIdWalletNote}
              </Text>
              {walletNodeMode && platformNodeIdError != null && (
                <Alert
                  tone={AlertTone.Warning}
                  icon={<InfoCircleIcon size={14} />}
                  title={REGISTER_WIZARD_COPY.platformNodeIdDeriveErrorTitle}
                  description={(
                    <span className={'flex flex-col gap-1'}>
                      <span>{platformNodeIdError}</span>
                      <span>{REGISTER_WIZARD_COPY.platformNodeIdDeriveErrorHint}</span>
                    </span>
                  )}
                />
              )}
            </div>
            <div className={'grid grid-cols-1 sm:grid-cols-2! sm:items-end! gap-3'}>
              <div className={'flex flex-col gap-1.5'}>
                <div className={'flex items-center gap-1.5'}>
                  <Text size={12} weight={'bold'} color={'brand'}>{REGISTER_MASTERNODE_COPY.platformP2PPortLabel}</Text>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.platformPorts}
                    ariaLabel={REGISTER_MASTERNODE_COPY.platformP2PPortLabel}
                    small
                  />
                </div>
                <MasternodeFieldInput
                  value={draft.platformP2PPort}
                  onChange={platformP2PPort => updateDraft({ platformP2PPort })}
                  ariaLabel={REGISTER_MASTERNODE_COPY.platformP2PPortLabel}
                  tabular
                  invalid={isPlatformPortInvalid(
                    draft.platformP2PPort,
                    MAINNET_PLATFORM_P2P_PORT,
                    draft.platformHttpPort,
                    draft.serviceMode === 'now' ? draft.servicePort : null,
                    network,
                  )}
                />
              </div>
              <div className={'flex flex-col gap-1.5'}>
                <div className={'flex items-center gap-1.5'}>
                  <Text size={12} weight={'bold'} color={'brand'}>{REGISTER_MASTERNODE_COPY.platformHttpPortLabel}</Text>
                  <WizardInfoTooltip
                    content={REGISTER_WIZARD_TOOLTIPS.platformPorts}
                    ariaLabel={REGISTER_MASTERNODE_COPY.platformHttpPortLabel}
                    small
                  />
                </div>
                <MasternodeFieldInput
                  value={draft.platformHttpPort}
                  onChange={platformHttpPort => updateDraft({ platformHttpPort })}
                  ariaLabel={REGISTER_MASTERNODE_COPY.platformHttpPortLabel}
                  tabular
                  invalid={isPlatformPortInvalid(
                    draft.platformHttpPort,
                    MAINNET_PLATFORM_HTTP_PORT,
                    draft.platformP2PPort,
                    draft.serviceMode === 'now' ? draft.servicePort : null,
                    network,
                  )}
                />
              </div>
            </div>
          </div>
        )}

        {network === 'mainnet' && (
          <Alert
            tone={AlertTone.Info}
            icon={<InfoCircleIcon size={14} />}
            title={isEvo ? REGISTER_WIZARD_COPY.mainnetPortHint : REGISTER_WIZARD_COPY.mainnetRegularPortHint}
          />
        )}
      </div>

      <WizardInfoFooter text={REGISTER_WIZARD_COPY.serviceFooterNote} />
    </div>
  )
}

export function RegisterStepReview({
  draft,
  updateDraft,
  validation,
  network,
  defaultPayoutAddress,
  fundedFeeOptions,
  badgeFor,
  addressesLoading,
  addressesError,
  onRetryAddresses,
  activeCollateral,
  preview,
  keyPreview,
  previewLoading,
  previewRefreshing = false,
  previewError,
  customFeeError,
  onRetryPreview,
  password,
  onPasswordChange,
  passwordInvalid,
  broadcastError,
  busy,
  onSubmit,
}: RegisterStepReviewProps): React.JSX.Element {
  const addressNetwork = network ?? undefined
  const { dto } = validation
  const resolvedPayout = dto?.payoutAddress
    ?? (draft.payoutMode === 'wallet' ? (defaultPayoutAddress ?? '') : draft.payoutAddress.trim())
  const payoutBadge = resolvedPayout !== '' ? badgeFor(resolvedPayout) : undefined
  const collateralDisplay = draft.collateralSource === 'manual'
    ? `${draft.manualTxid.trim()}:${draft.manualVout.trim()}`
    : activeCollateral !== '' && activeCollateral !== COMBINE_COLLATERAL_SELECTION
      ? activeCollateral
      : '—'
  const collateralAddress = validation.selectedCoin?.address ?? null
  const serviceDisplay = draft.serviceMode === 'later' || dto?.serviceAddress == null
    ? UNASSIGNED_SERVICE_ADDRESS
    : dto.serviceAddress
  const rewardBps = dto?.operatorReward ?? (parseOperatorRewardBps(draft.operatorRewardPercent) ?? 0)
  const changeTotal = preview?.outputs.reduce((sum, entry) => sum + entry.amount, 0n) ?? 0n
  const ownerPreview = preview ?? (draft.ownerMode === 'wallet' ? keyPreview : null)
  const votingPreview = preview ?? (draft.votingMode === 'wallet' ? keyPreview : null)
  const operatorPreview = preview ?? (draft.operatorMode === 'wallet' ? keyPreview : null)
  const platformNodeIdDisplay = (preview?.platformNodeId ?? (draft.platformNodeId.trim() || keyPreview?.platformNodeId || '')).toLowerCase()
  const {
    collateralErrorWaiting,
    manualCollateralUnverified,
    awaitingCollateralConfirmation,
    showAuthorizeCard,
  } = resolveRegistrationBroadcastGate({
    selectedCoin: validation.selectedCoin,
    dto,
    preview,
    customFeeError,
    previewLoading,
    previewRefreshing,
    previewError,
    broadcastError,
  })
  const showManualUnverifiedNotice = manualCollateralUnverified && !collateralErrorWaiting

  return (
    <div className={'flex flex-col gap-3'}>
      <WizardStepHeader
        title={REGISTER_WIZARD_COPY.reviewHeading}
        subtitle={REGISTER_WIZARD_COPY.reviewSubtitle}
        type={draft.type}
      />

      <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
        <WizardSectionTitle
          icon={<BoxIcon size={12} color={'currentColor'} />}
          title={REGISTER_WIZARD_COPY.summaryCollateralSection}
          tooltip={REGISTER_WIZARD_TOOLTIPS.reviewStep}
        />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.typeLabel}</Text>
          <Text size={12} weight={'extrabold'} color={'brand'}>{draft.type === 'Evo' ? REGISTER_WIZARD_COPY.evoTitle : REGISTER_WIZARD_COPY.regularTitle}</Text>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.collateralLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            {awaitingCollateralConfirmation && (
              <CustomBadge variant={'warning'} size={'xs'} text={REGISTER_MASTERNODE_COPY.confirmingBadge} className={'shrink-0'} />
            )}
            <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{collateralDisplay}</HighlightedIdentifier>
            {collateralDisplay !== '—' && <CircularCopyButton text={collateralDisplay} />}
          </div>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_WIZARD_COPY.collateralAddressLabel}</Text>
          {collateralAddress != null ? (
            <div className={'flex min-w-0 items-center gap-2'}>
              <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{collateralAddress}</HighlightedIdentifier>
              <CircularCopyButton text={collateralAddress} />
            </div>
          ) : (
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>—</Text>
          )}
        </div>
      </div>

      <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
        <WizardSectionTitle
          icon={<KeyIcon size={12} color={'currentColor'} />}
          title={REGISTER_WIZARD_COPY.summaryAddressesSection}
        />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.payoutLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            {payoutBadge && <CustomBadge text={payoutBadge} variant={'accent'} size={'xs'} className={'shrink-0'} />}
            <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{resolvedPayout || '—'}</HighlightedIdentifier>
            {resolvedPayout !== '' && <CircularCopyButton text={resolvedPayout} />}
          </div>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_WIZARD_COPY.ownerKeyLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            {ownerPreview != null ? (
              <>
                <CustomBadge
                  variant={ownerPreview.ownerKeyIndex != null ? 'accent' : 'muted'}
                  text={ownerPreview.ownerKeyIndex != null ? `${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}${ownerPreview.ownerKeyIndex}` : REGISTER_WIZARD_COPY.customKeyBadge}
                  className={'shrink-0'}
                />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{ownerPreview.ownerAddress}</HighlightedIdentifier>
                <CircularCopyButton text={ownerPreview.ownerAddress} />
              </>
            ) : draft.ownerMode === 'wallet' ? (
              <Text size={12} weight={'medium'} color={'brand'}>{REGISTER_WIZARD_COPY.walletDerivedValue}</Text>
            ) : (
              <>
                <CustomBadge variant={'muted'} text={REGISTER_WIZARD_COPY.customKeyBadge} className={'shrink-0'} />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{draft.ownerAddress.trim()}</HighlightedIdentifier>
                {draft.ownerAddress.trim() !== '' && <CircularCopyButton text={draft.ownerAddress.trim()} />}
              </>
            )}
          </div>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_WIZARD_COPY.votingKeyLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            {votingPreview != null ? (
              <>
                <CustomBadge
                  variant={votingPreview.votingKeyIndex != null ? 'accent' : 'muted'}
                  text={votingPreview.votingKeyIndex != null ? `${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}${votingPreview.votingKeyIndex}` : REGISTER_WIZARD_COPY.customKeyBadge}
                  className={'shrink-0'}
                />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{votingPreview.votingAddress}</HighlightedIdentifier>
                <CircularCopyButton text={votingPreview.votingAddress} />
              </>
            ) : draft.votingMode === 'wallet' ? (
              <Text size={12} weight={'medium'} color={'brand'}>{REGISTER_WIZARD_COPY.walletDerivedValue}</Text>
            ) : (
              <>
                <CustomBadge variant={'muted'} text={REGISTER_WIZARD_COPY.customKeyBadge} className={'shrink-0'} />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{draft.votingAddress.trim()}</HighlightedIdentifier>
                {draft.votingAddress.trim() !== '' && <CircularCopyButton text={draft.votingAddress.trim()} />}
              </>
            )}
          </div>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_WIZARD_COPY.operatorKeyLabel}</Text>
          <div className={'flex min-w-0 items-center gap-2'}>
            {operatorPreview != null ? (
              <>
                <CustomBadge
                  variant={operatorPreview.operatorKeyIndex != null ? 'accent' : 'muted'}
                  text={operatorPreview.operatorKeyIndex != null ? `${REGISTER_WIZARD_COPY.walletKeyIndexPrefix}${operatorPreview.operatorKeyIndex}` : REGISTER_WIZARD_COPY.customKeyBadge}
                  className={'shrink-0'}
                />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{operatorPreview.operatorPublicKey}</HighlightedIdentifier>
                <CircularCopyButton text={operatorPreview.operatorPublicKey} />
              </>
            ) : draft.operatorMode === 'wallet' ? (
              <Text size={12} weight={'medium'} color={'brand'}>{REGISTER_WIZARD_COPY.walletDerivedValue}</Text>
            ) : (
              <>
                <CustomBadge variant={'muted'} text={REGISTER_WIZARD_COPY.customKeyBadge} className={'shrink-0'} />
                <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{draft.operatorPublicKey.trim().toLowerCase()}</HighlightedIdentifier>
                {draft.operatorPublicKey.trim() !== '' && <CircularCopyButton text={draft.operatorPublicKey.trim().toLowerCase()} />}
              </>
            )}
          </div>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{REGISTER_MASTERNODE_COPY.operatorRewardLabel}</Text>
          <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{`${(rewardBps / 100).toFixed(2)}%`}</Text>
        </div>
        {rewardBps > 0 && draft.operatorPayoutAddress.trim() !== '' && (
          <>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex flex-col gap-1'}>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{MASTERNODE_OPERATOR_PAYOUT_RECIPIENT_COPY.label}</Text>
                <div className={'flex min-w-0 items-center gap-2'}>
                  <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{draft.operatorPayoutAddress.trim()}</HighlightedIdentifier>
                  <CircularCopyButton text={draft.operatorPayoutAddress.trim()} />
                </div>
              </div>
              <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'text-right'}>
                {REGISTER_WIZARD_COPY.operatorPayoutHint}
              </Text>
            </div>
          </>
        )}
      </div>

      <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
        <WizardSectionTitle
          icon={<WebIcon size={12} color={'currentColor'} />}
          title={REGISTER_WIZARD_COPY.summaryNetworkSection}
        />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.serviceLabel}</Text>
          <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{serviceDisplay}</Text>
        </div>
        {draft.type === EVO_MASTERNODE_TYPE && (
          <>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_MASTERNODE_COPY.platformNodeIdLabel}</Text>
              <div className={'flex min-w-0 items-center gap-2'}>
                {platformNodeIdDisplay !== '' ? (
                  <>
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{platformNodeIdDisplay}</HighlightedIdentifier>
                    <CircularCopyButton text={platformNodeIdDisplay} />
                  </>
                ) : (
                  <Text size={12} weight={'medium'} color={'brand'}>{REGISTER_WIZARD_COPY.walletDerivedValue}</Text>
                )}
              </div>
            </div>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{NODE_DETAIL_COPY.platformPorts}</Text>
              <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{`${draft.platformP2PPort.trim()} / ${draft.platformHttpPort.trim()}`}</Text>
            </div>
          </>
        )}
      </div>

      <div className={`${REGISTER_WIZARD_PANEL_CLASSES.reviewCard} gap-3`}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <div className={'flex items-center gap-2'}>
            <WizardSectionTitle
              icon={<TransactionsIcon size={12} color={'currentColor'} />}
              title={REGISTER_WIZARD_COPY.previewTransactionSection}
              tooltip={REGISTER_WIZARD_TOOLTIPS.feePreview}
            />
            {previewRefreshing && preview != null && (
              <Spinner size={12} className={'dash-text-primary opacity-60'} />
            )}
          </div>
          <div className={'flex items-center gap-1.5'}>
            <Checkbox
              appearance={'subtle'}
              className={'flex-row-reverse!'}
              checked={draft.feeSourceMode === 'address'}
              onChange={checked => updateDraft({ feeSourceMode: checked ? 'address' : 'auto' })}
              label={<Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_WIZARD_COPY.customFeesCheckboxLabel}</Text>}
            />
            <WizardInfoTooltip
              content={REGISTER_WIZARD_TOOLTIPS.customFees}
              ariaLabel={REGISTER_WIZARD_COPY.customFeesCheckboxLabel}
              small
            />
          </div>
        </div>

        {draft.feeSourceMode === 'address' && (
          <div className={'flex flex-col gap-2'}>
            <RecipientInput
              compact
              hideAddressBook
              value={draft.feeSourceAddress}
              valueBadge={badgeFor(draft.feeSourceAddress)}
              onChange={feeSourceAddress => updateDraft({ feeSourceAddress })}
              data={MASTERNODE_FEE_SOURCE_RECIPIENT_COPY}
              ariaLabel={REGISTER_WIZARD_COPY.feeSourceLabel}
              validate={addr => isValidDashChangeAddress(addr, addressNetwork)}
              ownOptions={fundedFeeOptions}
              ownOptionsHeading={MASTERNODE_FUNDED_ADDRESSES_HEADING}
              ownOptionsLoading={addressesLoading}
              ownOptionsError={addressesError}
              onRetryOwnOptions={onRetryAddresses}
            />
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {REGISTER_WIZARD_COPY.customFeesHint}
            </Text>
            {customFeeError != null && (draft.feeSourceAddress.trim() !== '' || fundedFeeOptions.length === 0) && (
              <Alert
                tone={AlertTone.Warning}
                icon={<InfoCircleIcon size={16} color={'currentColor'} />}
                title={fundedFeeOptions.length === 0 && draft.feeSourceAddress.trim() === ''
                  ? REGISTER_WIZARD_COPY.customFeesNoEligibleCoins
                  : customFeeError}
              />
            )}
          </div>
        )}

        {previewLoading && preview == null && !awaitingCollateralConfirmation && (
          <div className={'flex items-center gap-2.5 pt-1'} role={'status'}>
            <Spinner size={16} className={'dash-text-primary'} />
            <Text size={12} weight={'medium'} color={'brand'} opacity={70}>{REGISTER_WIZARD_COPY.previewLoadingLabel}</Text>
          </div>
        )}

        {!previewLoading && !awaitingCollateralConfirmation && previewError != null && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={16} color={'currentColor'} />}
            title={REGISTER_WIZARD_COPY.previewErrorTitle}
            description={previewError}
            actions={(
              <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onRetryPreview}>
                {REGISTER_WIZARD_COPY.retryButton}
              </Button>
            )}
          />
        )}

        {!previewLoading && preview != null && (
          <>
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{REGISTER_MASTERNODE_COPY.networkFee}</Text>
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>{`${davToDash(preview.feeDuffs)} ${DASH_UNIT}`}</Text>
            </div>
            <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
            <div className={'flex items-center justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>{REGISTER_WIZARD_COPY.feeInputsLabel}</Text>
              <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                {`${preview.inputs.length} · ${davToDash(preview.inputs.reduce((sum, entry) => sum + entry.amount, 0n))} ${DASH_UNIT}`}
              </Text>
            </div>
            {preview.outputs.length > 0 && (
              <>
                <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
                <div className={'flex items-center justify-between gap-4'}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0'}>{REGISTER_WIZARD_COPY.changeOutputLabel}</Text>
                  <div className={'flex min-w-0 items-center gap-2'}>
                    <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{preview.outputs[0].address}</HighlightedIdentifier>
                    <Text size={12} weight={'medium'} color={'brand'} className={'shrink-0 tabular-nums'}>{`${davToDash(changeTotal)} ${DASH_UNIT}`}</Text>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {!previewLoading && awaitingCollateralConfirmation && (
          <Alert
            tone={AlertTone.Info}
            icon={<Spinner size={14} className={'shrink-0'} />}
            title={showManualUnverifiedNotice
              ? REGISTER_WIZARD_COPY.manualCollateralUnverifiedTitle
              : REGISTER_WIZARD_COPY.awaitingCollateralConfirmationTitle}
            description={showManualUnverifiedNotice
              ? REGISTER_WIZARD_COPY.manualCollateralUnverifiedDescription
              : REGISTER_WIZARD_COPY.awaitingCollateralConfirmationDescription}
          />
        )}
      </div>

      {!previewLoading && preview != null && (
        <details className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
          <summary className={'cursor-pointer text-xs font-bold text-dash-primary-dark-blue dark:text-white'}>
            {REGISTER_WIZARD_COPY.unsignedHexSummary}
          </summary>
          <div className={'mt-3 flex flex-col gap-2'}>
            <div className={'flex items-center justify-between gap-2'}>
              <Text size={12} weight={'bold'} color={'brand'}>{REGISTER_WIZARD_COPY.unsignedHexLabel}</Text>
              <CircularCopyButton text={preview.unsignedHex} />
            </div>
            <textarea
              readOnly
              value={preview.unsignedHex}
              aria-label={REGISTER_WIZARD_COPY.unsignedHexSummary}
              rows={4}
              className={`w-full resize-y ${SURFACE_ROW} dash-text-default font-mono text-xs break-all outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 dark:focus-visible:ring-white/40`}
            />
          </div>
        </details>
      )}

      {showAuthorizeCard && (
        <div className={`${REGISTER_WIZARD_PANEL_CLASSES.reviewCard} gap-3`}>
          <div className={'flex items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <LockIcon size={12} color={'currentColor'} />
            </span>
            <label htmlFor={'register-masternode-password'}>
              <Text size={12} weight={'bold'} color={'brand'}>{REGISTER_WIZARD_COPY.authorizeLabel}</Text>
            </label>
            <WizardInfoTooltip
              content={REGISTER_WIZARD_TOOLTIPS.authorize}
              ariaLabel={REGISTER_WIZARD_COPY.authorizeLabel}
              small
            />
          </div>
          {broadcastError != null && <CopyableError message={broadcastError} />}
          <PasswordField
            id={'register-masternode-password'}
            hideLabel
            value={password}
            onChange={onPasswordChange}
            onSubmit={onSubmit}
            error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
            disabled={busy}
          />
        </div>
      )}
    </div>
  )
}

export function RegisterWizardDone({
  result,
  type,
  network,
  collateralAddress,
  onViewNode,
  onDone,
}: RegisterWizardDoneProps): React.JSX.Element {
  const TypeIcon = type === EVO_MASTERNODE_TYPE ? EvoServerIcon : ServerIcon

  return (
    <div className={'flex flex-col gap-5 py-2'}>
      <div className={'flex flex-col items-center text-center gap-2'}>
        <div className={'success-pop'}>
          <SuccessIcon size={56} />
        </div>
        <Text size={18} weight={'extrabold'} color={'brand'}>{REGISTER_WIZARD_COPY.doneHeadline}</Text>
        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'max-w-lg leading-[140%]'}>
          {REGISTER_WIZARD_COPY.doneDescription}
        </Text>
      </div>

      <div className={`${REGISTER_WIZARD_PANEL_CLASSES.reviewCard} gap-3`}>
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <TypeIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.typeLabel}</Text>
          </div>
          <Text size={12} weight={'extrabold'} color={'brand'}>{type === EVO_MASTERNODE_TYPE ? REGISTER_WIZARD_COPY.evoTitle : REGISTER_WIZARD_COPY.regularTitle}</Text>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <BoxIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_WIZARD_COPY.collateralAddressLabel}</Text>
          </div>
          {collateralAddress != null ? (
            <div className={'flex min-w-0 items-center gap-2'}>
              <HighlightedIdentifier className={'min-w-0 text-xs! font-mono! break-all text-right'}>{collateralAddress}</HighlightedIdentifier>
              <CircularCopyButton text={collateralAddress} />
            </div>
          ) : (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>—</Text>
          )}
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <TransactionsIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.networkFee}</Text>
          </div>
          <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{`${davToDash(result.fee)} ${DASH_UNIT}`}</Text>
        </div>
        <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
        <div className={'flex items-center justify-between gap-4'}>
          <div className={'flex shrink-0 items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <WebIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{REGISTER_MASTERNODE_COPY.peersAcked}</Text>
          </div>
          <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>{String(result.peersAcked)}</Text>
        </div>
        <HashField
          hash={result.proTxHash}
          label={REGISTER_MASTERNODE_COPY.proTxHashLabel}
          explorerUrl={network == null ? null : transactionUrl(result.proTxHash, network)}
        />
      </div>

      <div className={'flex flex-wrap gap-2'}>
        <button
          type={'button'}
          onClick={onDone}
          className={'h-12 flex-1 rounded-2xl bg-dash-brand/12 hover:bg-dash-brand/18 text-dash-brand dark:bg-dash-mint/12 dark:hover:bg-dash-mint/18 dark:text-dash-mint text-base font-medium transition-colors cursor-pointer'}
        >
          {REGISTER_WIZARD_COPY.backToMasternodes}
        </button>
        <button
          type={'button'}
          onClick={() => onViewNode(result.proTxHash)}
          className={'h-12 flex-1 rounded-2xl bg-dash-brand hover:bg-dash-brand/90 text-white dark:bg-dash-mint dark:hover:bg-dash-mint-hover dark:text-dash-primary-dark-blue text-base font-medium transition-colors cursor-pointer'}
        >
          {REGISTER_WIZARD_COPY.viewNode}
        </button>
      </div>
    </div>
  )
}
