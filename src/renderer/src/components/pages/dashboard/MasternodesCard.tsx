import { useNavigate } from 'react-router-dom'
import { ArrowIcon, Button, ServerIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { FIAT_APPROX_PREFIX } from '@renderer/constants/balance'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import { MASTERNODE_PARAMS, MASTERNODES_ROUTE } from '@renderer/constants/masternodes'
import {
  MASTERNODE_DASHBOARD_CARD_COPY,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  TRACKED_WATCH_ONLY_BADGE_CLASS,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodePortfolio } from '@renderer/hooks/useMasternodePortfolio'
import type { MasternodesCardContentProps } from '@renderer/types/MasternodeStats'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import {
  formatDashboardNodeCountsSubtitle,
  formatLastRewardSubtitle,
  formatNetworkApySummary,
  formatNextCycleSubtitle,
} from '@renderer/utils/masternodeStatsView'
import DashboardHeading from './DashboardHeading'

function MasternodesCardContent({ walletId }: MasternodesCardContentProps): React.JSX.Element {
  const navigate = useNavigate()
  const {
    discovered,
    nodesLoading,
    stats,
    statsLoading,
    summary,
    projection,
    nextPayout,
    now,
  } = useMasternodePortfolio(walletId, { resolveTenure: false })
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible

  const hasNodes = summary.totalCount > 0
  const initialLoading = nodesLoading && !discovered && !hasNodes
  const stakeFiat = rateReady ? `${FIAT_APPROX_PREFIX}${formatFiat(summary.effectiveStakeDuffs)}` : null
  const rewardsFiat = stats !== null && rateReady
    ? `${FIAT_APPROX_PREFIX}${formatFiat(stats.walletRewardsDuffs)}`
    : null
  const projectedFiat = stats !== null && rateReady
    ? `${FIAT_APPROX_PREFIX}${formatFiat(projection.monthlyDuffs)}`
    : null
  const statusDotClassName = summary.bannedCount > 0
    ? 'bg-dash-orange'
    : summary.activeCount > 0
      ? 'bg-[#4fc24f] dark:bg-dash-mint'
      : 'bg-dash-primary-dark-blue/20 dark:bg-white/20'
  const nextPayoutToneClass = nextPayout.kind === 'paused'
    ? 'text-amber-700! dark:text-dash-orange!'
    : ''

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
        <div className={'relative grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'}>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex flex-wrap items-center gap-1.5'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
                {MASTERNODE_DASHBOARD_CARD_COPY.yourStake}
              </Text>
              {summary.isWatchOnlyPortfolio && (
                <span className={TRACKED_WATCH_ONLY_BADGE_CLASS}>
                  {MASTERNODE_STATS_OVERVIEW_COPY.trackedWatchOnlyBadge}
                </span>
              )}
            </div>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%]'}>
                <SensitiveValue
                  hidden={hidden}
                  size={'card'}
                  label={MASTERNODE_DASHBOARD_CARD_COPY.stakeHiddenLabel}
                >
                  {formatStakeDashLabel(summary.effectiveStakeDuffs)}
                </SensitiveValue>
              </Text>
              {stakeFiat !== null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {stakeFiat}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <div className={'flex items-center gap-1.5'}>
              <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${statusDotClassName}`} />
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%] tabular-nums'}>
                {formatDashboardNodeCountsSubtitle(summary)}
              </Text>
            </div>
          </div>

          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.totalEarned}
            </Text>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'blue-mint'} className={'leading-[140%]'}>
                {stats !== null ? (
                  <SensitiveValue
                    hidden={hidden}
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
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {rewardsFiat}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%] tabular-nums'}>
              {formatLastRewardSubtitle(stats, now)}
            </Text>
          </div>

          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.projectedMonthly}
            </Text>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%]'}>
                {stats !== null ? (
                  <SensitiveValue
                    hidden={hidden}
                    size={'card'}
                    label={MASTERNODE_DASHBOARD_CARD_COPY.projectedHiddenLabel}
                  >
                    {projection.monthlyDashLabel}
                  </SensitiveValue>
                ) : MASTERNODE_STATS_PLACEHOLDER}
              </Text>
              {projectedFiat !== null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {projectedFiat}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%] tabular-nums'}>
              {stats !== null ? (
                <>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {`${projection.yearlyDashLabel}${MASTERNODE_STATS_OVERVIEW_COPY.compactYearlySuffix}`}
                  </SensitiveValue>
                  {`${MASTERNODE_META_SEPARATOR}${projection.apyLabel}`}
                </>
              ) : MASTERNODE_STATS_OVERVIEW_COPY.syncingNetworkApy}
            </Text>
          </div>

          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {MASTERNODE_DASHBOARD_CARD_COPY.nextPayout}
            </Text>
            <Text
              size={20}
              weight={'extrabold'}
              color={'brand'}
              className={`leading-[140%] tabular-nums ${nextPayoutToneClass}`}
            >
              {nextPayout.primary}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[150%] tabular-nums'}>
              {nextPayout.secondary}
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
                  ? `${MASTERNODE_STATS_OVERVIEW_COPY.regularNodesLabel} / ${MASTERNODE_STATS_OVERVIEW_COPY.evoNodesLabel}${MASTERNODE_META_SEPARATOR}${formatNextCycleSubtitle(stats.payoutIntervalSeconds, stats.payoutIntervalBlocks)}`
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
