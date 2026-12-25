import { ChevronIcon, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import IdentityAvatar from '@renderer/components/ui/IdentityAvatar'
import ShareBar from '@renderer/components/ui/ShareBar'
import StatusPill from '@renderer/components/ui/StatusPill'
import {
  CONTEST_AVATAR_LIMIT,
  CONTEST_AVATAR_CLASS,
  CONTEST_DETAIL_COPY,
  CONTEST_LIST_SEPARATOR,
  CONTEST_ROW_CHEVRON_CLASS,
  CONTEST_ROW_COPY,
  CONTEST_STATUS_PILLS,
  CONTEST_VOTE_FORMS,
} from '@renderer/constants/nameContests'
import { LIST_ROW_CLASS } from '@renderer/constants/listToolbar'
import { IdentityAvatarSize } from '@renderer/enums/IdentityAvatarSize'
import { ContestStatus } from '@renderer/enums/Masternodes'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { ContestTableRowProps } from '@renderer/types/NameContests'
import { contestKey } from '@renderer/utils/contestedResources'
import { countLabel } from '@renderer/utils/countLabel'
import { fullDpnsName } from '@renderer/utils/dpnsLabel'
import { contestLeader, contestStatus, formatShare, isEndingSoon } from '@renderer/utils/nameContests'
import { formatTimeLeft } from '@renderer/utils/timeLeft'

export default function ContestTableRow({ contest, now, network, onOpen }: ContestTableRowProps): React.JSX.Element {
  const leader = contestLeader(contest)
  const avatars = contest.contenders.slice(0, CONTEST_AVATAR_LIMIT)
  const extra = contest.contenders.length - avatars.length
  const { status, waitingForOutcome } = contestStatus(contest, now)
  const pill = CONTEST_STATUS_PILLS[status]
  const endsAt = contest.voteEndsAt
  const showCountdown = status === ContestStatus.Open && !waitingForOutcome && endsAt != null

  return (
    <button
      type={'button'}
      onClick={() => onOpen(contestKey(contest))}
      className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60 ${LIST_ROW_CLASS}`}
    >
      <div className={'flex min-w-0 flex-1 flex-col gap-1.5'}>
        <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
          <Text size={14} weight={'medium'} color={'brand'} className={'min-w-0 truncate'}>{fullDpnsName(contest.label)}</Text>
          {contest.walletIdentifiers.length > 0 && (
            <CustomBadge variant={'accent'} size={'xs'} text={CONTEST_DETAIL_COPY.yourIdentity} className={'shrink-0'} />
          )}
          {avatars.length > 0 && (
            <span className={'flex shrink-0 items-center'}>
              {avatars.map(contender => (
                <span key={contender.identifier} className={CONTEST_AVATAR_CLASS}>
                  <IdentityAvatar identifier={contender.identifier} size={IdentityAvatarSize.Xs} />
                </span>
              ))}
              {extra > 0 && <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'ml-1'}>{`+${extra}`}</Text>}
            </span>
          )}
          {showCountdown
            ? <StatusPill tone={isEndingSoon(contest, now, network) ? StatusPillTone.Warning : pill.tone}>{formatTimeLeft(endsAt, now)}</StatusPill>
            : <StatusPill tone={pill.tone}>{waitingForOutcome ? CONTEST_ROW_COPY.pending : pill.label}</StatusPill>}
          {leader.label != null && (
            <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'whitespace-nowrap tabular-nums'}>
              {`${countLabel(leader.votes, CONTEST_VOTE_FORMS)}${CONTEST_LIST_SEPARATOR}${formatShare(leader.share)}`}
            </Text>
          )}
        </div>
        {leader.label == null ? (
          <Text size={12} opacity={50}>{CONTEST_ROW_COPY.none}</Text>
        ) : (
          <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
            <HighlightedIdentifier className={'min-w-0 text-[.625rem]! leading-3.5! [&>div]:leading-3.5! font-medium! break-all text-dash-primary-dark-blue/70 dark:text-white/70'}>
              {leader.label}
            </HighlightedIdentifier>
            <ShareBar share={leader.share} className={'w-20 shrink-0'} />
          </div>
        )}
      </div>
      <ChevronIcon size={12} color={'currentColor'} className={CONTEST_ROW_CHEVRON_CLASS} />
    </button>
  )
}
