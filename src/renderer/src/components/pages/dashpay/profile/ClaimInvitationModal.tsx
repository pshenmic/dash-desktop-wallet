import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { InvitationInspectionDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { ExclamationIcon, KeyIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import StatusPill from '@renderer/components/ui/StatusPill'
import { toast } from '@renderer/components/ui/Toast'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { StatusPillTone } from '@renderer/enums/StatusPillTone'

interface ClaimInvitationModalProps {
  open: boolean
  walletId: string
  onClose: () => void
}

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
            value={linkInput}
            onChange={e => { setLinkInput(e.target.value); setInspection(null) }}
            placeholder={DASHPAY_PROFILE_COPY.invitePlaceholder}
            className={'flex-1'}
          />
          <Button
            type={'button'}
            size={'compact'}
            colorScheme={'primary-light'}
            disabled={inspecting || !linkInput.trim()}
            onClick={() => void handleInspect()}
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
                  <Text reset size={12} weight={'bold'} color={'brand'} opacity={50}>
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
              <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.usernameOptional}</Text>
              <Input value={username} onChange={e => setUsername(e.target.value)} placeholder={'alice'} />
            </label>
            <label className={'flex flex-col gap-1.5'}>
              <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.password}</Text>
              <Input type={'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={'Wallet password'} />
            </label>
          </>
        )}

        {error && (
          <Alert tone={AlertTone.Error} icon={<ExclamationIcon size={16} color={'currentColor'} />} title={error} />
        )}

        {inspection?.status === 'valid' && (
          <Button
            type={'button'}
            colorScheme={'primary'}
            disabled={claiming || !password}
            onClick={() => void handleClaim()}
            className={'w-full'}
          >
            {claiming ? 'Claiming…' : DASHPAY_PROFILE_COPY.claim}
          </Button>
        )}
      </div>
    </Modal>
  )
}
