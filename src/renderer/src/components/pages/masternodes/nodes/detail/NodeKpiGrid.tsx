import { Text } from '@renderer/components/dash-ui-kit-extended'
import {
  CalendarIconHighlighted,
  PercentIcon,
  RewardsCoinIcon,
  ShieldSmallIcon,
} from '@renderer/components/dash-ui-kit-extended/icons'
import DashBigNumber from '@renderer/components/ui/DashBigNumber'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import { NODE_KPI_COPY } from '@renderer/constants/masternodeDetail'
import { MASTERNODE_META_SEPARATOR, NODE_DETAIL_COPY } from '@renderer/constants/masternodeNodes'
import { REGISTERING_MASTERNODE_STATUS, UNIX_SECOND_MS } from '@renderer/constants/masternodes'
import { ICON_CHIP, SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import type { NodeKpiGridProps } from '@renderer/types/MasternodeDetail'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { davToDash } from '@renderer/utils/balance'
import { formatCreationDate, formatTimestamp } from '@renderer/utils/date'
import {
  formatApyPercent,
  formatPayoutCadence,
  resolveLastPayout,
  sumPayoutsDuffs,
  tierApyPercent,
} from '@renderer/utils/masternodeDetail'
import { formatBlockHeight, masternodeStatus } from '@renderer/utils/masternodeNodes'
import { formatAgo } from '@renderer/utils/timeLeft'

export default function NodeKpiGrid({
  node,
  history,
  historyLoading,
  stats,
  statsLoading,
  now,
}: NodeKpiGridProps): React.JSX.Element {
  const { format: formatFiat, rateReady } = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const status = masternodeStatus(node.status)
  const pendingRegistration = node.status === REGISTERING_MASTERNODE_STATUS

  const totalEarnedDuffs = sumPayoutsDuffs(history)
  const payoutCount = history?.payouts.length ?? 0
  const payoutCountLabel = payoutCount === 0
    ? NODE_KPI_COPY.noPayoutsYet
    : `${payoutCount.toLocaleString('en-US')} ${payoutCount === 1 ? NODE_KPI_COPY.payoutSingular : NODE_KPI_COPY.payoutPlural}`

  const resolvedLastPayout = resolveLastPayout(node, history)
  const lastPayoutDate = resolvedLastPayout.time != null ? new Date(resolvedLastPayout.time * UNIX_SECOND_MS) : null
  const lastPayoutPrimary = pendingRegistration
    ? NODE_DETAIL_COPY.pendingIndex
    : lastPayoutDate != null
      ? formatCreationDate(lastPayoutDate)
      : resolvedLastPayout.blockHeight != null
        ? formatBlockHeight(resolvedLastPayout.blockHeight)
        : node.lastPaidBlock === 0
          ? NODE_KPI_COPY.neverPaid
          : NODE_KPI_COPY.unavailable
  const lastPayoutSubtext = pendingRegistration
    ? null
    : [
      lastPayoutDate != null ? formatAgo(lastPayoutDate.getTime(), now) : null,
      lastPayoutDate != null && resolvedLastPayout.blockHeight != null ? formatBlockHeight(resolvedLastPayout.blockHeight) : null,
    ].filter(Boolean).join(MASTERNODE_META_SEPARATOR) || null

  const apyPercent = tierApyPercent(node, stats)
  const cadenceLabel = formatPayoutCadence(stats?.payoutIntervalSeconds ?? null)
  const poseScore = node.posePenaltyScore
  const poseToneClass = poseScore != null && poseScore > 0 ? 'text-[#cd2e00]! dark:text-[#ff6c47]!' : ''

  return (
    <div className={'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4'}>
      <section className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <RewardsCoinIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_KPI_COPY.totalEarned}
          </Text>
        </div>
        {historyLoading && history === null ? (
          <div className={'flex flex-col gap-2'}>
            <div className={'h-6 w-28 animate-pulse rounded-lg bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            <div className={'h-3.5 w-20 animate-pulse rounded bg-dash-primary-dark-blue/6 dark:bg-white/8'} />
          </div>
        ) : history === null ? (
          <div className={'flex flex-col gap-1'}>
            <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] tabular-nums'}>
              {NODE_KPI_COPY.unavailable}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {NODE_KPI_COPY.historyUnavailable}
            </Text>
          </div>
        ) : (
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5'}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] tabular-nums'}>
                <SensitiveValue hidden={hidden} size={'card'} label={NODE_KPI_COPY.amountHiddenLabel}>
                  <DashBigNumber>{davToDash(totalEarnedDuffs)}</DashBigNumber>
                </SensitiveValue>
              </Text>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                {DASH_UNIT}
              </Text>
            </div>
            <div className={'flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs'}>
              {rateReady && (
                <SensitiveValue hidden={hidden} size={'subtext'} label={NODE_KPI_COPY.fiatHiddenLabel}>
                  <Text size={12} weight={'medium'} color={'blue-mint'} className={'tabular-nums'}>
                    {formatApproxFiat(formatFiat(totalEarnedDuffs))}
                  </Text>
                </SensitiveValue>
              )}
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                {payoutCountLabel}
              </Text>
            </div>
          </div>
        )}
      </section>

      <section className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <CalendarIconHighlighted size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_KPI_COPY.lastPayout}
          </Text>
        </div>
        {historyLoading && node.lastPaidTime == null && node.lastPaidBlock == null ? (
          <div className={'flex flex-col gap-2'}>
            <div className={'h-6 w-28 animate-pulse rounded-lg bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            <div className={'h-3.5 w-24 animate-pulse rounded bg-dash-primary-dark-blue/6 dark:bg-white/8'} />
          </div>
        ) : (
          <div className={'flex min-w-0 flex-col gap-1'}>
            <span title={lastPayoutDate != null ? formatTimestamp(lastPayoutDate) : undefined}>
              <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] tabular-nums'}>
                {lastPayoutPrimary}
              </Text>
            </span>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
              {lastPayoutSubtext ?? (lastPayoutPrimary === NODE_KPI_COPY.neverPaid ? NODE_KPI_COPY.noPayoutsYet : NODE_KPI_COPY.unavailable)}
            </Text>
          </div>
        )}
      </section>

      <section className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <ShieldSmallIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_KPI_COPY.poseScore}
          </Text>
        </div>
        <div className={'flex min-w-0 flex-col gap-1.5'}>
          <div className={'flex flex-wrap items-center justify-between gap-2'}>
            <Text size={20} weight={'extrabold'} color={'brand'} className={`leading-[125%] tabular-nums ${poseToneClass}`}>
              {poseScore != null ? poseScore.toLocaleString('en-US') : NODE_KPI_COPY.unavailable}
            </Text>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </div>
          {poseScore != null && (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {poseScore > 0 ? NODE_KPI_COPY.penaltyActive : NODE_KPI_COPY.zeroPenalty}
            </Text>
          )}
        </div>
      </section>

      <section className={`flex min-w-0 flex-col gap-3 ${SURFACE_PANEL}`}>
        <div className={'flex items-center gap-2.5'}>
          <span className={ICON_CHIP} aria-hidden={'true'}>
            <PercentIcon size={14} color={'currentColor'} />
          </span>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {NODE_KPI_COPY.estimatedApy}
          </Text>
        </div>
        {statsLoading && stats === null ? (
          <div className={'flex flex-col gap-2'}>
            <div className={'h-6 w-20 animate-pulse rounded-lg bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            <div className={'h-3.5 w-24 animate-pulse rounded bg-dash-primary-dark-blue/6 dark:bg-white/8'} />
          </div>
        ) : (
          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text size={20} weight={'extrabold'} color={'brand'} className={'leading-[125%] tabular-nums'}>
              {formatApyPercent(apyPercent)}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
              {cadenceLabel != null ? `${NODE_KPI_COPY.cadencePrefix} ${cadenceLabel}` : NODE_KPI_COPY.cadenceUnavailable}
            </Text>
          </div>
        )}
      </section>
    </div>
  )
}
