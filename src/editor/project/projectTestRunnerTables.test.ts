// The runner's table helpers (projectTestRunner.ts): each must give exactly the table the spread it replaced gave,
// key order included, since a dataset's columns and a part's reads follow from it.
import { describe, expect, it } from 'vitest'
import { layered, picked, steady } from './projectTestRunner'

describe('the runner table helpers', () => {
  const a = { x: 1, y: 2, z: true }
  const b = { y: 3, w: 4 }
  const c = { z: false, v: 5 }

  it('layered is the spread of its tables, key order included', () => {
    const spread = { ...a, ...b, ...c }
    const got = layered<number | boolean>([a, b, c])
    expect(got).toEqual(spread)
    expect(Object.keys(got)).toEqual(Object.keys(spread))
    expect(layered([])).toEqual({})
  })

  it('picked is the spread of its tables under the keys asked for, missing keys left out', () => {
    const spread: Record<string, number | boolean> = { ...a, ...b, ...c }
    const keys = ['w', 'z', 'missing', 'x']
    const got = picked<number | boolean>(keys, [a, b, c])
    expect(got).toEqual({ w: 4, z: false, x: 1 })
    for (const k of keys) expect(Object.hasOwn(got, k)).toBe(Object.hasOwn(spread, k))
  })

  it('steady keeps the last table only when the next holds the same keys, order and values', () => {
    const last = { p: 1, q: false }
    expect(steady(null, last)).toBe(last)
    expect(steady(last, { p: 1, q: false })).toBe(last)
    const others: Record<string, number | boolean>[] = [{ q: false, p: 1 }, { p: 2, q: false }, { p: 1 }, { p: 1, q: false, r: 0 }]
    for (const next of others) expect(steady<number | boolean>(last, next)).toBe(next)
    // NaN holds as NaN, and -0 is not 0
    const nan = { n: NaN }
    expect(steady(nan, { n: NaN })).toBe(nan)
    const zero = { n: 0 }
    const negative = { n: -0 }
    expect(steady(zero, negative)).toBe(negative)
  })
})
