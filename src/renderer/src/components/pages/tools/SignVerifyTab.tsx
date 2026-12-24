import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { API } from '@renderer/api'
import {
  Button,
  CheckIcon,
  ErrorIcon,
  HighlightedIdentifier,
  ProtectedMessageIcon,
  SignIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { CHIP_ACTION, ICON_CHIP, SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { SIGN_VERIFY_COPY, SIGN_VERIFY_TEXTAREA_CLASS } from '@renderer/constants/tools'
import { TREZOR_COPY } from '@renderer/constants/trezor'
import { useActiveHardwareWallet, withTrezorPromptPolling } from '@renderer/hooks/useTrezorPrompt'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { useAddressBook } from '@renderer/hooks/useAddressBook'
import { prefetchAddresses, useAdresses, useWalletAddressSet } from '@renderer/hooks/useAdresses'
import { useMasternodes } from '@renderer/hooks/useMasternodes'
import { prefetchReceiveRequests, useReceiveRequests } from '@renderer/hooks/useReceiveRequests'
import type { SignResultState, SignVerifyTabProps, VerifyResultState } from '@renderer/types/Tools'
import {
  buildSignAddressOptions,
  buildVerifyAddressOptions,
  formatSignMessageError,
} from '@renderer/utils/signVerify'
import SignAddressPicker from './SignAddressPicker'

export default function SignVerifyTab({ walletId }: SignVerifyTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const { isHardware } = useActiveHardwareWallet(walletId)
  const formId = useId()

  const { receiving, change } = useAdresses(walletId)
  const walletAddresses = useWalletAddressSet(walletId)
  const { labelsByAddress } = useReceiveRequests(walletId)
  const { nodes } = useMasternodes(walletId)
  const { contacts } = useAddressBook()

  const [signAddress, setSignAddress] = useState('')
  const [signMessage, setSignMessage] = useState('')
  const [signPassword, setSignPassword] = useState('')
  const [signature, setSignature] = useState('')
  const [signResult, setSignResult] = useState<SignResultState | null>(null)
  const [signing, setSigning] = useState(false)

  const [verifyAddress, setVerifyAddress] = useState('')
  const [verifyMessage, setVerifyMessage] = useState('')
  const [verifySignature, setVerifySignature] = useState('')
  const [verifyResult, setVerifyResult] = useState<VerifyResultState | null>(null)
  const [verifying, setVerifying] = useState(false)

  const signReqIdRef = useRef(0)
  const verifyReqIdRef = useRef(0)

  useEffect(() => {
    signReqIdRef.current += 1
    verifyReqIdRef.current += 1
    setSignAddress('')
    setSignMessage('')
    setSignPassword('')
    setSignature('')
    setSignResult(null)
    setSigning(false)
    setVerifyAddress('')
    setVerifyMessage('')
    setVerifySignature('')
    setVerifyResult(null)
    setVerifying(false)
    prefetchAddresses(walletId).catch(() => {})
    prefetchReceiveRequests(walletId).catch(() => {})
  }, [walletId])

  const signOptions = useMemo(
    () => buildSignAddressOptions(receiving, change, labelsByAddress, nodes, walletAddresses),
    [receiving, change, labelsByAddress, nodes, walletAddresses],
  )

  const verifyOptions = useMemo(
    () => buildVerifyAddressOptions(signOptions, contacts),
    [signOptions, contacts],
  )

  const clearSignOutcome = (): void => {
    signReqIdRef.current += 1
    setSignature('')
    setSignResult(null)
  }

  const clearVerifyOutcome = (): void => {
    verifyReqIdRef.current += 1
    setVerifyResult(null)
  }

  const handleSign = async (): Promise<void> => {
    const address = signAddress.trim()
    if (signing || address === '' || (!isHardware && signPassword === '')) return
    const reqId = ++signReqIdRef.current
    setSigning(true)
    setSignature('')
    setSignResult(null)
    try {
      const sig = isHardware
        ? await withTrezorPromptPolling(() => API.signTrezorMessage(walletId, address, signMessage))
        : await API.signMessage(walletId, address, signMessage, signPassword)
      if (reqId !== signReqIdRef.current) return
      setSignature(sig)
      setSignPassword('')
      setSignResult({ ok: true, text: SIGN_VERIFY_COPY.signedSuccess })
    } catch (error) {
      if (reqId !== signReqIdRef.current) return
      setSignResult({ ok: false, text: formatSignMessageError(error) })
    } finally {
      if (reqId === signReqIdRef.current) {
        setSigning(false)
      }
    }
  }

  const handleVerify = async (): Promise<void> => {
    const address = verifyAddress.trim()
    const sig = verifySignature.trim()
    if (verifying || address === '' || sig === '') return
    const reqId = ++verifyReqIdRef.current
    setVerifying(true)
    setVerifyResult(null)
    try {
      const result = await API.verifyMessage(address, verifyMessage, sig, network)
      if (reqId !== verifyReqIdRef.current) return
      setVerifyResult(result)
    } catch (error) {
      if (reqId !== verifyReqIdRef.current) return
      setVerifyResult({
        outcome: 'invalidAddress',
        valid: false,
        recoveredAddress: null,
        message: formatSignMessageError(error),
      })
    } finally {
      if (reqId === verifyReqIdRef.current) {
        setVerifying(false)
      }
    }
  }

  const handleUseInVerify = (): void => {
    if (signature === '') return
    clearVerifyOutcome()
    setVerifyAddress(signAddress.trim())
    setVerifyMessage(signMessage)
    setVerifySignature(signature)
  }

  const handleClearSign = (): void => {
    clearSignOutcome()
    setSignAddress('')
    setSignMessage('')
    setSignPassword('')
  }

  const handleClearVerify = (): void => {
    clearVerifyOutcome()
    setVerifyAddress('')
    setVerifyMessage('')
    setVerifySignature('')
  }

  const canSign = !signing && signAddress.trim() !== '' && (isHardware || signPassword !== '')
  const canVerify = !verifying && verifyAddress.trim() !== '' && verifySignature.trim() !== ''

  return (
    <div className={'flex flex-col gap-4'}>
      <section className={`flex flex-col gap-4 ${SURFACE_SECTION}`} aria-label={SIGN_VERIFY_COPY.signTitle}>
        <div className={'flex items-start gap-3'}>
          <div className={ICON_CHIP}>
            <SignIcon size={14} color={'currentColor'} />
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
              {SIGN_VERIFY_COPY.signTitle}
            </Text>
            <Text as={'p'} reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[140%]'}>
              {SIGN_VERIFY_COPY.signIntro}
            </Text>
          </div>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleSign()
          }}
          className={'flex flex-col gap-3'}
        >
          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={`${formId}-sign-address`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SIGN_VERIFY_COPY.addressLabel}
              </Text>
            </label>
            <SignAddressPicker
              id={`${formId}-sign-address`}
              value={signAddress}
              onChange={(next) => {
                setSignAddress(next)
                clearSignOutcome()
              }}
              options={signOptions}
              placeholder={SIGN_VERIFY_COPY.signAddressPlaceholder}
              disabled={signing}
            />
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={`${formId}-sign-message`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SIGN_VERIFY_COPY.messageLabel}
              </Text>
            </label>
            <textarea
              id={`${formId}-sign-message`}
              value={signMessage}
              onChange={(event) => {
                setSignMessage(event.target.value)
                clearSignOutcome()
              }}
              rows={4}
              placeholder={SIGN_VERIFY_COPY.signMessagePlaceholder}
              disabled={signing}
              className={SIGN_VERIFY_TEXTAREA_CLASS}
            />
          </div>

          {isHardware ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
              {TREZOR_COPY.messageAsciiHint}
            </Text>
          ) : (
            <PasswordField
              id={`${formId}-sign-password`}
              label={SIGN_VERIFY_COPY.passwordLabel}
              value={signPassword}
              onChange={(next) => {
                setSignPassword(next)
                if (signResult != null && !signResult.ok) {
                  setSignResult(null)
                }
              }}
              onSubmit={() => { void handleSign() }}
              disabled={signing}
              autoFocus={false}
            />
          )}

          <div className={'flex flex-wrap items-center gap-2 pt-1'}>
            <Button
              type={'submit'}
              variant={'solid'}
              colorScheme={'primary'}
              size={'compact'}
              disabled={!canSign}
              className={'gap-2 rounded-xl normal-case!'}
            >
              {signing && <Spinner size={14} className={'text-current'} />}
              {signing
                ? (isHardware ? TREZOR_COPY.signingOnTrezor : SIGN_VERIFY_COPY.signingButton)
                : (isHardware ? TREZOR_COPY.signOnTrezor : SIGN_VERIFY_COPY.signButton)}
            </Button>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              onClick={handleClearSign}
              disabled={signing && signAddress === '' && signMessage === ''}
              className={'rounded-xl normal-case!'}
            >
              {SIGN_VERIFY_COPY.clearAll}
            </Button>
          </div>
        </form>

        {signResult && (
          <Alert
            tone={signResult.ok ? AlertTone.Success : AlertTone.Error}
            icon={signResult.ok
              ? <CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />
              : <ErrorIcon size={16} color={'currentColor'} />}
            title={signResult.text}
            actions={signResult.ok && signature !== '' ? (
              <button
                type={'button'}
                onClick={handleUseInVerify}
                className={CHIP_ACTION}
              >
                {SIGN_VERIFY_COPY.useInVerify}
              </button>
            ) : undefined}
          />
        )}

        {signature !== '' && (
          <div className={'flex flex-col gap-1.5'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {SIGN_VERIFY_COPY.signatureLabel}
            </Text>
            <div className={`flex items-center justify-between gap-3 ${SURFACE_ROW}`}>
              <HighlightedIdentifier className={'min-w-0 flex-1 font-mono! text-xs! break-all'}>
                {signature}
              </HighlightedIdentifier>
              <CopyButton text={signature} label={SIGN_VERIFY_COPY.copySignature} className={'shrink-0'} />
            </div>
          </div>
        )}
      </section>

      <section className={`flex flex-col gap-4 ${SURFACE_SECTION}`} aria-label={SIGN_VERIFY_COPY.verifyTitle}>
        <div className={'flex items-start gap-3'}>
          <div className={ICON_CHIP}>
            <ProtectedMessageIcon size={14} color={'currentColor'} />
          </div>
          <div className={'flex min-w-0 flex-col gap-1'}>
            <Text as={'h2'} reset size={16} weight={'extrabold'} color={'brand'}>
              {SIGN_VERIFY_COPY.verifyTitle}
            </Text>
            <Text as={'p'} reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'leading-[140%]'}>
              {SIGN_VERIFY_COPY.verifyIntro}
            </Text>
          </div>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleVerify()
          }}
          className={'flex flex-col gap-3'}
        >
          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={`${formId}-verify-address`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SIGN_VERIFY_COPY.addressLabel}
              </Text>
            </label>
            <SignAddressPicker
              id={`${formId}-verify-address`}
              value={verifyAddress}
              onChange={(next) => {
                setVerifyAddress(next)
                clearVerifyOutcome()
              }}
              options={verifyOptions}
              placeholder={SIGN_VERIFY_COPY.verifyAddressPlaceholder}
              disabled={verifying}
            />
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={`${formId}-verify-message`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SIGN_VERIFY_COPY.messageLabel}
              </Text>
            </label>
            <textarea
              id={`${formId}-verify-message`}
              value={verifyMessage}
              onChange={(event) => {
                setVerifyMessage(event.target.value)
                clearVerifyOutcome()
              }}
              rows={4}
              placeholder={SIGN_VERIFY_COPY.verifyMessagePlaceholder}
              disabled={verifying}
              className={SIGN_VERIFY_TEXTAREA_CLASS}
            />
          </div>

          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={`${formId}-verify-signature`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {SIGN_VERIFY_COPY.signatureLabel}
              </Text>
            </label>
            <textarea
              id={`${formId}-verify-signature`}
              value={verifySignature}
              onChange={(event) => {
                setVerifySignature(event.target.value)
                clearVerifyOutcome()
              }}
              rows={2}
              autoComplete={'off'}
              autoCorrect={'off'}
              autoCapitalize={'off'}
              spellCheck={false}
              placeholder={SIGN_VERIFY_COPY.verifySignaturePlaceholder}
              disabled={verifying}
              className={`${SIGN_VERIFY_TEXTAREA_CLASS} font-mono text-xs! break-all`}
            />
          </div>

          <div className={'flex flex-wrap items-center gap-2 pt-1'}>
            <Button
              type={'submit'}
              variant={'solid'}
              colorScheme={'primary'}
              size={'compact'}
              disabled={!canVerify}
              className={'gap-2 rounded-xl normal-case!'}
            >
              {verifying && <Spinner size={14} className={'text-current'} />}
              {verifying ? SIGN_VERIFY_COPY.verifyingButton : SIGN_VERIFY_COPY.verifyButton}
            </Button>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              onClick={handleClearVerify}
              disabled={verifying}
              className={'rounded-xl normal-case!'}
            >
              {SIGN_VERIFY_COPY.clearAll}
            </Button>
          </div>
        </form>

        {verifyResult && (
          <div className={'flex flex-col gap-2'}>
            <Alert
              tone={verifyResult.valid ? AlertTone.Success : AlertTone.Error}
              icon={verifyResult.valid
                ? <CheckIcon size={16} color={'currentColor'} className={'[&_circle]:hidden'} />
                : <ErrorIcon size={16} color={'currentColor'} />}
              title={verifyResult.message}
            />
            {!verifyResult.valid && verifyResult.recoveredAddress != null && (
              <div className={`flex flex-col gap-1 ${SURFACE_ROW}`}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {SIGN_VERIFY_COPY.recoveredAddressLabel}
                </Text>
                <HighlightedIdentifier className={'font-mono! text-xs! break-all'}>
                  {verifyResult.recoveredAddress}
                </HighlightedIdentifier>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
