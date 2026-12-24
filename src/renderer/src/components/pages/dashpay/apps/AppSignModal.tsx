import type { AppConnectInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, SignIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { formatShortTimestamp } from '@renderer/utils/dashPayShare'

interface AppSignModalProps {
  open: boolean
  inspection: AppConnectInspectionDto
  onClose: () => void
}

export default function AppSignModal({ open, inspection, onClose }: AppSignModalProps): React.JSX.Element {
  return (
    <Modal open={open} onClose={onClose} title={'Signing request'} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'}>
            <SignIcon size={18} color={'currentColor'} />
          </span>
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            <Text reset size={16} weight={'extrabold'} color={'brand'}>{inspection.appName ?? 'External App'}</Text>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
              {inspection.summary}
            </Text>
          </div>
          {inspection.network && (
            <StatusPill tone={inspection.valid ? StatusPillTone.Success : StatusPillTone.Warning}>
              {inspection.network}
            </StatusPill>
          )}
        </div>

        <Alert
          tone={inspection.valid ? AlertTone.Warning : AlertTone.Error}
          icon={<ExclamationIcon size={16} color={'currentColor'} />}
          title={inspection.valid ? 'Review carefully' : (inspection.error ?? 'Invalid request')}
          description={inspection.valid ? 'External transition signing is inspect-only until decoded transition verification is confirmed.' : undefined}
        />

        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          {inspection.transitionHash && (
            <div className={'flex flex-col gap-1'}>
              <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>Transition hash</Text>
              <HighlightedIdentifier className={'text-xs!'}>{inspection.transitionHash}</HighlightedIdentifier>
            </div>
          )}

          {inspection.contractId && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
              <div className={'flex flex-col gap-1'}>
                <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>App contract ID</Text>
                <HighlightedIdentifier className={'text-xs!'}>{inspection.contractId}</HighlightedIdentifier>
              </div>
            </>
          )}

          {inspection.expiresAt != null && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
              <div className={'flex items-center justify-between'}>
                <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>Expires</Text>
                <Text reset size={12} weight={'bold'} color={'brand'}>
                  {formatShortTimestamp(inspection.expiresAt)}
                </Text>
              </div>
            </>
          )}
        </div>

        <Button type={'button'} colorScheme={'primary'} onClick={onClose} className={'w-full'}>
          {DASHPAY_PROFILE_COPY.acknowledge}
        </Button>
      </div>
    </Modal>
  )
}
