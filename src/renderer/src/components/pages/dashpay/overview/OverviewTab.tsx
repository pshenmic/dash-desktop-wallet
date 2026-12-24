import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@renderer/components/dash-ui-kit-extended'
import { ContactsIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import EnableDashPayModal from '@renderer/components/pages/dashpay/keys/EnableDashPayModal'
import ClaimInvitationModal from '@renderer/components/pages/dashpay/profile/ClaimInvitationModal'
import EditProfileModal from '@renderer/components/pages/dashpay/profile/EditProfileModal'
import ProfileCard from '@renderer/components/pages/dashpay/profile/ProfileCard'
import ShareUsernameModal from '@renderer/components/pages/dashpay/profile/ShareUsernameModal'
import TipAddressesCard from '@renderer/components/pages/dashpay/profile/TipAddressesCard'
import { useDashPayProfile } from '@renderer/hooks/useDashPayEnhancements'
import { DASHPAY_PARAMS, DASHPAY_ROUTES, DASHPAY_TOP_UP_HREF, OVERVIEW_PREVIEW_LIMIT } from '@renderer/constants/dashPay'
import {
  DASHPAY_REGISTER_IDENTITY_HREF,
  OVERVIEW_ACTION_LABELS,
  OVERVIEW_COPY,
  OVERVIEW_ORBIT_COUNT,
  OVERVIEW_ROW_CLASS,
  OVERVIEW_SKELETON_CLASS,
} from '@renderer/constants/dashPayOverview'
import { DashPayReadiness, DashPayTab, ContactSegment, OverviewAction, OverviewBand, UsernamePresentation } from '@renderer/enums/DashPay'
import { useDashPayUsernames } from '@renderer/hooks/useDashPayUsernames'
import { useDashPayContacts } from '@renderer/hooks/useDashPayContacts'
import { useWalletIdentifiers } from '@renderer/hooks/useWalletIdentifiers'
import type { DashPayNavigationState } from '@renderer/types/DashPay'
import type { OverviewTabProps } from '@renderer/types/DashPayScreens'
import { contactsForIdentity, countContactSegments } from '@renderer/utils/dashPayContactList'
import { dashPayHref } from '@renderer/utils/dashPayIdentity'
import { orbitIdentifiers, overviewActions, overviewBand, usernameSummary } from '@renderer/utils/dashPayOverview'
import { identityHref } from '@renderer/utils/identities'
import { withParams } from '@renderer/utils/searchParams'
import { mergeIdentityUsernames } from '@renderer/utils/usernames'
import ContactsSummary from './ContactsSummary'
import EntryCard from './EntryCard'
import OverviewHero from './OverviewHero'
import PreviewList from './PreviewList'
import SetupChecklist from './SetupChecklist'

export default function OverviewTab({
  walletId,
  identity,
  identities,
  readiness,
  loading,
  now,
  onSwitchIdentity,
  onOpenSection,
}: OverviewTabProps): React.JSX.Element {
  const navigate = useNavigate()
  const location = useLocation()
  const [, setSearchParams] = useSearchParams()
  const { contacts, loading: contactsLoading } = useDashPayContacts(walletId)
  const { usernames: walletUsernames, usernamesKnown } = useDashPayUsernames(walletId)
  const [enabling, setEnabling] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [claimingInvite, setClaimingInvite] = useState(false)
  const { profile, loading: profileLoading, setProfile } = useDashPayProfile(walletId, identity?.identifier ?? null)
  const walletIdentifiers = useWalletIdentifiers(identities)
  const enableModal = enabling && identity != null && (
    <EnableDashPayModal open onClose={() => setEnabling(false)} identity={identity} />
  )

  if (loading) {
    return (
      <>
        <div className={OVERVIEW_ROW_CLASS} role={'status'}>
          <div className={OVERVIEW_SKELETON_CLASS} />
          <div className={OVERVIEW_SKELETON_CLASS} />
        </div>
        {enableModal}
      </>
    )
  }

  const openWizard = (path: string): void => {
    const state: DashPayNavigationState = { returnTo: `${location.pathname}${location.search}` }
    navigate(dashPayHref(path, identity?.identifier ?? null), { state })
  }

  const openContact = (contactId: string): void => {
    setSearchParams(prev => withParams(prev, { [DASHPAY_PARAMS.contact]: contactId }))
  }

  const runAction = (action: OverviewAction): void => {
    if (action === OverviewAction.CreateIdentity) navigate(DASHPAY_REGISTER_IDENTITY_HREF)
    else if (action === OverviewAction.EnableDashPay) setEnabling(true)
    else if (action === OverviewAction.RegisterUsername) openWizard(DASHPAY_ROUTES.registerUsername)
    else if (action === OverviewAction.ViewUsernames) onOpenSection(DashPayTab.Usernames)
    else openWizard(DASHPAY_ROUTES.addContact)
  }

  const canSend = readiness?.canSend ?? false
  const canRegister = readiness?.canRegister ?? false
  const ready = identity != null && readiness?.readiness === DashPayReadiness.Ready
  const orbit = identity == null ? [] : orbitIdentifiers(contacts, identity.identifier, OVERVIEW_ORBIT_COUNT)
  const usernameRows = identity == null ? [] : mergeIdentityUsernames(identity.usernames, walletUsernames, identity.identifier)
  const votingUsername = identity?.usernames.length === 0
    ? usernameRows.find(row => row.presentation === UsernamePresentation.Voting)?.fullName
    : undefined
  const usernameAction = votingUsername != null ? OverviewAction.ViewUsernames
    : usernamesKnown ? OverviewAction.RegisterUsername : null

  const actionDisabled = (action: OverviewAction): boolean =>
    (action === OverviewAction.FindPeople && !canSend) || (action === OverviewAction.RegisterUsername && !canRegister)

  const heroActions = ready ? (
    <>
      <Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={() => openWizard(DASHPAY_ROUTES.addContact)}>
        {OVERVIEW_COPY.addContact}
      </Button>
      <Button type={'button'} size={'compact'} colorScheme={'primary-light'} onClick={() => openWizard(DASHPAY_ROUTES.registerUsername)}>
        {OVERVIEW_COPY.registerUsername}
      </Button>
    </>
  ) : overviewActions(identity, readiness, usernameAction).map((action, index) => (
    <Button
      key={action}
      type={'button'}
      size={'compact'}
      colorScheme={index === 0 ? 'primary' : 'primary-light'}
      disabled={actionDisabled(action)}
      onClick={() => runAction(action)}
    >
      {OVERVIEW_ACTION_LABELS[action]}
    </Button>
  ))

  const hero = (
    <OverviewHero
      identity={identity}
      ready={ready}
      orbit={orbit}
      body={identity == null ? OVERVIEW_COPY.noIdentityBody
        : votingUsername != null ? OVERVIEW_COPY.votingBody : OVERVIEW_COPY.onboardingBody}
      actions={heroActions}
    />
  )

  const own = identity == null ? [] : contactsForIdentity(contacts, identity.identifier)
  const band = ready && identity != null ? overviewBand(contacts, identity.identifier, OVERVIEW_PREVIEW_LIMIT) : null

  const content = (
    <div className={'flex flex-col'}>
      <div className={OVERVIEW_ROW_CLASS}>
        {hero}
        {ready ? (
          <ContactsSummary
            counts={countContactSegments(own, '')}
            usernames={usernameSummary(usernameRows)}
            keys={identity?.keys.length ?? 0}
            loading={contactsLoading}
            onOpenSection={onOpenSection}
            onOpenKeys={() => { if (identity != null) navigate(identityHref(identity.identifier)) }}
          />
        ) : (
          <SetupChecklist
            identity={identity}
            readiness={readiness}
            votingUsername={votingUsername}
            showRegisterUsername={usernameAction === OverviewAction.RegisterUsername}
            canSwitch={identities.length > 1}
            onAction={runAction}
            onTopUp={() => navigate(DASHPAY_TOP_UP_HREF)}
            onSwitchIdentity={onSwitchIdentity}
          />
        )}
      </div>
      {band != null && identity != null && readiness != null && (
        <PreviewList
          band={band}
          identity={identity}
          walletIdentifiers={walletIdentifiers}
          canSend={readiness.canSend}
          now={now}
          onViewAll={() => onOpenSection(
            DashPayTab.Contacts,
            band.kind === OverviewBand.Requests ? ContactSegment.Requests : ContactSegment.Contacts,
          )}
          onOpenContact={openContact}
        />
      )}
      <div className={'mt-4 grid grid-cols-1 gap-4 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-fr'}>
        {identity != null && (
          <EntryCard
            icon={<ContactsIcon size={14} color={'currentColor'} />}
            title={OVERVIEW_COPY.findPeople}
            caption={canSend ? OVERVIEW_COPY.findPeopleCaption : OVERVIEW_COPY.findPeopleDisabled}
            disabled={!canSend}
            onClick={() => openWizard(DASHPAY_ROUTES.addContact)}
          />
        )}
      </div>
      {identity != null && (
        <div className={'mt-4 flex flex-col gap-4'}>
          <ProfileCard
            identifier={identity.identifier}
            username={identity.usernames[0] ?? null}
            profile={profile}
            loading={profileLoading}
            onEdit={() => setEditingProfile(true)}
            onShare={() => setSharing(true)}
            onClaimInvite={() => setClaimingInvite(true)}
          />
          <TipAddressesCard
            walletId={walletId}
            identifier={identity.identifier}
            tipAddresses={profile?.tipAddresses ?? null}
            onUpdated={nextTip => {
              if (profile != null) setProfile({ ...profile, tipAddresses: nextTip })
              else setProfile({
                identifier: identity.identifier,
                documentId: null,
                revision: null,
                displayName: null,
                publicMessage: null,
                avatarUrl: null,
                avatarHash: null,
                avatarFingerprint: null,
                avatarDataUrl: null,
                tipAddresses: nextTip,
                updatedAt: nextTip.updatedAt,
              })
            }}
          />
        </div>
      )}
    </div>
  )

  return (
    <>
      {content}
      {enableModal}
      {identity != null && (
        <>
          <EditProfileModal
            open={editingProfile}
            walletId={walletId}
            identifier={identity.identifier}
            profile={profile}
            onClose={() => setEditingProfile(false)}
            onSaved={setProfile}
          />
          <ShareUsernameModal
            open={sharing}
            identifier={identity.identifier}
            username={identity.usernames[0] ?? null}
            onClose={() => setSharing(false)}
          />
        </>
      )}
      <ClaimInvitationModal
        open={claimingInvite}
        walletId={walletId}
        onClose={() => setClaimingInvite(false)}
      />
    </>
  )
}
