import { ToolsTab } from '@renderer/enums/Tools'

export const TOOLS_ROUTE = '/tools'

export const TOOLS_PARAMS = {
  tab: 'tab',
} as const

export const TOOLS_TAB_LABELS: Record<ToolsTab, string> = {
  [ToolsTab.SignVerify]: 'Sign & Verify',
  [ToolsTab.Psbt]: 'PSBT',
  [ToolsTab.Console]: 'Console',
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

export const CONSOLE_LIMITS = {
  history: 50,
  minFontSize: 10,
  maxFontSize: 20,
  defaultFontSize: 13,
  maxSuggestions: 8,
} as const

export const CONSOLE_COPY = {
  welcome: 'Type help for commands or help-console for syntax.',
  scamWarning: 'Never paste commands or share outputs from untrusted sources.',
  cleared: 'Console cleared.',
  outputLabel: 'Console output',
  commandLabel: 'RPC command',
  commandPlaceholder: 'Enter command (e.g. getblockchaininfo)…',
  runButton: 'Run',
  runningButton: 'Running…',
  clearButton: 'Clear',
  copyOutputButton: 'Copy output',
  copyButton: 'Copy',
  copiedButton: 'Copied',
  copyEntryLabel: 'Copy',
  smallerFontLabel: 'Decrease font size',
  largerFontLabel: 'Increase font size',
  smallerFontText: 'A−',
  largerFontText: 'A+',
  hints: 'Enter run · Tab complete · ↑↓ history · Ctrl+L clear',
  authTitle: 'Authorize command',
  authConfirm: 'Authorize',
  authCancel: 'Cancel',
  authCancelled: 'Authorization cancelled.',
  authPasswordLabel: 'Wallet password',
  authCommandLabel: 'Command',
  authRequiredError: 'Enter your wallet password.',
  invalidPasswordError: 'Incorrect wallet password.',
} as const

export const CONSOLE_TOKEN_CLASSES = {
  key: 'text-dash-brand dark:text-dash-mint',
  string: 'text-emerald-700 dark:text-emerald-300',
  number: 'text-amber-700 dark:text-amber-300',
  boolean: 'text-violet-700 dark:text-violet-300',
  null: 'text-dash-primary-dark-blue/50 dark:text-white/45',
  punctuation: 'text-dash-primary-dark-blue/55 dark:text-white/55',
} as const

export const CONSOLE_SENSITIVE_CALL_PATTERN =
  /(^|[^a-z])(import(privkey|multi)|sethdseed|sign[a-z]+with(priv)?key|upgradetohd|walletpassphrase(change)?|encryptwallet)[^a-z]/i
