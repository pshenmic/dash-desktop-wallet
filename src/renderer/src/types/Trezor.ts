import type { Network, WalletDto } from '@renderer/api/types'

export interface HardwareWalletsSectionProps {
  walletId: string | null
  network: Network | null
  wallets: WalletDto[]
  onPaired?: (walletId: string) => void
}

export type TrezorPassphraseProblem = 'tooLong' | 'nul' | 'mismatch'

export function isHardwareWallet(wallet: WalletDto | null | undefined): boolean {
  return Boolean(wallet?.isWatchOnly && wallet?.deviceType != null)
}
