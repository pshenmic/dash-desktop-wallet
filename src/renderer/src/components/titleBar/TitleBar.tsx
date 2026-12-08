import { useCallback, useEffect, useRef, useState } from 'react'
import { DashLogo } from 'dash-ui-kit/react'
import {
  TITLE_BAR_HEIGHT_CSS,
  TITLE_BAR_LEFT_PADDING_CSS,
  TITLE_BAR_RIGHT_PADDING_CSS,
  TITLE_BAR_ROOT_CLASS,
  TITLE_BAR_ZERO_HEIGHT_CSS,
} from '@renderer/constants/appMenu'
import { useResolvedTheme } from '@renderer/hooks/useThemeController'
import { getZoomFactor } from '@renderer/hooks/useZoomController'
import type { AppMenuId, AppMenuModel, TitleBarColors } from '@renderer/types/AppMenu'
import { parseMnemonicLabel } from '@renderer/utils/appMenu'
import { cssColorToHex } from '@renderer/utils/cssColor'
import TitleBarMenuButton from './TitleBarMenuButton'

export default function TitleBar(): React.JSX.Element | null {
  const [model, setModel] = useState<AppMenuModel | null>(null)
  const [activeMenuId, setActiveMenuId] = useState<AppMenuId | null>(null)
  const [altHeld, setAltHeld] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)
  const resolvedTheme = useResolvedTheme()

  const titleBarRef = useRef<HTMLElement | null>(null)
  const buttonRefs = useRef<Partial<Record<AppMenuId, HTMLButtonElement | null>>>({})
  const popupOpenRef = useRef(false)
  const altAloneRef = useRef(false)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const lastSentColorsRef = useRef<TitleBarColors | null>(null)

  useEffect(() => {
    let cancelled = false
    window.appMenu?.getModel()
      .then((nextModel) => {
        if (!cancelled) setModel(nextModel)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const customTitleBar = model?.customTitleBar === true

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty(
      '--titlebar-h',
      customTitleBar ? TITLE_BAR_HEIGHT_CSS : TITLE_BAR_ZERO_HEIGHT_CSS,
    )
    return () => {
      root.style.setProperty('--titlebar-h', TITLE_BAR_ZERO_HEIGHT_CSS)
    }
  }, [customTitleBar])

  useEffect(() => {
    if (!customTitleBar || !titleBarRef.current) return
    const el = titleBarRef.current

    const syncColors = (): void => {
      const style = getComputedStyle(el)
      const color = cssColorToHex(style.backgroundColor)
      const symbolColor = cssColorToHex(style.color)
      if (!color || !symbolColor) return
      const prev = lastSentColorsRef.current
      if (prev && prev.color === color && prev.symbolColor === symbolColor) return
      lastSentColorsRef.current = { color, symbolColor }
      void window.appMenu?.setTitleBarColors({ color, symbolColor })
    }

    syncColors()
    const rafId = requestAnimationFrame(syncColors)
    // ThemeController toggles .dark on <html>; observing class catches changes even if effect order shifts.
    const observer = new MutationObserver(syncColors)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [customTitleBar, resolvedTheme])

  const restoreFocus = useCallback((): void => {
    const active = document.activeElement
    if (!titleBarRef.current?.contains(active)) {
      previousFocusRef.current = null
      return
    }
    const prev = previousFocusRef.current
    previousFocusRef.current = null
    if (prev?.isConnected) {
      prev.focus()
    }
    if (titleBarRef.current.contains(document.activeElement) && active instanceof HTMLElement) {
      active.blur()
    }
  }, [])

  const openMenu = useCallback(async (id: AppMenuId): Promise<void> => {
    if (popupOpenRef.current) return
    const buttonEl = buttonRefs.current[id]
    if (!buttonEl || !window.appMenu) return

    const active = document.activeElement
    if (!titleBarRef.current?.contains(active)) {
      previousFocusRef.current = active instanceof HTMLElement ? active : null
    }

    const rect = buttonEl.getBoundingClientRect()
    const zoom = getZoomFactor()
    const x = Math.round(rect.left * zoom)
    const y = Math.round(rect.bottom * zoom)

    popupOpenRef.current = true
    setActiveMenuId(id)
    setAltHeld(false)
    altAloneRef.current = false
    try {
      await window.appMenu.popup(id, x, y)
    } finally {
      popupOpenRef.current = false
      setActiveMenuId(null)
      restoreFocus()
    }
  }, [restoreFocus])

  const items = model?.items ?? []

  useEffect(() => {
    if (!customTitleBar || items.length === 0) return

    const onKeyDown = (event: KeyboardEvent): void => {
      if (popupOpenRef.current) return

      if (event.key === 'Alt') {
        if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          setAltHeld(true)
          altAloneRef.current = true
        }
        return
      }

      if (event.altKey) {
        altAloneRef.current = false
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.repeat) {
          const pressed = event.key.toLowerCase()
          const matched = items.find((item) => parseMnemonicLabel(item.label).mnemonic === pressed)
          if (matched) {
            event.preventDefault()
            setAltHeld(false)
            void openMenu(matched.id)
          }
        }
        return
      }

      altAloneRef.current = false
    }

    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.key !== 'Alt') return
      setAltHeld(false)
      if (!altAloneRef.current || popupOpenRef.current) return
      altAloneRef.current = false
      event.preventDefault()

      const active = document.activeElement
      if (titleBarRef.current?.contains(active)) {
        restoreFocus()
        return
      }

      previousFocusRef.current = active instanceof HTMLElement ? active : null
      buttonRefs.current[items[0].id]?.focus()
    }

    const clearAlt = (): void => {
      setAltHeld(false)
      altAloneRef.current = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clearAlt)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clearAlt)
    }
  }, [customTitleBar, items, openMenu, restoreFocus])

  const focusButtonAt = useCallback((index: number): void => {
    const item = items[index]
    if (!item) return
    buttonRefs.current[item.id]?.focus()
  }, [items])

  const handleButtonKeyDown = useCallback((
    index: number,
    id: AppMenuId,
    event: React.KeyboardEvent<HTMLButtonElement>,
  ): void => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      focusButtonAt((index + 1) % items.length)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusButtonAt((index - 1 + items.length) % items.length)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      focusButtonAt(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      focusButtonAt(items.length - 1)
      return
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault()
      void openMenu(id)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      restoreFocus()
    }
  }, [focusButtonAt, items.length, openMenu, restoreFocus])

  if (!customTitleBar) return null

  const showMnemonic = altHeld || focusedIndex !== null || activeMenuId !== null

  return (
    <header
      ref={titleBarRef}
      className={TITLE_BAR_ROOT_CLASS}
      style={{
        height: TITLE_BAR_HEIGHT_CSS,
        paddingLeft: TITLE_BAR_LEFT_PADDING_CSS,
        paddingRight: TITLE_BAR_RIGHT_PADDING_CSS,
      }}
    >
      <div className="flex h-full min-w-0 items-center gap-2 pl-3">
        <DashLogo size={18} containerClassName="shrink-0" />
        <nav
          aria-label="Application menu"
          role="menubar"
          onMouseDown={() => {
            const active = document.activeElement
            if (!titleBarRef.current?.contains(active)) {
              previousFocusRef.current = active instanceof HTMLElement ? active : null
            }
          }}
          className="flex h-full items-center gap-0.5 [-webkit-app-region:no-drag]"
        >
          {items.map((item, index) => (
            <TitleBarMenuButton
              key={item.id}
              item={item}
              active={activeMenuId === item.id}
              showMnemonic={showMnemonic}
              buttonRef={(el) => { buttonRefs.current[item.id] = el }}
              onOpen={(id) => { void openMenu(id) }}
              onFocus={() => setFocusedIndex(index)}
              onBlur={() => setFocusedIndex((current) => (current === index ? null : current))}
              onKeyDown={(event) => handleButtonKeyDown(index, item.id, event)}
            />
          ))}
        </nav>
      </div>
    </header>
  )
}
