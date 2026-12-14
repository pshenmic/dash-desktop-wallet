import { describe, it, expect } from 'vitest'
import { cssColorToHex } from '../../src/renderer/src/utils/cssColor'

describe('cssColorToHex', () => {
  it('converts rgb() values to lowercase #rrggbb', () => {
    expect(cssColorToHex('rgb(255, 255, 255)')).toBe('#ffffff')
    expect(cssColorToHex('rgb(12, 28, 51)')).toBe('#0c1c33')
    expect(cssColorToHex('rgb(0, 5, 15)')).toBe('#00050f')
  })

  it('converts space-separated CSS Color 4 rgb() and percentage channels', () => {
    expect(cssColorToHex('rgb(12 28 51)')).toBe('#0c1c33')
    expect(cssColorToHex('rgb(12 28 51 / 0.8)')).toBe('#0c1c33')
    expect(cssColorToHex('rgb(100% 0% 50%)')).toBe('#ff0080')
  })

  it('converts rgba() when non-transparent and returns null when alpha is 0', () => {
    expect(cssColorToHex('rgba(12, 28, 51, 1)')).toBe('#0c1c33')
    expect(cssColorToHex('rgba(255, 255, 255, 0.5)')).toBe('#ffffff')
    expect(cssColorToHex('rgba(0, 0, 0, 0)')).toBeNull()
    expect(cssColorToHex('rgb(12 28 51 / 0)')).toBeNull()
    expect(cssColorToHex('transparent')).toBeNull()
  })

  it('converts color(srgb ...) values', () => {
    expect(cssColorToHex('color(srgb 1 1 1)')).toBe('#ffffff')
    expect(cssColorToHex('color(srgb 0.0470588 0.109804 0.2)')).toBe('#0c1c33')
    expect(cssColorToHex('color(srgb 1 0 0 / 0)')).toBeNull()
  })

  it('normalizes hex inputs and rejects invalid strings', () => {
    expect(cssColorToHex('#FFF')).toBe('#ffffff')
    expect(cssColorToHex('#0C1C33')).toBe('#0c1c33')
    expect(cssColorToHex('#0c1c3380')).toBe('#0c1c33')
    expect(cssColorToHex('#00000000')).toBeNull()
    expect(cssColorToHex('')).toBeNull()
    expect(cssColorToHex('not-a-color')).toBeNull()
  })
})
