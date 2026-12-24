import { describe, it, expect, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { buildMenuTemplate } from '../../src/main/src/utils/menuTemplate'
import { DEFAULT_APP_MENU_STATE, MENU_EXTERNAL_URLS } from '../../src/main/src/constants/menu'
import type { AppMenuCommand, AppMenuState } from '../../src/main/src/types/Menu'

const makeState = (overrides: Partial<AppMenuState> = {}): AppMenuState => ({
  ...DEFAULT_APP_MENU_STATE,
  ...overrides,
})

const build = (
  stateOverrides: Partial<AppMenuState> = {},
  platform: NodeJS.Platform = 'win32',
  isDev = false,
) => {
  const dispatch = vi.fn<(command: AppMenuCommand) => void>()
  const actions = {
    openDataFolder: vi.fn(),
    openExternal: vi.fn(),
  }
  const template = buildMenuTemplate({
    state: makeState(stateOverrides),
    platform,
    isDev,
    dispatch,
    actions,
  })
  return { template, dispatch, actions }
}

const findTopMenu = (template: MenuItemConstructorOptions[], id: string): MenuItemConstructorOptions => {
  const found = template.find((item) => item.id === id)
  if (!found) throw new Error(`Missing top menu: ${id}`)
  return found
}

const submenuOf = (item: MenuItemConstructorOptions): MenuItemConstructorOptions[] =>
  (item.submenu as MenuItemConstructorOptions[]) ?? []

const findByLabel = (items: MenuItemConstructorOptions[], label: string): MenuItemConstructorOptions | undefined =>
  items.find((item) => item.label === label)

describe('buildMenuTemplate', () => {
  it('disables locked items when unlocked is false and enables them when true', () => {
    const locked = build({ unlocked: false }, 'win32').template
    const unlocked = build({ unlocked: true }, 'win32').template

    const lockedFile = submenuOf(findTopMenu(locked, 'file'))
    const unlockedFile = submenuOf(findTopMenu(unlocked, 'file'))
    for (const label of ['Lock Wallet', 'Export Transactions (CSV)…', 'Settings…']) {
      expect(findByLabel(lockedFile, label)?.enabled).toBe(false)
      expect(findByLabel(unlockedFile, label)?.enabled).toBe(true)
    }

    expect(findByLabel(submenuOf(findTopMenu(locked, 'view')), 'Hide Balances')?.enabled).toBe(false)
    expect(findByLabel(submenuOf(findTopMenu(unlocked, 'view')), 'Hide Balances')?.enabled).toBe(true)
    expect(findByLabel(submenuOf(findTopMenu(locked, 'view')), 'Discreet Mode')?.enabled).toBe(false)
    expect(findByLabel(submenuOf(findTopMenu(unlocked, 'view')), 'Discreet Mode')?.enabled).toBe(true)
    expect(findByLabel(submenuOf(findTopMenu(unlocked, 'view')), 'Discreet Mode')?.accelerator).toBe('CmdOrCtrl+Shift+D')

    const lockedGo = submenuOf(findTopMenu(locked, 'go'))
    const unlockedGo = submenuOf(findTopMenu(unlocked, 'go'))
    for (const label of ['Dashboard', 'Transactions', 'Send', 'Receive', 'Addresses', 'Identities', 'DashPay', 'Tools', 'Back', 'Forward']) {
      expect(findByLabel(lockedGo, label)?.enabled).toBe(false)
      expect(findByLabel(unlockedGo, label)?.enabled).toBe(true)
    }

    const lockedTools = submenuOf(findTopMenu(locked, 'tools'))
    const unlockedTools = submenuOf(findTopMenu(unlocked, 'tools'))
    for (const label of ['Sign & Verify Message', 'PSBT', 'Debug Console', 'Information', 'Peers', 'Wallet Repair', 'Address Book']) {
      expect(findByLabel(lockedTools, label)?.enabled).toBe(false)
      expect(findByLabel(unlockedTools, label)?.enabled).toBe(true)
    }
    expect(findByLabel(unlockedTools, 'Debug Console')?.accelerator).toBe('CmdOrCtrl+Shift+C')
    expect(findByLabel(unlockedTools, 'Information')?.accelerator).toBe('CmdOrCtrl+Shift+I')
    expect(findByLabel(unlockedTools, 'Peers')?.accelerator).toBe('CmdOrCtrl+Shift+P')
    expect(findByLabel(unlockedTools, 'Wallet Repair')?.accelerator).toBe('CmdOrCtrl+Shift+R')

    // Unlocked-agnostic items remain enabled when locked
    expect(findByLabel(lockedTools, 'Connection Settings')?.enabled).not.toBe(false)
    expect(findByLabel(lockedTools, 'Application Logs')?.enabled).not.toBe(false)
    const lockedHelp = submenuOf(findTopMenu(locked, 'help'))
    expect(findByLabel(lockedHelp, 'Check for Updates…')?.enabled).not.toBe(false)
    expect(findByLabel(lockedHelp, 'Generate Support Report…')?.enabled).not.toBe(false)
    expect(findByLabel(lockedHelp, 'About Dash Desktop Wallet')?.enabled).not.toBe(false)
  })

  it('hides commands listed in hiddenCommands', () => {
    const { template } = build({
      unlocked: true,
      hiddenCommands: ['go-identities', 'go-dashpay', 'export-transactions'],
    })

    const go = submenuOf(findTopMenu(template, 'go'))
    expect(findByLabel(go, 'Identities')?.visible).toBe(false)
    expect(findByLabel(go, 'DashPay')?.visible).toBe(false)
    expect(findByLabel(go, 'Dashboard')?.visible).toBe(true)

    const file = submenuOf(findTopMenu(template, 'file'))
    expect(findByLabel(file, 'Export Transactions (CSV)…')?.visible).toBe(false)
    expect(findByLabel(file, 'Lock Wallet')?.visible).toBe(true)
  })

  it('gates Reload and Toggle DevTools behind isDev || state.advancedMode', () => {
    const prodDefault = submenuOf(findTopMenu(build({ advancedMode: false }, 'win32', false).template, 'view'))
    expect(prodDefault.some((item) => item.role === 'reload')).toBe(false)
    expect(prodDefault.some((item) => item.role === 'toggleDevTools')).toBe(false)

    const devMode = submenuOf(findTopMenu(build({ advancedMode: false }, 'win32', true).template, 'view'))
    expect(devMode.some((item) => item.role === 'reload')).toBe(true)
    expect(devMode.some((item) => item.role === 'toggleDevTools')).toBe(true)

    const advancedProd = submenuOf(findTopMenu(build({ advancedMode: true }, 'win32', false).template, 'view'))
    expect(advancedProd.some((item) => item.role === 'reload')).toBe(true)
    expect(advancedProd.some((item) => item.role === 'toggleDevTools')).toBe(true)
  })

  it('builds expected top-level structure for win32 vs darwin', () => {
    const win = build({}, 'win32').template
    expect(win.map((item) => item.id)).toEqual(['file', 'edit', 'view', 'go', 'tools', 'help'])
    expect(win.map((item) => item.label)).toEqual(['&File', '&Edit', '&View', '&Go', '&Tools', '&Help'])
    expect(findByLabel(submenuOf(findTopMenu(win, 'file')), 'Settings…')).toBeDefined()
    expect(submenuOf(findTopMenu(win, 'file')).some((item) => item.role === 'quit')).toBe(true)
    expect(findByLabel(submenuOf(findTopMenu(win, 'help')), 'About Dash Desktop Wallet')).toBeDefined()
    expect(findByLabel(submenuOf(findTopMenu(win, 'go')), 'Back')?.accelerator).toBe('Alt+Left')
    expect(findByLabel(submenuOf(findTopMenu(win, 'go')), 'Forward')?.accelerator).toBe('Alt+Right')

    const mac = build({}, 'darwin').template
    expect(mac[0].label).toBe('Dash Desktop Wallet')
    const appSubmenu = submenuOf(mac[0])
    expect(findByLabel(appSubmenu, 'About Dash Desktop Wallet')).toBeDefined()
    expect(findByLabel(appSubmenu, 'Settings…')?.enabled).toBe(false)
    expect(appSubmenu.some((item) => item.role === 'quit')).toBe(true)

    expect(findByLabel(submenuOf(findTopMenu(mac, 'file')), 'Settings…')).toBeUndefined()
    expect(submenuOf(findTopMenu(mac, 'file')).some((item) => item.role === 'quit')).toBe(false)
    expect(mac.some((item) => item.role === 'windowMenu')).toBe(true)
    expect(findByLabel(submenuOf(findTopMenu(mac, 'help')), 'About Dash Desktop Wallet')).toBeUndefined()
    expect(findByLabel(submenuOf(findTopMenu(mac, 'go')), 'Back')?.accelerator).toBe('Cmd+[')
    expect(findByLabel(submenuOf(findTopMenu(mac, 'go')), 'Forward')?.accelerator).toBe('Cmd+]')
  })

  it('flips Hide/Show Balances label and syncs theme radio and advanced checkbox state', () => {
    const hidden = build({ balancesHidden: true, theme: 'dark', advancedMode: true })
    const shown = build({ balancesHidden: false, theme: 'light', advancedMode: false })

    const hiddenView = submenuOf(findTopMenu(hidden.template, 'view'))
    const shownView = submenuOf(findTopMenu(shown.template, 'view'))
    expect(findByLabel(hiddenView, 'Show Balances')).toBeDefined()
    expect(findByLabel(hiddenView, 'Hide Balances')).toBeUndefined()
    expect(findByLabel(shownView, 'Hide Balances')).toBeDefined()
    expect(findByLabel(shownView, 'Show Balances')).toBeUndefined()

    const themeMenu = submenuOf(findByLabel(hiddenView, 'Theme')!)
    expect(findByLabel(themeMenu, 'Dark')?.checked).toBe(true)
    expect(findByLabel(themeMenu, 'Light')?.checked).toBe(false)
    expect(findByLabel(themeMenu, 'System')?.checked).toBe(false)

    const tools = submenuOf(findTopMenu(hidden.template, 'tools'))
    expect(findByLabel(tools, 'Advanced Mode')?.checked).toBe(true)
  })

  it('uses custom zoom commands instead of Electron zoom roles and dispatches commands/actions', () => {
    const { template, dispatch, actions } = build({ unlocked: true })
    const view = submenuOf(findTopMenu(template, 'view'))

    const zoomIn = findByLabel(view, 'Zoom In')!
    const zoomOut = findByLabel(view, 'Zoom Out')!
    const zoomReset = findByLabel(view, 'Actual Size')!
    expect(zoomIn.role).toBeUndefined()
    expect(zoomOut.role).toBeUndefined()
    expect(zoomReset.role).toBeUndefined()
    expect(zoomIn.accelerator).toBe('CmdOrCtrl+=')
    expect(zoomOut.accelerator).toBe('CmdOrCtrl+-')
    expect(zoomReset.accelerator).toBe('CmdOrCtrl+0')

    zoomIn.click?.({} as never, undefined, {} as never)
    expect(dispatch).toHaveBeenCalledWith('zoom-in')

    const tools = submenuOf(findTopMenu(template, 'tools'))
    findByLabel(tools, 'Open Data Folder')?.click?.({} as never, undefined, {} as never)
    expect(actions.openDataFolder).toHaveBeenCalledTimes(1)

    const help = submenuOf(findTopMenu(template, 'help'))
    findByLabel(help, 'Dash Documentation')?.click?.({} as never, undefined, {} as never)
    expect(actions.openExternal).toHaveBeenCalledWith(MENU_EXTERNAL_URLS.docs)
  })
})
