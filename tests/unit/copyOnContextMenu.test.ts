import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import React, { isValidElement, type ReactElement, type ReactNode } from 'react'

const harness = vi.hoisted(() => ({
  index: 0,
  states: [] as unknown[],
  refs: [] as Array<{ current: unknown }>,
  refIndex: 0,
  cleanups: [] as Array<() => void>,
  writeText: vi.fn(),
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: <T>(initial: T) => {
    const index = harness.index++
    if (!(index in harness.states)) harness.states[index] = initial
    return [harness.states[index], (value: T) => { harness.states[index] = value }]
  },
  useRef: <T>(initial: T) => {
    const index = harness.refIndex++
    if (!(index in harness.refs)) harness.refs[index] = { current: initial }
    return harness.refs[index]
  },
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect()
    if (typeof cleanup === 'function') harness.cleanups.push(cleanup)
  },
}))
vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  TooltipBubble: 'tooltip-bubble',
}))

import CopyOnContextMenu from '../../src/renderer/src/components/ui/CopyOnContextMenu'
import { CLIPBOARD_COPY, COPY_TOOLTIP_DURATION_MS } from '../../src/renderer/src/constants/clipboard'

function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

function renderComponent(text: string): ReactElement<Record<string, unknown>>[] {
  harness.index = 0
  harness.refIndex = 0
  return elements(CopyOnContextMenu({
    text,
    title: CLIPBOARD_COPY.rightClickCopyUtxo,
    className: 'pointer-events-auto',
    children: text,
  }))
}

describe('CopyOnContextMenu', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('React', React)
    vi.stubGlobal('navigator', { clipboard: { writeText: harness.writeText } })
    harness.states = []
    harness.refs = []
    harness.cleanups = []
    harness.writeText.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('copies the outpoint on right-click, anchors the Copied! bubble to cursor X, and hides it after timeout', () => {
    const outpoint = `${'a'.repeat(64)}:1`
    const initial = renderComponent(outpoint)
    expect(initial.some(node => node.type === 'tooltip-bubble')).toBe(false)

    const span = initial.find(node => node.type === 'span')!
    const preventDefault = vi.fn()
    const stopPropagation = vi.fn()
    const rect = { left: 100, right: 500, top: 200, bottom: 220, width: 400, height: 20 } as DOMRect

    ;(span.props.onContextMenu as (event: unknown) => void)({
      preventDefault,
      stopPropagation,
      clientX: 260,
      currentTarget: { getBoundingClientRect: () => rect },
    })

    expect(preventDefault).toHaveBeenCalledOnce()
    expect(stopPropagation).toHaveBeenCalledOnce()
    expect(harness.writeText).toHaveBeenCalledWith(outpoint)

    const afterCopy = renderComponent(outpoint)
    const bubble = afterCopy.find(node => node.type === 'tooltip-bubble')!
    expect(bubble.props.label).toBe('Copied!')
    expect(bubble.props.animate).toBe(true)
    expect(bubble.props.rect).toMatchObject({ left: 260, right: 260, top: 200, bottom: 220, width: 0, height: 20 })

    vi.advanceTimersByTime(COPY_TOOLTIP_DURATION_MS)
    expect(renderComponent(outpoint).some(node => node.type === 'tooltip-bubble')).toBe(false)
  })

  it('falls back to the element rect when clientX is 0', () => {
    const outpoint = `${'b'.repeat(64)}:0`
    const span = renderComponent(outpoint).find(node => node.type === 'span')!
    const rect = { left: 40, right: 440, top: 80, bottom: 96, width: 400, height: 16 } as DOMRect

    ;(span.props.onContextMenu as (event: unknown) => void)({
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      clientX: 0,
      currentTarget: { getBoundingClientRect: () => rect },
    })

    const bubble = renderComponent(outpoint).find(node => node.type === 'tooltip-bubble')!
    expect(bubble.props.rect).toBe(rect)
  })
})
