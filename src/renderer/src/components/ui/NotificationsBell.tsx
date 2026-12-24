import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NotificationIcon } from '@renderer/components/dash-ui-kit-extended'
import type { DashPayNotificationDto } from '@renderer/api/types'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useDashPayNotifications } from '@renderer/hooks/useDashPayEnhancements'
import { useRipple } from '@renderer/hooks/useRipple'
import NotificationsPopover from './NotificationsPopover'

const bellButtonClass = `
  size-12
  overflow-visible
  relative
  flex
  items-center
  justify-center
  cursor-pointer
  rounded-[.9375rem]
  dash-block
  dash-black-border
  group
`

export default function NotificationsBell(): React.JSX.Element {
  const { status } = useAuth()
  const walletId = status?.selectedWalletId ?? null
  const { notifications, unreadCount, loading, refresh, markRead } = useDashPayNotifications(walletId)
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const ripple = useRipple()
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleToggle = (): void => {
    setOpen(prev => {
      const next = !prev
      if (next) refresh()
      return next
    })
  }

  const handleSelect = (item: DashPayNotificationDto): void => {
    if (item.readAt == null) void markRead([item.id])
    setOpen(false)
    if (item.kind === 'contact_request' || item.kind === 'contact_accepted') {
      if (item.counterpartyId) navigate(`/dashpay?contact=${encodeURIComponent(item.counterpartyId)}`)
      else navigate('/dashpay?tab=contacts')
    } else if (item.kind === 'payment_received') {
      navigate(item.txid ? `/transactions?txid=${encodeURIComponent(item.txid)}` : '/transactions')
    } else if (item.kind === 'app_connect') {
      navigate('/dashpay?tab=apps')
    } else {
      navigate('/dashpay')
    }
  }

  return (
    <div ref={containerRef} className={'relative'}>
      <button
        type={'button'}
        aria-label={'Notifications'}
        aria-expanded={open}
        onMouseEnter={ripple.onMouseEnter}
        onMouseMove={ripple.onMouseMove}
        onMouseLeave={ripple.onMouseLeave}
        onClick={handleToggle}
        className={bellButtonClass}
        title={'Notifications'}
      >
        <NotificationIcon size={22} color={'currentColor'} className={'dash-text-default'} />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread`}
            className={'absolute -top-1.5 -right-1.5 flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-dash-brand dark:bg-dash-mint text-[.625rem] font-extrabold text-white dark:text-dash-primary-dark-blue leading-none shadow-sm'}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <NotificationsPopover
          notifications={notifications}
          unreadCount={unreadCount}
          loading={loading}
          onMarkAllRead={() => void markRead()}
          onSelect={handleSelect}
        />
      )}
    </div>
  )
}
