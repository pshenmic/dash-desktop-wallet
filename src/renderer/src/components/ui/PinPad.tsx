import { useCallback, useEffect, useRef, useState } from 'react'
import { Text } from '@renderer/components/dash-ui-kit-extended'
import { SECURITY_COPY, SECURITY_PIN_LENGTH } from '@renderer/constants/security'
import type { PinPadProps } from '@renderer/types/Security'

const DIGIT_RE = /^\d$/

export default function PinPad({
  length = SECURITY_PIN_LENGTH,
  disabled = false,
  error = null,
  attemptsUntilLockout = null,
  waitSecs = null,
  resetSignal = 0,
  onComplete,
}: PinPadProps): React.JSX.Element {
  // Entered digits stay strictly in a ref and are never stored in React state or DOM attributes.
  const digitsRef = useRef('')
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [shaking, setShaking] = useState(false)
  const mountedRef = useRef(true)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      digitsRef.current = ''
    }
  }, [])

  const reset = useCallback(() => {
    digitsRef.current = ''
    setCount(0)
  }, [])

  useEffect(() => {
    reset()
  }, [resetSignal, reset])

  useEffect(() => {
    if (disabled) reset()
  }, [disabled, reset])

  const triggerShake = useCallback(() => {
    setShaking(true)
    window.setTimeout(() => {
      if (mountedRef.current) setShaking(false)
    }, 360)
  }, [])

  const blocked = disabled || busy || (waitSecs != null && waitSecs > 0)

  const pressDigit = useCallback((digit: string) => {
    if (blocked || !DIGIT_RE.test(digit) || digitsRef.current.length >= length) return
    digitsRef.current += digit
    const nextLength = digitsRef.current.length
    setCount(nextLength)
    if (nextLength < length) return

    const pin = digitsRef.current
    digitsRef.current = ''
    setBusy(true)
    void Promise.resolve(onCompleteRef.current(pin))
      .catch(() => false)
      .then((ok) => {
        if (!mountedRef.current) return
        setBusy(false)
        setCount(0)
        if (ok === false) triggerShake()
      })
  }, [blocked, length, triggerShake])

  const removeDigit = useCallback(() => {
    if (blocked || digitsRef.current.length === 0) return
    digitsRef.current = digitsRef.current.slice(0, -1)
    setCount(digitsRef.current.length)
  }, [blocked])

  useEffect(() => {
    if (blocked) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      if (DIGIT_RE.test(event.key)) {
        event.preventDefault()
        pressDigit(event.key)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        removeDigit()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [blocked, pressDigit, removeDigit])

  const statusText = waitSecs != null && waitSecs > 0
    ? `Locked out. Try again in ${waitSecs}s.`
    : error
      ? error
      : attemptsUntilLockout != null && attemptsUntilLockout < 5 && attemptsUntilLockout > 0
        ? `${attemptsUntilLockout} ${attemptsUntilLockout === 1 ? 'try' : 'tries'} left before lockout.`
        : null

  return (
    <div className="flex flex-col items-center gap-5 select-none">
      <div
        role="status"
        aria-live="polite"
        aria-label={`${count} of ${length} digits entered`}
        className={`flex items-center justify-center gap-3 transition-transform duration-150 ${shaking ? 'translate-x-1.5' : ''}`}
      >
        {Array.from({ length }).map((_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={`h-3.5 w-3.5 rounded-full border transition-colors duration-150 ${
              index < count
                ? 'border-dash-brand bg-dash-brand dark:border-dash-mint dark:bg-dash-mint'
                : 'border-dash-primary-dark-blue/25 bg-transparent dark:border-white/30'
            }`}
          />
        ))}
      </div>

      <div className="min-h-5 text-center">
        {statusText && (
          <Text
            size={12}
            weight="medium"
            color={waitSecs && waitSecs > 0 || error ? 'red' : 'brand'}
            opacity={waitSecs && waitSecs > 0 || error ? 100 : 60}
          >
            {statusText}
          </Text>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5 w-full max-w-64" role="group" aria-label="PIN keypad">
        {SECURITY_COPY.pinKeypadDigits.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={blocked}
            onClick={() => pressDigit(digit)}
            className="h-12 rounded-2xl border border-dash-primary-dark-blue/10 bg-dash-primary-dark-blue/[0.04] text-lg font-semibold text-dash-primary-dark-blue transition-colors hover:bg-dash-primary-dark-blue/[0.09] active:bg-dash-primary-dark-blue/[0.14] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:active:bg-white/[0.18]"
          >
            {digit}
          </button>
        ))}

        <span aria-hidden="true" />

        <button
          type="button"
          disabled={blocked}
          onClick={() => pressDigit('0')}
          className="h-12 rounded-2xl border border-dash-primary-dark-blue/10 bg-dash-primary-dark-blue/[0.04] text-lg font-semibold text-dash-primary-dark-blue transition-colors hover:bg-dash-primary-dark-blue/[0.09] active:bg-dash-primary-dark-blue/[0.14] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:active:bg-white/[0.18]"
        >
          0
        </button>

        <button
          type="button"
          aria-label="Delete digit"
          disabled={blocked || count === 0}
          onClick={removeDigit}
          className="h-12 rounded-2xl border border-dash-primary-dark-blue/10 bg-dash-primary-dark-blue/[0.04] text-sm font-medium text-dash-primary-dark-blue transition-colors hover:bg-dash-primary-dark-blue/[0.09] active:bg-dash-primary-dark-blue/[0.14] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/10 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:active:bg-white/[0.18]"
        >
          ⌫
        </button>
      </div>
    </div>
  )
}
