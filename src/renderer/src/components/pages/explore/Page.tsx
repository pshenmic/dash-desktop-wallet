import PageHeader from '@renderer/components/ui/PageHeader'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import GiftCardsTab from './GiftCardsTab'

interface ExplorePageProps {
  walletId: string
}

export default function ExplorePage({ walletId }: ExplorePageProps): React.JSX.Element {
  return (
    <div className={'relative flex flex-col pb-12'}>
      <div className={'px-12'}>
        <PageHeader
          title={PAGE_HEADERS.explore.title}
          subtitle={PAGE_HEADERS.explore.subtitle}
        />

        <div className={`relative flex flex-col gap-5 rounded-3xl p-4 sm:p-[0.9375rem]! ${SURFACE_PANEL}`}>
          <div className={'flex flex-wrap items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 dark:border-white/12'}>
            <div role={'tablist'} aria-label={PAGE_HEADERS.explore.title} className={'flex items-center gap-7'}>
              <button
                type={'button'}
                role={'tab'}
                aria-selected={true}
                className={'-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-dash-brand pb-2.5 text-2xl font-medium tracking-[-0.03em] dash-text-default dark:border-dash-mint'}
              >
                <span>Gift Cards</span>
              </button>
            </div>
          </div>

          <GiftCardsTab walletId={walletId} />
        </div>
      </div>
    </div>
  )
}
