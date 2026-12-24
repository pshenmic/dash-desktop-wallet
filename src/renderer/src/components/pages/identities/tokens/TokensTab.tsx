import { useEffect, useMemo, useState } from 'react'
import type { PlatformTokenBalance } from '@renderer/api/types'
import {
  Button,
  CreditsIcon,
  HighlightedIdentifier,
  PlusIcon,
  SendIcon,
  Text,
} from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import NoResults from '@renderer/components/ui/NoResults'
import RetryButton from '@renderer/components/ui/RetryButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { PLATFORM_TOKENS_COPY } from '@renderer/constants/platformTokens'
import { FIELD_COMPACT, SURFACE_ROW } from '@renderer/constants/surfaces'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { refreshPlatformTokenBalances, usePlatformTokenBalances } from '@renderer/hooks/usePlatformTokens'
import type { TokensTabProps } from '@renderer/types/PlatformTokens'
import { identityName } from '@renderer/utils/identifierFormat'
import { tokenBalanceDisplay, tokenRowName } from '@renderer/utils/platformTokens'
import AddTokenModal from './AddTokenModal'
import SendTokenModal from './SendTokenModal'
import TokenDetailModal from './TokenDetailModal'

export default function TokensTab({ walletId, identities }: TokensTabProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const [selectedIdentityId, setSelectedIdentityId] = useState<string | null>(
    identities[0]?.identifier ?? null,
  )
  const [addOpen, setAddOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<PlatformTokenBalance | null>(null)
  const [sendRow, setSendRow] = useState<PlatformTokenBalance | null>(null)

  useEffect(() => {
    if (identities.length === 0) {
      setSelectedIdentityId(null)
      return
    }
    if (selectedIdentityId == null || !identities.some(i => i.identifier === selectedIdentityId)) {
      setSelectedIdentityId(identities[0].identifier)
    }
  }, [identities, selectedIdentityId])

  const { tokens, loading, err } = usePlatformTokenBalances(walletId, selectedIdentityId)
  const existingTokenIds = useMemo(() => tokens.map(item => item.tokenId), [tokens])
  const addedCount = useMemo(() => tokens.filter(item => item.source === 'added').length, [tokens])

  const handleRefresh = (): void => {
    void refreshPlatformTokenBalances(walletId, selectedIdentityId)
    void refreshPlatformTokenBalances(walletId, null)
  }

  return (
    <div className={'flex flex-col gap-5'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex min-w-0 flex-1 items-center gap-3'}>
          {identities.length > 0 && (
            <label className={'flex min-w-0 items-center gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                {PLATFORM_TOKENS_COPY.identityLabel}
              </Text>
              <select
                value={selectedIdentityId ?? ''}
                onChange={e => setSelectedIdentityId(e.target.value || null)}
                className={`${FIELD_COMPACT} max-w-[32rem] min-w-[14rem] text-xs font-medium dash-text-default outline-none dark:bg-[#1a2b4a]`}
              >
                {identities.map(identity => {
                  const name = identityName(identity)
                  const label = name != null
                    ? `${name} · ${identity.identifier}`
                    : identity.identifier
                  return (
                    <option key={identity.identifier} value={identity.identifier} className={'bg-white text-dash-primary-dark-blue dark:bg-[#1a2b4a] dark:text-white'}>
                      {label}
                    </option>
                  )
                })}
              </select>
            </label>
          )}
        </div>
        <Button
          type={'button'}
          size={'compact'}
          colorScheme={'primary'}
          className={'h-8! gap-2 rounded-xl'}
          onClick={() => setAddOpen(true)}
        >
          <PlusIcon size={10} color={'currentColor'} />
          {PLATFORM_TOKENS_COPY.addToken}
        </Button>
      </div>

      <div className={'flex w-full flex-col gap-[.625rem]'}>
        {loading && <ListSkeleton rows={4} />}

        {!loading && err != null && (
          <NoResults
            tone={NoResultsTone.Error}
            noResults={PLATFORM_TOKENS_COPY.loadFailed}
            action={<RetryButton onRetry={handleRefresh} />}
          />
        )}

        {!loading && err == null && tokens.length === 0 && (
          <NoResults
            title={PLATFORM_TOKENS_COPY.emptyTitle}
            description={PLATFORM_TOKENS_COPY.emptyDescription}
            action={(
              <Button
                type={'button'}
                size={'compact'}
                colorScheme={'primary'}
                onClick={() => setAddOpen(true)}
              >
                {PLATFORM_TOKENS_COPY.addToken}
              </Button>
            )}
          />
        )}

        {!loading && err == null && tokens.length > 0 && (
          <ul className={'flex flex-col gap-2.5'}>
            {tokens.map(row => {
              const canSend = selectedIdentityId != null
                && row.token != null
                && row.token.transferable
                && (row.balance ?? 0n) > 0n
              return (
                <li key={row.tokenId}>
                  <div
                    role={'button'}
                    tabIndex={0}
                    onClick={() => setDetailRow(row)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setDetailRow(row)
                      }
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-4 transition-colors hover:bg-dash-primary-dark-blue/6 dark:hover:bg-white/8 ${SURFACE_ROW}`}
                  >
                    <div className={'flex min-w-0 flex-1 items-center gap-3'}>
                      <span className={'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dash-brand/10 text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'}>
                        <CreditsIcon size={18} color={'currentColor'} />
                      </span>
                      <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                        <div className={'flex flex-wrap items-center gap-2'}>
                          <Text size={14} weight={'bold'} color={'brand'}>
                            {tokenRowName(row)}
                          </Text>
                          <CustomBadge
                            variant={'muted'}
                            size={'xs'}
                            text={row.source === 'default'
                              ? PLATFORM_TOKENS_COPY.defaultSource
                              : PLATFORM_TOKENS_COPY.addedSource}
                          />
                          {row.token != null && !row.token.transferable && (
                            <CustomBadge
                              variant={'muted'}
                              size={'xs'}
                              text={PLATFORM_TOKENS_COPY.nonTransferable}
                            />
                          )}
                        </div>
                        <HighlightedIdentifier className={'min-w-0 font-mono! text-xs! break-all opacity-65'}>
                          {row.tokenId}
                        </HighlightedIdentifier>
                      </div>
                    </div>

                    <div className={'flex shrink-0 items-center gap-3'}>
                      <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Token balance hidden'}>
                        <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                          {tokenBalanceDisplay(row, selectedIdentityId != null)}
                        </Text>
                      </SensitiveValue>
                      {canSend && (
                        <Button
                          type={'button'}
                          size={'compact'}
                          colorScheme={'primary'}
                          className={'h-8! gap-1.5 rounded-xl'}
                          onClick={e => {
                            e.stopPropagation()
                            setSendRow(row)
                          }}
                        >
                          <SendIcon size={11} color={'currentColor'} />
                          {PLATFORM_TOKENS_COPY.send}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <AddTokenModal
        open={addOpen}
        walletId={walletId}
        existingTokenIds={existingTokenIds}
        addedCount={addedCount}
        onClose={() => setAddOpen(false)}
        onAdded={handleRefresh}
      />

      <TokenDetailModal
        open={detailRow != null}
        walletId={walletId}
        identityId={selectedIdentityId}
        row={detailRow}
        onClose={() => setDetailRow(null)}
        onSend={row => {
          setDetailRow(null)
          setSendRow(row)
        }}
        onRemoved={handleRefresh}
      />

      {selectedIdentityId != null && (
        <SendTokenModal
          open={sendRow != null}
          walletId={walletId}
          identityId={selectedIdentityId}
          row={sendRow}
          onClose={() => setSendRow(null)}
          onSent={handleRefresh}
        />
      )}
    </div>
  )
}
