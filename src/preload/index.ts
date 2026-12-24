import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { apiDefinitions } from './definitions'
import type { AppMenuBridge, AppMenuCommand } from './types'

const appMenu: AppMenuBridge = {
  getModel: () => ipcRenderer.invoke('app-menu:get-model'),
  popup: (id, x, y) => ipcRenderer.invoke('app-menu:popup', id, x, y),
  setState: (state) => ipcRenderer.invoke('app-menu:set-state', state),
  setTitleBarColors: (colors) => ipcRenderer.invoke('app-menu:set-titlebar-colors', colors),
  getAppInfo: () => ipcRenderer.invoke('app-menu:get-app-info'),
  onCommand: (cb) => {
    const listener = (_event: IpcRendererEvent, command: AppMenuCommand): void => cb(command)
    ipcRenderer.on('app-menu:command', listener)
    return () => {
      ipcRenderer.removeListener('app-menu:command', listener)
    }
  },
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('electronAPI', {
      ...apiDefinitions(ipcRenderer),
      onSystemLock: (cb: (reason: 'suspend' | 'lock-screen') => void) => {
        const listener = (_event: IpcRendererEvent, reason: 'suspend' | 'lock-screen'): void => cb(reason)
        ipcRenderer.on('security:system-lock', listener)
        return () => {
          ipcRenderer.removeListener('security:system-lock', listener)
        }
      },
    })
    contextBridge.exposeInMainWorld('darkMode', {
      get: () => ipcRenderer.invoke('dark-mode:get'),
      system: () => ipcRenderer.invoke('dark-mode:system'),
      onChange: (callback: (isDark: boolean) => void) => {
        ipcRenderer.on('theme-changed', (_event, isDark) => callback(isDark))
      }
    })
    contextBridge.exposeInMainWorld('appMenu', appMenu)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
