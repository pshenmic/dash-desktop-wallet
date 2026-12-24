import { useEffect, useRef, useState } from 'react'
import { API } from '@renderer/api'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import PinPad from '@renderer/components/ui/PinPad'
import { SECURITY_COPY } from '@renderer/constants/security'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { QuickPinModalProps } from '@renderer/types/Security'

type Step = 'password' | 'enter' | 'confirm' | 'unlock'

export default function QuickPinModal({
  open,
  mode,
  walletId,
  attemptsUntilLockout = null,
  lockedUntilMs = null,
  onClose,
  onSuccess,
}: QuickPinModalProps): React.JSX.Element {
  const [step, setStep] = useState<Step>(mode === 'unlock' ? 'unlock' : 'password')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resetSignal, setResetSignal] = useState(0)
  const [localAttemptsLeft, setLocalAttemptsLeft] = useState<number | null>(attemptsUntilLockout)
  const [localLockedUntil, setLocalLockedUntil] = useState<number | null>(lockedUntilMs)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const verifiedPasswordRef = useRef('')
  const firstPinRef = useRef('')

  useEffect(() => {
    if (!open) {
      verifiedPasswordRef.current = ''
      firstPinRef.current = ''
      return
    }
    setStep(mode === 'unlock' ? 'unlock' : 'password')
    setPassword('')
    setError(null)
    setLoading(false)
    setResetSignal((n) => n + 1)
    setLocalAttemptsLeft(attemptsUntilLockout)
    setLocalLockedUntil(lockedUntilMs)
    setNowMs(Date.now())
  }, [open, mode, attemptsUntilLockout, lockedUntilMs])

  useEffect(() => {
    if (!open || localLockedUntil == null || localLockedUntil <= Date.now()) return
    const timer = window.setInterval(() => {
      const nextNow = Date.now()
      setNowMs(nextNow)
      if (nextNow >= localLockedUntil) {
        setLocalLockedUntil(null)
        setError(null)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [open, localLockedUntil])

  const waitSecs = localLockedUntil != null && localLockedUntil > nowMs
    ? Math.ceil((localLockedUntil - nowMs) / 1000)
    : null

  const title = mode === 'unlock'
    ? SECURITY_COPY.pinModalUnlockTitle
    : mode === 'change'
      ? SECURITY_COPY.pinModalChangeTitle
      : SECURITY_COPY.pinModalSetupTitle

  const description = step === 'password'
    ? SECURITY_COPY.pinModalVerifyPasswordStep
    : step === 'enter'
      ? SECURITY_COPY.pinModalEnterNewStep
      : step === 'confirm'
        ? SECURITY_COPY.pinModalConfirmNewStep
        : SECURITY_COPY.pinModalUnlockStep

  const handleClose = (): void => {
    if (loading) return
    verifiedPasswordRef.current = ''
    firstPinRef.current = ''
    setPassword('')
    onClose()
  }

  const handleVerifyPassword = async (): Promise<void> => {
    if (!walletId || !password || loading) return
    setLoading(true)
    setError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        setError('Invalid master password.')
        setLoading(false)
        return
      }
      verifiedPasswordRef.current = password
      setPassword('')
      setStep('enter')
      setResetSignal((n) => n + 1)
    } catch {
      setError('Could not verify your master password. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handlePinComplete = async (pin: string): Promise<boolean> => {
    if (!walletId) return false
    setError(null)

    if (step === 'enter') {
      firstPinRef.current = pin
      setStep('confirm')
      setResetSignal((n) => n + 1)
      return true
    }

    if (step === 'confirm') {
      if (pin !== firstPinRef.current) {
        firstPinRef.current = ''
        setError(SECURITY_COPY.pinMismatchError)
        setStep('enter')
        setResetSignal((n) => n + 1)
        return false
      }
      const verifiedPassword = verifiedPasswordRef.current
      verifiedPasswordRef.current = ''
      firstPinRef.current = ''
      setLoading(true)
      try {
        const result = await API.enrollQuickUnlock({
          walletId,
          password: verifiedPassword,
          mode: 'pin',
          pin,
        })
        if (!result.ok) {
          setError(result.error ?? 'Could not save PIN.')
          setStep('password')
          return false
        }
        await onSuccess()
        onClose()
        return true
      } catch {
        setError('Could not save PIN. Please try again.')
        setStep('password')
        return false
      } finally {
        setLoading(false)
      }
    }

    setLoading(true)
    try {
      const result = await API.unlockWithQuickAuth({ walletId, mode: 'pin', pin })
      if (result.ok) {
        setLocalAttemptsLeft(null)
        setLocalLockedUntil(null)
        await onSuccess()
        onClose()
        return true
      }
      setLocalAttemptsLeft(result.attemptsUntilLockout ?? null)
      setLocalLockedUntil(result.lockedUntilMs ?? null)
      setNowMs(Date.now())
      setError(result.error ?? 'Wrong PIN.')
      if (result.wiped) {
        await onSuccess()
      }
      return false
    } catch {
      setError('Could not verify PIN. Please try again.')
      return false
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      description={description}
      size={ModalSize.Sm}
      dismissible={!loading}
    >
      {step === 'password' ? (
        <div className="mt-4">
          <PasswordField
            id="quick-pin-master-password"
            value={password}
            onChange={(value) => {
              setError(null)
              setPassword(value)
            }}
            onSubmit={handleVerifyPassword}
            error={error}
            disabled={loading}
          />
          <ModalActions
            secondary={{ label: 'Cancel', onClick: handleClose, disabled: loading }}
            primary={{
              label: loading ? 'Verifying…' : 'Continue',
              onClick: () => { void handleVerifyPassword() },
              disabled: !password || loading,
            }}
          />
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-4">
          <PinPad
            disabled={loading || !walletId}
            error={error}
            attemptsUntilLockout={step === 'unlock' ? localAttemptsLeft : null}
            waitSecs={step === 'unlock' ? waitSecs : null}
            resetSignal={resetSignal}
            onComplete={handlePinComplete}
          />
          <div className="flex items-center justify-center">
            <button
              type="button"
              disabled={loading}
              onClick={handleClose}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-dash-primary-dark-blue/65 transition-colors hover:bg-dash-primary-dark-blue/5 hover:text-dash-primary-dark-blue disabled:opacity-40 dark:text-white/65 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Text size={12} weight="medium" color="brand" opacity={70}>
                {mode === 'unlock' ? 'Use master password instead' : 'Cancel'}
              </Text>
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
