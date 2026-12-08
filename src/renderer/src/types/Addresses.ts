import type { ReactNode } from 'react'
import type { RetryButtonProps } from './RetryButton'

export interface AddressTabContentProps<T> {
  items: T[]
  visibleItems: T[]
  query: string
  onQueryChange: (query: string) => void
  loading: boolean
  err: string | null
  errorMessage: string
  emptyMessage: string
  renderItem: (item: T) => React.JSX.Element
  onRetry?: RetryButtonProps['onRetry']
  footer?: ReactNode
}

export interface ShieldedAddressTabProps {
  walletId: string | undefined
  query: string
  onQueryChange: (query: string) => void
}
