import { DEX_CHAIN_COLORS } from '@renderer/constants/explore'
import type { AssetIconProps } from '@renderer/types/Explore'

const SIZE_CLASSES = {
  sm: { box: 'size-8 rounded-xl text-[10px]', badge: 'text-[8px] px-1 -bottom-1 -right-1' },
  md: { box: 'size-10 rounded-2xl text-xs', badge: 'text-[9px] px-1 -bottom-1 -right-1' },
  lg: { box: 'size-12 rounded-2xl text-sm', badge: 'text-[9px] px-1.5 -bottom-1 -right-1' },
} as const

export default function AssetIcon({ symbol, chain, size = 'md', showChain = true }: AssetIconProps): React.JSX.Element {
  const colorClass = DEX_CHAIN_COLORS[chain.toUpperCase()] ?? 'bg-dash-primary-dark-blue/10 text-dash-primary-dark-blue dark:bg-white/12 dark:text-white'
  const dims = SIZE_CLASSES[size]
  const label = symbol.slice(0, 4).toUpperCase()
  const showBadge = showChain && chain.toUpperCase() !== symbol.toUpperCase()

  return (
    <div className={`relative flex shrink-0 items-center justify-center font-extrabold tracking-tight ${dims.box} ${colorClass}`}>
      <span>{label}</span>
      {showBadge && (
        <span className={`absolute rounded-md bg-white font-bold uppercase leading-tight text-dash-primary-dark-blue/70 shadow-xs ring-1 ring-dash-primary-dark-blue/10 dark:bg-[#1e2f46] dark:text-white/75 dark:ring-white/15 ${dims.badge}`}>
          {chain.slice(0, 4).toUpperCase()}
        </span>
      )}
    </div>
  )
}
