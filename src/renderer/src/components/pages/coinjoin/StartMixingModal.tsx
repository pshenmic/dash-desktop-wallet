import { useEffect, useState } from 'react'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import { COINJOIN_COPY } from '@renderer/constants/coinjoin'
import { ModalSize } from '@renderer/enums/ModalSize'
import { getErrorMessage } from '@renderer/utils/error'

interface Props {
  open: boolean
  onClose: () => void
  onSubmit: (password: string) => Promise<void>
}

export default function StartMixingModal({ open, onClose, onSubmit }: Props): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setPassword('')
    setError(null)
    setSubmitting(false)
  }, [open])

  const submit = async (): Promise<void> => {
    if (!password || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit(password)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!submitting) onClose() }}
      title={COINJOIN_COPY.startModalTitle}
      description={COINJOIN_COPY.startModalDescription}
      size={ModalSize.Sm}
      dismissible={!submitting}
    >
      <div className="mt-4">
        <PasswordField
          id="coinjoin-start-password"
          value={password}
          onChange={value => { setError(null); setPassword(value) }}
          onSubmit={submit}
          error={error}
          disabled={submitting}
        />
        <ModalActions
          secondary={{ label: 'Cancel', onClick: onClose, disabled: submitting }}
          primary={{
            label: submitting ? 'Starting…' : COINJOIN_COPY.startMixing,
            onClick: () => { void submit() },
            disabled: !password || submitting,
          }}
        />
      </div>
    </Modal>
  )
}
