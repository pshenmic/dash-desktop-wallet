import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { AppConnectInspectionDto } from '@renderer/api/types'
import { HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import DropdownField from '@renderer/components/ui/DropdownField'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import { toast } from '@renderer/components/ui/Toast'
import { WALLETCONNECT_COPY } from '@renderer/constants/walletConnect'
import { FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { WalletConnectAppConnectModalProps } from '@renderer/types/WalletConnect'
import { methodDisplayName } from '@renderer/utils/walletConnect'

export default function WalletConnectAppConnectModal({
  open,
  walletId,
  request,
  identities,
  onClose,
  onCompleted,
}: WalletConnectAppConnectModalProps): React.JSX.Element {
  const [inspection, setInspection] = useState<AppConnectInspectionDto | null>(null)
  const [selectedId, setSelectedId] = useState<string>(identities[0]?.identifier ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedId(identities[0]?.identifier ?? '')
    setPassword('')
    setError(null)
    if (!open || !request.appConnectUri) {
      setInspection(null)
      return
    }
    let cancelled = false
    API.inspectAppConnectUri(walletId, request.appConnectUri)
      .then(result => {
        if (!cancelled) setInspection(result)
      })
      .catch(err => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to inspect request')
      })
    return () => { cancelled = true }
  }, [open, walletId, request.appConnectUri, identities])

  const handleApprove = async (): Promise<void> => {
    if (!selectedId) {
      setError('Select an identity')
      return
    }
    if (!password) {
      setError('Password is required')
      return
    }
    setBusy('approve')
    setError(null)
    try {
      await API.respondWalletConnectRequest(walletId, {
        topic: request.topic,
        id: request.id,
        approved: true,
        identityId: selectedId,
        password,
      })
      toast.success(`Approved ${request.peer.name}`)
      onCompleted()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed')
    } finally {
      setBusy(null)
    }
  }

  const handleReject = async (): Promise<void> => {
    setBusy('reject')
    setError(null)
    try {
      await API.respondWalletConnectRequest(walletId, {
        topic: request.topic,
        id: request.id,
        approved: false,
      })
      toast.success('Request rejected')
      onCompleted()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy === null ? onClose : () => {}}
      title={WALLETCONNECT_COPY.appConnectTitle}
      size={ModalSize.Md}
    >
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
          <span className={'flex size-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
            <WebIcon size={18} color={'currentColor'} />
          </span>
          <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
            <Text reset size={16} weight={'extrabold'} color={'brand'}>
              {inspection?.appName ?? request.peer.name}
            </Text>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-all'}>
              {inspection?.origin ?? request.peer.url}
            </Text>
          </div>
          <CustomBadge variant={'accent'} text={methodDisplayName(request.method)} />
        </div>

        {request.appConnectUri && (
          <div className={`flex flex-col gap-1 ${SURFACE_SECTION}`}>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
              Request URI
            </Text>
            <HighlightedIdentifier className={'text-xs!'}>
              {request.appConnectUri}
            </HighlightedIdentifier>
          </div>
        )}

        {identities.length > 0 && (
          <div className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
              Identity
            </Text>
            <DropdownField
              ariaLabel={'Identity'}
              triggerClassName={FIELD_COMPACT}
              value={selectedId}
              onChange={setSelectedId}
              options={identities.map(item => ({
                value: item.identifier,
                label: item.username ?? item.identifier,
                description: item.username ? item.identifier : undefined,
              }))}
            />
          </div>
        )}

        <PasswordField
          id={'wc-app-connect-password'}
          label={WALLETCONNECT_COPY.passwordLabel}
          value={password}
          onChange={setPassword}
          onSubmit={() => void handleApprove()}
          disabled={busy !== null}
          autoFocus={false}
        />

        {error && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={error}
          />
        )}
      </div>

      <ModalActions
        secondary={{
          label: busy === 'reject' ? WALLETCONNECT_COPY.rejectingButton : WALLETCONNECT_COPY.rejectButton,
          onClick: () => void handleReject(),
          disabled: busy !== null,
          loading: busy === 'reject',
        }}
        primary={{
          label: busy === 'approve' ? WALLETCONNECT_COPY.approvingButton : WALLETCONNECT_COPY.approveButton,
          onClick: () => void handleApprove(),
          disabled: busy !== null || !selectedId || !password,
          loading: busy === 'approve',
        }}
      />
    </Modal>
  )
}
