import type { Network, PlatformAddressDto, ShieldedNoteInfo, WalletAddressDto } from '../api/types'
import type { DestinationKind } from '../enums/DestinationKind'
import type { TransferOperation } from '../enums/TransferOperation'
import type { SendRecipientDraft } from './SendDraft'
import type { TransferPageType } from '../constants'
import type { ReactNode } from 'react'
import type { DropdownFieldOption, DropdownTextSize } from './DropdownField'
import type { ReceiveRequestDto } from './ReceiveRequest'
import type { IdentityApiDto } from '../hooks/useIdentities'

export interface OwnRecipientInventory {
  receiving: WalletAddressDto[]
  change: WalletAddressDto[]
  platformAddresses: PlatformAddressDto[]
  shieldedAddresses: string[]
  shieldedNotes: ShieldedNoteInfo[] | null
  identities: IdentityApiDto[]
  labelsByAddress?: ReadonlyMap<string, string>
  receiveRequests?: ReadonlyArray<Pick<ReceiveRequestDto, 'address' | 'label' | 'kind'>>
}

export type RecipientInputAppearance = 'default' | 'subtle'

export interface RecipientFieldStyle {
  field: string
  textSize: DropdownTextSize
  bookIconSize: number
}

export interface RecipientInputProps {
  value: string
  valueBadge?: string
  hideValueBadge?: boolean
  onChange: (value: string) => void
  data: TransferPageType['recipient']
  destination?: DestinationKind
  compact?: boolean
  appearance?: RecipientInputAppearance
  ariaLabel?: string
  validate?: (value: string) => boolean
  invalid?: boolean
  valueAvatar?: boolean
  ownOptions?: DropdownFieldOption[]
  ownOptionsHeading?: string
  ownOptionsLoading?: boolean
  ownOptionsError?: string | null
  onRetryOwnOptions?: () => void
  hideAddressBook?: boolean
  onUriPaste?: (uri: string) => void
  onScanQr?: () => void
}

export interface SendRecipientError {
  address: string | null
  amount: string | null
}

export interface SendRecipientValidation {
  recipients: SendRecipientDraft[]
  operation: TransferOperation | null
  destination: DestinationKind
  network: Network | null
  fundingAddresses: string[]
  feeRecipientId: string | null
  feeCredits: bigint | null
  fiatHint?: ((duffs: bigint) => string) | null
}

export interface SendRecipientsEditorProps {
  headerAction?: ReactNode
  beforeRecipients?: ReactNode
  recipients: SendRecipientDraft[]
  errors: SendRecipientError[]
  limit: number
  destination: DestinationKind
  budgetDuffs: bigint | null
  feeRecipientId: string | null
  feeCredits: bigint | null
  budgetIsEstimate: boolean
  amountDenominations?: readonly bigint[]
  ownOptions?: DropdownFieldOption[]
  ownOptionsLoading?: boolean
  ownOptionsError?: string | null
  onRetryOwnOptions?: () => void
  addressLabels?: ReadonlyMap<string, string>
  fiatHint?: ((duffs: bigint) => string) | null
  onChange: (recipients: SendRecipientDraft[]) => void
}
