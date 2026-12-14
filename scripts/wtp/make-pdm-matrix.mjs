#!/usr/bin/env node
// Generates, and runs, the works' predictive-maintenance dataset matrix (docs/wtp3/contract.md §10.4, C17;
// docs/wtp3/scenarios.md "The PdM dataset matrix").
//
//   node scripts/wtp/make-pdm-matrix.mjs [--dry-run] [--run] [--smoke] [--chunk <k>/<n>] [--out <dir>] [--budget <h>]
//
// Without --run it writes one spec per run, examples/projects/water-works/datasets/pdm/<mode>-<k>.test.json, and the
// manifest datasets/pdm/manifest.json that a PdM tool loads: per run the machine, wear mode, seed, operating point,
// wear path, predicted onset and failure times, maintenance window and overlapping sensor fault, and the label columns.
// The specs are not in project.json's tests, so test-project on the project does not run them.
//
//   --dry-run        list the runs and the sim-hour total; write nothing
//   --run            run the runs (all, or this chunk's), each through test-project with a 1 Hz CSV into <out>/csv/.
//                    A run that finished has <out>/done/<id>.json and is skipped, so a stopped job resumes where it
//                    stopped. Each chunk runs in a project copy of its own (<out>/project-<k>-of-<n>/), so chunks can
//                    run in parallel processes
//   --chunk <k>/<n>  only the runs whose index i has i mod n = k − 1 (1 ≤ k ≤ n)
//   --smoke          a tiny subset: one run of four modes (a continuous machine, a pair, a wash-only machine and a
//                    filter), shortened to SMOKE_DURATION_S with a fast wear path, a maintenance window and a sensor
//                    fault each, written to <out>/smoke/ and run (with --run implied). Proves the pipeline end to end
//   --out <dir>      where runs go (default <os tmpdir>/ww-pdm: a full matrix is tens of GB, outside the repository)
//   --budget <h>     the sim-hour budget (default 12000, §10.4 v2.5); the generator refuses a plan over it
//
// Exit 0 when done, 1 when a run's checks failed, 2 on a usage error or a plan over budget, 3 when a run could not run.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const WORKS = join(ROOT, 'examples/projects/water-works')
const PDM_DIR = join(WORKS, 'datasets/pdm')

/** The matrix seed, fixed by §10.4 so the plan never changes under a resumed job. */
export const MATRIX_SEED = 2026
/** Runs per wear mode, and the fewest distinct SIM_SEEDs among them (§10.4). */
export const RUNS_PER_MODE = 10
export const MIN_DISTINCT_SEEDS = 5
/** The sim-hour budget and the longest run (§10.4). */
export const BUDGET_H = 12000
export const MAX_RUN_H = 7 * 24
/** The wear enable is an equipmentFault step at this time, after the 600 s settling of §7.6. */
export const ENABLE_AT_S = 600
/** Simulated time after the predicted failure, so the label shows state 3 or the trip (§10.4: + 2 h). */
const TAIL_H = 2
/** The life margin: a run covers the onset plus 1.1 × the life (§10.4). */
const LIFE_MARGIN = 1.1
/** Fractions of the runs that carry a maintenance window and an overlapping sensor fault (§10.4). */
const MAINT_FRACTION = 0.3
const SENSOR_FAULT_FRACTION = 0.3
/** The maintenance window: 1 h, placed where the wear is predicted to reach 0.8. */
const MAINT_S = 3600
const MAINT_AT_WEAR = 0.8
/** The fraction of the runs with a non-zero starting wear, and its range (§10.4). */
const W0_FRACTION = 0.2
const W0_RANGE = [0.2, 0.5]
/** Sensor-fault length, h (§10.4: 2–8 h). */
const SENSOR_FAULT_H = [2, 8]
/** Sizes of the injected sensor faults, as fractions of the tag's span: a drift over its window, a noise sigma. */
const DRIFT_SPAN_FRACTION = 0.1
const NOISE_SPAN_FRACTION = 0.02
/** The wash-only tuning of §10.4, with the run timers staggered inside it (docs/wtp3/scenarios.md "Wash-only start"). */
export const WASH_ONLY_TUNING = { 'PLC02::RUN_MAX_H': 4, 'PLC02::BW_GAP_H': 1, 'PLC02::BW_OWN_GAP_H': 2 }
/** Running hours per sim hour of the wash-only machines at that tuning: two filters washing every 4 h, so one wash per
 * 2 h; P-203 runs about 630 s of a wash (the 600 s water wash and the XV-212 stroke), B-204 the 180 s air scour. */
const WASHES_PER_H = 0.5
const P203_RUN_H_PER_WASH = 630 / 3600
const B204_RUN_H_PER_WASH = 180 / 3600
/** In-service fraction of a filter at that tuning: about 45 min of each 4 h out for its wash. */
const FILTER_IN_SERVICE = 1 - 0.75 / 4
/** A pair at ROTATE_H 8 runs each machine half the time. */
const PAIR_DUTY = 0.5
/** The smoke run: short, with a fast wear path, so every label moves within it. */
export const SMOKE_DURATION_S = 1500
const SMOKE_LIFE_H = 0.1
const SMOKE_MAINT = [1100, 1200]
const SMOKE_FAULT = [700, 900]
/** The wwTags kinds that go into the dataset: the I/O, the links, the alarms and the truth labels (not SIM_, INIT_,
 * TUNE_ or QUALITY, which are the run's own inputs). */
const DATASET_KINDS = new Set(['AI', 'DI', 'DO', 'AO', 'STATUS', 'TX', 'RX', 'ALARM', 'TRUTH', 'HMI'])
/** Controller internals a PdM model or a reviewer needs beside the tags: setpoints, the trim output and the duty state. */
const DATASET_EXTRA = ['FLOW_SP', 'PLC03::CL_IN_SP', 'PLC03::TrimPi.OUT', 'P101_ROTATING', 'P101_DUTY_IS_A',
  'PLC03::P501_DUTY_IS_A', 'PLC03::P501_ROTATING', 'PLC03::P401_ROTATING', 'WORKS_STOP', 'P101A_CM_HOLD',
  'P101B_CM_HOLD', 'PLC03::P501A_CM_HOLD', 'PLC03::P501B_CM_HOLD']

/**
 * The 13 wear modes (§5.1, §5.2): the machine, the wear tag suffix, the class that sets the duty fraction and the
 * life levels, the PLC HMI input that locks it out for maintenance, and the transmitters a sensor fault may hit (its
 * own condition channels, then its partner's).
 */
export const MODES = [
  pairMode('P101A', 'BEARING', 'P101A_MAINT', ['P101A_VIB_VEL', 'P101A_VIB_HF', 'P101A_TBRG', 'P101A_CUR'], ['P101B_VIB_VEL', 'P101B_VIB_HF', 'P101B_TBRG', 'P101B_CUR']),
  pairMode('P101B', 'BEARING', 'P101B_MAINT', ['P101B_VIB_VEL', 'P101B_VIB_HF', 'P101B_TBRG', 'P101B_CUR'], ['P101A_VIB_VEL', 'P101A_VIB_HF', 'P101A_TBRG', 'P101A_CUR']),
  { machine: 'P203', wear: 'BEARING', cls: 'washP203', maint: 'PLC02::P203_MAINT', channels: ['PLC02::P203_VIB_VEL', 'PLC02::P203_VIB_HF', 'PLC02::P203_TBRG', 'PLC02::P203_CUR'] },
  pairMode('P501A', 'BEARING', 'PLC03::P501A_MAINT', ['PLC03::P501A_VIB_VEL', 'PLC03::P501A_VIB_HF', 'PLC03::P501A_TBRG', 'PLC03::P501A_CUR'], ['PLC03::P501B_VIB_VEL', 'PLC03::P501B_VIB_HF', 'PLC03::P501B_TBRG', 'PLC03::P501B_CUR']),
  pairMode('P501B', 'BEARING', 'PLC03::P501B_MAINT', ['PLC03::P501B_VIB_VEL', 'PLC03::P501B_VIB_HF', 'PLC03::P501B_TBRG', 'PLC03::P501B_CUR'], ['PLC03::P501A_VIB_VEL', 'PLC03::P501A_VIB_HF', 'PLC03::P501A_TBRG', 'PLC03::P501A_CUR']),
  { machine: 'B204', wear: 'BEARING', cls: 'washB204', maint: 'PLC02::B204_MAINT', channels: ['PLC02::B204_VIB_VEL', 'PLC02::B204_VIB_HF', 'PLC02::B204_TBRG', 'PLC02::B204_CUR'] },
  { machine: 'M103', wear: 'GEARBOX', cls: 'continuous', maint: 'M103_MAINT', channels: ['M103_VIB_GMF', 'M103_VIB_VEL', 'M103_CUR'] },
  { machine: 'P102', wear: 'DIAPHRAGM', cls: 'continuous', maint: 'P102_MAINT', channels: ['FT102'] },
  pairMode('P401A', 'DIAPHRAGM', 'PLC03::P401A_MAINT', ['PLC03::AIT401'], ['PLC03::AIT402']),
  pairMode('P401B', 'DIAPHRAGM', 'PLC03::P401B_MAINT', ['PLC03::AIT401'], ['PLC03::AIT402']),
  { machine: 'F201A', wear: 'FOULING', cls: 'filter', maint: 'PLC02::HS_F201A_OOS', channels: ['PLC02::DPT202A', 'PLC02::LT201A', 'PLC02::DPT202B', 'PLC02::LT201B'] },
  { machine: 'F201B', wear: 'FOULING', cls: 'filter', maint: 'PLC02::HS_F201B_OOS', channels: ['PLC02::DPT202B', 'PLC02::LT201B', 'PLC02::DPT202A', 'PLC02::LT201A'] },
  { machine: 'B204', wear: 'FILTER', cls: 'washB204', maint: 'PLC02::B204_MAINT', channels: ['PLC02::PT206', 'PLC02::B204_CUR'] },
]

/**
 * A duty/standby mode entry. In: machine, wear suffix, maintenance input, own channels, partner channels.
 * Out: the mode object. Example: pairMode('P101A', 'BEARING', 'P101A_MAINT', [...], [...]).
 */
function pairMode(machine, wear, maint, own, partner) {
  return { machine, wear, cls: 'pair', maint, channels: [...own, ...partner] }
}

/** Life levels in running hours (in-service hours for a filter), and the onset range, per class (§10.4). */
const CLASS = {
  continuous: { lives: [12, 24, 48], onset: [6, 24], duty: 1 },
  pair: { lives: [12, 24, 48], onset: [6, 24], duty: PAIR_DUTY },
  washP203: { lives: [3, 5], onset: [1, 3], duty: WASHES_PER_H * P203_RUN_H_PER_WASH },
  washB204: { lives: [1, 1.5], onset: [1, 3], duty: WASHES_PER_H * B204_RUN_H_PER_WASH },
  filter: { lives: [48, 96], onset: [6, 24], duty: FILTER_IN_SERVICE },
}
/** The other factor levels (§10.4). */
const NTU_LEVELS = [5, 10]
const TEMP_LEVELS = [5, 15, 25]
const DEMAND_LEVELS = [0.8, 1.0, 1.15]
const SHAPES = [0, 1, 2]
const SEED_RANGE = [1, 1000]
/** 10 NTU only at 10 °C or warmer (§10.4; §3.5: 10 NTU below 10 °C is an event, not a normal day). */
const MIN_TEMP_FOR_10_NTU = 10

// Sustainable demand (§10.4 v2.6): a run's demand must stay within what the works can produce at its water and its
// wash schedule, or the clear-well runs down, LSLL-301 latches and the high-lift pumps stop for the rest of the run.
/** The average-day demand per unit of SIM_DEMAND_SCALE, m³/h (§3.8). */
export const AVG_DEMAND_PER_SCALE = 45
/** Rated gross filtered output, and the intake limit while a filter is out, m³/h (§3.1, §3.4). */
const GROSS_M3H = 60
const LIMITED_M3H = 36
/** Per wash (§3.4, §3.6): the drain-down, the water wash, the time at the 36 m³/h limit (steps 2–7) and the
 * filter-to-waste, which sends half the 60 m³/h inflow to drain for about 17 min at 5 NTU and 23 min at 10 NTU. */
const DRAIN_DOWN_M3 = 7.8
const WASH_WATER_M3 = 16.7
const LIMITED_H = 21.6 / 60
const FTW_M3H = GROSS_M3H / 2
const FTW_H = { 5: 17 / 60, 10: 23 / 60 }
/** Filter run to terminal head loss at 5 m/h and 15 °C, h (§3.4): 22 h at 5 NTU, 12 h at 10 NTU. */
const RUN_H_15C = { 5: 22, 10: 12 }
/** The head-loss budget at 5 m/h (§3.4): 1.94 m terminal, 0.10 m of it the underdrain, and the clean media 0.475 m at
 * 15 °C, which goes with the water's viscosity (Carman–Kozeny). Viscosity of water, mPa·s, at the matrix temperatures. */
const TERMINAL_HEAD_M = 1.94
const UNDERDRAIN_HEAD_M = 0.1
const CLEAN_MEDIA_HEAD_15C_M = 0.475
const VISCOSITY_MPAS = { 5: 1.519, 15: 1.138, 25: 0.89 }
/** Flat out the filters run at 6 m/h, not 5, so a run is 5/6 as long (§3.1's net capacity is taken flat out). */
const FLAT_OUT_RUN_RATIO = 5 / 6
const FILTERS = 2
/** The margin a normal day keeps under the net capacity. §3.6's balance: × 1.2 at 5 NTU, 15 °C (2.6 % under) is an
 * event that reaches 27 %, below the 30 % low alarm; × 1.15 (6.7 % under) is a normal day. The v2.5 matrix agrees:
 * × 1.15 at 5 NTU, 5 °C (2.7 % under) raised ALM_LT301_LO or latched LSLL-301 in every run, × 1.15 at 10 NTU, 25 °C
 * (3.3 % under) in none. */
export const DEMAND_HEADROOM = 0.03
/** The demand swing about its average (§3.8: ±30 %, one sinusoid a day), and the steps the day is summed in. */
const DEMAND_SWING = 0.3
const DAY_STEPS = 1440
/** The clear-well: 288 m³ to its overflow (§3.6), the low alarm at 30 %, and the level a run's peak draws down from.
 * Normally the level PI holds 75 %; on the wash-only schedule a wash is always waiting, so every hour the clear-well
 * stands at the 47 % permit a wash starts and takes it back down (§3.6 C-03-7). */
const CLEARWELL_M3 = 288
const LOW_ALARM_FRACTION = 0.3
const WORKING_LEVEL_FRACTION = { normal: 0.75, washOnly: 0.47 }
/** The classes run on the wash-only schedule (RUN_MAX_H 4, a wash waiting all the time). */
const WASH_ONLY_CLASSES = new Set(['washP203', 'washB204', 'filter'])

/**
 * The water one wash costs the works, m³: what goes to drain plus the production lost at the 36 m³/h limit.
 * In: the raw NTU (5 or 10). Out: m³ per wash. Example: washCostM3(5) is about 41.6.
 */
export function washCostM3(ntu) {
  return DRAIN_DOWN_M3 + WASH_WATER_M3 + FTW_M3H * FTW_H[ntu] + (GROSS_M3H - LIMITED_M3H) * LIMITED_H
}

/**
 * A filter's run to terminal head loss at 5 m/h, h: the 15 °C run of §3.4 scaled by the deposit the bed holds at that
 * temperature, β σ_T = (terminal − underdrain) / clean media − 1, with the clean media term going with viscosity.
 * In: the raw NTU (5 or 10) and the water °C (5, 15, 25). Out: h. Example: filterRunH(5, 5) is about 14.6, §3.4's cold run.
 */
export function filterRunH(ntu, temp) {
  const depositAt = (t) => (TERMINAL_HEAD_M - UNDERDRAIN_HEAD_M) / (CLEAN_MEDIA_HEAD_15C_M * (VISCOSITY_MPAS[t] / VISCOSITY_MPAS[15])) - 1
  return RUN_H_15C[ntu] * (depositAt(temp) / depositAt(15))
}

/**
 * The works' net output flat out, m³/h: the rated 60 m³/h less the cost of the washes the two filters' head loss calls
 * for. The wash-only schedule's extra washes are not counted: the permit holds them whenever the clear-well is short.
 * In: { ntu, temp }. Out: m³/h. Example: netCapacity({ ntu: 10, temp: 15 }) is about 51.1, §3.1's 1.23 ML/d.
 */
export function netCapacity({ ntu, temp }) {
  const washesPerH = FILTERS / (filterRunH(ntu, temp) * FLAT_OUT_RUN_RATIO)
  return GROSS_M3H - washesPerH * washCostM3(ntu)
}

/**
 * The water the clear-well gives up over a day's demand peak, m³: the demand above the net capacity, summed over the day.
 * In: the demand scale and the net capacity, m³/h. Out: m³. Example: peakDeficitM3(1.15, 55.5) is about 77.
 */
export function peakDeficitM3(scale, capacity) {
  let deficit = 0
  for (let i = 0; i < DAY_STEPS; i++) {
    const demand = AVG_DEMAND_PER_SCALE * scale * (1 + DEMAND_SWING * Math.sin((2 * Math.PI * i) / DAY_STEPS))
    deficit += (Math.max(0, demand - capacity) * 24) / DAY_STEPS
  }
  return deficit
}

/**
 * The clear-well volume a run's daily peak may draw: from its working level down to the 30 % low alarm, m³.
 * In: the run's class. Out: m³. Example: peakStorageM3('pair') is about 130, peakStorageM3('washB204') about 49.
 */
export function peakStorageM3(cls) {
  const working = WASH_ONLY_CLASSES.has(cls) ? WORKING_LEVEL_FRACTION.washOnly : WORKING_LEVEL_FRACTION.normal
  return (working - LOW_ALARM_FRACTION) * CLEARWELL_M3
}

/**
 * Whether the works sustains a demand level for a run: its average demand at least DEMAND_HEADROOM under the net
 * capacity, and its daily peak drawing the clear-well no lower than the 30 % low alarm.
 * In: the scale and { ntu, temp, cls }. Out: true or false. Example: sustains(1.15, { ntu: 10, temp: 15, cls: 'pair' }) is false.
 */
export function sustains(scale, op) {
  const capacity = netCapacity(op)
  return AVG_DEMAND_PER_SCALE * scale <= (1 - DEMAND_HEADROOM) * capacity && peakDeficitM3(scale, capacity) <= peakStorageM3(op.cls)
}

/**
 * The highest demand level a run may draw at its water and wash schedule (sustains). Throws when not even the lowest
 * level is sustained, so no plan holds a run the works cannot supply.
 * In: { ntu, temp, cls }. Out: a DEMAND_LEVELS value. Example: maxDemandScale({ ntu: 10, temp: 15, cls: 'pair' }) is 1.
 */
export function maxDemandScale(op) {
  const fitting = DEMAND_LEVELS.filter((s) => sustains(s, op))
  if (!fitting.length) throw new Error(`no demand level is sustained at ${JSON.stringify(op)}: net capacity ${netCapacity(op).toFixed(1)} m³/h`)
  return Math.max(...fitting)
}

// §7.6 start-state formulas
/** The t = 0 demand per unit of SIM_DEMAND_SCALE, m³/h (§3.8). */
export const D0_PER_SCALE = 32.16
/** The minimum production, m³/h (§7.4 clamp). */
const MIN_PRODUCTION = 30
/** P-101 curves at T-101 1.8 m (§3.2): H = 15 s² − 7.14e-4 Q²; H_sys = (8.3 − 1.8) + 9.1e-4 Q². */
const P101 = { h0: 15.0, kPump: 7.14e-4, staticM: 8.3 - 1.8, kSys: 9.1e-4 }
/** P-501 curves at the 2.25 m clear-well level (§3.7): H = 60 s² − 1.6e-3 Q²; H_sys = 4.0 bar + 1.0 − 2.25 + 3 (Q/70)². */
const P501 = { h0: 60, kPump: 1.6e-3, setHeadM: 4.0e5 / (1000 * 9.81), outletM: 1.0, cwLevelM: 2.25, worksM: 3.0, worksQ: 70 }
/** Chlorine decay (§3.6): k20 0.15/h, θ 1.08; five CSTRs of 216 m³ in all at the 75 % level. */
const CL = { k20: 0.15, theta: 1.08, volumeM3: 216, tanks: 5 }
/** Deposit-equivalent run hours per unit of deposit fraction (§7.6: 0.25 ↔ 5.7 h, 0.65 ↔ 14.9 h at 4.8 m/h, 5 NTU). */
export const RUN_H_PER_DEPOSIT = 22.9
/** The wash-only start: filter A just washed, B 2 h into its run, so the washes alternate 2 h apart from the start. */
const WASH_ONLY_START = { depositA: 0.001, runHA: 0, runHB: 2 }

const round = (x, d) => Number(x.toFixed(d))

/**
 * The §7.6 start state of an operating point: the SIM_ inputs and the PLC INIT_ inputs a spec sets at t = 0.
 * In: { ntu, temp, scale } (raw NTU, °C, demand scale). Out: { inputs: [{ tag, value }], values } where values holds
 * the computed D0, production, speeds and CL_IN_SP. Inputs equal to the defaults are left out.
 * Example: startState({ ntu: 5, temp: 15, scale: 1.15 }).values.p101Speed is 76.3 (the × 1.15 row of §7.6).
 */
export function startState({ ntu = 5, temp = 15, scale = 1 }) {
  const d0 = D0_PER_SCALE * scale
  const production = Math.max(MIN_PRODUCTION, d0)
  const p101Speed = 100 * Math.sqrt((P101.staticM + (P101.kSys + P101.kPump) * production ** 2) / P101.h0)
  const sysHead = P501.setHeadM + P501.outletM - P501.cwLevelM + P501.worksM * (d0 / P501.worksQ) ** 2
  const p501Speed = 100 * Math.sqrt((sysHead + P501.kPump * d0 ** 2) / P501.h0)
  const k = CL.k20 * CL.theta ** (temp - 20)
  const clInSp = (1 + (k * CL.volumeM3) / (CL.tanks * d0)) ** CL.tanks
  const values = { d0: round(d0, 2), production: round(production, 1), p101Speed: round(p101Speed, 1), p501Speed: round(p501Speed, 1), clInSp: round(clInSp, 2) }
  const inputs = []
  if (ntu !== 5) inputs.push({ tag: 'SIM_RAW_TURBIDITY', value: ntu })
  if (temp !== 15) inputs.push({ tag: 'SIM_WATER_TEMP', value: temp })
  if (scale !== 1) {
    inputs.push({ tag: 'SIM_DEMAND_SCALE', value: scale })
    inputs.push({ tag: 'INIT_FLOW_SP', value: values.production }, { tag: 'INIT_P101_SPEED', value: values.p101Speed })
    inputs.push({ tag: 'PLC03::INIT_PROD_SP', value: values.production }, { tag: 'PLC03::INIT_P501_SPEED', value: values.p501Speed })
  }
  if (temp !== 15 || scale !== 1) inputs.push({ tag: 'PLC03::INIT_CL_IN_SP', value: values.clInSp })
  return { inputs, values }
}

/**
 * The start inputs of the wash-only schedule (§10.4): the tuning, and the filter deposits and run timers staggered so
 * the washes alternate from the start instead of both filters asking at once.
 * In: nothing. Out: [{ tag, value }]. Example: washOnlyStart() sets PLC02::RUN_MAX_H 4 and PLC02::INIT_BW_RUN_H_B 2.
 */
export function washOnlyStart() {
  return [
    ...Object.entries(WASH_ONLY_TUNING).map(([tag, value]) => ({ tag, value })),
    { tag: 'SIM_DEPOSIT_A0', value: WASH_ONLY_START.depositA },
    { tag: 'SIM_DEPOSIT_B0', value: round(WASH_ONLY_START.runHB / RUN_H_PER_DEPOSIT, 3) },
    { tag: 'PLC02::INIT_BW_RUN_H_A', value: WASH_ONLY_START.runHA },
    { tag: 'PLC02::INIT_BW_RUN_H_B', value: WASH_ONLY_START.runHB },
    { tag: 'PLC02::INIT_BW_SINCE_H', value: Math.min(WASH_ONLY_START.runHA, WASH_ONLY_START.runHB) },
  ]
}

/**
 * A seeded uniform generator (mulberry32), so the plan is the same on every machine.
 * In: an integer seed. Out: a function returning numbers in [0, 1).
 * Example: const rnd = rng(2026); rnd() is the same first draw every time.
 */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A random permutation of 0..n−1. In: n and the generator. Out: the permutation.
 * Example: permutation(10, rnd) is one Latin-hypercube column.
 */
function permutation(n, rnd) {
  const p = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  return p
}

/**
 * One Latin-hypercube column: n draws in (0, 1), one in each 1/n stratum, in random order.
 * In: n and the generator. Out: the draws. Example: lhsColumn(10, rnd) puts exactly one value in [0.3, 0.4).
 */
function lhsColumn(n, rnd) {
  return permutation(n, rnd).map((stratum) => (stratum + rnd()) / n)
}

/** A level of a list from a draw in [0, 1). Example: level([5, 15, 25], 0.5) is 15. */
const level = (levels, u) => levels[Math.min(levels.length - 1, Math.floor(u * levels.length))]
/** A value of a range from a draw in [0, 1). Example: span([6, 24], 0.5) is 15. */
const span = ([lo, hi], u) => lo + (hi - lo) * u

/**
 * The wear fraction of the life used to reach wear w on a shape, for the predicted times (the physics draws the jumps,
 * so shape 2 is predicted as linear; the labels, not these predictions, are the truth).
 * In: the shape (0 linear, 1 exponential, 2 linear with jumps) and w. Out: u in [0, 1].
 * Example: lifeFractionAt(1, 0.8) is ln(1 + 0.8 (e³ − 1)) / 3, about 0.93.
 */
export function lifeFractionAt(shape, w) {
  if (shape === 1) return Math.log(1 + w * (Math.E ** 3 - 1)) / 3
  return w
}

/**
 * The plan: every run of the matrix, drawn by Latin hypercube per mode from MATRIX_SEED, with each demand level capped
 * at what the works sustains at the run's water and wash schedule (maxDemandScale).
 * In: capDemand (default true; false gives the draw before the cap, which the cap may change in nothing but scale).
 * Out: the runs, each { id, mode, machine, wearTag, cls, seed, ntu, temp, scale, shape, lifeH, onsetH, w0,
 * duty, durationS, predicted: { onsetS, w08S, failS }, maintenance, sensorFault }.
 * Example: plan()[0].id is 'p101a-bearing-01'.
 */
export function plan(capDemand = true) {
  const rnd = rng(MATRIX_SEED)
  const runs = []
  for (const mode of MODES) {
    const c = CLASS[mode.cls]
    const n = RUNS_PER_MODE
    const col = () => lhsColumn(n, rnd)
    const [uSeed, uNtu, uTemp, uScale, uShape, uLife, uOnset, uW0] = [col(), col(), col(), col(), col(), col(), col(), col()]
    const w0Runs = new Set(permutation(n, rnd).slice(0, Math.round(W0_FRACTION * n)))
    const maintRuns = new Set(permutation(n, rnd).slice(0, Math.round(MAINT_FRACTION * n)))
    const faultRuns = permutation(n, rnd).slice(0, Math.round(SENSOR_FAULT_FRACTION * n))
    for (let k = 0; k < n; k++) {
      const temp = level(TEMP_LEVELS, uTemp[k])
      const ntu = temp < MIN_TEMP_FOR_10_NTU ? NTU_LEVELS[0] : level(NTU_LEVELS, uNtu[k])
      const shape = level(SHAPES, uShape[k])
      const lifeH = level(c.lives, uLife[k])
      const onsetH = round(span(c.onset, uOnset[k]), 2)
      const w0 = w0Runs.has(k) ? round(span(W0_RANGE, uW0[k]), 3) : 0
      const simH = (h) => h / c.duty
      const enable = ENABLE_AT_S
      const timeAt = (w) => enable + 3600 * simH(onsetH + Math.max(0, lifeFractionAt(shape, w) - lifeFractionAt(shape, w0)) * lifeH)
      const fullH = onsetH + LIFE_MARGIN * (1 - lifeFractionAt(shape, w0)) * lifeH
      const durationS = Math.round(Math.min(MAX_RUN_H * 3600, enable + 3600 * (simH(fullH) + TAIL_H)))
      const run = {
        id: `${mode.machine.toLowerCase()}-${mode.wear.toLowerCase()}-${String(k + 1).padStart(2, '0')}`,
        mode: `${mode.machine}_${mode.wear}`,
        machine: mode.machine,
        wearTag: `TRUTH_${mode.machine}_${mode.wear}`,
        cls: mode.cls,
        seed: Math.round(span(SEED_RANGE, uSeed[k])),
        ntu,
        temp,
        scale: capDemand ? Math.min(level(DEMAND_LEVELS, uScale[k]), maxDemandScale({ ntu, temp, cls: mode.cls })) : level(DEMAND_LEVELS, uScale[k]),
        shape,
        lifeH,
        onsetH,
        w0,
        duty: round(c.duty, 4),
        durationS,
        predicted: { onsetS: Math.round(timeAt(Math.max(w0, 0.1))), w08S: Math.round(timeAt(MAINT_AT_WEAR)), failS: Math.round(timeAt(1)) },
        maintenance: null,
        sensorFault: null,
      }
      if (maintRuns.has(k) && run.predicted.w08S + MAINT_S < durationS) run.maintenance = { fromS: run.predicted.w08S, untilS: run.predicted.w08S + MAINT_S, hmi: mode.maint }
      const f = faultRuns.indexOf(k)
      if (f >= 0) run.sensorFault = drawSensorFault(mode, run, f, rnd)
      runs.push(run)
    }
  }
  return runs
}

/** The instrument fault kinds of the overlap (§10.4), taken in turn. */
const SENSOR_KINDS = ['sensorDrift', 'sensorNoise', 'sensorStuck', 'sensorDisconnect']

/**
 * An overlapping instrument fault for one run: on one of the machine's own channels or its partner's, starting inside
 * the degrading window (between the predicted onset and w 0.8), 2–8 h long, ended by `until`.
 * In: the mode, the run, the index of this fault among the mode's faulted runs, the generator. Out: the fault
 * description, with the runner fault it becomes. Example: { kind: 'sensorDrift', tag: 'P101B_VIB_VEL', fromS, untilS, fault }.
 */
function drawSensorFault(mode, run, index, rnd) {
  const kind = SENSOR_KINDS[(index + Math.floor(rnd() * SENSOR_KINDS.length)) % SENSOR_KINDS.length]
  const tag = mode.channels[Math.floor(rnd() * mode.channels.length)]
  const lastStart = Math.max(run.predicted.onsetS + 1, Math.min(run.predicted.w08S, run.durationS - 3600 * SENSOR_FAULT_H[0]))
  const fromS = Math.max(ENABLE_AT_S, Math.round(span([run.predicted.onsetS, lastStart], rnd())))
  const untilS = Math.min(run.durationS, Math.round(fromS + 3600 * span(SENSOR_FAULT_H, rnd())))
  return { kind, tag, fromS, untilS }
}

/** The tag table, for the spans of the faulted transmitters. */
let tagTable
/**
 * A transmitter's span from wwTags.json. In: the full tag. Out: { min, max }.
 * Example: tagSpan('P101A_VIB_VEL') is { min: 0, max: 20 }.
 */
function tagSpan(tag) {
  tagTable ??= new Map(JSON.parse(readFileSync(join(WORKS, 'wwTags.json'), 'utf8')).tags.map((t) => [t.name, t]))
  const t = tagTable.get(tag)
  if (!t || typeof t.min !== 'number' || typeof t.max !== 'number') throw new Error(`no span for ${tag} in wwTags.json`)
  return { min: t.min, max: t.max }
}

/**
 * The runner fault of a sensor-fault description (docs/project-tests.md "Faults").
 * In: { kind, tag, fromS, untilS }. Out: the spec's fault object.
 * Example: a drift of 10 % of the span over its window.
 */
export function runnerSensorFault({ kind, tag, fromS, untilS }) {
  const { min, max } = tagSpan(tag)
  const base = { at: fromS, until: untilS, kind, tag }
  if (kind === 'sensorDrift') return { ...base, rate: Number(((DRIFT_SPAN_FRACTION * (max - min)) / (untilS - fromS)).toPrecision(4)) }
  if (kind === 'sensorNoise') return { ...base, sigma: Number((NOISE_SPAN_FRACTION * (max - min)).toPrecision(4)), seed: fromS }
  if (kind === 'sensorDisconnect') return { ...base, lo: min, hi: max }
  return base
}

/** The PLC of a full tag name, for the RESET that follows a maintenance window. Example: plcPrefix('PLC02::X') is 'PLC02::'. */
const plcPrefix = (tag) => (tag.includes('::') ? `${tag.split('::')[0]}::` : '')

/**
 * The spec of one run (§10.4): its start state, the wear inputs and enable, the maintenance window, the sensor fault
 * and the checks every run must meet.
 * In: a run of plan(). Out: the test spec object.
 * Example: specOf(plan()[0]).duration is that run's durationS.
 */
export function specOf(run) {
  const prefix = `SIM_${run.mode}`
  const inputs = [
    { at: 0, tag: 'SIM_SEED', value: run.seed },
    ...startState(run).inputs.map((i) => ({ at: 0, ...i })),
    ...(['washP203', 'washB204', 'filter'].includes(run.cls) ? washOnlyStart().map((i) => ({ at: 0, ...i })) : []),
    { at: 0, tag: `${prefix}_LIFE_H`, value: run.lifeH },
    { at: 0, tag: `${prefix}_ONSET_H`, value: run.onsetH },
    { at: 0, tag: `${prefix}_SHAPE`, value: run.shape },
    ...(run.w0 > 0 ? [{ at: 0, tag: `${prefix}_W0`, value: run.w0 }] : []),
  ]
  const faults = [{ at: ENABLE_AT_S, kind: 'equipmentFault', tag: prefix, from: 1, to: 1, rampSeconds: 0.001 }]
  if (run.maintenance) {
    const { fromS, untilS, hmi } = run.maintenance
    faults.push({ at: fromS, until: untilS, kind: 'equipmentFault', tag: `SIM_${run.machine}_MAINT`, from: 1, to: 1, rampSeconds: 0.001 })
    inputs.push({ at: fromS, tag: hmi, value: true }, { at: untilS, tag: hmi, value: false })
    inputs.push({ at: untilS + 5, tag: `${plcPrefix(hmi)}RESET`, value: true }, { at: untilS + 6, tag: `${plcPrefix(hmi)}RESET`, value: false })
  }
  if (run.sensorFault) faults.push(runnerSensorFault(run.sensorFault))
  const overflows = ['T101', 'T103', 'F201A', 'F201B', 'T301'].map((v) => ({ always: true, tag: `TRUTH_${v}_OVERFLOW`, max: 0 }))
  return {
    name: `PdM matrix ${run.id}: ${run.mode}, seed ${run.seed}, ${run.ntu} NTU, ${run.temp} °C, demand x${run.scale}, shape ${run.shape}, life ${run.lifeH} h, onset ${run.onsetH} h, W0 ${run.w0}`,
    duration: run.durationS,
    inputs: inputs.sort((a, b) => a.at - b.at),
    faults,
    checks: [{ eventually: true, from: ENABLE_AT_S, tag: `TRUTH_${run.machine}_HEALTH`, min: 1 }, ...overflows],
  }
}

/**
 * The manifest entry of a run: what a PdM tool needs to load it without reading the spec.
 * In: the run and its CSV path relative to the output folder. Out: the entry.
 * Example: manifestEntry(run).labels.health is 'TRUTH_P101A_HEALTH'.
 */
export function manifestEntry(run, csv = `csv/${run.id}.csv.gz`) {
  return {
    id: run.id,
    spec: `${run.id}.test.json`,
    csv,
    mode: run.mode,
    machine: run.machine,
    class: run.cls,
    dutyFraction: run.duty,
    seed: run.seed,
    operatingPoint: { rawNtu: run.ntu, waterTempC: run.temp, demandScale: run.scale },
    wearPath: { shape: ['linear', 'exponential', 'linearWithJumps'][run.shape], lifeRunningH: run.lifeH, onsetRunningH: run.onsetH, w0: run.w0 },
    enableAtS: ENABLE_AT_S,
    durationS: run.durationS,
    predictedS: run.predicted,
    maintenance: run.maintenance && { fromS: run.maintenance.fromS, untilS: run.maintenance.untilS, simTag: `SIM_${run.machine}_MAINT`, plcTag: run.maintenance.hmi },
    sensorFault: run.sensorFault && { kind: run.sensorFault.kind, tag: run.sensorFault.tag, fromS: run.sensorFault.fromS, untilS: run.sensorFault.untilS, column: `fault:${run.sensorFault.kind}:${run.sensorFault.tag}`, trueColumn: `${run.sensorFault.tag}__true` },
    labels: {
      wear: run.wearTag,
      health: `TRUTH_${run.machine}_HEALTH`,
      rulH: `TRUTH_${run.machine}_RUL_H`,
      runningH: `TRUTH_${run.machine}_RUNH`,
      replaced: `TRUTH_${run.machine}_REPLACED`,
      enableColumn: `fault:equipmentFault:SIM_${run.mode}`,
    },
  }
}

/**
 * The smoke subset: one run of a continuous machine, a pair, a wash-only machine and a filter, shortened so the wear
 * goes through every label within SMOKE_DURATION_S, with a maintenance window and a sensor fault each.
 * In: the plan. Out: the smoke runs (ids prefixed smoke-).
 * Example: smokeRuns(plan()).length is 4.
 */
export function smokeRuns(runs) {
  const pick = ['continuous', 'pair', 'washP203', 'filter'].map((cls) => runs.find((r) => r.cls === cls))
  return pick.map((r) => {
    const mode = MODES.find((m) => `${m.machine}_${m.wear}` === r.mode)
    return {
      ...r,
      id: `smoke-${r.id}`,
      lifeH: SMOKE_LIFE_H,
      onsetH: 0,
      w0: 0,
      durationS: SMOKE_DURATION_S,
      predicted: { onsetS: ENABLE_AT_S, w08S: SMOKE_MAINT[0], failS: SMOKE_DURATION_S },
      maintenance: { fromS: SMOKE_MAINT[0], untilS: SMOKE_MAINT[1], hmi: mode.maint },
      sensorFault: { kind: 'sensorDrift', tag: mode.channels[0], fromS: SMOKE_FAULT[0], untilS: SMOKE_FAULT[1] },
    }
  })
}

/**
 * The plan's sim hours, in all and per mode. In: the runs. Out: { totalH, perMode: { mode: hours } }.
 * Example: totals(plan()).totalH must stay within BUDGET_H.
 */
export function totals(runs) {
  const perMode = {}
  for (const r of runs) perMode[r.mode] = (perMode[r.mode] ?? 0) + r.durationS / 3600
  return { totalH: runs.reduce((s, r) => s + r.durationS / 3600, 0), perMode }
}

/**
 * Reads the command line. In: argv without node and the script.
 * Out: { dryRun, run, smoke, chunk: [k, n], out, budget } or { error }.
 * Example: parseArgs(['--run', '--chunk', '2/4']) runs the second of four chunks.
 */
export function parseArgs(argv) {
  const o = { dryRun: false, run: false, smoke: false, chunk: [1, 1], out: join(tmpdir(), 'ww-pdm'), budget: BUDGET_H }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') o.dryRun = true
    else if (a === '--run') o.run = true
    else if (a === '--smoke') o.smoke = true
    else if (a === '--out') o.out = resolve(argv[++i] ?? '')
    else if (a === '--budget') o.budget = Number(argv[++i])
    else if (a === '--chunk') {
      const m = /^(\d+)\/(\d+)$/.exec(argv[++i] ?? '')
      if (!m || +m[1] < 1 || +m[1] > +m[2]) return { error: '--chunk needs k/n with 1 <= k <= n' }
      o.chunk = [+m[1], +m[2]]
    } else return { error: `unknown argument ${a}` }
  }
  if (!(o.budget > 0)) return { error: '--budget needs a positive number of hours' }
  return o
}

/** The runs of one chunk. Example: inChunk(runs, [2, 4]) keeps indices 1, 5, 9, … */
export const inChunk = (runs, [k, n]) => runs.filter((_, i) => i % n === k - 1)

/**
 * Makes (or refreshes) a chunk's private copy of the works: the program, the scene, the parts and the tag table, with
 * an empty tests list. test-project runs only a project's listed and tests/ specs, so each run is copied in there.
 * In: the output folder and the chunk. Out: the copy's folder.
 * Example: projectCopy('/tmp/ww-pdm', [1, 4]) is /tmp/ww-pdm/project-1-of-4.
 */
function projectCopy(out, [k, n]) {
  const dir = join(out, `project-${k}-of-${n}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'tests'), { recursive: true })
  for (const f of ['scene.json', 'wwTags.json', 'plc', 'parts']) cpSync(join(WORKS, f), join(dir, f), { recursive: true })
  const project = JSON.parse(readFileSync(join(WORKS, 'project.json'), 'utf8'))
  writeFileSync(join(dir, 'project.json'), JSON.stringify({ ...project, tests: [] }, null, 2) + '\n')
  return dir
}

/**
 * Runs one run in the chunk's project copy and records it, unless it is already recorded.
 * In: the options, the copy's folder, the run and its spec. Out: { id, status: 'done' | 'checks failed' | 'skipped' |
 * 'error', exit, rows, wallS }.
 * Example: a resumed job reports 'skipped' for every run with a done record.
 */
/**
 * The dataset's tag columns: every wwTags.json tag of a DATASET_KINDS kind, then DATASET_EXTRA. In: nothing.
 * Out: the comma-separated list for test-project's --columns (about 440 columns, 9 MB an hour at 1 Hz before gzip).
 * Example: datasetColumns().split(',').includes('TRUTH_P101A_RUL_H') is true.
 */
export function datasetColumns() {
  const table = JSON.parse(readFileSync(join(WORKS, 'wwTags.json'), 'utf8'))
  const names = table.tags.filter((t) => DATASET_KINDS.has(t.kind)).map((t) => t.name)
  return [...new Set([...names, ...DATASET_EXTRA])].join(',')
}

/**
 * Counts the data rows of a gzipped CSV without holding it in memory. In: the .csv.gz path.
 * Out: the line count less the header, or -1 when it cannot be read.
 * Example: a 24 h run at 1 Hz gives 86401.
 */
function gzipRows(file) {
  const r = spawnSync('sh', ['-c', 'gzip -dc "$1" | wc -l', 'sh', file], { encoding: 'utf8' })
  const lines = Number.parseInt((r.stdout ?? '').trim(), 10)
  return r.status === 0 && Number.isFinite(lines) ? lines - 1 : -1
}

function runOne(opts, copy, run, spec) {
  const doneFile = join(opts.out, 'done', `${run.id}.json`)
  if (existsSync(doneFile)) return { id: run.id, status: 'skipped' }
  const specFile = join(copy, 'tests', `${run.id}.test.json`)
  writeFileSync(specFile, JSON.stringify(spec, null, 2) + '\n')
  const csvDir = join(opts.out, 'csv')
  const started = Date.now()
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/test-project.mjs'), copy, '--only', run.id, '--sample-hz', '1', '--csv', csvDir, '--columns', datasetColumns(), '--gzip', '--context', '0'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  rmSync(specFile, { force: true })
  const wallS = Math.round((Date.now() - started) / 1000)
  const csv = join(csvDir, `${run.id}.csv.gz`)
  if ((r.status !== 0 && r.status !== 1) || !existsSync(csv)) {
    console.log((r.stderr || r.stdout || '').trim().split('\n').slice(-8).join('\n'))
    return { id: run.id, status: 'error', exit: r.status, wallS }
  }
  for (const line of (r.stdout ?? '').split('\n').filter((l) => /^\s*✗/.test(l))) console.log(line)
  const record = { id: run.id, exit: r.status, status: r.status === 0 ? 'done' : 'checks failed', rows: gzipRows(csv), wallS, csv: relative(opts.out, csv), bytes: statSync(csv).size }
  mkdirSync(join(opts.out, 'done'), { recursive: true })
  writeFileSync(doneFile, JSON.stringify(record, null, 2) + '\n')
  return record
}

/**
 * Prints the plan as a table. In: the runs. Out: nothing.
 * Example: --dry-run prints one line per run and the total.
 */
function printPlan(runs) {
  const hours = (s) => (s / 3600).toFixed(1)
  console.log('id'.padEnd(24) + 'seed'.padStart(5) + ' NTU  °C scale shape life onset   W0  sim h  maint  sensor fault')
  for (const r of runs) {
    const maint = r.maintenance ? `${hours(r.maintenance.fromS)}h` : '-'
    const sf = r.sensorFault ? `${r.sensorFault.kind} ${r.sensorFault.tag} ${hours(r.sensorFault.fromS)}-${hours(r.sensorFault.untilS)}h` : '-'
    console.log(`${r.id.padEnd(24)}${String(r.seed).padStart(5)} ${String(r.ntu).padStart(3)} ${String(r.temp).padStart(3)} ${String(r.scale).padStart(5)} ${String(r.shape).padStart(5)} ${String(r.lifeH).padStart(4)} ${String(r.onsetH).padStart(5)} ${String(r.w0).padStart(4)} ${hours(r.durationS).padStart(6)}  ${maint.padEnd(6)} ${sf}`)
  }
}

/**
 * Runs the generator from the command line. In: argv as parseArgs takes it. Out: the exit code.
 * Example: `node scripts/wtp/make-pdm-matrix.mjs --dry-run` lists the 130 runs and the sim-hour total.
 */
export function main(argv) {
  const opts = parseArgs(argv)
  if (opts.error) {
    console.error(`make-pdm-matrix: ${opts.error}`)
    console.error('usage: node scripts/wtp/make-pdm-matrix.mjs [--dry-run] [--run] [--smoke] [--chunk <k>/<n>] [--out <dir>] [--budget <h>]')
    return 2
  }
  const all = plan()
  const { totalH, perMode } = totals(all)
  const runs = opts.smoke ? smokeRuns(all) : all
  if (opts.dryRun) {
    printPlan(inChunk(runs, opts.chunk))
    for (const [m, h] of Object.entries(perMode)) console.log(`${m.padEnd(18)} ${h.toFixed(0).padStart(6)} sim h`)
  }
  console.log(`${all.length} runs, ${totalH.toFixed(0)} sim hours (budget ${opts.budget})`)
  if (!opts.smoke && totalH > opts.budget) {
    console.error(`make-pdm-matrix: the plan needs ${totalH.toFixed(0)} sim hours, over the ${opts.budget} h budget (§10.4); refusing`)
    return 2
  }
  if (opts.dryRun) return 0
  const specDir = opts.smoke ? join(opts.out, 'smoke') : PDM_DIR
  mkdirSync(specDir, { recursive: true })
  for (const r of runs) writeFileSync(join(specDir, `${r.id}.test.json`), JSON.stringify(specOf(r), null, 2) + '\n')
  const manifest = {
    version: 1,
    contract: 'docs/wtp3/contract.md §10.4 (v2.6)',
    generator: 'scripts/wtp/make-pdm-matrix.mjs',
    matrixSeed: MATRIX_SEED,
    sampleHz: 1,
    totalSimH: Math.round(totalH),
    budgetH: opts.budget,
    columns: 'test-project --csv --columns: the AI, DI, DO, AO, STATUS, TX, RX, ALARM, TRUTH and HMI tags of wwTags.json and a few controller internals (datasetColumns), <TAG>__true per faulted tag, fault:<kind>:<target> per fault, label',
    healthStates: { 0: 'healthy (w < 0.10)', 1: 'degrading (0.10 <= w < 0.60)', 2: 'warning (0.60 <= w < 1.0)', 3: 'failed (w >= 1.0)', 4: 'maintenance' },
    rulMeaning: 'running hours left until w reaches 1.0 on the drawn path; -1 while no wear process is active',
    runs: runs.map((r) => manifestEntry(r)),
  }
  writeFileSync(join(specDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`wrote ${runs.length} specs and manifest.json to ${specDir.startsWith(ROOT) ? relative(ROOT, specDir) : specDir}`)
  if (!opts.run && !opts.smoke) return 0
  const chosen = inChunk(runs, opts.chunk)
  const copy = projectCopy(opts.out, opts.smoke ? [1, 1] : opts.chunk)
  const results = []
  for (const r of chosen) {
    console.log(`\n== ${r.id} (${(r.durationS / 3600).toFixed(1)} sim h)`)
    const res = runOne(opts, copy, r, specOf(r))
    console.log(`   ${res.status}${res.rows !== undefined ? `, ${res.rows} rows` : ''}${res.wallS !== undefined ? `, ${res.wallS} s` : ''}`)
    results.push(res)
  }
  rmSync(copy, { recursive: true, force: true })
  const count = (s) => results.filter((x) => x.status === s).length
  console.log(`\n${count('done')} done, ${count('checks failed')} with failed checks, ${count('skipped')} skipped (already done), ${count('error')} could not run`)
  if (count('error')) return 3
  return count('checks failed') ? 1 : 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
