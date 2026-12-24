import { CheckIcon, NotificationIcon, ReceiveIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { ContactsIcon, KeyIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import type { DashPayNotificationDto, DashPayNotificationKindDto } from '@renderer/api/types'
import { DASHPAY_PROFILE_COPY, NOTIFICATION_KIND_LABELS } from '@renderer/constants/dashPayEnhancements'
import { CHIP_ACTION, POPOVER, POPOVER_OPTION } from '@renderer/constants/surfaces'
import { formatShortTimestamp } from '@renderer/utils/dashPayShare'

interface NotificationsPopoverProps {
  notifications: DashPayNotificationDto[]
  unreadCount: number
  loading: boolean
  onMarkAllRead: () => void
  onSelect: (item: DashPayNotificationDto) => void
}

function NotificationGlyph({ kind }: { kind: DashPayNotificationKindDto }): React.JSX.Element {
  if (kind === 'payment_received') return <ReceiveIcon size={15} color={'currentColor'} />
  if (kind === 'app_connect') return <KeyIcon size={15} color={'currentColor'} />
  if (kind === 'contact_accepted') return <CheckIcon size={15} color={'currentColor'} className={'[&_circle]:hidden'} />
  if (kind === 'contact_request') return <ContactsIcon size={15} color={'currentColor'} />
  return <NotificationIcon size={15} color={'currentColor'} />
}

export default function NotificationsPopover({
  notifications,
  unreadCount,
  loading,
  onMarkAllRead,
  onSelect,
}: NotificationsPopoverProps): React.JSX.Element {
  return (
    <div
      role={'dialog'}
      aria-label={DASHPAY_PROFILE_COPY.notifications}
      className={`absolute right-0 top-[calc(100%+0.625rem)] z-50 w-[23rem] max-w-[90vw] ${POPOVER}`}
    >
      <div className={'flex items-center justify-between gap-2 px-2.5 py-2'}>
        <div className={'flex items-center gap-2'}>
          <Text reset size={14} weight={'extrabold'} color={'brand'}>
            {DASHPAY_PROFILE_COPY.notifications}
          </Text>
          {unreadCount > 0 && (
            <span className={'rounded-full bg-dash-brand/12 dark:bg-dash-mint/15 px-2 py-0.5 text-[.6875rem] font-bold dash-text-primary'}>
              {unreadCount}
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button type={'button'} onClick={onMarkAllRead} className={`${CHIP_ACTION} text-[.6875rem] font-semibold`}>
            {DASHPAY_PROFILE_COPY.markAllRead}
          </button>
        )}
      </div>

      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10 mx-1'} />

      <div className={'mt-1 max-h-[24rem] overflow-y-auto flex flex-col gap-0.5'}>
        {loading && notifications.length === 0 ? (
          <div className={'px-3 py-6 text-center'}>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>Loading…</Text>
          </div>
        ) : notifications.length === 0 ? (
          <div className={'flex flex-col items-center gap-2 px-3 py-8'}>
            <span className={'flex size-10 items-center justify-center rounded-xl dash-block-5 dash-text-default opacity-50'}>
              <NotificationIcon size={18} color={'currentColor'} />
            </span>
            <Text reset size={14} weight={'bold'} color={'brand'} opacity={60}>
              {DASHPAY_PROFILE_COPY.noNotifications}
            </Text>
          </div>
        ) : (
          notifications.map(item => {
            const unread = item.readAt == null
            return (
              <button
                key={item.id}
                type={'button'}
                onClick={() => onSelect(item)}
                className={`flex w-full items-start gap-3 text-left ${POPOVER_OPTION} ${unread ? 'dash-block-accent-5' : ''}`}
              >
                <span className={'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'}>
                  <NotificationGlyph kind={item.kind} />
                </span>
                <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                  <div className={'flex items-center justify-between gap-2'}>
                    <div className={'flex min-w-0 items-center gap-1.5'}>
                      {unread && <span className={'size-1.5 shrink-0 rounded-full bg-dash-brand dark:bg-dash-mint'} />}
                      <Text reset size={12} weight={'bold'} color={'brand'} className={'truncate'}>
                        {item.title}
                      </Text>
                    </div>
                    <span className={'shrink-0 text-[.625rem] font-medium dash-text-default opacity-45'}>
                      {NOTIFICATION_KIND_LABELS[item.kind]}
                    </span>
                  </div>
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={60} className={'break-all leading-[135%]'}>
                    {item.body}
                  </Text>
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={40}>
                    {formatShortTimestamp(item.createdAt)}
                  </Text>
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
