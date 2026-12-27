import { useEffect, useId, useMemo, useState } from 'react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { RewardsCoinIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import DashBigNumber from '@renderer/components/ui/DashBigNumber'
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
  NODE_CHARTS_COPY,
  NODE_KPI_COPY,
} from '@renderer/constants/masternodeDetail'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import { ICON_CHIP, POPOVER, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useNow } from '@renderer/hooks/useNow'
import type { NodePayoutsChartProps } from '@renderer/types/MasternodeDetail'
import { davToDash, davToDashCompact } from '@renderer/utils/balance'
import { buildPayoutChartData, chartPointRatio, filterHistoryByPeriod, formatUtcChartDate } from '@renderer/utils/masternodeDetail'

export default function NodePayoutsChart({ history, loading, period }: NodePayoutsChartProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const now = useNow()
  const [active, setActive] = useState<number | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  const hintId = useId()

  useEffect(() => { setActive(null) }, [period, history?.proTxHash])

  const filtered = useMemo(() => filterHistoryByPeriod(history, period, now), [history, period, now])
  const chart = useMemo(() => buildPayoutChartData(filtered?.payouts ?? [], { period, nowMs: now }), [filtered, period, now])
  const { points } = chart
  const selectedIndex = active === null || points.length === 0 ? null : Math.min(active, points.length - 1)
  const selected = selectedIndex === null ? undefined : points[selectedIndex]
  const tickIndexes = points.length <= 1
    ? [0]
    : [...new Set(Array.from({ length: Math.min(3, points.length) }, (_, index) => Math.round(index * (points.length - 1) / (Math.min(3, points.length) - 1))))]
  const showYear = points.length > 1 && points[0].date.getUTCFullYear() !== points.at(-1)!.date.getUTCFullYear()

  const formatPointMeta = (point: NonNullable<typeof selected>): string => {
    const dateLabel = formatUtcChartDate(point.date, true)
    if (point.blockHeight <= 0) {
      return `${dateLabel}${MASTERNODE_META_SEPARATOR}0 ${NODE_KPI_COPY.payoutPlural}`
    }
    const base = `${NODE_CHARTS_COPY.blockPrefix}${point.blockHeight.toLocaleString('en-US')}${MASTERNODE_META_SEPARATOR}${dateLabel}`
    const count = point.count ?? 1
    return count > 1 ? `${base}${MASTERNODE_META_SEPARATOR}${count.toLocaleString('en-US')} ${NODE_KPI_COPY.payoutPlural}` : base
  }

  const slotWidth = points.length > 0 ? MN_CHART_WIDTH / points.length : MN_CHART_WIDTH
  const barWidth = Math.min(MN_CHART_MAX_BAR_WIDTH, slotWidth * MN_CHART_BAR_FILL_RATIO)
  const tooltipAlignClass = selectedIndex !== null && selectedIndex < points.length / 2
    ? 'right-2'
    : 'left-2'

  return (
    <section
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}
    >
      <header className={'flex min-h-[1.875rem] items-center gap-2.5'}>
        <span className={ICON_CHIP} aria-hidden={'true'}>
          <RewardsCoinIcon size={14} color={'currentColor'} />
        </span>
        <DashboardHeading id={titleId}>{NODE_CHARTS_COPY.payoutsTitle}</DashboardHeading>
      </header>
      <p id={descriptionId}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
          {NODE_CHARTS_COPY.payoutsDescription}
        </Text>
      </p>

      {loading && history === null ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PULSE}`} />
      ) : history === null ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_CHARTS_COPY.historyUnavailable}
          </Text>
        </div>
      ) : points.length === 0 ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_CHARTS_COPY.payoutsEmpty}
          </Text>
        </div>
      ) : hidden ? (
        <div className={`${MN_CHART_PLOT_HEIGHT} ${ANALYTICS_PLACEHOLDER}`}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_CHARTS_COPY.amountsHidden}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col gap-3'}>
          <div className={'flex flex-wrap items-baseline justify-between gap-2'} role={'status'} aria-live={'polite'}>
            <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[140%] tabular-nums'}>
              <SensitiveValue hidden={hidden} size={'card'}>
                <DashBigNumber>{davToDash(selected ? selected.amountDuffs : chart.totalDuffs)}</DashBigNumber>
                <span className={'font-medium'}> {DASH_UNIT}</span>
              </SensitiveValue>
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%] tabular-nums'}>
              {selected
                ? formatPointMeta(selected)
                : `${NODE_CHARTS_COPY.averageLabel} ${davToDashCompact(chart.averageDuffs, 4)} ${DASH_UNIT}`}
            </Text>
          </div>

          <div className={'grid grid-cols-[max-content_minmax(0,1fr)] pr-2'}>
            <span className={'mb-2.5 pr-2.5 text-right'} aria-hidden={'true'}>
              <Text size={10} weight={'medium'} color={'brand'} opacity={50}>{DASH_UNIT}</Text>
            </span>
            <div className={`col-start-1 flex ${MN_CHART_PLOT_HEIGHT} min-w-8 flex-col items-end justify-between pr-2.5`} aria-hidden={'true'}>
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
              aria-label={NODE_CHARTS_COPY.payoutsAriaLabel}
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
                  return Math.max(0, Math.min(points.length - 1, (index ?? points.length - 1) + (event.key === 'ArrowLeft' ? -1 : 1)))
                })
              }}
            >
              <svg className={'block size-full overflow-visible'} viewBox={`0 0 ${MN_CHART_WIDTH} ${MN_CHART_HEIGHT}`} preserveAspectRatio={'none'} aria-hidden={'true'}>
                {chart.ticks.map((tick, index) => {
                  const y = chart.ticks.length <= 1 ? MN_CHART_HEIGHT : index * MN_CHART_HEIGHT / (chart.ticks.length - 1)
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
                  const ratio = chartPointRatio(point.amountDuffs, chart.maxDuffs)
                  const barHeight = Math.max(point.amountDuffs > 0n ? 4 : 0, ratio * MN_CHART_HEIGHT)
                  const x = index * slotWidth + (slotWidth - barWidth) / 2
                  const y = MN_CHART_HEIGHT - barHeight
                  const isActive = selectedIndex === index
                  return (
                    <g key={point.txid !== '' ? `${point.txid}:${point.blockHeight}` : `day:${point.time}`}>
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
                <div className={`${POPOVER} pointer-events-none absolute ${tooltipAlignClass} top-2 z-10 flex min-w-44 flex-col gap-1 px-3 py-2.5`} role={'status'}>
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                    {formatPointMeta(selected)}
                  </Text>
                  <div className={'flex items-center justify-between gap-3'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={60}>
                      {NODE_CHARTS_COPY.payoutLabel}
                    </Text>
                    <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                      {`${davToDash(selected.amountDuffs)} ${DASH_UNIT}`}
                    </Text>
                  </div>
                </div>
              )}
            </div>

            <div className={'relative col-start-2 mt-2.5 h-3.5'} aria-hidden={'true'}>
              {tickIndexes.map(index => (
                <span key={index} className={'absolute -translate-x-1/2 whitespace-nowrap'} style={{ left: `${(index + 0.5) / points.length * 100}%` }}>
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={50}>
                    {formatUtcChartDate(points[index].date, showYear)}
                  </Text>
                </span>
              ))}
            </div>
          </div>
          <p id={hintId} className={'sr-only'}>{NODE_CHARTS_COPY.keyboardHint}</p>
        </div>
      )}
    </section>
  )
}
