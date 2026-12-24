import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { API } from '@renderer/api'
import type { DisplayUnit, Network } from '@renderer/api/types'
import { displayUnitLabel, formatAmountInUnit, isDisplayUnit, type FormatDisplayAmountOptions } from '@renderer/utils/displayUnits'

interface DisplayUnitContextValue {
  displayUnit: DisplayUnit
  setDisplayUnit: (unit: DisplayUnit) => Promise<void>
  unitLabel: (network?: Network | null) => string
  formatAmount: (duffs: bigint, network?: Network | null, options?: FormatDisplayAmountOptions) => string
}

const DisplayUnitContext = createContext<DisplayUnitContextValue>({
  displayUnit: 'DASH',
  setDisplayUnit: async () => {},
  unitLabel: (network = 'mainnet') => displayUnitLabel('DASH', network),
  formatAmount: (duffs, network = 'mainnet', options) => formatAmountInUnit(duffs, 'DASH', network, options),
})

export function DisplayUnitProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [displayUnit, setDisplayUnitState] = useState<DisplayUnit>('DASH')

  useEffect(() => {
    let cancelled = false
    API.getPreferences()
      .then((prefs) => {
        if (!cancelled && isDisplayUnit(prefs.general.displayUnit)) {
          setDisplayUnitState(prefs.general.displayUnit)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const setDisplayUnit = useCallback(async (next: DisplayUnit): Promise<void> => {
    setDisplayUnitState(next)
    await API.setDisplayUnit(next)
  }, [])

  const unitLabel = useCallback(
    (network: Network | null = 'mainnet') => displayUnitLabel(displayUnit, network),
    [displayUnit],
  )

  const formatAmount = useCallback(
    (duffs: bigint, network: Network | null = 'mainnet', options?: FormatDisplayAmountOptions) =>
      formatAmountInUnit(duffs, displayUnit, network, options),
    [displayUnit],
  )

  const value = useMemo<DisplayUnitContextValue>(
    () => ({ displayUnit, setDisplayUnit, unitLabel, formatAmount }),
    [displayUnit, setDisplayUnit, unitLabel, formatAmount],
  )

  return <DisplayUnitContext.Provider value={value}>{children}</DisplayUnitContext.Provider>
}

export function useDisplayUnit(): DisplayUnitContextValue {
  return useContext(DisplayUnitContext)
}
