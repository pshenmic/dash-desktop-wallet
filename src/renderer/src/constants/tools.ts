import { ToolsTab } from '@renderer/enums/Tools'

export const TOOLS_ROUTE = '/tools'

export const TOOLS_PARAMS = {
  tab: 'tab',
} as const

export const TOOLS_TAB_LABELS: Record<ToolsTab, string> = {
  [ToolsTab.SignVerify]: 'Sign & Verify',
  [ToolsTab.Psbt]: 'PSBT',
}

export const TOOLS_HEADER_COPY = {
  subtitle: 'Cryptographic signing tools and wallet diagnostics.',
} as const

export const SIGN_VERIFY_COPY = {
  signTitle: 'Sign message',
  signIntro: 'Prove ownership of a Dash address controlled by this wallet by signing an arbitrary message.',
  verifyTitle: 'Verify message',
  verifyIntro: 'Check that a message was signed by the holder of the entered Dash address. No wallet unlock required.',
  addressLabel: 'Dash address',
  signAddressPlaceholder: 'Pick a wallet address or paste one',
  verifyAddressPlaceholder: 'Enter or pick the signer address',
  messageLabel: 'Message',
  signMessagePlaceholder: 'Enter the message to sign…',
  verifyMessagePlaceholder: 'Enter the exact message that was signed…',
  signatureLabel: 'Signature (Base64)',
  verifySignaturePlaceholder: 'Paste the 65-byte Base64 signature…',
  passwordLabel: 'Wallet password',
  chooseButton: 'Pick address',
  searchAddressesPlaceholder: 'Search by address, label, or role…',
  noAddressesMatch: 'No matching addresses found.',
  noWalletAddresses: 'No wallet addresses available.',
  signButton: 'Sign message',
  signingButton: 'Signing…',
  verifyButton: 'Verify message',
  verifyingButton: 'Verifying…',
  clearAll: 'Clear all',
  useInVerify: 'Verify this signature',
  copySignature: 'Copy signature',
  signedSuccess: 'Message signed.',
  verifiedSuccess: 'Message verified.',
  recoveredAddressLabel: 'Recovered signer address:',
  walletAddressesGroup: 'Wallet addresses',
  contactsGroup: 'Address book',
  masternodeKeysGroup: 'Masternode addresses',
  noKeyError: 'The entered address does not belong to this wallet or has no signing key.',
  invalidAddressError: 'The entered address is invalid. Please check the address and try again.',
  invalidPasswordError: 'Invalid wallet password.',
  signingFailedError: 'Failed to sign message. Please try again.',
  verificationFailedError: 'Message verification failed.',
  closePicker: 'Close picker',
} as const

export const SIGN_VERIFY_ROLE_LABELS = {
  receiving: 'Receiving',
  change: 'Change',
  owner: 'MN Owner',
  voting: 'MN Voting',
  contact: 'Contact',
} as const

export const SIGN_VERIFY_TEXTAREA_CLASS =
  'w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 py-3 text-sm font-medium leading-[145%] outline-none transition-colors dash-text-default placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint resize-y'

export const SIGN_VERIFY_INPUT_CLASS =
  'h-12 w-full rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 font-mono text-xs leading-none outline-none transition-colors dash-text-default placeholder:font-dash-main placeholder:text-sm placeholder:text-dash-primary-dark-blue/40 focus:border-dash-brand disabled:opacity-50 dark:border-white/20 dark:placeholder:text-white/40 dark:focus:border-dash-mint'
