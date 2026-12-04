// examples/projects/water-treatment/parts/_shared/wtpPhysics.js: the WTP-B plant's pure physics. Each block pins
// one requirement of docs/wtp/contract.md (P1-P16) as an invariant, run here without the sim, the part or the PLC.
// docs/wtp/physics-v2.md maps the review findings to these tests.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

interface Cmd { xv101: boolean; p101Run: boolean; p101SpeedPct: number; xv201: boolean; xv202: boolean; p202Run: boolean; p302Run: boolean; p302SpeedPct: number }
interface Sim { bearing?: number; imbalance?: number; strainer?: number; fouling?: number; p302Wear?: number; rawTurbidity?: number; waterTemp?: number }
interface Env { rawInflowLpm?: number; demandLpm?: number; dayS?: number; backwashRateMh?: number }
interface Out {
  t: number; level101Pct: number; level301Pct: number; level302Pct: number; level101M: number; flow: number; flowSolved: number; toWaste: number
  intoT301: number; overflow101: number; overflow301: number; head: number; discharge: number; systemDischarge: number; cavitation: number
  air: number; npshMargin: number; waterTemp: number; vib: number; vibVel: number; current: number; voltage: number; powerW: number; pf: number
  shaftW: number; tmot: number; filterDp: number; sigma: number; sigmaEff: number; turbidity: number; turbiditySensed: number; chlorine: number
  chlorineTank: number; ph: number; phTank: number; p101Speed: number; p101Running: boolean; xv201Closed: boolean; xv202Closed: boolean
  lshh101: boolean; lshh301: boolean; backwashing: boolean; backwashFlow: number; demand: number; dose: number
}
interface Totals { raw: number; demand: number; backwash: number; waste: number; over101: number; over301: number; pumped: number; toT301: number; dosed: number; decayed: number; demanded: number; clLeft: number }
interface State { out: Out; v101: number; v301: number; v302: number; clMass: number; sigma: number; sigmaIrr: number; vibBaseline: number; tmot: number; p101Speed: number; cav: number; air: number; totals: Totals }
type Rng = () => number
type Tx = Record<'LT101' | 'FT101' | 'PT101' | 'TT101' | 'P101_VIB' | 'P101_VIB_VEL' | 'P101_CUR' | 'P101_VOLT' | 'P101_TMOT' | 'DPT201' | 'AIT201' | 'LT301' | 'AIT301' | 'AIT302' | 'LT302', number>
interface OpIn { speed: number; levelM: number; sigmaEff?: number; tempC?: number; strainer?: number; xv201?: number; xv202?: number; cav?: number; air?: number }
interface Op { flow: number; head: number; discharge: number; suction: number; toWaste: number; kDown: number }
interface Elec { voltage: number; current: number; powerW: number; pf: number; lossW: number }
interface Physics {
  WTP: Record<string, number>
  START_SIGMA: number
  seededRng: (seed: number) => Rng
  gauss: (rng: Rng) => number
  lag: (v: number, target: number, tau: number, dt: number) => number
  waterViscosity: (t: number) => number
  vapourPressureKpa: (t: number) => number
  filterDp: (q: number, sigmaEff: number, t: number) => number
  filterCoefficients: (sigmaEff: number, t: number) => { a: number; b: number }
  fluidisedBedDp: () => number
  backwashLpm: (rate?: number) => number
  minSubmergence: (q: number) => number
  airEntrainment: (levelM: number, q: number) => number
  npshAvailable: (levelM: number, q: number, t: number, strainer: number) => number
  npshRequired: (q: number, s: number) => number
  cavitationIntensity: (margin: number) => number
  headFactor: (cav: number, air: number) => number
  pumpOperatingPoint: (o: OpIn) => Op
  pumpShaftPower: (s: number, q: number, air: number) => number
  motorElectrical: (s: number, running: boolean, shaftW: number, bearing: number, supply: number) => Elec
  vibration: (s: number, running: boolean, base: number, bearing: number, imbalance: number, cav: number, air: number, burst: number, t: number) => { accG: number; velMmS: number }
  filterPass: (sigmaEff: number) => number
  filteredTurbidity: (raw: number, sigmaEff: number, ripening: number) => number
  depositStep: (dep: { sigma: number; sigmaIrr: number }, q: number, ntu: number, pass: number, fouling: number, bw: boolean, dt: number) => { sigma: number; sigmaIrr: number; capturedG: number }
  tankStep: (v: number, qin: number, qout: number, cap: number, dt: number) => { volume: number; outflow: number; overflow: number }
  chlorineDecayPerS: (t: number) => number
  chlorineStep: (m: number, v: number, dose: number, qin: number, demand: number, qout: number, k: number, dt: number) => { mass: number; dosed: number; decayed: number; demanded: number; left: number }
  phFromAlkalinity: (alkEq: number, cT: number) => number
  rawCarbonate: (alkMg: number, ph: number) => { alkEq: number; cT: number }
  normalPoint: (o?: { speed?: number; sigma?: number; levelM?: number; tempC?: number }) => { speed: number; flow: number; head: number; current: number; voltage: number; tmot: number }
  createPlantState: (init: object, rng?: Rng) => State
  stepPlant: (state: State, cmd: Cmd, sim: Sim, env: Env, dt: number, rng: Rng) => Out
  transmitterValues: (state: State, rng: Rng, profile?: string, dt?: number) => Tx
}

// @ts-expect-error - a plain .js part module, untyped
const P = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPhysics.js')) as Physics
const W = P.WTP
const calibration = JSON.parse(readFileSync(new URL('../../docs/wtp/skab-calibration.json', import.meta.url), 'utf8')) as {
  operatingPoints: { flowLpm: number; currentA: number }[]
}

const DT = 1 / 60
const RUN: Cmd = { xv101: false, p101Run: true, p101SpeedPct: 100 * W.S_NOM!, xv201: true, xv202: false, p202Run: false, p302Run: false, p302SpeedPct: 0 }
const STOP: Cmd = { ...RUN, p101Run: false, p101SpeedPct: 0 }
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12)

/**
 * A stand-in for the contract's control program, for the sizing runs: the T-101 hysteresis, the P-101 permissives,
 * an LT301 PI (Kp 1.2 %/%, Ti 3600 s), the backwash sequence with 8 min of backwash and 30 min of filter-to-waste,
 * and a flow-paced chlorine loop. It reads the true values, so it tests the physics, not a program.
 * In: nothing. Out: { tick(out, dt) -> Cmd, inService() }.
 */
function controller() {
  let xv = false, lowStop = false, highStop = false, I = 70, speed = 70, clI = 10, step = 0, stepT = 0, runS = 0, sinceBw = 1e9, dpT = 0
  const kp = 1.2, ti = 3600
  return {
    inService: () => step === 0,
    tick(o: Out, dt: number): Cmd {
      if (o.level101Pct < 40) xv = true
      if (o.level101Pct > 85 || o.lshh101) xv = false
      if (o.level101Pct < 15) lowStop = true
      else if (o.level101Pct > 20) lowStop = false
      if (o.level301Pct > 90 || o.lshh301) highStop = true
      else if (o.level301Pct < 85) highStop = false
      sinceBw += dt
      if (step === 0 && o.p101Running) runS += dt
      dpT = step === 0 && o.filterDp > 0.6 ? dpT + dt : 0
      stepT += dt
      const go = (n: number) => { step = n; stepT = 0 }
      if (step === 0 && (dpT >= 30 || runS >= 72 * 3600) && sinceBw >= 4 * 3600 && o.level301Pct > 40) go(1)
      else if (step === 1 && stepT >= 5) go(2)
      else if (step === 2 && stepT >= 6) go(3)
      else if (step === 3 && stepT >= 480) go(4)
      else if (step === 4 && stepT >= 60) go(5)
      else if (step === 5 && stepT >= 1800) go(6)
      else if (step === 6 && stepT >= 6) { go(0); runS = 0; sinceBw = 0 }
      if (step === 0) {
        const e = 60 - o.level301Pct
        I = Math.min(100, Math.max(40, I + (kp / ti) * e * dt))
        speed = Math.min(100, Math.max(40, kp * e + I))
      }
      const ec = 1 - o.chlorineTank
      clI = Math.min(100, Math.max(-50, clI + (20 / 600) * ec * dt))
      const dose = Math.min(100, Math.max(0, (o.flow / 125) * 30 + 20 * ec + clI))
      return { xv101: xv, p101Run: !lowStop && !highStop && (step === 0 || step >= 5), p101SpeedPct: speed, xv201: step === 0 || step === 6, xv202: step === 5, p202Run: step === 3, p302Run: o.p101Running, p302SpeedPct: dose }
    },
  }
}

/**
 * Run the plant under the stand-in controller.
 * In: hours, raw NTU, dt, seed. Out: the in-service statistics P1 asks for and the final state.
 */
function controlledDay(hours: number, ntu: number, dt: number, seed = 1) {
  const rng = P.seededRng(seed)
  const s = P.createPlantState({}, rng)
  const c = controller()
  let cmd: Cmd = { ...RUN, p302Run: true, p302SpeedPct: 30 }
  let l3min = Infinity, l3max = -Infinity, n = 0, high = 0, cavMax = 0, airMax = 0, flowSum = 0
  for (let i = 0; i < (hours * 3600) / dt; i++) {
    const o = P.stepPlant(s, cmd, { rawTurbidity: ntu }, {}, dt, rng)
    cmd = c.tick(o, dt)
    if (o.t < 600) continue
    l3min = Math.min(l3min, o.level301Pct)
    l3max = Math.max(l3max, o.level301Pct)
    cavMax = Math.max(cavMax, o.cavitation)
    airMax = Math.max(airMax, o.air)
    if (c.inService()) {
      n++
      if (cmd.p101SpeedPct >= 95) high++
      flowSum += o.flow
    }
  }
  return { l3min, l3max, highFrac: high / n, cavMax, airMax, meanFlow: flowSum / n, state: s }
}

/** Step the plant n seconds with fixed commands. */
function hold(s: State, cmd: Cmd, sim: Sim, seconds: number, dt = DT, env: Env = {}, rng: Rng = P.seededRng(9)): Out {
  let o = s.out
  for (let i = 0; i < Math.round(seconds / dt); i++) o = P.stepPlant(s, cmd, sim, env, dt, rng)
  return o
}

describe('wtpPhysics: determinism and the random streams', () => {
  it('gives the same run for the same seed, and another for another seed', () => {
    const run = (seed: number) => {
      const r = P.seededRng(seed)
      const s = P.createPlantState({}, r)
      hold(s, RUN, {}, 60, DT, {}, r)
      return [s.vibBaseline, P.transmitterValues(s, P.seededRng(seed + 1))]
    }
    expect(run(5)).toEqual(run(5))
    expect(run(5)).not.toEqual(run(6))
  })

  it('draws a standard normal from the rng', () => {
    const rng = P.seededRng(9)
    const v = Array.from({ length: 20000 }, () => P.gauss(rng))
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    const std = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length)
    expect(mean).toBeCloseTo(0, 1)
    expect(std).toBeCloseTo(1, 1)
  })
})

describe('P1 sizing', () => {
  it('meets 125 l/min at the normal speed, and at full speed with a terminal bed gives 1.3 x (peak demand + mean backwash draw)', () => {
    const normal = P.normalPoint()
    expect(normal.flow).toBeCloseTo(125, 0)
    // the deposit at the 0.6 bar trigger at 125 l/min
    let lo = 0, hi = 20000
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2
      if (P.filterDp(125, m, W.RAW_TEMP_C!) < 0.6) lo = m
      else hi = m
    }
    const full = P.pumpOperatingPoint({ speed: 1, levelM: 1.2, sigmaEff: lo, tempC: W.RAW_TEMP_C, xv201: 1 })
    // a 15 NTU run is about 9 h; each backwash draws 8 min at 40 m/h from T-301
    const backwashMean = (P.backwashLpm() * 8) / (9 * 60)
    const peak = W.DEMAND_LPM! * (1 + W.DEMAND_SWING!)
    expect(full.flow).toBeGreaterThanOrEqual(1.3 * (peak + backwashMean))
  })

  it.each([5, 15])('holds LT301 in 45-75 %%, keeps the speed under 95 %% for 95 %% of the time and never cavitates over 24 h at %i NTU', (ntu) => {
    const r = controlledDay(24, ntu, 1)
    expect(r.l3min).toBeGreaterThanOrEqual(45)
    expect(r.l3max).toBeLessThanOrEqual(75)
    expect(r.highFrac).toBeLessThan(0.05)
    expect(r.cavMax).toBeLessThan(0.05)
    expect(r.airMax).toBeLessThan(0.05)
    expect(r.meanFlow).toBeGreaterThan(115)
    expect(r.meanFlow).toBeLessThan(150)
  }, 60000)
})

describe('P2 mass balance', () => {
  it('a tank step is exact, with anything over capacity leaving over the weir', () => {
    expect(P.tankStep(10, 0, 6000, 100, 1)).toEqual({ volume: 0, outflow: 600, overflow: 0 })
    const full = P.tankStep(95, 600, 0, 100, 1)
    expect(full.volume).toBe(100)
    expect(full.overflow).toBeCloseTo(300, 9)
  })

  it('closes every tank and the plant within 0.1 % through overflow, a shut XV-201, a backwash and filter-to-waste', () => {
    const rng = P.seededRng(3)
    const s = P.createPlantState({ t101Pct: 90, t301Pct: 93 }, rng)
    const v101 = s.v101, v301 = s.v301
    // T-101 overflows with its inlet held open and P-101 stopped; then T-301 overflows with no demand
    hold(s, { ...STOP, xv101: true }, {}, 600, DT, { demandLpm: 0 }, rng)
    hold(s, { ...RUN, xv101: true, p101SpeedPct: 100 }, {}, 1800, DT, { demandLpm: 0 }, rng)
    hold(s, { ...RUN, xv201: false }, {}, 300, DT, {}, rng)
    hold(s, { ...STOP, xv201: false, p202Run: true }, {}, 480, DT, {}, rng)
    hold(s, { ...RUN, xv201: false, xv202: true }, {}, 900, DT, {}, rng)
    hold(s, RUN, {}, 600, DT, {}, rng)
    const t = s.totals
    expect(t.over101).toBeGreaterThan(100)
    expect(t.over301).toBeGreaterThan(100)
    expect(t.waste).toBeGreaterThan(100)
    expect(t.backwash).toBeGreaterThan(3000)
    const d101 = s.v101 - v101, d301 = s.v301 - v301
    expect(Math.abs(d101 - (t.raw - t.pumped - t.over101))).toBeLessThan(1e-3 * t.raw)
    expect(Math.abs(d301 - (t.toT301 - t.demand - t.backwash - t.over301))).toBeLessThan(1e-3 * t.toT301)
    expect(Math.abs(t.pumped - t.toT301 - t.waste)).toBeLessThan(1e-6 * t.pumped)
    const plant = t.raw - t.demand - t.backwash - t.waste - t.over101 - t.over301
    expect(Math.abs(d101 + d301 - plant)).toBeLessThan(1e-3 * t.raw)
  })
})

describe('P3 valves', () => {
  it('passes nothing with both F-201 outlets shut, and the pump runs dead-headed at H0 s^2', () => {
    const op = P.pumpOperatingPoint({ speed: 0.8, levelM: 1, xv201: 0, xv202: 0 })
    expect(op.flow).toBe(0)
    expect(op.head).toBeCloseTo(W.P101_H0_BAR! * 0.64, 9)
    const rng = P.seededRng(1)
    const s = P.createPlantState({}, rng)
    const o = hold(s, { ...RUN, xv201: false }, {}, 30, DT, {}, rng)
    expect(o.xv201Closed).toBe(true)
    expect(o.flow).toBe(0)
    expect(o.discharge).toBeGreaterThan(W.P101_H0_BAR! * W.S_NOM! ** 2)
  })

  it('sends every litre pumped to T-301 or, through XV-202, to drain', () => {
    const rng = P.seededRng(2)
    const s = P.createPlantState({}, rng)
    const o = hold(s, { ...RUN, xv201: false, xv202: true }, {}, 30, DT, {}, rng)
    expect(o.flow).toBeGreaterThan(100)
    expect(o.toWaste).toBeCloseTo(o.flow, 9)
    expect(o.intoT301).toBeCloseTo(0, 9)
    expect(o.xv202Closed).toBe(false)
  })
})

describe('P4 one consistent operating point', () => {
  it('puts the discharge on the system curve at every step, cavitating or not', () => {
    const rng = P.seededRng(4)
    const s = P.createPlantState({}, rng)
    let worst = 0
    let cavSeen = 0
    for (let i = 0; i < 400 * 60; i++) {
      const strainer = i < 100 * 60 ? 0 : 0.975
      const o = P.stepPlant(s, { ...RUN, p101SpeedPct: 100, xv101: true }, { strainer }, {}, DT, rng)
      if (o.flow > 0 && o.flow === o.flowSolved) worst = Math.max(worst, Math.abs(o.discharge - o.systemDischarge))
      cavSeen = Math.max(cavSeen, o.cavitation)
      // the motor sees the flow and speed of this same point
      const e = P.motorElectrical(o.p101Speed, true, P.pumpShaftPower(o.p101Speed, o.flow, o.air), 0, 1 + 0)
      expect(rel(o.shaftW, P.pumpShaftPower(o.p101Speed, o.flow, o.air))).toBeLessThan(1e-12)
      expect(e.current).toBeGreaterThan(0)
    }
    expect(cavSeen).toBeGreaterThan(0.5)
    expect(worst).toBeLessThan(0.01)
  })

  it('delivers the solved flow whenever T-101 is not the limit', () => {
    const rng = P.seededRng(5)
    const s = P.createPlantState({}, rng)
    const o = hold(s, RUN, {}, 60, DT, {}, rng)
    expect(o.flow).toBe(o.flowSolved)
  })
})

describe('P5 shaft power and current rise with flow', () => {
  it('has dI/dQ > 0 at a fixed speed over 20-150 l/min, so throttling and clogging lower the current', () => {
    const at = (o: Partial<OpIn>) => {
      const op = P.pumpOperatingPoint({ speed: 0.85, levelM: 1.2, sigmaEff: 1500, tempC: 28.5, xv201: 1, ...o })
      return { q: op.flow, i: P.motorElectrical(0.85, true, P.pumpShaftPower(0.85, op.flow, 0), 0, 1).current }
    }
    const pts = [1, 0.4, 0.25, 0.15, 0.1, 0.07, 0.05, 0.035, 0.025].map((xv201) => at({ xv201 }))
    expect(pts[0]!.q).toBeGreaterThan(150)
    expect(pts[pts.length - 1]!.q).toBeLessThan(25)
    for (let k = 1; k < pts.length; k++) {
      expect(pts[k]!.q).toBeLessThan(pts[k - 1]!.q)
      expect(pts[k]!.i).toBeLessThan(pts[k - 1]!.i)
    }
    expect(at({ sigmaEff: 3000 }).i).toBeLessThan(at({ sigmaEff: 0 }).i)
  })

  it('draws SKAB\'s 2.40 A at the 125 l/min normal point, and less at SKAB\'s throttled points', () => {
    const n = P.normalPoint()
    expect(n.current).toBeCloseTo(2.4, 1)
    const at = (q: number) => {
      let lo = 0.001, hi = 1
      for (let i = 0; i < 60; i++) {
        const m = (lo + hi) / 2
        if (P.pumpOperatingPoint({ speed: W.S_NOM!, levelM: 1.2, sigmaEff: P.START_SIGMA, xv201: m }).flow < q) lo = m
        else hi = m
      }
      return P.motorElectrical(W.S_NOM!, true, P.pumpShaftPower(W.S_NOM!, q, 0), 0, 1).current
    }
    const [p125, p77, p32] = calibration.operatingPoints
    expect(at(p77!.flowLpm)).toBeLessThan(at(p125!.flowLpm))
    expect(at(p32!.flowLpm)).toBeLessThan(at(p77!.flowLpm))
  })
})

describe('P6 dry running and submergence', () => {
  it('puts the minimum submergence at D (1 + 2.3 Fr) and draws air below it', () => {
    const v = 125 / 60000 / ((Math.PI * 0.08 ** 2) / 4)
    expect(P.minSubmergence(125)).toBeCloseTo(0.08 * (1 + (2.3 * v) / Math.sqrt(9.81 * 0.08)), 9)
    expect(P.airEntrainment(1, 125)).toBe(0)
    expect(P.airEntrainment(0, 125)).toBe(1)
  })

  it('a pump that drains T-101 loses its prime, draws no-load current, its discharge falls to the static head, and it heats and vibrates', () => {
    const rng = P.seededRng(6)
    const s = P.createPlantState({ t101Pct: 4 }, rng)
    const healthy = P.vibration(W.S_NOM!, true, s.vibBaseline, 0, 0, 0, 0, 0, 0).accG
    const t0 = s.tmot
    const o = hold(s, RUN, {}, 1800, DT, {}, rng)
    const noLoad = P.motorElectrical(W.S_NOM!, true, 0, 0, 1).current
    expect(o.air).toBeGreaterThan(0.99)
    expect(o.flow).toBeLessThan(0.5)
    expect(o.current).toBeLessThanOrEqual(1.1 * noLoad)
    expect(o.discharge).toBeLessThanOrEqual((o.level101M + W.SUCTION_Z0_M!) * W.BAR_PER_M! + 0.05)
    expect(o.tmot).toBeGreaterThan(t0 + 2)
    expect(o.vib).toBeGreaterThan(1.2 * healthy)
    // stopped with its suction submerged again, the flooded suction primes it
    hold(s, { ...STOP, xv101: true }, {}, 120, DT, {}, rng)
    const primed = hold(s, RUN, {}, 60, DT, {}, rng)
    expect(primed.air).toBeLessThan(0.01)
    expect(primed.flow).toBeGreaterThan(100)
  }, 20000)
})

describe('P7 NPSH', () => {
  it('fits the vapour pressure to the steam tables within 2 % and puts NPSHa at 9-11 m for 1 m of water', () => {
    // IAPWS-95 saturation pressures (kPa)
    for (const [t, p] of [[10, 1.2282], [20, 2.3392], [28.5, 3.894], [40, 7.3849], [80, 47.414]] as const) expect(rel(P.vapourPressureKpa(t), p)).toBeLessThan(0.02)
    const a = P.npshAvailable(1, 125, 28.5, 0)
    expect(a).toBeGreaterThan(9)
    expect(a).toBeLessThan(11)
  })

  it('needs 1-2.5 m of NPSH at duty and does not cavitate in normal operation', () => {
    const r = P.npshRequired(125, W.S_NOM!)
    expect(r).toBeGreaterThan(1)
    expect(r).toBeLessThan(2.5)
    const full = P.pumpOperatingPoint({ speed: 1, levelM: 0.3, sigmaEff: 0, xv201: 1 })
    expect(P.cavitationIntensity(P.npshAvailable(0.3, full.flow, 30, 0) - P.npshRequired(full.flow, 1))).toBe(0)
  })

  it('cavitates from a clogged suction strainer or from hot water, as NPSHa falls below NPSHr', () => {
    const margin = (strainer: number, t: number) => {
      const op = P.pumpOperatingPoint({ speed: 1, levelM: 1, sigmaEff: 1500, tempC: t, strainer, xv201: 1 })
      return P.npshAvailable(1, op.flow, t, strainer) - P.npshRequired(op.flow, 1)
    }
    expect(P.cavitationIntensity(margin(0.98, 28.5))).toBeGreaterThan(0.5)
    expect(P.cavitationIntensity(margin(0, 95))).toBeGreaterThan(0)
    expect(margin(0, 60)).toBeLessThan(margin(0, 20))
  })
})

describe('P8 cavitation signature', () => {
  it('cuts the true flow modestly (head 5-15 %) while FT101 misreads the two-phase flow far lower, with vibration bursts', () => {
    const rng = P.seededRng(8)
    const s = P.createPlantState({}, rng)
    const cmd = { ...RUN, xv101: true, p101SpeedPct: 100 }
    const before = hold(s, cmd, {}, 60, DT, {}, rng)
    let vibMax = 0
    let o = before
    for (let i = 0; i < 120 * 60; i++) {
      o = P.stepPlant(s, cmd, { strainer: 0.97 }, {}, DT, rng)
      vibMax = Math.max(vibMax, o.vib)
    }
    const noCav = P.pumpOperatingPoint({ speed: 1, levelM: o.level101M, sigmaEff: o.sigmaEff, tempC: o.waterTemp, strainer: 0.97, xv201: 1 })
    const cut = 1 - P.headFactor(o.cavitation, 0)
    expect(o.cavitation).toBeGreaterThan(0.5)
    expect(cut).toBeGreaterThan(0.05)
    expect(cut).toBeLessThan(0.15 + 1e-9)
    expect(o.flow / noCav.flow).toBeGreaterThan(0.85)
    expect(o.flow / noCav.flow).toBeLessThan(0.97)
    const tx = P.transmitterValues(s, P.seededRng(1))
    expect(tx.FT101).toBeLessThan(0.6 * o.flow)
    expect(vibMax).toBeGreaterThan(P.vibration(1, true, s.vibBaseline, 0, 0, 0, 0, 0, 0).accG * 1.05)
  }, 20000)
})

describe('P9 motor side of the VFD', () => {
  it('outputs V = V_N s, keeps a magnetising floor of 30-50 % of rated, and closes sqrt3 V I PF = P_el within 1 %', () => {
    for (const s of [0.4, 0.6, W.S_NOM!, 0.85, 1]) {
      const e = P.motorElectrical(s, true, P.pumpShaftPower(s, 150 * s, 0), 0, 1)
      expect(e.voltage).toBeCloseTo(W.MOTOR_V_N! * s, 9)
      expect(rel(Math.sqrt(3) * e.voltage * e.current * e.pf, e.powerW)).toBeLessThan(0.01)
      expect(e.current).toBeGreaterThanOrEqual(0.3 * W.MOTOR_I_RATED!)
    }
    expect(W.MOTOR_I_MAG! / W.MOTOR_I_RATED!).toBeGreaterThanOrEqual(0.3)
    expect(W.MOTOR_I_MAG! / W.MOTOR_I_RATED!).toBeLessThanOrEqual(0.5)
    expect(P.motorElectrical(1, true, 1000, 0, 1).current).toBeLessThan(W.MOTOR_I_RATED!)
  })

  it('ramps from stop to full speed in 5-20 s', () => {
    const rng = P.seededRng(1)
    const s = P.createPlantState({}, rng)
    hold(s, STOP, {}, 30, DT, {}, rng)
    let t = 0
    while (s.p101Speed < 0.999 && t < 60) {
      P.stepPlant(s, { ...RUN, p101SpeedPct: 100 }, {}, {}, DT, rng)
      t += DT
    }
    expect(t).toBeGreaterThanOrEqual(5)
    expect(t).toBeLessThanOrEqual(20)
  })
})

describe('P10 vibration', () => {
  it('scales imbalance as s^4 in acceleration and s^3 in velocity', () => {
    const imb = (s: number) => P.vibration(s, true, 0, 0, 1, 0, 0, 0, 0)
    expect(imb(1).accG / imb(0.5).accG).toBeCloseTo(16, 6)
    expect(imb(1).velMmS / imb(0.5).velMmS).toBeCloseTo(8, 6)
    expect(imb(W.S_NOM!).accG).toBeCloseTo(W.IMBALANCE_G!, 9)
  })

  it('grows bearing content with the defect and the speed, and adds cavitation and dry-running content', () => {
    const v = (s: number, bearing: number, cav = 0, air = 0) => P.vibration(s, true, 0.22, bearing, 0, cav, air, 0, 0).accG
    expect(v(W.S_NOM!, 0.8)).toBeGreaterThan(v(W.S_NOM!, 0.4))
    expect(v(W.S_NOM!, 0.4)).toBeGreaterThan(v(W.S_NOM!, 0))
    expect(P.vibration(1, true, 0, 0.8, 0, 0, 0, 0, 0).accG).toBeGreaterThan(P.vibration(0.6, true, 0, 0.8, 0, 0, 0, 0, 0).accG)
    expect(v(W.S_NOM!, 0, 1)).toBeGreaterThan(v(W.S_NOM!, 0))
    expect(v(W.S_NOM!, 0, 0, 1)).toBeGreaterThan(v(W.S_NOM!, 0))
  })

  it('reads a healthy pump in ISO 10816-1 class I zone A/B, and the alarm limit only past bearing wear 0.7', () => {
    const healthy = P.vibration(W.S_NOM!, true, 0.23, 0, 0, 0, 0, 0, 0)
    expect(healthy.velMmS).toBeGreaterThan(0.71)
    expect(healthy.velMmS).toBeLessThan(1.8)
    // the alarm and trip limits of docs/wtp/physics-v2.md
    expect(P.vibration(W.S_NOM!, true, 0.248, 0.6, 0, 0, 0, 0, 0).accG).toBeLessThan(0.372)
    expect(P.vibration(W.S_NOM!, true, 0.212, 0.8, 0, 0, 0, 0, 0).accG).toBeGreaterThan(0.372)
    expect(P.vibration(W.S_NOM!, true, 0.248, 0.8, 0, 0, 0, 0, 0).accG).toBeLessThan(0.493)
  })
})

describe('P11 filter head loss', () => {
  it('is mostly laminar: dP(Q/2) / dP(Q) lies in 0.40-0.50 at every deposit', () => {
    for (const sigma of [0, 1500, 3000]) {
      const r = P.filterDp(62.5, sigma, 28.5) / P.filterDp(125, sigma, 28.5)
      expect(r).toBeGreaterThan(0.4)
      expect(r).toBeLessThanOrEqual(0.5)
    }
  })

  it('takes mu(T) from a standard fit: the media term at 10 °C is about 1.64x that at 30 °C', () => {
    expect(rel(P.waterViscosity(20), 1.0016e-3)).toBeLessThan(0.01)
    const a = (t: number) => P.filterCoefficients(1000, t).a
    expect(a(10) / a(30)).toBeGreaterThan(1.55)
    expect(a(10) / a(30)).toBeLessThan(1.72)
  })

  it('grows with the captured mass, giving a 24-72 h run at 5 NTU', () => {
    const d = P.depositStep({ sigma: 0, sigmaIrr: 0 }, 125, 5, 0.015, 0, false, 3600)
    expect(d.capturedG).toBeCloseTo((125 * 60 * W.TSS_PER_NTU! * 5 * 0.985) / 1000, 6)
    expect(d.sigma).toBeCloseTo(d.capturedG / W.FILTER_AREA_M2!, 9)
    let sigma = 0, h = 0
    while (P.filterDp(125, sigma, 28.5) < 0.6) {
      sigma += d.sigma
      h++
    }
    expect(h).toBeGreaterThanOrEqual(24)
    expect(h).toBeLessThanOrEqual(72)
  })
})

describe('P12 turbidity removal and ripening', () => {
  it('passes 1-5 % on a ripe bed and tracks a raw step in proportion', () => {
    expect(P.filterPass(0)).toBeGreaterThanOrEqual(0.01)
    expect(P.filterPass(0)).toBeLessThanOrEqual(0.05)
    expect(P.filteredTurbidity(15, 1500, 0) / P.filteredTurbidity(5, 1500, 0)).toBeCloseTo(3, 9)
  })

  it('ripens with tau 900 s after a backwash', () => {
    const rng = P.seededRng(12)
    const s = P.createPlantState({}, rng)
    hold(s, { ...STOP, xv201: false, p202Run: true }, {}, 480, DT, {}, rng)
    hold(s, STOP, {}, 10, DT, {}, rng)
    const a = hold(s, { ...RUN, xv201: false, xv202: true }, {}, 1, DT, {}, rng)
    const b = hold(s, { ...RUN, xv201: false, xv202: true }, {}, 900, DT, {}, rng)
    const clean = P.filteredTurbidity(W.RAW_TURBIDITY_NTU!, b.sigmaEff, 0)
    expect((b.turbidity - clean) / (a.turbidity - clean)).toBeCloseTo(Math.exp(-1), 2)
    expect(b.toWaste).toBeCloseTo(b.flow, 9)
  }, 20000)
})

describe('P13 backwash', () => {
  it('runs at 40 m/h by default, reads the fluidised bed dP (reversed) and lifts the deposit in 8 min', () => {
    expect(P.backwashLpm()).toBeCloseTo((40 * W.FILTER_AREA_M2! * 1000) / 60, 9)
    expect(P.fluidisedBedDp()).toBeCloseTo(((2650 - W.RHO!) * (1 - 0.42) * 9.81 * 0.7) / 1e5, 9)
    const rng = P.seededRng(13)
    const s = P.createPlantState({ sigma: 2800 }, rng)
    const v301 = s.v301
    const o = hold(s, { ...STOP, xv201: false, p202Run: true }, {}, 480, DT, {}, rng)
    expect(o.backwashing).toBe(true)
    expect(o.filterDp).toBeLessThan(-0.9 * P.fluidisedBedDp())
    expect(s.sigma).toBeLessThan(0.03 * 2800)
    // the backwash water came from T-301
    expect(v301 - s.v301).toBeGreaterThan(0.9 * P.backwashLpm() * 8)
  }, 20000)

  it('leaves an irrecoverable residual with fouling, so the post-backwash clean dP rises run to run', () => {
    const cleanDps = (fouling: number) => {
      const rng = P.seededRng(14)
      const s = P.createPlantState({ sigma: 0 }, rng)
      const out: number[] = []
      for (let run = 0; run < 5; run++) {
        s.sigma = 2800
        hold(s, { ...STOP, xv201: false, p202Run: true }, { fouling }, 480, 0.5, {}, rng)
        hold(s, STOP, { fouling }, 20, 0.5, {}, rng)
        out.push(P.filterDp(125, s.sigma * (1 + W.FOULING_GAIN! * fouling) + s.sigmaIrr, 20))
      }
      return out
    }
    const fouled = cleanDps(0.5)
    for (let k = 1; k < 5; k++) expect(fouled[k]!).toBeGreaterThan(fouled[k - 1]!)
    const clean = cleanDps(0)
    for (const dp of clean) expect(rel(dp, clean[0]!)).toBeLessThan(0.05)
  })
})

describe('P14 chlorine and pH', () => {
  it('closes the chlorine mass balance over an hour with demand, decay and outflow', () => {
    const rng = P.seededRng(15)
    const s = P.createPlantState({}, rng)
    const m0 = s.clMass
    const c = controller()
    let cmd: Cmd = { ...RUN, p302Run: true, p302SpeedPct: 40 }
    for (let i = 0; i < 3600 * 10; i++) cmd = c.tick(P.stepPlant(s, cmd, {}, {}, 0.1, rng), 0.1)
    const t = s.totals
    expect(t.dosed).toBeGreaterThan(0)
    expect(Math.abs(m0 + t.dosed - t.decayed - t.demanded - t.clLeft - s.clMass)).toBeLessThan(1e-6 * t.dosed)
  }, 20000)

  it('decays by Arrhenius in T, takes more chlorine with turbidity, and reaches AIT301 after a 60 s dead time', () => {
    expect(P.chlorineDecayPerS(20) * 3600).toBeCloseTo(W.CL_K20_PER_H!, 9)
    expect(P.chlorineDecayPerS(30) / P.chlorineDecayPerS(20)).toBeCloseTo(W.CL_THETA! ** 10, 9)
    expect(W.CL_K20_PER_H).toBeGreaterThanOrEqual(0.1)
    expect(W.CL_K20_PER_H).toBeLessThanOrEqual(0.3)
    const dem = (ntu: number) => P.chlorineStep(1000, 1000, 0, 100, W.CL_DEMAND_BASE! + W.CL_DEMAND_PER_NTU! * ntu, 0, 0, 1).demanded
    expect(dem(1)).toBeGreaterThan(dem(0.1))
    const rng = P.seededRng(16)
    const s = P.createPlantState({ chlorine: 1 }, rng)
    s.clMass = 2 * s.v301
    const quiet = { ...STOP, p302Run: false }
    const at59 = hold(s, quiet, {}, 59, 0.1, {}, rng)
    expect(at59.chlorine).toBeLessThan(1.01)
    const at150 = hold(s, quiet, {}, 91, 0.1, {}, rng)
    expect(at150.chlorine).toBeGreaterThan(1.8)
  })

  it('raises pH with the hypochlorite less in harder water, with no lag but the analyser\'s', () => {
    const rise = (alk: number) => {
      const c = P.rawCarbonate(alk, W.PH_RAW!)
      expect(P.phFromAlkalinity(c.alkEq, c.cT)).toBeCloseTo(W.PH_RAW!, 6)
      return P.phFromAlkalinity(c.alkEq + 2 / 70906, c.cT) - W.PH_RAW!
    }
    expect(rise(20)).toBeGreaterThan(rise(50))
    expect(rise(50)).toBeGreaterThan(rise(150))
    expect(rise(50)).toBeGreaterThan(0)
    const rng = P.seededRng(17)
    const s = P.createPlantState({}, rng)
    const o = hold(s, { ...STOP, p302Run: true, p302SpeedPct: 100 }, {}, 1, 0.1, {}, rng)
    expect(o.phTank).toBeGreaterThan(W.PH_RAW!)
    expect(o.ph).toBeLessThan(o.phTank)
  })
})

describe('P15 water temperature', () => {
  it('drives the filter viscosity, the vapour pressure and the chlorine decay', () => {
    const rng = P.seededRng(18)
    const at = (t: number) => {
      const s = P.createPlantState({}, rng)
      return hold(s, { ...RUN, xv101: true }, { waterTemp: t }, 5, DT, {}, rng)
    }
    const cold = at(10), warm = at(30)
    expect(cold.waterTemp).toBe(10)
    expect(cold.filterDp / cold.flow).toBeGreaterThan(1.3 * (warm.filterDp / warm.flow))
    expect(cold.npshMargin).toBeGreaterThan(warm.npshMargin)
    expect(P.chlorineDecayPerS(30)).toBeGreaterThan(P.chlorineDecayPerS(10))
  })
})

describe('P16 integration', () => {
  it('discretises a lag exactly, whatever the step', () => {
    let a = 0, b = 0
    for (let i = 0; i < 60; i++) a = P.lag(a, 1, 10, 1)
    for (let i = 0; i < 600; i++) b = P.lag(b, 1, 10, 0.1)
    expect(a).toBeCloseTo(b, 12)
    expect(a).toBeCloseTo(1 - Math.exp(-6), 12)
  })

  it('gives the same plant within 1 % at dt 1/60 and 1/240 s', () => {
    const run = (dt: number) => {
      const rng = P.seededRng(20)
      const s = P.createPlantState({ t101Pct: 50 }, rng)
      const c = controller()
      let cmd: Cmd = { ...RUN, p302Run: true, p302SpeedPct: 30 }
      for (let i = 0; i < Math.round(1800 / dt); i++) cmd = c.tick(P.stepPlant(s, cmd, { rawTurbidity: 8 }, {}, dt, rng), dt)
      const o = s.out
      return [o.level101Pct, o.level301Pct, o.flow, s.sigma, o.chlorineTank, o.tmot, o.current, o.filterDp]
    }
    const a = run(1 / 60), b = run(1 / 240)
    a.forEach((v, k) => expect(rel(v, b[k]!), `value ${k}`).toBeLessThan(0.01))
  }, 60000)
})

describe('Instrument profiles and switches', () => {
  it('runs the same physics in both profiles; only the readings differ', () => {
    const run = (profile: string) => {
      const pr = P.seededRng(30), ir = P.seededRng(31)
      const s = P.createPlantState({}, pr)
      let tx: Tx | null = null
      for (let i = 0; i < 120 * 60; i++) {
        P.stepPlant(s, RUN, {}, {}, DT, pr)
        if (i % 60 === 59) tx = P.transmitterValues(s, ir, profile, 1)
      }
      return { out: s.out, tx: tx! }
    }
    const ind = run('industrial'), skab = run('skab')
    expect(skab.out).toEqual(ind.out)
    expect(rel(ind.tx.PT101, ind.out.discharge)).toBeLessThan(0.02)
    const step = Math.abs(skab.tx.PT101 / 0.328 - Math.round(skab.tx.PT101 / 0.328))
    expect(step).toBeLessThan(1e-9)
  })

  it('reads a true gauge PT101 >= 0 with the pump stopped (industrial)', () => {
    const rng = P.seededRng(32)
    const s = P.createPlantState({}, rng)
    hold(s, STOP, {}, 30, DT, {}, rng)
    expect(P.transmitterValues(s, P.seededRng(1)).PT101).toBeGreaterThanOrEqual(0)
  })

  it('trips LSHH101 at 95 % of the true level, independent of LT101', () => {
    const rng = P.seededRng(33)
    const s = P.createPlantState({ t101Pct: 94 }, rng)
    expect(hold(s, STOP, {}, 1, DT, {}, rng).lshh101).toBe(false)
    expect(hold(s, { ...STOP, xv101: true }, {}, 30, DT, {}, rng).lshh101).toBe(true)
  })
})
