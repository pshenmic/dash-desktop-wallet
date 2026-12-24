import { useCallback, useSyncExternalStore } from 'react'

const LS_BALANCE_VISIBLE = 'wallet.balance.visible'

function readVisibility(): boolean {
  try {
    const saved = localStorage.getItem(LS_BALANCE_VISIBLE)
    return saved === null ? true : saved === 'true'
  } catch {
    return true
  }
}

let visible = readVisibility()
let launchPreferenceApplied = false
let listeners: Array<() => void> = []

function emit(): void {
  for (const l of listeners) l()
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener)
  return () => {
    listeners = listeners.filter((l) => l !== listener)
  }
}

function getSnapshot(): boolean {
  return visible
}

export function setBalanceVisibility(next: boolean): void {
  if (visible === next) return
  visible = next
  try {
    localStorage.setItem(LS_BALANCE_VISIBLE, String(next))
  } catch {}
  emit()
}

export function applyHideBalancesOnLaunch(hideBalancesOnLaunch: boolean): void {
  if (launchPreferenceApplied) return
  launchPreferenceApplied = true
  if (hideBalancesOnLaunch) {
    setBalanceVisibility(false)
  }
}

export function resetLaunchBalanceVisibilityFlag(): void {
  launchPreferenceApplied = false
}

export function useBalanceVisibility(): {
  isBalanceVisible: boolean
  toggleBalanceVisibility: () => void
  setBalanceVisible: (next: boolean) => void
} {
  const isBalanceVisible = useSyncExternalStore(subscribe, getSnapshot)
  const toggleBalanceVisibility = useCallback(() => setBalanceVisibility(!visible), [])
  const setBalanceVisible = useCallback((next: boolean) => setBalanceVisibility(next), [])
  return { isBalanceVisible, toggleBalanceVisibility, setBalanceVisible }
}
