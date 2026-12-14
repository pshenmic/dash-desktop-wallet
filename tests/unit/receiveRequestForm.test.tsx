import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import React, { isValidElement, type ReactElement, type ReactNode } from 'react'
import { AmountInputMode } from '../../src/renderer/src/enums/AmountInputMode'
import { RECEIVE_FORM_COPY } from '../../src/renderer/src/constants/receivePage'
import type { ReceiveRequestFormProps } from '../../src/renderer/src/types/ReceiveRequest'
import { formatDuffsAsFiat } from '../../src/renderer/src/utils/fiat'

const harness = vi.hoisted(() => ({
  currency: 'usd',
  rateReady: true,
  rate: 30,
  storage: new Map<string, string>(),
  index: 0,
  states: [] as unknown[],
  callbacks: [] as Array<{ deps: unknown[]; value: unknown }>,
  memos: [] as Array<{ deps: unknown[]; value: unknown }>,
  storeCleanups: new Map<number, () => void>(),
}))

vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useId: () => 'test-id',
  useState: <T,>(initial: T | (() => T)) => {
    const index = harness.index++
    if (!(index in harness.states)) {
      harness.states[index] = typeof initial === 'function' ? (initial as () => T)() : initial
    }
    return [
      harness.states[index],
      (update: T | ((prev: T) => T)) => {
        harness.states[index] = typeof update === 'function'
          ? (update as (prev: T) => T)(harness.states[index] as T)
          : update
      },
    ]
  },
  useCallback: <T,>(callback: T, deps: unknown[]): T => {
    const index = harness.index++
    const previous = harness.callbacks[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      harness.callbacks[index] = { deps, value: callback }
    }
    return harness.callbacks[index].value as T
  },
  useMemo: <T,>(factory: () => T, deps: unknown[]): T => {
    const index = harness.index++
    const previous = harness.memos[index]
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      harness.memos[index] = { deps, value: factory() }
    }
    return harness.memos[index].value as T
  },
  useSyncExternalStore: <T,>(subscribe: (listener: () => void) => () => void, getSnapshot: () => T): T => {
    const index = harness.index++
    if (!harness.storeCleanups.has(index)) {
      harness.storeCleanups.set(index, subscribe(() => {}))
    }
    return getSnapshot()
  },
}))

vi.mock('dash-ui-kit/react', () => ({
  DashLogo: () => React.createElement('svg', { 'data-icon': 'dash-logo' }),
}))

vi.mock('@renderer/components/dash-ui-kit-extended', () => ({
  Button: 'button',
  Text: 'span',
  CurrencySwapIcon: () => React.createElement('svg', { 'data-icon': 'currency-swap' }),
}))

vi.mock('@renderer/hooks/useFiat', () => ({
  useFiat: () => ({
    currency: harness.currency,
    rateReady: harness.rateReady,
    setCurrency: vi.fn(),
    format: (duffs: bigint) => formatDuffsAsFiat(duffs, harness.rate, harness.currency),
  }),
}))

vi.mock('@renderer/hooks/useRates', () => ({
  useRates: () => ({
    rates: harness.rateReady ? { [harness.currency]: harness.rate } : {},
    changes24h: {},
    updatedAt: null,
    stale: false,
  }),
}))

vi.mock('../../src/renderer/src/components/pages/receive/ReceiveAddressPanel', () => ({
  default: ({
    children,
    ...rest
  }: Record<string, unknown> & { children?: ReactNode }) => React.createElement('receive-address-panel', rest, children),
}))

import { setAmountInputMode } from '../../src/renderer/src/hooks/useAmountInputMode'
import ReceiveRequestForm from '../../src/renderer/src/components/pages/receive/ReceiveRequestForm'

type Node = ReactElement<Record<string, unknown>>

function collectNodes(node: ReactNode): Node[] {
  if (Array.isArray(node)) return node.flatMap(collectNodes)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  const resolved = typeof node.type === 'function'
    ? (node.type as (props: Record<string, unknown>) => ReactNode)(node.props)
    : node
  if (resolved !== node) return [node as Node, ...collectNodes(resolved)]
  return [node as Node, ...collectNodes(node.props.children as ReactNode)]
}

function textContent(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textContent).join('')
  if (!isValidElement<Record<string, unknown>>(node)) return ''
  return textContent(node.props.children as ReactNode)
}

function resetHarness(): void {
  harness.index = 0
  harness.states = []
  harness.callbacks = []
  harness.memos = []
  for (const cleanup of harness.storeCleanups.values()) cleanup()
  harness.storeCleanups.clear()
}

function renderForm(overrides: Partial<ReceiveRequestFormProps> = {}): {
  root: ReactElement
  nodes: Node[]
  panel: Node
  amountInput: Node
  buttons: Node[]
} {
  harness.index = 0
  const root = ReceiveRequestForm({
    address: 'yTestAddress',
    kind: 'core',
    label: '',
    amount: '',
    onLabelChange: vi.fn(),
    onAmountChange: vi.fn(),
    onClear: vi.fn(),
    onSubmit: vi.fn(),
    ...overrides,
  })
  const nodes = collectNodes(root)
  const panel = nodes.find(node => node.type === 'receive-address-panel')!
  const amountInput = nodes.find(node => node.type === 'input' && node.props.id === 'test-id-amount')!
  const buttons = nodes.filter(node => node.type === 'button')
  return { root, nodes, panel, amountInput, buttons }
}

describe('ReceiveRequestForm', () => {
  beforeEach(() => {
    vi.stubGlobal('React', React)
    resetHarness()
    harness.currency = 'usd'
    harness.rateReady = true
    harness.rate = 30
    harness.storage.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => harness.storage.get(key) ?? null,
      setItem: (key: string, value: string) => { harness.storage.set(key, value) },
    })
    setAmountInputMode(AmountInputMode.Fiat)
  })

  afterEach(() => {
    resetHarness()
    vi.unstubAllGlobals()
  })

  it('converts fiat input into canonical DASH payment URI and shows Dash equivalent swap button', () => {
    let amount = ''
    const onAmountChange = vi.fn((next: string) => { amount = next })

    let view = renderForm({ amount, label: 'Coffee', onAmountChange })
    expect(view.amountInput.props.placeholder).toBe('0.00')
    expect(view.amountInput.props.value).toBe('')
    expect(view.panel.props.paymentLink).toBe('dash:yTestAddress?label=Coffee')
    expect(view.nodes.some(node => node.type === 'span' && textContent(node) === '$')).toBe(true)

    ;(view.amountInput.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '15' } })
    expect(onAmountChange).toHaveBeenCalledWith('0.5')
    expect(amount).toBe('0.5')

    view = renderForm({ amount, label: 'Coffee', onAmountChange })
    expect(view.amountInput.props.value).toBe('15')
    expect(view.panel.props.amount).toBe('0.5')
    expect(view.panel.props.paymentLink).toBe('dash:yTestAddress?amount=0.5&label=Coffee')

    const headerSwap = view.buttons.find(btn => btn.props['aria-label'] === 'Switch amount input to Dash')!
    expect(textContent(headerSwap)).toBe('~ 0.5 Dash')
  })

  it('clears partial fiat draft ("0.") and canonical amount on Clear', () => {
    let amount = ''
    const onAmountChange = vi.fn((next: string) => { amount = next })
    const onClear = vi.fn(() => { amount = '' })

    let view = renderForm({ amount, onAmountChange, onClear })
    expect(view.buttons.some(btn => textContent(btn) === RECEIVE_FORM_COPY.clearButton)).toBe(false)

    ;(view.amountInput.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '0.' } })
    expect(amount).toBe('')

    view = renderForm({ amount, onAmountChange, onClear })
    expect(view.amountInput.props.value).toBe('0.')
    expect(view.panel.props.paymentLink).toBe('dash:yTestAddress')

    const clearBtn = view.buttons.find(btn => textContent(btn) === RECEIVE_FORM_COPY.clearButton)!
    expect(clearBtn).toBeDefined()
    ;(clearBtn.props.onClick as () => void)()
    expect(onClear).toHaveBeenCalledTimes(1)

    view = renderForm({ amount, onAmountChange, onClear })
    expect(view.amountInput.props.value).toBe('')
    expect(view.buttons.some(btn => textContent(btn) === RECEIVE_FORM_COPY.clearButton)).toBe(false)
  })

  it('switches between Fiat and Dash modes via both the unit switch and header equivalent button', () => {
    let amount = ''
    const onAmountChange = vi.fn((next: string) => { amount = next })

    let view = renderForm({ amount, onAmountChange })
    ;(view.amountInput.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '15' } })
    view = renderForm({ amount, onAmountChange })

    const unitSwitchToDash = view.buttons.find(
      btn => btn.props['aria-label'] === 'Switch amount input to Dash' && textContent(btn) === 'USD',
    )!
    ;(unitSwitchToDash.props.onClick as () => void)()

    view = renderForm({ amount, onAmountChange })
    expect(view.amountInput.props.value).toBe('0.5')
    expect(view.amountInput.props.placeholder).toBe('0')
    expect(view.nodes.some(node => node.type === 'span' && textContent(node) === '$')).toBe(false)

    const fiatSwapBtn = view.buttons.find(
      btn => btn.props['aria-label'] === 'Switch amount input to USD' && textContent(btn) === '~ $15.00',
    )!
    expect(fiatSwapBtn).toBeDefined()
    ;(fiatSwapBtn.props.onClick as () => void)()

    view = renderForm({ amount, onAmountChange })
    expect(view.amountInput.props.value).toBe('15.00')
    expect(view.nodes.some(node => node.type === 'span' && textContent(node) === '$')).toBe(true)
    expect(view.panel.props.paymentLink).toBe('dash:yTestAddress?amount=0.5')
  })

  it('falls back to static Dash unit when exchange rates are unavailable', () => {
    harness.rateReady = false
    const view = renderForm({ amount: '1.5' })
    expect(view.amountInput.props.value).toBe('1.5')
    expect(view.nodes.some(node => node.type === 'span' && textContent(node) === '$')).toBe(false)
    expect(view.buttons.some(btn => String(btn.props['aria-label'] ?? '').includes('Switch amount input'))).toBe(false)
    expect(view.nodes.some(node => node.type === 'span' && textContent(node) === 'Dash')).toBe(true)
  })
})
