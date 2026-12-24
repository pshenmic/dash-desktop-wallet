import { useEffect, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MyProposalDto, ProposalPreviewDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, InfoCircleIcon, SuccessIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import TransferWizard from '@renderer/components/pages/transfer/TransferWizard'
import Alert from '@renderer/components/ui/Alert'
import AmountUnitSwitch from '@renderer/components/ui/AmountUnitSwitch'
import CopyButton from '@renderer/components/ui/CopyButton'
import DropdownField from '@renderer/components/ui/DropdownField'
import PageHeader from '@renderer/components/ui/PageHeader'
import PasswordField from '@renderer/components/ui/PasswordField'
import Spinner from '@renderer/components/ui/Spinner'
import { INVALID_WALLET_PASSWORD_MESSAGE } from '@renderer/constants'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  CREATE_PROPOSAL_COPY,
  CREATE_PROPOSAL_FIELD_ERROR_CLASS,
  CREATE_PROPOSAL_INPUT_CLASS,
  CREATE_PROPOSAL_INPUT_ERROR_CLASS,
  CREATE_PROPOSAL_LABEL_CLASS,
  CREATE_PROPOSAL_NAME_MAX_LEN,
  CREATE_PROPOSAL_PAYMENTS_MAX,
  CREATE_PROPOSAL_URL_MAX_LEN,
  PROPOSAL_CARD_CLASS,
  PROPOSAL_COLLATERAL_FEE_DUFFS,
  PROPOSAL_DIVIDER_CLASS,
  PROPOSAL_SPEC_ROW_CLASS,
} from '@renderer/constants/governanceProposals'
import { SURFACE_PANEL } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { useFiatAmountInput } from '@renderer/hooks/useFiatAmountInput'
import { refreshAddresses } from '@renderer/hooks/useAdresses'
import { refreshMyProposals } from '@renderer/hooks/useGovernanceProposals'
import { useWalletAddressOptions } from '@renderer/hooks/useWalletAddressOptions'
import { refreshBalance } from '@renderer/hooks/useWalletBalance'
import type { CreateProposalWizardProps, ProposalPayoutMode } from '@renderer/types/GovernanceProposals'
import { isValidDashChangeAddress } from '@renderer/utils/address'
import { davToDash } from '@renderer/utils/balance'
import { formatTimestamp } from '@renderer/utils/date'
import { getErrorMessage } from '@renderer/utils/error'

const NAME_REGEX = /^[a-z0-9_-]+$/i

function isValidUrl(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length < 4 || trimmed.length > CREATE_PROPOSAL_URL_MAX_LEN || /\s/.test(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export default function CreateProposalWizard({
  walletId,
  network,
  clock,
  onBack,
  onCreated,
}: CreateProposalWizardProps): React.JSX.Element {
  const { receiving } = useWalletAddressOptions(walletId)
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [firstHeight, setFirstHeight] = useState<number>(() => {
    const list = clock?.upcomingSuperblocks ?? []
    if (list.length === 0) return 0
    return list[0].cutoffSoon && list.length > 1 ? list[1].height : list[0].height
  })
  const [paymentCount, setPaymentCount] = useState(1)
  const [amountDash, setAmountDash] = useState('')
  const [payoutMode, setPayoutMode] = useState<ProposalPayoutMode>('new')
  const [existingAddress, setExistingAddress] = useState('')
  const [customAddress, setCustomAddress] = useState('')
  const [newAddress, setNewAddress] = useState<string | null>(null)
  const [preview, setPreview] = useState<ProposalPreviewDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<MyProposalDto | null>(null)

  const amountInput = useFiatAmountInput({
    dashValue: amountDash,
    onDashChange: setAmountDash,
  })

  const upcoming = clock?.upcomingSuperblocks ?? []
  useEffect(() => {
    if (firstHeight === 0 && upcoming.length > 0) {
      setFirstHeight(upcoming[0].cutoffSoon && upcoming.length > 1 ? upcoming[1].height : upcoming[0].height)
    }
  }, [firstHeight, upcoming])

  useEffect(() => {
    if (existingAddress === '' && receiving.length > 0) {
      setExistingAddress(receiving[0].address)
    }
  }, [existingAddress, receiving])

  useEffect(() => {
    if (payoutMode !== 'new' || newAddress != null || step < 1) return
    let cancelled = false
    const unused = receiving.find(addr => !addr.isUsed)
    if (unused != null) {
      setNewAddress(unused.address)
      return
    }
    void API.addWalletAddress(walletId, false)
      .then(addr => {
        if (!cancelled) {
          setNewAddress(addr)
          void refreshAddresses(walletId)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [payoutMode, newAddress, step, receiving, walletId])

  const resolvedAddress = payoutMode === 'new'
    ? (newAddress ?? '')
    : payoutMode === 'existing'
      ? existingAddress
      : customAddress.trim()

  const nameValid = name.trim().length > 0 && name.trim().length <= CREATE_PROPOSAL_NAME_MAX_LEN && NAME_REGEX.test(name.trim())
  const urlValid = isValidUrl(url)
  const addressValid = resolvedAddress !== '' && isValidDashChangeAddress(resolvedAddress, network)
  const amountValid = amountInput.amountDuffs > 0n
  const totalRequestedDuffs = amountInput.amountDuffs * BigInt(paymentCount)

  const canAdvanceStep1 = nameValid && urlValid
  const canAdvanceStep2 = firstHeight > 0 && amountValid && addressValid

  const superblockOptions = useMemo(
    () => upcoming.map(sb => ({
      value: String(sb.height),
      label: `#${sb.height.toLocaleString('en-US')} · ${formatTimestamp(new Date(sb.estimatedTime * 1000))}`,
    })),
    [upcoming],
  )

  const countOptions = useMemo(
    () => Array.from({ length: CREATE_PROPOSAL_PAYMENTS_MAX }, (_, idx) => ({
      value: String(idx + 1),
      label: String(idx + 1),
    })),
    [],
  )

  const receivingOptions = useMemo(
    () => receiving.map(addr => ({
      value: addr.address,
      label: addr.label ? `${addr.label} (${addr.address})` : addr.address,
    })),
    [receiving],
  )

  useEffect(() => {
    if (step !== 2 || !canAdvanceStep1 || !canAdvanceStep2) return
    let cancelled = false
    setPreviewLoading(true)
    setPreviewError(null)
    void API.previewProposal(walletId, {
      name: name.trim(),
      url: url.trim(),
      paymentAddress: resolvedAddress,
      paymentAmountDuffs: amountInput.amountDuffs,
      paymentCount,
      firstSuperblockHeight: firstHeight,
    })
      .then(result => {
        if (!cancelled) setPreview(result)
      })
      .catch(error => {
        if (!cancelled) {
          setPreview(null)
          setPreviewError(getErrorMessage(error))
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => { cancelled = true }
  }, [step, walletId, name, url, resolvedAddress, amountInput.amountDuffs, paymentCount, firstHeight, canAdvanceStep1, canAdvanceStep2])

  const handleSubmit = async (): Promise<void> => {
    if (submitting || preview == null || password.length === 0) return
    setSubmitting(true)
    setPasswordInvalid(false)
    setSubmitError(null)
    try {
      const valid = await API.verifyWalletPassword(walletId, password)
      if (!valid) {
        setPasswordInvalid(true)
        return
      }
      const result = await API.createProposal(walletId, {
        name: name.trim(),
        url: url.trim(),
        paymentAddress: resolvedAddress,
        paymentAmountDuffs: amountInput.amountDuffs,
        paymentCount,
        firstSuperblockHeight: firstHeight,
      }, password)
      setPassword('')
      void refreshMyProposals(walletId)
      void refreshBalance(walletId)
      setCreated(result)
    } catch (error) {
      setSubmitError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (created != null) {
    return (
      <div className={'flex flex-col gap-4'}>
        <PageHeader
          title={CREATE_PROPOSAL_COPY.doneTitle}
          subtitle={CREATE_PROPOSAL_COPY.doneSubtitle}
          onBack={onBack}
          backLabel={CREATE_PROPOSAL_COPY.backLabel}
        />
        <div className={`mx-auto w-full max-w-170 ${SURFACE_PANEL} flex flex-col gap-5 p-6`}>
          <div className={'flex items-center gap-3'}>
            <span className={'inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-dash-green-15 text-dash-green'}>
              <SuccessIcon size={20} color={'currentColor'} />
            </span>
            <div className={'flex flex-col gap-0.5'}>
              <Text size={16} weight={'extrabold'} color={'brand'}>{created.name}</Text>
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                {CREATE_PROPOSAL_COPY.doneSubtitle}
              </Text>
            </div>
          </div>

          <div className={PROPOSAL_CARD_CLASS}>
            <div className={PROPOSAL_SPEC_ROW_CLASS}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                {CREATE_PROPOSAL_COPY.reviewHash}
              </Text>
              <div className={'flex min-w-0 items-center gap-1.5'}>
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {created.proposalHash}
                </HighlightedIdentifier>
                <CopyButton text={created.proposalHash} className={'shrink-0'} />
              </div>
            </div>
            {created.collateralTxid != null && (
              <>
                <div className={PROPOSAL_DIVIDER_CLASS} />
                <div className={PROPOSAL_SPEC_ROW_CLASS}>
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                    {CREATE_PROPOSAL_COPY.reviewCollateral}
                  </Text>
                  <div className={'flex min-w-0 items-center gap-1.5'}>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                      {created.collateralTxid}
                    </HighlightedIdentifier>
                    <CopyButton text={created.collateralTxid} className={'shrink-0'} />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className={'flex gap-2'}>
            <Button type={'button'} size={'md'} colorScheme={'primary-light'} onClick={onBack} className={'flex-1'}>
              {CREATE_PROPOSAL_COPY.createAnotherButton}
            </Button>
            <Button type={'button'} size={'md'} colorScheme={'primary'} onClick={onCreated} className={'flex-1'}>
              {CREATE_PROPOSAL_COPY.viewMineButton}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const steps = [
    {
      label: CREATE_PROPOSAL_COPY.steps[0],
      canAdvance: canAdvanceStep1,
      content: (
        <div className={'flex flex-col gap-4'}>
          <div className={'flex flex-col gap-1'}>
            <h2 className={'text-xl font-extrabold dash-text-default'}>{CREATE_PROPOSAL_COPY.step1Heading}</h2>
            <p className={'text-xs font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
              {CREATE_PROPOSAL_COPY.step1Subtitle}
            </p>
          </div>
          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={'proposal-name'} className={CREATE_PROPOSAL_LABEL_CLASS}>
              {CREATE_PROPOSAL_COPY.nameLabel}
            </label>
            <input
              id={'proposal-name'}
              type={'text'}
              value={name}
              maxLength={CREATE_PROPOSAL_NAME_MAX_LEN}
              placeholder={CREATE_PROPOSAL_COPY.namePlaceholder}
              onChange={event => setName(event.target.value)}
              className={`${CREATE_PROPOSAL_INPUT_CLASS} ${name !== '' && !nameValid ? CREATE_PROPOSAL_INPUT_ERROR_CLASS : ''}`}
            />
            {name !== '' && !nameValid && (
              <span className={CREATE_PROPOSAL_FIELD_ERROR_CLASS}>{CREATE_PROPOSAL_COPY.nameInvalid}</span>
            )}
          </div>
          <div className={'flex flex-col gap-1.5'}>
            <label htmlFor={'proposal-url'} className={CREATE_PROPOSAL_LABEL_CLASS}>
              {CREATE_PROPOSAL_COPY.urlLabel}
            </label>
            <input
              id={'proposal-url'}
              type={'url'}
              value={url}
              maxLength={CREATE_PROPOSAL_URL_MAX_LEN}
              placeholder={CREATE_PROPOSAL_COPY.urlPlaceholder}
              onChange={event => setUrl(event.target.value)}
              className={`${CREATE_PROPOSAL_INPUT_CLASS} ${url !== '' && !urlValid ? CREATE_PROPOSAL_INPUT_ERROR_CLASS : ''}`}
            />
            {url !== '' && !urlValid && (
              <span className={CREATE_PROPOSAL_FIELD_ERROR_CLASS}>{CREATE_PROPOSAL_COPY.urlInvalid}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      label: CREATE_PROPOSAL_COPY.steps[1],
      canAdvance: canAdvanceStep2,
      content: (
        <div className={'flex flex-col gap-4'}>
          <div className={'flex flex-col gap-1'}>
            <h2 className={'text-xl font-extrabold dash-text-default'}>{CREATE_PROPOSAL_COPY.step2Heading}</h2>
            <p className={'text-xs font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
              {CREATE_PROPOSAL_COPY.step2Subtitle}
            </p>
          </div>
          <div className={'grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]!'}>
            <div className={'flex flex-col gap-1.5'}>
              <span className={CREATE_PROPOSAL_LABEL_CLASS}>{CREATE_PROPOSAL_COPY.firstSuperblockLabel}</span>
              <DropdownField
                options={superblockOptions}
                value={String(firstHeight)}
                onChange={val => setFirstHeight(Number(val))}
                ariaLabel={CREATE_PROPOSAL_COPY.firstSuperblockLabel}
                triggerClassName={'w-full justify-between rounded-[.875rem] px-3.5 py-2.5'}
                textSize={12}
              />
            </div>
            <div className={'flex flex-col gap-1.5'}>
              <span className={CREATE_PROPOSAL_LABEL_CLASS}>{CREATE_PROPOSAL_COPY.paymentCountLabel}</span>
              <DropdownField
                options={countOptions}
                value={String(paymentCount)}
                onChange={val => setPaymentCount(Number(val))}
                ariaLabel={CREATE_PROPOSAL_COPY.paymentCountLabel}
                triggerClassName={'w-full justify-between rounded-[.875rem] px-3.5 py-2.5'}
                textSize={12}
              />
            </div>
          </div>

          <div className={'grid grid-cols-1 gap-3 sm:grid-cols-2!'}>
            <div className={'flex flex-col gap-1.5'}>
              <div className={'flex items-center justify-between gap-2'}>
                <label htmlFor={'proposal-amount'} className={CREATE_PROPOSAL_LABEL_CLASS}>
                  {CREATE_PROPOSAL_COPY.amountLabel}
                </label>
                <AmountUnitSwitch
                  mode={amountInput.mode}
                  currencyCode={amountInput.currencyCode}
                  canToggle={amountInput.canToggle}
                  onToggle={amountInput.onToggleMode}
                  size={'sm'}
                />
              </div>
              <input
                id={'proposal-amount'}
                type={'text'}
                inputMode={'decimal'}
                value={amountInput.displayValue}
                placeholder={amountInput.placeholder}
                onChange={event => amountInput.onInputChange(event.target.value)}
                className={CREATE_PROPOSAL_INPUT_CLASS}
              />
              {amountInput.secondaryText != null && (
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                  {amountInput.secondaryText}
                </Text>
              )}
            </div>
            <div className={'flex flex-col justify-end gap-1.5'}>
              <span className={CREATE_PROPOSAL_LABEL_CLASS}>{CREATE_PROPOSAL_COPY.totalLabel}</span>
              <div className={'flex h-[2.75rem] items-center rounded-[.875rem] border border-dash-primary-dark-blue/10 dark:border-white/10 dash-block px-3.5'}>
                <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {totalRequestedDuffs > 0n ? `${davToDash(totalRequestedDuffs)} ${DASH_UNIT}` : '—'}
                </Text>
              </div>
            </div>
          </div>

          <div className={'flex flex-col gap-2'}>
            <span className={CREATE_PROPOSAL_LABEL_CLASS}>{CREATE_PROPOSAL_COPY.payoutSourceLabel}</span>
            <div className={'flex flex-wrap gap-2'}>
              {(['new', 'existing', 'custom'] as const).map(mode => {
                const active = payoutMode === mode
                const label = mode === 'new'
                  ? CREATE_PROPOSAL_COPY.payoutModeNew
                  : mode === 'existing'
                    ? CREATE_PROPOSAL_COPY.payoutModeExisting
                    : CREATE_PROPOSAL_COPY.payoutModeCustom
                return (
                  <button
                    key={mode}
                    type={'button'}
                    aria-pressed={active}
                    onClick={() => setPayoutMode(mode)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-dash-brand text-white dark:bg-dash-mint dark:text-dash-primary-dark-blue'
                        : 'bg-dash-primary-dark-blue/6 dark:bg-white/8 text-dash-primary-dark-blue/70 dark:text-white/70 hover:bg-dash-primary-dark-blue/10 dark:hover:bg-white/12'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            {payoutMode === 'new' && (
              <div className={PROPOSAL_CARD_CLASS}>
                {newAddress != null ? (
                  <HighlightedIdentifier className={'text-xs! break-all'}>{newAddress}</HighlightedIdentifier>
                ) : (
                  <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                    {CREATE_PROPOSAL_COPY.noWalletAddress}
                  </Text>
                )}
              </div>
            )}
            {payoutMode === 'existing' && (
              <DropdownField
                options={receivingOptions}
                value={existingAddress}
                onChange={setExistingAddress}
                ariaLabel={CREATE_PROPOSAL_COPY.payoutModeExisting}
                triggerClassName={'w-full justify-between rounded-[.875rem] px-3.5 py-2.5'}
                textSize={12}
              />
            )}
            {payoutMode === 'custom' && (
              <input
                type={'text'}
                value={customAddress}
                placeholder={CREATE_PROPOSAL_COPY.payoutPlaceholder}
                onChange={event => setCustomAddress(event.target.value)}
                className={`${CREATE_PROPOSAL_INPUT_CLASS} ${customAddress !== '' && !addressValid ? CREATE_PROPOSAL_INPUT_ERROR_CLASS : ''}`}
              />
            )}
            {payoutMode === 'custom' && customAddress !== '' && !addressValid && (
              <span className={CREATE_PROPOSAL_FIELD_ERROR_CLASS}>{CREATE_PROPOSAL_COPY.payoutInvalid}</span>
            )}
          </div>

          {upcoming.length > 0 && upcoming[0].cutoffSoon && firstHeight === upcoming[1]?.height && (
            <Alert tone={AlertTone.Info} icon={<InfoCircleIcon size={14} />} title={CREATE_PROPOSAL_COPY.cutoffNotice} />
          )}
        </div>
      ),
    },
    {
      label: CREATE_PROPOSAL_COPY.steps[2],
      content: (
        <div className={'flex flex-col gap-4'}>
          <div className={'flex flex-col gap-1'}>
            <h2 className={'text-xl font-extrabold dash-text-default'}>{CREATE_PROPOSAL_COPY.step3Heading}</h2>
            <p className={'text-xs font-medium text-dash-primary-dark-blue/50 dark:text-white/50'}>
              {CREATE_PROPOSAL_COPY.step3Subtitle}
            </p>
          </div>

          {previewLoading ? (
            <div className={'flex items-center gap-2 py-6 justify-center'}>
              <Spinner size={16} className={'dash-text-primary'} />
              <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
                {CREATE_PROPOSAL_COPY.previewLoading}
              </Text>
            </div>
          ) : (
            <div className={PROPOSAL_CARD_CLASS}>
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{CREATE_PROPOSAL_COPY.reviewName}</Text>
                <Text size={12} weight={'bold'} color={'brand'}>{name.trim()}</Text>
              </div>
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{CREATE_PROPOSAL_COPY.reviewUrl}</Text>
                <Text size={12} weight={'medium'} color={'brand'} className={'break-all text-right'}>{url.trim()}</Text>
              </div>
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{CREATE_PROPOSAL_COPY.reviewSchedule}</Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums text-right'}>
                  {`${davToDash(amountInput.amountDuffs)} ${DASH_UNIT} × ${paymentCount} (${davToDash(totalRequestedDuffs)} ${DASH_UNIT})`}
                </Text>
              </div>
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                  {CREATE_PROPOSAL_COPY.reviewPayout}
                </Text>
                <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                  {resolvedAddress}
                </HighlightedIdentifier>
              </div>
              {preview != null && (
                <>
                  <div className={PROPOSAL_DIVIDER_CLASS} />
                  <div className={PROPOSAL_SPEC_ROW_CLASS}>
                    <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                      {CREATE_PROPOSAL_COPY.reviewHash}
                    </Text>
                    <HighlightedIdentifier className={'min-w-0 text-xs! break-all text-right'}>
                      {preview.proposalHash}
                    </HighlightedIdentifier>
                  </div>
                </>
              )}
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{CREATE_PROPOSAL_COPY.reviewCollateral}</Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {`${davToDash(preview?.collateralFeeDuffs ?? PROPOSAL_COLLATERAL_FEE_DUFFS)} ${DASH_UNIT}`}
                </Text>
              </div>
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{CREATE_PROPOSAL_COPY.reviewNetworkFee}</Text>
                <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                  {preview != null ? `${davToDash(preview.networkFeeDuffs)} ${DASH_UNIT}` : '—'}
                </Text>
              </div>
              <div className={PROPOSAL_DIVIDER_CLASS} />
              <div className={PROPOSAL_SPEC_ROW_CLASS}>
                <Text size={12} weight={'extrabold'} color={'brand'}>{CREATE_PROPOSAL_COPY.reviewTotal}</Text>
                <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                  {preview != null ? `${davToDash(preview.totalDuffs)} ${DASH_UNIT}` : '—'}
                </Text>
              </div>
            </div>
          )}

          <Alert
            tone={AlertTone.Warning}
            icon={<InfoCircleIcon size={14} />}
            title={CREATE_PROPOSAL_COPY.burnWarningTitle}
            description={CREATE_PROPOSAL_COPY.burnWarningBody}
          />

          {previewError != null && (
            <Alert tone={AlertTone.Warning} icon={<InfoCircleIcon size={14} />} title={previewError} />
          )}

          {submitError != null && (
            <Alert tone={AlertTone.Warning} icon={<InfoCircleIcon size={14} />} title={submitError} />
          )}

          <PasswordField
            id={'create-proposal-password'}
            label={CREATE_PROPOSAL_COPY.passwordLabel}
            value={password}
            onChange={setPassword}
            onSubmit={() => { void handleSubmit() }}
            error={passwordInvalid ? INVALID_WALLET_PASSWORD_MESSAGE : null}
            disabled={submitting}
          />
        </div>
      ),
    },
  ]

  return (
    <div className={'flex flex-col gap-4'}>
      <PageHeader
        title={CREATE_PROPOSAL_COPY.title}
        subtitle={CREATE_PROPOSAL_COPY.subtitle}
        onBack={onBack}
        backLabel={CREATE_PROPOSAL_COPY.backLabel}
      />
      <TransferWizard
        variant={'panel'}
        steps={steps}
        currentStep={step}
        onStepChange={setStep}
        allowStepClick
        onSubmit={() => { void handleSubmit() }}
        submitLabel={submitting ? CREATE_PROPOSAL_COPY.submittingLabel : CREATE_PROPOSAL_COPY.submitLabel}
        submitDisabled={previewLoading || preview == null || password.length === 0}
        submitBusy={submitting}
      />
    </div>
  )
}
