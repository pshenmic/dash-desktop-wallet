import type { ReactNode } from 'react'

export interface WizardStep {
  label: string
  content: ReactNode
  canAdvance?: boolean
}

export type TransferWizardVariant = 'default' | 'panel'

export interface TransferWizardProps {
  steps: WizardStep[]
  onSubmit: () => void
  submitLabel?: string
  submitDisabled?: boolean
  submitBusy?: boolean
  currentStep?: number
  allowStepClick?: boolean
  footerNotice?: ReactNode
  fullWidth?: boolean
  variant?: TransferWizardVariant
  onStepChange?: (index: number) => void
}
