import { useState } from 'react'
import { API } from '@renderer/api'
import type { AppConnectGrantDto, AppConnectInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, KeyIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import { emitDashPaySocialRefresh, useConnectedApps } from '@renderer/hooks/useDashPayEnhancements'
import type { ConnectedAppsTabProps } from '@renderer/types/DashPayEnhancements'
import { formatShortTimestamp } from '@renderer/utils/dashPayShare'
import AppConnectModal from './AppConnectModal'
import AppSignModal from './AppSignModal'

export default function ConnectedAppsTab({ walletId, identifier }: ConnectedAppsTabProps): React.JSX.Element {
  const { apps, loading, setApps } = useConnectedApps(walletId)
  const [uriInput, setUriInput] = useState('')
  const [inspecting, setInspecting] = useState(false)
  const [pendingUri, setPendingUri] = useState<string | null>(null)
  const [inspection, setInspection] = useState<AppConnectInspectionDto | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<AppConnectGrantDto | null>(null)
  const [disconnectPassword, setDisconnectPassword] = useState('')
  const [disconnecting, setDisconnecting] = useState(false)
  const [disconnectError, setDisconnectError] = useState<string | null>(null)

  const handleInspect = async (): Promise<void> => {
    const trimmed = uriInput.trim()
    if (!trimmed) return
    setInspecting(true)
    try {
      const result = await API.inspectAppConnectUri(walletId, trimmed)
      setPendingUri(trimmed)
      setInspection(result)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to inspect URI')
    } finally {
      setInspecting(false)
    }
  }

  const closeModal = (): void => {
    setInspection(null)
    setPendingUri(null)
  }

  const handleDisconnect = async (): Promise<void> => {
    if (!disconnectTarget || !disconnectPassword) return
    setDisconnecting(true)
    setDisconnectError(null)
    try {
      const updated = await API.disconnectApp(walletId, disconnectTarget.id, disconnectPassword)
      setApps(updated)
      emitDashPaySocialRefresh()
      toast.success('App disconnected')
      setDisconnectTarget(null)
      setDisconnectPassword('')
    } catch (err) {
      setDisconnectError(err instanceof Error ? err.message : 'Failed to disconnect app')
    } finally {
      setDisconnecting(false)
    }
  }

  return (
    <div className={'flex flex-col gap-4'}>
      <section className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
        <Text reset size={14} weight={'extrabold'} color={'brand'}>
          {DASHPAY_PROFILE_COPY.connectApp}
        </Text>
        <div className={'flex flex-wrap items-center gap-2'}>
          <Input
            variant={'filled'}
            colorScheme={'light'}
            value={uriInput}
            onChange={e => setUriInput(e.target.value)}
            placeholder={'dashpay://connect?... or dashpay://sign?...'}
            className={`flex-1 min-w-[16rem] ${SETTINGS_INLINE_INPUT}`}
          />
          <Button
            type={'button'}
            colorScheme={'primary'}
            size={'compact'}
            disabled={inspecting || !uriInput.trim()}
            onClick={() => void handleInspect()}
            className={'h-10 rounded-[.75rem]'}
          >
            {inspecting ? 'Checking…' : DASHPAY_PROFILE_COPY.inspect}
          </Button>
        </div>
      </section>

      <section className={'flex flex-col gap-2'}>
        {loading && apps.length === 0 ? (
          <div className={`${SURFACE_ROW} py-8 text-center`}>
            <Text reset size={14} weight={'medium'} color={'brand'} opacity={50}>Loading…</Text>
          </div>
        ) : apps.length === 0 ? (
          <div className={`flex flex-col items-center gap-3 py-12 px-6 text-center ${SURFACE_SECTION}`}>
            <span className={'flex size-12 items-center justify-center rounded-2xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'}>
              <KeyIcon size={22} color={'currentColor'} />
            </span>
            <Text reset size={16} weight={'extrabold'} color={'brand'}>
              {DASHPAY_PROFILE_COPY.noApps}
            </Text>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'max-w-xs'}>
              {DASHPAY_PROFILE_COPY.noAppsCaption}
            </Text>
          </div>
        ) : (
          apps.map(grant => {
            const active = grant.status === 'active'
            return (
              <div key={grant.id} className={`flex flex-col gap-2.5 ${SURFACE_ROW} py-3.5`}>
                <div className={'flex flex-wrap items-center justify-between gap-3'}>
                  <div className={'flex min-w-0 items-center gap-3'}>
                    <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 dark:bg-dash-mint/12 dash-text-primary'}>
                      <WebIcon size={18} color={'currentColor'} />
                    </span>
                    <div className={'flex min-w-0 flex-col gap-0.5'}>
                      <div className={'flex flex-wrap items-center gap-2'}>
                        <Text reset size={14} weight={'extrabold'} color={'brand'}>{grant.appName}</Text>
                        <StatusPill tone={active ? StatusPillTone.Success : StatusPillTone.Inactive}>
                          {active ? DASHPAY_PROFILE_COPY.active : DASHPAY_PROFILE_COPY.revoked}
                        </StatusPill>
                      </div>
                      <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                        {grant.origin ?? formatShortTimestamp(grant.createdAt)}
                      </Text>
                    </div>
                  </div>

                  {active && (
                    <Button
                      type={'button'}
                      size={'compact'}
                      colorScheme={'primary-light'}
                      onClick={() => {
                        setDisconnectTarget(grant)
                        setDisconnectPassword('')
                        setDisconnectError(null)
                      }}
                    >
                      {DASHPAY_PROFILE_COPY.disconnect}
                    </Button>
                  )}
                </div>

                {grant.contractId && (
                  <>
                    <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                    <div className={'flex flex-col gap-0.5'}>
                      <Text reset size={10} weight={'bold'} color={'brand'} opacity={50} className={'uppercase tracking-[.08em]'}>
                        Contract ID
                      </Text>
                      <HighlightedIdentifier className={'text-[.6875rem]!'}>{grant.contractId}</HighlightedIdentifier>
                    </div>
                  </>
                )}

                <div className={'flex flex-wrap items-center gap-1.5'}>
                  {grant.keyIds.map(keyId => (
                    <CustomBadge key={keyId} variant={'muted'} text={`Key #${keyId}`} />
                  ))}
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={40} className={'ml-auto'}>
                    {formatShortTimestamp(grant.createdAt)}
                  </Text>
                </div>
              </div>
            )
          })
        )}
      </section>

      {inspection != null && inspection.kind === 'connect' && pendingUri != null && (
        <AppConnectModal
          open
          walletId={walletId}
          identifier={identifier}
          uri={pendingUri}
          inspection={inspection}
          onClose={closeModal}
          onApproved={grant => {
            setApps([grant, ...apps])
            setUriInput('')
            closeModal()
          }}
        />
      )}

      {inspection != null && inspection.kind === 'sign' && (
        <AppSignModal
          open
          inspection={inspection}
          onClose={closeModal}
        />
      )}

      <Modal
        open={disconnectTarget != null}
        onClose={() => setDisconnectTarget(null)}
        title={DASHPAY_PROFILE_COPY.disconnect}
        size={ModalSize.Sm}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <Text reset size={14} weight={'medium'} color={'brand'} opacity={70}>
            Revoke keys for {disconnectTarget?.appName}?
          </Text>
          <PasswordField
            id={'disconnect-app-password'}
            label={DASHPAY_PROFILE_COPY.password}
            value={disconnectPassword}
            onChange={setDisconnectPassword}
            onSubmit={() => void handleDisconnect()}
            disabled={disconnecting}
          />
          {disconnectError && (
            <Alert tone={AlertTone.Error} icon={<ExclamationIcon size={16} color={'currentColor'} />} title={disconnectError} />
          )}
        </div>
        <ModalActions
          secondary={{ label: DASHPAY_PROFILE_COPY.cancel, onClick: () => setDisconnectTarget(null), disabled: disconnecting }}
          primary={{
            label: disconnecting ? 'Revoking…' : DASHPAY_PROFILE_COPY.disconnect,
            onClick: () => void handleDisconnect(),
            disabled: !disconnectPassword,
            loading: disconnecting,
          }}
        />
      </Modal>
    </div>
  )
}
