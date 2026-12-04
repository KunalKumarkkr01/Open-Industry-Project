// examples/projects/water-treatment/parts/_shared/wtpPhysics.js: the WTP-B plant's pure physics. Each block pins
// one behaviour the contract (docs/wtp/contract.md) or the SKAB calibration (docs/wtp/skab-calibration.json) asks
// for, run here without the sim, the part or the PLC.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Cmd { xv101: boolean; p101Run: boolean; p101SpeedPct: number; xv201: boolean; p202Run: boolean; p302Run: boolean; p302SpeedPct: number }
interface Sim { bearing: number; imbalance: number; fouling: number; p302Wear: number; rawTurbidity: number; restriction?: number }
type WtpKey = 'AMBIENT_C' | 'BAR_PER_M' | 'CL_DECAY_PER_S' | 'FILTER_EFF_CLEAN' | 'FOULING_GAIN' | 'P101_H0_BAR' | 'PH_PER_CL' | 'PH_RAW' | 'PT101_STEP_BAR' | 'S_NOM'
type Tag = 'LT101' | 'FT101' | 'PT101' | 'TT101' | 'P101_VIB' | 'P101_CUR' | 'P101_VOLT' | 'P101_TMOT' | 'DPT201' | 'AIT201' | 'LT301' | 'AIT301' | 'AIT302' | 'LT302'
type Row = Record<Tag, number>
type Out = Record<string, number | boolean> & { backwashing: boolean; chlorine: number; level101Pct: number; level301Pct: number }
type State = Record<string, unknown> & { out: Out; clog: number; vibBaseline: number; tmot: number }
type Rng = () => number
interface Physics {
  WTP: Record<WtpKey, number>
  gauss: (rng: Rng) => number
  pumpOperatingPoint: (speed: number, suctionBar: number, fK: number, xv201: number) => { flow: number; head: number; discharge: number }
  filterK: (clog: number) => number
  npshMargin: (levelM: number, flow: number) => number
  cavitationIntensity: (margin: number) => number
  motorElectrical: (speed: number, running: boolean, flow: number, head: number, bearing: number, cav: number) => { voltage: number; current: number; lossW: number }
  normalMotorTemp: () => number
  vibrationRms: (speed: number, running: boolean, baseline: number, bearing: number, imbalance: number, cav: number, burst: number, t: number) => number
  clogStep: (clog: number, flow: number, ntu: number, fouling: number, backwashing: boolean, dt: number) => number
  filteredTurbidity: (raw: number, clog: number, ripening: number) => number
  tankStep: (volume: number, inflow: number, outflow: number, capacity: number, dt: number) => { volume: number; outflow: number }
  chlorineStep: (mass: number, volume: number, dose: number, outflow: number, dt: number) => number
  createPlantState: (init: object, rng?: Rng) => State
  stepPlant: (state: State, cmd: Cmd, sim: Sim, env: object, dt: number, rng: Rng) => Out
  transmitterValues: (state: State, rng: Rng) => Row
}

// @ts-expect-error - a plain .js part module, untyped
const P = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPhysics.js')) as Physics
const W = P.WTP
const calibration = JSON.parse(readFileSync(new URL('../../docs/wtp/skab-calibration.json', import.meta.url), 'utf8')) as {
  channels: Record<Tag, { band: { meanMin: number; meanMax: number; stdMin: number; stdMax: number } }>
}

/** A small seeded rng (an LCG), so each test's noise repeats. */
function lcg(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

const HEALTHY: Sim = { bearing: 0, imbalance: 0, fouling: 0, p302Wear: 0, rawTurbidity: 0 }
const DT = 1 / 60

/**
 * Run the plant under a stand-in for the PLC: the contract's T-101 hysteresis and two PI loops, sampled once a
 * second. Returns the transmitter readings at 1 Hz and the final state.
 */
function runPlant(seconds: number, opts: { seed?: number; sim?: (t: number) => Sim; init?: object; p101SpeedPct?: number; xv101?: boolean } = {}) {
  const rng = lcg(opts.seed ?? 1)
  const state = P.createPlantState(opts.init ?? {}, rng)
  let xv = false, levelI = 90, speed = 90, clI = 30, dose = 30
  const rows: Row[] = []
  for (let i = 0; i < seconds * 60; i++) {
    const o = state.out
    if (o && i % 60 === 0) {
      if (o.level101Pct < 40) xv = true
      if (o.level101Pct > 85) xv = false
      const e = 60 - o.level301Pct
      levelI = Math.min(100, Math.max(40, levelI + (0.5 / 900) * e))
      speed = Math.min(100, Math.max(40, 0.5 * e + levelI))
      const ec = 1 - o.chlorine
      clI = Math.min(100, Math.max(0, clI + (40 / 300) * ec))
      dose = Math.min(100, Math.max(0, 40 * ec + clI))
    }
    const cmd: Cmd = { xv101: opts.xv101 ?? xv, p101Run: true, p101SpeedPct: opts.p101SpeedPct ?? speed, xv201: true, p202Run: false, p302Run: true, p302SpeedPct: dose }
    P.stepPlant(state, cmd, opts.sim ? opts.sim(i * DT) : HEALTHY, {}, DT, rng)
    if (i % 60 === 59) rows.push(P.transmitterValues(state, rng))
  }
  return { rows, state }
}

function stats(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const std = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1))
  return { mean, std }
}

describe('wtpPhysics: determinism', () => {
  it('gives the same run for the same seed, and another for another seed', () => {
    const a = runPlant(120, { seed: 5 }).rows
    const b = runPlant(120, { seed: 5 }).rows
    const c = runPlant(120, { seed: 6 }).rows
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('draws a standard normal from the rng', () => {
    const rng = lcg(9)
    const s = stats(Array.from({ length: 20000 }, () => P.gauss(rng)))
    expect(s.mean).toBeCloseTo(0, 1)
    expect(s.std).toBeCloseTo(1, 1)
  })
})

describe('wtpPhysics: P-101 hydraulics', () => {
  it('meets the system at about 125 l/min at the normal speed', () => {
    const op = P.pumpOperatingPoint(W.S_NOM, 1.2 * W.BAR_PER_M, P.filterK(0.1), 1)
    expect(op.flow).toBeGreaterThan(120)
    expect(op.flow).toBeLessThan(132)
  })

  it('follows the affinity laws: shut-off head goes with speed squared, and flow rises with speed', () => {
    expect(P.pumpOperatingPoint(0.5, 0, P.filterK(0), 0).head).toBeCloseTo(W.P101_H0_BAR * 0.25, 1)
    expect(P.pumpOperatingPoint(1, 0, P.filterK(0), 0).head).toBeCloseTo(W.P101_H0_BAR, 1)
    const flows = [0.5, 0.7, 0.9, 1].map((s) => P.pumpOperatingPoint(s, 0.1, P.filterK(0.1), 1).flow)
    for (let i = 1; i < flows.length; i++) expect(flows[i]).toBeGreaterThan(flows[i - 1] ?? Infinity)
  })

  it('loses flow as the filter clogs', () => {
    const clean = P.pumpOperatingPoint(0.9, 0.1, P.filterK(0.1), 1).flow
    const clogged = P.pumpOperatingPoint(0.9, 0.1, P.filterK(0.9), 1).flow
    expect(clogged).toBeLessThan(clean * 0.95)
    expect(P.filterK(0.9) * clogged * clogged).toBeGreaterThan(0.45)
  })

  it('cavitates only with a low suction level and a high flow', () => {
    expect(P.cavitationIntensity(P.npshMargin(1.5, 125))).toBe(0)
    expect(P.cavitationIntensity(P.npshMargin(0.2, 125))).toBe(0)
    expect(P.cavitationIntensity(P.npshMargin(0.2, 140))).toBeGreaterThan(0.5)
    expect(P.cavitationIntensity(P.npshMargin(1.6, 140))).toBe(0)
  })

  it('collapses the flow to about 20 % within about 40 s once cavitating, with vibration bursts (SKAB cavitation)', () => {
    const { rows } = runPlant(60, { init: { t101Pct: 10 }, p101SpeedPct: 100, xv101: false, seed: 3 })
    const [early, late] = [rows[2], rows[45]]
    if (!early || !late) throw new Error('the run is shorter than 46 s')
    expect(early.FT101).toBeGreaterThan(100)
    expect(late.FT101).toBeLessThan(0.3 * early.FT101)
    const vib = rows.slice(5, 45).map((r) => r.P101_VIB)
    expect(Math.max(...vib)).toBeGreaterThan(early.P101_VIB + 0.01)
  })
})

describe('wtpPhysics: P-101 motor and vibration (SKAB)', () => {
  it('draws about 2.4 A at 228.6 V and sits at about 89.5 °C at the normal point', () => {
    const op = P.pumpOperatingPoint(W.S_NOM, 1.2 * W.BAR_PER_M, P.filterK(0.1), 1)
    const e = P.motorElectrical(W.S_NOM, true, op.flow, op.head, 0, 0)
    expect(e.voltage).toBeCloseTo(228.6, 1)
    expect(e.current).toBeGreaterThan(2.2)
    expect(e.current).toBeLessThan(2.6)
    expect(P.normalMotorTemp()).toBeGreaterThan(88)
    expect(P.normalMotorTemp()).toBeLessThan(91)
    expect(P.motorElectrical(0, false, 0, 0, 0, 0)).toEqual({ voltage: 0, current: 0, lossW: 0 })
  })

  it('draws each run its own baseline vibration inside 0.212-0.248 g', () => {
    const baselines = [1, 1000, 77777, 123456, 9999999, 31337, 424242, 2024].map((s) => P.createPlantState({}, lcg(s)).vibBaseline)
    for (const b of baselines) {
      expect(b).toBeGreaterThanOrEqual(0.212)
      expect(b).toBeLessThanOrEqual(0.248)
    }
    expect(new Set(baselines.map((b) => b.toFixed(4))).size).toBeGreaterThan(4)
  })

  it('reads imbalance as about 3x the baseline vibration with no current or flow change', () => {
    const base = P.vibrationRms(W.S_NOM, true, 0.22, 0, 0, 0, 0, 0)
    const imb = P.vibrationRms(W.S_NOM, true, 0.22, 0, 1, 0, 0, 0)
    expect(base).toBeCloseTo(0.22, 3)
    expect(imb / base).toBeGreaterThan(2.7)
    expect(imb / base).toBeLessThan(3.2)
    const healthy = runPlant(300, { seed: 2 }).rows.slice(60)
    const imbalanced = runPlant(300, { seed: 2, sim: () => ({ ...HEALTHY, imbalance: 1 }) }).rows.slice(60)
    for (const tag of ['P101_CUR', 'FT101', 'P101_TMOT'] as const) {
      expect(stats(imbalanced.map((r) => r[tag])).mean).toBeCloseTo(stats(healthy.map((r) => r[tag])).mean, 0)
    }
  })

  it('shows bearing wear in vibration first, then current, then motor heat', () => {
    const vib = (w: number) => P.vibrationRms(W.S_NOM, true, 0.22, w, 0, 0, 0, 0)
    const op = P.pumpOperatingPoint(W.S_NOM, 0.1, P.filterK(0.1), 1)
    const e = (w: number) => P.motorElectrical(W.S_NOM, true, op.flow, op.head, w, 0)
    // at 0.3 wear the vibration has risen and the current and heat have not
    expect(vib(0.3)).toBeGreaterThan(vib(0) + 0.002)
    expect(e(0.3).current).toBeCloseTo(e(0).current, 6)
    // at 0.5 the current has risen a little and the heat has not
    expect(e(0.5).current / e(0).current).toBeGreaterThan(1.005)
    expect(e(0.5).current / e(0).current).toBeLessThan(1.05)
    expect(e(0.5).lossW).toBeCloseTo(e(0).lossW, 6)
    // at 0.8 the vibration is past the 0.261 g alarm and the motor runs hotter
    expect(vib(0.8)).toBeGreaterThan(0.261)
    expect(e(0.8).lossW).toBeGreaterThan(e(0).lossW)
  })

  it('heats and cools the motor body as a first-order lag', () => {
    const rng = lcg(2)
    const s = P.createPlantState({}, rng)
    const start = s.tmot
    const stop: Cmd = { xv101: false, p101Run: false, p101SpeedPct: 0, xv201: true, p202Run: false, p302Run: false, p302SpeedPct: 0 }
    for (let i = 0; i < 600 * 60; i++) P.stepPlant(s, stop, HEALTHY, {}, DT, rng)
    const cooled = start - s.tmot
    expect(cooled).toBeGreaterThan(0.15 * (start - W.AMBIENT_C))
    expect(cooled).toBeLessThan(0.25 * (start - W.AMBIENT_C))
  })

  it('keeps a normal run inside the SKAB bands for every mapped channel', () => {
    const { rows } = runPlant(900, { seed: 3 })
    const window = rows.slice(120)
    for (const tag of ['P101_VIB', 'P101_CUR', 'PT101', 'P101_TMOT', 'TT101', 'P101_VOLT', 'FT101'] as const) {
      const s = stats(window.map((r) => r[tag]))
      const band = calibration.channels[tag].band
      expect(s.mean, `${tag} mean`).toBeGreaterThanOrEqual(band.meanMin)
      expect(s.mean, `${tag} mean`).toBeLessThanOrEqual(band.meanMax)
      expect(s.std, `${tag} std`).toBeGreaterThanOrEqual(band.stdMin)
      expect(s.std, `${tag} std`).toBeLessThanOrEqual(band.stdMax)
    }
  })

  it('quantises PT101 in SKAB steps of 0.328 bar', () => {
    const { rows } = runPlant(60)
    for (const r of rows) expect(Math.abs(r.PT101 / W.PT101_STEP_BAR - Math.round(r.PT101 / W.PT101_STEP_BAR))).toBeLessThan(1e-9)
  })
})

describe('wtpPhysics: F-201', () => {
  it('clogs with volume filtered times turbidity, faster when fouled', () => {
    const a = P.clogStep(0.1, 125, 5, 0, false, 3600) - 0.1
    expect(P.clogStep(0.1, 125, 10, 0, false, 3600) - 0.1).toBeCloseTo(2 * a, 9)
    expect(P.clogStep(0.1, 62.5, 5, 0, false, 3600) - 0.1).toBeCloseTo(a / 2, 9)
    expect(P.clogStep(0.1, 125, 5, 1, false, 3600) - 0.1).toBeCloseTo(a * (1 + W.FOULING_GAIN), 9)
  })

  it('recovers about 98 % of its clogging in a 120 s backwash', () => {
    let clog = 1
    for (let i = 0; i < 120 * 60; i++) clog = P.clogStep(clog, 0, 5, 0, true, DT)
    expect(clog).toBeLessThan(0.03)
  })

  it('lets turbidity break through only once clogged, and while the bed ripens', () => {
    expect(P.filteredTurbidity(10, 0.3, 0)).toBeCloseTo(10 * (1 - W.FILTER_EFF_CLEAN), 9)
    expect(P.filteredTurbidity(10, 1.2, 0)).toBeGreaterThan(2 * P.filteredTurbidity(10, 0.3, 0))
    expect(P.filteredTurbidity(10, 0.3, 1)).toBeGreaterThan(P.filteredTurbidity(10, 0.3, 0))
  })

  it('runs a whole backwash in stepPlant: P-202 on and XV-201 shut clean the bed and dip T-301', () => {
    const rng = lcg(4)
    const s = P.createPlantState({ clog: 0.9 }, rng)
    const bw: Cmd = { xv101: true, p101Run: false, p101SpeedPct: 0, xv201: false, p202Run: true, p302Run: true, p302SpeedPct: 30 }
    const level0 = P.stepPlant(s, bw, HEALTHY, {}, DT, rng).level301Pct
    let out = P.stepPlant(s, bw, HEALTHY, {}, DT, rng)
    for (let i = 1; i < 130 * 60; i++) out = P.stepPlant(s, bw, HEALTHY, {}, DT, rng)
    expect(out.backwashing).toBe(true)
    expect(s.clog).toBeLessThan(0.05)
    expect(out.level301Pct).toBeLessThan(level0 - 5)
  })
})

describe('wtpPhysics: tanks and water quality', () => {
  it('keeps a tank inside its capacity and never delivers water it does not hold', () => {
    expect(P.tankStep(10, 0, 6000, 100, 1)).toEqual({ volume: 0, outflow: 600 })
    expect(P.tankStep(95, 600, 0, 100, 1).volume).toBe(100)
    expect(P.tankStep(50, 60, 60, 100, 1).volume).toBeCloseTo(50, 9)
  })

  it('balances chlorine: dosing in, decay and outflow out', () => {
    // at 1 mg/L in 1800 L with 125 l/min leaving, the steady dose is outflow + decay
    const dose = 125 + W.CL_DECAY_PER_S * 1800 * 60
    expect(P.chlorineStep(1800, 1800, dose, 125, 1)).toBeCloseTo(1800, 6)
    expect(P.chlorineStep(1800, 1800, 0, 125, 1)).toBeLessThan(1800)
  })

  it('cuts P-302 delivery by its wear, so the same stroke rate doses less', () => {
    const run = (wear: number) => {
      const rng = lcg(1)
      const s = P.createPlantState({}, rng)
      const cmd: Cmd = { xv101: false, p101Run: false, p101SpeedPct: 0, xv201: true, p202Run: false, p302Run: true, p302SpeedPct: 50 }
      return P.stepPlant(s, cmd, { ...HEALTHY, p302Wear: wear }, {}, DT, rng).dose as number
    }
    expect(run(0.4)).toBeCloseTo(0.6 * run(0), 6)
  })

  it('moves pH up a little with the chlorine dosed', () => {
    const rng = lcg(1)
    const s = P.createPlantState({ chlorine: 3 }, rng)
    expect(s.ph as number).toBeCloseTo(W.PH_RAW + 3 * W.PH_PER_CL, 6)
  })
})
