import { useMemo } from 'react'
import { PercentIcon, ServerIcon, Text, WalletIcon } from '@renderer/components/dash-ui-kit-extended'
import { CircleProcessIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { FIAT_APPROX_PREFIX } from '@renderer/constants/balance'
import {
  MASTERNODE_OVERVIEW_CARD_CLASS,
  MASTERNODE_OVERVIEW_GRID_CLASS,
  MASTERNODE_OVERVIEW_SKELETON_CLASS,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP } from '@renderer/constants/surfaces'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodes } from '@renderer/hooks/useMasternodes'
import { useMasternodeStats } from '@renderer/hooks/useMasternodeStats'
import { useNow } from '@renderer/hooks/useNow'
import type { MasternodesOverviewProps } from '@renderer/types/MasternodeStats'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import {
  formatApyPercent,
  formatCompactCount,
  formatLastRewardSubtitle,
  formatNetworkNodesSubtitle,
  formatPayoutCadenceSubtitle,
  formatWalletNodeCountsSubtitle,
  summarizeWalletMasternodes,
} from '@renderer/utils/masternodeStatsView'

export default function MasternodesOverview({ walletId }: MasternodesOverviewProps): React.JSX.Element {
  const { nodes } = useMasternodes(walletId)
  const { stats, loading: statsLoading } = useMasternodeStats(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const now = useNow()

  const summary = useMemo(
    () => summarizeWalletMasternodes(nodes, walletAddresses),
    [nodes, walletAddresses],
  )

  if (statsLoading && stats === null) {
    return (
      <section
        aria-label={MASTERNODE_STATS_OVERVIEW_COPY.loadingLabel}
        className={MASTERNODE_OVERVIEW_GRID_CLASS}
      >
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className={MASTERNODE_OVERVIEW_SKELETON_CLASS} />
        ))}
      </section>
    )
  }

  const stakeFiat = rateReady ? `${FIAT_APPROX_PREFIX}${formatFiat(summary.totalStakeDuffs)}` : null
  const rewardsFiat = stats !== null && rateReady
    ? `${FIAT_APPROX_PREFIX}${formatFiat(stats.walletRewardsDuffs)}`
    : null

  return (
    <section
      aria-label={MASTERNODE_STATS_OVERVIEW_COPY.regionLabel}
      className={MASTERNODE_OVERVIEW_GRID_CLASS}
    >
      <div className={MASTERNODE_OVERVIEW_CARD_CLASS}>
        <div className={'flex items-center gap-2'}>
          <span className={ICON_CHIP}>
            <WalletIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.stakeTitle}
          </Text>
        </div>
        <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
          <Text size={18} weight={'extrabold'} color={'brand'} className={'leading-tight'}>
            <SensitiveValue hidden={!isBalanceVisible} size={'compact'} tone={'default'}>
              {formatStakeDashLabel(summary.totalStakeDuffs)}
            </SensitiveValue>
          </Text>
          {stakeFiat !== null && (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
              <SensitiveValue hidden={!isBalanceVisible} size={'subtext'}>
                {stakeFiat}
              </SensitiveValue>
            </Text>
          )}
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
          {formatWalletNodeCountsSubtitle(summary)}
        </Text>
      </div>

      <div className={MASTERNODE_OVERVIEW_CARD_CLASS}>
        <div className={'flex items-center gap-2'}>
          <span className={ICON_CHIP}>
            <CircleProcessIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.rewardsTitle}
          </Text>
        </div>
        <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
          <Text size={18} weight={'extrabold'} color={'blue-mint'} className={'leading-tight'}>
            {stats !== null ? (
              <SensitiveValue hidden={!isBalanceVisible} size={'compact'} tone={'accent'}>
                {formatStakeDashLabel(stats.walletRewardsDuffs)}
              </SensitiveValue>
            ) : MASTERNODE_STATS_PLACEHOLDER}
          </Text>
          {rewardsFiat !== null && (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
              <SensitiveValue hidden={!isBalanceVisible} size={'subtext'}>
                {rewardsFiat}
              </SensitiveValue>
            </Text>
          )}
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
          {formatLastRewardSubtitle(stats, now)}
        </Text>
      </div>

      <div className={MASTERNODE_OVERVIEW_CARD_CLASS}>
        <div className={'flex items-center gap-2'}>
          <span className={ICON_CHIP}>
            <PercentIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.apyTitle}
          </Text>
        </div>
        <div className={'flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums'}>
          <span className={'inline-flex items-baseline gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort}
            </Text>
            <Text size={18} weight={'extrabold'} color={'brand'} className={'leading-tight'}>
              {formatApyPercent(stats?.regularApyPercent)}
            </Text>
          </span>
          <span className={'inline-flex items-baseline gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort}
            </Text>
            <Text size={18} weight={'extrabold'} color={'blue-mint'} className={'leading-tight'}>
              {formatApyPercent(stats?.evoApyPercent)}
            </Text>
          </span>
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
          {formatPayoutCadenceSubtitle(stats?.payoutIntervalSeconds, stats?.payoutIntervalBlocks)}
        </Text>
      </div>

      <div className={MASTERNODE_OVERVIEW_CARD_CLASS}>
        <div className={'flex items-center gap-2'}>
          <span className={ICON_CHIP}>
            <ServerIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.networkTitle}
          </Text>
        </div>
        <div className={'flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums'}>
          <Text size={18} weight={'extrabold'} color={'brand'} className={'leading-tight'}>
            {stats !== null
              ? `${formatCompactCount(stats.enabled)} / ${formatCompactCount(stats.total)}`
              : MASTERNODE_STATS_PLACEHOLDER}
          </Text>
          {stats !== null && (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
              {MASTERNODE_STATS_OVERVIEW_COPY.activeSuffix}
            </Text>
          )}
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-tight'}>
          {formatNetworkNodesSubtitle(stats)}
        </Text>
      </div>
    </section>
  )
}
