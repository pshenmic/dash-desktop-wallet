import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AddIcon, Button, CreditsIcon, ExternalLinkIcon, HighlightedIdentifier, IdenticonIcon, KeyIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { SendIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import TransactionDetailToken from '@renderer/components/pages/transactions/TransactionDetailToken'
import CopyButton from '@renderer/components/ui/CopyButton'
import CreditsAmount from '@renderer/components/ui/CreditsAmount'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import IdentityAvatar from '@renderer/components/ui/IdentityAvatar'
import NoResults from '@renderer/components/ui/NoResults'
import PageHeader from '@renderer/components/ui/PageHeader'
import RetryButton from '@renderer/components/ui/RetryButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { ADDRESS_ROW_ICON_BUTTON_CLASS } from '@renderer/constants/addressRow'
import {
  IDENTITIES_ROUTES,
  IDENTITIES_TABS,
  IDENTITY_DETAIL_COPY,
  IDENTITY_DETAIL_ROOT_CLASS,
  IDENTITY_DETAIL_SKELETON_ROWS,
  IDENTITY_TOKEN_ICON_CLASS,
  MASTERNODE_IDENTITIES_COPY,
  MASTERNODE_WITHDRAWAL_COPY,
} from '@renderer/constants/identities'
import { IDENTITY_KEYS_COPY } from '@renderer/constants/identityKeys'
import { PAGE_HEADERS } from '@renderer/constants/pageHeaders'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { TRANSACTION_DETAIL_CARD_CLASS, TRANSACTION_DETAIL_IDENTIFIER_CLASS } from '@renderer/constants/transactionsPage'
import { useAuth } from '@renderer/contexts/AuthContext'
import { IdentityAvatarSize } from '@renderer/enums/IdentityAvatarSize'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { usePeriodicDashPayRefresh } from '@renderer/hooks/useDashPayRefresh'
import { refreshIdentities, useIdentities } from '@renderer/hooks/useIdentities'
import { refreshMasternodeIdentities, useMasternodeIdentities } from '@renderer/hooks/useMasternodeIdentities'
import { useNow } from '@renderer/hooks/useNow'
import type { IdentityDetailProps } from '@renderer/types/Identities'
import { formatApproxFiat } from '@renderer/utils/approxFiat'
import { creditsToDuffs } from '@renderer/utils/balance'
import { identityUrl, openExternal } from '@renderer/utils/explorer'
import { identityName } from '@renderer/utils/identifierFormat'
import { activeKeysCount, identityAddKeysHref, identityVotingNames } from '@renderer/utils/identities'
import { identityKeysCountLabel } from '@renderer/utils/identityKeySetup'
import {
  canWithdrawMasternodeIdentity,
  groupMasternodeIdentities,
  masternodeIdentitiesTabHref,
  masternodeWithdrawDisabledReason,
} from '@renderer/utils/masternodeIdentityView'
import IdentityKeysSection from './keys/IdentityKeysSection'
import IdentityTokensSection from './tokens/IdentityTokensSection'
import IdentityVotingName from './IdentityVotingName'
import WithdrawMasternodeIdentityModal from './WithdrawMasternodeIdentityModal'

export default function IdentityDetail({ walletId, identifier }: IdentityDetailProps): React.JSX.Element {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { status } = useAuth()
  const network = status?.network ?? null
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const { isBalanceVisible } = useBalanceVisibility()
  const { format: formatFiat, rateReady, currency } = useFiat()
  const now = useNow()
  const { identities, loading, err } = useIdentities(walletId)
  const { masternodeIdentities, loading: mnLoading, err: mnErr } = useMasternodeIdentities(walletId)

  const fromMasternodeSource = searchParams.get(IDENTITIES_TABS.sourceParam) === IDENTITIES_TABS.masternodeSource
  const regularIdentity = identities.find(entry => entry.identifier === identifier)
  const masternodeView = useMemo(
    () => groupMasternodeIdentities(masternodeIdentities).find(entry => entry.identity.identifier === identifier),
    [masternodeIdentities, identifier],
  )
  const isMasternodeIdentity = masternodeView != null && (fromMasternodeSource || regularIdentity == null)
  const identity = isMasternodeIdentity ? masternodeView.identity : regularIdentity

  const usernamesWalletId = identity == null || isMasternodeIdentity ? undefined : walletId
  const { usernames } = useDashPayUsernames(usernamesWalletId)
  usePeriodicDashPayRefresh(usernamesWalletId)
  const back = (): void => {
    navigate(fromMasternodeSource || isMasternodeIdentity ? masternodeIdentitiesTabHref() : IDENTITIES_ROUTES.root)
  }

  if (identity == null) {
    const isLoading = fromMasternodeSource ? mnLoading : loading || mnLoading
    const loadErr = fromMasternodeSource ? mnErr : (err ?? mnErr)
    const onRetry = fromMasternodeSource
      ? () => refreshMasternodeIdentities(walletId)
      : () => {
          void refreshIdentities(walletId)
          void refreshMasternodeIdentities(walletId)
        }
    let body: React.JSX.Element
    if (isLoading) {
      body = <ListSkeleton rows={IDENTITY_DETAIL_SKELETON_ROWS} rowClassName={'h-12 rounded-[.875rem]'} />
    } else if (loadErr != null) {
      body = <NoResults tone={NoResultsTone.Error} noResults={IDENTITY_DETAIL_COPY.loadFailed} action={<RetryButton onRetry={onRetry} />} />
    } else {
      body = (
        <NoResults
          noResults={IDENTITY_DETAIL_COPY.missing}
          action={<Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={back}>{IDENTITY_DETAIL_COPY.backToIdentities}</Button>}
        />
      )
    }
    return (
      <div className={IDENTITY_DETAIL_ROOT_CLASS}>
        <PageHeader title={IDENTITY_DETAIL_COPY.title} onBack={back} backLabel={PAGE_HEADERS.identity.back} />
        {body}
      </div>
    )
  }

  const name = isMasternodeIdentity ? null : identityName(identity)
  const votingNames = isMasternodeIdentity ? [] : identityVotingNames(identity, usernames)
  const extraNames = isMasternodeIdentity ? 0 : Math.max(0, identity.usernames.length - 1)
  const balance = identity.balance.amount
  const canShowWithdraw = isMasternodeIdentity && masternodeView != null && canWithdrawMasternodeIdentity(masternodeView)
  const withdrawDisabledReason = canShowWithdraw ? masternodeWithdrawDisabledReason(identity) : null

  return (
    <div className={IDENTITY_DETAIL_ROOT_CLASS}>
      <PageHeader
        title={<span className={'[overflow-wrap:anywhere]'}>{name ?? IDENTITY_DETAIL_COPY.title}</span>}
        titleAddon={(
          <>
            {extraNames > 0 && <CustomBadge variant={'muted'} text={`+${extraNames}`} className={'shrink-0'} />}
            {isMasternodeIdentity && masternodeView != null && masternodeView.bindings.map(binding => (
              <CustomBadge
                key={`${binding.proTxHash}:${binding.role}`}
                variant={binding.role === 'owner' ? 'accent' : 'muted'}
                text={MASTERNODE_IDENTITIES_COPY.roleLabels[binding.role]}
                className={'shrink-0'}
              />
            ))}
          </>
        )}
        subtitle={isMasternodeIdentity ? PAGE_HEADERS.identity.masternodeSubtitle : PAGE_HEADERS.identity.subtitle}
        onBack={back}
        backLabel={PAGE_HEADERS.identity.back}
        actions={!isMasternodeIdentity ? (
          <Button type={'button'} size={'compact'} colorScheme={'primary'} className={'h-8! gap-2'} onClick={() => navigate(identityAddKeysHref(identity.identifier))}>
            <AddIcon size={12} color={'currentColor'} />
            {IDENTITY_KEYS_COPY.addKeys}
          </Button>
        ) : canShowWithdraw ? (
          <span title={withdrawDisabledReason ?? undefined} className={'inline-flex'}>
            <Button
              type={'button'}
              size={'compact'}
              colorScheme={'primary'}
              className={'h-8! gap-2'}
              disabled={withdrawDisabledReason != null}
              onClick={() => setWithdrawOpen(true)}
            >
              <SendIcon size={12} color={'currentColor'} />
              {MASTERNODE_WITHDRAWAL_COPY.button}
            </Button>
          </span>
        ) : undefined}
      />

      <div className={'flex flex-col gap-4'}>
        <div className={TRANSACTION_DETAIL_CARD_CLASS}>
          <div className={'flex min-w-0 items-center gap-3'}>
            <IdentityAvatar identifier={identity.identifier} size={IdentityAvatarSize.Md} />
            <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
              {name != null && <Text reset size={16} weight={'bold'} color={'brand'} className={'min-w-0 truncate'}>{name}</Text>}
              <div className={'flex min-w-0 items-center gap-[.3125rem]'}>
                <HighlightedIdentifier className={TRANSACTION_DETAIL_IDENTIFIER_CLASS}>{identity.identifier}</HighlightedIdentifier>
                <CopyButton text={identity.identifier} className={'shrink-0'} />
                {network != null && (
                  <button
                    type={'button'}
                    onClick={() => openExternal(identityUrl(identity.identifier, network))}
                    title={IDENTITY_DETAIL_COPY.explorer}
                    aria-label={IDENTITY_DETAIL_COPY.explorer}
                    className={ADDRESS_ROW_ICON_BUTTON_CLASS}
                  >
                    <ExternalLinkIcon size={10} color={'currentColor'} className={'dash-text-default opacity-50'} />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className={`grid grid-cols-1 ${isMasternodeIdentity ? 'lg:grid-cols-2' : 'lg:grid-cols-3'} gap-3`}>
            <TransactionDetailToken
              icon={<CreditsIcon size={12} color={'currentColor'} className={IDENTITY_TOKEN_ICON_CLASS} />}
              label={IDENTITY_DETAIL_COPY.balance}
              value={
                <SensitiveValue hidden={!isBalanceVisible} size={'card'} tone={'accent'}>
                  <Text size={14} weight={'extrabold'} color={'brand'}>
                    <CreditsAmount credits={balance} compact showFiat={false} align={'end'} />
                  </Text>
                </SensitiveValue>
              }
              subValue={rateReady && isBalanceVisible && formatApproxFiat(formatFiat(creditsToDuffs(balance)), currency)}
            />
            {!isMasternodeIdentity && (
              <TransactionDetailToken
                icon={<IdenticonIcon size={12} color={'currentColor'} className={IDENTITY_TOKEN_ICON_CLASS} />}
                label={IDENTITY_DETAIL_COPY.usernames}
                value={<Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>{identity.usernames.length}</Text>}
              />
            )}
            <TransactionDetailToken
              icon={<KeyIcon size={12} color={'currentColor'} className={IDENTITY_TOKEN_ICON_CLASS} />}
              label={IDENTITY_DETAIL_COPY.keys}
              value={<Text size={14} weight={'extrabold'} color={'brand'}>{identityKeysCountLabel(identity.keys.length)}</Text>}
              subValue={`${activeKeysCount(identity.keys, now)} ${IDENTITY_DETAIL_COPY.active}`}
            />
          </div>
          {isMasternodeIdentity && masternodeView != null && (
            <div className={'flex flex-col gap-2'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                {MASTERNODE_IDENTITIES_COPY.proTxHashLabel}
              </Text>
              <div className={'flex flex-col gap-2'}>
                {masternodeView.bindings.map(binding => (
                  <div key={`${binding.proTxHash}:${binding.role}`} className={`flex items-center justify-between gap-3 ${SURFACE_ROW}`}>
                    <CustomBadge
                      variant={binding.role === 'owner' ? 'accent' : 'muted'}
                      text={MASTERNODE_IDENTITIES_COPY.roleLabels[binding.role]}
                      className={'shrink-0'}
                    />
                    <div className={'flex min-w-0 flex-1 items-center gap-[.3125rem]'}>
                      <HighlightedIdentifier className={TRANSACTION_DETAIL_IDENTIFIER_CLASS}>
                        {binding.proTxHash}
                      </HighlightedIdentifier>
                      <CopyButton text={binding.proTxHash} className={'shrink-0'} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {votingNames.length > 0 && (
            <ul aria-label={IDENTITY_DETAIL_COPY.votingUsernames} className={'flex min-w-0 flex-col gap-2'}>
              {votingNames.map(votingName => (
                <li key={votingName} className={'min-w-0'}><IdentityVotingName name={votingName} /></li>
              ))}
            </ul>
          )}
        </div>

        <IdentityKeysSection walletId={walletId} identity={identity} readOnly={isMasternodeIdentity} />

        {!isMasternodeIdentity && (
          <IdentityTokensSection walletId={walletId} identityId={identity.identifier} />
        )}
      </div>

      {canShowWithdraw && (
        <WithdrawMasternodeIdentityModal
          walletId={walletId}
          identity={identity}
          open={withdrawOpen}
          onClose={() => setWithdrawOpen(false)}
        />
      )}
    </div>
  )
}
