import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MarketplaceTradeResultDto } from '@renderer/api/types'
import { CheckIcon, InfoCircleIcon, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import Alert from '@renderer/components/ui/Alert'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  MARKETPLACE_COPY,
  MARKETPLACE_FEE_RESERVE_CREDITS,
  MARKETPLACE_ROW_BUTTON_CLASS,
  MARKETPLACE_TILE_CLASS,
} from '@renderer/constants/dashPayMarketplace'
import { DPNS_NAME_SUFFIX } from '@renderer/constants/dpns'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useAuth } from '@renderer/contexts/AuthContext'
import { refreshDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { useFiat } from '@renderer/hooks/useFiat'
import { refreshIdentities } from '@renderer/hooks/useIdentities'
import type { MarketplaceOwnedCandidate, SellUsernameModalProps } from '@renderer/types/DashPayMarketplace'
import { creditsToDash, creditsToDuffs } from '@renderer/utils/balance'
import { parseMarketplaceDashPrice } from '@renderer/utils/dashPayMarketplace'
import { platformTransactionUrl } from '@renderer/utils/explorer'
import { identityLabel } from '@renderer/utils/identifierFormat'

export default function SellUsernameModal({
  open,
  onClose,
  walletId,
  identities,
  activeIdentity,
  ownedNames,
  preselected = null,
  onUpdated,
}: SellUsernameModalProps): React.JSX.Element | null {
  const { status } = useAuth()
  const network = status?.network ?? null
  const fiat = useFiat()
  const [selected, setSelected] = useState<MarketplaceOwnedCandidate | null>(preselected)
  const [priceText, setPriceText] = useState('')
  const [delisting, setDelisting] = useState(false)
  const [seenOpen, setSeenOpen] = useState(false)

  if (open !== seenOpen) {
    setSeenOpen(open)
    if (open) {
      const initial = preselected ?? (ownedNames.length === 1 ? ownedNames[0] : null)
      setSelected(initial)
      setPriceText(initial?.priceCredits != null ? creditsToDash(initial.priceCredits) : '')
      setDelisting(false)
    }
  }

  const parsed = useMemo(() => parseMarketplaceDashPrice(priceText), [priceText])
  const ownerIdentity = useMemo(
    () => identities.find(entry => entry.identifier === selected?.ownerId) ?? activeIdentity,
    [identities, selected, activeIdentity],
  )

  if (!open) return null

  if (selected == null) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={MARKETPLACE_COPY.sellTitle}
        size={ModalSize.Md}
      >
        <div className={'mt-4 flex flex-col gap-2.5'}>
          {ownedNames.length === 0 ? (
            <div className={`${SURFACE_SECTION} text-center`}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {MARKETPLACE_COPY.noOwnedUsernames}
              </Text>
            </div>
          ) : (
            ownedNames.map(candidate => (
              <button
                key={candidate.documentId}
                type={'button'}
                className={MARKETPLACE_ROW_BUTTON_CLASS}
                onClick={() => {
                  setSelected(candidate)
                  setPriceText(candidate.priceCredits != null ? creditsToDash(candidate.priceCredits) : '')
                  setDelisting(false)
                }}
              >
                <span aria-hidden={'true'} className={MARKETPLACE_TILE_CLASS}>
                  <Text reset size={14} weight={'bold'} className={'uppercase text-inherit!'}>
                    {candidate.label.charAt(0)}
                  </Text>
                </span>
                <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                  <Text reset size={14} weight={'medium'} color={'brand'} className={'truncate'}>
                    {candidate.label}<span className={'opacity-50'}>{DPNS_NAME_SUFFIX}</span>
                  </Text>
                  <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
                    {candidate.priceCredits != null
                      ? `${creditsToDash(candidate.priceCredits)} ${DASH_UNIT}`
                      : MARKETPLACE_COPY.notListed}
                  </Text>
                </div>
                <span className={'flex size-5 shrink-0 items-center justify-center rounded-full border border-dash-primary-dark-blue/20 dark:border-white/25'}>
                  <CheckIcon size={10} color={'transparent'} />
                </span>
              </button>
            ))
          )}
        </div>
        <ModalActions primary={{ label: MARKETPLACE_COPY.close, onClick: onClose }} />
      </Modal>
    )
  }

  const isListed = selected.priceCredits != null
  const isDelistMode = delisting && isListed
  const title = isDelistMode
    ? MARKETPLACE_COPY.removeFromSale
    : isListed
      ? MARKETPLACE_COPY.updatePrice
      : MARKETPLACE_COPY.listForSale

  const editContent = (
    <div className={'mt-4 flex flex-col gap-3'}>
      <div className={`flex items-center gap-3 ${SURFACE_SECTION}`}>
        <span aria-hidden={'true'} className={MARKETPLACE_TILE_CLASS}>
          <Text reset size={14} weight={'bold'} className={'uppercase text-inherit!'}>
            {selected.label.charAt(0)}
          </Text>
        </span>
        <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
          <Text reset size={14} weight={'medium'} color={'brand'} className={'truncate'}>
            {selected.label}<span className={'opacity-50'}>{DPNS_NAME_SUFFIX}</span>
          </Text>
          {ownerIdentity != null && (
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'truncate'}>
              {identityLabel(ownerIdentity)}
            </Text>
          )}
        </div>
      </div>

      {isDelistMode ? (
        <Alert
          tone={AlertTone.Warning}
          icon={<InfoCircleIcon size={16} color={'currentColor'} />}
          title={MARKETPLACE_COPY.delistWarningTitle}
          description={MARKETPLACE_COPY.delistWarningBody}
        />
      ) : (
        <div className={'flex flex-col gap-1.5'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {MARKETPLACE_COPY.priceFieldLabel}
          </Text>
          <Input
            type={'text'}
            inputMode={'decimal'}
            colorScheme={'primary'}
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            placeholder={MARKETPLACE_COPY.pricePlaceholder}
            aria-label={MARKETPLACE_COPY.priceFieldLabel}
            className={'h-12 rounded-2xl bg-transparent! dash-text-default placeholder:text-dash-primary-dark-blue/40 dark:placeholder:text-white/40'}
          />
          <div className={'flex items-center justify-between gap-2 px-1'}>
            {parsed.error != null && priceText.trim() !== '' ? (
              <Text size={10} weight={'medium'} color={'red'}>{parsed.error}</Text>
            ) : (
              <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                {parsed.credits != null && fiat.rateReady
                  ? fiat.format(creditsToDuffs(parsed.credits))
                  : `${creditsToDash(MARKETPLACE_FEE_RESERVE_CREDITS)} ${DASH_UNIT} ${MARKETPLACE_COPY.feeReserve.toLowerCase()}`}
              </Text>
            )}
            {isListed && (
              <button
                type={'button'}
                onClick={() => setDelisting(true)}
                className={'text-xs font-medium text-dash-red cursor-pointer hover:underline'}
              >
                {MARKETPLACE_COPY.removeFromSale}
              </button>
            )}
          </div>
        </div>
      )}

      {isDelistMode && (
        <button
          type={'button'}
          onClick={() => setDelisting(false)}
          className={'self-start text-xs font-medium dash-text-primary cursor-pointer hover:underline'}
        >
          {MARKETPLACE_COPY.updatePrice}
        </button>
      )}
    </div>
  )

  const summary = (
    <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.sellTitle}</Text>
        <Text size={12} weight={'bold'} color={'brand'}>{selected.fullName}</Text>
      </div>
      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.price}</Text>
        <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
          {isDelistMode
            ? MARKETPLACE_COPY.notListed
            : parsed.credits != null
              ? `${creditsToDash(parsed.credits)} ${DASH_UNIT}`
              : '—'}
        </Text>
      </div>
      <div className={'flex items-center justify-between gap-4'}>
        <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.feeReserve}</Text>
        <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
          {`${creditsToDash(MARKETPLACE_FEE_RESERVE_CREDITS)} ${DASH_UNIT}`}
        </Text>
      </div>
    </div>
  )

  const run = async (password: string): Promise<MarketplaceTradeResultDto> => {
    const nextPrice = isDelistMode ? null : parsed.credits
    const result = await API.setUsernamePrice(walletId, selected.ownerId, selected.documentId, nextPrice, password)
    void refreshDashPayUsernames(walletId)
    void refreshIdentities(walletId)
    return result
  }

  return (
    <SignedActionModal<MarketplaceTradeResultDto>
      open={open}
      onClose={onClose}
      title={title}
      edit={{
        content: editContent,
        continueLabel: isDelistMode ? MARKETPLACE_COPY.confirmDelist : MARKETPLACE_COPY.review,
        canContinue: isDelistMode || parsed.credits != null,
      }}
      summary={summary}
      confirmLabel={isDelistMode ? MARKETPLACE_COPY.confirmDelist : isListed ? MARKETPLACE_COPY.confirmUpdate : MARKETPLACE_COPY.confirmList}
      confirmDisabled={!isDelistMode && parsed.credits == null}
      pendingLabel={MARKETPLACE_COPY.listingPending}
      run={run}
      onDone={(result) => onUpdated(result.name)}
      renderDone={(result) => ({
        headline: isDelistMode ? MARKETPLACE_COPY.delistDone : MARKETPLACE_COPY.listDone,
        note: result.name.priceCredits != null
          ? `${result.name.fullName} · ${creditsToDash(result.name.priceCredits)} ${DASH_UNIT}`
          : result.name.fullName,
        hash: {
          value: result.stHash,
          label: MARKETPLACE_COPY.hashLabel,
          explorerUrl: network ? platformTransactionUrl(result.stHash, network) : null,
        },
      })}
    />
  )
}
