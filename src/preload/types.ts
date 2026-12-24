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

export type AppMenuState = {
  unlocked: boolean
  advancedMode: boolean
  theme: 'system' | 'light' | 'dark'
  balancesHidden: boolean
  hiddenCommands: AppMenuCommand[]
}

export type AppMenuModel = {
  customTitleBar: boolean
  items: Array<{ id: AppMenuId; label: string }>
}

export type AppInfo = {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  os: string
  arch: string
  packaged: boolean
}

export interface AppMenuBridge {
  getModel(): Promise<AppMenuModel>
  popup(id: AppMenuId, x: number, y: number): Promise<void>
  setState(state: AppMenuState): Promise<void>
  setTitleBarColors(c: { color: string; symbolColor: string }): Promise<void>
  getAppInfo(): Promise<AppInfo>
  onCommand(cb: (command: AppMenuCommand) => void): () => void
}
