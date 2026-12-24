import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { ProtocolCompatibility } from '@renderer/api/types'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import { UPDATE_RELEASES_PAGE_URL } from '@renderer/constants/updates'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useI18n } from '@renderer/contexts/I18nContext'
import { AlertTone } from '@renderer/enums/AlertTone'

export default function ProtocolAdvisoryBanner(): React.JSX.Element | null {
  const { status } = useAuth()
  const { t } = useI18n()
  const walletId = status?.selectedWalletId ?? null
  const network = status?.network ?? 'default'

  const [compat, setCompat] = useState<ProtocolCompatibility | null>(null)
  const [dismissedNetworks, setDismissedNetworks] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let cancelled = false
    API.getProtocolCompatibility(walletId)
      .then((next) => {
        if (!cancelled) setCompat(next)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [walletId, network])

  const shouldShow =
    compat !== null &&
    compat.networkVersion !== null &&
    compat.networkVersion > compat.supportedVersion &&
    !dismissedNetworks[compat.network ?? network]

  if (!shouldShow || !compat) return null

  const dismissKey = compat.network ?? network
  const releasesUrl = compat.releasesUrl || UPDATE_RELEASES_PAGE_URL

  return (
    <Alert
      tone={AlertTone.Warning}
      icon={<ExclamationIcon size={16} color="currentColor" />}
      title={t('advisory.protocolTitle')}
      description={t('advisory.protocolDescription', {
        networkVersion: compat.networkVersion ?? 0,
        supportedVersion: compat.supportedVersion,
      })}
      className="mx-12 mb-4"
      actions={
        <>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            onClick={() => window.open(releasesUrl, '_blank', 'noopener,noreferrer')}
          >
            {t('advisory.protocolAction')}
          </Button>
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="compact"
            onClick={() => setDismissedNetworks((prev) => ({ ...prev, [dismissKey]: true }))}
          >
            {t('advisory.dismiss')}
          </Button>
        </>
      }
    />
  )
}
