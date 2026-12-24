import { useSearchParams } from 'react-router-dom'
import PageHeader from '@renderer/components/ui/PageHeader'
import { EXPLORE_ACTIVE_TABS, EXPLORE_HEADER_COPY, EXPLORE_PARAMS, EXPLORE_TAB_LABELS } from '@renderer/constants/explore'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { ExploreTab } from '@renderer/enums/Explore'
import { useDexOrders } from '@renderer/hooks/useDex'
import type { ExplorePageProps } from '@renderer/types/Explore'
import { enumParam, withParams } from '@renderer/utils/searchParams'
import SwapTab from './SwapTab'

export default function ExplorePage({ walletId }: ExplorePageProps): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = enumParam(ExploreTab, searchParams.get(EXPLORE_PARAMS.tab), ExploreTab.Swap)
  const tab = EXPLORE_ACTIVE_TABS.includes(requested) ? requested : ExploreTab.Swap
  const { orders } = useDexOrders(walletId)

  const selectTab = (next: ExploreTab): void => {
    setSearchParams(prev => withParams(prev, {
      [EXPLORE_PARAMS.tab]: next === ExploreTab.Swap ? null : next,
    }), { replace: true })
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
                    onClick={() => selectTab(item)}
                    className={
                      active
                        ? '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-dash-brand pb-2.5 text-2xl font-medium tracking-[-0.03em] dash-text-default dark:border-dash-mint'
                        : '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] text-dash-primary-dark-blue/32 transition-colors hover:text-dash-primary-dark-blue/60 dark:text-white/32 dark:hover:text-white/60'
                    }
                  >
                    <span>{EXPLORE_TAB_LABELS[item]}</span>
                    {count !== null && count > 0 && (
                      <span
                        className={
                          active
                            ? 'min-w-8 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-sm font-semibold text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
                            : 'min-w-8 rounded-full bg-dash-primary-dark-blue/4 px-2 py-0.5 text-center text-sm font-semibold text-dash-primary-dark-blue/32 dark:bg-white/6 dark:text-white/32'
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
        </div>
      </div>
    </div>
  )
}
