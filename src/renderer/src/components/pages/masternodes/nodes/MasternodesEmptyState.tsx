import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { MASTERNODES_HEADER_COPY, REGULAR_MASTERNODE_TYPE } from '@renderer/constants/masternodes'
import { MasternodesTab } from '@renderer/enums/Masternodes'
import type { MasternodesEmptyStateProps } from '@renderer/types/MasternodeNodes'
import MasternodeTypeIcon from './MasternodeTypeIcon'

export default function MasternodesEmptyState({
  tab,
  description,
  onImport,
  onPrimaryAction,
}: MasternodesEmptyStateProps): React.JSX.Element {
  const isShared = tab === MasternodesTab.Shared
  const title = isShared ? MASTERNODE_LIST_COPY.sharedEmptyTitle : MASTERNODE_LIST_COPY.regularEmptyTitle
  const primaryLabel = isShared ? MASTERNODES_HEADER_COPY.participateButton : MASTERNODES_HEADER_COPY.registerButton

  return (
    <div className={'flex min-h-[21.5rem] flex-col items-center justify-center gap-3 py-10 text-center'}>
      <MasternodeTypeIcon type={REGULAR_MASTERNODE_TYPE} size={'xl'} />
      <h2 className={'mt-1 text-base font-extrabold leading-tight dash-text-default'}>
        {title}
      </h2>
      <p className={'max-w-[24rem] text-xs font-medium leading-normal text-dash-primary-dark-blue/48 dark:text-white/48'}>
        {description}
      </p>
      <div className={'mt-3 flex flex-wrap items-center justify-center gap-3'}>
        <button
          type={'button'}
          onClick={onImport}
          className={'inline-flex h-10 min-w-[7.25rem] cursor-pointer items-center justify-center rounded-[0.9375rem] bg-dash-primary-dark-blue/4 px-8 text-xs font-medium dash-text-default transition-colors hover:bg-dash-primary-dark-blue/8 dark:bg-white/8 dark:hover:bg-white/12'}
        >
          {MASTERNODES_HEADER_COPY.importButton}
        </button>
        <button
          type={'button'}
          onClick={onPrimaryAction}
          className={'inline-flex h-10 min-w-[7.25rem] cursor-pointer items-center justify-center rounded-[0.9375rem] bg-dash-brand/12 px-8 text-xs font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
        >
          {primaryLabel}
        </button>
      </div>
    </div>
  )
}
