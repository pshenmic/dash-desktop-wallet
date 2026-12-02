import { TransactionType } from 'dash-core-sdk'
import type { SigningKeyDto } from '@renderer/api/types'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import type { DecodedOutputScriptKind, TransferPageMode } from '@renderer/types/SignTransaction'

export const TRANSFER_MODE_PARAM = 'mode'

export const TRANSFER_PAGE_MODE_LABEL = 'Transfer mode'

export const TRANSFER_PAGE_MODE_OPTIONS: SegmentOption<TransferPageMode>[] = [
  { value: 'send', label: 'Send' },
  { value: 'sign', label: 'Sign' },
]

export const MIN_RAW_TX_HEX_LENGTH = 20

export const TRANSACTION_TYPE_LABELS: Readonly<Record<number, string>> = {
  [TransactionType.TRANSACTION_NORMAL]: 'Standard',
  [TransactionType.TRANSACTION_PROVIDER_REGISTER]: 'ProRegTx',
  [TransactionType.TRANSACTION_PROVIDER_UPDATE_SERVICE]: 'ProUpServTx',
  [TransactionType.TRANSACTION_PROVIDER_UPDATE_REGISTRAR]: 'ProUpRegTx',
  [TransactionType.TRANSACTION_PROVIDER_UPDATE_REVOKE]: 'ProUpRevTx',
  [TransactionType.TRANSACTION_COINBASE]: 'Coinbase',
  [TransactionType.TRANSACTION_QUORUM_COMMITMENT]: 'QuorumCommitment',
  [TransactionType.TRANSACTION_MASTERNODE_HARD_FORK_SIGNAL]: 'MnHfTx',
  [TransactionType.TRANSACTION_ASSET_LOCK]: 'AssetLock',
  [TransactionType.TRANSACTION_ASSET_UNLOCK]: 'AssetUnlock',
  [TransactionType.TRANSACTION_PROVIDER_DISSOLVE]: 'ProDisTx',
  [TransactionType.TRANSACTION_PROVIDER_UPDATE_SHARE]: 'ProUpShareTx',
  [TransactionType.TRANSACTION_PROVIDER_UPDATE_SHARED_REGISTRAR]: 'ProUpSharedRegTx',
}

export const SIGNING_KEY_ROLE_LABELS: Readonly<Record<SigningKeyDto['role'], string>> = {
  wallet: 'Wallet',
  owner: 'Owner',
  voting: 'Voting',
  collateral: 'Collateral',
}

export const OUTPUT_SCRIPT_LABELS: Readonly<Record<DecodedOutputScriptKind, string>> = {
  p2pkh: 'P2PKH',
  p2sh: 'P2SH',
  sharedCollateral: 'Shared collateral',
  opReturn: 'OP_RETURN',
  other: 'Script',
}

export const SIGN_TRANSACTION_COPY = {
  rawHexSectionTitle: 'Raw transaction',
  rawHexPlaceholder: 'Paste a raw Dash Core transaction hex (with or without 0x prefix)…',
  rawHexHint: 'Paste any standard or special Dash Core transaction hex to inspect outputs and sign inputs with keys from this wallet.',
  pasteButton: 'Paste',
  clearButton: 'Clear',
  resetButton: 'Reset',
  invalidHexError: 'Enter a valid even-length hexadecimal transaction payload.',
  invalidTransactionError: 'Could not decode raw Dash Core transaction from this hex.',
  noInputsSelectedError: 'Select a signing key for at least one input before signing.',
  transactionDetailsTitle: 'Transaction details',
  txidLabel: 'TxID',
  copyTxidLabel: 'Copy transaction ID',
  typeLabel: 'Type',
  versionLabel: 'Version',
  inputsCountLabel: 'Inputs',
  outputsCountLabel: 'Outputs',
  selectedToSignLabel: 'Selected to sign',
  selectedToSignTemplate: '{selected} of {total}',
  outputsTitle: 'Outputs',
  noOutputs: 'No outputs in this transaction.',
  sharedCollateralFallback: 'Shared masternode collateral script',
  opReturnFallback: 'Null data (OP_RETURN)',
  otherScriptFallback: 'Non-standard script output',
  inputsTitle: 'Inputs',
  noInputs: 'This transaction has no inputs to sign.',
  signedBadge: 'Signed',
  unsignedBadge: 'Unsigned',
  lockedUtxoBadge: 'Locked',
  importedBadge: 'Imported',
  outpointLabel: 'Prevout',
  utxoAddressLabel: 'UTXO address',
  signedByLabel: 'Signed by',
  signingKeyLabel: 'Signing key',
  skipOptionLabel: 'Skip (do not sign)',
  searchKeysPlaceholder: 'Search by address, label, or role…',
  searchKeysAriaLabel: 'Search signing keys',
  noMatchingKeys: 'No signing keys match your search.',
  noKeysAvailable: 'No signing keys available in this wallet.',
  loadingWalletKeys: 'Loading wallet signing keys…',
  keysLoadErrorPrefix: 'Could not load signing keys',
  retryButton: 'Retry',
  authorizeTitle: 'Authorize with wallet password',
  signButtonTemplate: 'Sign {count} {unit}',
  signButtonIdle: 'Sign inputs',
  signingButton: 'Signing…',
  selectInputHint: 'Choose a signing key for at least one input to enable signing.',
  signedHeadlineAll: 'Transaction signed',
  signedHeadlinePartial: 'Transaction partially signed',
  signedInputsLabel: 'Signed inputs',
  completenessLabel: 'Signature status',
  allInputsSigned: 'All inputs signed',
  partialInputsSignedTemplate: 'Partially signed — {signed} of {total} inputs signed',
  signedHexLabel: 'Signed transaction hex',
  copySignedHex: 'Copy signed hex',
  copiedSignedHex: 'Copied!',
  continueSigning: 'Continue signing',
} as const
