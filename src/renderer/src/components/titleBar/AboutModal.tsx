import { useEffect, useRef, useState } from 'react'
import { DashLogo } from 'dash-ui-kit/react'
import { API } from '@renderer/api'
import type { AppStatus } from '@renderer/api/types'
import { Button, CheckIcon, ExternalLinkIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2 } from '@renderer/components/dash-ui-kit-extended/icons'
import Modal from '@renderer/components/ui/Modal'
import { ABOUT_MODAL_COPY, ABOUT_MODAL_LINKS, DIAGNOSTICS_COPIED_MS } from '@renderer/constants/appMenu'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { AboutModalProps, AppInfo } from '@renderer/types/AppMenu'
import { formatDiagnosticsText } from '@renderer/utils/appMenu'

function InfoRow({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <Text size={14} weight="medium" color="brand" opacity={50}>
        {label}
      </Text>
      <Text size={14} weight="medium" color="brand" className="font-mono text-right">
        {value}
      </Text>
    </div>
  )
}

export default function AboutModal({ open, onClose }: AboutModalProps): React.JSX.Element {
  const { status } = useAuth()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [fetchedNetwork, setFetchedNetwork] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(copiedTimerRef.current), [])

  useEffect(() => {
    if (!open) return
    let cancelled = false

    window.appMenu?.getAppInfo()
      .then((next) => {
        if (!cancelled) setInfo(next)
      })
      .catch(() => {})

    API.getStatus()
      .then((raw) => {
        if (cancelled) return
        const nextNetwork = (raw as AppStatus | null)?.network ?? null
        setFetchedNetwork(nextNetwork)
      })
      .catch(() => {
        if (!cancelled) setFetchedNetwork(null)
      })

    return () => {
      cancelled = true
    }
  }, [open])

  const network = fetchedNetwork ?? status?.network ?? null
  const productName = info?.name || ABOUT_MODAL_COPY.fallbackProductName
  const versionText = info?.version ? `${ABOUT_MODAL_COPY.versionPrefix}${info.version}` : ABOUT_MODAL_COPY.unavailableValue

  const handleCopyDiagnostics = (): void => {
    const text = formatDiagnosticsText(info, network)
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopied(false), DIAGNOSTICS_COPIED_MS)
    })
  }

  return (
    <Modal open={open} onClose={onClose} title={ABOUT_MODAL_COPY.title} size={ModalSize.Md}>
      <div className="mt-4 flex flex-col gap-4">
        <div className={`flex items-center gap-3.5 ${SURFACE_SECTION}`}>
          <DashLogo size={34} containerClassName="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Text size={16} weight="bold" color="brand" className="leading-tight">
                {productName}
              </Text>
              {info && !info.packaged && (
                <span className="rounded-md dash-block-accent-10 px-2 py-0.5 text-[11px] font-medium dash-text-primary">
                  {ABOUT_MODAL_COPY.developmentBadge}
                </span>
              )}
            </div>
            <Text size={14} weight="medium" color="brand" opacity={50} className="mt-0.5 block font-mono">
              {versionText}
            </Text>
          </div>
        </div>

        <div className={`${SURFACE_SECTION} divide-y divide-dash-primary-dark-blue/8 dark:divide-white/8`}>
          <InfoRow label={ABOUT_MODAL_COPY.networkLabel} value={network ?? ABOUT_MODAL_COPY.unavailableValue} />
          <InfoRow label={ABOUT_MODAL_COPY.electronLabel} value={info?.electron ?? ABOUT_MODAL_COPY.unavailableValue} />
          <InfoRow label={ABOUT_MODAL_COPY.chromeLabel} value={info?.chrome ?? ABOUT_MODAL_COPY.unavailableValue} />
          <InfoRow label={ABOUT_MODAL_COPY.nodeLabel} value={info?.node ?? ABOUT_MODAL_COPY.unavailableValue} />
          <InfoRow
            label={ABOUT_MODAL_COPY.osLabel}
            value={info ? `${info.os} (${info.arch})` : ABOUT_MODAL_COPY.unavailableValue}
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 px-1">
          {ABOUT_MODAL_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium dash-text-primary hover:opacity-80 transition-opacity"
            >
              <span>{link.label}</span>
              <ExternalLinkIcon size={12} color="currentColor" />
            </a>
          ))}
        </div>

        <div className="mt-2 flex gap-2">
          <Button
            type="button"
            variant="outline"
            colorScheme="primary-light"
            size="sm"
            onClick={handleCopyDiagnostics}
            className="flex-1 rounded-[.9375rem] gap-2"
          >
            {copied
              ? <CheckIcon size={14} color="currentColor" />
              : <CopyIcon2 size={14} color="currentColor" />}
            <span>{copied ? ABOUT_MODAL_COPY.copiedDiagnostics : ABOUT_MODAL_COPY.copyDiagnostics}</span>
          </Button>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary"
            size="sm"
            onClick={onClose}
            className="flex-1 rounded-[.9375rem]"
          >
            {ABOUT_MODAL_COPY.closeLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
