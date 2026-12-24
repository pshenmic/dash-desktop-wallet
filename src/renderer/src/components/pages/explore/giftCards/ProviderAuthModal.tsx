import { useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { GiftCardEmailProviderId } from '@renderer/api/types'
import { InfoCircleIcon, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { ProviderAuthModalProps } from '@renderer/types/GiftCards'

export default function ProviderAuthModal({
  walletId,
  provider,
  onClose,
  onAuthenticated,
}: ProviderAuthModalProps): React.JSX.Element {
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!provider) return
    setStep(provider.authKind === 'codeSent' ? 'code' : 'email')
    setEmail(provider.email ?? '')
    setCode('')
    setError(null)
    setBusy(false)
  }, [provider])

  const open = provider !== null

  const handleRequestCode = async (): Promise<void> => {
    if (!provider || provider.requiresOAuth || !email.trim()) return
    setBusy(true)
    setError(null)
    try {
      await API.giftCardRequestAuthCode(walletId, provider.provider as GiftCardEmailProviderId, email.trim())
      setStep('code')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.')
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyCode = async (): Promise<void> => {
    if (!provider || provider.requiresOAuth || !code.trim()) return
    setBusy(true)
    setError(null)
    try {
      await API.giftCardVerifyAuthCode(
        walletId,
        provider.provider as GiftCardEmailProviderId,
        email.trim(),
        code.trim(),
      )
      onAuthenticated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleBitrefillOAuth = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await API.giftCardStartBitrefillOAuth(walletId)
      onAuthenticated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bitrefill sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={provider ? `Sign in · ${provider.name}` : 'Sign in'}
      size={ModalSize.Sm}
    >
      <div className={'mt-4 flex flex-col gap-4'}>
        {error && <Alert tone={AlertTone.Error} icon={<InfoCircleIcon size={16} color={'currentColor'} />} title={error} />}

        {provider?.requiresOAuth ? (
          <>
            <Text reset size={14} weight={'medium'} className={'text-dash-primary-dark-blue/60 dark:text-white/60'}>
              Link your Bitrefill account in your browser.
            </Text>
            <ModalActions
              secondary={{ label: 'Cancel', onClick: onClose, disabled: busy }}
              primary={{
                label: busy ? 'Waiting…' : 'Open Browser',
                onClick: () => void handleBitrefillOAuth(),
                loading: busy,
              }}
            />
          </>
        ) : step === 'email' ? (
          <div className={'flex flex-col gap-3'}>
            <div className={'flex flex-col gap-1.5'}>
              <label htmlFor={'gc-auth-email'}>
                <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                  Email
                </Text>
              </label>
              <Input
                id={'gc-auth-email'}
                type={'email'}
                variant={'outlined'}
                colorScheme={'primary'}
                className={'h-12 rounded-2xl bg-transparent!'}
                value={email}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === 'Enter') void handleRequestCode()
                }}
                placeholder={'you@example.com'}
              />
            </div>
            <ModalActions
              secondary={{ label: 'Cancel', onClick: onClose, disabled: busy }}
              primary={{
                label: busy ? 'Sending…' : 'Send code',
                onClick: () => void handleRequestCode(),
                disabled: !email.trim(),
                loading: busy,
              }}
            />
          </div>
        ) : (
          <div className={'flex flex-col gap-3'}>
            <Text reset size={14} weight={'medium'} className={'text-dash-primary-dark-blue/60 dark:text-white/60'}>
              Enter the code sent to {email}.
            </Text>
            <div className={'flex flex-col gap-1.5'}>
              <label htmlFor={'gc-auth-code'}>
                <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                  Verification code
                </Text>
              </label>
              <Input
                id={'gc-auth-code'}
                type={'text'}
                inputMode={'numeric'}
                variant={'outlined'}
                colorScheme={'primary'}
                className={'h-12 rounded-2xl bg-transparent!'}
                value={code}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)}
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === 'Enter') void handleVerifyCode()
                }}
                placeholder={'123456'}
              />
            </div>
            <ModalActions
              secondary={{ label: 'Back', onClick: () => setStep('email'), disabled: busy }}
              primary={{
                label: busy ? 'Verifying…' : 'Verify',
                onClick: () => void handleVerifyCode(),
                disabled: !code.trim(),
                loading: busy,
              }}
            />
          </div>
        )}
      </div>
    </Modal>
  )
}
