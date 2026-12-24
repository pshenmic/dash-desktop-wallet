import { useMemo, useState } from 'react'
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
import { SURFACE_PANEL, SURFACE_ROW } from '@renderer/constants/surfaces'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { refreshPlatformTokenBalances, usePlatformTokenBalances } from '@renderer/hooks/usePlatformTokens'
import type { IdentityTokensSectionProps } from '@renderer/types/PlatformTokens'
import { tokenBalanceDisplay, tokenRowName } from '@renderer/utils/platformTokens'
import AddTokenModal from './AddTokenModal'
import SendTokenModal from './SendTokenModal'
import TokenDetailModal from './TokenDetailModal'

export default function IdentityTokensSection({
  walletId,
  identityId,
}: IdentityTokensSectionProps): React.JSX.Element {
  const { isBalanceVisible } = useBalanceVisibility()
  const { tokens, loading, err } = usePlatformTokenBalances(walletId, identityId)
  const [addOpen, setAddOpen] = useState(false)
  const [detailRow, setDetailRow] = useState<PlatformTokenBalance | null>(null)
  const [sendRow, setSendRow] = useState<PlatformTokenBalance | null>(null)

  const existingTokenIds = useMemo(() => tokens.map(item => item.tokenId), [tokens])
  const addedCount = useMemo(() => tokens.filter(item => item.source === 'added').length, [tokens])

  const handleRefresh = (): void => {
    void refreshPlatformTokenBalances(walletId, identityId)
    void refreshPlatformTokenBalances(walletId, null)
  }

  return (
    <div className={`flex flex-col gap-4 ${SURFACE_PANEL}`}>
      <div className={'flex items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 pb-3 dark:border-white/10'}>
        <div className={'flex items-center gap-2.5'}>
          <Text size={16} weight={'bold'} color={'brand'}>
            {PLATFORM_TOKENS_COPY.sectionTitle}
          </Text>
          <CustomBadge variant={'muted'} size={'xs'} text={String(tokens.length)} />
        </div>
        <Button
          type={'button'}
          size={'compact'}
          colorScheme={'lightBlue-mint'}
          className={'h-8! gap-2 rounded-xl'}
          onClick={() => setAddOpen(true)}
        >
          <PlusIcon size={10} color={'currentColor'} />
          {PLATFORM_TOKENS_COPY.addToken}
        </Button>
      </div>

      {loading && <ListSkeleton rows={2} rowClassName={'h-16 rounded-2xl'} />}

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
        />
      )}

      {!loading && err == null && tokens.length > 0 && (
        <div className={'flex flex-col gap-2'}>
          {tokens.map(row => {
            const canSend = row.token != null && row.token.transferable && (row.balance ?? 0n) > 0n
            return (
              <div
                key={row.tokenId}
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
                    <CreditsIcon size={16} color={'currentColor'} />
                  </span>
                  <div className={'flex min-w-0 flex-1 flex-col gap-0.5'}>
                    <div className={'flex items-center gap-2'}>
                      <Text size={14} weight={'bold'} color={'brand'}>
                        {tokenRowName(row)}
                      </Text>
                      {row.token != null && !row.token.transferable && (
                        <CustomBadge variant={'muted'} size={'xs'} text={PLATFORM_TOKENS_COPY.nonTransferable} />
                      )}
                    </div>
                    <HighlightedIdentifier className={'min-w-0 font-mono! text-[11px]! break-all opacity-65'}>
                      {row.tokenId}
                    </HighlightedIdentifier>
                  </div>
                </div>
                <div className={'flex shrink-0 items-center gap-3'}>
                  <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Token balance hidden'}>
                    <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      {tokenBalanceDisplay(row, true)}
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
            )
          })}
        </div>
      )}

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
        identityId={identityId}
        row={detailRow}
        onClose={() => setDetailRow(null)}
        onSend={row => {
          setDetailRow(null)
          setSendRow(row)
        }}
        onRemoved={handleRefresh}
      />

      <SendTokenModal
        open={sendRow != null}
        walletId={walletId}
        identityId={identityId}
        row={sendRow}
        onClose={() => setSendRow(null)}
        onSent={handleRefresh}
      />
    </div>
  )
}
