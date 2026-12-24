import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { AvatarPreviewDto, DashPayProfileDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import { toast } from '@renderer/components/ui/Toast'
import {
  DASHPAY_PROFILE_COPY,
  PROFILE_DISPLAY_NAME_MAX,
  PROFILE_PUBLIC_MESSAGE_MAX,
} from '@renderer/constants/dashPayEnhancements'
import { FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { emitDashPaySocialRefresh } from '@renderer/hooks/useDashPayEnhancements'
import { ExclamationIcon } from '@renderer/components/dash-ui-kit-extended/icons'

interface EditProfileModalProps {
  open: boolean
  walletId: string
  identifier: string
  profile: DashPayProfileDto | null
  onClose: () => void
  onSaved: (next: DashPayProfileDto) => void
}

export default function EditProfileModal({
  open,
  walletId,
  identifier,
  profile,
  onClose,
  onSaved,
}: EditProfileModalProps): React.JSX.Element {
  const [displayName, setDisplayName] = useState('')
  const [publicMessage, setPublicMessage] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [preview, setPreview] = useState<AvatarPreviewDto | null>(null)
  const [password, setPassword] = useState('')
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDisplayName(profile?.displayName ?? '')
    setPublicMessage(profile?.publicMessage ?? '')
    setAvatarUrl(profile?.avatarUrl ?? '')
    setPreview(null)
    setPassword('')
    setError(null)
  }, [open, profile])

  const handlePreview = async (): Promise<void> => {
    const trimmed = avatarUrl.trim()
    if (!trimmed) {
      setPreview(null)
      return
    }
    setPreviewing(true)
    setError(null)
    try {
      const result = await API.fetchAvatarPreview(trimmed)
      setPreview(result)
    } catch (err) {
      setPreview(null)
      setError(err instanceof Error ? err.message : 'Could not load avatar preview')
    } finally {
      setPreviewing(false)
    }
  }

  const handleSave = async (): Promise<void> => {
    if (!password) {
      setError('Password is required')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const trimmedUrl = avatarUrl.trim() || null
      const saved = await API.updateDashPayProfile(
        walletId,
        identifier,
        {
          displayName: displayName.trim() || null,
          publicMessage: publicMessage.trim() || null,
          avatarUrl: trimmedUrl,
          avatarHash: preview?.avatarHash ?? (trimmedUrl === profile?.avatarUrl ? profile?.avatarHash ?? null : null),
          avatarFingerprint: preview?.avatarFingerprint ?? (trimmedUrl === profile?.avatarUrl ? profile?.avatarFingerprint ?? null : null),
        },
        password,
      )
      emitDashPaySocialRefresh()
      onSaved(saved)
      toast.success('Profile updated')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  const avatarSrc = preview?.dataUrl ?? (avatarUrl.trim() === (profile?.avatarUrl ?? '') ? profile?.avatarDataUrl ?? null : null)

  return (
    <Modal open={open} onClose={onClose} title={DASHPAY_PROFILE_COPY.editProfile} size={ModalSize.Md}>
      <div className={'mt-4 flex flex-col gap-3.5'}>
        <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
          <div className={'flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl dash-block-5 border border-dash-primary-dark-blue/10 dark:border-white/15'}>
            {avatarSrc ? (
              <img src={avatarSrc} alt={'Avatar preview'} className={'size-full object-cover'} />
            ) : (
              <Text reset size={10} weight={'bold'} color={'brand'} opacity={40}>256×256</Text>
            )}
          </div>
          <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>Avatar</Text>
            {preview ? (
              <HighlightedIdentifier className={'text-[.625rem]! opacity-60'}>
                {preview.avatarHash}
              </HighlightedIdentifier>
            ) : (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                Square-cropped and verified via main process
              </Text>
            )}
          </div>
        </div>

        <label className={'flex flex-col gap-1.5'}>
          <div className={'flex items-center justify-between'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.displayName}</Text>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50}>
              {displayName.length}/{PROFILE_DISPLAY_NAME_MAX}
            </Text>
          </div>
          <Input
            value={displayName}
            maxLength={PROFILE_DISPLAY_NAME_MAX}
            onChange={e => setDisplayName(e.target.value)}
            placeholder={'Alice'}
          />
        </label>

        <label className={'flex flex-col gap-1.5'}>
          <div className={'flex items-center justify-between'}>
            <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.publicMessage}</Text>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50}>
              {publicMessage.length}/{PROFILE_PUBLIC_MESSAGE_MAX}
            </Text>
          </div>
          <textarea
            value={publicMessage}
            maxLength={PROFILE_PUBLIC_MESSAGE_MAX}
            rows={3}
            onChange={e => setPublicMessage(e.target.value)}
            placeholder={'Building on Dash'}
            className={`w-full resize-none py-3 text-sm dash-text-default outline-none ${FIELD_COMPACT}`}
          />
        </label>

        <label className={'flex flex-col gap-1.5'}>
          <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.avatarUrl}</Text>
          <div className={'flex items-center gap-2'}>
            <Input
              value={avatarUrl}
              onChange={e => { setAvatarUrl(e.target.value); setPreview(null) }}
              placeholder={'https://example.com/avatar.png'}
              className={'flex-1'}
            />
            <Button type={'button'} size={'compact'} colorScheme={'primary-light'} disabled={previewing || !avatarUrl.trim()} onClick={() => void handlePreview()}>
              {previewing ? 'Loading…' : DASHPAY_PROFILE_COPY.preview}
            </Button>
          </div>
        </label>

        <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

        <label className={'flex flex-col gap-1.5'}>
          <Text reset size={12} weight={'bold'} color={'brand'}>{DASHPAY_PROFILE_COPY.password}</Text>
          <Input
            type={'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={'Wallet password'}
          />
        </label>

        {error && (
          <Alert
            tone={AlertTone.Error}
            icon={<ExclamationIcon size={16} color={'currentColor'} />}
            title={error}
          />
        )}

        <Button
          type={'button'}
          colorScheme={'primary'}
          disabled={saving || !password}
          onClick={() => void handleSave()}
          className={'w-full'}
        >
          {saving ? 'Saving…' : DASHPAY_PROFILE_COPY.saveProfile}
        </Button>
      </div>
    </Modal>
  )
}
