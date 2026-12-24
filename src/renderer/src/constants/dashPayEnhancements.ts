import type { TipAddressKindDto } from '@renderer/api/types'

export const PROFILE_DISPLAY_NAME_MAX = 25
export const PROFILE_PUBLIC_MESSAGE_MAX = 140
export const NOTIFICATIONS_POLL_MS = 30_000

export const TIP_ADDRESS_LABELS: Record<TipAddressKindDto, string> = {
  core: 'Core',
  platform: 'Platform',
  shielded: 'Shielded',
}

export const TIP_ADDRESS_ORDER: TipAddressKindDto[] = ['core', 'platform', 'shielded']

export const TIP_ADDRESS_PLACEHOLDERS: Record<TipAddressKindDto, string> = {
  core: 'X… or y…',
  platform: 'dash1… or tdash1…',
  shielded: 'dash1… or tdash1…',
}

export const NOTIFICATION_KIND_LABELS = {
  contact_request: 'Requests',
  contact_accepted: 'Accepted',
  payment_received: 'Payments',
  invitation: 'Invitations',
  app_connect: 'Apps',
} as const

export const DASHPAY_PROFILE_COPY = {
  title: 'Profile',
  editProfile: 'Edit profile',
  share: 'Share',
  claimInvite: 'Claim invite',
  noBio: 'No public message',
  displayName: 'Display name',
  publicMessage: 'Public message',
  avatarUrl: 'Avatar URL',
  avatarHint: 'Square image · 256×256',
  preview: 'Preview',
  saveProfile: 'Save profile',
  cancel: 'Cancel',
  password: 'Password',
  tipAddresses: 'Tip addresses',
  notSet: 'Not set',
  useWallet: 'Use wallet',
  clear: 'Clear',
  set: 'Set',
  save: 'Save',
  shareTitle: 'Share username',
  copyLink: 'Copy link',
  copyId: 'Copy ID',
  appsTitle: 'Connected apps',
  connectApp: 'Connect app',
  inspect: 'Inspect',
  disconnect: 'Disconnect',
  active: 'Active',
  revoked: 'Revoked',
  noApps: 'No connected apps',
  noAppsCaption: 'Paste a dashpay://connect or dashpay://sign URI to review permissions.',
  approve: 'Approve',
  reject: 'Reject',
  acknowledge: 'Close',
  notifications: 'Notifications',
  markAllRead: 'Mark all read',
  noNotifications: 'No notifications',
  inviteTitle: 'Claim invitation',
  invitePlaceholder: 'dashpay://invite?...',
  claim: 'Claim',
  usernameOptional: 'Username (optional)',
} as const
