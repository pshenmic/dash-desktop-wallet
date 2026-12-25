import { HighlightedIdentifier, SignIcon } from '@renderer/components/dash-ui-kit-extended'
import { CopyIcon2, ExternalLinkIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import ContextMenu from '@renderer/components/ui/ContextMenu'
import CopyButton from '@renderer/components/ui/CopyButton'
import {
  DAO_ROW_ICON_CIRCLE_CLASS,
  DAO_ROW_IDENTIFIER_CLASS,
  DAO_ROW_PILL_BASE_CLASS,
} from '@renderer/constants/dao'
import { LIST_ROW_CLASS } from '@renderer/constants/listToolbar'
import {
  CONTEST_COPY_BUTTON_CLASS,
  CONTEST_DETAIL_COPY,
  CONTEST_ROW_COPY,
  CONTEST_STATUS_PILL_CLASSES,
  CONTEST_STATUS_PILLS,
  PERCENT_SCALE,
} from '@renderer/constants/nameContests'
import { ContestStatus } from '@renderer/enums/Masternodes'
import type { ContextMenuItem } from '@renderer/types/ContextMenu'
import type { ContestTableRowProps } from '@renderer/types/NameContests'
import { contestKey } from '@renderer/utils/contestedResources'
import { fullDpnsName } from '@renderer/utils/dpnsLabel'
import {
  contestLeader,
  contestRowMetaLabel,
  contestRowSecondary,
  contestStatus,
  formatShare,
  isEndingSoon,
} from '@renderer/utils/nameContests'

export default function ContestTableRow({ contest, now, network, onOpen }: ContestTableRowProps): React.JSX.Element {
  const key = contestKey(contest)
  const fullName = fullDpnsName(contest.label)
  const leader = contestLeader(contest)
  const secondary = contestRowSecondary(contest, leader)
  const metaLabel = contestRowMetaLabel(contest, now)
  const { status, waitingForOutcome } = contestStatus(contest, now)
  const pill = CONTEST_STATUS_PILLS[status]
  const endingSoon = isEndingSoon(contest, now, network)
  const fillPercent = Math.min(PERCENT_SCALE, Math.max(0, leader.share * PERCENT_SCALE))

  let pillClass: string = CONTEST_STATUS_PILL_CLASSES[status]
  let pillLabel: string = pill.label
  if (status === ContestStatus.Open) {
    if (waitingForOutcome) {
      pillClass = CONTEST_STATUS_PILL_CLASSES.pendingOutcome
      pillLabel = CONTEST_ROW_COPY.pending
    } else if (endingSoon) {
      pillClass = CONTEST_STATUS_PILL_CLASSES.endingSoon
      pillLabel = CONTEST_ROW_COPY.endingSoon
    }
  }

  const menuItems: ContextMenuItem[] = [
    {
      id: 'open',
      label: CONTEST_ROW_COPY.open,
      icon: <ExternalLinkIcon size={10} color={'currentColor'} />,
      onSelect: () => onOpen(key),
    },
    ...(secondary.copyable ? [{
      id: 'copy',
      label: CONTEST_ROW_COPY.copyContenderId,
      icon: <CopyIcon2 size={10} color={'currentColor'} />,
      onSelect: () => { void navigator.clipboard.writeText(secondary.text) },
    }] : []),
  ]

  return (
    <ContextMenu title={CONTEST_ROW_COPY.menuTitle} items={menuItems}>
      <div className={`relative flex cursor-pointer items-center justify-between gap-3 ${LIST_ROW_CLASS}`}>
        <button
          type={'button'}
          onClick={() => onOpen(key)}
          aria-label={`${CONTEST_ROW_COPY.open} ${fullName}`}
          className={'absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/60 dark:focus-visible:ring-dash-mint/60'}
        />

        <div className={'pointer-events-none flex min-w-0 flex-1 items-center gap-2'}>
          <span aria-hidden={'true'} className={DAO_ROW_ICON_CIRCLE_CLASS}>
            <SignIcon size={15} color={'currentColor'} />
          </span>

          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <div className={'flex min-w-0 flex-wrap items-center gap-2'}>
              <span className={'min-w-0 truncate text-xs font-extrabold leading-[1.2] dash-text-default'}>
                {fullName}
              </span>
              <span className={`${DAO_ROW_PILL_BASE_CLASS} ${pillClass}`}>
                {status === ContestStatus.Open && !waitingForOutcome && !endingSoon && (
                  <span aria-hidden={'true'} className={'size-1 shrink-0 rounded-full bg-current'} />
                )}
                <span>{pillLabel}</span>
              </span>
              {contest.walletIdentifiers.length > 0 && (
                <span className={`${DAO_ROW_PILL_BASE_CLASS} bg-dash-brand/8 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint`}>
                  {CONTEST_DETAIL_COPY.yourIdentity}
                </span>
              )}
              <span className={'shrink-0 text-[0.625rem] font-medium leading-[1.2] whitespace-nowrap tabular-nums text-dash-primary-dark-blue/64 dark:text-white/48'}>
                {metaLabel}
              </span>
            </div>

            <div className={'flex min-w-0 items-center gap-1.5'}>
              {secondary.copyable ? (
                <>
                  <HighlightedIdentifier className={DAO_ROW_IDENTIFIER_CLASS}>
                    {secondary.text}
                  </HighlightedIdentifier>
                  <span className={'pointer-events-auto relative z-10 inline-flex shrink-0'}>
                    <CopyButton
                      text={secondary.text}
                      label={CONTEST_ROW_COPY.copyContenderId}
                      className={CONTEST_COPY_BUTTON_CLASS}
                    />
                  </span>
                </>
              ) : (
                <span className={'text-[0.625rem] leading-3.5 font-medium text-dash-primary-dark-blue/64 dark:text-white/48'}>
                  {secondary.text}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className={'pointer-events-none flex w-28 shrink-0 flex-col items-end justify-center gap-1.5'}>
          <span className={'text-xs font-medium leading-[1.2] whitespace-nowrap tabular-nums text-dash-brand dark:text-dash-mint'}>
            {formatShare(leader.share)}
          </span>
          <div className={'h-1 w-28 overflow-hidden rounded-[4px] bg-dash-brand/12 dark:bg-dash-mint/12'}>
            <div
              className={'h-full rounded-[4px] bg-dash-brand dark:bg-dash-mint'}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>
      </div>
    </ContextMenu>
  )
}
