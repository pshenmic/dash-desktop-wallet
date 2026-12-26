import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { PageTabsProps } from '@renderer/types/PageTabs'

export default function PageTabs({
  items,
  value,
  defaultValue,
  onValueChange,
  trailing,
  className = '',
  listClassName = '',
  contentClassName = '',
}: PageTabsProps): React.JSX.Element {
  const baseId = useId()
  const [internalValue, setInternalValue] = useState(defaultValue ?? items[0]?.value ?? '')
  const activeValue = value !== undefined ? value : internalValue
  const activeItem = items.find(item => item.value === activeValue) ?? items[0]

  const selectTab = (next: string): void => {
    if (value === undefined) setInternalValue(next)
    onValueChange?.(next)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const enabled = items.filter(item => !item.disabled)
    if (enabled.length === 0) return
    const currentIndex = enabled.findIndex(item => item.value === activeItem?.value)
    let nextIndex = -1
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % enabled.length
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + enabled.length) % enabled.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = enabled.length - 1
    if (nextIndex === -1) return
    event.preventDefault()
    const next = enabled[nextIndex]
    selectTab(next.value)
    const button = document.getElementById(`${baseId}-tab-${next.value}`)
    button?.focus()
  }

  return (
    <div className={`flex w-full min-w-0 flex-col gap-5 ${className}`.trim()}>
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-dash-primary-dark-blue/10 dark:border-white/12 ${listClassName}`.trim()}>
        <div role={'tablist'} onKeyDown={handleKeyDown} className={'flex items-center gap-7'}>
          {items.map(item => {
            const active = item.value === activeItem?.value
            const tabId = `${baseId}-tab-${item.value}`
            const panelId = `${baseId}-panel-${item.value}`
            return (
              <button
                key={item.value}
                id={tabId}
                type={'button'}
                role={'tab'}
                aria-selected={active}
                aria-controls={panelId}
                tabIndex={active ? 0 : -1}
                disabled={item.disabled}
                onClick={() => selectTab(item.value)}
                className={
                  active
                    ? '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-dash-brand pb-2.5 text-2xl font-medium tracking-[-0.03em] dash-text-default outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 disabled:cursor-not-allowed disabled:opacity-40 dark:border-dash-mint dark:focus-visible:ring-dash-mint/40'
                    : '-mb-px inline-flex cursor-pointer items-center gap-2.5 border-b border-transparent pb-2.5 text-2xl font-medium tracking-[-0.03em] text-dash-primary-dark-blue/32 outline-none transition-colors hover:text-dash-primary-dark-blue/60 focus-visible:ring-2 focus-visible:ring-dash-brand/40 disabled:cursor-not-allowed disabled:opacity-40 dark:text-white/32 dark:hover:text-white/60 dark:focus-visible:ring-dash-mint/40'
                }
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span
                    className={
                      active
                        ? 'min-w-8 rounded-full bg-dash-brand/12 px-2 py-0.5 text-center text-sm font-semibold tabular-nums text-dash-brand dark:bg-dash-mint/12 dark:text-dash-mint'
                        : 'min-w-8 rounded-full bg-dash-primary-dark-blue/4 px-2 py-0.5 text-center text-sm font-semibold tabular-nums text-dash-primary-dark-blue/32 dark:bg-white/6 dark:text-white/32'
                    }
                  >
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {trailing && <div className={'mb-2.5 flex shrink-0 items-center'}>{trailing}</div>}
      </div>
      {activeItem && (
        <div
          id={`${baseId}-panel-${activeItem.value}`}
          role={'tabpanel'}
          aria-labelledby={`${baseId}-tab-${activeItem.value}`}
          className={`min-w-0 outline-none ${contentClassName}`.trim()}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  )
}
