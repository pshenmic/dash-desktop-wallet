import { useId } from 'react'
import { ArrowIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { PieChartIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { ANALYTICS_PLACEHOLDER } from '@renderer/constants/dashboardAnalytics'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import {
  MASTERNODE_STATS_OVERVIEW_COPY,
  MASTERNODE_STATS_PLACEHOLDER,
  TRACKED_WATCH_ONLY_BADGE_CLASS,
  YIELD_MIX_CARD_COPY,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import type { YieldMixCardProps } from '@renderer/types/MasternodeStats'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { formatStakeDashLabel } from '@renderer/utils/masternodeNodes'
import { formatApyPercent, formatProjectedDashAmount } from '@renderer/utils/masternodeStatsView'

export default function YieldMixCard({
  yieldMix,
  statsLoaded,
  onSelectTab,
}: YieldMixCardProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const { format: formatFiat, rateReady } = useFiat()
  const titleId = useId()
  const { visibleBuckets, totalProjectedYearlyDuffs } = yieldMix

  return (
    <section
      aria-labelledby={titleId}
      className={`flex min-w-0 flex-col gap-3.5 p-4 ${SURFACE_SECTION}`}
    >
      <header className={'flex flex-wrap items-center justify-between gap-2.5'}>
        <div className={'flex min-w-0 items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <PieChartIcon size={13} color={'currentColor'} />
          </span>
          <div className={'flex min-w-0 flex-col gap-0.5'}>
            <DashboardHeading id={titleId}>{YIELD_MIX_CARD_COPY.title}</DashboardHeading>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
              {YIELD_MIX_CARD_COPY.subtitle}
            </Text>
          </div>
        </div>
        {yieldMix.isWatchOnlyPortfolio && (
          <span className={TRACKED_WATCH_ONLY_BADGE_CLASS}>
            {MASTERNODE_STATS_OVERVIEW_COPY.trackedWatchOnlyBadge}
          </span>
        )}
      </header>

      {visibleBuckets.length === 0 ? (
        <div className={`min-h-32 ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {YIELD_MIX_CARD_COPY.emptyNoStake}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col gap-3'}>
          <div
            role={'img'}
            aria-label={YIELD_MIX_CARD_COPY.allocationBarAriaLabel}
            className={'flex h-2.5 w-full overflow-hidden rounded-full bg-dash-primary-dark-blue/8 dark:bg-white/10 gap-0.5'}
          >
            {visibleBuckets.map(bucket => (
              bucket.barSharePercent > 0 && (
                <div
                  key={bucket.key}
                  style={{ flexGrow: bucket.barSharePercent, flexBasis: 0 }}
                  className={`h-full first:rounded-l-full last:rounded-r-full transition-all duration-200 ${bucket.barClassName}`}
                />
              )
            ))}
          </div>

          <div className={'flex flex-col gap-2'}>
            {visibleBuckets.map((bucket) => {
              const shareValue = totalProjectedYearlyDuffs > 0n
                ? `${bucket.yieldSharePercent.toFixed(1)}%`
                : `${bucket.stakeSharePercent.toFixed(1)}%`
              const shareSuffix = totalProjectedYearlyDuffs > 0n
                ? YIELD_MIX_CARD_COPY.yieldShareSuffix
                : YIELD_MIX_CARD_COPY.stakeShareSuffix
              const nodeWord = bucket.nodeCount === 1
                ? YIELD_MIX_CARD_COPY.nodeSingular
                : YIELD_MIX_CARD_COPY.nodePlural
              const partialActive = bucket.activeStakeDuffs < bucket.stakeDuffs
              const yearlyDash = `${formatProjectedDashAmount(bucket.projectedYearlyDuffs, 1)}${MASTERNODE_STATS_OVERVIEW_COPY.compactYearlySuffix}`
              const yearlyFiat = statsLoaded && rateReady
                ? `${formatApproxFiat(formatFiat(bucket.projectedYearlyDuffs))}${MASTERNODE_STATS_OVERVIEW_COPY.compactYearlySuffix}`
                : null

              return (
                <button
                  key={bucket.key}
                  type={'button'}
                  onClick={() => onSelectTab(bucket.targetTab)}
                  className={`${SURFACE_ROW} group flex w-full items-center justify-between gap-3 text-left transition-colors cursor-pointer hover:bg-dash-primary-dark-blue/[0.04] dark:hover:bg-white/[0.06]`}
                >
                  <div className={'flex min-w-0 flex-col gap-1'}>
                    <div className={'flex flex-wrap items-center gap-2'}>
                      <span aria-hidden={'true'} className={`size-2.5 shrink-0 rounded-full ${bucket.dotClassName}`} />
                      <Text size={14} weight={'bold'} color={'brand'} className={'leading-[125%]'}>
                        {bucket.label}
                      </Text>
                      <span className={'rounded-full bg-dash-primary-dark-blue/6 px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-dash-primary-dark-blue/75 dark:bg-white/10 dark:text-white/80'}>
                        {`${formatApyPercent(bucket.apyPercent)} ${MASTERNODE_STATS_OVERVIEW_COPY.apySuffix}`}
                      </span>
                    </div>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[125%] tabular-nums'}>
                      <SensitiveValue hidden={hidden} size={'subtext'}>
                        {formatStakeDashLabel(bucket.stakeDuffs)}
                      </SensitiveValue>
                      {` ${YIELD_MIX_CARD_COPY.stakeSuffix}${MASTERNODE_META_SEPARATOR}${bucket.nodeCount} ${nodeWord}`}
                      {partialActive && !hidden && ` (${formatStakeDashLabel(bucket.activeStakeDuffs)} ${YIELD_MIX_CARD_COPY.activeSuffix})`}
                    </Text>
                  </div>

                  <div className={'flex shrink-0 items-center gap-2.5'}>
                    <div className={'flex flex-col items-end gap-0.5 tabular-nums'}>
                      <div className={'flex items-baseline gap-2'}>
                        <Text size={14} weight={'extrabold'} color={'brand'} className={'leading-[125%]'}>
                          {statsLoaded ? (
                            <SensitiveValue hidden={hidden} size={'subtext'}>
                              {yearlyDash}
                            </SensitiveValue>
                          ) : MASTERNODE_STATS_PLACEHOLDER}
                        </Text>
                        <Text size={12} weight={'bold'} color={'blue-mint'}>
                          {shareValue}
                        </Text>
                      </div>
                      <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[125%]'}>
                        {yearlyFiat !== null ? (
                          <SensitiveValue hidden={hidden} size={'subtext'}>
                            {`${yearlyFiat}${MASTERNODE_META_SEPARATOR}${shareSuffix}`}
                          </SensitiveValue>
                        ) : shareSuffix}
                      </Text>
                    </div>
                    <ArrowIcon
                      size={9}
                      color={'currentColor'}
                      className={'rotate-180 dash-text-primary transition-transform duration-150 group-hover:translate-x-0.5'}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
