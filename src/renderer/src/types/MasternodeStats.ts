import type { MasternodeStatsDto } from '@renderer/api/types'
import type { MasternodesTab } from '@renderer/enums/Masternodes'
import type { NodeCardProps, NodeTableRowProps } from './MasternodeNodes'
import type { NodesTabProps } from './MasternodeScreens'
import type { SharedTabProps } from './SharedRegistration'

export interface MasternodesOverviewProps {
  walletId: string
  onRegister: () => void
  onParticipate: () => void
  onImport: () => void
  onSelectTab: (tab: MasternodesTab) => void
}

export type ActiveNetworkTooltipRowTone = 'active' | 'banned' | 'total' | 'muted'

export interface ActiveNetworkTooltipRow {
  label: string
  value: string
  tone: ActiveNetworkTooltipRowTone
  dividerBefore?: boolean
}

export interface ActiveNetworkTooltipContentProps {
  stats: MasternodeStatsDto | null
}

export interface MasternodesHeroArtProps {
  nodeType: 'Regular' | 'Evo'
}

export interface MasternodesSummaryRowProps {
  label: string
  count: number
  dotClassName: string
  onClick: () => void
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
