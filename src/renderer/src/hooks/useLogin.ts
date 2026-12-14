import { useState, useCallback, useEffect } from 'react'
import { API } from '@renderer/api'
import { WalletDto } from '@renderer/api/types'
import { toast } from '@renderer/components/ui/Toast'
import { useAuth } from '@renderer/contexts/AuthContext'
import { startShieldedSyncWithAddressPool } from '@renderer/hooks/useShieldedAddresses'
import { getErrorMessage } from '@renderer/utils/error'

export interface UseLoginReturn {
  wallets: WalletDto[]
  isLoading: boolean
  selectedWalletId: string | null
  setSelectedWalletId: (id: string) => void
  password: string
  setPassword: (pw: string) => void
  hasError: boolean
  login: () => Promise<boolean>
}

export function useLogin(): UseLoginReturn {
  const { status, refreshStatus } = useAuth()
  const [wallets, setWallets] = useState<WalletDto[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null)
  const [password, setPasswordState] = useState('')
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    if (!selectedWalletId || status?.selectedWalletId === selectedWalletId) return
    API.selectWallet(selectedWalletId)
      .then(() => refreshStatus())
      .catch((error) => toast.error(`**Could not select wallet** Try again. ${getErrorMessage(error)}`))
  }, [selectedWalletId, status?.selectedWalletId, refreshStatus])

  useEffect(() => {
    setIsLoading(true)
    API.getAllWallets()
      .then((result) => {
        const raw = result as WalletDto[]
        if (!Array.isArray(raw) || raw.length === 0) return
        setWallets(raw)

        const defaultWallet = raw.find((w) => w.selected)
        setSelectedWalletId(defaultWallet?.walletId ?? raw[0].walletId)
      })
      .catch(() => {
      })
      .finally(() => setIsLoading(false))
  }, [])

  const setPassword = useCallback((pw: string) => {
    setPasswordState(pw)
    setHasError(false)
  }, [])

  const login = useCallback(async (): Promise<boolean> => {
    if (!selectedWalletId || !password) {
      setHasError(true)
      return false
    }

    const isValid = await API.verifyWalletPassword(selectedWalletId, password).catch(error => {
      console.log('Password failed to verify', error)
    })

    if (!isValid) {
      setHasError(true)
      return false
    }

    startShieldedSyncWithAddressPool(selectedWalletId, password).catch(() => {})

    return true
  }, [selectedWalletId, password])

  return {
    wallets,
    isLoading,
    selectedWalletId,
    setSelectedWalletId,
    password,
    setPassword,
    hasError,
    login
  }
}
