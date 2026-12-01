import type { TransferPageType } from '@renderer/constants'
import { SharedRegistrationStage } from '@renderer/enums/Masternodes'
import type { SegmentOption } from '@renderer/types/SegmentedControl'
import type {
  PoolAddressAllocationMode,
  PoolRoleSlot,
  SharedCoinSelectionMode,
  SharedCreateFundMode,
  SharedFundingMode,
  SharedWizardStepMeta,
} from '@renderer/types/SharedRegistration'

export const SHARED_TAB_COPY = {
  searchPlaceholder: 'ProTxHash, service or share owner address',
  searchLabel: 'Search shared masternodes',
  segmentsLabel: 'Shared node filter',
  emptyTitle: 'No shared masternodes discovered',
  emptyDescription: 'Shared masternodes where this wallet holds a share owner, voting, or operator key appear here.',
  rpcEmptyDescription: 'Shared masternodes where this wallet holds a share owner, voting, or operator key appear here once indexed. Switch to P2P mode to discover unindexed shared nodes immediately.',
  rpcPendingHintTitle: 'Using RPC mode for shared discovery',
  rpcPendingHintDescription: 'Once the coordinator’s transaction confirms, switch to P2P if the node does not appear right away.',
  addSharedButton: 'Add shared node',
  participateButton: 'Participate in registration',
  noMatch: 'No shared nodes match',
  clearSearch: 'Clear search',
  segmentEmpty: 'No shared masternodes match this filter',
  pendingSectionTitle: 'Pending shared registrations',
} as const

export const ADD_SHARED_MODAL_COPY = {
  title: 'Add shared masternode',
  description: 'Prepare wallet coins and addresses, sign a coordinator’s ProRegTx, or import existing shared masternode keys.',
  participateTitle: 'Prepare & join pool',
  participateDescription: 'Select or fund a collateral UTXO and prepare clean wallet addresses for the pool form.',
  signTitle: 'Sign ProRegTx',
  signDescription: 'Already submitted your pool form? Paste the coordinator’s ProRegTx hex to sign consent or funding.',
  importTitle: 'Import keys',
  importDescription: 'Paste share Owner, Voting (WIF) or Operator (BLS) private keys to discover and sign for shared nodes.',
} as const

export const SHARED_WIZARD_STEPS: readonly SharedWizardStepMeta[] = [
  { id: 'prepare', label: 'Prepare Wallet' },
  { id: 'addresses', label: 'Addresses & Keys' },
  { id: 'consent', label: 'Sign Consent' },
  { id: 'funding', label: 'Sign Funding' },
] as const

export const SHARED_STAGE_OPTIONS: SegmentOption<SharedRegistrationStage>[] = [
  { value: SharedRegistrationStage.Consent, label: 'Step 1 · Sign consent' },
  { value: SharedRegistrationStage.Funding, label: 'Step 2 · Sign funding' },
]

export const SHARED_FUNDING_MODE_OPTIONS: SegmentOption<SharedFundingMode>[] = [
  { value: 'existing', label: 'Select wallet UTXO' },
  { value: 'create', label: 'Create / fund UTXO' },
]

export const SHARED_CREATE_MODE_OPTIONS: SegmentOption<SharedCreateFundMode>[] = [
  { value: 'external', label: 'Deposit externally' },
  { value: 'consolidate', label: 'Consolidate wallet coins' },
]

export const SHARED_COIN_MODE_OPTIONS: SegmentOption<SharedCoinSelectionMode>[] = [
  { value: 'auto', label: 'Auto-select' },
  { value: 'manual', label: 'Manual' },
]

export const POOL_PREP_MODE_OPTIONS: SegmentOption<PoolAddressAllocationMode>[] = [
  { value: 'separate', label: 'Separate addresses' },
  { value: 'single', label: 'Single address' },
]

export const POOL_PREP_ROLE_ORDER: readonly PoolRoleSlot[] = ['funding', 'owner', 'reward', 'refund']

export const POOL_PREP_ROLE_META: Record<PoolRoleSlot, { title: string; label: string; description: string }> = {
  funding: {
    title: 'Funding / UTXO address',
    label: 'Pool · Funding',
    description: 'Holds the confirmed unlocked UTXO you spend into the shared collateral output.',
  },
  owner: {
    title: 'Share owner address (ownerKeyAddr)',
    label: 'Pool · Owner',
    description: 'Clean wallet address used in Step 3 to sign share consent natively and track your stake after registration.',
  },
  reward: {
    title: 'Reward payout address (scriptReward)',
    label: 'Pool · Reward',
    description: 'Receives your ongoing share of masternode block rewards.',
  },
  refund: {
    title: 'Refund address (scriptRefund)',
    label: 'Pool · Refund',
    description: 'Receives your collateral share back if the shared masternode dissolves.',
  },
}

export const SHARED_OWNER_RECIPIENT_COPY: TransferPageType['recipient'] = {
  label: 'Custom share owner address',
  placeholder: 'Enter Address…',
  addressBook: 'Address Book',
  addressManagement: 'Address Management',
  noResults: 'No addresses found',
}

export const SHARED_REWARD_RECIPIENT_COPY: TransferPageType['recipient'] = {
  label: 'Custom reward address',
  placeholder: 'Enter Address…',
  addressBook: 'Address Book',
  addressManagement: 'Address Management',
  noResults: 'No addresses found',
}

export const SHARED_REFUND_RECIPIENT_COPY: TransferPageType['recipient'] = {
  label: 'Custom refund address',
  placeholder: 'Enter Address…',
  addressBook: 'Address Book',
  addressManagement: 'Address Management',
  noResults: 'No addresses found',
}

export const SHARED_WIZARD_TOOLTIPS = {
  fundingStep: 'Pick an existing confirmed unlocked UTXO to contribute to the shared collateral, or fund a fresh UTXO inside your wallet without leaving the wizard.',
  destinationAddress: 'Unused receiving address in this wallet where your exact stake UTXO can be sent or consolidated.',
  coinsSelection: 'Choose which unlocked non-collateral coins fund your stake UTXO.',
  addressesStep: 'Copy clean wallet addresses for the pool registration form (Owner, Reward, Refund). Any Receive address you use here works automatically in Sign Consent.',
  ownerAddress: 'Signs your share consent digest (joinSigs) and identifies your share in the wallet once registered.',
  rewardAddress: 'Receives masternode block reward payouts proportional to your collateral share.',
  refundAddress: 'Receives your collateral share back when the shared masternode is dissolved or exited.',
  consentHex: 'Paste the prepared shared ProRegTx hex given by the pool coordinator before joinSigs are assembled.',
  fundingHex: 'Paste the combined shared ProRegTx hex (after the coordinator ran shared_combine with all joinSigs) to sign only your funding inputs.',
  authorizeConsent: 'Enter your wallet password to unlock local keys, link any wallet-owned share owner address, and sign consent.',
  authorizeFunding: 'Enter your wallet password to sign only the funding input(s) owned by this wallet.',
} as const

export const PENDING_SHARED_CARD_ACTION_BUTTON_CLASS = 'h-8! px-3.5! text-xs! font-semibold normal-case! inline-flex shrink-0 items-center gap-1.5 rounded-[.625rem]!'

export const PENDING_SHARED_CARD_DISMISS_CONFIRM_BUTTON_CLASS = 'h-7! px-2.5! text-xs! font-semibold normal-case! shrink-0 rounded-lg!'

export const PENDING_SHARED_CARD_CLOSE_BUTTON_CLASS = 'flex size-6 cursor-pointer items-center justify-center rounded-md dash-text-default opacity-50 transition-all hover:bg-dash-primary-dark-blue/[0.06] dark:hover:bg-white/[0.08] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-dash-brand dark:focus-visible:outline-dash-mint'

export const PENDING_SHARED_CARD_COPY = {
  consentSignedStatus: 'Consent signed',
  fundingSignedStatus: 'Funding signed',
  defaultRegularTitle: 'Regular Masternode',
  defaultEvoTitle: 'Evonode',
  awaitingFundingHint: 'Consent submitted to pool. Waiting for coordinator’s combined ProRegTx to sign funding.',
  awaitingBroadcastHint: 'Funding input(s) signed. Waiting for coordinator to broadcast and confirm on-chain.',
  consentHashLabel: 'Consent digest',
  serviceLabel: 'Service',
  unassignedService: 'Unassigned',
  yourStakeLabel: 'Your stake',
  payoutLabel: 'Payout',
  sharedPayoutValue: 'Distributed per share',
  sharesSummaryPrefix: 'Shares',
  signedInputsPrefix: 'Signed inputs: ',
  copySignatureButton: 'Copy signature',
  copiedSignatureButton: 'Copied',
  copySignedHexButton: 'Copy signed hex',
  updateFundingButton: 'Update funding',
  continueSigningButton: 'Continue signing',
  dismissButton: 'Dismiss',
  confirmDismissLabel: 'Remove',
  cancelDismissLabel: 'Cancel',
} as const

export const SHARED_WIZARD_COPY = {
  pageTitle: 'Participate in shared masternode',
  pageSubtitle: 'Prepare your funding coin and pool addresses, sign share consent, and sign your funding inputs step by step.',
  backLabel: 'Back to Shared',
  resetButton: 'Reset form',
  skipToSignAction: 'Already have ProRegTx? Skip to Sign →',
  fundingSectionTitle: 'Funding UTXO',
  fundingSelectDescription: 'Choose a confirmed unlocked coin in your wallet to paste its address or outpoint into the pool form, or switch to Create / fund UTXO to prepare an exact stake coin.',
  fundingCreateDescription: 'Receive external funds onto a fresh wallet address or consolidate existing coins into a single unlocked UTXO of your exact stake amount.',
  coinsSectionTitle: 'Wallet UTXOs',
  noWalletCoins: 'No non-collateral UTXOs found in this wallet yet. Switch to Create / fund UTXO to prepare a stake address or consolidate coins.',
  switchToCreateAction: 'Create / fund UTXO',
  switchToConsentAction: 'Switch to Sign Consent',
  switchToFundingAction: 'Continue to Sign Funding',
  pasteAction: 'Paste',
  clearAction: 'Clear',
  selectedUtxoLabel: 'Selected funding UTXO',
  noneSelectedValue: 'None selected',
  step1SelectCoinError: 'Select a confirmed unlocked UTXO or switch to Create / fund UTXO.',
  step1LockedCoinError: 'Unlock the selected UTXO above or pick another coin before continuing.',
  step1ConfirmingCoinError: 'Wait for 1 block confirmation on the selected UTXO before continuing.',
  step1CreateConsolidateError: 'Create the unlocked stake UTXO above, or switch to Deposit externally.',
  step1MissingDepositError: 'Wait for a valid receiving address before continuing.',
  step2MissingOwnerError: 'Provide or generate a valid share owner address before continuing.',
  step2MissingRewardError: 'Provide or generate a valid reward address before continuing.',
  step2MissingRefundError: 'Provide or generate a valid refund address before continuing.',
  step3MissingHexError: 'Paste the prepared ProRegTx hex from the coordinator to continue.',
  step3MustSignConsentError: 'Sign your share consent above before continuing to Sign Funding.',
  lockedWarningTitle: 'Selected UTXO is locked',
  lockedWarningDescription: 'Shared registration refuses locked coins. Unlock this coin to use it as a funding input.',
  unlockCoinAction: 'Unlock coin',
  unlockingCoin: 'Unlocking…',
  confirmingWarningTitle: 'UTXO is still confirming',
  confirmingWarningDescription: 'Wait for 1 block confirmation before the coordinator includes this outpoint in ProRegTx.',
  readyUtxoTitle: 'Funding UTXO ready for pool form',
  readyUtxoDescription: 'Copy the funding address or outpoint below into the shared pool registration form, then continue to Addresses & Keys.',
  fundingAddressField: 'Funding address',
  fundingOutpointField: 'Funding outpoint (txid:vout)',
  lockedBadge: 'Locked',
  confirmingBadge: 'Confirming',
  confirmedBadge: 'Confirmed',
  destinationAddressTitle: 'Receiving / target address',
  defaultStakeLabel: 'Shared pool stake',
  labelField: 'Wallet label',
  labelPlaceholder: 'e.g. Trustless Pool #1',
  saveLabelAction: 'Save label',
  savingLabel: 'Saving…',
  labelSaved: 'Saved',
  stakeAmountLabel: 'Exact stake UTXO amount (DASH)',
  stakeAmountPlaceholder: 'e.g. 100',
  externalDepositHint: 'Send your exact stake amount from an exchange or another wallet to the address above. You can already continue to Addresses & Keys while the deposit confirms.',
  consolidateHint: 'Consolidate selected coins inside this wallet into one exact, unlocked stake UTXO.',
  fundingReferenceNote: 'Selected funding source from Step 1 (included in Copy all).',
  createTransferSummary: 'Internal transfer summary',
  stakeOutputLabel: 'Stake UTXO output',
  selectedInputsLabel: 'Selected inputs',
  networkFeeLabel: 'Network fee',
  changeReturnedLabel: 'Change returned',
  estimatingFee: 'Estimating…',
  createTransferAuthorize: 'Authorize internal stake transfer',
  createTransferButton: 'Create unlocked stake UTXO',
  creatingTransfer: 'Creating stake UTXO…',
  insufficientFundsPrefix: 'Need at least',
  insufficientFundsSuffix: 'more DASH from selected coins to cover stake output and fee.',
  addressesHeader: 'Pool participant addresses',
  addressLayoutLabel: 'Layout',
  singleAddressNote: 'All three roles (Owner, Reward, Refund) use this single clean Receive address.',
  generateMoreAddressesAction: 'Generate clean address',
  generatingAddresses: 'Generating…',
  saveLabelsButton: 'Save labels',
  savingLabels: 'Saving…',
  labelsSaved: 'Saved',
  copyAllButton: 'Copy all',
  copiedAllButton: 'Copied',
  customAddressCheckbox: 'Custom address',
  ownerNote: 'Unused Receive address from this wallet. Step 3 signs consent natively and tracks your share after confirmation.',
  rewardNote: 'Unused Receive address in this wallet that receives your share of block rewards.',
  refundNote: 'Unused Receive address in this wallet that receives your collateral refund on exit.',
  autoSwitchedToFundingNote: 'All shares already carry valid consent signatures — switched to Sign Funding automatically.',
  preparedTxHexTitle: 'Prepared ProRegTx hex (Step 1 from coordinator)',
  combinedTxHexTitle: 'Combined ProRegTx hex (after shared_combine)',
  txHexPlaceholder: 'Paste the hexadecimal shared ProRegTx from the coordinator…',
  consentHint: 'Paste the prepared shared ProRegTx hex from the coordinator to inspect shares and sign your share owner consent.',
  fundingHint: 'Paste the combined ProRegTx hex (with all joinSigs populated) to sign only your wallet’s funding inputs.',
  previewLoading: 'Decoding and verifying shared registration…',
  invalidTxHexHint: 'Enter a valid hexadecimal transaction payload.',
  summarySection: 'Registration summary',
  nodeTypeLabel: 'Node type',
  serviceLabel: 'Service',
  unassignedService: 'Unassigned',
  consentHashLabel: 'Consent digest',
  collateralLabel: 'Total collateral',
  consentedSharesLabel: 'Collected consents',
  signableSharesLabel: 'Your signable shares',
  walletFundingLabel: 'Your funding inputs',
  otherInputsLabel: 'Other / external inputs',
  sharesSection: 'Collateral share table',
  yourShareBadge: 'Your share',
  walletAddressBadge: 'Wallet address',
  thisWalletBadge: 'This wallet',
  consentedBadge: 'Consented',
  awaitingConsentBadge: 'Awaiting consent',
  participantBadge: 'Participant',
  rewardAddressPrefix: 'Reward: ',
  refundAddressPrefix: 'Refund: ',
  fundingAndOutputsSection: 'Transaction inputs & outputs',
  fundingInputsSection: 'Funding inputs owned by this wallet',
  noWalletFundingInputs: 'No funding inputs in this transaction belong to this wallet.',
  outputsSection: 'Transaction outputs',
  collateralOutputBadge: 'Shared collateral',
  collateralScriptDescription: 'Pool collateral output script',
  changeOutputFallback: 'Script output',
  noSignableShares: 'This wallet holds no share owner key with a signing secret for this registration. Import your share owner key or switch wallets.',
  noFundingInputs: 'This wallet owns no unlocked funding input in this transaction. Make sure the input address or imported key is in this wallet.',
  incompleteJoinSigsTemplate: 'Only {consented} of {total} shares have consented so far. Wait for the combined ProRegTx after every participant signs Step 1.',
  importKeysAction: 'Import keys',
  authorizeConsentLabel: 'Authorize share consent with wallet password',
  authorizeFundingLabel: 'Authorize funding signature with wallet password',
  signConsentButton: 'Sign consent',
  signFundingButton: 'Sign funding inputs',
  signingConsent: 'Signing consent…',
  signingFunding: 'Signing funding inputs…',
  consentDoneHeadline: 'Share consent signed',
  consentDoneDescription: 'Send these base64 consent signatures to the coordinator so they can assemble joinSigs with shared_combine, then click Continue below for Sign Funding.',
  consentSignaturesCardTitle: 'Base64 consent signatures',
  alreadyConsentedTitle: 'Share consent is already signed in this ProRegTx',
  alreadyConsentedDescription: 'All shares owned by this wallet already carry valid consent signatures in this payload.',
  copyAllSignatures: 'Copy all signatures',
  copiedAllSignatures: 'Copied all',
  shareSignatureLabelPrefix: 'Share #',
  readyConsentBannerPrefix: 'Ready to sign consent for ',
  readyFundingBannerPrefix: 'Ready to sign ',
  zeroFundingInputsValue: '0 inputs',
  fundingDoneHeadline: 'Funding inputs signed',
  fundingDoneDescription: 'Only this wallet’s funding inputs were signed. Return the updated transaction hex to the coordinator to finalize and broadcast.',
  signedInputsLabel: 'Signed input indices',
  signedHexLabel: 'Partially signed ProRegTx hex',
  copySignedHexButton: 'Copy signed transaction',
  copiedSignedHexButton: 'Copied to clipboard',
  backToShared: 'Back to Shared',
} as const

export const MIN_SHARED_TX_HEX_LENGTH = 64

export const PENDING_SHARED_REGISTRATIONS_STORAGE_PREFIX = 'masternodes.shared.pending'
export const PENDING_PREREG_KEYS_STORAGE_PREFIX = 'masternodes.preregKeys'
export const PENDING_SHARED_TTL_MS = 72 * 60 * 60 * 1000
