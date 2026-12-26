import { useId } from 'react'
import { ArrowIcon, HighlightedIdentifier, InfoTooltip, Text } from '@renderer/components/dash-ui-kit-extended'
import { InfoBadgeIcon, NetworkSignalIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import MasternodeTypeIcon from '@renderer/components/pages/masternodes/nodes/MasternodeTypeIcon'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { MASTERNODE_META_SEPARATOR, NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_OVERVIEW_INFO_TOOLTIP_CLASS,
  MASTERNODE_STATS_OVERVIEW_COPY,
  PORTFOLIO_INSIGHTS_COPY,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import type { ActiveNetworkTooltipContentProps, PortfolioInsightsCardProps } from '@renderer/types/MasternodeStats'
import { formatStakeDashLabel, isSharedNode, masternodeType } from '@renderer/utils/masternodeNodes'
import {
  buildActiveNetworkTooltipRows,
  formatActiveNetworkBreakdown,
  formatActiveNetworkCounts,
  formatApyPercent,
  formatProjectedDashAmount,
} from '@renderer/utils/masternodeStatsView'

export function ActiveNetworkTooltipContent({ stats }: ActiveNetworkTooltipContentProps): React.JSX.Element {
  const rows = buildActiveNetworkTooltipRows(stats)
  return (
    <div className={'flex flex-col gap-2'}>
      <p className={'text-[11px] leading-[1.45] text-dash-primary-dark-blue/70 dark:text-white/75'}>
        {MASTERNODE_STATS_OVERVIEW_COPY.activeNetworkTooltipDescription}
      </p>
      {rows.length > 0 && (
        <dl className={'flex flex-col gap-1 tabular-nums text-[11px]'}>
          {rows.map(row => (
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

export default function PortfolioInsightsCard({
  stats,
  topNode,
  tenure,
  onOpenNode,
}: PortfolioInsightsCardProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const titleId = useId()
  const networkBreakdown = formatActiveNetworkBreakdown(stats)

  return (
    <section
      aria-labelledby={titleId}
      className={`flex min-w-0 flex-col gap-3 p-4 ${SURFACE_SECTION}`}
    >
      <header className={'flex min-h-[1.875rem] items-center gap-2.5'}>
        <span className={ICON_CHIP} aria-hidden={'true'}>
          <NetworkSignalIcon size={13} color={'currentColor'} />
        </span>
        <DashboardHeading id={titleId}>{PORTFOLIO_INSIGHTS_COPY.title}</DashboardHeading>
      </header>

      {topNode !== null && (
        <button
          type={'button'}
          onClick={() => onOpenNode(topNode.node.proTxHash)}
          className={`${SURFACE_ROW} group flex w-full min-w-0 flex-col gap-1.5 text-left transition-colors cursor-pointer hover:bg-dash-primary-dark-blue/[0.04] dark:hover:bg-white/[0.06]`}
        >
          <div className={'flex w-full items-center justify-between gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {topNode.kind === 'earner'
                ? PORTFOLIO_INSIGHTS_COPY.topEarnerLabel
                : PORTFOLIO_INSIGHTS_COPY.topContributorLabel}
            </Text>
            <div className={'flex items-center gap-2 tabular-nums'}>
              {topNode.kind === 'earner' ? (
                <Text size={12} weight={'extrabold'} color={'blue-mint'}>
                  <SensitiveValue hidden={hidden} size={'subtext'} tone={'accent'}>
                    {`+${formatStakeDashLabel(topNode.earnedDuffs)}`}
                  </SensitiveValue>
                  {`${MASTERNODE_META_SEPARATOR}${topNode.payoutCount.toLocaleString('en-US')} ${topNode.payoutCount === 1 ? MASTERNODE_STATS_OVERVIEW_COPY.payoutOne : MASTERNODE_STATS_OVERVIEW_COPY.payoutMany}`}
                </Text>
              ) : (
                <Text size={12} weight={'bold'} color={'brand'}>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {`${formatProjectedDashAmount(topNode.projectedYearlyDuffs, 1)}${MASTERNODE_STATS_OVERVIEW_COPY.compactYearlySuffix}`}
                  </SensitiveValue>
                  {topNode.apyPercent !== null && `${MASTERNODE_META_SEPARATOR}${formatApyPercent(topNode.apyPercent)} ${MASTERNODE_STATS_OVERVIEW_COPY.apySuffix}`}
                </Text>
              )}
              <ArrowIcon
                size={9}
                color={'currentColor'}
                className={'rotate-180 dash-text-primary transition-transform duration-150 group-hover:translate-x-0.5'}
              />
            </div>
          </div>

          <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
            <MasternodeTypeIcon type={topNode.node.type} size={'sm'} />
            <Text size={14} weight={'bold'} color={'brand'} className={'leading-[125%]'}>
              {topNode.title}
            </Text>
            <CustomBadge {...masternodeType(topNode.node.type)} size={'xs'} />
            {isSharedNode(topNode.node) && (
              <CustomBadge variant={'accent'} size={'xs'} text={NODE_DETAIL_COPY.sharedBadge} />
            )}
          </div>

          <HighlightedIdentifier className={'min-w-0 text-xs! leading-4! [&>div]:leading-4! font-medium! opacity-65 break-all'}>
            {topNode.node.proTxHash}
          </HighlightedIdentifier>
        </button>
      )}

      <div className={`${SURFACE_ROW} flex flex-col gap-1`}>
        <div className={'flex items-center justify-between gap-3'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {PORTFOLIO_INSIGHTS_COPY.holdingTenureLabel}
          </Text>
          <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
            {tenure.primary}
          </Text>
        </div>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'text-right tabular-nums'}>
          {tenure.secondary}
        </Text>
      </div>

      <div className={`${SURFACE_ROW} flex flex-col gap-1`}>
        <div className={'flex items-center justify-between gap-3'}>
          <span className={'inline-flex shrink-0 items-center gap-1 text-xs font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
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
            <Text size={14} weight={'extrabold'} color={'brand'} className={'whitespace-nowrap'}>
              {formatActiveNetworkCounts(stats)}
            </Text>
            {networkBreakdown !== null && (
              <span className={'text-xs font-medium whitespace-nowrap text-dash-primary-dark-blue/50 dark:text-white/48'}>
                {`(${networkBreakdown})`}
              </span>
            )}
          </span>
        </div>
        <div className={'flex items-center justify-between gap-3 text-xs'}>
          <span className={'font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
            {MASTERNODE_STATS_OVERVIEW_COPY.estApyLabel}
          </span>
          <span className={'text-right font-medium tabular-nums dash-text-default'}>
            {`${MASTERNODE_STATS_OVERVIEW_COPY.regularApyShort} ${formatApyPercent(stats?.regularApyPercent)}${MASTERNODE_META_SEPARATOR}${MASTERNODE_STATS_OVERVIEW_COPY.evoApyShort} `}
            <span className={'font-bold text-dash-brand dark:text-dash-mint'}>
              {formatApyPercent(stats?.evoApyPercent)}
            </span>
          </span>
        </div>
      </div>
    </section>
  )
}
