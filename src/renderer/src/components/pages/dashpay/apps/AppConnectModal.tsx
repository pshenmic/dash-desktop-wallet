import { useState } from 'react'
import { API } from '@renderer/api'
import type { AppConnectGrantDto, AppConnectInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { emitDashPaySocialRefresh } from '@renderer/hooks/useDashPayEnhancements'
import { formatShortTimestamp } from '@renderer/utils/dashPayShare'

interface AppConnectModalProps {
  open: boolean
  walletId: string
  identifier: string
  uri: string
  inspection: AppConnectInspectionDto
  onClose: () => void
  onApproved: (grant: AppConnectGrantDto) => void
}

export default function AppConnectModal({
  open,
  walletId,
  identifier,
  uri,
  inspection,
  onClose,
  onApproved,
}: AppConnectModalProps): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [approving, setApproving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleApprove = async (): Promise<void> => {
    if (!password) {
      setError('Password is required')
      return
    }
    setApproving(true)
    setError(null)
    try {
      const result = await API.approveAppConnect(walletId, identifier, uri, password)
      emitDashPaySocialRefresh()
      toast.success(`Connected ${result.grant.appName}`)
      onApproved(result.grant)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed')
    } finally {
      setApproving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={'Connect app'} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'}>
            <WebIcon size={18} color={'currentColor'} />
          </span>
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            <Text reset size={16} weight={'extrabold'} color={'brand'}>{inspection.appName ?? 'DashPay App'}</Text>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
              {inspection.origin ?? 'Unverified origin'}
            </Text>
          </div>
          {inspection.network && (
            <StatusPill tone={inspection.valid ? StatusPillTone.Success : StatusPillTone.Warning}>
              {inspection.network}
            </StatusPill>
          )}
        </div>

        {!inspection.valid && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={inspection.error ?? 'Invalid request'}
          />
        )}

        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          {inspection.contractId && (
            <div className={'flex flex-col gap-1'}>
              <div className={'flex items-center justify-between gap-2'}>
                <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>Contract ID</Text>
                {inspection.contractFound != null && (
                  <CustomBadge
                    variant={inspection.contractFound ? 'default' : 'warning'}
                    text={inspection.contractFound ? 'Verified' : 'Not found'}
                  />
                )}
              </div>
              <HighlightedIdentifier className={'text-xs!'}>{inspection.contractId}</HighlightedIdentifier>
            </div>
          )}

          {inspection.contractId && inspection.requestedKeys.length > 0 && (
            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
          )}

          {inspection.requestedKeys.length > 0 && (
            <div className={'flex flex-col gap-1.5'}>
              <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>Requested keys</Text>
              <div className={'flex flex-wrap gap-1.5'}>
                {inspection.requestedKeys.map((key, idx) => (
                  <CustomBadge
                    key={`${key.purpose}-${key.securityLevel}-${idx}`}
                    variant={'accent'}
                    text={`${key.purpose} · ${key.securityLevel}${key.documentType ? ` (${key.documentType})` : ''}`}
                  />
                ))}
              </div>
            </div>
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

        {inspection.valid && (
          <label className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.password}</Text>
            <Input
              type={'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={'Wallet password'}
            />
          </label>
        )}

        {error && (
          <Alert tone={AlertTone.Error} icon={<ExclamationIcon size={16} color={'currentColor'} />} title={error} />
        )}

        <div className={'flex items-center gap-2'}>
          <Button type={'button'} colorScheme={'primary-light'} onClick={onClose} className={'flex-1'}>
            {DASHPAY_PROFILE_COPY.reject}
          </Button>
          <Button
            type={'button'}
            colorScheme={'primary'}
            disabled={!inspection.valid || approving || !password}
            onClick={() => void handleApprove()}
            className={'flex-1'}
          >
            {approving ? 'Approving…' : DASHPAY_PROFILE_COPY.approve}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
