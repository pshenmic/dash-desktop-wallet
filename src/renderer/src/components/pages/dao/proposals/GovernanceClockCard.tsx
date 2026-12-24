import { Text } from '@renderer/components/dash-ui-kit-extended'
import { CalendarIconHighlighted, WalletIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  GOVERNANCE_CLOCK_COPY,
  PROPOSAL_CARD_CLASS,
  PROPOSAL_DIVIDER_CLASS,
  PROPOSAL_PROGRESS_FILL_BRAND_CLASS,
  PROPOSAL_PROGRESS_FILL_GREEN_CLASS,
  PROPOSAL_PROGRESS_TRACK_CLASS,
} from '@renderer/constants/governanceProposals'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { GovernanceClockCardProps } from '@renderer/types/GovernanceProposals'
import { davToDash } from '@renderer/utils/balance'
import { formatTimeLeft } from '@renderer/utils/timeLeft'

export default function GovernanceClockCard({
  clock,
  loading,
  now,
}: GovernanceClockCardProps): React.JSX.Element {
  if (clock == null) {
    if (loading) {
      return <ListSkeleton rows={1} rowClassName={'h-[7.25rem] rounded-[1rem]'} />
    }
    return <></>
  }

  const cyclePct = Math.round(Math.min(1, Math.max(0, clock.cycleProgress)) * 100)
  const budgetPct = clock.budgetDuffs > 0n
    ? Math.min(100, Number((clock.committedDuffs * 10000n) / clock.budgetDuffs) / 100)
    : 0
  const etaMs = clock.superblockEta * 1000
  const cutoffMs = clock.votingCutoffEstimate * 1000

  return (
    <div className={PROPOSAL_CARD_CLASS}>
      <div className={'grid grid-cols-1 gap-4 md:grid-cols-[1fr_1px_1fr]!'}>
        <div className={'flex flex-col gap-2.5 min-w-0'}>
          <div className={'flex items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2 min-w-0'}>
              <span className={'inline-flex shrink-0 text-dash-brand dark:text-dash-mint'}>
                <CalendarIconHighlighted size={16} color={'currentColor'} />
              </span>
              <Text size={12} weight={'bold'} color={'brand'}>
                {GOVERNANCE_CLOCK_COPY.nextSuperblock}
              </Text>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                {`${GOVERNANCE_CLOCK_COPY.blockPrefix} #${clock.nextSuperblock.toLocaleString('en-US')}`}
              </Text>
            </div>
            <StatusPill tone={clock.votingOpen ? StatusPillTone.Success : StatusPillTone.Warning}>
              {clock.votingOpen ? GOVERNANCE_CLOCK_COPY.votingOpen : GOVERNANCE_CLOCK_COPY.votingClosed}
            </StatusPill>
          </div>
          <div className={PROPOSAL_PROGRESS_TRACK_CLASS} aria-label={GOVERNANCE_CLOCK_COPY.nextSuperblock}>
            <div
              className={PROPOSAL_PROGRESS_FILL_BRAND_CLASS}
              style={{ width: `${cyclePct}%` }}
            />
          </div>
          <div className={'flex flex-wrap items-center justify-between gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
              {`${clock.blocksToSuperblock.toLocaleString('en-US')} ${GOVERNANCE_CLOCK_COPY.blocksLeft} · ${formatTimeLeft(etaMs, now)}`}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
              {clock.votingOpen
                ? `${GOVERNANCE_CLOCK_COPY.cutoffLabel}: ${formatTimeLeft(cutoffMs, now)}`
                : `${GOVERNANCE_CLOCK_COPY.cutoffLabel}: #${clock.votingCutoffHeight.toLocaleString('en-US')}`}
            </Text>
          </div>
        </div>

        <div aria-hidden={'true'} className={`hidden md:block! w-px bg-dash-primary-dark-blue/10 dark:bg-white/10`} />
        <div aria-hidden={'true'} className={`md:hidden! ${PROPOSAL_DIVIDER_CLASS}`} />

        <div className={'flex flex-col gap-2.5 min-w-0'}>
          <div className={'flex items-center justify-between gap-2'}>
            <div className={'flex items-center gap-2 min-w-0'}>
              <span className={'inline-flex shrink-0 text-dash-green'}>
                <WalletIcon size={15} color={'currentColor'} />
              </span>
              <Text size={12} weight={'bold'} color={'brand'}>
                {GOVERNANCE_CLOCK_COPY.budgetLabel}
              </Text>
            </div>
            <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${davToDash(clock.budgetDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
          <div className={PROPOSAL_PROGRESS_TRACK_CLASS} aria-label={GOVERNANCE_CLOCK_COPY.budgetLabel}>
            <div
              className={PROPOSAL_PROGRESS_FILL_GREEN_CLASS}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className={'flex flex-wrap items-center justify-between gap-2'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
              {`${GOVERNANCE_CLOCK_COPY.committedLabel}: ${davToDash(clock.committedDuffs)} ${DASH_UNIT} (${clock.passingCount} ${GOVERNANCE_CLOCK_COPY.passingSuffix})`}
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'tabular-nums'}>
              {`${GOVERNANCE_CLOCK_COPY.availableLabel}: ${davToDash(clock.availableDuffs)} ${DASH_UNIT}`}
            </Text>
          </div>
        </div>
      </div>
    </div>
  )
}
