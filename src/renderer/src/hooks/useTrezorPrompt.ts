import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { API } from '@renderer/api'
import type { TrezorPromptState, WalletDto } from '@renderer/api/types'
import { TREZOR_PROMPT_POLL_MS } from '@renderer/constants/trezor'
import { isHardwareWallet } from '@renderer/types/Trezor'
import { useWallets } from './useWallets'

const IDLE_STATE: TrezorPromptState = {
  active: false,
  operationId: null,
  operation: null,
  promptId: null,
  kind: null,
  deviceModel: null,
  deviceLabel: null,
  address: null,
  message: null,
  deadlineMs: null,
  error: null,
}

let snapshot: TrezorPromptState = IDLE_STATE
let listeners: Array<() => void> = []
let pollTimer: ReturnType<typeof setInterval> | null = null
let activePollingCount = 0

function sameState(a: TrezorPromptState, b: TrezorPromptState): boolean {
  return a.active === b.active
    && a.operationId === b.operationId
    && a.operation === b.operation
    && a.promptId === b.promptId
    && a.kind === b.kind
    && a.deviceModel === b.deviceModel
    && a.deviceLabel === b.deviceLabel
    && a.address === b.address
    && a.message === b.message
    && a.deadlineMs === b.deadlineMs
    && a.error === b.error
}

function emit(): void {
  for (const listener of listeners) listener()
}

export async function refreshTrezorPromptState(): Promise<TrezorPromptState> {
  try {
    const next = await API.getTrezorPromptState()
    if (!sameState(snapshot, next)) {
      snapshot = next
      emit()
    }
    return next
  } catch {
    return snapshot
  }
}

export function startTrezorPromptPolling(): void {
  activePollingCount += 1
  if (pollTimer == null) {
    void refreshTrezorPromptState()
    pollTimer = setInterval(() => {
      void refreshTrezorPromptState()
    }, TREZOR_PROMPT_POLL_MS)
  }
}

export function stopTrezorPromptPolling(): void {
  activePollingCount = Math.max(0, activePollingCount - 1)
  if (activePollingCount === 0 && pollTimer != null) {
    clearInterval(pollTimer)
    pollTimer = null
    void refreshTrezorPromptState()
  }
}

export async function withTrezorPromptPolling<T>(fn: () => Promise<T>): Promise<T> {
  startTrezorPromptPolling()
  try {
    return await fn()
  } finally {
    stopTrezorPromptPolling()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener)
  return () => {
    listeners = listeners.filter(item => item !== listener)
  }
}

export function useTrezorPromptState(): TrezorPromptState {
  useEffect(() => {
    void refreshTrezorPromptState()
  }, [])
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function useActiveHardwareWallet(walletId: string | null | undefined): {
  wallet: WalletDto | null
  isHardware: boolean
} {
  const wallets = useWallets()
  return useMemo(() => {
    const wallet = walletId ? wallets.find(w => w.walletId === walletId) ?? null : null
    return { wallet, isHardware: isHardwareWallet(wallet) }
  }, [wallets, walletId])
}
