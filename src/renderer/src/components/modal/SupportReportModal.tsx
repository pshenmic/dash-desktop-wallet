import { useEffect, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import type { NodeInfo, ProtocolCompatibility } from '@renderer/api/types'
import { Button, CheckIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2 } from '@renderer/components/dash-ui-kit-extended/icons'
import Modal from '@renderer/components/ui/Modal'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import { toast } from '@renderer/components/ui/Toast'
import { SUPPORT_REPORT_FILENAME_PREFIX } from '@renderer/constants/supportReport'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { SUPPORT_REPORT_COPIED_MS } from '@renderer/constants/updates'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useDisplayUnit } from '@renderer/contexts/DisplayUnitContext'
import { useI18n } from '@renderer/contexts/I18nContext'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { AppInfo } from '@renderer/types/AppMenu'
import { buildSupportReport, type SupportReportKind } from '@renderer/utils/supportReport'

interface SupportReportModalProps {
  open: boolean
  onClose: () => void
}

export default function SupportReportModal({ open, onClose }: SupportReportModalProps): React.JSX.Element {
  const { status } = useAuth()
  const { locale, t } = useI18n()
  const { displayUnit } = useDisplayUnit()

  const [kind, setKind] = useState<SupportReportKind>('issue')
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [nodeInfo, setNodeInfo] = useState<NodeInfo | null>(null)
  const [compat, setCompat] = useState<ProtocolCompatibility | null>(null)
  const [connectionType, setConnectionType] = useState<string>('rpc')
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(copiedTimerRef.current), [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const walletId = status?.selectedWalletId ?? null

    window.appMenu?.getAppInfo()
      .then((info) => { if (!cancelled) setAppInfo(info) })
      .catch(() => {})

    API.getPreferences()
      .then((prefs) => { if (!cancelled) setConnectionType(prefs.general.connectionType) })
      .catch(() => {})

    API.getProtocolCompatibility(walletId)
      .then((next) => { if (!cancelled) setCompat(next) })
      .catch(() => {})

    if (walletId) {
      API.getNodeInfo(walletId)
        .then((next) => { if (!cancelled) setNodeInfo(next) })
        .catch(() => { if (!cancelled) setNodeInfo(null) })
    } else {
      setNodeInfo(null)
    }

    return () => { cancelled = true }
  }, [open, status?.selectedWalletId])

  const reportText = useMemo(() => buildSupportReport({
    kind,
    appVersion: nodeInfo?.appVersion ?? appInfo?.version ?? 'unknown',
    electronVersion: nodeInfo?.electronVersion ?? appInfo?.electron ?? 'unknown',
    chromeVersion: nodeInfo?.chromeVersion ?? appInfo?.chrome ?? 'unknown',
    nodeVersion: nodeInfo?.nodeVersion ?? appInfo?.node ?? 'unknown',
    os: appInfo?.os ?? 'unknown',
    arch: appInfo?.arch ?? 'unknown',
    packaged: appInfo?.packaged ?? false,
    network: nodeInfo?.network ?? status?.network ?? 'unknown',
    connectionType: nodeInfo?.connectionType ?? connectionType,
    language: locale,
    displayUnit,
    syncPhase: nodeInfo?.syncPhase ?? status?.walletSync.phase ?? null,
    tipHeight: nodeInfo?.tipHeight ?? status?.walletSync.tipHeight ?? null,
    connectedPeers: nodeInfo ? nodeInfo.connectionsIn + nodeInfo.connectionsOut : status?.walletSync.peerCount ?? null,
    userAgent: nodeInfo?.userAgent ?? null,
    protocolVersion: nodeInfo?.protocolVersion ?? compat?.supportedVersion ?? null,
    lastError: nodeInfo?.lastError ?? status?.walletSync.lastError ?? null,
  }), [kind, nodeInfo, appInfo, status, connectionType, locale, displayUnit, compat])

  const typeOptions: Array<{ value: SupportReportKind; label: string }> = [
    { value: 'issue', label: t('supportReport.typeIssue') },
    { value: 'feature', label: t('supportReport.typeFeature') },
  ]

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(reportText)
      .then(() => {
        setCopied(true)
        clearTimeout(copiedTimerRef.current)
        copiedTimerRef.current = setTimeout(() => setCopied(false), SUPPORT_REPORT_COPIED_MS)
      })
      .catch(() => {
        toast.error(t('supportReport.copyFailedToast'))
      })
  }

  const handleSave = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      const dateStamp = new Date().toISOString().slice(0, 10)
      const saved = await API.saveTextFile(`${SUPPORT_REPORT_FILENAME_PREFIX}-${dateStamp}.txt`, reportText)
      if (saved) toast.success(t('supportReport.savedToast'))
    } catch {
      toast.error(t('supportReport.copyFailedToast'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('supportReport.title')}
      description={t('supportReport.subtitle')}
      size={ModalSize.Lg}
    >
      <div className="mt-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Text size={14} weight="medium" color="brand" opacity={70}>
            {t('supportReport.typeLabel')}
          </Text>
          <SegmentedControl options={typeOptions} value={kind} onChange={setKind} />
        </div>

        <pre
          dir="ltr"
          className={`${SURFACE_SECTION} m-0 max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed dash-text-default text-left`}
        >
          {reportText}
        </pre>

        <Text size={12} weight="medium" color="brand" opacity={50}>
          {t('supportReport.privacyNotice')}
        </Text>

        <div className="mt-1 flex gap-2">
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="sm"
            onClick={handleCopy}
            className="flex-1 rounded-[.9375rem] gap-2"
          >
            {copied ? <CheckIcon size={14} color="currentColor" /> : <CopyIcon2 size={14} color="currentColor" />}
            <span>{copied ? t('common.copied') : t('supportReport.copyReport')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="sm"
            disabled={saving}
            onClick={() => { void handleSave() }}
            className="flex-1 rounded-[.9375rem]"
          >
            {t('supportReport.saveToFile')}
          </Button>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary"
            size="sm"
            onClick={onClose}
            className="rounded-[.9375rem] px-6"
          >
            {t('common.close')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
