import { useEffect, useId, useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { TransferPlatformTokenResult } from '@renderer/api/types'
import { HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import { FIELD_INVALID } from '@renderer/constants/addressField'
import { DASH_UNIT } from '@renderer/constants/balance'
import { PLATFORM_TOKENS_COPY, TOKEN_TRANSFER_FEE_RESERVE_CREDITS } from '@renderer/constants/platformTokens'
import { CHIP_ACTION, FIELD_COMPACT, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useDashPayContacts } from '@renderer/hooks/useDashPayContacts'
import { refreshPlatformTokenBalances, refreshTokenTransferHistory } from '@renderer/hooks/usePlatformTokens'
import type { SendTokenModalProps } from '@renderer/types/PlatformTokens'
import { creditsToDash } from '@renderer/utils/balance'
import { platformTransactionUrl } from '@renderer/utils/explorer'
import {
  formatTokenUnits,
  formatTokenUnitsPlain,
  isValidBase58Id,
  tokenDisplayName,
  validateTokenSendForm,
} from '@renderer/utils/platformTokens'

export default function SendTokenModal({
  open,
  walletId,
  identityId,
  row,
  onClose,
  onSent,
}: SendTokenModalProps): React.JSX.Element {
  const recipientInputId = useId()
  const amountInputId = useId()
  const noteInputId = useId()
  const { status } = useAuth()
  const network = status?.network ?? null
  const { isBalanceVisible } = useBalanceVisibility()
  const { contacts } = useDashPayContacts(open ? walletId : undefined)

  const [recipientInput, setRecipientInput] = useState('')
  const [resolvedRecipient, setResolvedRecipient] = useState<string | null>(null)
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState<string | null>(null)
  const [amountText, setAmountText] = useState('')
  const [publicNote, setPublicNote] = useState('')

  useEffect(() => {
    if (!open) return
    setRecipientInput('')
    setResolvedRecipient(null)
    setResolving(false)
    setResolveError(null)
    setAmountText('')
    setPublicNote('')
  }, [open, row?.tokenId, identityId])

  const token = row?.token ?? null
  const available = row?.balance ?? 0n
  const decimals = token?.decimals ?? 0

  const effectiveRecipient = useMemo(() => {
    const trimmed = recipientInput.trim()
    if (isValidBase58Id(trimmed)) return trimmed
    return resolvedRecipient ?? trimmed
  }, [recipientInput, resolvedRecipient])

  const acceptedContacts = useMemo(
    () => contacts.filter(c => c.contactId !== identityId),
    [contacts, identityId],
  )

  useEffect(() => {
    const trimmed = recipientInput.trim()
    if (trimmed.length === 0 || isValidBase58Id(trimmed)) {
      setResolvedRecipient(null)
      setResolveError(null)
      setResolving(false)
      return
    }
    const label = trimmed.toLowerCase().replace(/\.dash$/i, '')
    const matchedContact = acceptedContacts.find(
      c => c.usernames.some(u => u.toLowerCase().replace(/\.dash$/i, '') === label),
    )
    if (matchedContact != null) {
      setResolvedRecipient(matchedContact.contactId)
      setResolveError(null)
      setResolving(false)
      return
    }
    if (!/^[a-z0-9-]{3,}$/i.test(label)) {
      setResolvedRecipient(null)
      setResolveError(null)
      return
    }
    let cancelled = false
    setResolving(true)
    setResolveError(null)
    const timer = setTimeout(() => {
      API.searchUsernames(walletId, label)
        .then(results => {
          if (cancelled) return
          const exact = results.find(
            item => item.name.toLowerCase().replace(/\.dash$/i, '') === label,
          )
          if (exact != null) {
            setResolvedRecipient(exact.identifier)
            setResolveError(null)
          } else {
            setResolvedRecipient(null)
            setResolveError('Username not found')
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedRecipient(null)
            setResolveError('Lookup failed')
          }
        })
        .finally(() => {
          if (!cancelled) setResolving(false)
        })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [recipientInput, acceptedContacts, walletId])

  const validation = useMemo(() => validateTokenSendForm({
    fromIdentityId: identityId,
    recipientIdentityId: effectiveRecipient,
    amountText,
    decimals,
    available,
    transferable: token?.transferable ?? false,
    publicNote,
    keepsTransferHistory: token?.keepsTransferHistory ?? false,
  }), [identityId, effectiveRecipient, amountText, decimals, available, token, publicNote])

  if (row == null || token == null) return <></>

  const copy = PLATFORM_TOKENS_COPY.sendModal
  const name = tokenDisplayName(token)
  const recipientErr = resolveError ?? validation.recipientError
  const feeReserveDash = `${creditsToDash(TOKEN_TRANSFER_FEE_RESERVE_CREDITS)} ${DASH_UNIT}`

  const run = async (password: string): Promise<TransferPlatformTokenResult> => {
    if (validation.amountUnits == null) {
      throw new Error('Enter a valid amount')
    }
    const result = await API.transferPlatformToken(
      walletId,
      {
        fromIdentityId: identityId,
        tokenId: token.tokenId,
        recipientIdentityId: effectiveRecipient,
        amount: validation.amountUnits,
        publicNote: token.keepsTransferHistory && publicNote.trim().length > 0
          ? publicNote.trim()
          : null,
      },
      password,
    )
    void refreshPlatformTokenBalances(walletId, identityId)
    void refreshPlatformTokenBalances(walletId, null)
    void refreshTokenTransferHistory(walletId, identityId, token.tokenId)
    onSent()
    return result
  }

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3.5'}>
      <div className={`flex flex-col gap-2 ${SURFACE_SECTION}`}>
        <div className={'flex items-start justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
            {copy.tokenId}
          </Text>
          <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
            {token.tokenId}
          </HighlightedIdentifier>
        </div>
        <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
        <div className={'flex items-center justify-between gap-4'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {copy.availableBalance}
          </Text>
          <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Token balance hidden'}>
            <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {`${formatTokenUnits(available, decimals)} ${name}`}
            </Text>
          </SensitiveValue>
        </div>
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <label htmlFor={recipientInputId}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {copy.recipientLabel}
          </Text>
        </label>
        <input
          id={recipientInputId}
          type={'text'}
          value={recipientInput}
          onChange={e => setRecipientInput(e.target.value)}
          placeholder={copy.recipientPlaceholder}
          spellCheck={false}
          autoComplete={'off'}
          className={`${FIELD_COMPACT} font-mono text-xs dash-text-default outline-none placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 ${recipientErr != null ? FIELD_INVALID : ''}`}
        />
        {resolving && (
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            Looking up username…
          </Text>
        )}
        {resolvedRecipient != null && !isValidBase58Id(recipientInput.trim()) && (
          <HighlightedIdentifier className={'font-mono! text-[11px]! break-all opacity-75'}>
            {resolvedRecipient}
          </HighlightedIdentifier>
        )}
        {recipientErr != null && !resolving && (
          <Text size={12} weight={'medium'} className={'text-dash-red'}>
            {recipientErr}
          </Text>
        )}
        {acceptedContacts.length > 0 && (
          <div className={'mt-1 flex flex-wrap gap-1.5'}>
            {acceptedContacts.slice(0, 5).map(contact => {
              const label = contact.usernames[0] ?? contact.contactId
              return (
                <button
                  key={contact.contactId}
                  type={'button'}
                  onClick={() => {
                    setRecipientInput(contact.contactId)
                    setResolvedRecipient(contact.contactId)
                    setResolveError(null)
                  }}
                  className={CHIP_ACTION}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className={'flex flex-col gap-1.5'}>
        <div className={'flex items-center justify-between gap-2'}>
          <label htmlFor={amountInputId}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.amountLabel}
            </Text>
          </label>
          <button
            type={'button'}
            disabled={available <= 0n}
            onClick={() => setAmountText(formatTokenUnitsPlain(available, decimals))}
            className={`${CHIP_ACTION} disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {copy.maxButton}
          </button>
        </div>
        <div className={`flex items-center justify-between gap-3 ${FIELD_COMPACT} ${validation.amountError != null ? FIELD_INVALID : ''}`}>
          <input
            id={amountInputId}
            type={'text'}
            inputMode={'decimal'}
            value={amountText}
            onChange={e => setAmountText(e.target.value)}
            placeholder={copy.amountPlaceholder}
            autoComplete={'off'}
            className={'h-full w-full min-w-0 bg-transparent text-sm font-medium outline-none dash-text-default tabular-nums placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40'}
          />
          <Text size={12} weight={'bold'} color={'brand'} opacity={60} className={'shrink-0'}>
            {name}
          </Text>
        </div>
        {validation.amountError != null && (
          <Text size={12} weight={'medium'} className={'text-dash-red'}>
            {validation.amountError}
          </Text>
        )}
      </div>

      {token.keepsTransferHistory && (
        <div className={'flex flex-col gap-1.5'}>
          <label htmlFor={noteInputId}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.noteLabel}
            </Text>
          </label>
          <input
            id={noteInputId}
            type={'text'}
            value={publicNote}
            onChange={e => setPublicNote(e.target.value)}
            placeholder={copy.notePlaceholder}
            className={`${FIELD_COMPACT} text-xs dash-text-default outline-none placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40 ${validation.noteError != null ? FIELD_INVALID : ''}`}
          />
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {copy.notePublicHint}
          </Text>
          {validation.noteError != null && (
            <Text size={12} weight={'medium'} className={'text-dash-red'}>
              {validation.noteError}
            </Text>
          )}
        </div>
      )}

      <div className={'flex items-center justify-between px-0.5'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
          {copy.feeLabel}
        </Text>
        <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
          {feeReserveDash}
        </Text>
      </div>
    </div>
  )

  return (
    <SignedActionModal<TransferPlatformTokenResult>
      open={open}
      onClose={onClose}
      size={ModalSize.Lg}
      title={`${copy.title} · ${name}`}
      edit={{
        content: editContent,
        continueLabel: copy.reviewButton,
        canContinue: validation.canContinue && !resolving && resolveError == null,
      }}
      summary={(
        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.summaryToken}
            </Text>
            <Text size={14} weight={'bold'} color={'brand'}>
              {name}
            </Text>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
          <div className={'flex items-start justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {copy.summaryFrom}
            </Text>
            <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
              {identityId}
            </HighlightedIdentifier>
          </div>
          <div className={'flex items-start justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {copy.summaryTo}
            </Text>
            <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
              {effectiveRecipient}
            </HighlightedIdentifier>
          </div>
          <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.summaryAmount}
            </Text>
            <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
              {validation.amountUnits != null
                ? `${formatTokenUnits(validation.amountUnits, decimals)} ${name}`
                : '—'}
            </Text>
          </div>
          {publicNote.trim().length > 0 && token.keepsTransferHistory && (
            <div className={'flex items-start justify-between gap-4'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                {copy.summaryNote}
              </Text>
              <Text size={12} weight={'medium'} color={'brand'} className={'text-right break-words'}>
                {publicNote.trim()}
              </Text>
            </div>
          )}
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.summaryFee}
            </Text>
            <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
              {feeReserveDash}
            </Text>
          </div>
        </div>
      )}
      confirmLabel={copy.confirmButton}
      confirmDisabled={!validation.canContinue}
      inlineErrors
      pendingLabel={copy.pendingLabel}
      run={run}
      renderDone={result => ({
        headline: copy.doneHeadline,
        details: [
          {
            label: copy.summaryAmount,
            value: `${formatTokenUnits(result.amount, decimals)} ${name}`,
          },
          {
            label: copy.summaryTo,
            value: (
              <HighlightedIdentifier className={'min-w-0 font-mono! text-xs! break-all'}>
                {result.recipientIdentityId}
              </HighlightedIdentifier>
            ),
          },
        ],
        hash: {
          value: result.stHash,
          label: copy.stHashLabel,
          explorerUrl: network == null ? null : platformTransactionUrl(result.stHash, network),
        },
      })}
    />
  )
}
