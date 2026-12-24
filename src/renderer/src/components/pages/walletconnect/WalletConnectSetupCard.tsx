import { useState } from 'react'
import { Button, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, ExternalLinkIcon, WalletConnectIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import {
  WALLETCONNECT_COPY,
  WALLETCONNECT_REOWN_CLOUD_URL,
} from '@renderer/constants/walletConnect'
import { SURFACE_PANEL, SURFACE_ROW } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import type { WalletConnectSetupCardProps } from '@renderer/types/WalletConnect'

export default function WalletConnectSetupCard({
  enabled,
  hasProjectId,
  projectIdSource,
  projectIdPreview,
  saving,
  error,
  onSave,
}: WalletConnectSetupCardProps): React.JSX.Element {
  const [draftEnabled, setDraftEnabled] = useState(enabled)
  const [draftProjectId, setDraftProjectId] = useState('')

  const handleSubmit = (event: React.FormEvent): void => {
    event.preventDefault()
    const trimmed = draftProjectId.trim()
    const nextProjectId = trimmed.length > 0 ? trimmed : (hasProjectId ? undefined : null)
    void onSave(draftEnabled, nextProjectId === undefined ? null : nextProjectId)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-col gap-5 rounded-3xl p-5 sm:p-6 ${SURFACE_PANEL}`}
    >
      <div className={'flex items-center gap-3.5'}>
        <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
          <WalletConnectIcon size={20} color={'currentColor'} />
        </span>
        <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
          <Text reset size={16} weight={'extrabold'} color={'brand'}>
            {WALLETCONNECT_COPY.setupTitle}
          </Text>
          <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
            {WALLETCONNECT_COPY.setupSubtitle}
          </Text>
        </div>
        <button
          type={'button'}
          onClick={() => window.open(WALLETCONNECT_REOWN_CLOUD_URL, '_blank')}
          className={'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-dash-brand/10 px-3 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/16 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/20'}
        >
          {WALLETCONNECT_COPY.reownLinkLabel}
          <ExternalLinkIcon size={12} color={'currentColor'} />
        </button>
      </div>

      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

      <div className={`${SURFACE_ROW} flex items-center justify-between gap-4`}>
        <Text reset size={14} weight={'bold'} color={'brand'}>
          {WALLETCONNECT_COPY.enableLabel}
        </Text>
        <button
          type={'button'}
          role={'switch'}
          aria-checked={draftEnabled}
          aria-label={WALLETCONNECT_COPY.enableLabel}
          onClick={() => setDraftEnabled(prev => !prev)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
            draftEnabled
              ? 'bg-dash-brand dark:bg-dash-mint'
              : 'bg-dash-primary-dark-blue/15 dark:bg-white/20'
          }`}
        >
          <span
            className={`inline-block size-4.5 rounded-full bg-white shadow transition-transform dark:bg-dash-primary-dark-blue ${
              draftEnabled ? 'translate-x-5.5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className={'flex flex-col gap-2'}>
        <div className={'flex items-center justify-between gap-2'}>
          <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
            {WALLETCONNECT_COPY.projectIdLabel}
          </Text>
          {projectIdSource === 'env' && (
            <CustomBadge variant={'accent'} text={WALLETCONNECT_COPY.envBadge} />
          )}
          {projectIdPreview && (
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'font-mono'}>
              {projectIdPreview}
            </Text>
          )}
        </div>
        <Input
          type={'text'}
          colorScheme={'primary'}
          value={draftProjectId}
          onChange={e => setDraftProjectId(e.target.value)}
          placeholder={hasProjectId ? 'Replace saved project ID' : WALLETCONNECT_COPY.projectIdPlaceholder}
          spellCheck={false}
          autoComplete={'off'}
          className={'h-12 rounded-2xl bg-transparent! font-mono'}
        />
      </div>

      {error && (
        <Alert
          tone={AlertTone.Error}
          icon={<ExclamationIcon size={16} color={'currentColor'} />}
          title={error}
        />
      )}

      <Button
        type={'submit'}
        colorScheme={'primary'}
        size={'sm'}
        disabled={saving || (draftEnabled && !hasProjectId && draftProjectId.trim().length === 0)}
        className={'w-full rounded-[.9375rem]'}
      >
        {saving ? WALLETCONNECT_COPY.savingButton : WALLETCONNECT_COPY.saveButton}
      </Button>
    </form>
  )
}
