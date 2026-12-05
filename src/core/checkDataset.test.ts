// scripts/wtp/check-dataset.mjs: each rule kind passes on a synthetic CSV that meets it and fails on one that does
// not, for WTP-B's kinds and for the works' units and kinds (docs/wtp3/contract.md §10.5). The CSVs are built here,
// one row a second, in the layout test-project's --csv writes.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

interface Result { name: string; kind: string; status: 'pass' | 'fail' | 'skip'; detail: string }
type Rule = Record<string, unknown>

const scriptPath = fileURLToPath(new URL('../../scripts/wtp/check-dataset.mjs', import.meta.url))
// @ts-expect-error - a plain .mjs script, untyped
const mod = (await import('../../scripts/wtp/check-dataset.mjs')) as {
  checkDataset: (text: string, rules: { rules: Rule[] }) => { results: Result[]; pass: boolean }
}

/**
 * Builds a CSV from per-row functions of time.
 * In: the row count and { column: (t) => value }, where a value is a number, a boolean (written 1 / 0) or null
 * (written empty). Out: the CSV text with a t column first and a label column last.
 * Example: csv(10, { LT301: (t) => 60 + t }) is ten rows of a rising level.
 */
function csv(rows: number, cols: Record<string, (t: number) => number | boolean | null>): string {
  const names = Object.keys(cols)
  const lines = [['t', ...names, 'label'].join(',')]
  for (let t = 0; t < rows; t++) {
    const cells = names.map((n) => {
      const v = cols[n]!(t)
      return v === null ? '' : typeof v === 'boolean' ? (v ? '1' : '0') : String(v)
    })
    lines.push([String(t), ...cells, 'normal'].join(','))
  }
  return lines.join('\n') + '\n'
}

/**
 * Checks one rule against a CSV and returns its result.
 * In: the CSV text and the rule. Out: the single result.
 * Example: one(csv(...), { kind: 'fallsBetween', ... }).status is 'pass' or 'fail'.
 */
function one(text: string, rule: Rule): Result {
  return mod.checkDataset(text, { rules: [rule] }).results[0]!
}

describe('fractionOfTime', () => {
  const rule = { kind: 'fractionOfTime', tag: 'P101_SPEED_SP', op: '<', value: 95, minFraction: 0.95, from: 10 }
  it('passes when the speed is below 95 % on 96 % of the window', () => {
    // rows 10..109: 4 of 100 at 100 %
    expect(one(csv(110, { P101_SPEED_SP: (t) => (t >= 50 && t < 54 ? 100 : 80) }), rule).status).toBe('pass')
  })
  it('fails when it is below 95 % on only 90 % of the window', () => {
    expect(one(csv(110, { P101_SPEED_SP: (t) => (t >= 50 && t < 60 ? 100 : 80) }), rule).status).toBe('fail')
  })
  it('counts only the rows where `when` holds', () => {
    const text = csv(110, { P101_SPEED_SP: (t) => (t < 60 ? 100 : 80), P101_RUNNING: (t) => t >= 60 })
    expect(one(text, { ...rule, when: { tag: 'P101_RUNNING', op: '==', value: true } }).status).toBe('pass')
  })
})

describe('risesAcross', () => {
  const rule = { kind: 'risesAcross', tag: 'DPT201', at: [20, 40, 60, 80], strictly: true, window: 6 }
  it('passes when each post-backwash value is above the last', () => {
    expect(one(csv(100, { DPT201: (t) => 0.2 + 0.01 * Math.floor(t / 20) }), rule).status).toBe('pass')
  })
  it('fails when one run comes back lower', () => {
    const r = one(csv(100, { DPT201: (t) => (t >= 58 && t < 70 ? 0.15 : 0.2 + 0.01 * Math.floor(t / 20)) }), rule)
    expect(r.status).toBe('fail')
    expect(r.detail).toContain('did not rise at 60s')
  })
})

describe('withinAcross', () => {
  const rule = { kind: 'withinAcross', tag: 'DPT201', at: [20, 40, 60], relTolerance: 0.05 }
  it('passes when every value is within 5 % of the first', () => {
    expect(one(csv(80, { DPT201: (t) => 0.2 + 0.0001 * t }), rule).status).toBe('pass')
  })
  it('fails when one drifts 10 %', () => {
    expect(one(csv(80, { DPT201: (t) => (t >= 60 ? 0.22 : 0.2) }), rule).status).toBe('fail')
  })
})

describe('fallsBetween', () => {
  const rule = { kind: 'fallsBetween', tag: 'DPT201', t1: 20, t2: 70, minDrop: 0.1 }
  it('passes when DPT201 falls 30 % after the temperature step', () => {
    expect(one(csv(80, { DPT201: (t) => (t < 50 ? 0.3 : 0.21) }), rule).status).toBe('pass')
  })
  it('fails when it falls by less than minDrop', () => {
    expect(one(csv(80, { DPT201: (t) => (t < 50 ? 0.3 : 0.29) }), rule).status).toBe('fail')
  })
  it('fails when it rises', () => {
    expect(one(csv(80, { DPT201: (t) => (t < 50 ? 0.3 : 0.4) }), { ...rule, minDrop: undefined }).status).toBe('fail')
  })
})

describe('order', () => {
  const rule = {
    kind: 'order',
    first: { tag: 'TRUTH_CAVITATION', op: '>', value: 0.05 },
    then: { tag: 'ALM_P101_NOFLOW', op: '==', value: true },
    within: 30,
  }
  it('passes when cavitation starts before the no-flow alarm', () => {
    const text = csv(100, { TRUTH_CAVITATION: (t) => (t >= 40 ? 0.3 : 0), ALM_P101_NOFLOW: (t) => t >= 55 })
    expect(one(text, rule).status).toBe('pass')
  })
  it('fails when the alarm comes first', () => {
    const text = csv(100, { TRUTH_CAVITATION: (t) => (t >= 60 ? 0.3 : 0), ALM_P101_NOFLOW: (t) => t >= 55 })
    expect(one(text, rule).status).toBe('fail')
  })
  it('fails when the gap is longer than within', () => {
    const text = csv(100, { TRUTH_CAVITATION: (t) => (t >= 10 ? 0.3 : 0), ALM_P101_NOFLOW: (t) => t >= 55 })
    expect(one(text, rule).detail).toContain('allowed 30 s')
  })
  it('fails when `then` never starts', () => {
    const text = csv(100, { TRUTH_CAVITATION: (t) => (t >= 10 ? 0.3 : 0), ALM_P101_NOFLOW: () => false })
    expect(one(text, rule).status).toBe('fail')
  })
  it('pairs each start of `then` with its own `first` (XV-202 closes before XV-201 opens, each backwash)', () => {
    const xv = {
      first: { tag: 'XV202_OPEN', op: '==', value: false },
      then: { tag: 'XV201_OPEN', op: '==', value: true },
      kind: 'order',
      within: 5,
    }
    // two backwashes: XV-201 shut 10-30 and 50-70, XV-202 open 20-29 and 60-69
    const good = csv(90, {
      XV201_OPEN: (t) => !((t >= 10 && t < 30) || (t >= 50 && t < 70)),
      XV202_OPEN: (t) => (t >= 20 && t < 29) || (t >= 60 && t < 69),
    })
    expect(one(good, xv).status).toBe('pass')
    // the second time XV-202 stays open past the reopening of XV-201
    const bad = csv(90, {
      XV201_OPEN: (t) => !((t >= 10 && t < 30) || (t >= 50 && t < 70)),
      XV202_OPEN: (t) => (t >= 20 && t < 29) || (t >= 60 && t < 75),
    })
    expect(one(bad, xv).status).toBe('fail')
  })
})

describe('whileThen', () => {
  const rule = { kind: 'whileThen', when: { tag: 'XV202_OPEN', op: '==', value: true }, then: { tag: 'XV201_OPEN', op: '==', value: false } }
  it('passes when XV-201 is shut whenever XV-202 is open', () => {
    expect(one(csv(60, { XV202_OPEN: (t) => t >= 20 && t < 30, XV201_OPEN: (t) => !(t >= 15 && t < 35) }), rule).status).toBe('pass')
  })
  it('fails when both are open together', () => {
    expect(one(csv(60, { XV202_OPEN: (t) => t >= 20 && t < 30, XV201_OPEN: (t) => !(t >= 15 && t < 25) }), rule).status).toBe('fail')
  })
  it('fails when `when` never holds, since nothing was tested', () => {
    expect(one(csv(60, { XV202_OPEN: () => false, XV201_OPEN: () => true }), rule).status).toBe('fail')
  })
  it('takes a list of conditions in `when`', () => {
    const r = {
      kind: 'whileThen',
      when: [{ tag: 'P101_RUNNING', op: '==', value: true }, { tag: 'FT101', op: '<', value: 25 }],
      then: { tag: 'TRUTH_FT101', op: '>', value: 50 },
    }
    const misread = csv(60, { P101_RUNNING: (t) => t < 50, FT101: (t) => (t >= 30 ? 20 : 120), TRUTH_FT101: (t) => (t >= 50 ? 0 : 110) })
    expect(one(misread, r).status).toBe('pass')
    const real = csv(60, { P101_RUNNING: (t) => t < 50, FT101: (t) => (t >= 30 ? 20 : 120), TRUTH_FT101: (t) => (t >= 30 ? 20 : 110) })
    expect(one(real, r).status).toBe('fail')
  })
})

describe('massBalance', () => {
  // a 1000 L tank at 50 %, 120 l/min in, 60 l/min out and 30 l/min overflow: +30 l/min = +0.5 L a second
  const rule = {
    kind: 'massBalance',
    volumes: [{ tag: 'LEVEL', capacityL: 1000 }],
    inflows: ['QIN'],
    outflows: ['QOUT', 'OVERFLOW'],
    tolerance: 0.001,
  }
  const flows = { QIN: () => 120, QOUT: () => 60, OVERFLOW: () => 30 }
  it('passes when the level follows the net flow', () => {
    expect(one(csv(600, { LEVEL: (t) => 50 + (0.5 * t) / 10, ...flows }), rule).status).toBe('pass')
  })
  it('fails when water vanishes (the overflow is not reported)', () => {
    expect(one(csv(600, { LEVEL: (t) => 50 + (0.5 * t) / 10, ...flows, OVERFLOW: () => 0 }), rule).status).toBe('fail')
  })
  it('takes a volume in litres', () => {
    const r = { ...rule, volumes: [{ tag: 'VOL', unit: 'L' }] }
    expect(one(csv(600, { VOL: (t) => 500 + 0.5 * t, ...flows }), r).status).toBe('pass')
  })
})

// contract §10.5: the works' units and the new kinds. Each passes on a CSV that meets it and fails on one that does not.
describe('massBalance units (§10.5)', () => {
  // a 50 m³ tank, 36 m³/h in and 18 m³/h out: +18 m³/h = +0.005 m³ a second
  const rule = {
    kind: 'massBalance',
    flowUnit: 'm3/h',
    volumes: [{ tag: 'TRUTH_T301_VOLUME', unit: 'm3' }],
    inflows: ['TRUTH_FT301'],
    outflows: ['TRUTH_FT502'],
    tolerance: 0.001,
  }
  const cols = { TRUTH_T301_VOLUME: (t: number) => 50 + 0.005 * t, TRUTH_FT301: () => 36, TRUTH_FT502: () => 18 }
  it('passes with m³/h flows and an m³ volume', () => {
    expect(one(csv(600, cols), rule).status).toBe('pass')
  })
  it('fails when the same m³/h flows are read as the default L/min (out by 60)', () => {
    expect(one(csv(600, cols), { ...rule, flowUnit: undefined }).status).toBe('fail')
  })
  it('fails when the m³ volume is read as litres', () => {
    expect(one(csv(600, cols), { ...rule, volumes: [{ tag: 'TRUTH_T301_VOLUME' }] }).status).toBe('fail')
  })
  it('lets an entry override the flow unit (a dosing pump in L/h)', () => {
    // a 1000 L day tank losing 3.6 L/h: −0.001 L a second
    const r = { ...rule, volumes: [{ tag: 'TRUTH_T102_VOLUME', unit: 'L' }], inflows: [], outflows: [{ tag: 'TRUTH_P102_DELIVERY', unit: 'L/h' }] }
    const text = csv(600, { TRUTH_T102_VOLUME: (t) => 1000 - 0.001 * t, TRUTH_P102_DELIVERY: () => 3.6 })
    expect(one(text, r).status).toBe('pass')
    expect(one(text, { ...r, outflows: ['TRUTH_P102_DELIVERY'] }).status).toBe('fail')
  })
  it('reports the volumes in litres, and toleranceL stays in litres', () => {
    // 1 m³ goes missing over the run: the error is 1000 L
    const leaky = csv(600, { ...cols, TRUTH_T301_VOLUME: (t) => 50 + 0.005 * t - (t >= 300 ? 1 : 0) })
    const r = one(leaky, rule)
    expect(r.status).toBe('fail')
    expect(r.detail).toContain('error 1000 L')
    expect(one(leaky, { ...rule, toleranceL: 1001 }).status).toBe('pass')
  })
  it('fails, naming it, on an unknown unit', () => {
    expect(one(csv(10, cols), { ...rule, flowUnit: 'gpm' }).detail).toContain('unknown flow unit')
    expect(one(csv(10, cols), { ...rule, volumes: [{ tag: 'TRUTH_T301_VOLUME', unit: 'gal' }] }).detail).toContain('unknown volume unit')
  })
})

/** A wash cycle every 30 s for the anchored kinds: step 3 at 10–14 s of each cycle, back to 0 at 20 s. */
const washStep = (t: number): number => {
  const c = t % 30
  return c < 10 ? 0 : c < 15 ? 3 : c < 20 ? 8 : 0
}

describe('countStarts', () => {
  const rule = { kind: 'countStarts', when: { tag: 'PLC02::BW_STEP_A', op: '==', value: 3 } }
  it('counts each time the condition starts (three washes)', () => {
    const r = one(csv(90, { 'PLC02::BW_STEP_A': washStep }), { ...rule, min: 1 })
    expect(r.status).toBe('pass')
    expect(r.detail).toContain('started 3 time(s)')
  })
  it('fails outside [min, max]', () => {
    expect(one(csv(90, { 'PLC02::BW_STEP_A': washStep }), { ...rule, min: 4 }).status).toBe('fail')
    expect(one(csv(90, { 'PLC02::BW_STEP_A': washStep }), { ...rule, max: 2 }).status).toBe('fail')
  })
  it('does not count a condition that already holds on the first row, as order does not', () => {
    expect(one(csv(30, { P101_ROTATING: (t) => t < 5 }), { kind: 'countStarts', when: { tag: 'P101_ROTATING', op: '==', value: true }, max: 0 }).status).toBe('pass')
  })
  it('counts only inside [from, to]', () => {
    expect(one(csv(90, { 'PLC02::BW_STEP_A': washStep }), { ...rule, from: 35, min: 2, max: 2 }).status).toBe('pass')
  })
})

describe('stdev', () => {
  const rule = { kind: 'stdev', tag: 'P101A_SPEED_SP', max: 3 }
  it('passes when the population standard deviation is under max (±1 around 75: σ 1)', () => {
    const r = one(csv(100, { P101A_SPEED_SP: (t) => 75 + (t % 2 === 0 ? 1 : -1) }), rule)
    expect(r.status).toBe('pass')
    expect(r.detail).toContain('standard deviation 1 ')
  })
  it('fails when it is over max', () => {
    expect(one(csv(100, { P101A_SPEED_SP: (t) => 75 + (t % 2 === 0 ? 5 : -5) }), rule).status).toBe('fail')
  })
  it('fails under min, and reads only the rows where `when` holds', () => {
    const text = csv(100, { X: (t) => (t < 50 ? 10 * (t % 2) : 3), ON: (t) => t >= 50 })
    expect(one(text, { kind: 'stdev', tag: 'X', min: 1 }).status).toBe('pass')
    expect(one(text, { kind: 'stdev', tag: 'X', min: 1, when: { tag: 'ON', op: '==', value: true } }).status).toBe('fail')
  })
})

describe('risesAcrossStarts, fallsAcrossStarts and withinAcrossStarts', () => {
  // the anchor: BW_STEP_A returning to 0 (leaving step 9) at 20, 50, 80 s; DPT202A sampled 5 s after
  const anchor = { tag: 'PLC02::BW_STEP_A', op: '==', value: 0 }
  const base = { tag: 'PLC02::DPT202A', anchor, offset: 5, window: 2 }
  const rising = csv(100, { 'PLC02::BW_STEP_A': washStep, 'PLC02::DPT202A': (t) => 0.05 + 0.01 * Math.floor(t / 30) })
  it('rises: passes when each post-wash sample is above the last', () => {
    const r = one(rising, { kind: 'risesAcrossStarts', ...base })
    expect(r.status).toBe('pass')
    expect(r.detail).toContain('20s+5')
  })
  it('rises: fails when one wash comes back lower, naming the start', () => {
    const text = csv(100, { 'PLC02::BW_STEP_A': washStep, 'PLC02::DPT202A': (t) => (t >= 70 ? 0.04 : 0.05 + 0.01 * Math.floor(t / 30)) })
    const r = one(text, { kind: 'risesAcrossStarts', ...base })
    expect(r.status).toBe('fail')
    expect(r.detail).toContain('did not rise after the start at 80s')
  })
  it('fails with fewer starts than minStarts (default 3)', () => {
    expect(one(rising, { kind: 'risesAcrossStarts', ...base, to: 60 }).status).toBe('fail')
    expect(one(rising, { kind: 'risesAcrossStarts', ...base, to: 60, minStarts: 2 }).status).toBe('pass')
  })
  it('falls: passes when the samples fall (PT206 with a clogging inlet filter) and fails when they rise', () => {
    const falling = csv(100, { 'PLC02::BW_STEP_A': washStep, 'PLC02::PT206': (t) => -20 - 5 * Math.floor(t / 30) })
    const r = { kind: 'fallsAcrossStarts', ...base, tag: 'PLC02::PT206' }
    expect(one(falling, r).status).toBe('pass')
    const flat = csv(100, { 'PLC02::BW_STEP_A': washStep, 'PLC02::PT206': () => -20 })
    expect(one(flat, r).status).toBe('fail')
    expect(one(flat, { ...r, strictly: false }).status).toBe('pass')
  })
  it('within: passes within relTolerance of the first sample and fails outside it', () => {
    const r = { kind: 'withinAcrossStarts', ...base, relTolerance: 0.05 }
    expect(one(csv(100, { 'PLC02::BW_STEP_A': washStep, 'PLC02::DPT202A': (t) => 0.05 + 0.00001 * t }), r).status).toBe('pass')
    expect(one(rising, r).status).toBe('fail')
  })
  it('reads the anchor column, so a missing anchor is reported missing', () => {
    const r = one(csv(10, { 'PLC02::DPT202A': () => 0.1 }), { kind: 'risesAcrossStarts', ...base })
    expect(r.detail).toContain('PLC02::BW_STEP_A')
  })
})

describe('atStarts and `any` conditions', () => {
  // each drain-down (step 3) must follow a permit, normal or urgent, held on the row before
  const rule = {
    kind: 'atStarts',
    anchor: { tag: 'PLC02::BW_STEP_A', op: '==', value: 3 },
    offset: -1,
    then: { any: [{ tag: 'PLC02::RX03_BW_PERMIT', op: '==', value: true }, { tag: 'PLC02::RX03_BW_PERMIT_URGENT', op: '==', value: true }] },
  }
  it('passes when one of the permits held before each start', () => {
    const text = csv(90, { 'PLC02::BW_STEP_A': washStep, 'PLC02::RX03_BW_PERMIT': (t) => t < 60, 'PLC02::RX03_BW_PERMIT_URGENT': (t) => t >= 60 })
    expect(one(text, rule).status).toBe('pass')
  })
  it('fails when neither held before a start', () => {
    const text = csv(90, { 'PLC02::BW_STEP_A': washStep, 'PLC02::RX03_BW_PERMIT': (t) => t < 60, 'PLC02::RX03_BW_PERMIT_URGENT': () => false })
    const r = one(text, rule)
    expect(r.status).toBe('fail')
    expect(r.detail).toContain('started at 70s')
  })
  it('fails when the anchor never starts', () => {
    const text = csv(30, { 'PLC02::BW_STEP_A': () => 0, 'PLC02::RX03_BW_PERMIT': () => true, 'PLC02::RX03_BW_PERMIT_URGENT': () => true })
    expect(one(text, rule).status).toBe('fail')
  })
})

describe('conditions on another column and on a change', () => {
  it('compares with scale × another column + offset on the same row (FT101 within 10 % of FLOW_SP)', () => {
    const r = {
      kind: 'whileThen',
      when: { tag: 'P101_ROTATING', op: '==', value: true },
      then: [{ tag: 'FT101', op: '<=', value: { tag: 'FLOW_SP', scale: 1.1 } }, { tag: 'FT101', op: '>=', value: { tag: 'FLOW_SP', scale: 0.9 } }],
    }
    const good = csv(60, { P101_ROTATING: (t) => t >= 20 && t < 42, FLOW_SP: () => 32, FT101: (t) => 32 + (t % 3) })
    expect(one(good, r).status).toBe('pass')
    const bad = csv(60, { P101_ROTATING: (t) => t >= 20 && t < 42, FLOW_SP: () => 32, FT101: (t) => (t === 30 ? 38 : 32) })
    const res = one(bad, r)
    expect(res.status).toBe('fail')
    expect(res.detail).toContain('1.1 x FLOW_SP')
    const offset = { kind: 'whileThen', when: r.when, then: { tag: 'FT101', op: '<=', value: { tag: 'FLOW_SP', offset: 6 } } }
    expect(one(bad, offset).status).toBe('pass')
  })
  it('compares the change over `change` seconds (wear flat while the machine is stopped)', () => {
    const r = {
      kind: 'whileThen',
      when: { tag: 'P101B_RUNNING', op: '==', value: false },
      then: { tag: 'TRUTH_P101B_BEARING', change: 1, op: '<=', value: 1e-6 },
      from: 1,
    }
    // B runs 20–40 s, wearing 0.001 a second only while it runs
    const wear = (t: number): number => 0.001 * Math.max(0, Math.min(t, 40) - 20)
    const good = csv(60, { P101B_RUNNING: (t) => t >= 20 && t <= 40, TRUTH_P101B_BEARING: wear })
    expect(one(good, r).status).toBe('pass')
    const bad = csv(60, { P101B_RUNNING: (t) => t >= 20 && t <= 40, TRUTH_P101B_BEARING: (t) => 0.001 * t })
    expect(one(bad, r).status).toBe('fail')
  })
})

describe('sequence', () => {
  const rule = { kind: 'sequence', tag: 'TRUTH_P101A_HEALTH', values: [0, 1, 2] }
  it('passes when the label goes 0, 1, 2', () => {
    expect(one(csv(90, { TRUTH_P101A_HEALTH: (t) => (t < 30 ? 0 : t < 60 ? 1 : 2) }), rule).status).toBe('pass')
  })
  it('fails when it goes back, skips a state or stops short', () => {
    expect(one(csv(90, { TRUTH_P101A_HEALTH: (t) => (t < 30 ? 0 : t < 40 ? 1 : t < 50 ? 0 : t < 60 ? 1 : 2) }), rule).status).toBe('fail')
    expect(one(csv(90, { TRUTH_P101A_HEALTH: (t) => (t < 30 ? 0 : 2) }), rule).status).toBe('fail')
    expect(one(csv(90, { TRUTH_P101A_HEALTH: (t) => (t < 30 ? 0 : 1) }), rule).status).toBe('fail')
  })
  it('ignores empty rows (row 0 before the first scan)', () => {
    expect(one(csv(90, { TRUTH_P101A_HEALTH: (t) => (t === 0 ? null : t < 30 ? 0 : t < 60 ? 1 : 2) }), rule).status).toBe('pass')
  })
})

describe('changeWhile', () => {
  it('flat: passes when the wear does not move while the machine is stopped, and fails when it does', () => {
    const r = { kind: 'changeWhile', tag: 'TRUTH_P203_BEARING', when: { tag: 'PLC02::P203_RUNNING', op: '==', value: false }, direction: 'flat', tolerance: 1e-9 }
    const runs = (t: number): boolean => t % 30 >= 10 && t % 30 < 20
    const wearRunning = (t: number): number => 0.01 * (Math.floor(t / 30) * 10 + Math.max(0, Math.min(t % 30, 20) - 10))
    expect(one(csv(90, { 'PLC02::P203_RUNNING': runs, TRUTH_P203_BEARING: wearRunning }), r).status).toBe('pass')
    expect(one(csv(90, { 'PLC02::P203_RUNNING': runs, TRUTH_P203_BEARING: (t) => 0.001 * t }), r).status).toBe('fail')
  })
  it('nonIncreasing and nonDecreasing take a tolerance', () => {
    const text = csv(50, { TRUTH_P203_RUL_H: (t) => 3 - 0.001 * t + (t === 25 ? 0.0015 : 0) })
    expect(one(text, { kind: 'changeWhile', tag: 'TRUTH_P203_RUL_H', direction: 'nonIncreasing' }).status).toBe('fail')
    expect(one(text, { kind: 'changeWhile', tag: 'TRUTH_P203_RUL_H', direction: 'nonIncreasing', tolerance: 0.001 }).status).toBe('pass')
    expect(one(text, { kind: 'changeWhile', tag: 'TRUTH_P203_RUL_H', direction: 'nonDecreasing' }).status).toBe('fail')
  })
  it('fails on an unknown direction', () => {
    expect(one(csv(10, { X: () => 1 }), { kind: 'changeWhile', tag: 'X', direction: 'sideways' }).detail).toContain('unknown direction')
  })
})

describe('rulTracksRunHours', () => {
  const rule = { kind: 'rulTracksRunHours', rul: 'TRUTH_P101B_RUL_H', runh: 'TRUTH_P101B_RUNH', tolerance: 1e-6 }
  // B runs on alternate 10 s blocks; its life is 0.02 h from the start
  const runh = (t: number): number => (Math.floor(t / 20) * 10 + Math.min(t % 20, 10)) / 3600
  it('passes when the RUL falls by exactly the running hours, and is flat while stopped', () => {
    expect(one(csv(60, { TRUTH_P101B_RUNH: runh, TRUTH_P101B_RUL_H: (t) => 0.02 - runh(t) }), rule).status).toBe('pass')
  })
  it('fails when the RUL falls in wall time instead', () => {
    expect(one(csv(60, { TRUTH_P101B_RUNH: runh, TRUTH_P101B_RUL_H: (t) => 0.02 - t / 3600 }), rule).status).toBe('fail')
  })
  it('skips the rows with no active wear process (−1) and a reset of the running hours', () => {
    const text = csv(60, {
      TRUTH_P101B_RUNH: (t) => (t < 30 ? t / 3600 : (t - 30) / 3600),
      TRUTH_P101B_RUL_H: (t) => (t < 10 ? -1 : t < 30 ? 0.02 - t / 3600 : 0.05 - (t - 30) / 3600),
    })
    expect(one(text, rule).status).toBe('pass')
  })
  it('fails when no wear process was ever active', () => {
    expect(one(csv(60, { TRUTH_P101B_RUNH: runh, TRUTH_P101B_RUL_H: () => -1 }), rule).status).toBe('fail')
  })
})

describe('healthFromWear', () => {
  const rule = { kind: 'healthFromWear', health: 'TRUTH_B204_HEALTH', wear: ['TRUTH_B204_BEARING', 'TRUTH_B204_FILTER'] }
  const wear = (t: number): number => t / 100
  const state = (w: number): number => (w < 0.1 ? 0 : w < 0.6 ? 1 : w < 1 ? 2 : 3)
  it('passes when the label is the §5.2 state of the worst mode', () => {
    expect(one(csv(120, { TRUTH_B204_BEARING: () => 0.05, TRUTH_B204_FILTER: (t) => Math.min(1, wear(t)), TRUTH_B204_HEALTH: (t) => state(Math.min(1, wear(t))) }), rule).status).toBe('pass')
  })
  it('fails when it follows the milder mode', () => {
    const r = one(csv(120, { TRUTH_B204_BEARING: () => 0.05, TRUTH_B204_FILTER: (t) => Math.min(1, wear(t)), TRUTH_B204_HEALTH: () => 0 }), rule)
    expect(r.status).toBe('fail')
    expect(r.detail).toContain('at 10s')
  })
  it('accepts 4 (maintenance) whatever the wear', () => {
    expect(one(csv(120, { TRUTH_B204_BEARING: () => 0.7, TRUTH_B204_FILTER: () => 0, TRUTH_B204_HEALTH: (t) => (t >= 50 && t < 60 ? 4 : 2) }), rule).status).toBe('pass')
  })
})

describe('the options the works specs need beyond §10.5', () => {
  it('fractionOfTime takes a band as `cond`', () => {
    const r = { kind: 'fractionOfTime', cond: [{ tag: 'PLC03::PT501', op: '>=', value: 3.8 }, { tag: 'PLC03::PT501', op: '<=', value: 4.2 }], minFraction: 0.99 }
    expect(one(csv(200, { 'PLC03::PT501': (t) => (t === 50 ? 4.5 : 4.0) }), r).status).toBe('pass')
    const res = one(csv(200, { 'PLC03::PT501': (t) => (t < 10 ? 3.5 : 4.0) }), r)
    expect(res.status).toBe('fail')
    expect(res.detail).toContain('PLC03::PT501 >= 3.8 and PLC03::PT501 <= 4.2')
  })
  it('order firstOnly judges only the first crossing, and atLeast asks for a minimum gap', () => {
    const r = { kind: 'order', first: { tag: 'HF', op: '>=', value: 1 }, then: { tag: 'VEL', op: '>=', value: 4 } }
    // VEL flickers across 4 after HF has crossed once
    const text = csv(100, { HF: (t) => (t >= 20 ? 1.2 : 0.5), VEL: (t) => (t >= 40 && t !== 50 ? 4.1 : 3.9) })
    expect(one(text, r).status).toBe('fail')
    expect(one(text, { ...r, firstOnly: true }).status).toBe('pass')
    expect(one(text, { ...r, firstOnly: true, atLeast: 30 }).status).toBe('fail')
    expect(one(text, { ...r, firstOnly: true, atLeast: 20 }).status).toBe('pass')
  })
  it('countStarts minGap fails two starts closer than the gap', () => {
    const r = { kind: 'countStarts', when: { tag: 'PLC02::BW_STEP_A', op: '==', value: 3 }, minGap: 25 }
    expect(one(csv(90, { 'PLC02::BW_STEP_A': washStep }), r).status).toBe('pass')
    const res = one(csv(90, { 'PLC02::BW_STEP_A': washStep }), { ...r, minGap: 35 })
    expect(res.status).toBe('fail')
    expect(res.detail).toContain('at 10s and again at 40s')
  })
  it('durations judges each stretch, an open one against max only', () => {
    const both = { kind: 'durations', when: [{ tag: 'P101A_RUNNING', op: '==', value: true }, { tag: 'P101B_RUNNING', op: '==', value: true }], min: 20, max: 24 }
    // handovers of 22 s at 30 s and of 21 s at 80 s
    const good = csv(120, { P101A_RUNNING: (t) => t < 52 || t >= 80, P101B_RUNNING: (t) => t >= 30 && t < 101 })
    expect(one(good, both).status).toBe('pass')
    const long = csv(120, { P101A_RUNNING: (t) => t < 60, P101B_RUNNING: (t) => t >= 30 })
    expect(one(long, both).detail).toContain('lasted 30 s')
    // a stretch still open at the end: 10 s so far is not judged short, 30 s so far is judged long
    expect(one(csv(40, { P101A_RUNNING: () => true, P101B_RUNNING: (t) => t >= 30 }), both).status).toBe('pass')
    expect(one(csv(70, { P101A_RUNNING: () => true, P101B_RUNNING: (t) => t >= 30 }), both).status).toBe('fail')
    expect(one(csv(40, { P101A_RUNNING: () => true, P101B_RUNNING: () => false }), both).status).toBe('fail')
  })
  it('changeBetween bounds the relative change', () => {
    const r = { kind: 'changeBetween', tag: 'M103_CUR', t1: 10, t2: 90, window: 4, minRel: 0.06, maxRel: 0.12 }
    expect(one(csv(100, { M103_CUR: (t) => 0.51 * (1 + 0.001 * t) }), r).status).toBe('pass')
    expect(one(csv(100, { M103_CUR: (t) => 0.51 * (1 + 0.0005 * t) }), r).status).toBe('fail')
    expect(one(csv(100, { M103_CUR: (t) => 0.51 * (1 + 0.003 * t) }), r).status).toBe('fail')
  })
  it('the anchored kinds divide by another column, and take every k-th start', () => {
    const anchor = { tag: 'PLC02::BW_STEP_A', op: '==', value: 0 }
    // DPT proportional to a flow that falls each cycle, with a clean-bed coefficient that rises 5 % a cycle
    const flow = (t: number): number => 30 - 5 * Math.floor(t / 30)
    const text = csv(100, { 'PLC02::BW_STEP_A': washStep, Q: flow, 'PLC02::DPT202A': (t) => 0.002 * flow(t) * (1 + 0.05 * Math.floor(t / 30)) })
    const r = { kind: 'risesAcrossStarts', tag: 'PLC02::DPT202A', anchor, offset: 5, window: 2 }
    expect(one(text, r).status).toBe('fail')
    expect(one(text, { ...r, divideBy: 'Q' }).status).toBe('pass')
    expect(one(text, { ...r, every: 2, minStarts: 2 }).detail).toContain('20s+5')
    expect(one(text, { ...r, every: 2, minStarts: 2 }).detail).not.toContain('50s+5')
  })
})

describe('missing columns', () => {
  const rule = { kind: 'fallsBetween', tag: 'TRUTH_T301_CHLORINE', t1: 1, t2: 2 }
  it('fails by default', () => {
    expect(one(csv(5, { LT301: () => 60 }), rule).status).toBe('fail')
  })
  it('skips, and names the column, with skipIfMissing', () => {
    const r = one(csv(5, { LT301: () => 60 }), { ...rule, skipIfMissing: true })
    expect(r.status).toBe('skip')
    expect(r.detail).toContain('TRUTH_T301_CHLORINE')
  })
})

describe('the command line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-dataset-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const run = (rows: string, rules: Rule[]) => {
    writeFileSync(join(dir, 'run.csv'), rows)
    writeFileSync(join(dir, 'rules.json'), JSON.stringify({ rules }))
    return spawnSync(process.execPath, [scriptPath, join(dir, 'run.csv'), '--rules', join(dir, 'rules.json')], { encoding: 'utf8' })
  }
  it('exits 0 and prints a table when every rule holds', () => {
    const r = run(csv(80, { DPT201: (t) => (t < 50 ? 0.3 : 0.2) }), [{ kind: 'fallsBetween', name: 'viscosity', tag: 'DPT201', t1: 20, t2: 70 }])
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/viscosity\s+fallsBetween\s+PASS/)
  })
  it('exits 1 when a rule fails', () => {
    expect(run(csv(80, { DPT201: () => 0.3 }), [{ kind: 'fallsBetween', tag: 'DPT201', t1: 20, t2: 70 }]).status).toBe(1)
  })
  it('exits 2 without --rules', () => {
    expect(spawnSync(process.execPath, [scriptPath, 'x.csv'], { encoding: 'utf8' }).status).toBe(2)
  })
})
