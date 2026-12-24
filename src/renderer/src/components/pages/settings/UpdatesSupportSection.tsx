import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { UpdateChannel, UpdateCheckResult, UpdateSettings } from '@renderer/api/types'
import { Button, ExternalLinkIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { SettingsRow, SwitchControl } from '@renderer/components/pages/connectionSettings/SettingsControls'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import { toast } from '@renderer/components/ui/Toast'
import { UPDATE_CHANNEL_OPTIONS, UPDATE_RELEASES_PAGE_URL } from '@renderer/constants/updates'
import { useI18n } from '@renderer/contexts/I18nContext'
import { getErrorMessage } from '@renderer/utils/error'

interface UpdatesSupportSectionProps {
  onOpenSupportReport: () => void
  onUpdateChecked?: (result: UpdateCheckResult) => void
  checkTrigger?: number
}

export default function UpdatesSupportSection({
  onOpenSupportReport,
  onUpdateChecked,
  checkTrigger = 0,
}: UpdatesSupportSectionProps): React.JSX.Element {
  const { t } = useI18n()
  const [settings, setSettings] = useState<UpdateSettings>({ enabled: false, channel: 'stable' })
  const [settingsPending, setSettingsPending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<UpdateCheckResult | null>(null)
  const [appVersion, setAppVersion] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    API.getUpdateSettings()
      .then((next) => { if (!cancelled) setSettings(next) })
      .catch(() => {})
    window.appMenu?.getAppInfo()
      .then((info) => { if (!cancelled) setAppVersion(info.version) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const runCheck = useCallback(async (force: boolean): Promise<void> => {
    if (checking) return
    setChecking(true)
    try {
      const next = await API.checkForUpdates(force)
      setResult(next)
      onUpdateChecked?.(next)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setChecking(false)
    }
  }, [checking, onUpdateChecked])

  useEffect(() => {
    if (checkTrigger > 0) {
      void runCheck(true)
    }
  }, [checkTrigger])

  const updateSettings = async (patch: Partial<UpdateSettings>): Promise<void> => {
    if (settingsPending) return
    setSettingsPending(true)
    try {
      const next = await API.setUpdateSettings(patch)
      setSettings(next)
      if (patch.enabled === true) {
        void runCheck(false)
      }
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSettingsPending(false)
    }
  }

  const channelOptions = UPDATE_CHANNEL_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }))

  let statusDescription = appVersion ? t('settings.currentVersion', { version: appVersion }) : undefined
  if (checking) {
    statusDescription = t('settings.checkingUpdates')
  } else if (result?.status === 'upToDate') {
    statusDescription = t('settings.upToDate', { version: result.currentVersion })
  } else if (result?.status === 'updateAvailable' && result.latest) {
    statusDescription = t('settings.updateAvailable', { version: result.latest.version })
  } else if (result?.status === 'rateLimited') {
    statusDescription = t('settings.rateLimited')
  } else if (result?.status === 'error') {
    statusDescription = t('settings.updateFailed')
  }

  return (
    <div className="flex flex-col gap-[.625rem]">
      <SettingsRow label={t('settings.autoCheckUpdates')}>
        <SwitchControl
          checked={settings.enabled}
          label={t('settings.autoCheckUpdates')}
          disabled={settingsPending}
          onChange={(enabled) => { void updateSettings({ enabled }) }}
        />
      </SettingsRow>
      <SettingsRow label={t('settings.releaseChannel')}>
        <SegmentedControl<UpdateChannel>
          options={channelOptions}
          value={settings.channel}
          disabled={settingsPending}
          onChange={(channel) => { void updateSettings({ channel }) }}
        />
      </SettingsRow>
      <SettingsRow
        label={t('settings.appUpdates')}
        description={statusDescription}
      >
        <div className="flex items-center gap-2">
          {result?.status === 'updateAvailable' && result.latest && (
            <Button
              type="button"
              variant="outline"
              colorScheme="primary-light"
              size="compact"
              className="gap-1.5"
              onClick={() => window.open(result.latest?.htmlUrl || UPDATE_RELEASES_PAGE_URL, '_blank', 'noopener,noreferrer')}
            >
              <Text size={12} weight="medium" color="brand">{t('settings.openReleases')}</Text>
              <ExternalLinkIcon size={12} color="currentColor" />
            </Button>
          )}
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            disabled={checking}
            onClick={() => { void runCheck(true) }}
          >
            {checking ? t('settings.checkingUpdates') : t('settings.checkForUpdates')}
          </Button>
        </div>
      </SettingsRow>
      <SettingsRow
        label={t('settings.supportReport')}
        description={t('settings.supportReportDesc')}
      >
        <Button
          type="button"
          variant="solid"
          colorScheme="primary-light"
          size="compact"
          onClick={onOpenSupportReport}
        >
          {t('settings.generateSupportReport')}
        </Button>
      </SettingsRow>
    </div>
  )
}
