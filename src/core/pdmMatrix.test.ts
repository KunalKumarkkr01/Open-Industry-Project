// scripts/wtp/make-pdm-matrix.mjs, the works' PdM dataset matrix (docs/wtp3/contract.md §10.4): the start-state
// formulas reproduce §7.6's table, the plan is deterministic and keeps §10.4's sampling rules, the chunks cover every
// run once, and every spec it writes names only table tags.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Run {
  id: string; mode: string; machine: string; cls: string; seed: number; ntu: number; temp: number; scale: number; shape: number
  lifeH: number; onsetH: number; w0: number; durationS: number
  predicted: { onsetS: number; w08S: number; failS: number }
  maintenance: { fromS: number; untilS: number; hmi: string } | null
  sensorFault: { kind: string; tag: string; fromS: number; untilS: number } | null
}
interface Spec { duration: number; inputs: { at: number; tag: string; value: unknown }[]; faults: { at: number; until?: number; kind: string; tag?: string }[]; checks: { tag: string }[] }

// @ts-expect-error - a plain .mjs script, untyped
const m = (await import('../../scripts/wtp/make-pdm-matrix.mjs')) as {
  startState: (op: { ntu?: number; temp?: number; scale?: number }) => { inputs: { tag: string; value: number }[]; values: { d0: number; production: number; p101Speed: number; p501Speed: number; clInSp: number } }
  washOnlyStart: () => { tag: string; value: number }[]
  plan: (capDemand?: boolean) => Run[]
  netCapacity: (op: { ntu: number; temp: number }) => number
  filterRunH: (ntu: number, temp: number) => number
  peakDeficitM3: (scale: number, capacity: number) => number
  peakStorageM3: (cls: string) => number
  sustains: (scale: number, op: { ntu: number; temp: number; cls: string }) => boolean
  maxDemandScale: (op: { ntu: number; temp: number; cls: string }) => number
  AVG_DEMAND_PER_SCALE: number
  DEMAND_HEADROOM: number
  datasetColumns: () => string
  BUDGET_H: number
  totals: (runs: Run[]) => { totalH: number; perMode: Record<string, number> }
  specOf: (run: Run) => Spec
  smokeRuns: (runs: Run[]) => Run[]
  inChunk: (runs: Run[], chunk: [number, number]) => Run[]
  parseArgs: (argv: string[]) => Record<string, unknown>
  manifestEntry: (run: Run) => Record<string, unknown>
  MODES: unknown[]
  RUNS_PER_MODE: number
  MIN_DISTINCT_SEEDS: number
  MAX_RUN_H: number
  ENABLE_AT_S: number
}

const TABLE = new Set((JSON.parse(readFileSync(new URL('../../examples/projects/water-works/wwTags.json', import.meta.url), 'utf8')) as { tags: { name: string }[] }).tags.map((t) => t.name))

describe('the §7.6 start state', () => {
  // [family, operating point, D0, INIT_FLOW_SP, INIT_P101_SPEED, INIT_P501_SPEED, INIT_CL_IN_SP] from the contract's table
  const rows: [string, { ntu?: number; temp?: number; scale?: number }, number, number, number, number, number][] = [
    ['normal 15 C', {}, 32.2, 32.2, 73.8, 83.5, 1.90],
    ['10 NTU', { ntu: 10 }, 32.2, 32.2, 73.8, 83.5, 1.90],
    ['cold 5 C', { temp: 5 }, 32.2, 32.2, 73.8, 83.5, 1.36],
    ['warm 25 C', { temp: 25 }, 32.2, 32.2, 73.8, 83.5, 3.64],
    ['x0.8', { scale: 0.8 }, 25.7, 30.0, 72.9, 82.7, 2.21],
    ['x1.15', { scale: 1.15 }, 37.0, 37.0, 76.3, 84.2, 1.76],
    ['x1.3', { scale: 1.3 }, 41.8, 41.8, 78.9, 85.0, 1.65],
    ['x1.6', { scale: 1.6 }, 51.5, 51.5, 84.9, 87.0, 1.51],
  ]
  for (const [family, op, d0, flow, p101, p501, cl] of rows) {
    it(`reproduces the ${family} row`, () => {
      const v = m.startState(op).values
      expect(v.d0).toBeCloseTo(d0, 0)
      expect(Math.abs(v.production - flow)).toBeLessThanOrEqual(0.05)
      expect(Math.abs(v.p101Speed - p101)).toBeLessThanOrEqual(0.05)
      expect(Math.abs(v.p501Speed - p501)).toBeLessThanOrEqual(0.05)
      // the table rounds its chlorine ratio; the warm row is 3.65 by the formula against the table's 3.64
      expect(Math.abs(v.clInSp - cl)).toBeLessThanOrEqual(0.025)
    })
  }
  it('sets only what differs from the compiled defaults', () => {
    expect(m.startState({}).inputs).toEqual([])
    expect(m.startState({ temp: 5 }).inputs.map((i) => i.tag)).toEqual(['SIM_WATER_TEMP', 'PLC03::INIT_CL_IN_SP'])
    expect(m.startState({ scale: 1.15 }).inputs.map((i) => i.tag)).toEqual(['SIM_DEMAND_SCALE', 'INIT_FLOW_SP', 'INIT_P101_SPEED', 'PLC03::INIT_PROD_SP', 'PLC03::INIT_P501_SPEED', 'PLC03::INIT_CL_IN_SP'])
  })
  it('staggers the wash-only start inside RUN_MAX_H 4, with B 2 h into its run', () => {
    const v = Object.fromEntries(m.washOnlyStart().map((i) => [i.tag, i.value]))
    expect(v['PLC02::RUN_MAX_H']).toBe(4)
    expect(v['PLC02::INIT_BW_RUN_H_A']).toBeLessThan(4)
    expect(v['PLC02::INIT_BW_RUN_H_B']).toBeLessThan(4)
    expect(v['PLC02::INIT_BW_SINCE_H']).toBe(Math.min(v['PLC02::INIT_BW_RUN_H_A']!, v['PLC02::INIT_BW_RUN_H_B']!))
  })
})

describe('the plan (§10.4)', () => {
  const runs = m.plan()
  it('is the same every time (matrix seed 2026)', () => {
    expect(m.plan()).toEqual(runs)
  })
  it('has 10 runs for each of the 13 wear modes, with unique ids', () => {
    expect(m.MODES.length).toBe(13)
    expect(runs.length).toBe(13 * m.RUNS_PER_MODE)
    expect(new Set(runs.map((r) => r.id)).size).toBe(runs.length)
  })
  it('draws at least 5 distinct seeds per mode, in 1-1000', () => {
    for (const mode of new Set(runs.map((r) => r.mode))) {
      const seeds = runs.filter((r) => r.mode === mode).map((r) => r.seed)
      expect(new Set(seeds).size, mode).toBeGreaterThanOrEqual(m.MIN_DISTINCT_SEEDS)
      for (const s of seeds) expect(s >= 1 && s <= 1000, mode).toBe(true)
    }
  })
  it('runs 10 NTU only at 10 C or warmer', () => {
    for (const r of runs) if (r.ntu === 10) expect(r.temp, r.id).toBeGreaterThanOrEqual(10)
  })
  it('caps every run at 7 days and places maintenance and sensor faults inside it, after the 600 s settling', () => {
    for (const r of runs) {
      expect(r.durationS, r.id).toBeLessThanOrEqual(m.MAX_RUN_H * 3600)
      if (r.maintenance) expect(r.maintenance.untilS, r.id).toBeLessThan(r.durationS)
      if (r.sensorFault) {
        expect(r.sensorFault.fromS, r.id).toBeGreaterThanOrEqual(600)
        expect(r.sensorFault.untilS, r.id).toBeLessThanOrEqual(r.durationS)
        expect(r.sensorFault.untilS - r.sensorFault.fromS, r.id).toBeGreaterThan(0)
      }
    }
  })
  it('puts a maintenance window on at most 30 % and a sensor fault on 30 % of the runs of each mode', () => {
    for (const mode of new Set(runs.map((r) => r.mode))) {
      const of = runs.filter((r) => r.mode === mode)
      expect(of.filter((r) => r.maintenance).length, mode).toBeLessThanOrEqual(3)
      expect(of.filter((r) => r.sensorFault).length, mode).toBe(3)
    }
  })
  it('reports its sim hours, the figure the budget is judged on', () => {
    const { totalH, perMode } = m.totals(runs)
    expect(Object.keys(perMode).length).toBe(13)
    expect(totalH).toBeCloseTo(runs.reduce((s, r) => s + r.durationS / 3600, 0), 6)
  })
  it('splits into chunks that cover every run exactly once', () => {
    const ids = [1, 2, 3, 4].flatMap((k) => m.inChunk(runs, [k, 4]).map((r) => r.id))
    expect(ids.sort()).toEqual(runs.map((r) => r.id).sort())
  })
  it('fits the whole matrix in the budget', () => {
    expect(m.totals(runs).totalH).toBeLessThanOrEqual(m.BUDGET_H)
  })
  it('keeps the labels, the sensors and the alarms in the dataset, and leaves out the run inputs', () => {
    const columns = m.datasetColumns().split(',')
    expect(new Set(columns).size).toBe(columns.length)
    for (const tag of ['TRUTH_P101A_HEALTH', 'TRUTH_P101A_RUL_H', 'TRUTH_P101A_REPLACED', 'P101A_VIB_HF', 'PLC02::DPT202A', 'PLC03::AIT401']) {
      expect(columns, tag).toContain(tag)
    }
    expect(columns.filter((c) => /(^|::)(SIM|INIT|TUNE)_/.test(c))).toEqual([])
  })
  it('reads --chunk, and refuses a bad one', () => {
    expect(m.parseArgs(['--run', '--chunk', '2/4']).chunk).toEqual([2, 4])
    expect(m.parseArgs(['--chunk', '5/4']).error).toBeTruthy()
  })
})

describe('the sustainable demand (§10.4 v2.6)', () => {
  const runs = m.plan()
  it('reproduces §3.4 filter runs: 22 h and 12 h at 15 °C, 14.6 h at 5 NTU and 5 °C, longer when warm', () => {
    expect(m.filterRunH(5, 15)).toBeCloseTo(22, 6)
    expect(m.filterRunH(10, 15)).toBeCloseTo(12, 6)
    expect(m.filterRunH(5, 5)).toBeCloseTo(14.6, 1)
    expect(m.filterRunH(10, 25)).toBeGreaterThan(12)
  })
  it('reproduces §3.1 net capacity flat out: about 1.33 ML/d at 5 NTU and 1.23 ML/d at 10 NTU', () => {
    expect(m.netCapacity({ ntu: 5, temp: 15 })).toBeCloseTo(1330 / 24, 0)
    expect(m.netCapacity({ ntu: 10, temp: 15 })).toBeCloseTo(1230 / 24, 0)
  })
  it('lets a daily peak draw the clear-well from its working level to the 30 % low alarm: 75 % normally, 47 % wash-only', () => {
    expect(m.peakStorageM3('pair')).toBeCloseTo(0.45 * 288, 6)
    expect(m.peakStorageM3('washB204')).toBeCloseTo(0.17 * 288, 6)
    expect(m.peakDeficitM3(0.8, m.netCapacity({ ntu: 5, temp: 15 }))).toBe(0)
  })
  it('refuses the operating points where the v2.5 matrix ran the clear-well down (ALM_LT301_LO, LSLL-301)', () => {
    // the four runs that never reached health 1: p501a-bearing-01, b204-bearing-01 and -04, b204-filter-04
    expect(m.sustains(1.15, { ntu: 10, temp: 15, cls: 'pair' })).toBe(false)
    expect(m.sustains(1.15, { ntu: 5, temp: 5, cls: 'washB204' })).toBe(false)
    expect(m.sustains(1.15, { ntu: 10, temp: 25, cls: 'washB204' })).toBe(false)
    // above capacity on average at 5 °C; on the wash-only schedule the daily peak outruns the 47 % to 30 % band
    expect(m.sustains(1.15, { ntu: 5, temp: 5, cls: 'continuous' })).toBe(false)
    expect(m.sustains(1.15, { ntu: 5, temp: 15, cls: 'filter' })).toBe(false)
  })
  it('keeps the operating points the v2.5 matrix ran clean', () => {
    expect(m.sustains(1.15, { ntu: 5, temp: 15, cls: 'pair' })).toBe(true)
    expect(m.sustains(1.15, { ntu: 10, temp: 25, cls: 'pair' })).toBe(true)
    expect(m.sustains(1, { ntu: 10, temp: 15, cls: 'washP203' })).toBe(true)
    expect(m.sustains(1, { ntu: 5, temp: 5, cls: 'filter' })).toBe(true)
  })
  it('plans no run at a demand the works does not sustain', () => {
    for (const r of runs) expect(m.sustains(r.scale, r), r.id).toBe(true)
  })
  it('changes nothing but the demand of a capped run, and only ever lowers it', () => {
    const drawn = m.plan(false)
    runs.forEach((r, i) => {
      expect({ ...r, scale: 0 }, r.id).toEqual({ ...drawn[i]!, scale: 0 })
      expect(r.scale, r.id).toBeLessThanOrEqual(drawn[i]!.scale)
    })
  })
})

describe('the specs it writes', () => {
  const runs = m.plan()
  const all = [...runs, ...m.smokeRuns(runs)]
  it('name only wwTags.json tags (inputs, faults, checks)', () => {
    const bad: string[] = []
    for (const r of all) {
      const s = m.specOf(r)
      for (const i of s.inputs) if (!TABLE.has(i.tag)) bad.push(`${r.id} input ${i.tag}`)
      for (const f of s.faults) if (f.tag !== undefined && !TABLE.has(f.tag)) bad.push(`${r.id} fault ${f.tag}`)
      for (const c of s.checks) if (!TABLE.has(c.tag)) bad.push(`${r.id} check ${c.tag}`)
    }
    expect(bad).toEqual([])
  })
  it('enable the wear at 600 s with a step, and set the maintenance window on the physics and the PLC together', () => {
    for (const r of all) {
      const s = m.specOf(r)
      expect(s.faults[0]).toMatchObject({ at: m.ENABLE_AT_S, kind: 'equipmentFault', tag: `SIM_${r.mode}`, from: 1, to: 1 })
      if (!r.maintenance) continue
      expect(s.faults.some((f) => f.tag === `SIM_${r.machine}_MAINT` && f.at === r.maintenance!.fromS && f.until === r.maintenance!.untilS), r.id).toBe(true)
      expect(s.inputs.some((i) => i.tag === r.maintenance!.hmi && i.at === r.maintenance!.fromS && i.value === true), r.id).toBe(true)
      expect(s.inputs.some((i) => i.tag === r.maintenance!.hmi && i.at === r.maintenance!.untilS && i.value === false), r.id).toBe(true)
    }
  })
  it('carry the checks every run must meet: the health reaches 1, nothing overflows', () => {
    const s = m.specOf(runs[0]!)
    expect(s.checks[0]).toMatchObject({ eventually: true, tag: `TRUTH_${runs[0]!.machine}_HEALTH`, min: 1 })
    expect(s.checks.filter((c) => c.tag.endsWith('_OVERFLOW')).length).toBe(5)
  })
  it('describe each run in the manifest with its label columns', () => {
    const e = m.manifestEntry(runs[0]!) as { labels: Record<string, string>; seed: number }
    expect(e.seed).toBe(runs[0]!.seed)
    for (const col of Object.values(e.labels)) expect(TABLE.has(col) || col.startsWith('fault:'), col).toBe(true)
  })
})
