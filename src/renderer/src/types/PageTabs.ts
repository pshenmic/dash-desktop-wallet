import type { ReactNode } from 'react'

export interface PageTabItem {
  value: string
  label: string
  content: ReactNode
  disabled?: boolean
  count?: number
}

export interface PageTabsProps {
  items: PageTabItem[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  trailing?: ReactNode
  className?: string
  listClassName?: string
  contentClassName?: string
}
