export interface PinPadProps {
  length?: number
  disabled?: boolean
  error?: string | null
  attemptsUntilLockout?: number | null
  waitSecs?: number | null
  resetSignal?: number
  onComplete: (pin: string) => void | boolean | Promise<void | boolean>
}

export type QuickPinModalMode = 'setup' | 'change' | 'unlock'

export interface QuickPinModalProps {
  open: boolean
  mode: QuickPinModalMode
  walletId: string | null
  attemptsUntilLockout?: number | null
  lockedUntilMs?: number | null
  onClose: () => void
  onSuccess: () => void | Promise<void>
}
