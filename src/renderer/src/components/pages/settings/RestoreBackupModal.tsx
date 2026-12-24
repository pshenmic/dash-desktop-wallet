import {useEffect, useState} from 'react'
import {API} from '@renderer/api'
import type {RestoreBackupResultDto} from '@renderer/api/types'
import {Button, ErrorIcon, HighlightedIdentifier, SuccessIcon, Text} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import {BACKUP_KIND_LABELS} from '@renderer/constants/backups'
import {SURFACE_SECTION} from '@renderer/constants/surfaces'
import {AlertTone} from '@renderer/enums/AlertTone'
import {ModalSize} from '@renderer/enums/ModalSize'
import type {RestoreBackupModalProps} from '@renderer/types/Backups'
import {getErrorMessage} from '@renderer/utils/error'

export default function RestoreBackupModal({
  open,
  inspection,
  network,
  onClose,
  onRestored,
}: RestoreBackupModalProps): React.JSX.Element {
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<RestoreBackupResultDto | null>(null)

  useEffect(() => {
    if (open) {
      setPassphrase('')
      setBusy(false)
      setError(null)
      setResult(null)
    }
  }, [open, inspection?.path])

  const networkMismatch = inspection?.network != null && network != null && inspection.network !== network
  const isUnsupported = inspection != null && inspection.kind !== 'dwBackup'
  const blocked = inspection == null || isUnsupported || networkMismatch || Boolean(inspection.error)

  const handleRestore = async (): Promise<void> => {
    if (!inspection || blocked || !passphrase || busy) return
    setBusy(true)
    setError(null)
    try {
      const restored = await API.restoreWalletBackup(inspection.path, passphrase, network ?? undefined)
      setResult(restored)
      if (restored.walletIds[0]) {
        onRestored(restored.walletIds[0])
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Restore backup"
      size={ModalSize.Md}
      dismissible={!busy}
    >
      {result ? (
        <div className="mt-4 flex flex-col gap-4">
          <Alert
            tone={AlertTone.Success}
            icon={<SuccessIcon size={16} color="currentColor" />}
            title="Wallet restored"
            description={`${result.restoredRows} metadata records restored`}
          />
          <div className={`${SURFACE_SECTION} flex flex-col gap-2`}>
            <Text size={12} weight="medium" color="brand" opacity={50}>Wallet ID</Text>
            {result.walletIds.map(id => (
              <HighlightedIdentifier key={id} className="text-xs font-medium break-all">
                {id}
              </HighlightedIdentifier>
            ))}
          </div>
          <Button
            type="button"
            onClick={onClose}
            variant="solid"
            colorScheme="primary"
            size="sm"
            className="w-full rounded-[.9375rem]"
          >
            Done
          </Button>
        </div>
      ) : inspection ? (
        <div className="mt-4 flex flex-col gap-4">
          <div className={`${SURFACE_SECTION} flex flex-col gap-2.5`}>
            <div className="flex items-center justify-between gap-4">
              <Text size={12} weight="medium" color="brand" opacity={50}>Format</Text>
              <span className="rounded-full bg-dash-brand/12 px-2.5 py-0.5 text-xs font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
                {BACKUP_KIND_LABELS[inspection.kind]}
              </span>
            </div>
            {inspection.network && (
              <>
                <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
                <div className="flex items-center justify-between gap-4">
                  <Text size={12} weight="medium" color="brand" opacity={50}>Network</Text>
                  <Text size={12} weight="medium" color="default" className="capitalize">{inspection.network}</Text>
                </div>
              </>
            )}
            {inspection.createdAt != null && (
              <>
                <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
                <div className="flex items-center justify-between gap-4">
                  <Text size={12} weight="medium" color="brand" opacity={50}>Created</Text>
                  <Text size={12} weight="medium" color="default">
                    {new Date(inspection.createdAt * 1000).toLocaleString()}
                  </Text>
                </div>
              </>
            )}
            {inspection.walletIds.length > 0 && (
              <>
                <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
                <div className="flex flex-col gap-1">
                  <Text size={12} weight="medium" color="brand" opacity={50}>Wallet ID</Text>
                  {inspection.walletIds.map(id => (
                    <HighlightedIdentifier key={id} className="text-xs font-medium break-all">
                      {id}
                    </HighlightedIdentifier>
                  ))}
                </div>
              </>
            )}
          </div>

          {networkMismatch && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={`Wrong network (${inspection.network})`}
            />
          )}
          {isUnsupported && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title="Select a .dwbackup file"
            />
          )}
          {inspection.error && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={inspection.error}
            />
          )}

          {!blocked && (
            <PasswordField
              id="restore-backup-passphrase"
              label="Backup passphrase"
              value={passphrase}
              onChange={(value) => {
                setError(null)
                setPassphrase(value)
              }}
              onSubmit={handleRestore}
              error={error}
              disabled={busy}
            />
          )}

          <ModalActions
            secondary={{label: 'Cancel', onClick: onClose, disabled: busy}}
            primary={{
              label: busy ? 'Restoring…' : 'Restore wallet',
              onClick: handleRestore,
              disabled: blocked || !passphrase || busy,
            }}
          />
        </div>
      ) : null}
    </Modal>
  )
}
