import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { UpdateCheckResult } from '@renderer/api/types'
import { Button, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import { UPDATE_RELEASES_PAGE_URL } from '@renderer/constants/updates'
import { useI18n } from '@renderer/contexts/I18nContext'
import { AlertTone } from '@renderer/enums/AlertTone'

export interface UpdateAvailableBannerProps {
  externalResult?: UpdateCheckResult | null
}

export default function UpdateAvailableBanner({ externalResult }: UpdateAvailableBannerProps): React.JSX.Element | null {
  const { t } = useI18n()
  const [result, setResult] = useState<UpdateCheckResult | null>(null)
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    API.getUpdateSettings()
      .then((settings) => {
        if (cancelled || !settings.enabled) return null
        return API.checkForUpdates(false)
      })
      .then((check) => {
        if (!cancelled && check) setResult(check)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const active = externalResult !== undefined ? externalResult : result
  const latest = active?.status === 'updateAvailable' ? active.latest : null

  if (!latest || dismissedVersion === latest.version) return null

  return (
    <Alert
      tone={AlertTone.Info}
      icon={<ExternalLinkIcon size={16} color="currentColor" />}
      title={t('advisory.updateTitle', { version: latest.version })}
      description={t('advisory.updateDescription')}
      className="mx-12 mb-4"
      actions={
        <>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            onClick={() => window.open(latest.htmlUrl || UPDATE_RELEASES_PAGE_URL, '_blank', 'noopener,noreferrer')}
          >
            {t('advisory.updateAction')}
          </Button>
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="compact"
            onClick={() => setDismissedVersion(latest.version)}
          >
            {t('advisory.dismiss')}
          </Button>
        </>
      }
    />
  )
}
