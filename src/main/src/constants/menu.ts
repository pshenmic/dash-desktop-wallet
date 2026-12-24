import type { AppMenuCommand, AppMenuModelItem, AppMenuState, AppMenuTheme, TitleBarColors } from '../types/Menu'

export const TITLE_BAR_HEIGHT = 36

export const SYSTEM_TITLE_BAR_SWITCH = 'system-title-bar'

export const APP_NAME_FALLBACK = 'Dash Desktop Wallet'

export const MENU_EXTERNAL_URLS = {
  docs: 'https://docs.dash.org',
  issues: 'https://github.com/pshenmic/dash-desktop-wallet/issues',
  releases: 'https://github.com/pshenmic/dash-desktop-wallet/releases',
} as const

export const TITLE_BAR_OVERLAY_COLORS: Record<'light' | 'dark', TitleBarColors> = {
  light: { color: '#ffffff', symbolColor: '#0c1c33' },
  dark: { color: '#0c1c33', symbolColor: '#ffffff' },
}

export const DEFAULT_APP_MENU_STATE: AppMenuState = {
  unlocked: false,
  advancedMode: false,
  theme: 'system',
  balancesHidden: false,
  hiddenCommands: [],
}

export const APP_MENU_MODEL_ITEMS: AppMenuModelItem[] = [
  { id: 'file', label: '&File' },
  { id: 'edit', label: '&Edit' },
  { id: 'view', label: '&View' },
  { id: 'go', label: '&Go' },
  { id: 'tools', label: '&Tools' },
  { id: 'help', label: '&Help' },
]

export const THEME_MENU_ITEMS: ReadonlyArray<{ theme: AppMenuTheme; command: AppMenuCommand; label: string }> = [
  { theme: 'system', command: 'theme-system', label: 'System' },
  { theme: 'light', command: 'theme-light', label: 'Light' },
  { theme: 'dark', command: 'theme-dark', label: 'Dark' },
]

export const GO_NAV_ITEMS: ReadonlyArray<{ command: AppMenuCommand; label: string; accelerator?: string }> = [
  { command: 'go-dashboard', label: 'Dashboard', accelerator: 'CmdOrCtrl+1' },
  { command: 'go-transactions', label: 'Transactions', accelerator: 'CmdOrCtrl+2' },
  { command: 'go-send', label: 'Send', accelerator: 'CmdOrCtrl+3' },
  { command: 'go-receive', label: 'Receive', accelerator: 'CmdOrCtrl+4' },
  { command: 'go-addresses', label: 'Addresses' },
  { command: 'go-identities', label: 'Identities' },
  { command: 'go-dashpay', label: 'DashPay' },
  { command: 'go-explore', label: 'Explore' },
  { command: 'go-swap', label: 'Swap' },
  { command: 'go-coinjoin', label: 'CoinJoin' },
  { command: 'go-tools', label: 'Tools' },
]
