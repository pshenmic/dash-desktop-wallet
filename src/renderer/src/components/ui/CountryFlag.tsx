import type { ComponentType } from 'react'
import * as flags from 'country-flag-icons/react/3x2'
import { Tooltip } from '@renderer/components/dash-ui-kit-extended'
import { COUNTRY_FLAG_SIZE_CLASSES } from '@renderer/constants/countryFlag'
import type { CountryFlagProps } from '@renderer/types/CountryFlag'
import { countryName, normalizeCountryCode } from '@renderer/utils/countryFlag'

type FlagComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>

const FLAG_MAP = flags as Readonly<Record<string, FlagComponent | undefined>>

export default function CountryFlag({
  code,
  className = '',
  size = 'sm',
  showLabel = false,
}: CountryFlagProps): React.JSX.Element | null {
  const iso = normalizeCountryCode(code)
  if (!iso || !Object.prototype.hasOwnProperty.call(FLAG_MAP, iso)) return null
  const Flag = FLAG_MAP[iso]
  if (!Flag) return null

  const name = countryName(iso)
  const flagNode = (
    <Tooltip label={name}>
      <span
        role={'img'}
        aria-label={name}
        title={name}
        className={`inline-flex shrink-0 overflow-hidden rounded-[2px] border border-dash-primary-dark-blue/10 shadow-[0_1px_2px_rgba(12,28,51,0.12)] dark:border-white/15 ${COUNTRY_FLAG_SIZE_CLASSES[size]} ${showLabel ? '' : className}`.trim()}
      >
        <Flag className={'size-full object-cover'} aria-hidden />
      </span>
    </Tooltip>
  )

  if (!showLabel) return flagNode

  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`.trim()}>
      {flagNode}
      <span className={'truncate'}>{name}</span>
    </span>
  )
}
