import type { Bip70FailureReason, ParsedPaymentUri, PaymentUriRejectionReason } from '@renderer/api/types'
import type { SendRecipientDraft } from './SendDraft'

export type QrScanTab = 'image' | 'screen' | 'camera'

export interface QrScanModalProps {
  open: boolean
  onClose: () => void
  onResult: (text: string) => void
  initialTab?: QrScanTab
}

export interface Bip70PaymentSheetProps {
  open: boolean
  walletId: string | null
  uri: string | null
  onClose: () => void
  onFallbackAddress?: (fallback: ParsedPaymentUri) => void
  onPaid?: () => void
}

export interface OpenUriModalProps {
  open: boolean
  onClose: () => void
  onOpenUri: (uri: string) => void
}

export interface DuplicateRecipientsModalProps {
  open: boolean
  duplicates: string[]
  onConfirm: () => void
  onClose: () => void
}

export interface UriBannerData {
  label: string | null
  message: string | null
  memo: string | null
  user: string | null
}

export interface ScreenSelectionRect {
  x: number
  y: number
  width: number
  height: number
}

export interface UriErrorCopy {
  rejection: Record<PaymentUriRejectionReason, string>
  bip70: Record<Bip70FailureReason, string>
}

export interface PendingUriLocationState {
  paymentUri?: string
}

export interface RecipientDuplicateSummary {
  duplicates: string[]
  hasDuplicates: boolean
}

export type RecipientDraftList = SendRecipientDraft[]
