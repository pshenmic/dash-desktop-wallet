export type CountryFlagSize = 'sm' | 'md'

export interface CountryFlagProps {
  code: string | null | undefined
  className?: string
  size?: CountryFlagSize
  showLabel?: boolean
}
