import { useCallback, useRef, useState } from 'react'
import { CheckIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import DropdownChevron from '@renderer/components/ui/DropdownChevron'
import { POPOVER, POPOVER_OPTION } from '@renderer/constants/surfaces'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import type { LocaleCode, LocaleDefinition } from '@renderer/types/I18n'

interface LanguageSelectProps {
  locales: readonly LocaleDefinition[]
  value: LocaleCode
  onChange: (code: LocaleCode) => void
  disabled?: boolean
}

export default function LanguageSelect({
  locales,
  value,
  onChange,
  disabled = false,
}: LanguageSelectProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const current = locales.find((loc) => loc.code === value) ?? locales[0]

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close)

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-9 min-w-44 cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 dash-block-3 dash-black-border focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-brand/40 disabled:cursor-default disabled:opacity-50"
      >
        <Text size={14} weight="medium" color="brand">
          <span dir={current.dir}>{current.name}</span>
        </Text>
        <DropdownChevron open={open} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Language"
          className={`absolute end-0 top-[calc(100%+.375rem)] z-50 max-h-72 min-w-52 overflow-y-auto ${POPOVER}`}
        >
          {locales.map((loc) => {
            const active = loc.code === value
            return (
              <button
                key={loc.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  close()
                  if (loc.code !== value) onChange(loc.code)
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 text-start ${POPOVER_OPTION} ${active ? 'dash-block-accent-5' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <Text size={14} weight="medium" color="brand">
                    <span dir={loc.dir}>{loc.name}</span>
                  </Text>
                  {loc.dir === 'rtl' && (
                    <span className="rounded bg-dash-brand/10 px-1.5 py-0.5 text-[10px] font-medium uppercase dash-text-primary">
                      RTL
                    </span>
                  )}
                </div>
                {active && <CheckIcon size={14} color="currentColor" className="shrink-0 dash-text-primary" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
