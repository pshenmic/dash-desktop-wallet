import { Text } from '@renderer/components/dash-ui-kit-extended'
import { GIFT_CARD_PROVIDER_META } from '@renderer/constants/giftCards'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import type { GiftCardMerchantCardProps } from '@renderer/types/GiftCards'
import {
  formatDiscountPercent,
  formatRangeLabel,
  merchantInitials,
  monogramToneClass,
} from '@renderer/utils/giftCards'

export default function GiftCardMerchantCard({
  merchant,
  isFavorite,
  onToggleFavorite,
  onSelect,
}: GiftCardMerchantCardProps): React.JSX.Element {
  const discountLabel = formatDiscountPercent(merchant.bestDiscountBps)
  const providers = Array.from(new Set(merchant.offers.map(o => o.provider)))

  return (
    <div
      className={`group relative flex flex-col gap-3 rounded-2xl border border-dash-primary-dark-blue/8 p-4 transition-all hover:border-dash-brand/40 dark:border-white/10 dark:hover:border-dash-mint/40 ${SURFACE_ROW}`}
    >
      <div className={'flex items-start justify-between gap-2'}>
        <button
          type={'button'}
          onClick={() => onSelect(merchant)}
          className={'flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left'}
        >
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold tracking-tight ${monogramToneClass(merchant.name)}`}
          >
            {merchantInitials(merchant.name)}
          </span>
          <div className={'flex min-w-0 flex-col'}>
            <Text reset size={14} weight={'bold'} className={'dash-text-default truncate'}>
              {merchant.name}
            </Text>
            <Text reset size={12} weight={'medium'} className={'text-dash-primary-dark-blue/48 dark:text-white/48 truncate'}>
              {formatRangeLabel(merchant)}
            </Text>
          </div>
        </button>

        <button
          type={'button'}
          aria-label={isFavorite ? `Remove ${merchant.name} from favorites` : `Add ${merchant.name} to favorites`}
          aria-pressed={isFavorite}
          onClick={() => onToggleFavorite(merchant.key)}
          className={`flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm transition-colors ${
            isFavorite
              ? 'text-amber-500 hover:bg-amber-500/12'
              : 'text-dash-primary-dark-blue/25 hover:bg-dash-primary-dark-blue/6 hover:text-dash-primary-dark-blue/60 dark:text-white/25 dark:hover:bg-white/8 dark:hover:text-white/60'
          }`}
        >
          {isFavorite ? '★' : '☆'}
        </button>
      </div>

      <div className={'h-px bg-dash-primary-dark-blue/8 dark:bg-white/10'} />

      <div className={'flex flex-wrap items-center justify-between gap-2'}>
        <div className={'flex flex-wrap items-center gap-1.5'}>
          {discountLabel && (
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                (merchant.bestDiscountBps ?? 0) > 0
                  ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                  : 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300'
              }`}
            >
              {discountLabel}
            </span>
          )}
          {providers.map(provider => {
            const meta = GIFT_CARD_PROVIDER_META[provider]
            return (
              <span
                key={provider}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
              >
                {meta.badge}
              </span>
            )
          })}
        </div>

        <button
          type={'button'}
          onClick={() => onSelect(merchant)}
          className={'inline-flex h-7 cursor-pointer items-center rounded-lg bg-dash-brand/12 px-2.5 text-xs font-semibold text-dash-brand transition-colors hover:bg-dash-brand/20 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/20'}
        >
          Buy
        </button>
      </div>
    </div>
  )
}
