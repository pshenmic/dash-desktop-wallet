import { CoinControlSort } from '../enums/CoinControl'
import { SourceKind } from '../enums/SourceKind'
import { TransferOperation } from '../enums/TransferOperation'
import type { CoinControlFixedSourceCopy, CoinControlInputLabel, CoinControlSelection } from '../types/CoinControl'
import type { SegmentOption } from '../types/SegmentedControl'

export const AUTOMATIC_COIN_CONTROL: CoinControlSelection = { kind: 'automatic' }

export const COIN_CONTROL_INVALID_MESSAGE = 'Selected funds are no longer available. Review your coin control selection before continuing.'

export const COIN_CONTROL_LABELS = {
  filterDust: 'Filter Dust',
  paysFee: 'Pays fee',
  feePayerGroup: 'Fee-paying input',
  sort: 'Sort inputs',
  lockUtxo: 'Lock UTXO',
  unlockUtxo: 'Unlock UTXO',
}

export const COIN_CONTROL_DEFAULT_SORT = CoinControlSort.LargestFirst

export const COIN_CONTROL_SORT_OPTIONS: SegmentOption<CoinControlSort>[] = [
  {value: CoinControlSort.LargestFirst, label: 'Largest first'},
  {value: CoinControlSort.SmallestFirst, label: 'Smallest first'},
  {value: CoinControlSort.Newest, label: 'Newest first'},
  {value: CoinControlSort.Oldest, label: 'Oldest first'},
]

export const COIN_CONTROL_AMOUNT_SORTS: CoinControlSort[] = [CoinControlSort.LargestFirst, CoinControlSort.SmallestFirst]

export const FEE_PAYER_KEY_STEPS: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

export const FIXED_SOURCE_COPY: Partial<Record<TransferOperation, CoinControlFixedSourceCopy>> = {
  [TransferOperation.Shield]: {
    title: 'Platform source',
    description: 'Shielding draws on your Platform addresses automatically, or only on the address picked in the From field.',
  },
  [TransferOperation.IdentityCreateFromShielded]: {
    title: 'Automatic shielded selection',
    description: 'Manual note selection is not available for identity creation from the shielded pool.',
  },
}

export const FIXED_IDENTITY_SOURCE_COPY: CoinControlFixedSourceCopy = {
  title: 'Selected identity',
  description: 'Identity operations spend the selected identity balance. Change it in the From field.',
}

export const INPUT_ITEM_LABELS: Record<SourceKind, CoinControlInputLabel> = {
  [SourceKind.Core]: {singular: 'UTXO', plural: 'UTXOs'},
  [SourceKind.PlatformAddress]: {singular: 'input', plural: 'inputs'},
  [SourceKind.Identity]: {singular: 'input', plural: 'inputs'},
  [SourceKind.Shielded]: {singular: 'note', plural: 'notes'},
}
