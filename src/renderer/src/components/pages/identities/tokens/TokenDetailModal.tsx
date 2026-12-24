import { useState } from 'react'
import { API } from '@renderer/api'
import {
  ArrowIcon,
  Button,
  DeleteIcon,
  HighlightedIdentifier,
  SendIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import RetryButton from '@renderer/components/ui/RetryButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { PLATFORM_TOKENS_COPY } from '@renderer/constants/platformTokens'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { ModalSize } from '@renderer/enums/ModalSize'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { refreshTokenTransferHistory, useTokenTransferHistory } from '@renderer/hooks/usePlatformTokens'
import type { TokenDetailModalProps } from '@renderer/types/PlatformTokens'
import { formatTokenUnits, tokenBalanceDisplay, tokenRowName } from '@renderer/utils/platformTokens'

function formatTimestamp(ms: number | null): string {
  if (ms == null) return PLATFORM_TOKENS_COPY.detailModal.noDate
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function TokenDetailModal({
  open,
  walletId,
  identityId,
  row,
  onClose,
  onSend,
  onRemoved,
}: TokenDetailModalProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const shouldLoadHistory = open && identityId != null && row?.token != null
  const { history, loading: historyLoading, err: historyErr } = useTokenTransferHistory(
    shouldLoadHistory ? walletId : undefined,
    shouldLoadHistory ? identityId : null,
    shouldLoadHistory ? row.tokenId : null,
  )

  if (row == null) return <></>

  const token = row.token
  const copy = PLATFORM_TOKENS_COPY.detailModal
  const name = tokenRowName(row)
  const canSend = identityId != null && token != null && token.transferable && (row.balance ?? 0n) > 0n
  const canRemove = row.source === 'added'

  const handleRemove = async (): Promise<void> => {
    if (!canRemove || removing) return
    setRemoving(true)
    setRemoveError(null)
    try {
      await API.removeWatchedToken(walletId, row.tokenId)
      onRemoved(row.tokenId)
      onClose()
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : PLATFORM_TOKENS_COPY.removeFailed)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size={ModalSize.Lg}
      title={name}
      dismissible={!removing}
    >
      <div className={'mt-4 flex flex-col gap-4'}>
        <div className={`flex flex-col gap-2.5 ${SURFACE_SECTION}`}>
          {identityId != null && (
            <>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {copy.balance}
                </Text>
                <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Token balance hidden'}>
                  <Text size={16} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                    {tokenBalanceDisplay(row, true)}
                  </Text>
                </SensitiveValue>
              </div>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
            </>
          )}
          <div className={'flex items-start justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
              {copy.tokenId}
            </Text>
            <div className={'flex min-w-0 items-center gap-1'}>
              <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
                {row.tokenId}
              </HighlightedIdentifier>
              <CopyButton text={row.tokenId} className={'shrink-0'} />
            </div>
          </div>
          {token != null && (
            <>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
              <div className={'flex items-start justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                  {copy.contractId}
                </Text>
                <div className={'flex min-w-0 items-center gap-1'}>
                  <HighlightedIdentifier className={'min-w-0 text-right font-mono! text-xs! break-all'}>
                    {token.contractId}
                  </HighlightedIdentifier>
                  <CopyButton text={token.contractId} className={'shrink-0'} />
                </div>
              </div>
              <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {copy.totalSupply}
                </Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {token.totalSupply != null ? formatTokenUnits(token.totalSupply, token.decimals) : '—'}
                </Text>
              </div>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {copy.position}
                </Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {token.position}
                </Text>
              </div>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {copy.decimals}
                </Text>
                <Text size={12} weight={'bold'} color={'brand'} className={'tabular-nums'}>
                  {token.decimals}
                </Text>
              </div>
              <div className={'flex items-center justify-between gap-4'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {copy.transferability}
                </Text>
                <CustomBadge
                  variant={token.transferable ? 'accent' : 'muted'}
                  size={'xs'}
                  text={token.transferable
                    ? PLATFORM_TOKENS_COPY.transferable
                    : PLATFORM_TOKENS_COPY.nonTransferable}
                />
              </div>
            </>
          )}
          <div className={'flex items-center justify-between gap-4'}>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.source}
            </Text>
            <CustomBadge
              variant={'muted'}
              size={'xs'}
              text={row.source === 'default'
                ? PLATFORM_TOKENS_COPY.defaultSource
                : PLATFORM_TOKENS_COPY.addedSource}
            />
          </div>
        </div>

        <div className={'flex flex-col gap-2'}>
          <Text size={14} weight={'bold'} color={'brand'}>
            {copy.historyTitle}
          </Text>
          {identityId == null ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.selectIdentityHint}
            </Text>
          ) : token == null ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {row.unreadable === 'unverified'
                ? PLATFORM_TOKENS_COPY.unreadableUnverified
                : PLATFORM_TOKENS_COPY.unreadableNotFound}
            </Text>
          ) : historyLoading ? (
            <ListSkeleton rows={2} rowClassName={'h-14 rounded-2xl'} />
          ) : historyErr != null ? (
            <div className={'flex items-center justify-between gap-3'}>
              <Text size={12} weight={'medium'} className={'text-dash-red'}>
                {copy.historyError}
              </Text>
              <RetryButton
                onRetry={() => { void refreshTokenTransferHistory(walletId, identityId, row.tokenId) }}
              />
            </div>
          ) : history != null && !history.kept ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.historyNotKept}
            </Text>
          ) : history == null || history.transfers.length === 0 ? (
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              {copy.historyEmpty}
            </Text>
          ) : (
            <div className={'flex max-h-60 flex-col gap-2 overflow-y-auto pr-1'}>
              {history.transfers.map(tx => {
                const isSent = tx.direction === 'sent'
                return (
                  <div key={tx.id} className={`flex flex-col gap-1.5 ${SURFACE_ROW}`}>
                    <div className={'flex items-center justify-between gap-3'}>
                      <div className={'flex min-w-0 items-center gap-2'}>
                        <span
                          className={
                            isSent
                              ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-dash-red/12 text-dash-red'
                              : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-dash-green/12 text-dash-green'
                          }
                        >
                          <ArrowIcon size={12} color={'currentColor'} className={isSent ? '-rotate-45' : 'rotate-135'} />
                        </span>
                        <div className={'flex flex-col'}>
                          <Text size={12} weight={'bold'} color={'brand'}>
                            {isSent ? copy.sent : copy.received}
                          </Text>
                          <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
                            {formatTimestamp(tx.createdAtMs)}
                          </Text>
                        </div>
                      </div>
                      <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Amount hidden'}>
                        <Text
                          size={14}
                          weight={'extrabold'}
                          className={`tabular-nums ${isSent ? 'text-dash-red' : 'text-dash-green'}`}
                        >
                          {`${isSent ? '−' : '+'}${formatTokenUnits(tx.amount, token.decimals)}`}
                        </Text>
                      </SensitiveValue>
                    </div>
                    <div className={'flex min-w-0 items-center gap-1 pl-9'}>
                      <HighlightedIdentifier className={'min-w-0 font-mono! text-[11px]! break-all opacity-75'}>
                        {tx.counterparty}
                      </HighlightedIdentifier>
                      <CopyButton text={tx.counterparty} className={'shrink-0'} />
                    </div>
                    {tx.publicNote != null && (
                      <Text size={12} weight={'medium'} color={'brand'} opacity={60} className={'pl-9 break-words'}>
                        {tx.publicNote}
                      </Text>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {removeError != null && (
          <Text size={12} weight={'medium'} className={'text-dash-red'}>
            {removeError}
          </Text>
        )}

        <div className={'flex flex-wrap items-center justify-between gap-2 pt-2'}>
          <div>
            {canRemove && (
              <Button
                type={'button'}
                variant={'outline'}
                colorScheme={'red'}
                size={'sm'}
                disabled={removing}
                onClick={() => { void handleRemove() }}
                className={'gap-2 rounded-[.9375rem]'}
              >
                <DeleteIcon size={12} color={'currentColor'} />
                {removing ? PLATFORM_TOKENS_COPY.removing : PLATFORM_TOKENS_COPY.remove}
              </Button>
            )}
          </div>
          <div className={'flex items-center gap-2'}>
            {canSend && (
              <Button
                type={'button'}
                variant={'solid'}
                colorScheme={'primary'}
                size={'sm'}
                onClick={() => onSend(row)}
                className={'gap-2 rounded-[.9375rem]'}
              >
                <SendIcon size={12} color={'currentColor'} />
                {PLATFORM_TOKENS_COPY.send}
              </Button>
            )}
            <Button
              type={'button'}
              variant={'outline'}
              colorScheme={'primary-light'}
              size={'sm'}
              onClick={onClose}
              className={'rounded-[.9375rem]'}
            >
              {copy.close}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
