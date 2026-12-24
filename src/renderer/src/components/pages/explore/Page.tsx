import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API } from '@renderer/api'
import type { ExploreStatusDto } from '@renderer/api/types'
import PageHeader from '@renderer/components/ui/PageHeader'
import { toast } from '@renderer/components/ui/Toast'
import { EXPLORE_ACTIVE_TABS, EXPLORE_HEADER_COPY, EXPLORE_PARAMS, EXPLORE_TAB_LABELS } from '@renderer/constants/explore'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ExploreTab } from '@renderer/enums/Explore'
import { useDexOrders } from '@renderer/hooks/useDex'
import type { ExplorePageProps } from '@renderer/types/Explore'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import AtmsTab from './AtmsTab'
import BuyDashTab from './BuyDashTab'
import GiftCardsTab from './GiftCardsTab'
import MerchantsTab from './MerchantsTab'
import SwapTab from './SwapTab'

export default function ExplorePage({ walletId }: ExplorePageProps): React.JSX.Element {
  const { status: appStatus } = useAuth()
  const network = appStatus?.network ?? 'mainnet'
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = enumParam(ExploreTab, searchParams.get(EXPLORE_PARAMS.tab), ExploreTab.Swap)
  const tab = EXPLORE_ACTIVE_TABS.includes(requested) ? requested : ExploreTab.Swap
  const { orders } = useDexOrders(walletId)
  const [dirStatus, setDirStatus] = useState<ExploreStatusDto | null>(null)
  const [syncing, setSyncing] = useState(false)

  const loadStatus = useCallback(async (): Promise<void> => {
    try {
      const next = await API.getExploreStatus(network)
      setDirStatus(next)
    } catch {
      // keep previous status
    }
  }, [network])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const selectTab = (next: ExploreTab): void => {
    setSearchParams(prev => withParams(prev, {
      [EXPLORE_PARAMS.tab]: next === ExploreTab.Swap ? null : next,
    }), { replace: true })
  }

  const handleEnableAndSync = async (): Promise<void> => {
    setSyncing(true)
    try {
      await API.setExploreConsent(true, network)
      const synced = await API.syncExploreDirectory(network, true)
      setDirStatus(synced)
      if (!synced.lastError && synced.installed) {
        toast.success('Directory ready')
      }
    } catch {
      toast.error('Could not download directory.')
    } finally {
      setSyncing(false)
    }
  }

  const handleSync = async (): Promise<void> => {
    setSyncing(true)
    try {
      const synced = await API.syncExploreDirectory(network, true)
      setDirStatus(synced)
      if (!synced.lastError) {
        toast.success('Directory updated')
      }
    } catch {
      toast.error('Could not refresh directory.')
    } finally {
      setSyncing(false)
    }
  }

  const handleRemoveData = async (): Promise<void> => {
    try {
      const next = await API.setExploreConsent(false, network)
      setDirStatus(next)
      toast.success('Directory data removed')
    } catch {
      toast.error('Could not remove directory data.')
    }
  }
  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        <PageHeader
          title={PAGE_HEADERS.explore.title}
          subtitle={EXPLORE_HEADER_COPY.subtitle}
        />

        <div className={`relative flex flex-col gap-5 rounded-3xl p-4 sm:p-[0.9375rem]! ${SURFACE_PANEL}`}>
          <div className={'flex flex-wrap items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 dark:border-white/12'}>
            <div role={'tablist'} aria-label={PAGE_HEADERS.explore.title} className={'flex items-center gap-7'}>
              {EXPLORE_ACTIVE_TABS.map((item) => {
                const active = tab === item
                const count = item === ExploreTab.Swap ? orders.length : null
                return (
                  <button
                    key={item}
                    type={'button'}
                    role={'tab'}
                    aria-selected={active}
                    data-state={active ? 'active' : 'inactive'}
                    onClick={() => selectTab(item)}
                    className={
                      'relative -mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] transition-colors ' +
                      'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-transparent after:transition-colors ' +
                      'data-[state=active]:border-dash-brand data-[state=active]:text-dash-primary-dark-blue data-[state=active]:after:bg-dash-brand ' +
                      'data-[state=inactive]:text-dash-primary-dark-blue/35 data-[state=inactive]:hover:text-dash-primary-dark-blue/60 ' +
                      'dark:data-[state=active]:border-dash-mint dark:data-[state=active]:text-white dark:data-[state=active]:after:bg-dash-mint ' +
                      'dark:data-[state=inactive]:text-white/35 dark:data-[state=inactive]:hover:text-white/60'
                    }
                  >
                    <span>{EXPLORE_TAB_LABELS[item]}</span>
                    {count !== null && count > 0 && (
                      <span
                        className={
                          active
                            ? 'min-w-8 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-sm font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
                            : 'min-w-8 rounded-full bg-dash-primary-dark-blue/4 px-2 py-0.5 text-center text-sm font-semibold text-dash-primary-dark-blue/35 dark:bg-white/6 dark:text-white/35'
                        }
                      >
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {tab === ExploreTab.Swap && <SwapTab walletId={walletId} />}
          {tab === ExploreTab.Merchants && (
            <MerchantsTab
              status={dirStatus}
              syncing={syncing}
              onEnableAndSync={() => void handleEnableAndSync()}
              onSync={() => void handleSync()}
              onRemoveData={() => void handleRemoveData()}
            />
          )}
          {tab === ExploreTab.Atms && (
            <AtmsTab
              status={dirStatus}
              syncing={syncing}
              onEnableAndSync={() => void handleEnableAndSync()}
              onSync={() => void handleSync()}
              onRemoveData={() => void handleRemoveData()}
            />
          )}
          {tab === ExploreTab.GiftCards && <GiftCardsTab walletId={walletId} />}
          {tab === ExploreTab.BuyDash && (
            <BuyDashTab
              walletId={walletId}
              onFindAtms={() => selectTab(ExploreTab.Atms)}
              onOpenSwap={() => selectTab(ExploreTab.Swap)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
