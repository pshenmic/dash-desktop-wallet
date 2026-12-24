import { Network } from './Network'
import { HardwareDeviceType } from './Trezor'

export interface Wallet {
  walletId: string
  network: Network
  label: string | null
  encryptedMnemonic: string
  selected: boolean
  platformXpub: string | null
  coreXpub: string | null
  dashPayXpub: string | null
  deviceType?: HardwareDeviceType | null
  deviceFingerprint?: string | null
  isWatchOnly?: boolean
}
