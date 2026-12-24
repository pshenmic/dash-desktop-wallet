export type AppMenuCommand =
  | 'lock-wallet'
  | 'open-uri'
  | 'load-psbt'
  | 'export-transactions'
  | 'open-settings'
  | 'toggle-balances'
  | 'toggle-discreet-mode'
  | 'theme-system'
  | 'theme-light'
  | 'theme-dark'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'go-dashboard'
  | 'go-transactions'
  | 'go-send'
  | 'go-receive'
  | 'go-addresses'
  | 'go-identities'
  | 'go-dashpay'
  | 'go-explore'
  | 'go-swap'
  | 'go-coinjoin'
  | 'go-tools'
  | 'go-back'
  | 'go-forward'
  | 'tools-sign-verify'
  | 'tools-psbt'
  | 'tools-console'
  | 'tools-information'
  | 'tools-peers'
  | 'tools-repair'
  | 'tools-address-book'
  | 'tools-walletconnect'
  | 'connection-settings'
  | 'application-logs'
  | 'toggle-advanced-mode'
  | 'check-for-updates'
  | 'generate-support-report'
  | 'about'

export type AppMenuId = 'file' | 'edit' | 'view' | 'go' | 'tools' | 'help'

export interface AppMenuItem {
  id: AppMenuId
  label: string
}

export interface AppMenuState {
  unlocked: boolean
  advancedMode: boolean
  theme: 'system' | 'light' | 'dark'
  balancesHidden: boolean
  hiddenCommands: AppMenuCommand[]
}

export interface AppMenuModel {
  customTitleBar: boolean
  items: AppMenuItem[]
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  os: string
  arch: string
  packaged: boolean
}

export interface TitleBarColors {
  color: string
  symbolColor: string
}

export interface MnemonicLabelParts {
  before: string
  key: string
  after: string
  mnemonic: string | null
}

export interface TitleBarMenuButtonProps {
  item: AppMenuItem
  active: boolean
  showMnemonic: boolean
  buttonRef: (el: HTMLButtonElement | null) => void
  onOpen: (id: AppMenuId) => void
  onFocus: () => void
  onBlur: () => void
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void
}

export interface AboutModalProps {
  open: boolean
  onClose: () => void
}

export type ZoomDirection = 'in' | 'out' | 'reset'

export type ExportTransactionsResult = 'saved' | 'cancelled' | 'empty'
