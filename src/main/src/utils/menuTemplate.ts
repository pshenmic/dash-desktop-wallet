import type { MenuItemConstructorOptions } from 'electron'
import { APP_NAME_FALLBACK, GO_NAV_ITEMS, MENU_EXTERNAL_URLS, THEME_MENU_ITEMS } from '../constants/menu'
import type { AppMenuCommand, BuildMenuTemplateParams } from '../types/Menu'

export function buildMenuTemplate({
  state,
  platform,
  isDev,
  dispatch,
  actions,
}: BuildMenuTemplateParams): MenuItemConstructorOptions[] {
  const isDarwin = platform === 'darwin'
  const hiddenSet = new Set<AppMenuCommand>(state.hiddenCommands)

  const cmd = (
    label: string,
    command: AppMenuCommand,
    options: Omit<MenuItemConstructorOptions, 'label' | 'click' | 'visible'> & { locked?: boolean } = {},
  ): MenuItemConstructorOptions => {
    const { locked, ...rest } = options
    return {
      ...rest,
      label,
      visible: !hiddenSet.has(command),
      ...(locked ? { enabled: state.unlocked } : {}),
      click: () => dispatch(command),
    }
  }

  const labelFor = (plain: string, mnemonic: string): string => (isDarwin ? plain : mnemonic)

  const fileSubmenu: MenuItemConstructorOptions[] = [
    cmd('Open URI…', 'open-uri', { accelerator: 'CmdOrCtrl+O', locked: true }),
    { type: 'separator' },
    cmd('Lock Wallet', 'lock-wallet', { accelerator: 'CmdOrCtrl+L', locked: true }),
    cmd('Load PSBT…', 'load-psbt', { locked: true }),
    cmd('Export Transactions (CSV)…', 'export-transactions', { locked: true }),
  ]

  if (!isDarwin) {
    fileSubmenu.push(
      { type: 'separator' },
      cmd('Settings…', 'open-settings', { accelerator: 'CmdOrCtrl+,', locked: true }),
      { type: 'separator' },
      { label: 'Exit', role: 'quit' },
    )
  }

  const viewSubmenu: MenuItemConstructorOptions[] = [
    cmd(state.balancesHidden ? 'Show Balances' : 'Hide Balances', 'toggle-balances', {
      accelerator: 'CmdOrCtrl+Shift+H',
      locked: true,
    }),
    cmd('Discreet Mode', 'toggle-discreet-mode', {
      type: 'checkbox',
      checked: state.balancesHidden,
      accelerator: 'CmdOrCtrl+Shift+D',
      locked: true,
    }),
    {
      label: 'Theme',
      submenu: THEME_MENU_ITEMS.map((item) =>
        cmd(item.label, item.command, {
          type: 'radio',
          checked: state.theme === item.theme,
        }),
      ),
    },
    { type: 'separator' },
    cmd('Zoom In', 'zoom-in', { accelerator: 'CmdOrCtrl+=' }),
    cmd('Zoom Out', 'zoom-out', { accelerator: 'CmdOrCtrl+-' }),
    cmd('Actual Size', 'zoom-reset', { accelerator: 'CmdOrCtrl+0' }),
    { role: 'togglefullscreen' },
  ]

  if (isDev || state.advancedMode) {
    viewSubmenu.push(
      { type: 'separator' },
      { role: 'reload' },
      { role: 'toggleDevTools' },
    )
  }

  const helpSubmenu: MenuItemConstructorOptions[] = [
    { label: 'Dash Documentation', click: () => actions.openExternal(MENU_EXTERNAL_URLS.docs) },
    { label: 'Report an Issue', click: () => actions.openExternal(MENU_EXTERNAL_URLS.issues) },
    { label: 'Release Notes', click: () => actions.openExternal(MENU_EXTERNAL_URLS.releases) },
    { type: 'separator' },
    cmd('Check for Updates…', 'check-for-updates'),
    cmd('Generate Support Report…', 'generate-support-report'),
  ]

  if (!isDarwin) {
    helpSubmenu.push(
      { type: 'separator' },
      cmd('About Dash Desktop Wallet', 'about'),
    )
  }

  const template: MenuItemConstructorOptions[] = []

  if (isDarwin) {
    template.push({
      label: APP_NAME_FALLBACK,
      submenu: [
        cmd('About Dash Desktop Wallet', 'about'),
        { type: 'separator' },
        cmd('Settings…', 'open-settings', { accelerator: 'CmdOrCtrl+,', locked: true }),
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    })
  }

  template.push(
    {
      id: 'file',
      label: labelFor('File', '&File'),
      submenu: fileSubmenu,
    },
    {
      id: 'edit',
      label: labelFor('Edit', '&Edit'),
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      id: 'view',
      label: labelFor('View', '&View'),
      submenu: viewSubmenu,
    },
    {
      id: 'go',
      label: labelFor('Go', '&Go'),
      submenu: [
        ...GO_NAV_ITEMS.map((item) =>
          cmd(item.label, item.command, {
            locked: true,
            ...(item.accelerator ? { accelerator: item.accelerator } : {}),
          }),
        ),
        { type: 'separator' },
        cmd('Back', 'go-back', { accelerator: isDarwin ? 'Cmd+[' : 'Alt+Left', locked: true }),
        cmd('Forward', 'go-forward', { accelerator: isDarwin ? 'Cmd+]' : 'Alt+Right', locked: true }),
      ],
    },
    {
      id: 'tools',
      label: labelFor('Tools', '&Tools'),
      submenu: [
        cmd('Sign & Verify Message', 'tools-sign-verify', { locked: true }),
        cmd('PSBT', 'tools-psbt', { locked: true }),
        cmd('Debug Console', 'tools-console', { accelerator: 'CmdOrCtrl+Shift+C', locked: true }),
        cmd('Information', 'tools-information', { accelerator: 'CmdOrCtrl+Shift+I', locked: true }),
        cmd('Peers', 'tools-peers', { accelerator: 'CmdOrCtrl+Shift+P', locked: true }),
        cmd('Wallet Repair', 'tools-repair', { accelerator: 'CmdOrCtrl+Shift+R', locked: true }),
        cmd('Address Book', 'tools-address-book', { locked: true }),
        cmd('WalletConnect', 'tools-walletconnect', { locked: true }),
        { type: 'separator' },
        cmd('Connection Settings', 'connection-settings'),
        cmd('Application Logs', 'application-logs'),
        { label: 'Open Data Folder', click: () => actions.openDataFolder() },
        { type: 'separator' },
        cmd('Advanced Mode', 'toggle-advanced-mode', {
          type: 'checkbox',
          checked: state.advancedMode,
        }),
      ],
    },
  )

  if (isDarwin) {
    template.push({ label: 'Window', role: 'windowMenu' })
  }

  template.push({
    id: 'help',
    label: labelFor('Help', '&Help'),
    submenu: helpSubmenu,
  })

  return template
}
