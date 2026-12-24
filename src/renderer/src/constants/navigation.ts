import { DAO_ROUTE } from './dao'
import { EXPLORE_ROUTE } from './explore'
import { COINJOIN_ROUTE } from './coinjoin'
import { MASTERNODES_ROUTE } from './masternodes'
import { TOOLS_ROUTE } from './tools'
import { WALLETCONNECT_ROUTE } from './walletConnect'

export interface NavItem {
  id: string
  label: string
  to: string
  debugOnly?: boolean
}

export interface NavGroup {
  id: string
  label?: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    id: 'main',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        to: '/'
      },
      {
        id: 'transactions',
        label: 'Transactions',
        to: '/transactions'
      },
      {
        id: 'send',
        label: 'Send',
        to: '/send'
      },
      {
        id: 'receive',
        label: 'Receive',
        to: '/receive'
      }
    ]
  },
  {
    id: 'wallet',
    items: [
      {
        id: 'addresses',
        label: 'Addresses',
        to: '/addresses'
      },
      {
        id: 'identities',
        label: 'Identities',
        to: '/identities'
      },
      {
        id: 'dashpay',
        label: 'DashPay',
        to: '/dashpay'
      },
      {
        id: 'masternodes',
        label: 'Masternodes',
        to: MASTERNODES_ROUTE
      },
      {
        id: 'dao',
        label: 'DAO',
        to: DAO_ROUTE
      },
      {
        id: 'explore',
        label: 'Explore',
        to: EXPLORE_ROUTE
      },
      {
        id: 'coinjoin',
        label: 'CoinJoin',
        to: COINJOIN_ROUTE
      },
      {
        id: 'tools',
        label: 'Tools',
        to: TOOLS_ROUTE
      },
      {
        id: 'walletconnect',
        label: 'WalletConnect',
        to: WALLETCONNECT_ROUTE
      },
      {
        id: 'shielded',
        label: 'Shielded',
        to: '/shielded',
        debugOnly: true
      },
      {
        id: 'settings',
        label: 'Settings',
        to: '/settings'
      }
    ]
  },
]
