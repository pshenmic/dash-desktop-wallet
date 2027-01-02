import { useEffect, useId, useMemo, useState } from 'react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { RewardsCoinIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import DashBigNumber from '@renderer/components/ui/DashBigNumber'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  ANALYTICS_FOCUS,
  ANALYTICS_PLACEHOLDER,
  ANALYTICS_PULSE,
} from '@renderer/constants/dashboardAnalytics'
import {
  MN_CHART_BAR_FILL_RATIO,
  MN_CHART_BAR_RADIUS,
  MN_CHART_HEIGHT,
  MN_CHART_MAX_BAR_WIDTH,
  MN_CHART_PLOT_HEIGHT,
  MN_CHART_WIDTH,
} from '@renderer/constants/masternodeDetail'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import {
  DEFAULT_PORTFOLIO_REWARDS_PERIOD,
  MASTERNODE_STATS_OVERVIEW_COPY,
  PORTFOLIO_REWARDS_CHART_COPY,
  PORTFOLIO_REWARDS_PERIOD_OPTIONS,
} from '@renderer/constants/masternodeStats'
import { ICON_CHIP, POPOVER, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { SegmentedControlAppearance } from '@renderer/enums/SegmentedControlAppearance'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useNow } from '@renderer/hooks/useNow'
import type { PortfolioRewardsChartProps, PortfolioRewardsPeriod } from '@renderer/types/MasternodeStats'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { davToDash, davToDashCompact } from '@renderer/utils/balance'
import {
  buildPortfolioRewardsChart,
  formatPortfolioRewardPointDate,
  rewardChartPointRatio,
} from '@renderer/utils/masternodeStatsView'

export default function PortfolioRewardsChart({
  coreTransactions,
  loading,
}: PortfolioRewardsChartProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const { format: formatFiat, rateReady } = useFiat()
  const now = useNow()
  const [period, setPeriod] = useState<PortfolioRewardsPeriod>(DEFAULT_PORTFOLIO_REWARDS_PERIOD)
  const [active, setActive] = useState<number | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  const hintId = useId()

  useEffect(() => { setActive(null) }, [period, coreTransactions.length])

  const chart = useMemo(
    () => buildPortfolioRewardsChart(coreTransactions, period, now),
    [coreTransactions, period, now],
  )
  const { points } = chart
  const selectedIndex = active === null || points.length === 0 ? null : Math.min(active, points.length - 1)
  const selected = selectedIndex === null ? undefined : points[selectedIndex]
  const readoutDuffs = selected ? selected.amountDuffs : chart.totalDuffs
  const tickIndexes = points.length <= 1
    ? [0]
    : [...new Set(Array.from(
      { length: Math.min(4, points.length) },
      (_, index) => Math.round((index * (points.length - 1)) / (Math.min(4, points.length) - 1)),
    ))]
  const showYear = points.length > 1
    && points[0].startDate.getUTCFullYear() !== points.at(-1)!.startDate.getUTCFullYear()

  const slotWidth = points.length > 0 ? MN_CHART_WIDTH / points.length : MN_CHART_WIDTH
  const barWidth = Math.min(MN_CHART_MAX_BAR_WIDTH, slotWidth * MN_CHART_BAR_FILL_RATIO)
  const tooltipAlignClass = selectedIndex !== null && selectedIndex < points.length / 2
    ? 'right-2'
    : 'left-2'

  const formatPayoutCount = (count: number): string => {
    const word = count === 1
      ? MASTERNODE_STATS_OVERVIEW_COPY.payoutOne
      : MASTERNODE_STATS_OVERVIEW_COPY.payoutMany
    return `${count.toLocaleString('en-US')} ${word}`
  }

  return (
    <section
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`flex min-w-0 flex-col gap-3 p-4 ${SURFACE_SECTION}`}
    >
      <header className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex min-w-0 items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <RewardsCoinIcon size={14} color={'currentColor'} />
          </span>
          <div className={'flex min-w-0 flex-col gap-0.5'}>
            <DashboardHeading id={titleId}>{PORTFOLIO_REWARDS_CHART_COPY.title}</DashboardHeading>
            <p id={descriptionId}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
                {PORTFOLIO_REWARDS_CHART_COPY.description}
              </Text>
            </p>
          </div>
        </div>
        <SegmentedControl
          options={PORTFOLIO_REWARDS_PERIOD_OPTIONS}
          value={period}
          onChange={setPeriod}
          appearance={SegmentedControlAppearance.Boxed}
          ariaLabel={PORTFOLIO_REWARDS_CHART_COPY.periodAriaLabel}
        />
      </header>

      {loading && coreTransactions.length === 0 ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PULSE}`} />
      ) : hidden ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {PORTFOLIO_REWARDS_CHART_COPY.amountsHidden}
          </Text>
        </div>
      ) : points.length === 0 ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {chart.lifetimeCount === 0
              ? PORTFOLIO_REWARDS_CHART_COPY.emptyLifetime
              : PORTFOLIO_REWARDS_CHART_COPY.emptyPeriod}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col gap-3'}>
          <div className={'flex flex-wrap items-baseline justify-between gap-2'} role={'status'} aria-live={'polite'}>
            <div className={'flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tabular-nums'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%]'}>
                <SensitiveValue hidden={hidden} size={'card'}>
                  <DashBigNumber>{davToDash(readoutDuffs)}</DashBigNumber>
                  <span className={'font-medium'}> {DASH_UNIT}</span>
                </SensitiveValue>
              </Text>
              {rateReady && (
                <Text size={12} weight={'medium'} color={'blue-mint'}>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    {formatApproxFiat(formatFiat(readoutDuffs))}
                  </SensitiveValue>
                </Text>
              )}
            </div>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%] tabular-nums'}>
              {selected
                ? `${formatPortfolioRewardPointDate(selected, true)}${MASTERNODE_META_SEPARATOR}${formatPayoutCount(selected.count)}`
                : `${formatPayoutCount(chart.totalCount)}${MASTERNODE_META_SEPARATOR}${PORTFOLIO_REWARDS_CHART_COPY.averageLabel} ${davToDashCompact(chart.averageDuffs, 4)} ${DASH_UNIT}`}
            </Text>
          </div>

          <div className={'grid grid-cols-[max-content_minmax(0,1fr)] pr-2'}>
            <span className={'mb-2.5 pr-2.5 text-right'} aria-hidden={'true'}>
              <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{DASH_UNIT}</Text>
            </span>
            <div
              className={`col-start-1 flex ${MN_CHART_PLOT_HEIGHT} min-w-8 flex-col items-end justify-between pr-2.5`}
              aria-hidden={'true'}
            >
              {chart.ticks.map(tick => (
                <Text key={String(tick)} size={10} weight={'medium'} color={'brand'} opacity={50} className={'leading-0 tabular-nums'}>
                  {davToDashCompact(tick, 4)}
                </Text>
              ))}
            </div>
            <div
              className={`relative ${MN_CHART_PLOT_HEIGHT} rounded-lg ${ANALYTICS_FOCUS}`}
              tabIndex={0}
              role={'group'}
              aria-label={PORTFOLIO_REWARDS_CHART_COPY.chartAriaLabel}
              aria-describedby={hintId}
              onPointerLeave={(event) => { if (document.activeElement !== event.currentTarget) setActive(null) }}
              onFocus={() => setActive(points.length - 1)}
              onBlur={() => setActive(null)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') { setActive(null); return }
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                event.preventDefault()
                setActive((index) => {
                  if (event.key === 'Home') return 0
                  if (event.key === 'End') return points.length - 1
                  return Math.max(
                    0,
                    Math.min(points.length - 1, (index ?? points.length - 1) + (event.key === 'ArrowLeft' ? -1 : 1)),
                  )
                })
              }}
            >
              <svg
                className={'block size-full overflow-visible'}
                viewBox={`0 0 ${MN_CHART_WIDTH} ${MN_CHART_HEIGHT}`}
                preserveAspectRatio={'none'}
                aria-hidden={'true'}
              >
                {chart.ticks.map((tick, index) => {
                  const y = chart.ticks.length <= 1 ? MN_CHART_HEIGHT : (index * MN_CHART_HEIGHT) / (chart.ticks.length - 1)
                  return (
                    <line
                      key={String(tick)}
                      x1={0}
                      x2={MN_CHART_WIDTH}
                      y1={y}
                      y2={y}
                      className={'stroke-dash-primary-dark-blue/8 dark:stroke-white/10'}
                      vectorEffect={'non-scaling-stroke'}
                    />
                  )
                })}
                {points.map((point, index) => {
                  const ratio = rewardChartPointRatio(point.amountDuffs, chart.maxDuffs)
                  const barHeight = Math.max(point.amountDuffs > 0n ? 4 : 0, ratio * MN_CHART_HEIGHT)
                  const x = index * slotWidth + (slotWidth - barWidth) / 2
                  const y = MN_CHART_HEIGHT - barHeight
                  const isActive = selectedIndex === index
                  return (
                    <g key={point.key}>
                      {point.amountDuffs > 0n && (
                        <rect
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barHeight}
                          rx={MN_CHART_BAR_RADIUS}
                          ry={MN_CHART_BAR_RADIUS}
                          className={isActive
                            ? 'fill-dash-brand dark:fill-dash-mint transition-opacity duration-150'
                            : 'fill-dash-brand/60 dark:fill-dash-mint/55 transition-opacity duration-150'}
                        />
                      )}
                      <rect
                        x={index * slotWidth}
                        y={0}
                        width={slotWidth}
                        height={MN_CHART_HEIGHT}
                        fill={'transparent'}
                        onPointerEnter={() => setActive(index)}
                        onPointerMove={() => setActive(index)}
                      />
                    </g>
                  )
                })}
              </svg>

              {selected && selectedIndex !== null && (
                <div
                  className={`${POPOVER} pointer-events-none absolute ${tooltipAlignClass} top-2 z-10 flex min-w-48 flex-col gap-1 px-3 py-2.5`}
                  role={'status'}
                >
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                    {`${formatPortfolioRewardPointDate(selected, true)}${MASTERNODE_META_SEPARATOR}${formatPayoutCount(selected.count)}`}
                  </Text>
                  <div className={'flex items-center justify-between gap-3'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={60}>
                      {PORTFOLIO_REWARDS_CHART_COPY.rewardLabel}
                    </Text>
                    <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                      {`${davToDash(selected.amountDuffs)} ${DASH_UNIT}`}
                    </Text>
                  </div>
                  {rateReady && (
                    <div className={'flex items-center justify-between gap-3'}>
                      <Text size={10} weight={'medium'} color={'brand'} opacity={60}>
                        {PORTFOLIO_REWARDS_CHART_COPY.fiatLabel}
                      </Text>
                      <Text size={12} weight={'medium'} color={'blue-mint'} className={'tabular-nums'}>
                        {formatApproxFiat(formatFiat(selected.amountDuffs))}
                      </Text>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className={'relative col-start-2 mt-2.5 h-3.5'} aria-hidden={'true'}>
              {tickIndexes.map(index => (
                <span
                  key={index}
                  className={'absolute -translate-x-1/2 whitespace-nowrap'}
                  style={{ left: `${((index + 0.5) / points.length) * 100}%` }}
                >
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={50}>
                    {formatPortfolioRewardPointDate(points[index], showYear)}
                  </Text>
                </span>
              ))}
            </div>
          </div>
          <p id={hintId} className={'sr-only'}>{PORTFOLIO_REWARDS_CHART_COPY.keyboardHint}</p>
        </div>
      )}
    </section>
  )
}
