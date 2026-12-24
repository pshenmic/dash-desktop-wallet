import {useCallback, useEffect, useState} from 'react'
import {API} from '@renderer/api'
import type {AutomaticBackupEntryDto, BackupFileInspectionDto, BackupPolicyDto} from '@renderer/api/types'
import {
  Button,
  ErrorIcon,
  ExternalLinkIcon,
  HighlightedIdentifier,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import {SettingsRow} from '@renderer/components/pages/connectionSettings/SettingsControls'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import {toast} from '@renderer/components/ui/Toast'
import {BACKUP_KEEP_OPTIONS, BACKUPS_COPY} from '@renderer/constants/backups'
import {SURFACE_ROW} from '@renderer/constants/surfaces'
import {AlertTone} from '@renderer/enums/AlertTone'
import {refreshWallets} from '@renderer/hooks/useWallets'
import type {BackupsSectionProps} from '@renderer/types/Backups'
import {getErrorMessage} from '@renderer/utils/error'
import CreateBackupModal from './CreateBackupModal'
import ExportCoreModal from './ExportCoreModal'
import ImportCoreModal from './ImportCoreModal'
import RestoreBackupModal from './RestoreBackupModal'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function BackupsSection({walletId, network}: BackupsSectionProps): React.JSX.Element {
  const [policy, setPolicy] = useState<BackupPolicyDto | null>(null)
  const [backups, setBackups] = useState<AutomaticBackupEntryDto[]>([])
  const [keepPending, setKeepPending] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [restoreInspection, setRestoreInspection] = useState<BackupFileInspectionDto | null>(null)
  const [restorePicking, setRestorePicking] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [nextPolicy, nextBackups] = await Promise.all([
        API.getBackupPolicy(),
        API.listAutomaticBackups(),
      ])
      setPolicy(nextPolicy)
      setBackups(nextBackups)
    } catch (err) {
      toast.error(`**Backups load failed** ${getErrorMessage(err)}`)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, walletId])

  const handleKeepChange = async (nextKeep: number): Promise<void> => {
    if (keepPending || policy?.keep === nextKeep) return
    setKeepPending(true)
    try {
      const updated = await API.setBackupPolicy(nextKeep)
      setPolicy(updated)
    } catch (err) {
      toast.error(`**Policy update failed** ${getErrorMessage(err)}`)
    } finally {
      setKeepPending(false)
    }
  }

  const handleOpenFolder = async (): Promise<void> => {
    try {
      await API.openBackupsFolder()
    } catch (err) {
      toast.error(`**Folder open failed** ${getErrorMessage(err)}`)
    }
  }

  const handleRestorePick = async (): Promise<void> => {
    if (restorePicking) return
    setRestorePicking(true)
    try {
      const info = await API.inspectWalletFile()
      if (info) {
        setRestoreInspection(info)
      }
    } catch (err) {
      toast.error(`**Inspect failed** ${getErrorMessage(err)}`)
    } finally {
      setRestorePicking(false)
    }
  }

  const keepOptions = BACKUP_KEEP_OPTIONS.map(n => ({
    label: n === 0 ? 'Off' : String(n),
    value: String(n),
  }))

  const activeFailure = policy?.failures.find(f => walletId === null || f.walletId === walletId) ?? policy?.failures[0] ?? null

  return (
    <>
      <div className="mb-2 mt-6">
        <Text size={12} weight="medium" color="brand" opacity={50} transform="uppercase">
          {BACKUPS_COPY.sectionBackups}
        </Text>
      </div>
      <div className="flex flex-col gap-[.625rem]">
        {activeFailure && (
          <Alert
            tone={AlertTone.Warning}
            icon={<ErrorIcon size={16} color="currentColor" />}
            title={BACKUPS_COPY.autoFailedTitle}
            description={`${new Date(activeFailure.failedAt * 1000).toLocaleString()} · ${activeFailure.reason}`}
            actions={walletId ? (
              <Button
                type="button"
                size="compact"
                colorScheme="lightBlue-mint"
                onClick={() => setCreateOpen(true)}
              >
                {BACKUPS_COPY.autoFailedAction}
              </Button>
            ) : undefined}
          />
        )}

        <SettingsRow label={BACKUPS_COPY.encryptedTitle}>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              disabled={walletId === null}
              onClick={() => setCreateOpen(true)}
            >
              {BACKUPS_COPY.encryptedAction}
            </Button>
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              disabled={restorePicking}
              onClick={() => { void handleRestorePick() }}
            >
              {restorePicking ? 'Opening…' : BACKUPS_COPY.restoreAction}
            </Button>
          </div>
        </SettingsRow>

        <SettingsRow label={BACKUPS_COPY.autoKeepLabel}>
          <fieldset
            aria-label={BACKUPS_COPY.autoKeepLabel}
            disabled={policy === null || keepPending}
            className="m-0 shrink-0 border-0 p-0 disabled:opacity-50"
          >
            <SegmentedControl
              options={keepOptions}
              value={String(policy?.keep ?? 10)}
              onChange={(value) => { void handleKeepChange(Number(value)) }}
            />
          </fieldset>
        </SettingsRow>

        <div className={`${SURFACE_ROW} flex flex-col gap-3`}>
          <div className="flex items-center justify-between gap-4">
            <Text size={14} weight="medium" color="brand">
              {BACKUPS_COPY.autoTitle}
            </Text>
            <Button
              type="button"
              variant="solid"
              colorScheme="primary-light"
              size="compact"
              onClick={() => { void handleOpenFolder() }}
              className="inline-flex items-center gap-1.5"
            >
              <ExternalLinkIcon size={12} color="currentColor" />
              {BACKUPS_COPY.autoFolderAction}
            </Button>
          </div>
          <div className="h-px bg-dash-primary-dark-blue/10 dark:bg-white/12" />
          {backups.length === 0 ? (
            <Text size={12} weight="normal" color="brand" opacity={50}>
              {BACKUPS_COPY.autoEmpty}
            </Text>
          ) : (
            <div className="flex flex-col gap-2">
              {backups.slice(0, 5).map((entry) => (
                <div
                  key={entry.path}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-dash-primary-dark-blue/3 px-3 py-2 dark:bg-white/4"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <HighlightedIdentifier className="text-xs font-medium break-all">
                      {entry.walletId}
                    </HighlightedIdentifier>
                    <Text size={12} weight="normal" color="brand" opacity={50}>
                      {new Date(entry.createdAt * 1000).toLocaleString()}
                    </Text>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-dash-primary-dark-blue/6 px-2 py-0.5 text-[11px] font-semibold capitalize dash-text-default dark:bg-white/8">
                      {entry.network}
                    </span>
                    <Text size={12} weight="medium" color="brand" opacity={50} className="tabular-nums">
                      {formatBytes(entry.sizeBytes)}
                    </Text>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mb-2 mt-6">
        <Text size={12} weight="medium" color="brand" opacity={50} transform="uppercase">
          {BACKUPS_COPY.sectionCore}
        </Text>
      </div>
      <div className="flex flex-col gap-[.625rem]">
        <SettingsRow label={BACKUPS_COPY.importTitle}>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            onClick={() => setImportOpen(true)}
          >
            {BACKUPS_COPY.importAction}
          </Button>
        </SettingsRow>
        <SettingsRow label={BACKUPS_COPY.exportTitle}>
          <Button
            type="button"
            variant="solid"
            colorScheme="primary-light"
            size="compact"
            disabled={walletId === null}
            onClick={() => setExportOpen(true)}
          >
            {BACKUPS_COPY.exportAction}
          </Button>
        </SettingsRow>
      </div>

      <CreateBackupModal
        open={createOpen}
        walletId={walletId}
        onClose={() => setCreateOpen(false)}
        onCreated={() => { void refresh() }}
      />

      <RestoreBackupModal
        open={restoreInspection !== null}
        inspection={restoreInspection}
        network={network}
        onClose={() => setRestoreInspection(null)}
        onRestored={() => {
          refreshWallets()
          void refresh()
        }}
      />

      <ImportCoreModal
        open={importOpen}
        network={network}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          refreshWallets()
          void refresh()
        }}
      />

      <ExportCoreModal
        open={exportOpen}
        walletId={walletId}
        onClose={() => setExportOpen(false)}
      />
    </>
  )
}
