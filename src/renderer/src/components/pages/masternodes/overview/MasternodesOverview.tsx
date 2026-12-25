import { useMemo } from 'react'
import { ArrowIcon, Button, InfoTooltip, Text } from '@renderer/components/dash-ui-kit-extended'
import { EvoNodeLayersIcon, InfoBadgeIcon, MasternodeCubeIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import MasternodeTypeIcon from '@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { CONTACTS_SUMMARY_ROW_CLASS, OVERVIEW_HERO_ART } from '@renderer/constants/dashPayOverview'
import {
  MASTERNODE_OVERVIEW_GRID_CLASS,
  MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS,
  MASTERNODE_OVERVIEW_HERO_FRAME_CLASS,
  MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS,
  MASTERNODE_OVERVIEW_SKELETON_CLASS,
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
} from '@renderer/constants/masternodeStats'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import { useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodes } from '@renderer/hooks/useMasternodes'
import { useMasternodeStats } from '@renderer/hooks/useMasternodeStats'
import { useNow } from '@renderer/hooks/useNow'
import type {
  ActiveNetworkTooltipContentProps,
  MasternodesHeroArtProps,
  MasternodesOverviewProps,
  MasternodesSummaryRowProps,
} from '@renderer/types/MasternodeStats'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import {
  buildActiveNetworkTooltipRows,
  formatActiveNetworkBreakdown,
  formatActiveNetworkCounts,
  formatApyPercent,
  formatLastRewardSubtitle,
  formatPayoutCadenceSubtitle,
  formatWalletNodeCountsSubtitle,
  resolveOverviewHeroNodeType,
  summarizeWalletMasternodes,
} from '@renderer/utils/masternodeStatsView'

function ActiveNetworkTooltipContent({ stats }: ActiveNetworkTooltipContentProps): React.JSX.Element {
  const rows = buildActiveNetworkTooltipRows(stats)
  return (
    <div className={'flex flex-col gap-2'}>
      <p className={'text-[11px] leading-[1.45] text-dash-primary-dark-blue/70 dark:text-white/75'}>
        {MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipDescription}
      </p>
      {rows.length > 0 && (
        <dl className={'flex flex-col gap-1 tabular-nums text-[11px]'}>
          {rows.map((row) => (
            <div key={row.label}>
              {row.dividerBefore && <div className={'my-1 h-px bg-dash-primary-dark-blue/10 dark:bg-white/12'} />}
              <div className={'flex items-center justify-between gap-4'}>
                <dt className={'flex items-center gap-1.5 text-dash-primary-dark-blue/65 dark:text-white/70'}>
                  {row.tone === 'active' && (
                    <span aria-hidden={'true'} className={'size-1.5 shrink-0 rounded-full bg-[#4fc24f] dark:bg-dash-mint'} />
                  )}
                  {row.tone === 'banned' && (
                    <span aria-hidden={'true'} className={'size-1.5 shrink-0 rounded-full bg-dash-orange'} />
                  )}
                  {row.label}
                </dt>
                <dd className={row.tone === 'muted' ? 'font-medium text-dash-primary-dark-blue/75 dark:text-white/80' : 'font-bold text-dash-primary-dark-blue dark:text-white'}>
                  {row.value}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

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

function WalletNodeRow({ label, count, dotClassName, onClick }: MasternodesSummaryRowProps): React.JSX.Element {
  return (
    <button type={'button'} onClick={onClick} className={CONTACTS_SUMMARY_ROW_CLASS}>
      <span className={'flex min-w-0 items-center gap-2'}>
        <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${dotClassName}`} />
        <Text reset size={12} weight={'medium'} color={'brand'} className={'truncate'}>{label}</Text>
      </span>
      <span className={'flex shrink-0 items-center gap-2.5'}>
        <Text reset size={14} weight={'bold'} color={'brand'} className={'tabular-nums'}>{count}</Text>
        <ArrowIcon size={9} color={'currentColor'} className={'rotate-180 dash-text-primary'} />
      </span>
    </button>
  )
}

export default function MasternodesOverview({
  walletId,
  onRegister,
  onParticipate,
  onImport,
  onSelectTab,
}: MasternodesOverviewProps): React.JSX.Element {
  const { nodes, discovered, loading: nodesLoading } = useMasternodes(walletId)
  const { stats, loading: statsLoading } = useMasternodeStats(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { format: formatFiat, rateReady, currency } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const now = useNow()

  const summary = useMemo(
    () => summarizeWalletMasternodes(nodes, walletAddresses),
    [nodes, walletAddresses],
  )

  if ((statsLoading && stats === null) || (nodesLoading && !discovered && nodes.length === 0)) {
    return (
      <div
        role={'status'}
        aria-label={MASTERNODE_STATS_OVERVIEW_COPY.loadingLabel}
        className={MASTERNODE_OVERVIEW_GRID_CLASS}
      >
        <div className={MASTERNODE_OVERVIEW_SKELETON_CLASS} />
        <div className={MASTERNODE_OVERVIEW_SKELETON_CLASS} />
      </div>
    )
  }

  const hasNodes = nodes.length > 0
  const heroNodeType = resolveOverviewHeroNodeType(nodes)
  const networkBreakdown = formatActiveNetworkBreakdown(stats)
  const statusDotClassName = summary.bannedCount > 0
    ? 'bg-dash-orange'
    : summary.activeCount > 0
      ? 'bg-[#4fc24f] dark:bg-dash-mint'
      : 'bg-dash-primary-dark-blue/20 dark:bg-white/20'

  return (
    <div aria-label={MASTERNODE_STATS_OVERVIEW_COPY.regionLabel} className={MASTERNODE_OVERVIEW_GRID_CLASS}>
      <section className={'relative overflow-hidden flex min-h-[14rem] flex-col gap-3 rounded-[.9375rem] dash-block-3 p-6'}>
        <div className={'absolute inset-0 pointer-events-none dark:hidden bg-[linear-gradient(to_right,rgba(12,28,51,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(12,28,51,0.03)_1px,transparent_1px)] bg-[size:2.5rem_2.5rem]'} />
        <div className={'absolute inset-0 pointer-events-none hidden dark:block bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:2.5rem_2.5rem]'} />
        <div className={'absolute -top-24 -right-16 size-64 rounded-full bg-dash-brand/10 dark:bg-dash-mint/8 blur-3xl pointer-events-none'} />
        <HeroArt nodeType={heroNodeType} />

        <div className={MASTERNODE_OVERVIEW_HERO_CONTENT_CLASS}>
          {hasNodes ? (
            <>
              <Text reset size={10} weight={'extrabold'} color={'blue-mint'} className={'uppercase tracking-[.12em]'}>
                {MASTERNODE_STATS_OVERVIEW_COPY.populatedEyebrow}
              </Text>

              <div className={'flex flex-col gap-1'}>
                <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {MASTERNODE_STATS_OVERVIEW_COPY.totalStakeLabel}
                </Text>
                <div className={'flex flex-wrap items-center gap-2.5 tabular-nums'}>
                  <Text reset size={24} weight={'extrabold'} color={'brand'} className={'leading-[120%] tracking-[-0.02em] whitespace-nowrap'}>
                    <SensitiveValue hidden={!isBalanceVisible} size={'card'} tone={'default'}>
                      {formatStakeDashLabel(summary.totalStakeDuffs)}
                    </SensitiveValue>
                  </Text>
                  {rateReady && isBalanceVisible && (
                    <span className={'rounded-full px-3 py-1 bg-dash-brand/10 dark:bg-dash-mint/10 text-xs font-medium text-dash-brand dark:text-dash-mint whitespace-nowrap'}>
                      {formatApproxFiat(formatFiat(summary.totalStakeDuffs), currency)}
                    </span>
                  )}
                </div>
              </div>

              <div className={'flex flex-col gap-1'}>
                <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {MASTERNODE_STATS_OVERVIEW_COPY.walletRewardsLabel}
                </Text>
                <div className={'flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums'}>
                  <Text reset size={20} weight={'extrabold'} color={'blue-mint'} className={'leading-[120%] whitespace-nowrap'}>
                    {stats !== null ? (
                      <SensitiveValue hidden={!isBalanceVisible} size={'card'} tone={'accent'}>
                        {formatStakeDashLabel(stats.walletRewardsDuffs)}
                      </SensitiveValue>
                    ) : MASTERNODE_STATS_PLACEHOLDER}
                  </Text>
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
                    {formatLastRewardSubtitle(stats, now)}
                  </Text>
                </div>
              </div>
            </>
          ) : (
            <>
              <Text reset size={10} weight={'extrabold'} color={'blue-mint'} className={'uppercase tracking-[.12em]'}>
                {MASTERNODE_STATS_OVERVIEW_COPY.emptyEyebrow}
              </Text>
              <Text as={'h2'} reset size={32} weight={'medium'} color={'brand'} className={'max-w-[18rem] leading-[115%] tracking-[-0.03em]'}>
                {MASTERNODE_STATS_OVERVIEW_COPY.emptyTitle}
              </Text>
              <Text as={'p'} reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'max-w-[19rem] leading-[150%]'}>
                {MASTERNODE_STATS_OVERVIEW_COPY.emptyBody}
              </Text>
            </>
          )}
        </div>

        <div className={'relative mt-auto flex flex-wrap items-center gap-2'}>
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

      <section className={`flex flex-col gap-1 ${SURFACE_SECTION}`} aria-label={MASTERNODE_STATS_OVERVIEW_COPY.summaryHeading}>
        <header className={'flex min-h-[1.875rem] items-center justify-between px-2'}>
          <DashboardHeading as={'h3'}>{MASTERNODE_STATS_OVERVIEW_COPY.summaryHeading}</DashboardHeading>
        </header>

        <WalletNodeRow
          label={MASTERNODE_STATS_OVERVIEW_COPY.regularRowLabel}
          count={summary.soloCount}
          dotClassName={summary.soloCount > 0 ? 'bg-dash-brand dark:bg-dash-mint' : 'bg-dash-primary-dark-blue/20 dark:bg-white/20'}
          onClick={() => onSelectTab(MasternodesTab.Nodes)}
        />
        <WalletNodeRow
          label={MASTERNODE_STATS_OVERVIEW_COPY.sharedRowLabel}
          count={summary.sharedCount}
          dotClassName={summary.sharedCount > 0 ? 'bg-dash-brand dark:bg-dash-mint' : 'bg-dash-primary-dark-blue/20 dark:bg-white/20'}
          onClick={() => onSelectTab(MasternodesTab.Shared)}
        />
        <div className={'flex w-full items-center gap-2 rounded-[.625rem] px-2 py-1.5'}>
          <span aria-hidden={'true'} className={`size-1.5 shrink-0 rounded-full ${statusDotClassName}`} />
          <Text
            reset
            size={12}
            weight={'medium'}
            color={'brand'}
            opacity={summary.totalCount === 0 ? 50 : undefined}
            className={'truncate tabular-nums'}
          >
            {formatWalletNodeCountsSubtitle(summary)}
          </Text>
        </div>

        <div className={'my-1 h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />

        <div className={'px-2 py-1.5 flex items-center justify-between gap-3 text-xs'}>
          <span className={'shrink-0 font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.estApyLabel}
          </span>
          <span className={'text-right font-medium tabular-nums dash-text-default'}>
            {`${MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort} ${formatApyPercent(stats?.regularApyPercent)} · ${MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort} `}
            <span className={'font-bold text-dash-brand dark:text-dash-mint'}>
              {formatApyPercent(stats?.evoApyPercent)}
            </span>
          </span>
        </div>

        <div className={'px-2 py-1.5 flex items-center justify-between gap-3 text-xs'}>
          <span className={'shrink-0 font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.payoutCadenceLabel}
          </span>
          <span className={'text-right font-medium tabular-nums dash-text-default'}>
            {formatPayoutCadenceSubtitle(stats?.payoutIntervalSeconds, stats?.payoutIntervalBlocks)}
          </span>
        </div>

        <div className={'px-2 py-1.5 flex items-center justify-between gap-3 text-xs'}>
          <span className={'inline-flex shrink-0 items-center gap-1 font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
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
          <span className={'flex flex-wrap items-baseline justify-end gap-x-1.5 text-right tabular-nums'}>
            <span className={'font-bold whitespace-nowrap dash-text-default'}>
              {formatActiveNetworkCounts(stats)}
            </span>
            {networkBreakdown !== null && (
              <span className={'font-medium whitespace-nowrap text-dash-primary-dark-blue/50 dark:text-white/48'}>
                {`(${networkBreakdown})`}
              </span>
            )}
          </span>
        </div>
      </section>
    </div>
  )
}
