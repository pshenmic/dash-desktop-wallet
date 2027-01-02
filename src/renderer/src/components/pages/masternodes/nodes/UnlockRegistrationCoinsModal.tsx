import { useEffect, useMemo, useRef, useState } from 'react'
import {
  HighlightedIdentifier,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import {
  ExclamationIcon,
  LockIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Checkbox from '@renderer/components/ui/Checkbox'
import CopyButton from '@renderer/components/ui/CopyButton'
import CopyableError from '@renderer/components/ui/CopyableError'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import FadingScrollArea from '@renderer/components/ui/FadingScrollArea'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { toast } from '@renderer/components/ui/Toast'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  REGISTER_WIZARD_PANEL_CLASSES,
  UNLOCK_REGISTRATION_COINS_CLASSES,
  UNLOCK_REGISTRATION_COINS_COPY,
  WIZARD_SECTION_ICON_CHIP,
} from '@renderer/constants/masternodeRegistration'
import { CHIP_ACTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { UnlockRegistrationCoinsModalProps } from '@renderer/types/MasternodeRegistrationWizard'
import { davToDash } from '@renderer/utils/balance'
import { isConfirmingUtxo } from '@renderer/utils/masternodeActions'
import {
  calculateSelectedUnlockTotal,
  orderRegistrationLockedUtxos,
  prepOutpointKey,
  preselectRegistrationLockedCoins,
  unlockSelectedRegistrationCoins,
} from '@renderer/utils/masternodeCollateralPrep'

export default function UnlockRegistrationCoinsModal({
  open,
  walletId,
  utxos,
  shortfallDuffs,
  badgeFor,
  onClose,
  onUnlocked,
}: UnlockRegistrationCoinsModalProps): React.JSX.Element | null {
  const lockedUtxos = useMemo(() => orderRegistrationLockedUtxos(utxos), [utxos])
  const nonCollateralLockedUtxos = useMemo(
    () => lockedUtxos.filter(utxo => utxo.collateral !== true),
    [lockedUtxos],
  )
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() =>
    open ? preselectRegistrationLockedCoins(utxos, shortfallDuffs) : [],
  )
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const prevOpenRef = useRef(open)

  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = open
    if (!wasOpen && open) {
      setSelectedKeys(preselectRegistrationLockedCoins(utxos, shortfallDuffs))
      setSubmitError(null)
    }
  }, [open, utxos, shortfallDuffs])

  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys])
  const selection = useMemo(
    () => calculateSelectedUnlockTotal(utxos, selectedKeySet),
    [utxos, selectedKeySet],
  )

  if (!open) return null

  const toggleCoin = (key: string, checked: boolean): void => {
    if (submitting) return
    setSubmitError(null)
    setSelectedKeys(current => {
      if (checked) return current.includes(key) ? current : [...current, key]
      return current.filter(item => item !== key)
    })
  }

  const handleUnlock = async (): Promise<void> => {
    if (submitting || selection.selectedCoins.length === 0) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await unlockSelectedRegistrationCoins(walletId, selection.selectedCoins)
      if (result.unlockedCoins.length > 0) {
        onUnlocked()
      }
      if (result.failed.length === 0) {
        toast.success(
          `${UNLOCK_REGISTRATION_COINS_COPY.toastUnlockedPrefix} ${davToDash(result.unlockedDuffs)} ${DASH_UNIT}.`,
        )
        onClose()
        return
      }
      setSelectedKeys(result.failed.map(entry => prepOutpointKey(entry.coin)))
      if (result.unlockedCoins.length > 0) {
        toast.warning(
          `${UNLOCK_REGISTRATION_COINS_COPY.toastUnlockedPrefix} ${davToDash(result.unlockedDuffs)} ${DASH_UNIT}; ${result.failed.length} failed.`,
        )
        setSubmitError(
          `${UNLOCK_REGISTRATION_COINS_COPY.partialErrorPrefix} ${davToDash(result.unlockedDuffs)} ${DASH_UNIT}; ${UNLOCK_REGISTRATION_COINS_COPY.partialErrorMiddle} ${result.failed.length}: ${result.failed[0].error}`,
        )
      } else {
        setSubmitError(result.failed[0].error)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const coversShortfall = shortfallDuffs > 0n && selection.totalDuffs >= shortfallDuffs

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={UNLOCK_REGISTRATION_COINS_COPY.modalTitle}
      description={UNLOCK_REGISTRATION_COINS_COPY.modalDescription}
      size={ModalSize.Lg}
      dismissible={!submitting}
    >
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={'flex flex-wrap items-center justify-between gap-2'}>
          <div className={'flex items-center gap-2'}>
            <span aria-hidden={'true'} className={WIZARD_SECTION_ICON_CHIP}>
              <LockIcon size={12} color={'currentColor'} />
            </span>
            <Text size={12} weight={'bold'} color={'brand'}>
              {UNLOCK_REGISTRATION_COINS_COPY.lockedCoinsHeading}
            </Text>
            <CustomBadge
              variant={'muted'}
              size={'xs'}
              text={String(lockedUtxos.length)}
              className={'shrink-0'}
            />
          </div>
          {lockedUtxos.length > 0 && (
            <div className={'flex items-center gap-1.5'}>
              {nonCollateralLockedUtxos.length > 0 && (
                <button
                  type={'button'}
                  disabled={submitting}
                  onClick={() => {
                    setSubmitError(null)
                    setSelectedKeys(nonCollateralLockedUtxos.map(prepOutpointKey))
                  }}
                  className={CHIP_ACTION}
                >
                  {UNLOCK_REGISTRATION_COINS_COPY.selectSafeButton}
                </button>
              )}
              <button
                type={'button'}
                disabled={submitting || selection.count === 0}
                onClick={() => {
                  setSubmitError(null)
                  setSelectedKeys([])
                }}
                className={CHIP_ACTION}
              >
                {UNLOCK_REGISTRATION_COINS_COPY.clearButton}
              </button>
            </div>
          )}
        </div>

        {lockedUtxos.length === 0 ? (
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            {UNLOCK_REGISTRATION_COINS_COPY.emptyLockedLabel}
          </Text>
        ) : (
          <FadingScrollArea enabled className={UNLOCK_REGISTRATION_COINS_CLASSES.listArea}>
            <div className={'flex flex-col gap-2.5 pr-0.5'}>
              {lockedUtxos.map(coin => {
                const key = prepOutpointKey(coin)
                const checked = selectedKeySet.has(key)
                const isActiveCollateral = coin.collateral === true
                const addrLabel = badgeFor(coin.address)
                const confirming = isConfirmingUtxo(coin)
                const confirmationsText = confirming
                  ? UNLOCK_REGISTRATION_COINS_COPY.pendingConfirmationsLabel
                  : `${coin.confirmations} ${coin.confirmations === 1 ? UNLOCK_REGISTRATION_COINS_COPY.singleConfirmationSuffix : UNLOCK_REGISTRATION_COINS_COPY.pluralConfirmationsSuffix}`
                const rowToneClass = isActiveCollateral
                  ? (checked
                      ? UNLOCK_REGISTRATION_COINS_CLASSES.rowActiveCollateralSelected
                      : UNLOCK_REGISTRATION_COINS_CLASSES.rowActiveCollateral)
                  : (checked
                      ? UNLOCK_REGISTRATION_COINS_CLASSES.rowSelected
                      : UNLOCK_REGISTRATION_COINS_CLASSES.rowDefault)

                return (
                  <div
                    key={key}
                    onClick={() => toggleCoin(key, !checked)}
                    className={`${UNLOCK_REGISTRATION_COINS_CLASSES.rowBase} ${rowToneClass}`}
                  >
                    <div className={'pt-0.5 shrink-0'} onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={checked}
                        disabled={submitting}
                        onChange={nextChecked => toggleCoin(key, nextChecked)}
                        label={<span className={'sr-only'}>{`Unlock ${coin.address} ${key}`}</span>}
                      />
                    </div>

                    <div className={'flex min-w-0 flex-1 flex-col gap-1.5'}>
                      <div className={'flex flex-wrap items-start justify-between gap-2'}>
                        <div className={'flex min-w-0 flex-1 flex-wrap items-center gap-1.5'}>
                          <HighlightedIdentifier className={'min-w-0 font-mono! text-xs! break-all dash-text-default'}>
                            {coin.address}
                          </HighlightedIdentifier>
                          <span onClick={e => e.stopPropagation()} className={'inline-flex shrink-0'}>
                            <CopyButton
                              text={coin.address}
                              className={`shrink-0 ${REGISTER_WIZARD_PANEL_CLASSES.copyCircle}`}
                            />
                          </span>
                          {addrLabel && (
                            <CustomBadge
                              variant={'accent'}
                              size={'xs'}
                              text={addrLabel}
                              className={'shrink-0'}
                            />
                          )}
                          {isActiveCollateral && (
                            <CustomBadge
                              variant={'error'}
                              size={'xs'}
                              icon={<ExclamationIcon size={10} color={'currentColor'} />}
                              text={UNLOCK_REGISTRATION_COINS_COPY.activeCollateralBadge}
                              className={UNLOCK_REGISTRATION_COINS_CLASSES.activeCollateralBadge}
                            />
                          )}
                        </div>

                        <Text size={14} weight={'extrabold'} color={'brand'} className={'shrink-0 tabular-nums'}>
                          {`${davToDash(coin.satoshis)} ${DASH_UNIT}`}
                        </Text>
                      </div>

                      <div className={'flex flex-wrap items-center justify-between gap-2'}>
                        <div className={'flex min-w-0 flex-1 items-center gap-1.5'}>
                          <HighlightedIdentifier className={'min-w-0 font-mono! text-[0.6875rem]! break-all opacity-70 dash-text-default'}>
                            {key}
                          </HighlightedIdentifier>
                          <span onClick={e => e.stopPropagation()} className={'inline-flex shrink-0'}>
                            <CopyButton
                              text={key}
                              className={`shrink-0 ${REGISTER_WIZARD_PANEL_CLASSES.copyCircle}`}
                            />
                          </span>
                        </div>

                        <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'shrink-0 tabular-nums'}>
                          {confirmationsText}
                        </Text>
                      </div>

                      {isActiveCollateral && (
                        <p className={UNLOCK_REGISTRATION_COINS_CLASSES.activeCollateralWarningText}>
                          {UNLOCK_REGISTRATION_COINS_COPY.activeCollateralWarning}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </FadingScrollArea>
        )}

        {selection.hasActiveCollateral && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={14} />}
            title={UNLOCK_REGISTRATION_COINS_COPY.activeCollateralSelectedAlert}
          />
        )}

        {submitError != null && <CopyableError message={submitError} />}

        <div className={REGISTER_WIZARD_PANEL_CLASSES.reviewCard}>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
              {UNLOCK_REGISTRATION_COINS_COPY.selectedToUnlockLabel}
            </Text>
            <div className={'flex items-center gap-2'}>
              {coversShortfall && (
                <span className={'inline-flex shrink-0 items-center rounded-full bg-dash-green-15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-dash-green'}>
                  {UNLOCK_REGISTRATION_COINS_COPY.coversShortfallBadge}
                </span>
              )}
              <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                {`${selection.count} · ${davToDash(selection.totalDuffs)} ${DASH_UNIT}`}
              </Text>
            </div>
          </div>
          <div className={REGISTER_WIZARD_PANEL_CLASSES.dividerH} />
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
              {UNLOCK_REGISTRATION_COINS_COPY.shortfallNeededLabel}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
              {`${davToDash(shortfallDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
        </div>

        <ModalActions
          secondary={{
            label: UNLOCK_REGISTRATION_COINS_COPY.cancelButton,
            onClick: onClose,
            disabled: submitting,
          }}
          primary={{
            label: submitting
              ? UNLOCK_REGISTRATION_COINS_COPY.unlockingButton
              : `${UNLOCK_REGISTRATION_COINS_COPY.unlockButtonPrefix} (${selection.count})`,
            onClick: handleUnlock,
            disabled: submitting || selection.count === 0,
            loading: submitting,
          }}
        />
      </div>
    </Modal>
  )
}
