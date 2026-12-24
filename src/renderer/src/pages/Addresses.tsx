import { useState } from 'react'
import ExportKeyModal from '@renderer/components/modal/ExportKeyModal'
import AddressList from '@renderer/components/pages/addresses/AddressList'
import PageHeader from '@renderer/components/ui/PageHeader'
import { useConnectionModeContext } from '@renderer/contexts/ConnectionModeContext'
import { useI18n } from '@renderer/contexts/I18nContext'
import { useDebugMode } from '@renderer/hooks/useDebugMode'
import type { ExportKeyTarget } from '@renderer/types/ExportKey'

export default function AddressesPage(): React.JSX.Element {
  const { t } = useI18n()
  const { syncIncomplete } = useConnectionModeContext()
  const debugMode = useDebugMode()
  const [exportTarget, setExportTarget] = useState<ExportKeyTarget | null>(null)

  return (
    <div className={"flex flex-col"}>
      <div className={"px-12"}>
        <PageHeader title={t('pages.addresses.title')} subtitle={t('pages.addresses.subtitle')} />
      </div>
      <AddressList coreGated={syncIncomplete} onExportKey={debugMode ? setExportTarget : undefined} />
      <ExportKeyModal target={debugMode ? exportTarget : null} onClose={() => setExportTarget(null)} />
    </div>
  )
}
