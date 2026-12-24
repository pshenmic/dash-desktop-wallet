import { CheckIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { GIFT_CARD_COPY, GIFT_CARD_PROVIDER_META } from '@renderer/constants/giftCards'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import type { ProviderSetupCardProps } from '@renderer/types/GiftCards'

export default function ProviderSetupCard({
  providers,
  busyProvider,
  onToggle,
  onSignIn,
  onSignOut,
}: ProviderSetupCardProps): React.JSX.Element {
  return (
    <div className={'flex flex-col gap-2.5'}>
      {providers.map(provider => {
        const meta = GIFT_CARD_PROVIDER_META[provider.provider]
        const busy = busyProvider === provider.provider
        const unsupported = !provider.supportedOnNetwork
        const statusLabel = unsupported
          ? GIFT_CARD_COPY.mainnetOnly
          : provider.authKind === 'signedIn'
            ? provider.email ?? GIFT_CARD_COPY.signedIn
            : provider.authKind === 'codeSent'
              ? GIFT_CARD_COPY.codeSent
              : provider.supportsGuestCheckout
                ? GIFT_CARD_COPY.guestAllowed
                : provider.enabled
                  ? GIFT_CARD_COPY.signedOut
                  : GIFT_CARD_COPY.off

        return (
          <div
            key={provider.provider}
            className={`flex flex-wrap items-center justify-between gap-3 ${SURFACE_ROW}`}
          >
            <div className={'flex min-w-0 items-center gap-3'}>
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${meta.badgeClass}`}
              >
                {meta.badge}
              </span>
              <div className={'flex min-w-0 flex-col'}>
                <Text reset size={14} weight={'bold'} className={'dash-text-default'}>
                  {provider.name}
                </Text>
                <Text reset size={12} weight={'medium'} className={'text-dash-primary-dark-blue/48 dark:text-white/48 truncate'}>
                  {statusLabel}
                </Text>
              </div>
            </div>

            <div className={'flex items-center gap-2'}>
              {provider.enabled && !unsupported && (
                provider.authKind === 'signedIn' ? (
                  <button
                    type={'button'}
                    disabled={busy}
                    onClick={() => onSignOut(provider.provider)}
                    className={'inline-flex h-8 cursor-pointer items-center rounded-xl bg-dash-primary-dark-blue/6 px-3 text-xs font-medium dash-text-default transition-colors hover:bg-dash-primary-dark-blue/12 disabled:opacity-50 dark:bg-white/8 dark:hover:bg-white/14'}
                  >
                    {GIFT_CARD_COPY.signOut}
                  </button>
                ) : (
                  <button
                    type={'button'}
                    disabled={busy}
                    onClick={() => onSignIn(provider)}
                    className={'inline-flex h-8 cursor-pointer items-center rounded-xl bg-dash-brand/12 px-3 text-xs font-medium text-dash-brand transition-colors hover:bg-dash-brand/18 disabled:opacity-50 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
                  >
                    {GIFT_CARD_COPY.signIn}
                  </button>
                )
              )}

              <button
                type={'button'}
                role={'switch'}
                aria-checked={provider.enabled}
                aria-label={`${provider.name} enabled`}
                disabled={busy || unsupported}
                onClick={() => onToggle(provider.provider, !provider.enabled)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  provider.enabled
                    ? 'bg-dash-brand dark:bg-dash-mint'
                    : 'bg-dash-primary-dark-blue/14 dark:bg-white/18'
                }`}
              >
                <span
                  className={`flex size-5 items-center justify-center rounded-full bg-white shadow transition-transform ${
                    provider.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {provider.enabled && <CheckIcon size={10} color={'#008de4'} />}
                </span>
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
