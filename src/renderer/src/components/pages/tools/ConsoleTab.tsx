import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { API } from '@renderer/api'
import type { ConsoleCommandInfoDto, ConsoleExecuteResultDto } from '@renderer/api/types'
import { Button, HighlightedIdentifier, InfoCircleIcon, Text } from '@renderer/components/dash-ui-kit-extended'
import Alert from '@renderer/components/ui/Alert'
import CopyButton from '@renderer/components/ui/CopyButton'
import Modal from '@renderer/components/ui/Modal'
import PasswordField from '@renderer/components/ui/PasswordField'
import { CHIP_ACTION, POPOVER, POPOVER_OPTION, SURFACE_SECTION } from '@renderer/constants/surfaces'
import { CONSOLE_COPY, CONSOLE_LIMITS, CONSOLE_TOKEN_CLASSES } from '@renderer/constants/tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { AlertTone } from '@renderer/enums/AlertTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { ConsoleAuthPromptState, ConsoleEntry, ConsoleEntryKind, ConsoleTabProps } from '@renderer/types/Tools'
import {
  commonCommandPrefix,
  filterConsoleCommands,
  formatConsoleError,
  formatConsoleTranscript,
  holdsSensitiveConsoleInput,
  stepConsoleHistory,
  tokenizeConsoleJson,
} from '@renderer/utils/console'

function createInitialEntries(nextIdRef: React.MutableRefObject<number>): ConsoleEntry[] {
  return [
    { id: nextIdRef.current++, kind: 'welcome', text: CONSOLE_COPY.welcome, isJson: false },
  ]
}

function JsonOutput({ text }: { text: string }): React.JSX.Element {
  const tokens = useMemo(() => tokenizeConsoleJson(text), [text])
  return (
    <pre className={'m-0 whitespace-pre-wrap break-all font-mono leading-[145%] select-text'}>
      {tokens.map((token, index) => (
        <span
          key={index}
          className={token.kind === 'plain' ? undefined : CONSOLE_TOKEN_CLASSES[token.kind]}
        >
          {token.text}
        </span>
      ))}
    </pre>
  )
}

export default function ConsoleTab({ walletId }: ConsoleTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const inputId = useId()
  const passwordId = useId()
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextIdRef = useRef(0)

  const [commands, setCommands] = useState<ConsoleCommandInfoDto[]>([])
  const [entries, setEntries] = useState<ConsoleEntry[]>(() => createInitialEntries(nextIdRef))
  const [history, setHistory] = useState<string[]>([])
  const [historyCursor, setHistoryCursor] = useState<number | null>(null)
  const [line, setLine] = useState('')
  const [fontSize, setFontSize] = useState<number>(CONSOLE_LIMITS.defaultFontSize)
  const [running, setRunning] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [suggestionIndex, setSuggestionIndex] = useState(-1)
  const [dismissSuggestions, setDismissSuggestions] = useState(false)
  const [authPrompt, setAuthPrompt] = useState<ConsoleAuthPromptState | null>(null)
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [copiedOutput, setCopiedOutput] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(copyTimerRef.current), [])

  useEffect(() => {
    let active = true
    API.listConsoleCommands()
      .then((list) => {
        if (active) setCommands(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setAuthPrompt(null)
    setAuthPassword('')
    setAuthError(null)
    setHistoryCursor(null)
    setParseError(null)
  }, [walletId])

  useEffect(() => {
    const el = logRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight })
  }, [entries.length])

  const suggestions = useMemo(
    () => (dismissSuggestions ? [] : filterConsoleCommands(commands, line)),
    [commands, line, dismissSuggestions],
  )

  useEffect(() => {
    setSuggestionIndex(-1)
  }, [line])

  const secret = holdsSensitiveConsoleInput(line)
  const transcript = useMemo(() => formatConsoleTranscript(entries), [entries])

  const handleCopyOutput = (): void => {
    if (entries.length === 0) return
    void navigator.clipboard.writeText(transcript)
    setCopiedOutput(true)
    clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopiedOutput(false), 1200)
  }

  const appendEntry = (kind: ConsoleEntryKind, text: string, isJson = false): void => {
    setEntries((prev) => [...prev, { id: nextIdRef.current++, kind, text, isJson }])
  }

  const clearConsole = (): void => {
    setEntries(createInitialEntries(nextIdRef))
    setParseError(null)
  }

  const recordHistory = (redactedLine: string): void => {
    if (redactedLine === '') return
    setHistory((prev) => {
      const next = prev[prev.length - 1] === redactedLine ? prev : [...prev, redactedLine]
      return next.slice(-CONSOLE_LIMITS.history)
    })
    setHistoryCursor(null)
  }

  const applyResult = (result: ConsoleExecuteResultDto, rawLine: string, echoCommand: boolean): void => {
    if (result.ok) {
      if (result.clear) {
        clearConsole()
        recordHistory(result.redactedLine)
        return
      }
      if (echoCommand) {
        recordHistory(result.redactedLine)
        appendEntry('command', result.redactedLine)
      }
      if (result.value !== '' || result.isJson) {
        appendEntry('reply', result.value, result.isJson)
      }
      setParseError(null)
      return
    }

    if (result.kind === 'parse') {
      setParseError(formatConsoleError(result.message))
      return
    }

    if (result.kind === 'authRequired') {
      if (echoCommand) {
        recordHistory(result.redactedLine)
        appendEntry('command', result.redactedLine)
      }
      setParseError(null)
      setAuthPassword('')
      setAuthError(null)
      setAuthPrompt({
        line: rawLine,
        redactedLine: result.redactedLine,
        message: result.message,
      })
      return
    }

    if (echoCommand) {
      recordHistory(result.redactedLine)
      appendEntry('command', result.redactedLine)
    }
    setParseError(null)
    appendEntry('error', formatConsoleError(result.message, result.code))
  }

  const runLine = async (raw: string): Promise<void> => {
    const trimmed = raw.trim()
    if (running || trimmed === '') return
    setRunning(true)
    setDismissSuggestions(true)
    try {
      const result = await API.executeConsoleCommand(walletId, trimmed)
      applyResult(result, trimmed, true)
      if (result.ok || result.kind !== 'parse') {
        setLine('')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      appendEntry('error', message)
      setLine('')
    } finally {
      setRunning(false)
    }
  }

  const submitAuth = async (): Promise<void> => {
    if (!authPrompt || authSubmitting) return
    if (authPassword === '') {
      setAuthError(CONSOLE_COPY.authRequiredError)
      return
    }
    setAuthSubmitting(true)
    setAuthError(null)
    try {
      const result = await API.executeConsoleCommand(walletId, authPrompt.line, authPassword)
      if (!result.ok && result.code === -14) {
        setAuthError(CONSOLE_COPY.invalidPasswordError)
        return
      }
      setAuthPrompt(null)
      setAuthPassword('')
      applyResult(result, authPrompt.line, false)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setAuthPrompt(null)
      setAuthPassword('')
      appendEntry('error', message)
    } finally {
      setAuthSubmitting(false)
      inputRef.current?.focus()
    }
  }

  const cancelAuth = (): void => {
    setAuthPrompt(null)
    setAuthPassword('')
    setAuthError(null)
    appendEntry('info', CONSOLE_COPY.authCancelled)
    inputRef.current?.focus()
  }

  const applySuggestion = (name: string): void => {
    setLine(`${name} `)
    setDismissSuggestions(true)
    setSuggestionIndex(-1)
    inputRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape' && suggestions.length > 0) {
      event.preventDefault()
      setDismissSuggestions(true)
      setSuggestionIndex(-1)
      return
    }

    if (event.key === 'Tab' && line.trim() !== '' && !/\s/.test(line.trim())) {
      const matches = filterConsoleCommands(commands, line)
      if (matches.length === 1) {
        event.preventDefault()
        applySuggestion(matches[0].name)
        return
      }
      if (matches.length > 1) {
        event.preventDefault()
        const shared = commonCommandPrefix(matches.map((m) => m.name))
        if (shared.length > line.trim().length) {
          setLine(shared)
        }
        setDismissSuggestions(false)
        setSuggestionIndex((prev) => (prev + 1) % matches.length)
        return
      }
    }

    if (suggestions.length > 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      if (event.key === 'ArrowDown') {
        setSuggestionIndex((prev) => (prev + 1) % suggestions.length)
      } else {
        setSuggestionIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
      }
      return
    }

    if (event.key === 'Enter' && suggestionIndex >= 0 && suggestions[suggestionIndex]) {
      event.preventDefault()
      applySuggestion(suggestions[suggestionIndex].name)
      return
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const direction = event.key === 'ArrowUp' ? 'up' : 'down'
      const stepped = stepConsoleHistory(history, historyCursor, direction)
      if (stepped.value !== null) {
        event.preventDefault()
        setHistoryCursor(stepped.nextCursor)
        setLine(stepped.value)
        setDismissSuggestions(true)
      }
      return
    }

    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase()
      if (key === 'l') {
        event.preventDefault()
        clearConsole()
      } else if (key === '+' || key === '=') {
        event.preventDefault()
        setFontSize((prev) => Math.min(prev + 1, CONSOLE_LIMITS.maxFontSize))
      } else if (key === '-') {
        event.preventDefault()
        setFontSize((prev) => Math.max(prev - 1, CONSOLE_LIMITS.minFontSize))
      }
    }
  }

  return (
    <div className={'flex flex-col gap-3'}>
      <div className={'flex flex-wrap items-center justify-between gap-2'}>
        <div className={'flex items-center gap-2'}>
          <span className={'inline-flex items-center rounded-full bg-dash-brand/10 px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-[0.04em] dash-text-primary dark:bg-dash-mint/12'}>
            {network}
          </span>
          <HighlightedIdentifier className={'font-mono! text-xs! break-all text-dash-primary-dark-blue/55 dark:text-white/55'}>
            {walletId}
          </HighlightedIdentifier>
        </div>

        <div className={'flex items-center gap-2'}>
          <div className={'inline-flex items-center gap-1'} role={'group'}>
            <button
              type={'button'}
              aria-label={CONSOLE_COPY.smallerFontLabel}
              disabled={fontSize <= CONSOLE_LIMITS.minFontSize}
              onClick={() => setFontSize((prev) => Math.max(prev - 1, CONSOLE_LIMITS.minFontSize))}
              className={`${CHIP_ACTION} disabled:opacity-35 disabled:cursor-not-allowed`}
            >
              {CONSOLE_COPY.smallerFontText}
            </button>
            <button
              type={'button'}
              aria-label={CONSOLE_COPY.largerFontLabel}
              disabled={fontSize >= CONSOLE_LIMITS.maxFontSize}
              onClick={() => setFontSize((prev) => Math.min(prev + 1, CONSOLE_LIMITS.maxFontSize))}
              className={`${CHIP_ACTION} disabled:opacity-35 disabled:cursor-not-allowed`}
            >
              {CONSOLE_COPY.largerFontText}
            </button>
          </div>
          <button
            type={'button'}
            aria-label={CONSOLE_COPY.copyOutputButton}
            disabled={entries.length === 0}
            onClick={handleCopyOutput}
            className={`${CHIP_ACTION} disabled:opacity-35 disabled:cursor-not-allowed`}
          >
            {copiedOutput ? CONSOLE_COPY.copiedButton : CONSOLE_COPY.copyButton}
          </button>
          <button
            type={'button'}
            onClick={clearConsole}
            className={CHIP_ACTION}
          >
            {CONSOLE_COPY.clearButton}
          </button>
        </div>
      </div>

      <Alert
        tone={AlertTone.Warning}
        icon={<InfoCircleIcon size={16} color={'currentColor'} />}
        title={CONSOLE_COPY.scamWarning}
      />

      <div
        ref={logRef}
        role={'log'}
        aria-live={'polite'}
        aria-label={CONSOLE_COPY.outputLabel}
        tabIndex={0}
        style={{ fontSize: `${fontSize}px` }}
        className={`${SURFACE_SECTION} flex min-h-[22rem] max-h-[52vh] flex-col gap-2.5 overflow-y-auto border border-dash-primary-dark-blue/8 font-mono leading-[150%] dark:border-white/10`}
      >
        {entries.map((entry) => {
          if (entry.kind === 'welcome' || entry.kind === 'info') {
            return (
              <div key={entry.id} className={'text-[0.92em] text-dash-primary-dark-blue/55 dark:text-white/55'}>
                {entry.text}
              </div>
            )
          }
          if (entry.kind === 'command') {
            return (
              <div
                key={entry.id}
                className={'flex items-start gap-2 border-t border-dash-primary-dark-blue/8 pt-2.5 first:border-t-0 first:pt-0 dark:border-white/8'}
              >
                <span aria-hidden={'true'} className={'select-none font-semibold dash-text-primary'}>
                  {'>'}
                </span>
                <span className={'break-all font-medium dash-text-default select-text'}>
                  {entry.text}
                </span>
              </div>
            )
          }
          if (entry.kind === 'error') {
            return (
              <div
                key={entry.id}
                className={'flex items-start justify-between gap-2 rounded-xl bg-rose-500/8 px-3 py-2 text-rose-700 dark:bg-rose-400/12 dark:text-rose-300'}
              >
                <span className={'break-all select-text'}>{entry.text}</span>
                <CopyButton text={entry.text} label={CONSOLE_COPY.copyEntryLabel} className={'shrink-0 opacity-60 hover:opacity-100'} />
              </div>
            )
          }
          return (
            <div key={entry.id} className={'group relative flex items-start justify-between gap-2 pl-4'}>
              <div className={'min-w-0 flex-1 dash-text-default'}>
                {entry.isJson ? (
                  <JsonOutput text={entry.text} />
                ) : (
                  <pre className={'m-0 whitespace-pre-wrap break-all font-mono leading-[145%] select-text'}>
                    {entry.text}
                  </pre>
                )}
              </div>
              <CopyButton
                text={entry.text}
                label={CONSOLE_COPY.copyEntryLabel}
                className={'shrink-0 opacity-0 transition-opacity group-hover:opacity-80 focus:opacity-100'}
              />
            </div>
          )
        })}
      </div>

      <div className={'relative flex flex-col gap-2'}>
        {suggestions.length > 0 && (
          <div
            role={'listbox'}
            aria-label={CONSOLE_COPY.commandLabel}
            className={`${POPOVER} absolute bottom-full left-0 right-0 z-20 mb-2 max-h-60 overflow-y-auto`}
          >
            {suggestions.map((cmd, idx) => {
              const selected = idx === suggestionIndex
              return (
                <button
                  key={cmd.name}
                  type={'button'}
                  role={'option'}
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    applySuggestion(cmd.name)
                  }}
                  className={`${POPOVER_OPTION} flex w-full items-center justify-between gap-4 text-left ${selected ? 'dash-block-accent-10' : ''}`}
                >
                  <span className={'font-mono text-xs font-semibold dash-text-primary'}>
                    {cmd.name}
                  </span>
                  <span className={'truncate font-mono text-[0.6875rem] text-dash-primary-dark-blue/55 dark:text-white/55'}>
                    {cmd.usage}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void runLine(line)
          }}
          className={'flex items-center gap-2.5'}
        >
          <label htmlFor={inputId} className={'sr-only'}>
            {CONSOLE_COPY.commandLabel}
          </label>
          <div className={'flex h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-dash-primary-dark-blue/15 bg-transparent px-4 transition-colors focus-within:border-dash-brand dark:border-white/20 dark:focus-within:border-dash-mint'}>
            <span aria-hidden={'true'} className={'select-none font-mono text-sm font-semibold dash-text-primary'}>
              {'>'}
            </span>
            <input
              ref={inputRef}
              id={inputId}
              type={secret ? 'password' : 'text'}
              value={line}
              placeholder={CONSOLE_COPY.commandPlaceholder}
              autoComplete={'off'}
              autoCapitalize={'off'}
              autoCorrect={'off'}
              spellCheck={false}
              disabled={running}
              aria-invalid={parseError !== null}
              onChange={(e) => {
                setLine(e.target.value)
                setDismissSuggestions(false)
                if (parseError !== null) setParseError(null)
              }}
              onKeyDown={onKeyDown}
              className={'min-w-0 flex-1 bg-transparent font-mono text-xs outline-none dash-text-default placeholder:font-dash-main placeholder:text-sm placeholder:text-dash-primary-dark-blue/40 disabled:opacity-50 dark:placeholder:text-white/40'}
            />
          </div>
          <Button
            type={'submit'}
            variant={'solid'}
            colorScheme={'primary'}
            size={'compact'}
            disabled={running || line.trim() === ''}
            className={'!h-12 shrink-0 !rounded-2xl !px-5 !text-sm !font-medium normal-case!'}
          >
            {running ? CONSOLE_COPY.runningButton : CONSOLE_COPY.runButton}
          </Button>
        </form>

        <div className={'flex flex-wrap items-center justify-between gap-2 px-1'}>
          {parseError ? (
            <span role={'alert'} className={'text-xs font-medium text-rose-600 dark:text-rose-400'}>
              {parseError}
            </span>
          ) : (
            <span className={'text-[0.6875rem] text-dash-primary-dark-blue/55 dark:text-white/55'}>
              {CONSOLE_COPY.hints}
            </span>
          )}
        </div>
      </div>

      <Modal
        open={authPrompt !== null}
        onClose={cancelAuth}
        title={CONSOLE_COPY.authTitle}
        size={ModalSize.Sm}
      >
        <div className={'flex flex-col gap-4 pt-2'}>
          <div className={'flex flex-col gap-1'}>
            <Text reset as={'span'} size={12} weight={'medium'} color={'brand'} opacity={50}>
              {CONSOLE_COPY.authCommandLabel}
            </Text>
            <div className={'rounded-xl bg-dash-primary-dark-blue/5 px-3 py-2 font-mono text-xs break-all dash-text-default dark:bg-white/8'}>
              {authPrompt?.redactedLine}
            </div>
          </div>

          <PasswordField
            id={passwordId}
            label={CONSOLE_COPY.authPasswordLabel}
            value={authPassword}
            onChange={(value) => {
              setAuthPassword(value)
              if (authError) setAuthError(null)
            }}
            onSubmit={() => { void submitAuth() }}
            error={authError}
            disabled={authSubmitting}
            autoFocus
          />

          <div className={'flex items-center justify-end gap-2.5'}>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary-light'}
              size={'compact'}
              onClick={cancelAuth}
              disabled={authSubmitting}
              className={'!h-10 !rounded-xl !px-4 !text-sm normal-case!'}
            >
              {CONSOLE_COPY.authCancel}
            </Button>
            <Button
              type={'button'}
              variant={'solid'}
              colorScheme={'primary'}
              size={'compact'}
              onClick={() => { void submitAuth() }}
              disabled={authSubmitting || authPassword === ''}
              className={'!h-10 !rounded-xl !px-4 !text-sm normal-case!'}
            >
              {CONSOLE_COPY.authConfirm}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
