import {useEffect, useState} from 'react'
import {API} from '@renderer/api'
import type {CoreExportFormat, CoreExportResultDto} from '@renderer/api/types'
import {
  Button,
  CheckIcon,
  DocumentIcon,
  KeyIcon,
  ProtectedMessageIcon,
  SuccessIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import PasswordField from '@renderer/components/ui/PasswordField'
import {BACKUPS_COPY, CORE_EXPORT_FORMATS} from '@renderer/constants/backups'
import {SURFACE_SECTION} from '@renderer/constants/surfaces'
import {AlertTone} from '@renderer/enums/AlertTone'
import {ModalSize} from '@renderer/enums/ModalSize'
import type {ExportCoreModalProps} from '@renderer/types/Backups'
import {getErrorMessage} from '@renderer/utils/error'

export default function ExportCoreModal({
  open,
  walletId,
  onClose,
}: ExportCoreModalProps): React.JSX.Element {
  const [format, setFormat] = useState<CoreExportFormat>('dumpWallet')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CoreExportResultDto | null>(null)

  useEffect(() => {
    if (open) {
      setFormat('dumpWallet')
      setPassword('')
      setBusy(false)
      setError(null)
      setResult(null)
    }
  }, [open])

  const handleExport = async (): Promise<void> => {
    if (!walletId || !password || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await API.exportDashCoreWallet(walletId, format, password)
      if (!saved) {
        setBusy(false)
        return
      }
      setResult(saved)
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
      title="Export for Dash Core"
      size={ModalSize.Md}
      dismissible={!busy}
    >
      {result ? (
        <div className="mt-4 flex flex-col gap-4">
          <Alert
            tone={AlertTone.Success}
            icon={<SuccessIcon size={16} color="currentColor" />}
            title="Export saved"
            description={`${result.keyCount} keys exported`}
          />
          <div className={`${SURFACE_SECTION} flex flex-col gap-1`}>
            <Text size={12} weight="medium" color="brand" opacity={50}>File</Text>
            <Text size={12} weight="medium" color="default" className="font-mono break-all">
              {result.path}
            </Text>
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
          <div className="grid grid-cols-1 gap-2.5" role="radiogroup" aria-label="Export format">
            {CORE_EXPORT_FORMATS.map((option) => {
              const selected = format === option.value
              const Icon = option.value === 'dumpWallet' ? DocumentIcon : KeyIcon
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={busy}
                  onClick={() => setFormat(option.value)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected ? BACKUPS_COPY.tileSelectedClass : BACKUPS_COPY.tileIdleClass
                  }`}
                >
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      selected ? BACKUPS_COPY.tileIconSelectedClass : BACKUPS_COPY.tileIconIdleClass
                    }`}
                  >
                    <Icon size={18} color="currentColor" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Text as="span" size={14} weight="medium" color="default" className="leading-snug">
                      {option.title}
                    </Text>
                    <Text as="span" size={12} weight="normal" color="brand" opacity={50} className="leading-snug">
                      {option.subtitle}
                    </Text>
                  </div>
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      selected ? BACKUPS_COPY.checkSelectedClass : BACKUPS_COPY.checkIdleClass
                    }`}
                  >
                    {selected && <CheckIcon size={11} color="currentColor" />}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="h-px bg-dash-primary-dark-blue/10 dark:bg-white/12" />

          <Alert
            tone={AlertTone.Warning}
            icon={<ProtectedMessageIcon size={16} color="currentColor" />}
            title={BACKUPS_COPY.exportCaution}
          />

          <PasswordField
            id="export-core-password"
            value={password}
            onChange={(value) => {
              setError(null)
              setPassword(value)
            }}
            onSubmit={handleExport}
            error={error}
            disabled={busy}
          />

          <Button
            type="button"
            variant="solid"
            colorScheme="primary"
            size="sm"
            disabled={!walletId || !password || busy}
            onClick={() => { void handleExport() }}
            className="w-full rounded-[.9375rem]"
          >
            {busy ? 'Exporting…' : 'Export file'}
          </Button>
        </div>
      )}
    </Modal>
  )
}
