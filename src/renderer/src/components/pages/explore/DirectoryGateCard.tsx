import { Button, InfoCircleIcon } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Spinner from '@renderer/components/ui/Spinner'
import { EXPLORE_COPY, SYNC_ERROR_LABELS } from '@renderer/constants/explore'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import type { DirectoryGateCardProps } from '@renderer/types/Explore'
import { formatBytesCompact, formatDirectoryDate } from '@renderer/utils/exploreDirectory'

export default function DirectoryGateCard({
  status,
  syncing,
  onEnableAndSync,
  onSync,
  onRemoveData,
}: DirectoryGateCardProps): React.JSX.Element {
  const installed = status?.installed ?? null
  const errorMessage = status?.lastError ? SYNC_ERROR_LABELS[status.lastError] : null

  if (!status?.consented || !installed) {
    return (
      <div className={`flex flex-col gap-4 ${SURFACE_SECTION}`}>
        <div className={'flex flex-wrap items-center justify-between gap-4'}>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <div className={'flex items-center gap-2'}>
              <span className={'flex size-9 shrink-0 items-center justify-center rounded-xl bg-dash-brand/12 text-dash-brand dark:bg-dash-mint/14 dark:text-dash-mint'}>
                <InfoCircleIcon size={16} color={'currentColor'} />
              </span>
              <span className={'text-base font-semibold dash-text-default'}>
                {EXPLORE_COPY.consentTitle}
              </span>
            </div>
            <p className={'pl-11 text-sm text-dash-primary-dark-blue/60 dark:text-white/60'}>
              {EXPLORE_COPY.consentDescription}
            </p>
          </div>
          <Button
            type={'button'}
            size={'sm'}
            colorScheme={'brand'}
            disabled={syncing}
            onClick={status?.consented ? onSync : onEnableAndSync}
            className={'h-9 shrink-0 gap-2 rounded-xl px-4'}
          >
            {syncing && <Spinner size={14} className={'text-current'} />}
            {syncing ? EXPLORE_COPY.syncing : EXPLORE_COPY.consentAction}
          </Button>
        </div>
        {errorMessage && (
          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={15} color={'currentColor'} />}
            title={errorMessage}
          />
        )}
      </div>
    )
  }

  return (
    <div className={'flex flex-wrap items-center justify-between gap-2 text-xs text-dash-primary-dark-blue/55 dark:text-white/55'}>
      <div className={'flex flex-wrap items-center gap-2'}>
        <span className={'font-semibold tabular-nums dash-text-default'}>
          {installed.merchants.toLocaleString()} merchants · {installed.atms.toLocaleString()} ATMs
        </span>
        <span aria-hidden={'true'}>•</span>
        <span>{formatDirectoryDate(installed.timestamp)}</span>
        <span aria-hidden={'true'}>•</span>
        <span className={'tabular-nums'}>{formatBytesCompact(installed.bytes)}</span>
        {errorMessage && (
          <span className={'font-medium text-dash-orange'}>{errorMessage}</span>
        )}
      </div>
      <div className={'flex items-center gap-2'}>
        <button
          type={'button'}
          disabled={syncing}
          onClick={onSync}
          className={'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg bg-dash-brand/10 px-2.5 text-xs font-medium text-dash-brand transition-colors hover:bg-dash-brand/16 disabled:opacity-50 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
        >
          {syncing && <Spinner size={12} className={'text-current'} />}
          {syncing ? EXPLORE_COPY.syncing : EXPLORE_COPY.refresh}
        </button>
        <button
          type={'button'}
          disabled={syncing}
          onClick={onRemoveData}
          className={'inline-flex h-7 cursor-pointer items-center rounded-lg px-2.5 text-xs font-medium text-dash-primary-dark-blue/50 transition-colors hover:bg-dash-primary-dark-blue/8 hover:text-dash-primary-dark-blue disabled:opacity-50 dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white'}
        >
          {EXPLORE_COPY.consentDismiss}
        </button>
      </div>
    </div>
  )
}
