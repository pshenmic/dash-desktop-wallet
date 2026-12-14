import type { ConnectionType } from '@renderer/api/types'
import {
  P2P_SWITCH_PROMPT_DISMISSED_STORAGE_PREFIX,
  WALLET_CONNECTION_MODES,
  WALLET_CONNECTION_MODE_STORAGE_KEY,
  WALLET_CONNECTION_SETTINGS_CHANGED_EVENT,
  WALLET_SYNC_ENABLED_STORAGE_KEY,
} from '@renderer/constants/connection'

function notifyConnectionSettingsChanged(): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new CustomEvent(WALLET_CONNECTION_SETTINGS_CHANGED_EVENT))
}

export function readDesiredConnectionMode(): ConnectionType {
  const storedMode = localStorage.getItem(WALLET_CONNECTION_MODE_STORAGE_KEY)
  return WALLET_CONNECTION_MODES.includes(storedMode as ConnectionType)
    ? storedMode as ConnectionType
    : 'rpc'
}

export function isWalletSyncEnabled(): boolean {
  return localStorage.getItem(WALLET_SYNC_ENABLED_STORAGE_KEY) !== 'false'
}

export function setDesiredConnectionMode(mode: ConnectionType): void {
  localStorage.setItem(WALLET_CONNECTION_MODE_STORAGE_KEY, mode)
  notifyConnectionSettingsChanged()
}

export function setWalletSyncEnabled(enabled: boolean): void {
  localStorage.setItem(WALLET_SYNC_ENABLED_STORAGE_KEY, String(enabled))
  notifyConnectionSettingsChanged()
}

export function saveWalletConnectionSettings(
  mode: ConnectionType,
  syncEnabled: boolean,
): void {
  localStorage.setItem(WALLET_CONNECTION_MODE_STORAGE_KEY, mode)
  localStorage.setItem(WALLET_SYNC_ENABLED_STORAGE_KEY, String(syncEnabled))
  notifyConnectionSettingsChanged()
}

export function subscribeConnectionSettings(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(WALLET_CONNECTION_SETTINGS_CHANGED_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(WALLET_CONNECTION_SETTINGS_CHANGED_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}

function p2pSwitchPromptStorageKey(walletId: string): string {
  return `${P2P_SWITCH_PROMPT_DISMISSED_STORAGE_PREFIX}.${walletId}`
}

export function isP2pSwitchPromptDismissed(walletId: string): boolean {
  return localStorage.getItem(p2pSwitchPromptStorageKey(walletId)) === 'true'
}

export function dismissP2pSwitchPrompt(walletId: string): void {
  localStorage.setItem(p2pSwitchPromptStorageKey(walletId), 'true')
}
