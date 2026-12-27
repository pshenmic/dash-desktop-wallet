import { useCallback, useSyncExternalStore } from 'react'
import { DEFAULT_AMOUNT_INPUT_MODE, LS_AMOUNT_INPUT_MODE } from '@renderer/constants/amountInput'
import { AmountInputMode } from '@renderer/enums/AmountInputMode'
import type { UseAmountInputModeResult } from '@renderer/types/AmountInput'
import { useFiat } from './useFiat'

function readStoredMode(): AmountInputMode {
  try {
    const stored = localStorage.getItem(LS_AMOUNT_INPUT_MODE)
    if (stored === AmountInputMode.Dash || stored === AmountInputMode.Fiat) {
      return stored
    }
    return DEFAULT_AMOUNT_INPUT_MODE
  } catch {
    return DEFAULT_AMOUNT_INPUT_MODE
  }
}

function persistMode(next: AmountInputMode): void {
  try {
    localStorage.setItem(LS_AMOUNT_INPUT_MODE, next)
  } catch {
    return
  }
}

let preferredMode: AmountInputMode = readStoredMode()
let listeners: Array<() => void> = []

function emit(): void {
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener)
  return () => {
    listeners = listeners.filter(item => item !== listener)
  }
}

function getSnapshot(): AmountInputMode {
  return preferredMode
}

export function setAmountInputMode(next: AmountInputMode): void {
  if (preferredMode === next) return
  preferredMode = next
  persistMode(next)
  emit()
}

export function useAmountInputMode(forceDash = false): UseAmountInputModeResult {
  const { rateReady } = useFiat()
  const activePreferredMode = useSyncExternalStore(subscribe, getSnapshot)

  const canToggle = rateReady && !forceDash
  const mode = canToggle ? activePreferredMode : AmountInputMode.Dash
  const isFiat = mode === AmountInputMode.Fiat

  const setMode = useCallback((next: AmountInputMode) => {
    setAmountInputMode(next)
  }, [])

  const toggleMode = useCallback(() => {
    if (!canToggle) return
    setAmountInputMode(mode === AmountInputMode.Fiat ? AmountInputMode.Dash : AmountInputMode.Fiat)
  }, [canToggle, mode])

  return {
    preferredMode: activePreferredMode,
    mode,
    isFiat,
    canToggle,
    setMode,
    toggleMode,
  }
}
