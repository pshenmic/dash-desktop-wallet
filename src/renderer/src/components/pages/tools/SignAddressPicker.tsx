import { useMemo, useRef, useState } from 'react'
import { CloseIcon, HighlightedIdentifier, SearchIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import { POPOVER, POPOVER_OPTION } from '@renderer/constants/surfaces'
import { SIGN_VERIFY_COPY, SIGN_VERIFY_INPUT_CLASS, SIGN_VERIFY_ROLE_LABELS } from '@renderer/constants/tools'
import { useClickOutside } from '@renderer/hooks/useClickOutside'
import type { SignAddressPickerProps } from '@renderer/types/Tools'
import { filterSignAddressOptions } from '@renderer/utils/signVerify'

export default function SignAddressPicker({
  id,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
}: SignAddressPickerProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useClickOutside(containerRef, () => setOpen(false))

  const filtered = useMemo(() => filterSignAddressOptions(options, query), [options, query])

  const handleSelect = (address: string): void => {
    onChange(address)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={containerRef} className={'relative flex flex-col gap-2'}>
      <div className={'flex items-center gap-2'}>
        <input
          id={id}
          type={'text'}
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={'off'}
          autoCorrect={'off'}
          autoCapitalize={'off'}
          spellCheck={false}
          disabled={disabled}
          className={SIGN_VERIFY_INPUT_CLASS}
        />
        <button
          type={'button'}
          disabled={disabled || options.length === 0}
          onClick={() => setOpen(prev => !prev)}
          className={'inline-flex h-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-dash-brand/12 px-4 text-sm font-medium whitespace-nowrap text-dash-brand transition-colors hover:bg-dash-brand/18 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dash-mint/12 dark:text-dash-mint dark:hover:bg-dash-mint/18'}
        >
          {SIGN_VERIFY_COPY.chooseButton}
        </button>
      </div>

      {open && (
        <div className={`absolute top-[calc(100%+.375rem)] right-0 left-0 z-50 flex flex-col gap-2 ${POPOVER}`}>
          <div className={'flex items-center gap-2 px-1 pt-1'}>
            <div className={'flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl bg-dash-primary-dark-blue/4 px-3 focus-within:ring-1 focus-within:ring-dash-brand/40 dark:bg-white/6 dark:focus-within:ring-dash-mint/40'}>
              <SearchIcon size={14} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/48 dark:text-white/48'} />
              <input
                type={'text'}
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder={SIGN_VERIFY_COPY.searchAddressesPlaceholder}
                autoFocus
                className={'min-w-0 flex-1 bg-transparent text-xs font-medium outline-none dash-text-default placeholder:text-dash-primary-dark-blue/48 dark:placeholder:text-white/48'}
              />
              {query !== '' && (
                <button
                  type={'button'}
                  aria-label={SIGN_VERIFY_COPY.closePicker}
                  onClick={() => setQuery('')}
                  className={'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-dash-primary-dark-blue/48 hover:text-dash-primary-dark-blue dark:text-white/48 dark:hover:text-white'}
                >
                  <CloseIcon size={9} color={'currentColor'} />
                </button>
              )}
            </div>
            <button
              type={'button'}
              aria-label={SIGN_VERIFY_COPY.closePicker}
              onClick={() => setOpen(false)}
              className={'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-dash-primary-dark-blue/48 transition-colors hover:bg-dash-primary-dark-blue/6 hover:text-dash-primary-dark-blue dark:text-white/48 dark:hover:bg-white/8 dark:hover:text-white'}
            >
              <CloseIcon size={10} color={'currentColor'} />
            </button>
          </div>

          <div className={'flex max-h-64 flex-col gap-1 overflow-y-auto'}>
            {filtered.length === 0 ? (
              <div className={'px-3 py-4 text-center'}>
                <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
                  {options.length === 0 ? SIGN_VERIFY_COPY.noWalletAddresses : SIGN_VERIFY_COPY.noAddressesMatch}
                </Text>
              </div>
            ) : (
              filtered.map(option => {
                const selected = option.address === value.trim()
                return (
                  <button
                    key={option.address}
                    type={'button'}
                    onClick={() => handleSelect(option.address)}
                    className={`flex w-full flex-col items-start gap-1 text-left ${POPOVER_OPTION} ${selected ? 'dash-block-accent-5' : ''}`}
                  >
                    <div className={'flex w-full flex-wrap items-center gap-1.5'}>
                      <CustomBadge
                        variant={option.group === 'masternode' ? 'accent' : option.group === 'contact' ? 'muted' : 'default'}
                        size={'xs'}
                        text={SIGN_VERIFY_ROLE_LABELS[option.role]}
                      />
                      {option.label && (
                        <Text size={12} weight={'extrabold'} color={'brand'} className={'leading-none'}>
                          {option.label}
                        </Text>
                      )}
                    </div>
                    <HighlightedIdentifier className={'w-full font-mono! text-xs! break-all'}>
                      {option.address}
                    </HighlightedIdentifier>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
