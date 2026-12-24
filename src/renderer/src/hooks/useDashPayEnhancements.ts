import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type {
  AppConnectGrantDto,
  DashPayNotificationDto,
  DashPayProfileDto,
} from '@renderer/api/types'
import { NOTIFICATIONS_POLL_MS } from '@renderer/constants/dashPayEnhancements'

const listeners = new Set<() => void>()

export function emitDashPaySocialRefresh(): void {
  for (const listener of listeners) listener()
}

export function useDashPayProfile(walletId: string | null, identifier: string | null): {
  profile: DashPayProfileDto | null
  loading: boolean
  refresh: () => void
  setProfile: (next: DashPayProfileDto | null) => void
} {
  const [profile, setProfile] = useState<DashPayProfileDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick(value => value + 1), [])

  useEffect(() => {
    listeners.add(refresh)
    return () => { listeners.delete(refresh) }
  }, [refresh])

  useEffect(() => {
    if (!walletId || !identifier) {
      setProfile(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    API.getDashPayProfile(walletId, identifier)
      .then(result => {
        if (!cancelled) setProfile(result)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [walletId, identifier, tick])

  return { profile, loading, refresh, setProfile }
}

export function useDashPayNotifications(walletId: string | null): {
  notifications: DashPayNotificationDto[]
  unreadCount: number
  loading: boolean
  refresh: () => void
  markRead: (ids?: string[]) => Promise<void>
} {
  const [notifications, setNotifications] = useState<DashPayNotificationDto[]>([])
  const [loading, setLoading] = useState(false)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick(value => value + 1), [])

  useEffect(() => {
    listeners.add(refresh)
    return () => { listeners.delete(refresh) }
  }, [refresh])

  useEffect(() => {
    if (!walletId) {
      setNotifications([])
      return
    }
    let cancelled = false
    setLoading(true)
    API.getDashPayNotifications(walletId)
      .then(result => {
        if (!cancelled) setNotifications(result)
      })
      .catch(() => {
        if (!cancelled) setNotifications([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [walletId, tick])

  useEffect(() => {
    if (!walletId) return
    const timer = window.setInterval(refresh, NOTIFICATIONS_POLL_MS)
    return () => window.clearInterval(timer)
  }, [walletId, refresh])

  const markRead = useCallback(async (ids?: string[]): Promise<void> => {
    if (!walletId) return
    const updated = await API.markDashPayNotificationsRead(walletId, ids)
    setNotifications(updated)
  }, [walletId])

  const unreadCount = notifications.reduce((count, item) => count + (item.readAt == null ? 1 : 0), 0)
  return { notifications, unreadCount, loading, refresh, markRead }
}

export function useConnectedApps(walletId: string | null): {
  apps: AppConnectGrantDto[]
  loading: boolean
  refresh: () => void
  setApps: (next: AppConnectGrantDto[]) => void
} {
  const [apps, setApps] = useState<AppConnectGrantDto[]>([])
  const [loading, setLoading] = useState(false)
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick(value => value + 1), [])

  useEffect(() => {
    listeners.add(refresh)
    return () => { listeners.delete(refresh) }
  }, [refresh])

  useEffect(() => {
    if (!walletId) {
      setApps([])
      return
    }
    let cancelled = false
    setLoading(true)
    API.getConnectedApps(walletId)
      .then(result => {
        if (!cancelled) setApps(result)
      })
      .catch(() => {
        if (!cancelled) setApps([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [walletId, tick])

  return { apps, loading, refresh, setApps }
}
