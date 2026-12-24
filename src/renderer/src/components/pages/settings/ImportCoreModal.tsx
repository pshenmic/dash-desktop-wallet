import {useEffect, useState} from 'react'
import {API} from '@renderer/api'
import type {BackupFileInspectionDto, CoreImportResultDto} from '@renderer/api/types'
import {Button, ErrorIcon, HighlightedIdentifier, Input, SuccessIcon, Text} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import {BACKUP_KIND_LABELS} from '@renderer/constants/backups'
import {SETTINGS_INLINE_INPUT} from '@renderer/constants/settingsControls'
import {SURFACE_SECTION} from '@renderer/constants/surfaces'
import {AlertTone} from '@renderer/enums/AlertTone'
import {ModalSize} from '@renderer/enums/ModalSize'
import type {ImportCoreModalProps} from '@renderer/types/Backups'
import {getErrorMessage} from '@renderer/utils/error'

const SUPPORTED_IMPORT_KINDS = new Set(['walletDatBdb', 'walletDatSqlite', 'dumpWallet', 'importDescriptorsJson'])

export default function ImportCoreModal({
  open,
  network,
  onClose,
  onImported,
}: ImportCoreModalProps): React.JSX.Element {
  const [inspection, setInspection] = useState<BackupFileInspectionDto | null>(null)
  const [picking, setPicking] = useState(false)
  const [filePassphrase, setFilePassphrase] = useState('')
  const [walletPassword, setWalletPassword] = useState('')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CoreImportResultDto | null>(null)

  useEffect(() => {
    if (open) {
      setInspection(null)
      setPicking(false)
      setFilePassphrase('')
      setWalletPassword('')
      setLabel('')
      setBusy(false)
      setError(null)
      setResult(null)
    }
  }, [open])

  const handleChooseFile = async (): Promise<void> => {
    if (picking || busy) return
    setPicking(true)
    setError(null)
    try {
      const info = await API.inspectWalletFile()
      if (info) {
        setInspection(info)
        setFilePassphrase('')
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPicking(false)
    }
  }

  const supported = inspection != null && SUPPORTED_IMPORT_KINDS.has(inspection.kind)
  const needsFilePassphrase = inspection != null && (inspection.kind === 'walletDatBdb' || inspection.kind === 'walletDatSqlite') && inspection.encrypted === true
  const networkMismatch = inspection?.network != null && network != null && inspection.network !== network
  const canImport = supported && !networkMismatch && !inspection?.error && walletPassword.length > 0 && (!needsFilePassphrase || filePassphrase.length > 0)

  const handleImport = async (): Promise<void> => {
    if (!inspection || !network || !canImport || busy) return
    setBusy(true)
    setError(null)
    try {
      const imported = await API.importDashCoreWallet(inspection.path, network, walletPassword, {
        label: label.trim() || null,
        filePassphrase: needsFilePassphrase ? filePassphrase : null,
      })
      setResult(imported)
      onImported(imported.walletId)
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
      title="Import Dash Core wallet"
      size={ModalSize.Md}
      dismissible={!busy && !picking}
    >
      {result ? (
        <div className="mt-4 flex flex-col gap-4">
          <Alert
            tone={AlertTone.Success}
            icon={<SuccessIcon size={16} color="currentColor" />}
            title="Wallet imported"
            description={`${result.labelsImported} labels restored`}
          />
          <div className={`${SURFACE_SECTION} flex flex-col gap-2`}>
            <Text size={12} weight="medium" color="brand" opacity={50}>Wallet ID</Text>
            <HighlightedIdentifier className="text-xs font-medium break-all">
              {result.walletId}
            </HighlightedIdentifier>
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
          <div className={`${SURFACE_SECTION} flex flex-col gap-3`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Text size={12} weight="medium" color="brand" opacity={50}>Source file</Text>
                <Text size={12} weight="medium" color="default" className="font-mono break-all">
                  {inspection ? inspection.path : 'wallet.dat, dumpwallet, or descriptors JSON'}
                </Text>
              </div>
              <Button
                type="button"
                variant="solid"
                colorScheme="primary-light"
                size="compact"
                disabled={picking || busy}
                onClick={() => { void handleChooseFile() }}
              >
                {picking ? 'Opening…' : inspection ? 'Change' : 'Choose file'}
              </Button>
            </div>
            {inspection && (
              <>
                <div className="h-px bg-dash-primary-dark-blue/8 dark:bg-white/10" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-dash-brand/12 px-2.5 py-0.5 text-xs font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint">
                    {BACKUP_KIND_LABELS[inspection.kind]}
                  </span>
                  {inspection.network && (
                    <span className="rounded-full bg-dash-primary-dark-blue/6 px-2.5 py-0.5 text-xs font-semibold capitalize dash-text-default dark:bg-white/8">
                      {inspection.network}
                    </span>
                  )}
                  {inspection.encrypted === true && (
                    <span className="rounded-full bg-dash-orange/15 px-2.5 py-0.5 text-xs font-semibold text-dash-orange">
                      Encrypted
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {inspection && !supported && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title="Unsupported file format"
            />
          )}
          {networkMismatch && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={`Wrong network (${inspection?.network})`}
            />
          )}
          {inspection?.error && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={inspection.error}
            />
          )}

          {supported && !networkMismatch && !inspection?.error && (
            <div className="flex flex-col gap-3">
              {needsFilePassphrase && (
                <PasswordField
                  id="import-core-file-passphrase"
                  label="wallet.dat passphrase"
                  value={filePassphrase}
                  onChange={(value) => {
                    setError(null)
                    setFilePassphrase(value)
                  }}
                  onSubmit={() => { if (canImport) void handleImport() }}
                  disabled={busy}
                />
              )}
              <div className="flex flex-col gap-1.5">
                <Text size={12} weight="medium" color="brand" opacity={50}>Wallet name (optional)</Text>
                <Input
                  id="import-core-label"
                  type="text"
                  placeholder="Dash Core wallet"
                  value={label}
                  variant="filled"
                  colorScheme="light"
                  disabled={busy}
                  onChange={(e) => setLabel(e.target.value)}
                  className={SETTINGS_INLINE_INPUT}
                />
              </div>
              <PasswordField
                id="import-core-wallet-password"
                label="New wallet password"
                value={walletPassword}
                onChange={(value) => {
                  setError(null)
                  setWalletPassword(value)
                }}
                onSubmit={handleImport}
                error={error}
                disabled={busy}
              />
            </div>
          )}

          {error && !(supported && !networkMismatch && !inspection?.error) && (
            <Alert
              tone={AlertTone.Error}
              icon={<ErrorIcon size={16} color="currentColor" />}
              title={error}
            />
          )}

          <ModalActions
            secondary={{label: 'Cancel', onClick: onClose, disabled: busy || picking}}
            primary={{
              label: busy ? 'Importing…' : 'Import wallet',
              onClick: handleImport,
              disabled: !canImport || busy,
            }}
          />
        </div>
      )}
    </Modal>
  )
}
