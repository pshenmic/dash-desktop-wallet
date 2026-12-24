import type { AppMenuCommand } from '@renderer/types/AppMenu'

export const TITLE_BAR_HEIGHT_CSS = 'env(titlebar-area-height, 36px)'
export const TITLE_BAR_ZERO_HEIGHT_CSS = '0px'
export const TITLE_BAR_LEFT_PADDING_CSS = 'env(titlebar-area-x, 0px)'
export const TITLE_BAR_RIGHT_PADDING_CSS = 'calc(100% - env(titlebar-area-x, 100%) - env(titlebar-area-width, 0px))'

export const TITLE_BAR_ROOT_CLASS = [
  'relative z-[200] flex shrink-0 items-center select-none pointer-events-auto',
  '[-webkit-app-region:drag]',
  'bg-white dark:bg-dash-primary-dark-blue dash-text-default',
  'border-b border-dash-primary-dark-blue/8 dark:border-white/10',
].join(' ')

export const TITLE_BAR_BUTTON_BASE_CLASS = [
  '[-webkit-app-region:no-drag]',
  'inline-flex items-center justify-center rounded-md px-2.5',
  'h-[min(28px,calc(100%-6px))] min-h-0',
  'text-xs font-medium leading-none cursor-pointer transition-colors duration-150',
  'dash-text-default outline-none',
  'focus-visible:ring-1 focus-visible:ring-dash-brand/50 dark:focus-visible:ring-dash-mint/50',
].join(' ')

export const TITLE_BAR_BUTTON_IDLE_CLASS =
  'hover:bg-dash-primary-dark-blue/8 dark:hover:bg-white/10'

export const TITLE_BAR_BUTTON_ACTIVE_CLASS =
  'bg-dash-primary-dark-blue/12 dark:bg-white/16'

export const NAV_ITEM_COMMANDS: Partial<Record<string, AppMenuCommand>> = {
  dashboard: 'go-dashboard',
  transactions: 'go-transactions',
  send: 'go-send',
  receive: 'go-receive',
  addresses: 'go-addresses',
  identities: 'go-identities',
  dashpay: 'go-dashpay',
  explore: 'go-explore',
  coinjoin: 'go-coinjoin',
  tools: 'go-tools',
  walletconnect: 'tools-walletconnect',
  settings: 'open-settings',
}

export const ABOUT_MODAL_LINKS = [
  { label: 'GitHub', href: 'https://github.com/pshenmic/dash-desktop-wallet' },
  { label: 'dash.org', href: 'https://www.dash.org' },
  { label: 'MIT License', href: 'https://github.com/pshenmic/dash-desktop-wallet/blob/master/LICENSE' },
] as const

export const ABOUT_MODAL_COPY = {
  title: 'About',
  fallbackProductName: 'Dash Desktop Wallet',
  versionPrefix: 'v',
  developmentBadge: 'Dev build',
  networkLabel: 'Network',
  electronLabel: 'Electron',
  chromeLabel: 'Chrome',
  nodeLabel: 'Node.js',
  osLabel: 'OS',
  unavailableValue: 'Unavailable',
  copyDiagnostics: 'Copy diagnostics',
  copiedDiagnostics: 'Copied!',
  closeLabel: 'Close',
} as const

export const DIAGNOSTICS_COPIED_MS = 1800
