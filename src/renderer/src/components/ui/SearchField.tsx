import { useImperativeHandle, useRef } from 'react'
import { CloseIcon, SearchIcon } from '@renderer/components/dash-ui-kit-extended'
import { SEARCH_CLEAR_LABEL } from '@renderer/constants/listToolbar'
import type { SearchFieldProps } from '@renderer/types/SearchField'

export default function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  autoFocus = false,
  className = '',
  inputClassName = 'h-8 rounded-xl bg-dash-primary-dark-blue/4 dark:bg-white/6',
  onKeyDown,
  ref,
}: SearchFieldProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inputRef.current!, [])

  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <div className={`flex w-full items-center gap-2 px-3 focus-within:ring-1 focus-within:ring-dash-brand/40 dark:focus-within:ring-dash-mint/40 ${inputClassName}`.trim()}>
        <input
          ref={inputRef}
          type={'search'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoFocus={autoFocus}
          className={'min-w-0 flex-1 bg-transparent text-xs font-medium outline-none dash-text-default placeholder:text-dash-primary-dark-blue/48 dark:placeholder:text-white/48 [&::-webkit-search-cancel-button]:hidden'}
        />
        {value !== '' && (
          <button
            type={'button'}
            aria-label={SEARCH_CLEAR_LABEL}
            title={SEARCH_CLEAR_LABEL}
            onClick={() => {
              inputRef.current?.focus()
              onChange('')
            }}
            className={'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-dash-primary-dark-blue/48 transition-colors hover:text-dash-primary-dark-blue focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-dash-brand dark:text-white/48 dark:hover:text-white dark:focus-visible:outline-dash-mint'}
          >
            <CloseIcon size={9} color={'currentColor'} />
          </button>
        )}
        <SearchIcon size={16} color={'currentColor'} className={'shrink-0 text-dash-primary-dark-blue/48 dark:text-white/48'} />
      </div>
    </div>
  )
}
