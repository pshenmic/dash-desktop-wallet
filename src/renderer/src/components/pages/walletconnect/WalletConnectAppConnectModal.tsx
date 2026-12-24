import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { AppConnectInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, WebIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import { toast } from '@renderer/components/ui/Toast'
import { WALLETCONNECT_COPY } from '@renderer/constants/walletConnect'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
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
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>
              Request URI
            </Text>
            <HighlightedIdentifier className={'text-xs!'}>
              {request.appConnectUri}
            </HighlightedIdentifier>
          </div>
        )}

        {identities.length > 0 && (
          <label className={'flex flex-col gap-1.5'}>
            <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
              Identity
            </Text>
            <select
              value={selectedId}
              onChange={e => setSelectedId(e.target.value)}
              className={'h-11 w-full rounded-xl border border-dash-primary-dark-blue/15 bg-transparent px-3 text-sm font-medium dash-text-default outline-none focus:border-dash-brand dark:border-white/20 dark:focus:border-dash-mint'}
            >
              {identities.map(item => (
                <option key={item.identifier} value={item.identifier} className={'bg-white dark:bg-dash-primary-dark-blue'}>
                  {item.username ? `${item.username} (${item.identifier})` : item.identifier}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={'flex flex-col gap-1.5'}>
          <Text reset size={12} weight={'bold'} color={'brand'} opacity={60}>
            {WALLETCONNECT_COPY.passwordLabel}
          </Text>
          <Input
            type={'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={'Enter wallet password'}
          />
        </label>

        {error && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={error}
          />
        )}

        <div className={'flex items-center gap-2'}>
          <Button
            type={'button'}
            colorScheme={'primary-light'}
            disabled={busy !== null}
            onClick={() => void handleReject()}
            className={'flex-1 rounded-xl'}
          >
            {busy === 'reject' ? WALLETCONNECT_COPY.rejectingButton : WALLETCONNECT_COPY.rejectButton}
          </Button>
          <Button
            type={'button'}
            colorScheme={'primary'}
            disabled={busy !== null || !selectedId || !password}
            onClick={() => void handleApprove()}
            className={'flex-1 rounded-xl'}
          >
            {busy === 'approve' ? WALLETCONNECT_COPY.approvingButton : WALLETCONNECT_COPY.approveButton}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
