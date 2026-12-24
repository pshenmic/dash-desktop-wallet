import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { InvitationInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, KeyIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'
import type { ClaimInvitationModalProps } from '@renderer/types/DashPayEnhancements'

export default function ClaimInvitationModal({
  open,
  walletId,
  onClose,
}: ClaimInvitationModalProps): React.JSX.Element {
  const [linkInput, setLinkInput] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [inspection, setInspection] = useState<InvitationInspectionDto | null>(null)
  const [inspecting, setInspecting] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setLinkInput('')
    setUsername('')
    setPassword('')
    setInspection(null)
    setError(null)
  }, [open])

  const handleInspect = async (): Promise<void> => {
    const trimmed = linkInput.trim()
    if (!trimmed) return
    setInspecting(true)
    setError(null)
    try {
      const result = await API.inspectInvitation(walletId, trimmed)
      setInspection(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inspect invitation')
    } finally {
      setInspecting(false)
    }
  }

  const handleClaim = async (): Promise<void> => {
    if (!linkInput.trim() || !password) return
    setClaiming(true)
    setError(null)
    try {
      const result = await API.claimInvitation(walletId, linkInput.trim(), username.trim() || null, password)
      toast.success(`Claimed ${result.username ?? result.identifier}`)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim invitation')
    } finally {
      setClaiming(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={DASHPAY_PROFILE_COPY.inviteTitle} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={'flex items-center gap-2'}>
          <Input
            colorScheme={'primary'}
            value={linkInput}
            onChange={e => { setLinkInput(e.target.value); setInspection(null) }}
            placeholder={DASHPAY_PROFILE_COPY.invitePlaceholder}
            className={'flex-1 h-12 rounded-2xl bg-transparent!'}
          />
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'primary-light'}
            disabled={inspecting || !linkInput.trim()}
            onClick={() => void handleInspect()}
            className={'h-12 shrink-0 rounded-2xl'}
          >
            {inspecting ? 'Checking…' : DASHPAY_PROFILE_COPY.inspect}
          </Button>
        </div>

        {inspection && (
          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <div className={'flex items-center justify-between gap-2'}>
              <div className={'flex items-center gap-2'}>
                <KeyIcon size={14} color={'currentColor'} className={'dash-text-primary'} />
                <Text reset size={14} weight={'extrabold'} color={'brand'}>Invitation status</Text>
              </div>
              <StatusPill tone={inspection.status === 'valid' ? StatusPillTone.Success : StatusPillTone.Warning}>
                {inspection.status}
              </StatusPill>
            </div>
            {inspection.reason && (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={60}>
                {inspection.reason}
              </Text>
            )}
            {inspection.inviterId && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
                <div className={'flex flex-col gap-1'}>
                  <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                    Inviter {inspection.inviterUsername ? `(${inspection.inviterUsername})` : ''}
                  </Text>
                  <HighlightedIdentifier className={'text-xs!'}>{inspection.inviterId}</HighlightedIdentifier>
                </div>
              </>
            )}
          </div>
        )}

        {inspection?.status === 'valid' && (
          <>
            <label className={'flex flex-col gap-1.5'}>
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>{DASHPAY_PROFILE_COPY.usernameOptional}</Text>
              <Input
                colorScheme={'primary'}
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder={'alice'}
                className={'h-12 rounded-2xl bg-transparent!'}
              />
            </label>
            <PasswordField
              id={'claim-invitation-password'}
              label={DASHPAY_PROFILE_COPY.password}
              value={password}
              onChange={setPassword}
              onSubmit={() => void handleClaim()}
              disabled={claiming}
              autoFocus={false}
            />
          </>
        )}

        {error && (
          <Alert tone={AlertTone.Error} icon={<ExclamationIcon size={16} color={'currentColor'} />} title={error} />
        )}
      </div>

      {inspection?.status === 'valid' && (
        <ModalActions
          secondary={{ label: DASHPAY_PROFILE_COPY.cancel, onClick: onClose, disabled: claiming }}
          primary={{
            label: claiming ? 'Claiming…' : DASHPAY_PROFILE_COPY.claim,
            onClick: () => void handleClaim(),
            disabled: !password,
            loading: claiming,
          }}
        />
      )}
    </Modal>
  )
}
