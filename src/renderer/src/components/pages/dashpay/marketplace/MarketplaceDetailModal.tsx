import { useMemo, useState } from 'react'
import { API } from '@renderer/api'
import type { MarketplaceHistoryEventDto, MarketplaceTradeResultDto } from '@renderer/api/types'
import {
  ArrowIcon,
  Button,
  CalendarIcon,
  CreditsIcon,
  DocumentIcon,
  HighlightedIdentifier,
  IdenticonIcon,
  InfoCircleIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import SignedActionModal from '@renderer/components/modal/SignedActionModal'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import RetryButton from '@renderer/components/ui/RetryButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { DASH_UNIT } from '@renderer/constants/balance'
import { MARKETPLACE_COPY, MARKETPLACE_FEE_RESERVE_CREDITS, MARKETPLACE_TILE_CLASS } from '@renderer/constants/dashPayMarketplace'
import { DPNS_NAME_SUFFIX } from '@renderer/constants/dpns'
import { HIGHLIGHTED_IDENTIFIER_CLASS } from '@renderer/constants/identifier'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { refreshDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { useFiat } from '@renderer/hooks/useFiat'
import { refreshIdentities } from '@renderer/hooks/useIdentities'
import { useUsernameMarketplaceDetail } from '@renderer/hooks/useUsernameMarketplace'
import type { MarketplaceDetailModalProps } from '@renderer/types/DashPayMarketplace'
import { creditsToDash, creditsToDuffs } from '@renderer/utils/balance'
import { marketplaceHistoryLabel, marketplacePurchaseTotal } from '@renderer/utils/dashPayMarketplace'
import { formatTimestamp } from '@renderer/utils/date'
import { platformTransactionUrl } from '@renderer/utils/explorer'
import { identityLabel } from '@renderer/utils/identifierFormat'
import SellUsernameModal from './SellUsernameModal'
import TransferUsernameModal from './TransferUsernameModal'

function HistoryItem({ event }: { event: MarketplaceHistoryEventDto }): React.JSX.Element {
  const fiat = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible

  return (
    <li className={'flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0'}>
      <div className={'flex items-center justify-between gap-3'}>
        <div className={'flex items-center gap-2'}>
          <span className={'flex size-7 shrink-0 items-center justify-center rounded-lg dash-block-accent-5 dash-text-primary'}>
            <ArrowIcon size={12} color={'currentColor'} />
          </span>
          <div className={'flex flex-col'}>
            <Text reset size={12} weight={'medium'} color={'brand'}>
              {marketplaceHistoryLabel(event)}
            </Text>
            <Text reset size={10} weight={'medium'} color={'brand'} opacity={50}>
              {formatTimestamp(new Date(event.atMs))}
            </Text>
          </div>
        </div>
        {event.priceCredits != null && (
          <div className={'flex flex-col items-end'}>
            <SensitiveValue hidden={hidden} size={'subtext'}>
              <Text reset size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                {`${creditsToDash(event.priceCredits)} ${DASH_UNIT}`}
              </Text>
            </SensitiveValue>
            {fiat.rateReady && (
              <SensitiveValue hidden={hidden} size={'subtext'}>
                <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                  {fiat.format(creditsToDuffs(event.priceCredits))}
                </Text>
              </SensitiveValue>
            )}
          </div>
        )}
      </div>
      {(event.from != null || event.to != null || event.seller != null || event.buyer != null) && (
        <div className={'ml-9 flex flex-col gap-1'}>
          {event.seller != null && (
            <div className={'flex items-start gap-2'}>
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{MARKETPLACE_COPY.seller}</Text>
              <HighlightedIdentifier className={`min-w-0 text-[10px]! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>{event.seller}</HighlightedIdentifier>
            </div>
          )}
          {event.buyer != null && (
            <div className={'flex items-start gap-2'}>
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{MARKETPLACE_COPY.buyer}</Text>
              <HighlightedIdentifier className={`min-w-0 text-[10px]! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>{event.buyer}</HighlightedIdentifier>
            </div>
          )}
          {event.from != null && (
            <div className={'flex items-start gap-2'}>
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{MARKETPLACE_COPY.from}</Text>
              <HighlightedIdentifier className={`min-w-0 text-[10px]! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>{event.from}</HighlightedIdentifier>
            </div>
          )}
          {event.to != null && (
            <div className={'flex items-start gap-2'}>
              <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>{MARKETPLACE_COPY.to}</Text>
              <HighlightedIdentifier className={`min-w-0 text-[10px]! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>{event.to}</HighlightedIdentifier>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export default function MarketplaceDetailModal({
  open,
  onClose,
  walletId,
  item,
  activeIdentity,
  identities,
  onUpdated,
}: MarketplaceDetailModalProps): React.JSX.Element | null {
  const { status } = useAuth()
  const network = status?.network ?? null
  const fiat = useFiat()
  const { isBalanceVisible } = useBalanceVisibility()
  const hidden = !isBalanceVisible
  const [buyOpen, setBuyOpen] = useState(false)
  const [sellOpen, setSellOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)

  const { detail, loading, err, retry } = useUsernameMarketplaceDetail(
    walletId,
    item?.normalizedLabel ?? null,
    open,
  )

  const current = detail?.name ?? item
  const ownerIdentity = useMemo(
    () => current == null ? null : identities.find(entry => entry.identifier === current.ownerId) ?? null,
    [identities, current],
  )
  const isOwner = ownerIdentity != null

  if (!open || current == null) return null

  const history = detail?.history ?? []
  const buyerIdentity = !isOwner ? activeIdentity : null
  const purchaseTotal = current.priceCredits != null ? marketplacePurchaseTotal(current.priceCredits) : null
  const canAfford = buyerIdentity != null && purchaseTotal != null && buyerIdentity.balance.amount >= purchaseTotal

  const handleUpdated = (updated: MarketplaceTradeResultDto['name']): void => {
    onUpdated(updated)
    void retry()
  }

  return (
    <>
      <Modal
        open={open && !buyOpen && !sellOpen && !transferOpen}
        onClose={onClose}
        title={current.fullName}
        size={ModalSize.Lg}
      >
        <div className={'mt-4 flex flex-col gap-3'}>
          <div className={`flex items-center justify-between gap-3 ${SURFACE_SECTION}`}>
            <div className={'flex min-w-0 items-center gap-3'}>
              <span aria-hidden={'true'} className={MARKETPLACE_TILE_CLASS}>
                <Text reset size={16} weight={'bold'} className={'uppercase text-inherit!'}>
                  {current.label.charAt(0)}
                </Text>
              </span>
              <div className={'flex min-w-0 flex-col gap-0.5'}>
                <Text reset size={16} weight={'bold'} color={'brand'} className={'truncate'}>
                  {current.label}<span className={'opacity-50'}>{DPNS_NAME_SUFFIX}</span>
                </Text>
                <div className={'flex items-center gap-1.5'}>
                  {isOwner && <CustomBadge text={MARKETPLACE_COPY.yours} />}
                  <CustomBadge
                    variant={current.priceCredits != null ? 'accent' : 'muted'}
                    text={current.priceCredits != null ? MARKETPLACE_COPY.forSale : MARKETPLACE_COPY.notListed}
                  />
                </div>
              </div>
            </div>
            {current.priceCredits != null && (
              <div className={'flex shrink-0 flex-col items-end'}>
                <SensitiveValue hidden={hidden} size={'compact'}>
                  <Text reset size={16} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                    {`${creditsToDash(current.priceCredits)} ${DASH_UNIT}`}
                  </Text>
                </SensitiveValue>
                {fiat.rateReady && (
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    <Text reset size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                      {fiat.format(creditsToDuffs(current.priceCredits))}
                    </Text>
                  </SensitiveValue>
                )}
              </div>
            )}
          </div>

          <div className={`flex flex-col gap-3 ${SURFACE_SECTION}`}>
            <div className={'flex items-start justify-between gap-4'}>
              <span className={'flex shrink-0 items-center gap-1.5 opacity-50'}>
                <DocumentIcon size={12} color={'currentColor'} />
                <Text reset size={12} weight={'medium'} color={'brand'}>{MARKETPLACE_COPY.documentId}</Text>
              </span>
              <span className={'flex min-w-0 items-start gap-2'}>
                <HighlightedIdentifier className={`min-w-0 text-right text-xs! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>
                  {current.documentId}
                </HighlightedIdentifier>
                <CopyButton text={current.documentId} className={'shrink-0'} />
              </span>
            </div>

            <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />

            <div className={'flex items-start justify-between gap-4'}>
              <span className={'flex shrink-0 items-center gap-1.5 opacity-50'}>
                <IdenticonIcon size={12} color={'currentColor'} />
                <Text reset size={12} weight={'medium'} color={'brand'}>{MARKETPLACE_COPY.ownerId}</Text>
              </span>
              <span className={'flex min-w-0 items-start gap-2'}>
                <HighlightedIdentifier className={`min-w-0 text-right text-xs! font-medium! ${HIGHLIGHTED_IDENTIFIER_CLASS}`}>
                  {current.ownerId}
                </HighlightedIdentifier>
                <CopyButton text={current.ownerId} className={'shrink-0'} />
              </span>
            </div>

            {current.createdAtMs != null && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
                <div className={'flex items-center justify-between gap-4'}>
                  <span className={'flex shrink-0 items-center gap-1.5 opacity-50'}>
                    <CalendarIcon size={12} color={'currentColor'} />
                    <Text reset size={12} weight={'medium'} color={'brand'}>{MARKETPLACE_COPY.registered}</Text>
                  </span>
                  <Text reset size={12} weight={'medium'} color={'brand'}>
                    {formatTimestamp(new Date(current.createdAtMs))}
                  </Text>
                </div>
              </>
            )}

            {current.priceCredits != null && (
              <>
                <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
                <div className={'flex items-center justify-between gap-4'}>
                  <span className={'flex shrink-0 items-center gap-1.5 opacity-50'}>
                    <CreditsIcon size={12} color={'currentColor'} />
                    <Text reset size={12} weight={'medium'} color={'brand'}>{MARKETPLACE_COPY.price}</Text>
                  </span>
                  <SensitiveValue hidden={hidden} size={'subtext'}>
                    <Text reset size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                      {`${creditsToDash(current.priceCredits)} ${DASH_UNIT}`}
                    </Text>
                  </SensitiveValue>
                </div>
              </>
            )}
          </div>

          {isOwner ? (
            <div className={'flex flex-wrap items-center gap-2.5'}>
              <Button
                type={'button'}
                colorScheme={'primary'}
                className={'flex-1'}
                onClick={() => setSellOpen(true)}
              >
                {current.priceCredits != null ? MARKETPLACE_COPY.updatePrice : MARKETPLACE_COPY.listForSale}
              </Button>
              <Button
                type={'button'}
                colorScheme={'lightBlue-mint'}
                className={'flex-1'}
                onClick={() => setTransferOpen(true)}
              >
                {MARKETPLACE_COPY.transfer}
              </Button>
            </div>
          ) : current.priceCredits != null ? (
            buyerIdentity == null ? (
              <Alert
                tone={AlertTone.Info}
                icon={<InfoCircleIcon size={16} color={'currentColor'} />}
                title={MARKETPLACE_COPY.noIdentityToBuy}
              />
            ) : (
              <Button
                type={'button'}
                colorScheme={'primary'}
                className={'w-full'}
                onClick={() => setBuyOpen(true)}
              >
                {`${MARKETPLACE_COPY.buy} · ${creditsToDash(current.priceCredits)} ${DASH_UNIT}`}
              </Button>
            )
          ) : null}

          <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
              {MARKETPLACE_COPY.history}
            </Text>
            {loading ? (
              <ListSkeleton rows={2} rowClassName={'h-10 rounded-xl'} />
            ) : err != null ? (
              <div className={'flex items-center justify-between gap-3'}>
                <Text reset size={12} weight={'medium'} color={'red'}>{MARKETPLACE_COPY.detailLoadFailed}</Text>
                <RetryButton onRetry={() => void retry()} />
              </div>
            ) : history.length === 0 ? (
              <Text reset size={12} weight={'medium'} color={'brand'} opacity={50}>
                {MARKETPLACE_COPY.noHistory}
              </Text>
            ) : (
              <ul className={'flex flex-col divide-y divide-dash-primary-dark-blue/8 dark:divide-white/8'}>
                {history.map((event, idx) => (
                  <HistoryItem key={`${event.kind}-${event.atMs}-${idx}`} event={event} />
                ))}
              </ul>
            )}
          </div>
        </div>

        <ModalActions primary={{ label: MARKETPLACE_COPY.close, onClick: onClose }} />
      </Modal>

      {isOwner && ownerIdentity != null && (
        <>
          <SellUsernameModal
            open={sellOpen}
            onClose={() => setSellOpen(false)}
            walletId={walletId}
            identities={identities}
            activeIdentity={ownerIdentity}
            ownedNames={[{
              documentId: current.documentId,
              label: current.label,
              normalizedLabel: current.normalizedLabel,
              fullName: current.fullName,
              ownerId: current.ownerId,
              priceCredits: current.priceCredits,
            }]}
            preselected={{
              documentId: current.documentId,
              label: current.label,
              normalizedLabel: current.normalizedLabel,
              fullName: current.fullName,
              ownerId: current.ownerId,
              priceCredits: current.priceCredits,
            }}
            onUpdated={handleUpdated}
          />
          <TransferUsernameModal
            open={transferOpen}
            onClose={() => setTransferOpen(false)}
            walletId={walletId}
            ownerIdentity={ownerIdentity}
            identities={identities}
            documentId={current.documentId}
            fullName={current.fullName}
            onUpdated={handleUpdated}
          />
        </>
      )}

      {!isOwner && buyerIdentity != null && current.priceCredits != null && purchaseTotal != null && (
        <SignedActionModal<MarketplaceTradeResultDto>
          open={buyOpen}
          onClose={() => setBuyOpen(false)}
          title={MARKETPLACE_COPY.buyTitle}
          description={current.fullName}
          summary={
            <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.actingAs}</Text>
                <Text size={12} weight={'medium'} color={'brand'}>{identityLabel(buyerIdentity)}</Text>
              </div>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.price}</Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {`${creditsToDash(current.priceCredits)} ${DASH_UNIT}`}
                </Text>
              </div>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.feeReserve}</Text>
                <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                  {`${creditsToDash(MARKETPLACE_FEE_RESERVE_CREDITS)} ${DASH_UNIT}`}
                </Text>
              </div>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/8'} />
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.totalRequired}</Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {`${creditsToDash(purchaseTotal)} ${DASH_UNIT}`}
                </Text>
              </div>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{MARKETPLACE_COPY.balance}</Text>
                <Text size={12} weight={'medium'} color={'brand'} className={'tabular-nums'}>
                  {`${creditsToDash(buyerIdentity.balance.amount)} ${DASH_UNIT}`}
                </Text>
              </div>
            </div>
          }
          shortfall={!canAfford ? (
            <Alert
              tone={AlertTone.Warning}
              icon={<InfoCircleIcon size={16} color={'currentColor'} />}
              title={MARKETPLACE_COPY.insufficientCredits}
            />
          ) : undefined}
          confirmLabel={MARKETPLACE_COPY.confirmBuy}
          confirmDisabled={!canAfford}
          pendingLabel={MARKETPLACE_COPY.buyingPending}
          run={async (password) => {
            const result = await API.purchaseUsername(
              walletId,
              buyerIdentity.identifier,
              current.documentId,
              current.priceCredits!,
              password,
            )
            void refreshDashPayUsernames(walletId)
            void refreshIdentities(walletId)
            return result
          }}
          onDone={(result) => handleUpdated(result.name)}
          renderDone={(result) => ({
            headline: MARKETPLACE_COPY.buyDone,
            note: result.name.fullName,
            hash: {
              value: result.stHash,
              label: MARKETPLACE_COPY.hashLabel,
              explorerUrl: network ? platformTransactionUrl(result.stHash, network) : null,
            },
          })}
        />
      )}
    </>
  )
}
