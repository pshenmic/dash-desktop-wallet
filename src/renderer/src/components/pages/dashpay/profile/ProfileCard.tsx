import { Button, EditIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import { KeyIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import IdentityAvatar from '@renderer/components/ui/IdentityAvatar'
import type { DashPayProfileDto } from '@renderer/api/types'
import { DASHPAY_PROFILE_COPY } from '@renderer/constants/dashPayEnhancements'
import { SURFACE_SECTION } from '@renderer/constants/surfaces'
import { IdentityAvatarSize } from '@renderer/enums/IdentityAvatarSize'

interface ProfileCardProps {
  identifier: string
  username: string | null
  profile: DashPayProfileDto | null
  loading: boolean
  onEdit: () => void
  onShare: () => void
  onClaimInvite: () => void
}

export default function ProfileCard({
  identifier,
  username,
  profile,
  loading,
  onEdit,
  onShare,
  onClaimInvite,
}: ProfileCardProps): React.JSX.Element {
  const displayName = profile?.displayName ?? username ?? 'DashPay Profile'
  const publicMessage = profile?.publicMessage ?? null

  return (
    <section className={`flex flex-col gap-3 ${SURFACE_SECTION}`} aria-label={DASHPAY_PROFILE_COPY.title}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex min-w-0 items-center gap-3'}>
          {profile?.avatarDataUrl ? (
            <img
              src={profile.avatarDataUrl}
              alt={displayName}
              className={'size-12 shrink-0 rounded-2xl object-cover border border-dash-primary-dark-blue/10 dark:border-white/15'}
            />
          ) : (
            <IdentityAvatar identifier={identifier} size={IdentityAvatarSize.Lg} />
          )}
          <div className={'flex min-w-0 flex-col gap-0.5'}>
            <Text reset size={16} weight={'extrabold'} color={'brand'} className={'truncate'}>
              {loading && !profile ? 'Loading…' : displayName}
            </Text>
            <Text reset size={12} weight={'medium'} color={'brand'} opacity={50} className={'break-words'}>
              {publicMessage ?? DASHPAY_PROFILE_COPY.noBio}
            </Text>
          </div>
        </div>

        <div className={'flex flex-wrap items-center gap-2'}>
          <Button type={'button'} size={'compact'} colorScheme={'primary-light'} className={'gap-1.5'} onClick={onEdit}>
            <EditIcon size={12} color={'currentColor'} />
            {DASHPAY_PROFILE_COPY.editProfile}
          </Button>
          <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={onShare}>
            {DASHPAY_PROFILE_COPY.share}
          </Button>
          <Button type={'button'} size={'compact'} colorScheme={'primary-light'} className={'gap-1.5'} onClick={onClaimInvite}>
            <KeyIcon size={12} color={'currentColor'} />
            {DASHPAY_PROFILE_COPY.claimInvite}
          </Button>
        </div>
      </div>
    </section>
  )
}
