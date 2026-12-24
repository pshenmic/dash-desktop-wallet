import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { API } from '@renderer/api'
import type { ExploreStatusDto } from '@renderer/api/types'
import PageHeader from '@renderer/components/ui/PageHeader'
import { toast } from '@renderer/components/ui/Toast'
import {
  EXPLORE_HEADER_COPY,
  EXPLORE_PARAMS,
  EXPLORE_TAB_LABELS,
} from '@renderer/constants/explore'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ExploreTab } from '@renderer/enums/Explore'
import type { ExplorePageProps } from '@renderer/types/Explore'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import AtmsTab from './AtmsTab'
import BuyDashTab from './BuyDashTab'
import MerchantsTab from './MerchantsTab'

const EXPLORE_TAB_ITEMS = [
  { value: ExploreTab.Merchants, label: EXPLORE_TAB_LABELS[ExploreTab.Merchants] },
  { value: ExploreTab.Atms, label: EXPLORE_TAB_LABELS[ExploreTab.Atms] },
  { value: ExploreTab.BuyDash, label: EXPLORE_TAB_LABELS[ExploreTab.BuyDash] },
] as const

export default function ExplorePage({ walletId }: ExplorePageProps): React.JSX.Element {
  const { status: appStatus } = useAuth()
  const network = appStatus?.network ?? 'mainnet'
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = enumParam(ExploreTab, searchParams.get(EXPLORE_PARAMS.tab), ExploreTab.Merchants)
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
      [EXPLORE_PARAMS.tab]: next === ExploreTab.Merchants ? null : next,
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
              {EXPLORE_TAB_ITEMS.map((item) => {
                const active = tab === item.value
                return (
                  <button
                    key={item.value}
                    type={'button'}
                    role={'tab'}
                    aria-selected={active}
                    onClick={() => selectTab(item.value)}
                    className={
                      active
                        ? '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-dash-brand pb-2.5 text-2xl font-medium tracking-[-0.03em] dash-text-default dark:border-dash-mint'
                        : '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] text-dash-primary-dark-blue/32 transition-colors hover:text-dash-primary-dark-blue/60 dark:text-white/32 dark:hover:text-white/60'
                    }
                  >
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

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
          {tab === ExploreTab.BuyDash && (
            <BuyDashTab
              walletId={walletId}
              onFindAtms={() => selectTab(ExploreTab.Atms)}
              onOpenSwap={() => {
                setSearchParams(prev => withParams(prev, { [EXPLORE_PARAMS.tab]: 'swap' }), { replace: true })
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
