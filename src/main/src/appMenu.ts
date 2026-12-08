import { app, Menu, shell } from 'electron'
import os from 'os'
import { is } from '@electron-toolkit/utils'
import packageJSON from '../../../package.json'
import {
  APP_MENU_MODEL_ITEMS,
  APP_NAME_FALLBACK,
  DEFAULT_APP_MENU_STATE,
  TITLE_BAR_HEIGHT,
} from './constants/menu'
import type {
  AppInfo,
  AppMenuCommand,
  AppMenuId,
  AppMenuModel,
  AppMenuState,
  InitAppMenuParams,
  TitleBarColors,
} from './types/Menu'
import { homeFolderPath } from './utils/dataPath'
import { registerHandler } from './utils/ipcHandler'
import { buildMenuTemplate } from './utils/menuTemplate'

export function initAppMenu({ getMainWindow, customTitleBar }: InitAppMenuParams): void {
  let state: AppMenuState = { ...DEFAULT_APP_MENU_STATE }

  const dispatch = (command: AppMenuCommand): void => {
    const mainWindow = getMainWindow()
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app-menu:command', command)
    }
  }

  const actions = {
    openDataFolder: () => {
      void shell.openPath(homeFolderPath())
    },
    openExternal: (url: string) => {
      void shell.openExternal(url)
    },
  }

  const rebuildMenu = (): void => {
    const template = buildMenuTemplate({
      state,
      platform: process.platform,
      isDev: is.dev,
      dispatch,
      actions,
    })
    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
  }

  rebuildMenu()

  registerHandler('app-menu:get-model', (): AppMenuModel => ({
    customTitleBar,
    items: APP_MENU_MODEL_ITEMS,
  }))

  registerHandler('app-menu:popup', (_event, id: AppMenuId, x: number, y: number): Promise<void> => {
    const mainWindow = getMainWindow()
    const item = Menu.getApplicationMenu()?.items.find((entry) => entry.id === id)
    if (!mainWindow || mainWindow.isDestroyed() || !item?.submenu) {
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      item.submenu!.popup({
        window: mainWindow,
        x: Math.round(x),
        y: Math.round(y),
        callback: resolve,
      })
    })
  })

  registerHandler('app-menu:set-state', (_event, nextState: AppMenuState): void => {
    state = { ...DEFAULT_APP_MENU_STATE, ...nextState }
    rebuildMenu()
  })

  registerHandler('app-menu:set-titlebar-colors', (_event, colors: TitleBarColors): void => {
    if (!customTitleBar) return
    const mainWindow = getMainWindow()
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.setTitleBarOverlay({
      color: colors.color,
      symbolColor: colors.symbolColor,
      height: TITLE_BAR_HEIGHT,
    })
  })

  registerHandler('app-menu:get-app-info', (): AppInfo => ({
    name: (packageJSON as { productName?: string }).productName || APP_NAME_FALLBACK,
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    os: `${os.type()} ${os.release()}`,
    arch: process.arch,
    packaged: app.isPackaged,
  }))
}
