import {beforeEach, describe, expect, it, vi} from 'vitest'
import type {UseLoginReturn} from '../../src/renderer/src/hooks/useLogin'

const harness = vi.hoisted(() => ({
  getAllWallets: vi.fn(),
  selectWallet: vi.fn(),
  verifyWalletPassword: vi.fn(),
  startShieldedSync: vi.fn(),
  index: 0,
  states: [] as unknown[],
  callbacks: [] as Array<{deps: unknown[]; value: unknown}>,
  effects: [] as Array<{deps: unknown[]; cleanup?: () => void}>,
  pendingEffects: [] as Array<() => void>,
}))

vi.mock('react', () => ({
  useState: <T>(initial: T) => {
    const index = harness.index++
    if (!(index in harness.states)) harness.states[index] = initial
    return [harness.states[index], (update: T | ((previous: T) => T)) => {
      harness.states[index] = typeof update === 'function'
        ? (update as (previous: T) => T)(harness.states[index] as T)
        : update
    }]
  },
  useCallback: <T>(callback: T, deps: unknown[]): T => {
    const index = harness.index++
    const previous = harness.callbacks[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      harness.callbacks[index] = {deps, value: callback}
    }
    return harness.callbacks[index].value as T
  },
  useEffect: (effect: () => void | (() => void), deps: unknown[]) => {
    const index = harness.index++
    const previous = harness.effects[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      harness.effects[index] = {deps}
      harness.pendingEffects.push(() => {
        previous?.cleanup?.()
        harness.effects[index] = {deps, cleanup: effect() || undefined}
      })
    }
  },
}))

vi.mock('@renderer/api', () => ({API: {
  getAllWallets: harness.getAllWallets,
  selectWallet: harness.selectWallet,
  verifyWalletPassword: harness.verifyWalletPassword,
}}))
vi.mock('@renderer/components/ui/Toast', () => ({toast: {error: vi.fn()}}))
vi.mock('../../src/renderer/src/hooks/useShieldedAddresses', () => ({
  startShieldedSyncWithAddressPool: harness.startShieldedSync,
}))

import {useLogin} from '../../src/renderer/src/hooks/useLogin'

function render(): UseLoginReturn {
  harness.index = 0
  return useLogin()
}

function commitEffects(): void {
  for (const effect of harness.pendingEffects.splice(0)) effect()
}

async function flushPromises(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

beforeEach(() => {
  for (const effect of harness.effects) effect?.cleanup?.()
  harness.states = []
  harness.callbacks = []
  harness.effects = []
  harness.pendingEffects = []
  harness.getAllWallets.mockReset().mockResolvedValue([{walletId: 'wallet-1', network: 'testnet', selected: true}])
  harness.selectWallet.mockReset().mockResolvedValue(undefined)
  harness.verifyWalletPassword.mockReset().mockResolvedValue(true)
  harness.startShieldedSync.mockReset().mockResolvedValue(undefined)
})

describe('login wallet selection', () => {
  it('does not select the wallet in the backend before the password is verified', async () => {
    render()
    commitEffects()
    await flushPromises()

    const loaded = render()
    expect(loaded.wallets).toHaveLength(1)
    expect(loaded.selectedWalletId).toBe('wallet-1')
    expect(harness.selectWallet).not.toHaveBeenCalled()

    harness.verifyWalletPassword.mockResolvedValueOnce(false)
    loaded.setPassword('wrong')
    expect(await render().login()).toBe(false)
    expect(harness.selectWallet).not.toHaveBeenCalled()

    harness.verifyWalletPassword.mockResolvedValueOnce(true)
    render().setPassword('correct')
    expect(await render().login()).toBe(true)
    expect(harness.verifyWalletPassword).toHaveBeenLastCalledWith('wallet-1', 'correct')
    expect(harness.selectWallet).toHaveBeenCalledWith('wallet-1')
    expect(harness.selectWallet.mock.invocationCallOrder[0])
      .toBeGreaterThan(harness.verifyWalletPassword.mock.invocationCallOrder[1])
  })
})
