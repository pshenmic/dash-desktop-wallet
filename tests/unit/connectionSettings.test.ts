import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  WALLET_CONNECTION_MODE_STORAGE_KEY,
  WALLET_CONNECTION_SETTINGS_CHANGED_EVENT,
  WALLET_SYNC_ENABLED_STORAGE_KEY,
} from '../../src/renderer/src/constants/connection'
import {
  isWalletSyncEnabled,
  readDesiredConnectionMode,
  saveWalletConnectionSettings,
  setDesiredConnectionMode,
  setWalletSyncEnabled,
  subscribeConnectionSettings,
} from '../../src/renderer/src/utils/connectionSettings'

describe('connectionSettings', () => {
  let target: EventTarget

  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    })

    target = new EventTarget()
    vi.stubGlobal('window', {
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: target.dispatchEvent.bind(target),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('readDesiredConnectionMode', () => {
    it('defaults to rpc when nothing is stored', () => {
      expect(readDesiredConnectionMode()).toBe('rpc')
    })

    it('returns stored valid mode and falls back to rpc for invalid values', () => {
      localStorage.setItem(WALLET_CONNECTION_MODE_STORAGE_KEY, 'p2p')
      expect(readDesiredConnectionMode()).toBe('p2p')

      localStorage.setItem(WALLET_CONNECTION_MODE_STORAGE_KEY, 'rpc')
      expect(readDesiredConnectionMode()).toBe('rpc')

      localStorage.setItem(WALLET_CONNECTION_MODE_STORAGE_KEY, 'invalid')
      expect(readDesiredConnectionMode()).toBe('rpc')
    })
  })

  describe('isWalletSyncEnabled', () => {
    it('defaults to true and returns false only when explicitly disabled', () => {
      expect(isWalletSyncEnabled()).toBe(true)

      localStorage.setItem(WALLET_SYNC_ENABLED_STORAGE_KEY, 'true')
      expect(isWalletSyncEnabled()).toBe(true)

      localStorage.setItem(WALLET_SYNC_ENABLED_STORAGE_KEY, 'false')
      expect(isWalletSyncEnabled()).toBe(false)
    })
  })

  describe('setDesiredConnectionMode', () => {
    it('persists the mode and dispatches a single change event', () => {
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent')

      setDesiredConnectionMode('p2p')

      expect(localStorage.getItem(WALLET_CONNECTION_MODE_STORAGE_KEY)).toBe('p2p')
      expect(readDesiredConnectionMode()).toBe('p2p')
      expect(dispatchSpy).toHaveBeenCalledTimes(1)
      expect(dispatchSpy.mock.calls[0][0].type).toBe(WALLET_CONNECTION_SETTINGS_CHANGED_EVENT)
    })
  })

  describe('setWalletSyncEnabled', () => {
    it('persists the flag and dispatches a single change event', () => {
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent')

      setWalletSyncEnabled(false)

      expect(localStorage.getItem(WALLET_SYNC_ENABLED_STORAGE_KEY)).toBe('false')
      expect(isWalletSyncEnabled()).toBe(false)
      expect(dispatchSpy).toHaveBeenCalledTimes(1)
      expect(dispatchSpy.mock.calls[0][0].type).toBe(WALLET_CONNECTION_SETTINGS_CHANGED_EVENT)
    })
  })

  describe('saveWalletConnectionSettings', () => {
    it('writes both keys before notifying once', () => {
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent')
      const seen: Array<{ mode: string; sync: boolean }> = []

      const unsubscribe = subscribeConnectionSettings(() => {
        seen.push({
          mode: readDesiredConnectionMode(),
          sync: isWalletSyncEnabled(),
        })
      })

      saveWalletConnectionSettings('p2p', false)

      expect(localStorage.getItem(WALLET_CONNECTION_MODE_STORAGE_KEY)).toBe('p2p')
      expect(localStorage.getItem(WALLET_SYNC_ENABLED_STORAGE_KEY)).toBe('false')
      expect(dispatchSpy).toHaveBeenCalledTimes(1)
      expect(seen).toEqual([{ mode: 'p2p', sync: false }])

      unsubscribe()
    })
  })

  describe('subscribeConnectionSettings', () => {
    it('notifies on custom and storage events until unsubscribed', () => {
      const listener = vi.fn()
      const unsubscribe = subscribeConnectionSettings(listener)

      setDesiredConnectionMode('p2p')
      setWalletSyncEnabled(false)
      window.dispatchEvent(new Event('storage'))

      expect(listener).toHaveBeenCalledTimes(3)

      unsubscribe()

      setDesiredConnectionMode('rpc')
      window.dispatchEvent(new Event('storage'))
      expect(listener).toHaveBeenCalledTimes(3)
    })

    it('handles missing window safely', () => {
      vi.stubGlobal('window', undefined)

      const listener = vi.fn()
      const unsubscribe = subscribeConnectionSettings(listener)
      expect(() => setDesiredConnectionMode('p2p')).not.toThrow()
      expect(() => setWalletSyncEnabled(false)).not.toThrow()
      expect(() => saveWalletConnectionSettings('rpc', true)).not.toThrow()
      expect(() => unsubscribe()).not.toThrow()
      expect(listener).not.toHaveBeenCalled()
    })
  })
})
