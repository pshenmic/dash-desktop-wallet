import { useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { LogLevel } from '@renderer/api/types'
import { useAuth } from '@renderer/contexts/AuthContext'
import { Button, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import PageHeader from '@renderer/components/ui/PageHeader'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import { toast } from '@renderer/components/ui/Toast'
import { SettingsRow, SwitchControl } from '@renderer/components/pages/connectionSettings/SettingsControls'
import { useFiat } from '@renderer/hooks/useFiat'
import { useThemePreference, setThemePreference } from '@renderer/hooks/useThemeController'
import { useZoomPreference, setZoomPreference } from '@renderer/hooks/useZoomController'
import { useDebugMode, setDebugMode } from '@renderer/hooks/useDebugMode'
import { CURRENCY_OPTIONS, LOG_LEVEL_OPTIONS, THEME_OPTIONS, ZOOM_OPTIONS } from '@renderer/constants/settingsPage'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import type { SettingsRowProps } from '@renderer/types/Settings'
import { useExportTransactions } from '@renderer/hooks/useExportTransactions'
import { getErrorMessage } from '@renderer/utils/error'
import { walletDisplayNameById } from '@renderer/utils/walletName'
import { useWallets, refreshWallets } from '@renderer/hooks/useWallets'
import { invalidateAllAsyncCaches } from '@renderer/hooks/useAsyncWithCache'
import { ModalSize } from '@renderer/enums/ModalSize'
import { ModalActionTone } from '@renderer/enums/ModalActionTone'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import DeleteWallet from '@renderer/components/modal/DeleteWallet'
import ExportMnemonic from '@renderer/components/modal/ExportMnemonic'
import SecuritySection from '@renderer/components/pages/settings/SecuritySection'
import CoinJoinSection from '@renderer/components/pages/settings/CoinJoinSection'
import { COINJOIN_COPY } from '@renderer/constants/coinjoin'
import { SECURITY_COPY } from '@renderer/constants/security'
import BackupsSection from './BackupsSection'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useI18n } from '@renderer/contexts/I18nContext'
import { useDisplayUnit } from '@renderer/contexts/DisplayUnitContext'
import { DISPLAY_UNIT_OPTIONS, DISPLAY_UNIT_PREVIEW_DUFFS } from '@renderer/constants/displayUnits'
import LanguageSelect from './LanguageSelect'
import UpdatesSupportSection from './UpdatesSupportSection'
import SupportReportModal from '@renderer/components/modal/SupportReportModal'
import HardwareWalletsSection from './HardwareWalletsSection'
import { TREZOR_COPY } from '@renderer/constants/trezor'
import type { DisplayUnit } from '@renderer/api/types'

function SettingsActionRow({
  title,
  description,
  control,
  actionLabel,
  pendingLabel,
  pending = false,
  disabled = false,
  destructive = false,
  onClick,
}: SettingsRowProps): React.JSX.Element {
  return (
    <SettingsRow label={title} description={description}>
      {control ?? (
        <Button
          onClick={onClick}
          disabled={disabled || pending}
          variant={destructive ? 'outline' : 'solid'}
          colorScheme={destructive ? 'red' : 'primary-light'}
          size="compact"
        >
          {pending && pendingLabel ? pendingLabel : actionLabel}
        </Button>
      )}
    </SettingsRow>
  )
}

function SectionLabel({ children }: { children: string }): React.JSX.Element {
  return (
    <div className="mb-2 mt-6 first:mt-0">
      <Text size={12} weight="medium" color="brand" opacity={50} transform="uppercase">
        {children}
      </Text>
    </div>
  )
}

export default function Settings(): React.JSX.Element {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { status } = useAuth()
  const { locale, locales, setLocale, t } = useI18n()
  const { displayUnit, setDisplayUnit, formatAmount } = useDisplayUnit()
  const walletId = status?.selectedWalletId ?? null
  const network = status?.network ?? null

  const [supportReportOpen, setSupportReportOpen] = useState(false)
  const [updateCheckTrigger, setUpdateCheckTrigger] = useState(0)

  useEffect(() => {
    if (searchParams.get('checkUpdates') === '1') {
      setUpdateCheckTrigger((n) => n + 1)
      const next = new URLSearchParams(searchParams)
      next.delete('checkUpdates')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const themePreference = useThemePreference()
  const zoomPreference = useZoomPreference()
  const { currency, setCurrency } = useFiat()
  const debugMode = useDebugMode()

  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false)
  const [clearPending, setClearPending] = useState(false)
  const clearPendingRef = useRef(false)
  const { exportPending, exportTransactions } = useExportTransactions(walletId, network)
  const [logLevel, setLogLevel] = useState<LogLevel | null>(null)
  const [logLevelLoading, setLogLevelLoading] = useState(true)
  const [logLevelLoadAttempt, setLogLevelLoadAttempt] = useState(0)
  const [logLevelPending, setLogLevelPending] = useState(false)
  const logLevelPendingRef = useRef(false)

  const wallets = useWallets()
  const currentLabel = useMemo(
    () => wallets.find((w) => w.walletId === walletId)?.label ?? null,
    [wallets, walletId],
  )

  const [walletName, setWalletName] = useState('')
  const [renamePending, setRenamePending] = useState(false)

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [walletToDelete, setWalletToDelete] = useState<string | null>(null)
  const walletToDeleteName = walletDisplayNameById(wallets, walletToDelete)
  const [isMnemonicOpen, setIsMnemonicOpen] = useState(false)

  const openDelete = (): void => {
    if (!walletId) return
    setWalletToDelete(walletId)
    setIsDeleteOpen(true)
  }

  useEffect(() => {
    setWalletName(currentLabel ?? '')
  }, [currentLabel])

  useEffect(() => {
    let cancelled = false
    setLogLevelLoading(true)
    API.getPreferences()
      .then((preferences) => {
        if (!cancelled) setLogLevel(preferences.general.logLevel)
      })
      .catch((error) => {
        if (!cancelled) toast.error(`**Log level failed** ${getErrorMessage(error)}`)
      })
      .finally(() => {
        if (!cancelled) setLogLevelLoading(false)
      })
    return () => { cancelled = true }
  }, [logLevelLoadAttempt])

  const isUnchanged = walletName.trim() === (currentLabel ?? '')

  const handleLogLevelChange = async (next: LogLevel): Promise<void> => {
    if (logLevel === null || logLevelPendingRef.current || next === logLevel) return
    logLevelPendingRef.current = true
    setLogLevelPending(true)
    try {
      await API.setLogLevel(next)
      setLogLevel(next)
    } catch (error) {
      toast.error(`**Log level failed** ${getErrorMessage(error)}`)
    } finally {
      logLevelPendingRef.current = false
      setLogLevelPending(false)
    }
  }

  const handleRename = async (): Promise<void> => {
    if (!walletId || renamePending || isUnchanged) return
    setRenamePending(true)
    try {
      await API.setWalletLabel(walletId, walletName.trim())
      refreshWallets()
    } catch (err) {
      console.error('rename failed', err)
      toast.error(`**Rename failed** ${getErrorMessage(err)}`)
    } finally {
      setRenamePending(false)
    }
  }

  const handleClear = async (): Promise<void> => {
    setIsClearConfirmOpen(false)
    if (!network || clearPendingRef.current) return
    clearPendingRef.current = true
    setClearPending(true)
    try {
      await API.resetWalletSync(network)
      invalidateAllAsyncCaches()
    } catch (err) {
      console.error('reset sync failed', err)
      toast.error(`**Clear failed** ${getErrorMessage(err)}`)
    } finally {
      clearPendingRef.current = false
      setClearPending(false)
    }
  }

  const handleExport = (): void => {
    void exportTransactions()
  }

  const themeOptions = useMemo(
    () => THEME_OPTIONS.map((option) => ({
      ...option,
      label: option.value === 'light'
        ? t('settings.themeLight')
        : option.value === 'dark'
          ? t('settings.themeDark')
          : t('settings.themeSystem'),
    })),
    [t],
  )

  return (
    <div className="w-full px-12 pb-12">
      <PageHeader title={t('pages.settings.title')} subtitle={t('pages.settings.subtitle')} />
      <div className={SURFACE_PANEL}>
        <SectionLabel>{t('settings.sectionWallet')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.walletName')}
            control={
              <div className="flex items-center gap-2">
                <Input
                  id="wallet-name"
                  type="text"
                  placeholder={t('settings.walletName')}
                  value={walletName}
                  variant="filled"
                  colorScheme="light"
                  onChange={(e) => setWalletName(e.target.value)}
                  className={`w-56 ${SETTINGS_INLINE_INPUT}`}
                />
                <Button
                  onClick={handleRename}
                  disabled={walletId === null || renamePending || isUnchanged}
                  variant="solid"
                  colorScheme="primary-light"
                  size="compact"
                >
                  {renamePending ? t('common.saving') : t('common.save')}
                </Button>
              </div>
            }
          />
          <SettingsActionRow
            title={t('settings.recoveryPhrase')}
            description={t('settings.recoveryPhraseDesc')}
            actionLabel={t('settings.revealPhrase')}
            disabled={walletId === null}
            onClick={() => setIsMnemonicOpen(true)}
          />
          <SettingsActionRow
            title={t('settings.exportTransactions')}
            description={t('settings.exportTransactionsDesc')}
            actionLabel={t('settings.exportCsv')}
            pendingLabel={t('settings.exporting')}
            pending={exportPending}
            disabled={walletId === null}
            onClick={handleExport}
          />
        </div>

        <SectionLabel>{SECURITY_COPY.sectionTitle}</SectionLabel>
        <SecuritySection walletId={walletId} />
        <BackupsSection walletId={walletId} network={network} />

        <SectionLabel>{COINJOIN_COPY.settingsSectionTitle}</SectionLabel>
        <CoinJoinSection walletId={walletId} />

        <SectionLabel>{TREZOR_COPY.sectionTitle}</SectionLabel>
        <HardwareWalletsSection walletId={walletId} network={network} wallets={wallets} />

        <SectionLabel>{t('settings.sectionLanguageDisplay')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.language')}
            control={
              <LanguageSelect
                locales={locales}
                value={locale}
                onChange={(code) => {
                  void setLocale(code).catch((err) => {
                    toast.error(getErrorMessage(err))
                  })
                }}
              />
            }
          />
          <SettingsActionRow
            title={t('settings.displayUnit')}
            description={t('settings.displayUnitPreview', {
              sample: formatAmount(DISPLAY_UNIT_PREVIEW_DUFFS, network, { trimTrailingZeros: false }),
            })}
            control={
              <SegmentedControl<DisplayUnit>
                options={DISPLAY_UNIT_OPTIONS}
                value={displayUnit}
                onChange={(unit) => {
                  void setDisplayUnit(unit).catch((err) => {
                    toast.error(getErrorMessage(err))
                  })
                }}
              />
            }
          />
        </div>

        <SectionLabel>{t('settings.sectionAppearance')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.theme')}
            control={
              <SegmentedControl
                options={themeOptions}
                value={themePreference}
                onChange={setThemePreference}
              />
            }
          />
          <SettingsActionRow
            title={t('settings.interfaceScale')}
            description={t('settings.interfaceScaleDesc')}
            control={
              <SegmentedControl
                options={ZOOM_OPTIONS}
                value={zoomPreference}
                onChange={setZoomPreference}
              />
            }
          />
          <SettingsActionRow
            title={t('settings.displayCurrency')}
            control={
              <SegmentedControl
                options={CURRENCY_OPTIONS}
                value={currency}
                onChange={setCurrency}
              />
            }
          />
        </div>

        <SectionLabel>{t('settings.sectionUpdatesSupport')}</SectionLabel>
        <UpdatesSupportSection
          onOpenSupportReport={() => setSupportReportOpen(true)}
          checkTrigger={updateCheckTrigger}
        />

        <SectionLabel>{t('settings.sectionLogging')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.logLevel')}
            control={logLevelLoading ? (
              <Text size={12} color="brand" opacity={50}>{t('common.loading')}</Text>
            ) : logLevel === null ? (
              <Button
                onClick={() => setLogLevelLoadAttempt((attempt) => attempt + 1)}
                variant="solid"
                colorScheme="primary-light"
                size="compact"
              >
                {t('common.retry')}
              </Button>
            ) : (
              <fieldset
                aria-label={t('settings.logLevel')}
                aria-busy={logLevelPending}
                disabled={logLevelPending}
                className="m-0 shrink-0 border-0 p-0 disabled:opacity-50"
              >
                <SegmentedControl
                  options={LOG_LEVEL_OPTIONS}
                  value={logLevel}
                  onChange={(value) => { void handleLogLevelChange(value) }}
                />
              </fieldset>
            )}
          />
          <SettingsActionRow
            title={t('settings.applicationLogs')}
            description={t('settings.applicationLogsDesc')}
            actionLabel={t('settings.viewLogs')}
            onClick={() => navigate('/settings/logs')}
          />
        </div>

        <SectionLabel>{t('settings.sectionConnection')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.connectionSettings')}
            description={t('settings.connectionSettingsDesc')}
            actionLabel={t('settings.openConnectionSettings')}
            onClick={() => navigate('/connection-settings')}
          />
          <SettingsActionRow
            title={t('settings.clearSyncData')}
            description={t('settings.clearSyncDataDesc')}
            actionLabel={t('settings.clearSyncData')}
            pendingLabel={t('settings.clearing')}
            pending={clearPending}
            disabled={network === null}
            destructive
            onClick={() => setIsClearConfirmOpen(true)}
          />
        </div>

        <SectionLabel>{t('settings.sectionMaintenance')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.advancedMode')}
            description={t('settings.advancedModeDesc')}
            control={
              <SwitchControl
                checked={debugMode}
                label={t('settings.advancedMode')}
                onChange={setDebugMode}
              />
            }
          />
        </div>

        <SectionLabel>{t('settings.sectionDangerZone')}</SectionLabel>
        <div className="flex flex-col gap-[.625rem]">
          <SettingsActionRow
            title={t('settings.deleteWallet')}
            description={t('settings.deleteWalletDesc')}
            actionLabel={t('settings.deleteWallet')}
            disabled={walletId === null}
            destructive
            onClick={openDelete}
          />
        </div>
      </div>

      <DeleteWallet
        isDeleteOpen={isDeleteOpen}
        setIsDeleteOpen={setIsDeleteOpen}
        walletToDelete={walletToDelete}
        walletName={walletToDeleteName}
        setWalletToDelete={setWalletToDelete}
        refreshWallets={refreshWallets}
      />

      <Modal
        open={isClearConfirmOpen}
        onClose={() => setIsClearConfirmOpen(false)}
        title={`Clear ${network} sync data?`}
        description={`Clears transaction history for all wallets on ${network}. Wallets and recovery phrases are kept.`}
        size={ModalSize.Md}
      >
        <ModalActions
          tone={ModalActionTone.Danger}
          secondary={{ label: 'Cancel', onClick: () => setIsClearConfirmOpen(false) }}
          primary={{ label: 'Clear', onClick: () => { void handleClear() } }}
        />
      </Modal>

      <ExportMnemonic
        isOpen={isMnemonicOpen}
        onClose={() => setIsMnemonicOpen(false)}
        walletId={walletId}
      />

      <SupportReportModal
        open={supportReportOpen}
        onClose={() => setSupportReportOpen(false)}
      />
    </div>
  )
}
