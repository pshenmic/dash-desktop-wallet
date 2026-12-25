import type { NodeCardProps, NodeTableRowProps } from './MasternodeNodes'
import type { NodesTabProps } from './MasternodeScreens'
import type { SharedTabProps } from './SharedRegistration'

export interface MasternodesOverviewProps {
  walletId: string
}

export interface MasternodeWalletSummary {
  soloCount: number
  sharedCount: number
  totalCount: number
  activeCount: number
  bannedCount: number
  watchOnlyCount: number
  soloStakeDuffs: bigint
  sharedStakeDuffs: bigint
  totalStakeDuffs: bigint
}

export interface MasternodesNodeRowProps extends NodeTableRowProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesNodeCardProps extends NodeCardProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesNodesTabProps extends NodesTabProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}

export interface MasternodesSharedTabProps extends SharedTabProps {
  onRemoveImportedKeys?: (proTxHash: string) => void
}
