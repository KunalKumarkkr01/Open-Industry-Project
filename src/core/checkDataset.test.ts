// scripts/wtp/check-dataset.mjs: each rule kind passes on a synthetic CSV that meets it and fails on one that does
// not. The CSVs are built here, one row a second, in the layout test-project's --csv writes.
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
