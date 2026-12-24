import { app, shell, BrowserWindow, nativeTheme, dialog, Menu, screen, powerMonitor } from 'electron'
import { writeFile } from 'fs/promises'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import os from 'os'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/logo.png?asset'
import { WalletBackend } from './src/WalletBackend'
import { initAppMenu } from './src/appMenu'
import { initLogTransport } from './src/logTransport'
import { GPU_INFO_TIMEOUT_MS, LegacyUserDataFolderName, UNRECOGNIZED_HARDWARE, WINDOW_MIN_HEIGHT, WINDOW_MIN_WIDTH, WindowStateFilename } from './src/constants/app'
import { SYSTEM_TITLE_BAR_SWITCH, TITLE_BAR_HEIGHT, TITLE_BAR_OVERLAY_COLORS } from './src/constants/menu'
import { dataPath, homeFolderPath, legacyHomeFolderPath } from './src/utils/dataPath'
import { migrateFolder } from './src/utils/folderMigration'
import { computeDefaultWindowSize, restoreWindowState } from './src/utils/windowBounds'
import { WindowState } from './src/types/WindowState'
import { GPUInfo } from './src/types/Log'
import packageJSON from '../../package.json'
import {registerHandler} from './src/utils/ipcHandler'
import {Logger} from './src/utils/logger'
import {extractDeepLinkUri, redactPaymentUri} from './src/utils/bip21'

const log = new Logger('startup')
const shutdown = new Logger('shutdown')
const windowState = new Logger('window-state')
const crash = new Logger('crash')

const runFolderMigration = (legacyPath: string, currentPath: string): string[] | Error => {
  try {
    return migrateFolder(legacyPath, currentPath)
  } catch (err) {
    return err as Error
  }
}

const reportFolderMigration = (label: string, result: string[] | Error): void => {
  if (result instanceof Error) {
    log.error(`${label} migration failed:`, result)
  } else if (result.length > 0) {
    log.warn(`${label} migration left entries behind:`, result)
  }
}

// Both folders carried the pre-rename name. They move before initLogTransport,
// which creates logs/ under the new home folder; userData, named after
// package.json `name`, holds the renderer's localStorage.
const homeFolderMigration = runFolderMigration(legacyHomeFolderPath(), homeFolderPath())
const userDataMigration = app.isPackaged
  ? runFolderMigration(join(app.getPath('appData'), LegacyUserDataFolderName), app.getPath('userData'))
  : []

initLogTransport()

process.on('uncaughtException', err => {
  crash.error('uncaughtException:', err)
})
process.on('unhandledRejection', reason => {
  crash.error('unhandledRejection:', reason)
})

reportFolderMigration('home folder', homeFolderMigration)
reportFolderMigration('userData', userDataMigration)

const backend = new WalletBackend()
const customTitleBar = process.platform !== 'darwin' && !(app.commandLine?.hasSwitch(SYSTEM_TITLE_BAR_SWITCH) ?? false)

let mainWindow: BrowserWindow | null = null;
let pendingDeepLinkUri: string | null = extractDeepLinkUri(process.argv)

const forwardDeepLinkUri = (uri: string): void => {
  log.info('deep-link received:', redactPaymentUri(uri))
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    mainWindow.webContents.send('deep-link-uri', uri)
  } else {
    pendingDeepLinkUri = uri
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock && (app.isPackaged || pendingDeepLinkUri !== null)) {
  app.quit()
}

app.on('second-instance', (_event, argv) => {
  const uri = extractDeepLinkUri(argv)
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
  if (uri) forwardDeepLinkUri(uri)
})

app.on('open-url', (event, url) => {
  event.preventDefault()
  const uri = extractDeepLinkUri([url])
  if (uri) forwardDeepLinkUri(uri)
})

const windowStatePath = dataPath(WindowStateFilename)

const readWindowState = (): WindowState | null => {
  try {
    const raw = JSON.parse(readFileSync(windowStatePath, 'utf-8'))
    return restoreWindowState(raw, screen.getAllDisplays().map((display) => display.workArea))
  } catch {
    return null
  }
}

const saveWindowState = (window: BrowserWindow): void => {
  try {
    const maximized = window.isMinimized()
      ? readWindowState()?.maximized ?? false
      : window.isMaximized()
    const state: WindowState = { ...window.getNormalBounds(), maximized }
    writeFileSync(windowStatePath, JSON.stringify(state))
  } catch (err) {
    windowState.error('save failed:', err)
  }
}

const createWindow = (): void => {
  const saved = readWindowState()
  const defaultSize = computeDefaultWindowSize(screen.getPrimaryDisplay().workAreaSize)
  const initialOverlay = nativeTheme.shouldUseDarkColors
    ? TITLE_BAR_OVERLAY_COLORS.dark
    : TITLE_BAR_OVERLAY_COLORS.light
  mainWindow = new BrowserWindow({
    width: saved?.width ?? defaultSize.width,
    height: saved?.height ?? defaultSize.height,
    ...(saved ? { x: saved.x, y: saved.y } : {}),
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    show: false,
    autoHideMenuBar: false,
    ...(customTitleBar
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: initialOverlay.color,
            symbolColor: initialOverlay.symbolColor,
            height: TITLE_BAR_HEIGHT,
          },
          backgroundColor: initialOverlay.color,
        }
      : {}),
    icon: icon,
    title: `Dash Desktop Wallet (${packageJSON.version})`,
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    if (saved?.maximized) {
      mainWindow?.maximize()
    }
    mainWindow?.show()
    if (mainWindow) {
      saveWindowState(mainWindow)
    }
  })

  const persistWindowState = (): void => {
    if (mainWindow) {
      saveWindowState(mainWindow)
    }
  }
  mainWindow.on('moved', persistWindowState)
  mainWindow.on('resized', persistWindowState)
  mainWindow.on('maximize', persistWindowState)
  mainWindow.on('unmaximize', persistWindowState)
  mainWindow.on('close', persistWindowState)
  mainWindow.on('session-end', persistWindowState)

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (params.isEditable) {
      Menu.buildFromTemplate([
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', enabled: params.editFlags.canSelectAll }
      ]).popup()
    } else if (params.selectionText.trim().length > 0) {
      Menu.buildFromTemplate([
        { role: 'copy', enabled: params.editFlags.canCopy }
      ]).popup()
    }
  })

  if (is.dev) {
    mainWindow.webContents.openDevTools({ mode: 'right' })
  }

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingDeepLinkUri && mainWindow && !mainWindow.isDestroyed()) {
      const uri = pendingDeepLinkUri
      pendingDeepLinkUri = null
      mainWindow.webContents.send('deep-link-uri', uri)
    }
  })
}

// Dark mode
registerHandler('dark-mode:get', () => {
  return nativeTheme.shouldUseDarkColors
})

registerHandler('dark-mode:system', () => {
  nativeTheme.themeSource = 'system'
})

nativeTheme.on('updated', () => {
  if (mainWindow) {
    mainWindow.webContents.send('theme-changed', nativeTheme.shouldUseDarkColors)
  }
})

// false means the user dismissed the save dialog, which is not a failure — a
// failed write throws instead.
registerHandler('saveTextFile', async (_event, defaultFileName: string, content: string): Promise<boolean> => {
  const options = {
    defaultPath: defaultFileName,
    filters: [
      { name: 'CSV', extensions: ['csv'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  }
  const result = mainWindow
    ? await dialog.showSaveDialog(mainWindow, options)
    : await dialog.showSaveDialog(options)

  if (result.canceled || !result.filePath) {
    return false
  }

  await writeFile(result.filePath, content, 'utf-8')
  return true
})

app.whenReady().then(() => {
  Promise.race([
    app.getGPUInfo('complete'),
    new Promise(resolve => setTimeout(resolve, GPU_INFO_TIMEOUT_MS, null)),
  ])
    .catch(() => null)
    .then((info) => {
      const cpu = os.cpus()[0]
      const gpu = (info as GPUInfo | null)?.gpuDevice?.find(device => device.active)
      log.info([
        '',
        '========== Dash Desktop Wallet ==========',
        `  Version   ${app.getVersion()} (${app.isPackaged ? 'packaged' : 'dev'})`,
        `  Electron  ${process.versions.electron}`,
        `  Chrome    ${process.versions.chrome}`,
        `  Node      ${process.versions.node}`,
        `  OS        ${os.type()} ${os.release()} ${process.arch}`,
        `  CPU       ${cpu ? `${cpu.model.trim()} @ ${cpu.speed} MHz` : UNRECOGNIZED_HARDWARE} (${os.availableParallelism()} cores)`,
        `  GPU       ${gpu?.deviceString || UNRECOGNIZED_HARDWARE}, driver ${gpu?.driverVersion || UNRECOGNIZED_HARDWARE}`,
        `  Memory    ${Math.round(os.totalmem() / 1024 ** 3)} GiB`,
        `  Locale    ${app.getLocale()}`,
        '=========================================',
      ].join('\n'))
    })

  // NSIS shortcuts carry electron-builder's appId; an MSIX package already has
  // its own AUMID, and overriding it detaches the window from its Start entry.
  if (!process.windowsStore) {
    electronApp.setAppUserModelId('org.pshenmic.dashdesktop')
  }

  try {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient('dash', process.execPath, [process.argv[1]])
    } else {
      app.setAsDefaultProtocolClient('dash')
    }
  } catch (err) {
    log.warn('failed to register dash: protocol handler:', err)
  }

  initAppMenu({ getMainWindow: () => mainWindow, customTitleBar })

  backend.setSystemLockListener((reason) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('security:system-lock', reason)
    }
  })
  powerMonitor.on('suspend', () => {
    backend.handleSystemPowerEvent('suspend')
  })
  powerMonitor.on('lock-screen', () => {
    backend.handleSystemPowerEvent('lock-screen')
  })

  app.on('browser-window-created', (_, window) => {
    // Allow Ctrl/Cmd+- through so the application menu accelerator handles zoom-out.
    optimizer.watchWindowShortcuts(window, { zoom: true })
  })

  backend.start()
    .then(createWindow)
    .catch((err) => {
      log.error(err)
      dialog.showErrorBox('Startup failed', String(err))
    })

  app.on('activate', () => {
    if (mainWindow === null) {
      backend.start()
        .then(createWindow)
        .catch((err) => {
          log.error(err)
          dialog.showErrorBox('Startup failed', String(err))
        })
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Stop the p2p utility process gracefully before quitting so chain.db's
// LevelDB lock is released. Without this a killed worker leaves a stale lock
// that blocks the next launch's open (LEVEL_DATABASE_NOT_OPEN).
let backendStopped = false
app.on('before-quit', (event) => {
  if (backendStopped) return
  event.preventDefault()
  backendStopped = true
  backend.shutdown()
    .catch((err) => shutdown.error('backend shutdown failed:', err))
    .finally(() => app.quit())
})
