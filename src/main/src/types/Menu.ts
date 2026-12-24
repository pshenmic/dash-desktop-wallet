import type { BrowserWindow } from 'electron'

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

export type AppMenuTheme = 'system' | 'light' | 'dark'

export interface AppMenuState {
  unlocked: boolean
  advancedMode: boolean
  theme: AppMenuTheme
  balancesHidden: boolean
  hiddenCommands: AppMenuCommand[]
}

export interface AppMenuModelItem {
  id: AppMenuId
  label: string
}

export interface AppMenuModel {
  customTitleBar: boolean
  items: AppMenuModelItem[]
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

export interface MenuTemplateActions {
  openDataFolder: () => void
  openExternal: (url: string) => void
}

export interface BuildMenuTemplateParams {
  state: AppMenuState
  platform: NodeJS.Platform
  isDev: boolean
  dispatch: (command: AppMenuCommand) => void
  actions: MenuTemplateActions
}

export interface InitAppMenuParams {
  getMainWindow: () => BrowserWindow | null
  customTitleBar: boolean
}
