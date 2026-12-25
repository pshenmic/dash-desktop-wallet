import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowIcon, Button, ServerIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { FIAT_APPROX_PREFIX } from '@renderer/constants/balance'
import { MASTERNODE_PARAMS, MASTERNODES_ROUTE } from '@renderer/constants/masternodes'
import {
  MASTERNODE_DASHBOARD_CARD_COPY,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodes } from '@renderer/hooks/useMasternodes'
import { useMasternodeStats } from '@renderer/hooks/useMasternodeStats'
import { useNow } from '@renderer/hooks/useNow'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import {
  formatDashboardNodeCountsSubtitle,
  formatLastRewardSubtitle,
  formatNetworkApySummary,
  formatPayoutCadenceSubtitle,
  summarizeWalletMasternodes,
} from '@renderer/utils/masternodeStatsView'
import DashboardHeading from './DashboardHeading'

function MasternodesCardContent({ walletId }: { walletId: string }): React.JSX.Element {
  const navigate = useNavigate()
  const { nodes, discovered, loading: nodesLoading } = useMasternodes(walletId)
  const { stats, loading: statsLoading } = useMasternodeStats(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const now = useNow()

  const summary = useMemo(
    () => summarizeWalletMasternodes(nodes, walletAddresses),
    [nodes, walletAddresses],
  )

  const hasNodes = summary.totalCount > 0
  const initialLoading = nodesLoading && !discovered && !hasNodes
  const stakeFiat = rateReady ? `${FIAT_APPROX_PREFIX}${formatFiat(summary.totalStakeDuffs)}` : null
  const rewardsFiat = stats !== null && rateReady
    ? `${FIAT_APPROX_PREFIX}${formatFiat(stats.walletRewardsDuffs)}`
    : null

  return (
    <div className={`relative overflow-hidden flex flex-col gap-3 lg:col-span-2 ${SURFACE_PANEL} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_40px_0_rgba(12,28,51,0.14)]`}>
      <div className={'absolute -top-14 -right-8 size-36 rounded-full bg-dash-brand/8 dark:bg-dash-mint/6 blur-3xl pointer-events-none'} />
      <div className={'relative flex items-center justify-between gap-3'}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP}>
            <ServerIcon size={14} color={'currentColor'} />
          </span>
          <DashboardHeading>{MASTERNODE_DASHBOARD_CARD_COPY.title}</DashboardHeading>
        </div>
        <button
          type={'button'}
          onClick={() => navigate(MASTERNODES_ROUTE)}
          className={'group flex items-center gap-1.5 cursor-pointer hover:opacity-80 transition-opacity duration-200'}
        >
          <Text size={12} weight={'medium'} color={'blue-mint'}>
            {MASTERNODE_DASHBOARD_CARD_COPY.viewAll}
          </Text>
          <ArrowIcon
            size={9}
            className={'dash-text-primary rotate-180 transition-transform duration-200 group-hover:translate-x-0.5'}
            color={'currentColor'}
          />
        </button>
      </div>

      {hasNodes ? (
        <div className={'relative grid grid-cols-1 gap-4 sm:grid-cols-3'}>
          <div className={'flex flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.yourStake}
            </Text>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%]'}>
                <SensitiveValue
                  hidden={!isBalanceVisible}
                  size={'card'}
                  label={MASTERNODE_DASHBOARD_CARD_COPY.stakeHiddenLabel}
                >
                  {formatStakeDashLabel(summary.totalStakeDuffs)}
                </SensitiveValue>
              </Text>
              {stakeFiat !== null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  <SensitiveValue hidden={!isBalanceVisible} size={'subtext'}>
                    {stakeFiat}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%]'}>
              {formatDashboardNodeCountsSubtitle(summary)}
            </Text>
          </div>

          <div className={'flex flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.earnedRewards}
            </Text>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'blue-mint'} className={'leading-[140%]'}>
                {stats !== null ? (
                  <SensitiveValue
                    hidden={!isBalanceVisible}
                    size={'card'}
                    tone={'accent'}
                    label={MASTERNODE_DASHBOARD_CARD_COPY.rewardsHiddenLabel}
                  >
                    {formatStakeDashLabel(stats.walletRewardsDuffs)}
                  </SensitiveValue>
                ) : MASTERNODE_STATS_PLACEHOLDER}
              </Text>
              {rewardsFiat !== null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  <SensitiveValue hidden={!isBalanceVisible} size={'subtext'}>
                    {rewardsFiat}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%]'}>
              {formatLastRewardSubtitle(stats, now)}
            </Text>
          </div>

          <div className={'flex flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.networkApy}
            </Text>
            <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%] tabular-nums'}>
              {formatNetworkApySummary(stats)}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%]'}>
              {formatPayoutCadenceSubtitle(stats?.payoutIntervalSeconds, stats?.payoutIntervalBlocks)}
            </Text>
          </div>
        </div>
      ) : (
        <div className={'relative flex flex-col gap-3 sm:flex-row! sm:items-center! sm:justify-between!'}>
          <div className={'flex flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.networkApy}
            </Text>
            <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%] tabular-nums'}>
              {statsLoading && stats === null
                ? MASTERNODE_STATS_PLACEHOLDER
                : formatNetworkApySummary(stats)}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%]'}>
              {initialLoading
                ? MASTERNODE_DASHBOARD_CARD_COPY.loadingDescription
                : stats !== null
                  ? `${MASTERNODE_STATS_OVERVIEW_COPY.regularNodesLabel} / ${MASTERNODE_STATS_OVERVIEW_COPY.evoNodesLabel} · ${formatPayoutCadenceSubtitle(stats.payoutIntervalSeconds, stats.payoutIntervalBlocks)}`
                  : MASTERNODE_DASHBOARD_CARD_COPY.emptyDescription}
            </Text>
          </div>
          {!initialLoading && (
            <div className={'flex shrink-0 items-center gap-2'}>
              <Button
                type={'button'}
                colorScheme={'lightBlue-mint'}
                size={'compact'}
                onClick={() => navigate(MASTERNODES_ROUTE)}
              >
                {MASTERNODE_DASHBOARD_CARD_COPY.importButton}
              </Button>
              <Button
                type={'button'}
                colorScheme={'primary'}
                size={'compact'}
                onClick={() => navigate(`${MASTERNODES_ROUTE}?${MASTERNODE_PARAMS.register}=1`)}
              >
                {MASTERNODE_DASHBOARD_CARD_COPY.registerButton}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function MasternodesCard(): React.JSX.Element | null {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId ?? null
  if (walletId === null) return null
  return <MasternodesCardContent walletId={walletId} />
}
