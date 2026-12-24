import {useEffect, useState} from 'react'
import {API} from '@renderer/api'
import type {BackupResultDto} from '@renderer/api/types'
import {Button, HighlightedIdentifier, SuccessIcon, Text} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import {SURFACE_SECTION} from '@renderer/constants/surfaces'
import {AlertTone} from '@renderer/enums/AlertTone'
import {ModalSize} from '@renderer/enums/ModalSize'
import type {CreateBackupModalProps} from '@renderer/types/Backups'
import {getErrorMessage} from '@renderer/utils/error'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function CreateBackupModal({
  open,
  walletId,
  onClose,
  onCreated,
}: CreateBackupModalProps): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<BackupResultDto | null>(null)

  useEffect(() => {
    if (open) {
      setPassword('')
      setBusy(false)
      setError(null)
      setResult(null)
    }
  }, [open])

  const handleSubmit = async (): Promise<void> => {
    if (!walletId || !password || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await API.createWalletBackup(walletId, password)
      if (!saved) {
        setBusy(false)
        return
      }
      setResult(saved)
      onCreated()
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
      title="Encrypted backup"
      size={ModalSize.Md}
      dismissible={!busy}
    >
      {result ? (
        <div className="mt-4 flex flex-col gap-4">
          <Alert
            tone={AlertTone.Success}
            icon={<SuccessIcon size={16} color="currentColor" />}
            title="Backup saved"
            description={formatBytes(result.sizeBytes)}
          />
          <div className={`${SURFACE_SECTION} flex flex-col gap-2.5`}>
            <div className="flex items-start justify-between gap-4">
              <Text size={12} weight="medium" color="brand" opacity={50} className="shrink-0">Wallet ID</Text>
              <HighlightedIdentifier className="text-right text-xs font-medium break-all">
                {result.walletId}
              </HighlightedIdentifier>
            </div>
            <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
            <div className="flex flex-col gap-1">
              <Text size={12} weight="medium" color="brand" opacity={50}>File</Text>
              <Text size={12} weight="medium" color="default" className="font-mono break-all">
                {result.path}
              </Text>
            </div>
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
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <PasswordField
            id="create-backup-password"
            value={password}
            onChange={(value) => {
              setError(null)
              setPassword(value)
            }}
            onSubmit={handleSubmit}
            error={error}
            disabled={busy}
          />
          <ModalActions
            secondary={{label: 'Cancel', onClick: onClose, disabled: busy}}
            primary={{
              label: busy ? 'Saving…' : 'Save backup',
              onClick: handleSubmit,
              disabled: !walletId || !password || busy,
            }}
          />
        </div>
      )}
    </Modal>
  )
}
