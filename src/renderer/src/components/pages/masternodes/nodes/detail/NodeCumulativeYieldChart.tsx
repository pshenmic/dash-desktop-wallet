import { useEffect, useId, useMemo, useState } from 'react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { PercentIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import DashBigNumber from '@renderer/components/ui/DashBigNumber'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  ANALYTICS_CROSSHAIR,
  ANALYTICS_DOT,
  ANALYTICS_FOCUS,
  ANALYTICS_PLACEHOLDER,
  ANALYTICS_PULSE,
  ANALYTICS_SERIES,
} from '@renderer/constants/dashboardAnalytics'
import {
  MN_CHART_HEIGHT,
  MN_CHART_PLOT_HEIGHT,
  MN_CHART_WIDTH,
  NODE_CHARTS_COPY,
} from '@renderer/constants/masternodeDetail'
import { MASTERNODE_META_SEPARATOR } from '@renderer/constants/masternodeNodes'
import { ICON_CHIP, POPOVER, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useNow } from '@renderer/hooks/useNow'
import type { NodeCumulativeYieldChartProps } from '@renderer/types/MasternodeDetail'
import { davToDash, davToDashCompact } from '@renderer/utils/balance'
import { formatTimestamp } from '@renderer/utils/date'
import {
  buildCumulativeYieldData,
  chartPointRatio,
  filterHistoryByPeriod,
  formatUtcChartDate,
  formatYieldPercent,
  nodeCollateralBasisDuffs,
} from '@renderer/utils/masternodeDetail'
import { formatStakeDashLabel, isSharedNode } from '@renderer/utils/masternodeNodes'

export default function NodeCumulativeYieldChart({
  node,
  history,
  loading,
  period,
  walletAddresses,
}: NodeCumulativeYieldChartProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const now = useNow()
  const [active, setActive] = useState<number | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  const hintId = useId()

  useEffect(() => { setActive(null) }, [period, history?.proTxHash])

  const collateralDuffs = useMemo(
    () => nodeCollateralBasisDuffs(node, walletAddresses),
    [node, walletAddresses],
  )
  const filtered = useMemo(() => filterHistoryByPeriod(history, period, now), [history, period, now])
  const chart = useMemo(
    () => buildCumulativeYieldData(filtered?.payouts ?? [], collateralDuffs, { period, nowMs: now }),
    [filtered, collateralDuffs, period, now],
  )
  const { points } = chart
  const shared = isSharedNode(node)
  const selectedIndex = active === null || points.length === 0 ? null : Math.min(active, points.length - 1)
  const selected = selectedIndex === null ? undefined : points[selectedIndex]
  const readout = selected ?? points.at(-1)
  const tickIndexes = points.length <= 1
    ? [0]
    : [...new Set(Array.from({ length: Math.min(3, points.length) }, (_, index) => Math.round(index * (points.length - 1) / (Math.min(3, points.length) - 1))))]
  const showYear = points.length > 1 && points[0].date.getUTCFullYear() !== points.at(-1)!.date.getUTCFullYear()

  const linePoints = points.map((point, index) => {
    const x = points.length === 1 ? MN_CHART_WIDTH / 2 : (index + 0.5) / points.length * MN_CHART_WIDTH
    const y = (1 - chartPointRatio(point.cumulativeDuffs, chart.maxDuffs)) * MN_CHART_HEIGHT
    return { x, y }
  })
  const linePath = linePoints.length === 1
    ? `M 0 ${linePoints[0].y} L ${MN_CHART_WIDTH} ${linePoints[0].y}`
    : linePoints.map((pt, index) => `${index === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ')
  const areaPath = linePoints.length === 1
    ? `${linePath} L ${MN_CHART_WIDTH} ${MN_CHART_HEIGHT} L 0 ${MN_CHART_HEIGHT} Z`
    : linePoints.length > 1
      ? `${linePath} L ${linePoints.at(-1)!.x} ${MN_CHART_HEIGHT} L ${linePoints[0].x} ${MN_CHART_HEIGHT} Z`
      : ''

  const tooltipAlignClass = selectedIndex !== null && selectedIndex < points.length / 2
    ? 'right-2'
    : 'left-2'
  const lastPointIndex = Math.max(0, points.length - 1)
  const lastPointLeft = points.length === 1 ? 50 : (lastPointIndex + 0.5) / points.length * 100
  const lastPointTop = points.length > 0
    ? (1 - chartPointRatio(points[lastPointIndex].cumulativeDuffs, chart.maxDuffs)) * 100
    : 100
  const basisLabel = collateralDuffs > 0n
    ? `${NODE_CHARTS_COPY.vsCollateralPrefix} ${formatStakeDashLabel(collateralDuffs)} ${shared ? NODE_CHARTS_COPY.stakeSuffix : NODE_CHARTS_COPY.collateralSuffix}`
    : null

  return (
    <section
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}
    >
      <header className={'flex min-h-[1.875rem] items-center justify-between gap-2.5'}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <PercentIcon size={14} color={'currentColor'} />
          </span>
          <DashboardHeading id={titleId}>{NODE_CHARTS_COPY.cumulativeTitle}</DashboardHeading>
        </div>
        {readout != null && collateralDuffs > 0n && !hidden && (
          <span className={'inline-flex shrink-0 items-center rounded-full bg-[#4fc24f]/12 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#2d8a2d] dark:bg-dash-mint/12 dark:text-dash-mint'}>
            {`+${formatYieldPercent(readout.yieldPercent)}`}
          </span>
        )}
      </header>
      <p id={descriptionId}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%]'}>
          {basisLabel ?? NODE_CHARTS_COPY.cumulativeDescription}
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
            {NODE_CHARTS_COPY.cumulativeEmpty}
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
                <DashBigNumber>{davToDash(readout!.cumulativeDuffs)}</DashBigNumber>
                <span className={'font-medium'}> {DASH_UNIT}</span>
              </SensitiveValue>
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[120%] tabular-nums'}>
              {formatUtcChartDate(readout!.date, true)}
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
              aria-label={NODE_CHARTS_COPY.cumulativeAriaLabel}
              aria-describedby={hintId}
              onPointerMove={(event) => {
                const bounds = event.currentTarget.getBoundingClientRect()
                setActive(Math.max(0, Math.min(points.length - 1, Math.floor((event.clientX - bounds.left) / bounds.width * points.length))))
              }}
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
                <path d={areaPath} className={ANALYTICS_SERIES.core.area} />
                <path
                  d={linePath}
                  fill={'none'}
                  className={ANALYTICS_SERIES.core.stroke}
                  strokeWidth={2}
                  strokeLinejoin={'round'}
                  strokeLinecap={'round'}
                  vectorEffect={'non-scaling-stroke'}
                />
              </svg>

              <span
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${ANALYTICS_DOT} ${ANALYTICS_SERIES.core.fill}`}
                style={{ left: `${lastPointLeft}%`, top: `${lastPointTop}%` }}
              />

              {selected && selectedIndex !== null && (
                <>
                  <div
                    className={`pointer-events-none absolute inset-y-0 ${ANALYTICS_CROSSHAIR}`}
                    style={{ left: `${points.length === 1 ? 50 : (selectedIndex + 0.5) / points.length * 100}%` }}
                  />
                  <span
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${ANALYTICS_DOT} ${ANALYTICS_SERIES.core.fill}`}
                    style={{
                      left: `${points.length === 1 ? 50 : (selectedIndex + 0.5) / points.length * 100}%`,
                      top: `${(1 - chartPointRatio(selected.cumulativeDuffs, chart.maxDuffs)) * 100}%`,
                    }}
                  />
                  <div className={`${POPOVER} pointer-events-none absolute ${tooltipAlignClass} top-2 z-10 flex min-w-48 flex-col gap-1 px-3 py-2.5`} role={'status'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                      {selected.blockHeight > 0
                        ? `${NODE_CHARTS_COPY.blockPrefix}${selected.blockHeight.toLocaleString('en-US')}${MASTERNODE_META_SEPARATOR}${formatTimestamp(selected.date)}`
                        : formatUtcChartDate(selected.date, true)}
                    </Text>
                    <div className={'flex items-center justify-between gap-3'}>
                      <Text size={10} weight={'medium'} color={'brand'} opacity={60}>
                        {NODE_CHARTS_COPY.cumulativeLabel}
                      </Text>
                      <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                        {`${davToDash(selected.cumulativeDuffs)} ${DASH_UNIT}`}
                      </Text>
                    </div>
                    {collateralDuffs > 0n && (
                      <div className={'flex items-center justify-between gap-3'}>
                        <Text size={10} weight={'medium'} color={'brand'} opacity={60}>
                          {NODE_CHARTS_COPY.yieldLabel}
                        </Text>
                        <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums text-[#2d8a2d]! dark:text-dash-mint!'}>
                          {`+${formatYieldPercent(selected.yieldPercent)}`}
                        </Text>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className={'relative col-start-2 mt-2.5 h-3.5'} aria-hidden={'true'}>
              {tickIndexes.map(index => (
                <span key={index} className={'absolute -translate-x-1/2 whitespace-nowrap'} style={{ left: `${points.length === 1 ? 50 : (index + 0.5) / points.length * 100}%` }}>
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
