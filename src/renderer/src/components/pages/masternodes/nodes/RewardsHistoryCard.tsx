import { Button, HighlightedIdentifier, Text } from '@renderer/components/dash-ui-kit-extended'
import DashboardHeading from '@renderer/components/pages/dashboard/DashboardHeading'
import CopyButton from '@renderer/components/ui/CopyButton'
import SensitiveValue from '@renderer/components/ui/SensitiveValue'
import StatusPill from '@renderer/components/ui/StatusPill'
import { DASH_UNIT } from '@renderer/constants/balance'
import {
  REWARDS_HISTORY_COPY,
  WITHDRAWAL_STATUS_PILLS,
} from '@renderer/constants/masternodeEnhancements'
import { MASTERNODE_LIST_COPY } from '@renderer/constants/masternodeNodes'
import { SURFACE_ROW, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { TRANSACTION_DETAIL_CARD_CLASS } from '@renderer/constants/transactionsPage'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { useFiat } from '@renderer/hooks/useFiat'
import { useMasternodeWithdrawals } from '@renderer/hooks/useMasternodeRewards'
import type { RewardsHistoryCardProps } from '@renderer/types/MasternodeEnhancements'
import { creditsToDash, creditsToDuffs, formatCompactCredits } from '@renderer/utils/balance'

export default function RewardsHistoryCard({
  walletId,
  node,
  rewardItem,
  onWithdraw,
}: RewardsHistoryCardProps): React.JSX.Element {
  const { withdrawals } = useMasternodeWithdrawals(walletId, node.proTxHash)
  const { isBalanceVisible } = useBalanceVisibility()
  const { format: formatFiat, rateReady } = useFiat()

  const balanceCredits = rewardItem?.balanceCredits ?? 0n
  const claimableCredits = rewardItem?.claimableCredits ?? 0n
  const duffs = creditsToDuffs(balanceCredits)

  return (
    <section className={TRANSACTION_DETAIL_CARD_CLASS}>
      <div className={'flex flex-wrap items-center justify-between gap-3 px-1'}>
        <DashboardHeading>{REWARDS_HISTORY_COPY.title}</DashboardHeading>
        <Button
          type={'button'}
          size={'compact'}
          colorScheme={'primary-light'}
          disabled={!(rewardItem?.canWithdraw ?? false)}
          onClick={onWithdraw}
          className={'rounded-[.75rem]'}
        >
          {REWARDS_HISTORY_COPY.withdrawButton}
        </Button>
      </div>

      <div className={'grid grid-cols-1 gap-2 sm:grid-cols-3'}>
        <div className={SURFACE_SECTION}>
          <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
            {REWARDS_HISTORY_COPY.balanceLabel}
          </Text>
          <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
            <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Balance hidden'}>
              {`${creditsToDash(balanceCredits)} ${DASH_UNIT}`}
            </SensitiveValue>
          </Text>
          <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
            <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Credits hidden'}>
              {`${formatCompactCredits(balanceCredits)} cr${rateReady ? ` · ${formatFiat(duffs)}` : ''}`}
            </SensitiveValue>
          </Text>
        </div>

        <div className={SURFACE_SECTION}>
          <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
            {REWARDS_HISTORY_COPY.claimableLabel}
          </Text>
          <Text size={14} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
            <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Claimable hidden'}>
              {`${creditsToDash(claimableCredits)} ${DASH_UNIT}`}
            </SensitiveValue>
          </Text>
        </div>

        <div className={SURFACE_SECTION}>
          <Text size={10} weight={'medium'} color={'brand'} opacity={50}>
            {REWARDS_HISTORY_COPY.feeLabel}
          </Text>
          <Text size={14} weight={'medium'} color={'brand'} className={'tabular-nums'}>
            {rewardItem?.feeCredits != null ? `${creditsToDash(rewardItem.feeCredits)} ${DASH_UNIT}` : '—'}
          </Text>
        </div>
      </div>

      {withdrawals.length === 0 ? (
        <div className={SURFACE_SECTION}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
            {REWARDS_HISTORY_COPY.emptyHistory}
          </Text>
        </div>
      ) : (
        <div className={'flex flex-col gap-1.5'}>
          {withdrawals.map(entry => {
            const pill = WITHDRAWAL_STATUS_PILLS[entry.status]
            return (
              <div key={entry.id} className={`flex flex-col gap-1.5 ${SURFACE_ROW}`}>
                <div className={'flex flex-wrap items-center justify-between gap-2'}>
                  <div className={'flex items-center gap-2'}>
                    <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
                    <Text size={12} weight={'extrabold'} color={'brand'} className={'tabular-nums'}>
                      <SensitiveValue hidden={!isBalanceVisible} size={'compact'} label={'Amount hidden'}>
                        {`${creditsToDash(entry.amountCredits)} ${DASH_UNIT}`}
                      </SensitiveValue>
                    </Text>
                  </div>
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'tabular-nums'}>
                    {new Date(entry.createdAt * 1000).toLocaleString()}
                  </Text>
                </div>

                <div className={'flex min-w-0 items-center gap-1.5'}>
                  <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                    {REWARDS_HISTORY_COPY.destinationLabel}
                  </Text>
                  <HighlightedIdentifier className={'min-w-0 text-[0.6875rem]! break-all'}>
                    {entry.destinationAddress}
                  </HighlightedIdentifier>
                  <CopyButton text={entry.destinationAddress} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                </div>

                {entry.transitionHash != null && (
                  <div className={'flex min-w-0 items-center gap-1.5'}>
                    <Text size={10} weight={'medium'} color={'brand'} opacity={50} className={'shrink-0'}>
                      {REWARDS_HISTORY_COPY.transitionLabel}
                    </Text>
                    <HighlightedIdentifier className={'min-w-0 text-[0.625rem]! break-all'}>
                      {entry.transitionHash}
                    </HighlightedIdentifier>
                    <CopyButton text={entry.transitionHash} className={`shrink-0 ${MASTERNODE_LIST_COPY.copyButtonClass}`} />
                  </div>
                )}

                {entry.error != null && (
                  <Text size={12} weight={'medium'} color={'red'}>
                    {entry.error}
                  </Text>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
