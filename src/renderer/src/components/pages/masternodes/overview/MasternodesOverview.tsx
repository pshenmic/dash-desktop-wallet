import { Button, InfoTooltip, ServerIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import {
  CalendarIconHighlighted,
  EvoNodeLayersIcon,
  InfoBadgeIcon,
  MasternodeCubeIcon,
  PercentIcon,
  RewardsCoinIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import MasternodeTypeIcon from '@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { OVERVIEW_HERO_ART } from '@renderer/constants/dashPayOverview'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_OVERVIEW_ANALYTICS_SPLIT_CLASS,
  MASTERNODE_OVERVIEW_CHART_SKELETON_CLASS,
  MASTERNODE_OVERVIEW_GRID_CLASS,
  MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS,
  MASTERNODE_OVERVIEW_HERO_FRAME_CLASS,
  MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS,
  MASTERNODE_OVERVIEW_KPI_GRID_CLASS,
  MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  TRACKED_WATCH_ONLY_BADGE_CLASS,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodePortfolio } from '@renderer/hooks/useMasternodePortfolio'
import type { MasternodesHeroArtProps, MasternodesOverviewProps } from '@renderer/types/MasternodeStats'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import {
  formatActiveNetworkBreakdown,
  formatActiveNetworkCounts,
  formatApyPercent,
  formatLastRewardSubtitle,
  formatNextCycleSubtitle,
  formatWalletNodeCountsSubtitle,
  resolveOverviewHeroNodeType,
} from '@renderer/utils/masternodeStatsView'
import PortfolioInsightsCard, { ActiveNetworkTooltipContent } from './PortfolioInsightsCard'
import PortfolioRewardsChart from './PortfolioRewardsChart'
import YieldMixCard from './YieldMixCard'

export { ActiveNetworkTooltipContent }

function HeroArt({ nodeType }: MasternodesHeroArtProps): React.JSX.Element {
  return (
    <div aria-hidden={'true'} className={MASTERNODE_OVERVIEW_HERO_FRAME_CLASS}>
      <div className={OVERVIEW_HERO_ART.ring} />
      <div className={OVERVIEW_HERO_ART.tile}>
        <span className={OVERVIEW_HERO_ART.tileInner}>
          <MasternodeTypeIcon type={nodeType} size={'md'} />
        </span>
      </div>
      <span className={`${OVERVIEW_HERO_ART.chip} -top-1 -right-1 border border-dash-primary-dark-blue/8 text-dash-primary-dark-blue/75 shadow-[0_4px_14px_0_rgba(12,28,51,0.08)] dark:border-white/12 dark:text-white/80`}>
        <MasternodeCubeIcon size={16} color={'currentColor'} />
      </span>
      <span className={`${OVERVIEW_HERO_ART.chip} -bottom-1 -left-1 border border-dash-primary-dark-blue/8 text-dash-brand shadow-[0_4px_14px_0_rgba(12,28,51,0.08)] dark:border-white/12 dark:text-dash-mint`}>
        <EvoNodeLayersIcon size={16} color={'currentColor'} />
      </span>
    </div>
  )
}

export default function MasternodesOverview({
  walletId,
  onRegister,
  onParticipate,
  onImport,
  onSelectTab,
  onOpenNode,
}: MasternodesOverviewProps): React.JSX.Element {
  const {
    nodes,
    discovered,
    nodesLoading,
    stats,
    statsLoading,
    coreTransactions,
    transactionsLoading,
    summary,
    projection,
    nextPayout,
    yieldMix,
    topNode,
    tenure,
    now,
  } = useMasternodePortfolio(walletId)
  const { format: formatFiat, rateReady, currency } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible

  if ((statsLoading && stats === null && nodes.length === 0) || (nodesLoading && !discovered && nodes.length === 0)) {
    return (
      <div
        role={'status'}
        aria-label={MASTERNODE_STATS_OVERVIEW_COPY.loadingLabel}
        className={'flex flex-col gap-4'}
      >
        <div className={MASTERNODE_OVERVIEW_KPI_GRID_CLASS}>
          <div className={MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS} />
          <div className={MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS} />
          <div className={MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS} />
          <div className={MASTERNODE_OVERVIEW_KPI_SKELETON_CLASS} />
        </div>
        <div className={MASTERNODE_OVERVIEW_CHART_SKELETON_CLASS} />
      </div>
    )
  }

  if (nodes.length === 0) {
    const heroNodeType = resolveOverviewHeroNodeType(nodes)
    const networkBreakdown = formatActiveNetworkBreakdown(stats)
    return (
      <div aria-label={MASTERNODE_STATS_OVERVIEW_COPY.regionLabel} className={MASTERNODE_OVERVIEW_GRID_CLASS}>
        <section className={'relative overflow-hidden flex min-h-[15rem] flex-col gap-3 rounded-[.9375rem] dash-block-3 p-6'}>
          <div className={'absolute inset-0 pointer-events-none dark:hidden bg-[linear-gradient(to_right,rgba(12,28,51,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(12,28,51,0.03)_1px,transparent_1px)] bg-[size:2.5rem_2.5rem]'} />
          <div className={'absolute inset-0 pointer-events-none hidden dark:block bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:2.5rem_2.5rem]'} />
          <div className={'absolute -top-24 -right-16 size-64 rounded-full bg-dash-brand/10 dark:bg-dash-mint/8 blur-3xl pointer-events-none'} />
          <HeroArt nodeType={heroNodeType} />

          <div className={MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS}>
            <Text reset size={10} weight={'extrabold'} color={'blue-mint'} className={'uppercase tracking-[.12em]'}>
              {MASTERNODE_STATS_OVERVIEW_COPY.emptyEyebrow}
            </Text>
            <Text as={'h2'} reset size={32} weight={'medium'} color={'brand'} className={'max-w-[18rem] leading-[115%] tracking-[-0.03em]'}>
              {MASTERNODE_STATS_OVERVIEW_COPY.emptyTitle}
            </Text>
            <Text as={'p'} reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'max-w-[20rem] leading-[150%]'}>
              {MASTERNODE_STATS_OVERVIEW_COPY.emptyBody}
            </Text>
          </div>

          <div className={'relative mt-auto flex flex-wrap items-center gap-2 pt-2'}>
            <Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={onRegister}>
              {MASTERNODE_STATS_OVERVIEW_COPY.registerAction}
            </Button>
            <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onParticipate}>
              {MASTERNODE_STATS_OVERVIEW_COPY.participateAction}
            </Button>
            <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onImport}>
              {MASTERNODE_STATS_OVERVIEW_COPY.importAction}
            </Button>
          </div>
        </section>

        <section className={`flex flex-col gap-2.5 p-4 ${SURFACE_SECTION}`} aria-label={MASTERNODE_STATS_OVERVIEW_COPY.emptyTiersHeading}>
          <header className={'flex min-h-[1.875rem] items-center justify-between gap-2'}>
            <DashboardHeading as={'h3'}>{MASTERNODE_STATS_OVERVIEW_COPY.emptyTiersHeading}</DashboardHeading>
          </header>

          <div className={`${SURFACE_ROW} flex items-center justify-between gap-3`}>
            <div className={'flex min-w-0 items-center gap-2.5'}>
              <MasternodeTypeIcon type={'Regular'} size={'sm'} />
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text size={14} weight={'bold'} color={'brand'}>{MASTERNODE_STATS_OVERVIEW_COPY.emptyRegularTierTitle}</Text>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MASTERNODE_STATS_OVERVIEW_COPY.emptyRegularTierMeta}</Text>
              </div>
            </div>
            <Text size={14} weight={'extrabold'} color={'brand'} className={'shrink-0 tabular-nums'}>
              {`${MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort} ${formatApyPercent(stats?.regularApyPercent)}`}
            </Text>
          </div>

          <div className={`${SURFACE_ROW} flex items-center justify-between gap-3`}>
            <div className={'flex min-w-0 items-center gap-2.5'}>
              <MasternodeTypeIcon type={'Evo'} size={'sm'} />
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text size={14} weight={'bold'} color={'brand'}>{MASTERNODE_STATS_OVERVIEW_COPY.emptyEvoTierTitle}</Text>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MASTERNODE_STATS_OVERVIEW_COPY.emptyEvoTierMeta}</Text>
              </div>
            </div>
            <Text size={14} weight={'extrabold'} color={'blue-mint'} className={'shrink-0 tabular-nums'}>
              {`${MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort} ${formatApyPercent(stats?.evoApyPercent)}`}
            </Text>
          </div>

          <div className={`${SURFACE_ROW} flex items-center justify-between gap-3`}>
            <div className={'flex min-w-0 flex-col gap-0.5'}>
              <Text size={14} weight={'bold'} color={'brand'}>{MASTERNODE_STATS_OVERVIEW_COPY.emptySharedTierTitle}</Text>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MASTERNODE_STATS_OVERVIEW_COPY.emptySharedTierMeta}</Text>
            </div>
            <span className={'shrink-0 rounded-full bg-dash-brand/10 px-2.5 py-0.5 text-xs font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
              {MASTERNODE_STATS_OVERVIEW_COPY.emptySharedTierBadge}
            </span>
          </div>

          <div className={'mt-auto flex flex-col gap-1.5 pt-1 text-xs'}>
            <div className={'flex items-center justify-between gap-3 px-1'}>
              <span className={'font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
                {MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutLabel}
              </span>
              <span className={'font-semibold tabular-nums dash-text-default'}>
                {formatNextCycleSubtitle(stats?.payoutIntervalSeconds, stats?.payoutIntervalBlocks)}
              </span>
            </div>
            <div className={'flex items-center justify-between gap-3 px-1'}>
              <span className={'inline-flex items-center gap-1 font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
                <span>{MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkLabel}</span>
                <InfoTooltip
                  side={'top'}
                  ariaLabel={MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipAria}
                  icon={<InfoBadgeIcon size={14} color={'currentColor'} />}
                  className={MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS}
                  tooltipClassName={'w-60'}
                  content={<ActiveNetworkTooltipContent stats={stats} />}
                />
              </span>
              <span className={'flex flex-wrap items-baseline justify-end gap-x-1.5 tabular-nums'}>
                <span className={'font-bold dash-text-default'}>{formatActiveNetworkCounts(stats)}</span>
                {networkBreakdown !== null && (
                  <span className={'font-medium text-dash-primary-dark-blue/50 dark:text-white/48'}>
                    {`(${networkBreakdown})`}
                  </span>
                )}
              </span>
            </div>
          </div>
        </section>
      </div>
    )
  }

  const statusDotClassName = summary.bannedCount > 0
    ? 'bg-dash-orange'
    : summary.activeCount > 0
      ? 'bg-[#4fc24f] dark:bg-dash-mint'
      : 'bg-dash-primary-dark-blue/20 dark:bg-white/20'

  const nextPayoutToneClass = nextPayout.kind === 'paused'
    ? 'text-amber-700! dark:text-dash-orange!'
    : ''

  return (
    <div aria-label={MASTERNODE_STATS_OVERVIEW_COPY.regionLabel} className={'flex flex-col gap-4'}>
      <div className={MASTERNODE_OVERVIEW_KPI_GRID_CLASS}>
        <section className={`flex min-w-0 flex-col justify-between gap-2.5 p-4 ${SURFACE_SECTION}`}>
          <div className={'flex flex-wrap items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2.5'}>
              <span className={ICON_CHIP} aria-hidden={'true'}>
                <ServerIcon size={14} color={'currentColor'} />
              </span>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {MASTERNODE_STATS_OVERVIEW_COPY.totalStakeLabel}
              </Text>
            </div>
            {summary.isWatchOnlyPortfolio && (
              <span className={TRACKED_WATCH_ONLY_BADGE_CLASS}>
                {MASTERNODE_STATS_OVERVIEW_COPY.trackedWatchOnlyBadge}
              </span>
            )}
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex flex-wrap items-center gap-2 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] whitespace-nowrap'}>
                <SensitiveValue hidden={hidden} size={'card'} label={MASTERNODE_STATS_OVERVIEW_COPY.stakeHiddenLabel}>
                  {formatStakeDashLabel(summary.effectiveStakeDuffs)}
                </SensitiveValue>
              </Text>
              {rateReady && (
                <span className={'rounded-full bg-dash-brand/10 px-2.5 py-0.5 text-xs font-medium text-dash-brand dark:bg-dash-mint/10 dark:text-dash-mint whitespace-nowrap'}>
                  <SensitiveValue hidden={hidden} size={'subtext'} label={MASTERNODE_STATS_OVERVIEW_COPY.fiatHiddenLabel}>
                    {formatApproxFiat(formatFiat(summary.effectiveStakeDuffs), currency)}
                  </SensitiveValue>
                </span>
              )}
            </div>
            <div className={'flex items-center gap-1.5'}>
              <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${statusDotClassName}`} />
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                {formatWalletNodeCountsSubtitle(summary)}
              </Text>
            </div>
          </div>
        </section>

        <section className={`flex min-w-0 flex-col justify-between gap-2.5 p-4 ${SURFACE_SECTION}`}>
          <div className={'flex items-center gap-2.5'}>
            <span className={ICON_CHIP} aria-hidden={'true'}>
              <RewardsCoinIcon size={14} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_STATS_OVERVIEW_COPY.totalEarnedLabel}
            </Text>
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'blue-mint'} className={'leading-[125%] whitespace-nowrap'}>
                {stats !== null ? (
                  <SensitiveValue
                    hidden={hidden}
                    size={'card'}
                    tone={'accent'}
                    label={MASTERNODE_STATS_OVERVIEW_COPY.rewardsHiddenLabel}
                  >
                    {formatStakeDashLabel(stats.walletRewardsDuffs)}
                  </SensitiveValue>
                ) : MASTERNODE_STATS_PLACEHOLDER}
              </Text>
              {stats !== null && rateReady && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  <SensitiveValue hidden={hidden} size={'subtext'} label={MASTERNODE_STATS_OVERVIEW_COPY.fiatHiddenLabel}>
                    {formatApproxFiat(formatFiat(stats.walletRewardsDuffs))}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
              {formatLastRewardSubtitle(stats, now)}
            </Text>
          </div>
        </section>

        <section className={`flex min-w-0 flex-col justify-between gap-2.5 p-4 ${SURFACE_SECTION}`}>
          <div className={'flex items-center gap-2.5'}>
            <span className={ICON_CHIP} aria-hidden={'true'}>
              <PercentIcon size={14} color={'currentColor'} />
            </span>
            <span className={'inline-flex items-center gap-1'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {MASTERNODE_STATS_OVERVIEW_COPY.projectedYieldLabel}
              </Text>
              <InfoTooltip
                side={'top'}
                ariaLabel={MASTERNODE_STATS_OVERVIEW_COPY.projectedYieldTooltipAria}
                icon={<InfoBadgeIcon size={14} color={'currentColor'} />}
                className={MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS}
                tooltipClassName={'w-60'}
                content={(
                  <p className={'text-[11px] leading-[1.45] text-dash-primary-dark-blue/75 dark:text-white/80'}>
                    {MASTERNODE_STATS_OVERVIEW_COPY.projectedYieldTooltipDescription}
                  </p>
                )}
              />
            </span>
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] whitespace-nowrap'}>
                {stats !== null ? (
                  <SensitiveValue hidden={hidden} size={'card'} label={MASTERNODE_STATS_OVERVIEW_COPY.projectedHiddenLabel}>
                    {projection.monthlyWithUnitLabel}
                  </SensitiveValue>
                ) : MASTERNODE_STATS_PLACEHOLDER}
              </Text>
              {stats !== null && rateReady && (
                <Text size={12} weight={'medium'} color={'blue-mint'}>
                  <SensitiveValue hidden={hidden} size={'subtext'} label={MASTERNODE_STATS_OVERVIEW_COPY.fiatHiddenLabel}>
                    {`${formatApproxFiat(formatFiat(projection.monthlyDuffs))} ${MASTERNODE_STATS_OVERVIEW_COPY.projectedMonthlySuffix}`}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
              {stats !== null ? (
                <>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {projection.yearlyWithUnitLabel}
                  </SensitiveValue>
                  {`${MASTERNODE_META_SEPARATOR}${projection.apyLabel}`}
                </>
              ) : MASTERNODE_STATS_OVERVIEW_COPY.syncingNetworkApy}
            </Text>
          </div>
        </section>

        <section className={`flex min-w-0 flex-col justify-between gap-2.5 p-4 ${SURFACE_SECTION}`}>
          <div className={'flex items-center gap-2.5'}>
            <span className={ICON_CHIP} aria-hidden={'true'}>
              <CalendarIconHighlighted size={14} color={'currentColor'} />
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MASTERNODE_STATS_OVERVIEW_COPY.nextPayoutLabel}
            </Text>
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text
              size={20}
              weight={'extrabold'}
              color={'brand'}
              className={`leading-[125%] tabular-nums ${nextPayoutToneClass}`}
            >
              {nextPayout.primary}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
              {nextPayout.secondary}
            </Text>
          </div>
        </section>
      </div>

      <PortfolioRewardsChart
        coreTransactions={coreTransactions}
        loading={transactionsLoading}
      />

      <div className={MASTERNODE_OVERVIEW_ANALYTICS_SPLIT_CLASS}>
        <YieldMixCard
          yieldMix={yieldMix}
          statsLoaded={stats !== null}
          onSelectTab={onSelectTab}
        />
        <PortfolioInsightsCard
          stats={stats}
          topNode={topNode}
          tenure={tenure}
          onOpenNode={onOpenNode}
        />
      </div>
    </div>
  )
}
