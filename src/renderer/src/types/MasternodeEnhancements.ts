import type { MasternodeDto, MasternodeRewardItemDto, MasternodeRewardsSummaryDto } from '@renderer/api/types'

export interface WatchMasternodeModalProps {
  walletId: string
  open: boolean
  onClose: () => void
  onAdded?: (proTxHash: string) => void
}

export interface WithdrawAllRewardsModalProps {
  walletId: string
  open: boolean
  onClose: () => void
  summary: MasternodeRewardsSummaryDto | null
  preselectedProTxHash?: string | null
}

export interface RewardsHistoryCardProps {
  walletId: string
  node: MasternodeDto
  rewardItem: MasternodeRewardItemDto | null
  onWithdraw: () => void
}

export interface KeyRotationModalProps {
  walletId: string
  node: MasternodeDto
  open: boolean
  onClose: () => void
}

export interface SharedMaintenanceCardProps {
  walletId: string
  node: MasternodeDto
}
