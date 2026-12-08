// examples/projects/water-works/parts/_shared/wwPhysics.js: the WTP-3 works' pure physics. Each block pins one
// requirement of docs/wtp3/contract.md (P1-P24) as an invariant, run here without the sim, the parts or the PLCs.
// docs/wtp3/physics.md maps each P-n to these tests. The closed-loop checks use a small stand-in for the §7 control
// that reads the true values, so they test the physics, not a program.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// the modules are plain .js part sources, so their exports are loosely typed here
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any
type Sim = (tag: string) => number
type Cmd = Record<string, boolean | number>

// @ts-expect-error - a plain .js part module, untyped
const W = (await import('../../examples/projects/water-works/parts/_shared/wwPhysics.js')) as Loose
// @ts-expect-error - a plain .js part module, untyped
const B = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPhysics.js')) as Loose
const TAGS = JSON.parse(readFileSync(new URL('../../examples/projects/water-works/wwTags.json', import.meta.url), 'utf8')) as {
  tags: { name: string; bare: string; kind: string; min: number | null; max: number | null }[]
}
const P = W.WW_PH

const DT = 1 / 60
const NONE: Sim = () => 0
const simOf = (tags: Record<string, number>): Sim => (t) => tags[t] ?? 0
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12)
const pct = (z: number) => ((z - P.FILTER_FLOOR_Y) / P.FILTER_SPAN_M) * 100

/** The §7.6 start commands for a plant: P-101A, P-501A and P-401A duty, M-103 and P-102 running, filters in service. */
function startCmd(plant: Loose): Cmd {
  const s = plant.start
  return {
    XV101_OPEN: false, P101A_RUN: true, P101A_SPEED_SP: s.s101 * 100, P101B_RUN: false, P101B_SPEED_SP: 0,
    P102_RUN: true, P102_SPEED_SP: (W.wwPhCoagulation(0, plant.ntu).dOpt * s.prod) / 32, M103_RUN: true, M103_SPEED_SP: 67,
    XV210A_OPEN: true, XV211A_OPEN: true, XV210B_OPEN: true, XV211B_OPEN: true,
    P401A_RUN: true, P401A_SPEED_SP: ((s.cIn + 0.12) * s.prod) / 3, P501A_RUN: true, P501A_SPEED_SP: s.s501 * 100,
  }
}

/** Run a plant for a while at fixed commands (or commands from a function of the last out). Out: the last out. */
function run(plant: Loose, cmd: Cmd | ((o: Loose) => Cmd), sim: Sim, seconds: number, dt = DT, each?: (o: Loose) => void) {
  let out = plant.out
  const n = Math.round(seconds / dt)
  for (let i = 0; i < n; i++) {
    const c = typeof cmd === 'function' ? cmd(out) : cmd
    out = W.wwPhStep(plant, c, sim, dt)
    each?.(out)
  }
  return out
}

/**
 * A stand-in for contract §7, from the true values: the T-101 hysteresis, the intake flow PI under the filter limiter,
 * the coagulant feed-forward, the level PI, the pressure PI, the compound chlorine loop, the permits and the §7.3
 * backwash sequence with its real durations. In: the plant, options. Out: { tick(out, dt) -> Cmd, steps, washes }.
 */
function controller(plant: Loose, o: { force?: Record<string, number>; holdIntake?: boolean } = {}) {
  const s0 = plant.start
  let xv = false, stop = false, flowI = s0.s101 * 100, prodI = s0.prod, prodSp = s0.prod, pI = s0.s501 * 100, clIn = s0.cIn, trimI = 0
  let limit = 60, permit = false, urgent = false, t = 0, lastEnd = -5.7 * 3600
  const steps: Loose = { A: 0, B: 0 }
  const st: Loose = {}
  for (const x of ['A', 'B']) st[x] = { t: 0, req: false, runS: (x === 'A' ? 5.7 : 14.9) * 3600, dpT: 0, ownEnd: -1e9, sub: 0, ntuT: 0, forced: false }
  const washes: { x: string; t: number }[] = []
  const cmd: Cmd = {}
  const tick = (out: Loose, dt: number): Cmd => {
    t += dt
    const V = plant.valves
    const lt101 = (out.z101 / 3) * 100
    const lt301 = (Math.max(0, out.hCw) / 3) * 100
    const lt: Loose = { A: pct(out.filters.A.z), B: pct(out.filters.B.z) }
    const acc = ['A', 'B'].filter((x) => [0, 1, 2, 8, 9].includes(steps[x]))
    const outN = ['A', 'B'].filter((x) => [2, 3, 4, 5, 6, 7].includes(steps[x])).length
    const base = acc.length === 2 && outN === 0 ? 60 : acc.length >= 1 ? 36 : 0
    limit = base * Math.min(1, Math.max(0, (92 - Math.max(0, ...acc.map((x) => lt[x]))) / 4))
    permit = lt301 >= 47 ? true : lt301 < 45 ? false : permit
    urgent = lt301 >= 37 ? true : lt301 < 35 ? false : urgent
    let p203 = false
    let b204 = false
    for (const x of ['A', 'B']) {
      const y = x === 'A' ? 'B' : 'A'
      const s = st[x]
      const f = out.filters[x]
      s.t += dt
      if (steps[x] <= 1) s.runS += f.inService ? dt : 0
      s.dpT = steps[x] <= 2 && (f.dpBar > 0.19 || lt[x] > 86) ? s.dpT + dt : 0
      if (steps[x] <= 1 && (s.dpT >= 60 || s.runS >= 72 * 3600 || (o.force?.[x] !== undefined && t >= o.force[x] && !s.forced))) {
        s.req = true
        if (o.force?.[x] !== undefined && t >= o.force[x]) s.forced = true
      }
      const urg = s.req && lt[x] >= 88
      const go = (n: number) => { steps[x] = n; s.t = 0; s.sub = 0 }
      const perm = () => steps[y] <= 1 && (urg || t - lastEnd >= 7200) && t - s.ownEnd >= 14400 && (permit || (urg && urgent))
      const step = steps[x]
      if (step === 0 && s.req) go(1)
      else if (step === 1 && perm()) go(2)
      else if (step === 2) {
        if (!perm()) go(1)
        else if (out.intake <= 38) { go(3); washes.push({ x, t }) }
      } else if (step === 3 && (lt[x] <= 49 || s.t > 480)) go(4)
      else if (step === 4 && s.sub >= 180) go(5)
      else if (step === 5 && s.t >= 20) go(6)
      else if (step === 6 && s.sub >= 600) go(7)
      else if (step === 7 && s.t >= 120) go(8)
      else if (step === 8) {
        s.ntuT = f.ntu < 0.3 || f.ntu <= out.filters[y].ntu + 0.1 ? s.ntuT + dt : 0
        if ((s.t >= 600 && s.ntuT >= 120) || s.t >= 1800) go(9)
      } else if (step === 9 && s.t >= 6) { go(0); s.req = false; s.runS = 0; s.ownEnd = t; lastEnd = t }
      const k = steps[x]
      cmd[`XV210${x}_OPEN`] = [0, 1, 2, 8, 9].includes(k)
      cmd[`XV211${x}_OPEN`] = [0, 1, 2].includes(k) || (k === 9 && V[`XV215${x}`] <= 0.02)
      cmd[`XV214${x}_OPEN`] = k === 3 || k === 6 || (k === 7 && V[`XV212${x}`] > 0.02)
      cmd[`XV213${x}_OPEN`] = k === 4 || (k === 5 && s.t < 5)
      cmd[`XV215${x}_OPEN`] = k === 8
      if (k === 4) {
        const ready = V[`XV214${x}`] <= 0.02 && V[`XV213${x}`] >= 0.98
        b204 ||= ready
        if (ready && plant.machines.B204.running) s.sub += dt
      }
      if (k === 6) {
        const ready = V[`XV214${x}`] >= 0.98
        p203 ||= ready
        cmd[`XV212${x}_OPEN`] = ready && plant.machines.P203.running
        if (V[`XV212${x}`] > 0.02) s.sub += dt
      } else cmd[`XV212${x}_OPEN`] = false
    }
    cmd.P203_RUN = p203
    cmd.B204_RUN = b204
    const upper = Math.max(30, Math.min(60, limit))
    const eL = 75 - lt301
    prodI = Math.min(upper, Math.max(30, prodI + (3 / 3600) * eL * dt))
    prodSp = Math.min(upper, Math.max(30, prodI + 3 * eL))
    const eP = 4.0 - out.pOut
    if (t > 20) pI = Math.min(100, Math.max(60, pI + 0.4 * eP * dt))
    cmd.P501A_RUN = true
    cmd.P501A_SPEED_SP = t > 20 ? Math.min(100, Math.max(60, pI + 4 * eP)) : pI
    clIn = Math.min(4, Math.max(1, clIn + (0.3 / 14400) * (1.0 - plant.clOutSensed) * dt))
    const et = clIn - plant.clInSensed
    trimI = Math.min(1, Math.max(-0.5, trimI + (0.3 / 600) * et * dt))
    cmd.P401A_RUN = out.service > 5
    cmd.P401A_SPEED_SP = Math.min(100, ((clIn + 0.12) / 3) * (1 + Math.min(1, Math.max(-0.5, trimI + 0.3 * et))) * out.service)
    if (lt101 < 40) xv = true
    if (lt101 > 85) xv = false
    cmd.XV101_OPEN = xv
    const flowSp = Math.min(Math.min(60, Math.max(30, o.holdIntake ? s0.prod : prodSp)), limit)
    stop = lt101 < 25 || flowSp < 20 ? true : lt101 > 30 && flowSp >= 25 ? false : stop
    const eF = flowSp - out.intake
    if (t > 20 && !stop) flowI = Math.min(100, Math.max(70, flowI + (0.4 / 15) * eF * dt))
    cmd.P101A_RUN = !stop
    cmd.P101A_SPEED_SP = t > 20 ? Math.min(100, Math.max(70, flowI + 0.4 * eF)) : flowI
    cmd.P102_RUN = !stop
    cmd.P102_SPEED_SP = (Math.min(40, Math.max(8, 5 + plant.ntuRawSensed)) * Math.max(0, out.intake)) / 32
    cmd.M103_RUN = true
    cmd.M103_SPEED_SP = 67
    return cmd
  }
  return { tick, steps, washes, get limit() { return limit } }
}

/** A closed-loop run with the stand-in. Out: { plant, ctl, out }. */
function closedLoop(sim: Sim, seconds: number, dt: number, o: Parameters<typeof controller>[1] = {}, each?: (out: Loose, ctl: Loose, plant: Loose) => void, init?: (plant: Loose) => void) {
  const plant = W.wwPhCreatePlant({ seed: 3 }, sim)
  init?.(plant)
  const ctl = controller(plant, o)
  let out = W.wwPhStep(plant, startCmd(plant), sim, dt)
  const n = Math.round(seconds / dt)
  for (let i = 0; i < n; i++) {
    out = W.wwPhStep(plant, ctl.tick(out, dt), sim, dt)
    each?.(out, ctl, plant)
  }
  return { plant, ctl, out }
}

describe('wwPhysics › equivalence with WTP-B (§11.3)', () => {
  const WB = B.WTP
  const pumpB = { h0: WB.P101_H0_BAR, k: WB.P101_KP, p0W: WB.PUMP_P_SH0, cW: WB.PUMP_C_SH }
  const motorB = { vN: WB.MOTOR_V_N, iMag: WB.MOTOR_I_MAG, noLoadW: WB.MOTOR_NOLOAD_W, kCu: WB.MOTOR_K_CU, loadLossFrac: 0, bearingCurrent: WB.BEARING_CURRENT, bearingCurrentOnset: WB.BEARING_CURRENT_ONSET, bearingHeatW: WB.BEARING_HEAT_W, bearingHeatOnset: WB.BEARING_HEAT_ONSET }
  const vibB = { sNom: WB.S_NOM, baseIdle: WB.VIB_BASE_IDLE, stoppedG: WB.VIB_STOPPED_G, stoppedVel: WB.VEL_STOPPED_MM_S, baseHz: WB.VEL_BASE_HZ, cavRise: WB.CAV_VIB_RISE, cavHz: WB.CAV_HZ, bearingG: WB.BEARING_G, bearingHz: WB.BEARING_HZ, bearingMod: WB.BEARING_MOD, bearingModHz: WB.BEARING_MOD_HZ, imbalanceG: WB.IMBALANCE_G, imbalanceExp: WB.IMBALANCE_EXP, rpmFull: WB.P101_RPM_FULL, dryG: WB.DRY_G, dryHz: WB.DRY_HZ, g: WB.G }
  const bedB = { d: WB.SAND_D_M, eps: WB.SAND_EPS, psi: WB.SAND_PSI, depth: WB.SAND_DEPTH_M, rho: WB.RHO, rhoS: WB.SAND_RHO, g: WB.G, velPerFlow: 1 / 60000 / WB.FILTER_AREA_M2, outPerM: WB.BAR_PER_M, beta: WB.FILTER_BETA, nozzleK: WB.FILTER_NOZZLE_K }
  const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9 * Math.max(1, Math.abs(b)))

  it('the pump point reproduces pumpOperatingPoint over speeds, levels, deposits, cavitation and air', () => {
    for (const speed of [0.4, 0.7, 0.9, 1.0]) for (const levelM of [0.2, 1.2, 1.9]) for (const sigmaEff of [0, 1500, 4000]) for (const [cav, air] of [[0, 0], [0.5, 0.1]]) {
      const o = { speed, levelM, sigmaEff, tempC: 22, strainer: 0.3, xv201: 1, xv202: 0, cav, air }
      const ref = B.pumpOperatingPoint(o)
      const fc = B.filterCoefficients(sigmaEff, 22)
      const suctionStatic = (levelM + WB.SUCTION_Z0_M) * WB.BAR_PER_M
      const kSuct = WB.K_SUCT_LINE + B.strainerK(0.3)
      const hf = W.wwPhHeadFactor({ headCut: WB.CAV_HEAD_CUT }, cav, air)
      close(hf, B.headFactor(cav, air))
      const mine = W.wwPhPumpPoint(pumpB, { speed, headFactor: hf, hStatic: WB.T301_INLET_Z_M * WB.BAR_PER_M - suctionStatic, kLin: fc.a, kQuad: kSuct + fc.b + ref.kDown })
      close(mine.flow, ref.flow)
      close(mine.head, ref.head)
    }
  })

  it('the shaft power, motor and vibration reproduce WTP-B', () => {
    for (const s of [0.3, 0.699, 1]) for (const q of [0, 80, 190]) for (const air of [0, 0.4]) close(W.wwPhShaftPower(pumpB, s, q, air), B.pumpShaftPower(s, q, air))
    for (const s of [0.4, 0.699, 1]) for (const shaft of [100, 370, 900]) for (const bearing of [0, 0.5, 0.9]) {
      const a = W.wwPhMotorElectrical(motorB, s, true, shaft, bearing, 1.01)
      const b = B.motorElectrical(s, true, shaft, bearing, 1.01)
      for (const k of ['voltage', 'current', 'powerW', 'pf', 'lossW']) close(a[k], b[k])
    }
    for (const s of [0.5, 0.699, 0.9]) for (const bearing of [0, 0.6]) for (const imb of [0, 0.5]) for (const t of [0, 13.7]) {
      const a = W.wwPhVibration(vibB, s, true, 0.23, bearing, imb, 0.3, 0.2, 0.01, t)
      const b = B.vibration(s, true, 0.23, bearing, imb, 0.3, 0.2, 0.01, t)
      close(a.accG, b.accG)
      close(a.velMmS, b.velMmS)
    }
  })

  it('the filter head loss, deposit and fluidised bed reproduce WTP-B', () => {
    close(W.wwPhMediaA20(bedB), B.filterMediaA20())
    for (const q of [40, 125, 200]) for (const sigma of [0, 1500, 3500]) for (const t of [5, 20, 28.5]) {
      close(W.wwPhFilterDp(bedB, q, sigma, t), B.filterDp(q, sigma, t))
      const a = W.wwPhFilterCoefficients(bedB, sigma, t)
      const b = B.filterCoefficients(sigma, t)
      close(a.a, b.a)
      close(a.b, b.b)
    }
    for (const w of [0, 0.4, 1]) close(W.wwPhEffectiveDeposit({ gain: WB.FOULING_GAIN }, 1200, 80, w), B.effectiveDeposit(1200, 80, w))
    close(W.wwPhFluidisedDp(bedB), B.fluidisedBedDp())
  })
})

describe('wwPhysics › interfaces (§11.4, §6)', () => {
  const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
  const r = W.wwPhTick(plant, startCmd(plant), NONE, DT)

  it('view has exactly the frozen shape of §11.4', () => {
    const machines = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']
    const valves = ['XV101', ...['A', 'B'].flatMap((x) => ['210', '211', '212', '213', '214', '215'].map((v) => `XV${v}${x}`))]
    expect(Object.keys(r.view).sort()).toEqual(['airScour', 'backwashing', 'levelsM', 'running', 'speeds', 'valves'])
    expect(Object.keys(r.view.levelsM).sort()).toEqual(['F201A', 'F201B', 'T101', 'T102', 'T103', 'T301', 'T401'])
    expect(Object.keys(r.view.speeds).sort()).toEqual([...machines].sort())
    expect(Object.keys(r.view.running).sort()).toEqual([...machines].sort())
    expect(Object.keys(r.view.valves).sort()).toEqual([...valves].sort())
    expect(Object.keys(r.view.airScour).sort()).toEqual(['F201A', 'F201B'])
    expect(Object.keys(r.view.backwashing).sort()).toEqual(['F201A', 'F201B'])
    for (const v of Object.values(r.view.speeds) as number[]) expect(v).toBeGreaterThanOrEqual(0)
  })

  it('tx maps every §6.2 transmitter, with the spans of wwTags.json', () => {
    const ai = TAGS.tags.filter((t) => t.kind === 'AI')
    expect(Object.keys(r.tx).sort()).toEqual(ai.map((t) => t.bare).sort())
    for (const [tag, , lo, hi] of W.WW_PH_TRANSMITTERS) {
      const t = ai.find((x) => x.bare === tag)!
      expect([tag, lo, hi]).toEqual([tag, t.min, t.max])
    }
  })

  it('every DI feedback and every TRUTH_ tag of wwTags.json is produced', () => {
    const di = TAGS.tags.filter((t) => t.kind === 'DI').map((t) => t.bare)
    for (const tag of di.filter((t) => !t.startsWith('HS_'))) expect(typeof r.feedback[tag], tag).toBe('boolean')
    const truth = TAGS.tags.filter((t) => t.kind === 'TRUTH').map((t) => t.name)
    expect(Object.keys(r.truth).sort()).toEqual([...truth].sort())
  })
})

describe('wwPhysics › P1 sizing', () => {
  const pump = W.WW_PH_PUMPS.P101
  const intake = (s: number, z: number) => W.wwPhParallelPoint(pump, [{ speed: s, headFactor: 1 }], P.INTAKE_TOP_M - z, P.INTAKE_K).total
  const speedFor = (q: number, z: number) => W.wwPhSolveFalling((s: number) => q - intake(s, z), 0.5, 1.2)

  it('the intake meets §3.2: >= 63 m3/h at full speed and T-101 0.5 m, and the speed table', () => {
    expect(intake(1, 0.5)).toBeGreaterThanOrEqual(63)
    expect(intake(1, 1.5)).toBeCloseTo(71.1, 0)
    expect(intake(1, 0.5)).toBeCloseTo(66.6, 0)
    expect(speedFor(60, 1.8)).toBeCloseTo(0.91, 2)
    expect(speedFor(60, 0.75)).toBeCloseTo(0.95, 2)
    expect(speedFor(32.16, 1.8)).toBeCloseTo(0.738, 2)
  })

  it('P-501 at full speed delivers >= 1.3 x the 58.5 m3/h peak hour at 4.0 bar, and the §3.7 speeds', () => {
    const p5 = W.WW_PH_PUMPS.P501
    const head = (q: number, h: number) => W.wwPhBarToM(4.0) + P.OUTLET_Y_M - h + P.WORKS_K * q * q
    const full = W.wwPhSolveFalling((q: number) => W.wwPhPumpFlowAtHead(p5, 1, 1, head(q, 2.25)) - q, 0, 200)
    expect(full).toBeGreaterThanOrEqual(1.3 * 58.5)
    const speed = (q: number, h: number) => Math.sqrt((head(q, h) + p5.k * q * q) / p5.h0)
    expect(speed(70, 0.8)).toBeCloseTo(0.93, 2)
    expect(speed(58.5, 2.25)).toBeCloseTo(0.89, 2)
    expect(speed(32.16, 2.25)).toBeCloseTo(0.835, 2)
  })

  it('a 12 h closed-loop day at 5 NTU keeps the §3.6 bands: clear-well 30-85 %, CT >= 15, no overflow, production <= 60', () => {
    let cwMin = 100, cwMax = 0, ctMin = 1e9, over = 0, prodMax = 0, lt101Min = 100, lt101Max = 0
    closedLoop(NONE, 12 * 3600, 0.5, {}, (o) => {
      if (o.t < 3600) return
      const lt = (Math.max(0, o.hCw) / 3) * 100
      cwMin = Math.min(cwMin, lt)
      cwMax = Math.max(cwMax, lt)
      ctMin = Math.min(ctMin, o.ctEpa)
      over += o.over101 + o.over103 + o.over301 + o.filters.A.qOver + o.filters.B.qOver
      prodMax = Math.max(prodMax, o.intake)
      lt101Min = Math.min(lt101Min, (o.z101 / 3) * 100)
      lt101Max = Math.max(lt101Max, (o.z101 / 3) * 100)
    })
    expect(cwMin).toBeGreaterThanOrEqual(30)
    expect(cwMax).toBeLessThanOrEqual(85)
    expect(ctMin).toBeGreaterThanOrEqual(15)
    expect(over).toBe(0)
    expect(prodMax).toBeLessThanOrEqual(60.5)
    expect(lt101Min).toBeGreaterThanOrEqual(35)
    expect(lt101Max).toBeLessThanOrEqual(90)
  })
})

describe('wwPhysics › P2 mass balance', () => {
  it('every vessel and the works close within 0.1 % over 24 h with washes (a forced one included)', () => {
    const sim = NONE
    let v0: Loose = null
    const { plant } = closedLoop(sim, 24 * 3600, 0.5, { force: { A: 3600 } }, undefined, (pl) => {
      const fv = (x: string) => P.FILTER_AREA_M2 * (pl.filters[x].z - P.FILTER_SAND_Y)
      v0 = { t101: pl.v101, t103: pl.v103, fA: fv('A'), fB: fv('B'), cw: pl.vcw, t102: pl.v102L, t401: pl.v401L }
    })
    const T = plant.totals
    const fv = (x: string) => P.FILTER_AREA_M2 * (plant.filters[x].z - P.FILTER_SAND_Y)
    const close = (dv: number, net: number, scale: number) => expect(Math.abs(dv - net)).toBeLessThan(1e-3 * scale)
    expect(T.wash).toBeGreaterThan(10)
    close(plant.v101 - v0.t101, T.raw - T.intake - T.over101, T.raw)
    close(plant.v103 - v0.t103, T.intake - T.floc - T.over103, T.intake)
    close(fv('A') + fv('B') - v0.fA - v0.fB, T.filterIn + T.backwash - T.service - T.waste - T.wash - T.overF, T.filterIn)
    close(plant.vcw - v0.cw, T.service - T.highLift - T.backwash - T.over301, T.service)
    close(plant.v102L - v0.t102, -T.p102L, 1)
    close(plant.v401L - v0.t401, -T.p401L, 1)
    const stored = plant.v101 + plant.v103 + fv('A') + fv('B') + plant.vcw - (v0.t101 + v0.t103 + v0.fA + v0.fB + v0.cw)
    close(T.raw, T.highLift + T.over101 + T.over103 + T.overF + T.over301 + T.wash + T.waste + stored, T.raw)
  })
})

describe('wwPhysics › P3 gravity cascade', () => {
  it('equal deposits split 50/50; a shut inlet sends all to the other; none with both shut', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, simOf({ SIM_DEPOSIT_A0: 0.5, SIM_DEPOSIT_B0: 0.5 }))
    const cmd = startCmd(plant)
    let o = run(plant, cmd, NONE, 300)
    expect(rel(o.filters.A.qIn, o.filters.B.qIn)).toBeLessThan(1e-9)
    o = run(plant, { ...cmd, XV210B_OPEN: false }, NONE, 30)
    expect(o.filters.B.qIn).toBe(0)
    expect(rel(o.filters.A.qIn, o.floc)).toBeLessThan(1e-9)
    o = run(plant, { ...cmd, XV210A_OPEN: false, XV210B_OPEN: false }, NONE, 600)
    expect(o.floc).toBe(0)
    expect(o.y103).toBeGreaterThan(P.T103_WEIR_Y + 0.1)
  })

  it('the level rises with deposit at constant flow; no flow with both outlets shut; filter-to-waste runs at the service rate', () => {
    const lv = (f: number) => W.wwPhFilterLevel(25, f * P.SIGMA_T, 15)
    expect(lv(0.6)).toBeGreaterThan(lv(0.4))
    const fc = W.wwPhFilterCoefficients(W.WW_PH_BED, 600, 15)
    expect(W.wwPhFilterOutflow(6.5, fc.a, fc.b, 0, 0).total).toBe(0)
    const service = W.wwPhFilterOutflow(6.5, fc.a, fc.b, 1, 0)
    const waste = W.wwPhFilterOutflow(6.5, fc.a, fc.b, 0, 1)
    expect(service.total).toBeGreaterThan(0)
    expect(rel(waste.waste, service.service)).toBeLessThan(1e-12)
  })
})

describe('wwPhysics › P4 one operating point per pump', () => {
  it('each running pump sits on its curve and on the system within 0.01 bar', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const o = run(plant, startCmd(plant), NONE, 120)
    const p1 = W.WW_PH_PUMPS.P101
    const s1 = plant.machines.P101A.speed
    const curve1 = p1.h0 * s1 * s1 - p1.k * o.flow101[0] ** 2
    const system1 = P.INTAKE_TOP_M - o.z101 + P.INTAKE_K * o.intake ** 2
    expect(W.wwPhMToBar(Math.abs(curve1 - system1))).toBeLessThan(0.01)
    const p5 = W.WW_PH_PUMPS.P501
    const s5 = plant.machines.P501A.speed
    const curve5 = p5.h0 * s5 * s5 - p5.k * o.flow501[0] ** 2
    const system5 = W.wwPhBarToM(o.pOut) + P.OUTLET_Y_M - o.hCw + P.WORKS_K * o.highLift ** 2
    expect(W.wwPhMToBar(Math.abs(curve5 - system5))).toBeLessThan(0.01)
  })

  it('in parallel at equal speed the total lies between one and two pumps; at 70 % and 85 % the slower gives 0', () => {
    const p1 = W.WW_PH_PUMPS.P101
    const one = W.wwPhParallelPoint(p1, [{ speed: 0.85, headFactor: 1 }], 6.5, P.INTAKE_K).total
    const two = W.wwPhParallelPoint(p1, [{ speed: 0.85, headFactor: 1 }, { speed: 0.85, headFactor: 1 }], 6.5, P.INTAKE_K).total
    expect(two).toBeGreaterThan(one)
    expect(two).toBeLessThan(2 * one)
    const mixed = W.wwPhParallelPoint(p1, [{ speed: 0.85, headFactor: 1 }, { speed: 0.7, headFactor: 1 }], 6.5, P.INTAKE_K)
    expect(mixed.flows[1]).toBe(0)
    expect(mixed.flows[0]).toBeGreaterThan(40)
  })
})

describe('wwPhysics › P5 NPSH and submergence', () => {
  it('NPSHa of P-101 at 0.5 m of submergence and 62 m3/h, 15 degC, is 10.4 +- 0.5 m', () => {
    const z = P.T101_OUTLET_CL_M + 0.5
    const npsha = W.wwPhNpshAvailable(z - P.P101_EYE_M, P.P101_SUCTION_K * 62 * 62, 15)
    expect(npsha).toBeGreaterThan(9.9)
    expect(npsha).toBeLessThan(10.9)
    expect(W.wwPhMinSubmergence(0.15, 66 / 3600)).toBeCloseTo(0.45, 2)
  })

  /** P-501A held at a clear-well level, drawing about 70 m3/h (the design flow S is stated at). Out: the last out and the no-load current. */
  const p501At = (h: number) => {
    const sim = simOf({ SIM_DEMAND_SCALE: 70 / 32.16 })
    const plant = W.wwPhCreatePlant({ seed: 1 }, sim)
    const cmd = { ...startCmd(plant), P501A_SPEED_SP: 100 }
    const hold = () => { plant.vcw = W.wwPhCwVolumes(h).total }
    hold()
    let o = plant.out
    for (let i = 0; i < 120 * 60; i++) { o = W.wwPhStep(plant, cmd, sim, DT); hold() }
    const noLoad = W.wwPhMotorElectrical(W.WW_PH_MOTORS.M15KW, plant.machines.P501A.speed, true, 0, 0, 1).current
    return { o, plant, noLoad }
  }

  it('P-501 drawing the sump at -0.5 m loses its prime: air > 0.3, current at no-load; at +0.3 m it draws no air', () => {
    const low = p501At(-0.5)
    expect(low.plant.machines.P501A.air).toBeGreaterThan(0.3)
    expect(low.o.cond.P501A.current).toBeLessThanOrEqual(1.1 * low.noLoad)
    const high = p501At(0.3)
    expect(high.plant.machines.P501A.air).toBe(0)
  })

  it('P-101 drawing T-101 below its submergence (0.5 m, S about 0.45 m) loses its prime: vibration rises, the current falls', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const cmd = { ...startCmd(plant), P101A_SPEED_SP: 100 }
    const healthy = run(plant, cmd, NONE, 30)
    const hold = () => { plant.v101 = 0.5 * P.T101_AREA_M2 }
    hold()
    let o = plant.out
    for (let i = 0; i < 60 * 60; i++) { o = W.wwPhStep(plant, cmd, NONE, DT); hold() }
    expect(plant.machines.P101A.air).toBeGreaterThan(0.9)
    expect(o.cond.P101A.vel).toBeGreaterThan(2 * healthy.cond.P101A.vel)
    expect(o.cond.P101A.current).toBeLessThan(0.7 * healthy.cond.P101A.current)
    const cm = W.WW_PH_CONDITION.P101
    expect(W.wwPhBearingTempTarget(cm, 30, 1, true, 0, 1)).toBeGreaterThan(W.wwPhBearingTempTarget(cm, 30, 1, true, 0, 0) + 10)
    // a pump that has lost its prime delivers next to nothing
    expect(o.intake).toBeLessThan(0.2 * healthy.intake)
  })
})

describe('wwPhysics › P6 shaft power rises with flow', () => {
  it('dI/dQ > 0 at fixed speed for P-101, P-203 and P-501', () => {
    const cases: [Loose, Loose, number][] = [[W.WW_PH_PUMPS.P101, W.WW_PH_MOTORS.M4KW, 0.85], [W.WW_PH_PUMPS.P203, W.WW_PH_MOTORS.M4KW, 1], [W.WW_PH_PUMPS.P501, W.WW_PH_MOTORS.M15KW, 0.85]]
    for (const [pump, motor, s] of cases) {
      let last = -1
      for (const q of [0, 20, 40, 60, 80, 100]) {
        const i = W.wwPhMotorElectrical(motor, s, true, W.wwPhShaftPower(pump, s, q, 0), 0, 1).current
        expect(i).toBeGreaterThan(last)
        last = i
      }
      const shut = W.wwPhShaftPower(pump, 1, 0, 0)
      expect(shut / pump.p0W).toBe(1)
    }
  })
})

describe('wwPhysics › P7 motors', () => {
  it('sqrt3 V I pf = P_el within 1 % for every motor, and M-103 draws about 0.50 A at 67 %', () => {
    for (const m of Object.values(W.WW_PH_MOTORS) as Loose[]) for (const s of [0.5, 0.8, 1]) {
      const e = W.wwPhMotorElectrical(m, s, true, 0.3 * m.vN * m.iRated, 0, 1)
      expect(rel(Math.sqrt(3) * e.voltage * e.current * e.pf, e.powerW)).toBeLessThan(0.01)
      expect(e.voltage).toBeCloseTo(m.vN * s, 9)
    }
    const m103 = W.wwPhMotorElectrical(W.WW_PH_MOTORS.M037, 0.67, true, 90.7 / 0.94, 0, 1)
    expect(m103.current).toBeGreaterThan(0.47)
    expect(m103.current).toBeLessThan(0.53)
  })

  it('a VFD ramps 0 -> 100 % in 10 s; a DOL current is within 2 % of its running value 2 s after the start', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const cmd = { ...startCmd(plant), P101A_SPEED_SP: 100 }
    run(plant, cmd, NONE, 9.9)
    expect(plant.machines.P101A.speed).toBeLessThan(1)
    run(plant, cmd, NONE, 0.2)
    expect(plant.machines.P101A.speed).toBe(1)
    const o2 = run(plant, { ...cmd, B204_RUN: true }, NONE, 0.05)
    expect(o2.cond.B204.current).toBeGreaterThan(4 * W.WW_PH_MOTORS.M7KW5.iRated)
    const o = run(plant, { ...cmd, B204_RUN: true }, NONE, 1.95)
    const steady = run(plant, { ...cmd, B204_RUN: true }, NONE, 5).cond.B204.current
    expect(rel(o.cond.B204.current, steady)).toBeLessThan(0.02)
  })
})

describe('wwPhysics › P8 static mixer', () => {
  it('G at 62 m3/h and 15 degC is 3000 +- 150 /s, with 0.45 m of loss', () => {
    const m = W.wwPhStaticMixer(62, 15)
    expect(m.g).toBeGreaterThan(2850)
    expect(m.g).toBeLessThan(3150)
    expect(m.headM).toBeCloseTo(0.45, 2)
    // §3.3 rounds this to 2100; G goes as Q^1.5, so 3000 x (48/62)^1.5 = 2040 (and 1330 at 36 m3/h)
    expect(Math.abs(W.wwPhStaticMixer(48, 15).g - 2040)).toBeLessThan(50)
    expect(Math.abs(W.wwPhStaticMixer(36, 15).g - 1330)).toBeLessThan(50)
  })
})

describe('wwPhysics › P9 flocculator', () => {
  it('at 67 % (tip 0.6 m/s) P is 90 +- 5 W and G 50 +- 2 /s at 15 degC, 43.5 +- 2 at 5 degC', () => {
    const f15 = W.wwPhFlocculator(0.67, 15, 31.8, 48)
    expect(f15.tipMs).toBeCloseTo(0.6, 2)
    expect(f15.powerW).toBeGreaterThan(85)
    expect(f15.powerW).toBeLessThan(95)
    expect(Math.abs(f15.g - 50)).toBeLessThan(2)
    expect(Math.abs(W.wwPhFlocculator(0.67, 5, 31.8, 48).g - 43.5)).toBeLessThan(2)
    expect(W.wwPhFlocculator(0.67, 15, 31.8, 48).fFloc).toBe(1)
  })

  it('a stopped reel gives the 0.30 floor, and the filtered turbidity rises by 1.7', () => {
    const stopped = W.wwPhFlocculator(0, 15, 31.8, 48)
    expect(stopped.fFloc).toBe(0.3)
    expect(W.wwPhCoagulatedPass(1, stopped.fFloc) / W.wwPhCoagulatedPass(1, 1)).toBeCloseTo(1.7, 6)
  })
})

describe('wwPhysics › P10 coagulation', () => {
  it('pass at D_opt is 0.015 (0.0255 with the reel stopped), 0.50 with no coagulant, and monotonic in D', () => {
    const at = (d: number, ntu: number, ff = 1) => W.wwPhCoagulatedPass(W.wwPhCoagulation(d, ntu).eff, ff)
    expect(Math.abs(at(10, 5) - 0.015)).toBeLessThan(0.001)
    expect(Math.abs(at(10, 5, 0.3) - 0.0255)).toBeLessThan(0.001)
    expect(at(0, 5)).toBe(0.5)
    let last = 1
    for (let d = 0; d <= 20; d += 0.5) {
      const p = at(d, 5)
      expect(p).toBeLessThanOrEqual(last)
      last = p
    }
  })

  it('the delivered dose is 640 g/L x Q_P102 / Q_FT101, and 10 mg/L of alum lowers the pH by 0.25-0.35 at alkalinity 50', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const o = run(plant, startCmd(plant), NONE, 60)
    expect(o.doseMix).toBeCloseTo((640 * o.p102Lph) / o.intake, 9)
    const carb = B.rawCarbonate(50, 7.2)
    const ph = B.phFromAlkalinity(carb.alkEq - (0.5 * 10) / 50040, carb.cT)
    expect(7.2 - ph).toBeGreaterThan(0.25)
    expect(7.2 - ph).toBeLessThan(0.35)
  })
})

describe('wwPhysics › P11 filter head loss', () => {
  const bed = W.WW_PH_BED
  it('dP(Q/2)/dP(Q) in 0.40-0.50 at a fixed deposit', () => {
    for (const s of [0, 650, 1306]) {
      const r = W.wwPhFilterDp(bed, 12.5, s, 15) / W.wwPhFilterDp(bed, 25, s, 15)
      expect(r).toBeGreaterThan(0.4)
      expect(r).toBeLessThan(0.5)
    }
  })

  it('the clean media is 0.42 m at 5 m/h and 20 degC; terminal 1.94 m at sigma_T; the run at 5 NTU, 5 m/h, 15 degC is 22 +- 2 h', () => {
    expect(W.wwPhMediaA20(bed) * 25).toBeCloseTo(0.42, 2)
    expect(W.wwPhFilterDp(bed, 25, P.SIGMA_T, 15)).toBeCloseTo(P.TERMINAL_HEAD_M, 1)
    const pass = W.wwPhCoagulatedPass(1, 1)
    const solids = P.TSS_PER_NTU * 5 + P.FLOC_SOLIDS_PER_ALUM * 10
    const runH = P.SIGMA_T / (solids * (1 - pass) * 5)
    expect(Math.abs(runH - 22)).toBeLessThan(2)
  })

  it('the media term at 5 degC is 1.6 +- 0.1 x that at 25 degC; the level at f 0.97 and 7.2 m/h is +8.00 +- 0.05', () => {
    const media = (t: number) => W.wwPhFilterCoefficients(bed, 600, t).a
    expect(Math.abs(media(5) / media(25) - 1.6)).toBeLessThan(0.1)
    expect(Math.abs(W.wwPhFilterLevel(36, 0.97 * P.SIGMA_T, 15) - 8.0)).toBeLessThan(0.05)
  })
})

describe('wwPhysics › P12 turbidity removal and ripening', () => {
  it('a 5 -> 15 NTU raw step moves the filtered turbidity in proportion once T-103 has mixed', () => {
    const tags: Record<string, number> = {}
    let n5 = 0
    const { out } = closedLoop(simOf(tags), 10 * 3600, 1, {}, (o) => {
      if (o.t === 1800) { n5 = o.filters.A.ntu; tags.SIM_RAW_TURBIDITY = 15 }
    })
    // the jar-test dose follows the raw water, so the pass stays at 1.5 %: three times the raw, three times the filtered
    expect(out.filters.A.ntu / n5).toBeGreaterThan(2.8)
    expect(out.filters.A.ntu / n5).toBeLessThan(3.2)
  })

  it('the ripening spike decays with tau 900 +- 50 s', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const ctl = controller(plant, { force: { A: 5 } })
    let o = W.wwPhStep(plant, startCmd(plant), NONE, 0.5)
    let t0 = -1
    let tau = 0
    for (let i = 0; i < 4 * 3600 * 2 && !tau; i++) {
      o = W.wwPhStep(plant, ctl.tick(o, 0.5), NONE, 0.5)
      const r = plant.filters.A.ripen
      if (t0 < 0 && r > 0.99) t0 = o.t
      if (t0 >= 0 && r <= Math.exp(-1)) tau = o.t - t0
    }
    expect(tau).toBeGreaterThan(850)
    expect(tau).toBeLessThan(950)
  })
})

describe('wwPhysics › P13 backwash with air scour', () => {
  it('drain-down from +7.2 to +5.65 takes 150-240 s with a peak <= 250 m3/h', () => {
    expect(W.wwPhDrainFlow(7.2, 1)).toBeCloseTo(240, -1)
    let z = 7.2
    let t = 0
    let peak = 0
    while (z > 5.65 && t < 1000) {
      const q = W.wwPhDrainFlow(z, 1)
      peak = Math.max(peak, q)
      z -= (q * 0.1) / 3600 / P.FILTER_AREA_M2
      t += 0.1
    }
    expect(t).toBeGreaterThan(150)
    expect(t).toBeLessThan(240)
    expect(peak).toBeLessThanOrEqual(250)
  })

  /** One forced wash of A in closed loop. Out: { before, after, ft204 } with A's deposit and the wash-flow trace. */
  const washA = (sim: Sim) => {
    const plant = W.wwPhCreatePlant({ seed: 2 }, sim)
    const ctl = controller(plant, { force: { A: 5 } })
    let o = W.wwPhStep(plant, startCmd(plant), sim, 0.1)
    let before = -1
    let opened = -1
    let reach98 = -1
    let final = 0
    for (let i = 0; i < 3 * 3600 * 10; i++) {
      o = W.wwPhStep(plant, ctl.tick(o, 0.1), sim, 0.1)
      if (ctl.steps.A === 4 && before < 0) before = plant.filters.A.sigma
      if (ctl.steps.A === 6 && opened < 0 && plant.valves.XV212A > 0) opened = o.t
      if (ctl.steps.A === 6 && opened > 0 && o.t - opened > 100) final = o.wash.flow
      if (ctl.steps.A === 7) break
    }
    return { plant, before, after: plant.filters.A.sigma, opened, final, reach98, ctl }
  }

  it('the air scour plus 10 min of water lifts >= 98 % of the deposit at fouling 0', () => {
    const r = washA(NONE)
    expect(r.before).toBeGreaterThan(200)
    expect(r.after / r.before).toBeLessThan(0.02)
  })

  it('FT-204 reaches 98 % of its rate 25-35 s after XV-212 opens, near 100 m3/h at the 75 % clear-well', () => {
    const plant = W.wwPhCreatePlant({ seed: 2 }, NONE)
    const cmd: Cmd = { ...startCmd(plant), XV210A_OPEN: false, XV211A_OPEN: false, XV214A_OPEN: true, P203_RUN: true }
    run(plant, cmd, NONE, 30, 0.1)
    let o = plant.out
    const trace: [number, number][] = []
    for (let i = 0; i < 1200; i++) {
      o = W.wwPhStep(plant, { ...cmd, XV212A_OPEN: true }, NONE, 0.1)
      trace.push([(i + 1) * 0.1, o.wash.flow])
    }
    const final = trace.at(-1)![1]
    expect(final).toBeGreaterThan(95)
    expect(final).toBeLessThan(105)
    const t98 = trace.find(([, q]) => q >= 0.98 * final)![0]
    expect(t98).toBeGreaterThan(25)
    expect(t98).toBeLessThan(35)
  })

  it('the HV-203 rate follows the clear-well level as §3.4 tabulates (+6 / -13 %)', () => {
    const rate = (h: number) => {
      const lift = P.FILTER_LIP_Y - h + W.wwPhFluidisedDp(W.WW_PH_BED)
      return W.wwPhPumpPoint(W.WW_PH_PUMPS.P203, { speed: 1, headFactor: 1, hStatic: lift, kLin: 0, kQuad: P.P203_SYSTEM_K }).flow
    }
    expect(rate(3.0)).toBeCloseTo(106, 0)
    expect(rate(2.25)).toBeCloseTo(100, 0)
    expect(rate(0.84)).toBeCloseTo(87, 0)
    expect(rate(0.3)).toBeCloseTo(82, 0)
    expect(W.wwPhFluidisedDp({ ...W.WW_PH_BED, outPerM: 1 / P.M_PER_BAR })).toBeCloseTo(0.066, 3)
  })

  it('with fouling 0.5 the post-wash clean DPT rises wash to wash', () => {
    const sim = simOf({ SIM_F201A_FOULING_W0: 0.5, SIM_DEPOSIT_A0: 0.9 })
    const plant = W.wwPhCreatePlant({ seed: 2 }, sim)
    const ctl = controller(plant)
    let o = W.wwPhStep(plant, startCmd(plant), sim, 1)
    const clean: Loose = []
    let last = ctl.steps.A
    for (let i = 0; i < 4 * 86400 && clean.length < 3; i++) {
      o = W.wwPhStep(plant, ctl.tick(o, 1), sim, 1)
      if (last === 9 && ctl.steps.A === 0) clean.push(plant.filters.A.irr)
      last = ctl.steps.A
    }
    expect(clean.length).toBe(3)
    expect(clean[1]).toBeGreaterThan(clean[0])
    expect(clean[2]).toBeGreaterThan(clean[1])
    const dp = (irr: number) => W.wwPhFilterDp(W.WW_PH_BED, 16, W.wwPhEffectiveDeposit(W.WW_PH_FOULING, 0, irr, 0.5), 15)
    expect(dp(clean[2])).toBeGreaterThan(dp(clean[0]))
  })
})

describe('wwPhysics › P14 air-scour blower', () => {
  /** B-204 scouring filter A at a filter clog. Out: the step's out and the transmitters. */
  const blow = (clog: number) => {
    const sim = simOf({ SIM_B204_FILTER_W0: clog })
    const plant = W.wwPhCreatePlant({ seed: 1 }, sim)
    plant.filters.A.z = 5.65
    const cmd: Cmd = { ...startCmd(plant), XV210A_OPEN: false, XV211A_OPEN: false, XV213A_OPEN: true, B204_RUN: true }
    run(plant, cmd, sim, 15, 0.1)
    plant.filters.A.z = 5.65
    const r = W.wwPhTick(plant, cmd, sim, 0.1)
    return r
  }

  it('a clogging inlet lowers PT-206, raises the current and shaft power, cuts the mass flow, and leaves PT-205', () => {
    const a = blow(0)
    const b = blow(0.95)
    expect(a.out.air.pIn * 1000).toBeCloseTo(-5, 0)
    expect(b.out.air.pIn * 1000).toBeLessThan(-40)
    expect(b.out.cond.B204.current).toBeGreaterThan(a.out.cond.B204.current)
    expect(b.out.air.shaftW).toBeGreaterThan(a.out.air.shaftW)
    expect(b.out.air.normal).toBeLessThan(a.out.air.normal)
    expect(rel(b.out.air.pOut, a.out.air.pOut)).toBeLessThan(0.02)
    expect(a.out.air.pOut).toBeCloseTo(0.31, 1)
    expect(a.out.air.q).toBeCloseTo(275, -1)
    expect(a.out.air.shaftW).toBeCloseTo(4500, -3)
  })

  it('dead-headed against a shut XV-213, it relieves at 0.6 bar and draws 1.5 x rated', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const o = run(plant, { ...startCmd(plant), B204_RUN: true }, NONE, 10, 0.1)
    expect(o.air.pOut).toBeCloseTo(0.6, 6)
    expect(o.cond.B204.current).toBeCloseTo(1.5 * W.WW_PH_MOTORS.M7KW5.iRated, 1)
    expect(o.air.delivered).toBe(0)
  })
})

describe('wwPhysics › P15 clear-well and CT', () => {
  it('the five-tank residence-time distribution gives T10/T = 0.487 +- 0.01', () => {
    const vols: Loose = [1, 1, 1, 1, 1].map(() => 43.2 * 1000)
    const mass: Loose = [0, 0, 0, 0, 0]
    const q = 48 * 1000 / 60
    const flows = [q, q, q, q, q]
    const total = (5 * 43.2) / 48
    let t = 0
    let out = 0
    const dt = 1
    while (out < 0.1 && t < 1e6) {
      W.wwPhTracerChain(mass, vols, flows, q, dt)
      t += dt
      out = mass[4] / vols[4]
    }
    expect(Math.abs(t / 3600 / total - 0.487)).toBeLessThan(0.01)
  })

  it('the chlorine mass balance closes to 0.1 % over a day with a wash', () => {
    const { plant } = closedLoop(NONE, 86400, 0.5, { force: { A: 3600 } }, undefined, (pl) => { pl.cl0 = pl.cl.reduce((a: number, b: number) => a + b, 0) })
    const T = plant.totals
    const now = plant.cl.reduce((a: number, b: number) => a + b, 0)
    const net = T.clDosed - T.clDecayed - T.clDemanded - T.clLeft
    expect(Math.abs(now - plant.cl0 - net)).toBeLessThan(1e-3 * T.clDosed)
  })

  it('TRUTH_CT matches the hand value at 75 % and 48 m3/h; the 60-min mean is the true mean of the outflow', () => {
    const scale = 48 / W.wwPhDemand(0, 1)
    const sim = simOf({ SIM_DEMAND_SCALE: scale })
    const plant = W.wwPhCreatePlant({ seed: 1 }, sim)
    const cmd = startCmd(plant)
    const o = run(plant, cmd, sim, 60, 1)
    const hand = o.c5 * 0.487 * (o.vAbove / o.qMean) * 60
    expect(rel(o.ctEpa, hand)).toBeLessThan(0.02)
    expect(Math.abs(o.qMean - 48)).toBeLessThan(1.5)
    // an 8 min draw of about 100 m3/h on top raises the 60 min mean by its volume over the hour
    const base = o.qMean
    let drawn = 0
    const wash = { ...cmd, XV210A_OPEN: false, XV211A_OPEN: false, XV214A_OPEN: true, XV212A_OPEN: true, P203_RUN: true }
    const o2 = run(plant, wash, sim, 480, 1, (x) => { drawn += x.wash.flow / 3600 })
    const o3 = run(plant, cmd, sim, 60, 1)
    void o2
    expect(Math.abs(o3.qMean - base - drawn)).toBeLessThan(0.6)
    expect((100 * 8) / 60).toBeCloseTo(13.3, 1)
  })
})

describe('wwPhysics › P16 analysers and pH', () => {
  it('a dose step reaches AIT-401 only after the 60 s sample line', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const cmd = startCmd(plant)
    run(plant, cmd, NONE, 120, 0.1)
    const before = plant.clInSensed
    const up = { ...cmd, P401A_SPEED_SP: (cmd.P401A_SPEED_SP as number) * 1.5 }
    run(plant, up, NONE, 55, 0.1)
    expect(Math.abs(plant.clInSensed - before)).toBeLessThan(0.01)
    run(plant, up, NONE, 120, 0.1)
    expect(plant.clInSensed - before).toBeGreaterThan(0.5)
  })

  it('pH: 7.20 raw, about 6.92 after 10 mg/L of alum and 6.98 with 1.6 mg/L of NaOCl, within 0.05', () => {
    const carb = B.rawCarbonate(P.ALKALINITY_MG, P.PH_RAW)
    const alum = (0.5 * 10) / 50040
    expect(Math.abs(B.phFromAlkalinity(carb.alkEq - alum, carb.cT) - 6.92)).toBeLessThan(0.05)
    expect(Math.abs(B.phFromAlkalinity(carb.alkEq - alum + 1.6 / 70906, carb.cT) - 6.98)).toBeLessThan(0.05)
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const o = run(plant, startCmd(plant), NONE, 60, 1)
    expect(Math.abs(o.ph - 6.98)).toBeLessThan(0.05)
  })
})

describe('wwPhysics › P17 distribution', () => {
  it('at a constant speed, more demand raises Q and lowers p; with the pumps stopped Q = 0 and p falls to 1.5 bar', () => {
    const at = (scale: number) => {
      const sim = simOf({ SIM_DEMAND_SCALE: scale })
      const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
      return run(plant, { ...startCmd(plant) }, sim, 120, 0.5)
    }
    const lo = at(1)
    const hi = at(1.4)
    expect(hi.highLift).toBeGreaterThan(lo.highLift)
    expect(hi.pOut).toBeLessThan(lo.pOut)
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    run(plant, startCmd(plant), NONE, 60, 0.5)
    const p30 = run(plant, { ...startCmd(plant), P501A_RUN: false }, NONE, 30, 0.1)
    expect(p30.highLift).toBe(0)
    expect(Math.abs(p30.pOut - (1.5 + 2.5 * Math.exp(-1)))).toBeLessThan(0.15)
    expect(run(plant, { ...startCmd(plant), P501A_RUN: false }, NONE, 600, 0.5).pOut).toBeCloseTo(1.5, 2)
  })
})

describe('wwPhysics › P18 temperature', () => {
  it('cold water raises the filter head loss and the mixer and floc G fall; warm water lowers NPSHa and speeds decay', () => {
    expect(W.wwPhFilterDp(W.WW_PH_BED, 25, 600, 5)).toBeGreaterThan(W.wwPhFilterDp(W.WW_PH_BED, 25, 600, 25))
    expect(W.wwPhStaticMixer(48, 5).g).toBeLessThan(W.wwPhStaticMixer(48, 25).g)
    expect(W.wwPhFlocculator(0.67, 5, 31.8, 48).g).toBeLessThan(W.wwPhFlocculator(0.67, 25, 31.8, 48).g)
    expect(W.wwPhNpshAvailable(1, 0.2, 25)).toBeLessThan(W.wwPhNpshAvailable(1, 0.2, 5))
    expect(W.wwPhClDecayPerS(25)).toBeGreaterThan(W.wwPhClDecayPerS(5))
    expect(W.wwPhClDecayPerS(15) * 3600).toBeCloseTo(0.102, 3)
  })
})

describe('wwPhysics › P19 metering pumps', () => {
  it('delivery = capacity x stroke x (1 - wear): 0.70 at wear 0.3; nothing when stopped or below 2 % in the tank', () => {
    const sim = simOf({ SIM_P102_DIAPHRAGM_W0: 0.3 })
    const plant = W.wwPhCreatePlant({ seed: 1 }, sim)
    const cmd = { ...startCmd(plant), P102_SPEED_SP: 50 }
    const o = run(plant, cmd, sim, 5)
    expect(o.p102Lph / (P.P102_CAP_LPH * 0.5)).toBeCloseTo(0.7, 2)
    expect(run(plant, { ...cmd, P102_RUN: false }, sim, 1).p102Lph).toBe(0)
    plant.v102L = 0.015 * P.T102_VOLUME_L
    expect(run(plant, cmd, sim, 1).p102Lph).toBe(0)
  })
})

describe('wwPhysics › P20 degradation signatures', () => {
  const C = W.WW_PH_CONDITION
  /** The first wear at which a channel of a machine at its reference speed crosses a limit. */
  const crossing = (key: string, channel: 'hfG' | 'velMmS', limit: number) => {
    const cm = C[key]
    const hf = W.wwPhHfSpec(cm)
    const levels = { vel: cm.velNominal, hf: cm.hfNominal }
    for (let w = 0; w <= 1.0001; w += 0.001) if (W.wwPhConditionChannels(cm, hf, levels, cm.sRef, true, w, 0, 0, 0, 0)[channel] >= limit) return w
    return Infinity
  }

  it('bearing wear: HF crosses 1.0 g at w 0.35-0.45, velocity the B/C limit at 0.60-0.70 and the C/D trip at 0.85-0.95', () => {
    for (const key of ['P101', 'P203', 'P501', 'B204']) {
      const hf = crossing(key, 'hfG', C[key].hfAlarm)
      const alarm = crossing(key, 'velMmS', C[key].velAlarm)
      const trip = crossing(key, 'velMmS', C[key].velTrip)
      expect(hf, key).toBeGreaterThan(0.35)
      expect(hf, key).toBeLessThan(0.45)
      expect(alarm, key).toBeGreaterThan(0.6)
      expect(alarm, key).toBeLessThan(0.7)
      expect(trip, key).toBeGreaterThan(0.85)
      expect(trip, key).toBeLessThan(0.95)
      // the order of the P-F interval: HF first, then velocity
      expect(hf).toBeLessThan(alarm)
    }
  })

  it('bearing wear: the temperature rises only from w 0.5 (+25 K at 1), the current only from w 0.6 (at most +3 %)', () => {
    const cm = C.P101
    const t = (w: number) => W.wwPhBearingTempTarget(cm, 30, cm.sRef, true, w, 0)
    expect(t(0.5)).toBe(t(0))
    expect(t(1) - t(0)).toBeCloseTo(25, 9)
    const i = (w: number) => W.wwPhMotorElectrical(W.WW_PH_MOTORS.M4KW, 0.8, true, 1800, w, 1).current
    expect(i(0.6)).toBe(i(0))
    expect(i(1) / i(0)).toBeGreaterThan(1.01)
    expect(i(1) / i(0)).toBeLessThanOrEqual(1.03)
  })

  it('a worn P-101A shows its signature and leaves the flow and pressure unchanged', () => {
    const at = (w: number) => {
      const sim = simOf({ SIM_P101A_BEARING_W0: w })
      const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
      return run(plant, startCmd(plant), sim, 300, 0.25)
    }
    const a = at(0)
    const b = at(0.9)
    expect(b.cond.P101A.hf).toBeGreaterThan(3 * a.cond.P101A.hf)
    expect(b.cond.P101A.vel).toBeGreaterThan(2 * a.cond.P101A.vel)
    expect(rel(b.intake, a.intake)).toBeLessThan(1e-9)
    expect(rel(b.pt101Bar, a.pt101Bar)).toBeLessThan(1e-9)
    expect(rel(b.pOut, a.pOut)).toBeLessThan(1e-9)
  })

  it('gearbox wear: GMF crosses 1.5 mm/s at w 0.5-0.6, the velocity rises a quarter as much, the current +6-12 % at w 1, G unchanged', () => {
    const cm = C.M103
    const g = (w: number) => W.wwPhGearChannels(cm, { vel: cm.velNominal, gmf: cm.gmfNominal }, 0.67, true, w, 0)
    let cross = 1
    for (let w = 0; w <= 1; w += 0.001) if (g(w).gmfMmS >= cm.gmfAlarm) { cross = w; break }
    expect(cross).toBeGreaterThan(0.5)
    expect(cross).toBeLessThan(0.6)
    expect(g(0.1).gmfMmS).toBe(g(0).gmfMmS)
    expect(g(1).velMmS - g(0).velMmS).toBeCloseTo(0.25 * (g(1).gmfMmS - g(0).gmfMmS), 9)
    const at = (w: number) => {
      const sim = simOf({ SIM_M103_GEARBOX_W0: w })
      const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
      const r = W.wwPhTick(plant, startCmd(plant), sim, 0.5)
      run(plant, startCmd(plant), sim, 60, 0.5)
      return { o: plant.out, r }
    }
    const a = at(0)
    const b = at(0.95)
    const rise = (b.o.cond.M103.current / a.o.cond.M103.current - 1) / 0.95
    expect(rise).toBeGreaterThan(0.06)
    expect(rise).toBeLessThan(0.12)
    expect(b.o.flocc.g).toBe(a.o.flocc.g)
    expect(b.o.gearEff).toBeLessThan(a.o.gearEff)
  })

  it('diaphragm wear: FT-102 falls at the same stroke and the filtered turbidity rises after the floc lag; P-401 delivery falls', () => {
    const at = (w: number) => {
      const sim = simOf({ SIM_P102_DIAPHRAGM_W0: w, SIM_P401A_DIAPHRAGM_W0: w })
      const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
      const r = { first: 0, out: null as Loose }
      r.out = closedLoop(sim, 4 * 3600, 1, {}, (o) => { if (o.t === 60) r.first = o.filters.A.ntu }).out
      // at the same stroke the delivery falls by (1 - w)
      const o = run(plant, startCmd(plant), sim, 5, 1)
      return { ...r, p102: o.p102Lph, hypo: o.hypoLph }
    }
    const a = at(0)
    const b = at(0.6)
    expect(b.p102).toBeCloseTo(0.4 * a.p102, 6)
    expect(b.hypo).toBeCloseTo(0.4 * a.hypo, 6)
    // the effective dose falls; the filtered turbidity rises only after T-103 has carried it through (about 1 h)
    expect(b.first).toBeCloseTo(a.first, 2)
    expect(b.out.filters.A.ntu).toBeGreaterThan(3 * a.out.filters.A.ntu)
  })

  it('filter fouling raises the fouled filter head loss only; the blower filter lowers PT-206 past -35 mbar at about w 0.7', () => {
    const at = (w: number) => {
      const sim = simOf({ SIM_F201A_FOULING_W0: w })
      const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
      return run(plant, startCmd(plant), sim, 600, 1)
    }
    const a = at(0)
    const b = at(0.5)
    expect(b.filters.A.sigmaEff).toBeGreaterThan(a.filters.A.sigmaEff)
    expect(b.filters.A.z).toBeGreaterThan(a.filters.A.z)
    expect(rel(b.filters.B.sigmaEff, a.filters.B.sigmaEff)).toBeLessThan(1e-9)
    const pt206 = (clog: number) => -P.B204_INLET_K_MBAR * (1 + P.B204_CLOG_GAIN * clog) * 275 * 275
    expect(pt206(0.7)).toBeLessThan(-35)
    expect(pt206(0.6)).toBeGreaterThan(-35)
  })

  it('wear accrues only while the machine runs, and a maintenance window resets it at its end', () => {
    const tags: Record<string, number> = { SIM_P101A_BEARING: 1, SIM_P101B_BEARING: 1, SIM_P101A_BEARING_LIFE_H: 2 }
    const sim = simOf(tags)
    const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
    const cmd = startCmd(plant)
    run(plant, cmd, sim, 1800, 1)
    expect(plant.wear.P101B_BEARING.tau).toBe(0)
    expect(plant.wear.P101B_BEARING.w).toBe(0)
    expect(plant.wear.P101A_BEARING.tau).toBeCloseTo(0.5, 2)
    expect(plant.wear.P101A_BEARING.w).toBeCloseTo(0.25, 2)
    tags.SIM_P101A_MAINT = 1
    let r = W.wwPhTick(plant, cmd, sim, 1)
    expect(r.truth.TRUTH_P101A_HEALTH).toBe(4)
    expect(r.feedback.P101A_RUNNING).toBe(false)
    run(plant, cmd, sim, 600, 1)
    expect(plant.wear.P101A_BEARING.tau).toBeCloseTo(0.5, 2)
    delete tags.SIM_P101A_MAINT
    r = W.wwPhTick(plant, cmd, sim, 0.5)
    // new bearing: the wear restarts from 0 (the enable is still on, so it accrues again from this tick)
    expect(r.truth.TRUTH_P101A_BEARING).toBeLessThan(1e-3)
    expect(r.truth.TRUTH_P101A_REPLACED).toBe(true)
    expect(r.truth.TRUTH_P101A_RUNH).toBeLessThan(1e-3)
    expect(r.truth.TRUTH_P101A_HEALTH).toBe(0)
    run(plant, cmd, sim, 2, 0.5)
    expect(W.wwPhTruths(plant).TRUTH_P101A_REPLACED).toBe(false)
  })

  it('REPLACED holds for exactly one second of ticks, so a 1 Hz dataset shows it on one row (C19)', () => {
    // the runner's default 60 Hz tick: sixty subtractions of 1/60 from 1 leave −1.4e-15, which lost the last tick
    const TICKS_PER_S = 60
    const TICK_S = 1 / TICKS_PER_S
    const tags: Record<string, number> = { SIM_P101A_MAINT: 1 }
    const sim = simOf(tags)
    const plant = W.wwPhCreatePlant({ seed: 4 }, sim)
    const cmd = startCmd(plant)
    run(plant, cmd, sim, 5, TICK_S)
    delete tags.SIM_P101A_MAINT
    const pulse: boolean[] = []
    for (let k = 0; k < 3 * TICKS_PER_S; k++) pulse.push(W.wwPhTick(plant, cmd, sim, TICK_S).truth.TRUTH_P101A_REPLACED)
    expect(pulse.filter(Boolean).length).toBe(TICKS_PER_S)
    expect(pulse.slice(0, TICKS_PER_S).every(Boolean)).toBe(true)
    // every 1 Hz sampling phase lands on exactly one true tick
    for (let phase = 0; phase < TICKS_PER_S; phase++) {
      expect(pulse.filter((v, k) => v && k % TICKS_PER_S === phase).length).toBe(1)
    }
  })
})

describe('wwPhysics › P21 instruments', () => {
  it('readings saturate per NAMUR NE43 at -1.25 % and +103.1 % of the span', () => {
    expect(W.wwPhSaturate(-1, 0, 0.4)).toBeCloseTo(-0.005, 12)
    expect(W.wwPhSaturate(99, 0, 100)).toBe(99)
    expect(W.wwPhSaturate(200, 0, 100)).toBeCloseTo(103.125, 12)
    expect(W.wwPhSaturate(-200, -100, 20)).toBeCloseTo(-101.5, 12)
  })

  it('a reading carries a calibration error within half its accuracy plus noise; a stopped motor reads 0 A', () => {
    const plant = W.wwPhCreatePlant({ seed: 9 }, NONE)
    run(plant, startCmd(plant), NONE, 60, 0.5)
    const n = 200
    let sum = 0
    let lt = 0
    for (let i = 0; i < n; i++) {
      const r = W.wwPhTick(plant, startCmd(plant), NONE, 0.5)
      sum += r.tx.LT301
      lt += (Math.max(0, r.out.hCw) / 3) * 100
      expect(r.tx.P101B_CUR).toBe(0)
      for (const [tag, , lo, hi] of W.WW_PH_TRANSMITTERS) {
        expect(Number.isFinite(r.tx[tag]), tag).toBe(true)
        expect(r.tx[tag], tag).toBeGreaterThanOrEqual(lo - 0.0125 * (hi - lo) - 1e-12)
        expect(r.tx[tag], tag).toBeLessThanOrEqual(lo + 1.03125 * (hi - lo) + 1e-12)
      }
    }
    expect(Math.abs((sum - lt) / n)).toBeLessThanOrEqual(0.125 + 0.01)
  })

  it('the healthy condition baselines sit inside the §7.7 zones and targets at the normal operating points, for any seed', () => {
    for (let seed = 1; seed <= 6; seed++) for (const s of [0.74, 0.8, 0.91]) {
      const plant = W.wwPhCreatePlant({ seed }, NONE)
      for (const id of ['P101A', 'P501A']) {
        const m = plant.machines[id]
        const cm = W.WW_PH_CONDITION[id.slice(0, 4)]
        const sp = id === 'P501A' ? s + 0.03 : s
        const ch = W.wwPhConditionChannels(cm, W.wwPhHfSpec(cm), m.levels, sp, true, 0, 0, 0, 0, 0)
        expect(ch.velMmS, id).toBeGreaterThanOrEqual(1.0)
        expect(ch.velMmS, id).toBeLessThanOrEqual(2.0)
        expect(ch.hfG, id).toBeGreaterThanOrEqual(0.1)
        expect(ch.hfG, id).toBeLessThanOrEqual(0.3)
        const tb = W.wwPhBearingTempTarget(cm, m.rise, sp, true, 0, 0)
        expect(tb).toBeGreaterThanOrEqual(45)
        expect(tb).toBeLessThanOrEqual(65)
      }
      const zone = (id: string, lo: number, hi: number) => {
        const m = plant.machines[id]
        const cm = W.WW_PH_CONDITION[id]
        const ch = W.wwPhConditionChannels(cm, W.wwPhHfSpec(cm), m.levels, 1, true, 0, 0, 0, 0, 0)
        expect(ch.velMmS, id).toBeGreaterThanOrEqual(lo)
        expect(ch.velMmS, id).toBeLessThanOrEqual(hi)
      }
      zone('P203', 1.5, 2.5)
      zone('B204', 0.8, 1.2)
      const g = plant.machines.M103.levels
      const gear = W.wwPhGearChannels(W.WW_PH_CONDITION.M103, g, 0.67, true, 0, 0)
      expect(gear.velMmS).toBeGreaterThanOrEqual(1.0)
      expect(gear.velMmS).toBeLessThanOrEqual(2.0)
      expect(gear.gmfMmS).toBeGreaterThanOrEqual(0.3)
      expect(gear.gmfMmS).toBeLessThanOrEqual(0.6)
    }
  })
})

describe('wwPhysics › P22 integration and determinism', () => {
  const trace = (dt: number, seed: number, sim: Sim = NONE) => {
    const plant = W.wwPhCreatePlant({ seed }, sim)
    const o = run(plant, startCmd(plant), sim, 600, dt)
    return { plant, o }
  }

  it('the states agree within 1 % between dt 1/60 and 1/240 s over 600 s', () => {
    const a = trace(1 / 60, 5).o
    const b = trace(1 / 240, 5).o
    for (const k of ['z101', 'y103', 'hCw', 'c5', 'pOut', 'intake', 'service', 'highLift', 'ctEpa', 'ph']) expect(rel(a[k], b[k]), k).toBeLessThan(0.01)
    for (const x of ['A', 'B']) expect(rel(a.filters[x].z, b.filters[x].z)).toBeLessThan(0.01)
  })

  it('the same seed gives identical traces; another SIM_SEED changes the noise and leaves the start state alone', () => {
    const a = trace(0.5, 5)
    const b = trace(0.5, 5)
    expect(W.wwPhTransmitters(a.plant, a.plant.rngI)).toEqual(W.wwPhTransmitters(b.plant, b.plant.rngI))
    const p1 = W.wwPhCreatePlant({ seed: 5 }, NONE)
    const p2 = W.wwPhCreatePlant({ seed: 5 }, simOf({ SIM_SEED: 77 }))
    expect(p2.start).toEqual(p1.start)
    for (const k of ['v101', 'v103', 'vcw', 'v102L', 'v401L', 'pOut', 'ph']) expect(p2[k], k).toBe(p1[k])
    expect(p2.filters).toEqual(p1.filters)
    const r1 = W.wwPhTick(p1, startCmd(p1), NONE, 0.5)
    const r2 = W.wwPhTick(p2, startCmd(p2), simOf({ SIM_SEED: 77 }), 0.5)
    expect(r2.tx.LT301).not.toBe(r1.tx.LT301)
  })
})

describe('wwPhysics › P23 start state', () => {
  it('starts at the §7.6 values: T-101 60 %, clear-well 75 %, 1.0 mg/L in compartment 5, CT on the EPA basis', () => {
    const plant = W.wwPhCreatePlant({ seed: 1 }, NONE)
    const r = W.wwPhTick(plant, { ...startCmd(plant), P101A_RUN: false, P501A_RUN: false }, NONE, 1e-6)
    expect(plant.start.d0).toBeCloseTo(32.16, 2)
    expect(r.truth.TRUTH_CL_FINAL).toBeCloseTo(1.0, 3)
    expect(r.out.cInlet).toBeCloseTo(1.9, 1)
    expect((r.out.z101 / 3) * 100).toBeCloseTo(60, 3)
    expect((r.out.hCw / 3) * 100).toBeCloseTo(75, 3)
    expect(plant.start.s101 * 100).toBeCloseTo(73.8, 0)
    expect(plant.start.s501 * 100).toBeCloseTo(83.5, 0)
    expect(pct(plant.filters.A.z)).toBeCloseTo(51.6, 0)
    expect(pct(plant.filters.B.z)).toBeCloseTo(59.9, 0)
    expect(r.truth.TRUTH_P101A_RUL_H).toBe(-1)
  })

  it('with the §7.6 commands held (T-101 on its on/off loop, the intake on its flow loop) no state moves more than 1 % in 600 s', () => {
    for (const sim of [NONE, simOf({ SIM_WATER_TEMP: 5 }), simOf({ SIM_RAW_TURBIDITY: 10 })]) {
      const plant = W.wwPhCreatePlant({ seed: 1 }, sim)
      const z0 = { y103: plant.v103, hCw: plant.vcw, fA: plant.filters.A.z, fB: plant.filters.B.z, c5: plant.cl[4], ph: plant.ph }
      const ctl = controller(plant, { holdIntake: true })
      let o = W.wwPhStep(plant, startCmd(plant), sim, 0.1)
      for (let i = 0; i < 6000; i++) o = W.wwPhStep(plant, ctl.tick(o, 0.1), sim, 0.1)
      expect(rel(plant.v103, z0.y103)).toBeLessThan(0.01)
      expect(rel(plant.vcw, z0.hCw)).toBeLessThan(0.01)
      expect(rel(plant.filters.A.z - 5.2, z0.fA - 5.2)).toBeLessThan(0.01)
      expect(rel(plant.filters.B.z - 5.2, z0.fB - 5.2)).toBeLessThan(0.01)
      expect(rel(plant.cl[4], z0.c5)).toBeLessThan(0.01)
      expect(rel(o.ph, z0.ph)).toBeLessThan(0.01)
      expect(rel(o.pOut, 4.0)).toBeLessThan(0.01)
      expect(rel(o.intake, plant.start.prod)).toBeLessThan(0.01)
    }
  })
})

describe('wwPhysics › P24 health labels', () => {
  it('the health state follows the thresholds', () => {
    expect([0, 0.099, 0.1, 0.59, 0.6, 0.99, 1].map((w) => W.wwPhHealth(w, false))).toEqual([0, 0, 1, 1, 2, 2, 3])
    expect(W.wwPhHealth(0.3, true)).toBe(4)
  })

  it('the RUL equals the forward-computed running hours to failure within 1 %, for each shape; at failure the machine trips', () => {
    for (const shape of [0, 1, 2]) {
      const sim = simOf({ SIM_P501A_BEARING: 1, SIM_P501A_BEARING_LIFE_H: 0.5, SIM_P501A_BEARING_ONSET_H: 0.1, SIM_P501A_BEARING_SHAPE: shape, SIM_P501A_BEARING_W0: 0.2 })
      const plant = W.wwPhCreatePlant({ seed: 11 }, sim)
      const cmd = startCmd(plant)
      run(plant, cmd, sim, 600, 1)
      const rul = W.wwPhTruths(plant).TRUTH_P501A_RUL_H
      expect(rul).toBeGreaterThan(0)
      let tFail = -1
      for (let i = 0; i < 7200 && tFail < 0; i++) {
        const r = W.wwPhTick(plant, cmd, sim, 1)
        if (r.truth.TRUTH_P501A_HEALTH === 3) tFail = r.out.t
      }
      expect(rel((tFail - 600) / 3600, rul)).toBeLessThan(0.01)
      run(plant, cmd, sim, 5, 1)
      expect(plant.machines.P501A.running).toBe(false)
      expect(W.wwPhFeedbacks(plant).P501A_FLT).toBe(true)
    }
  })

  it('the wear path holds W0 until the onset, then reaches 1 at the end of its life; -1 RUL before the onset', () => {
    const rng = B.seededRng(3)
    const path = W.wwPhWearPath({ w0: 0.3, onsetH: 2, lifeH: 10, shape: 2 }, rng)
    expect(W.wwPhWearAt(path, 1.9)).toBe(0.3)
    expect(W.wwPhWearAt(path, 12)).toBe(1)
    expect(W.wwPhWearAt(path, 11.99)).toBeLessThan(1)
    expect(path.jumps.length).toBeGreaterThanOrEqual(2)
    expect(W.wwPhRul(path, 1, true)).toBe(-1)
    expect(W.wwPhRul(path, 5, true)).toBeCloseTo(7, 9)
    expect(W.wwPhRul(path, 5, false)).toBe(-1)
  })
})
