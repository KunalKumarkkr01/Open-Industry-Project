// WTP-3 water treatment works: the one part that owns the works' coupled physics (docs/wtp3/contract.md §1, §4,
// §11). It reads the three PLCs' command tags and the SIM_ tags, steps the physics, and writes what each transmitter
// reports, its quality bit, every switch and feedback, and the TRUTH_ labels. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.plant --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's.
//
// The part only composes modules (§11.4): the physics (wwPhysics.js), the visuals (wwEquipment.js), the piping
// (wwPiping.js) and the instruments (wwInstruments.js). docs/wtp3/physics.md documents the physics.

import { WW_EQUIPMENT_ASSETS, WW_EQUIPMENT_MATERIALS, wwDriveEquipment, wwEquipmentGeometry, wwEquipmentRig } from '../_shared/wwEquipment.js'
import {
  WW_INSTRUMENT_ASSETS,
  WW_INSTRUMENT_JOINTS,
  WW_INSTRUMENT_LAMPS,
  WW_INSTRUMENT_MATERIALS,
  WW_INSTRUMENT_PARAMS,
  wwCreateInstrumentDriver,
  wwInstrumentGeometry,
  wwInstrumentRig,
} from '../_shared/wwInstruments.js'
import { WW_EQUIPMENT, WW_HALL, WW_NOZZLES } from '../_shared/wwLayout.js'
import { wwPipingGeometry, wwPipingRig } from '../_shared/wwPiping.js'
import { wwPhCreatePlant, wwPhTick } from '../_shared/wwPhysics.js'

// The prefix each controller's tags carry (contract §6.1): none on the default controller PLC01.
const WW_PREFIX = { PLC01: '', PLC02: 'PLC02::', PLC03: 'PLC03::' }

// The §6.2 transmitters: [bare tag, PLC, unit, start value, where the start value comes from]. Each also has a
// `<TAG>_Q` quality bit. The start values (the default family of §7.6: 5 NTU, 15 °C, demand x 1.0, P-101A, P-501A
// and P-401A duty) are the scaffold's estimates, kept for reference; the physics now computes every reading.
const WW_TRANSMITTERS = [
  ['LT101', 'PLC01', '%', 60, '§7.6 T-101 start'],
  ['FT101', 'PLC01', 'm3/h', 32.2, '§7.6 D(0) at scale 1'],
  ['PT101', 'PLC01', 'bar g', 0.85, '§3.2: 7.4 m of pump head at 73.8 % and 32.2 m3/h plus 1.5 m of suction head (estimate)'],
  ['AIT101', 'PLC01', 'NTU', 5, '§3.1 design turbidity'],
  ['TT101', 'PLC01', '°C', 15, '§3.1 design temperature'],
  ['FT102', 'PLC01', 'L/h', 0.51, '§7.6 P-102 stroke 10.1 % x 5.0 L/h'],
  ['LT102', 'PLC01', '%', 80, '§7.6 T-102 start'],
  ['P101A_CUR', 'PLC01', 'A', 4.0, '§3.2 at 73.8 % and about 1 kW shaft (estimate)'],
  ['P101B_CUR', 'PLC01', 'A', 0, 'standby, stopped'],
  ['P101A_VIB_VEL', 'PLC01', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['P101B_VIB_VEL', 'PLC01', 'mm/s', 0, 'stopped'],
  ['P101A_VIB_HF', 'PLC01', 'g', 0.2, '§7.7 healthy band 0.1-0.3'],
  ['P101B_VIB_HF', 'PLC01', 'g', 0, 'stopped'],
  ['P101A_TBRG', 'PLC01', '°C', 55, '§7.7 healthy band 45-65'],
  ['P101B_TBRG', 'PLC01', '°C', 25, 'stopped, at the 25 °C ambient'],
  ['M103_CUR', 'PLC01', 'A', 0.51, '§5.1 at 67 % speed'],
  ['M103_VIB_VEL', 'PLC01', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['M103_VIB_GMF', 'PLC01', 'mm/s', 0.45, '§7.7 healthy band 0.3-0.6'],
  ['LT201A', 'PLC02', '%', 51.6, '§3.4 level at deposit 0.25 and 3.2 m/h: +5.77'],
  ['LT201B', 'PLC02', '%', 59.9, '§3.4 level at deposit 0.65 and 3.2 m/h: +6.12'],
  ['DPT202A', 'PLC02', 'bar', 0.056, '§3.4 head loss = level - 5.2 m'],
  ['DPT202B', 'PLC02', 'bar', 0.09, '§3.4 head loss = level - 5.2 m'],
  ['AIT203A', 'PLC02', 'NTU', 0.08, 'P10: 1.5 % of 5 NTU'],
  ['AIT203B', 'PLC02', 'NTU', 0.08, 'P10: 1.5 % of 5 NTU'],
  ['FT204', 'PLC02', 'm3/h', 0, 'no wash'],
  ['PT205', 'PLC02', 'bar g', 0, 'blower stopped'],
  ['PT206', 'PLC02', 'mbar g', 0, 'blower stopped'],
  ['P203_CUR', 'PLC02', 'A', 0, 'stopped'],
  ['P203_VIB_VEL', 'PLC02', 'mm/s', 0, 'stopped'],
  ['P203_VIB_HF', 'PLC02', 'g', 0, 'stopped'],
  ['P203_TBRG', 'PLC02', '°C', 25, 'stopped, at ambient'],
  ['B204_CUR', 'PLC02', 'A', 0, 'stopped'],
  ['B204_VIB_VEL', 'PLC02', 'mm/s', 0, 'stopped'],
  ['B204_VIB_HF', 'PLC02', 'g', 0, 'stopped'],
  ['B204_TBRG', 'PLC02', '°C', 25, 'stopped, at ambient'],
  ['LT301', 'PLC03', '%', 75, '§7.6 clear-well start'],
  ['FT301', 'PLC03', 'm3/h', 32.2, '§7.6 production'],
  ['AIT401', 'PLC03', 'mg/L', 1.9, '§7.6 INIT_CL_IN_SP'],
  ['AIT402', 'PLC03', 'mg/L', 1.0, '§7.6 1.0 mg/L out'],
  ['AIT403', 'PLC03', 'pH', 6.98, '§3.3 after alum and NaOCl'],
  ['LT401', 'PLC03', '%', 80, '§7.6 T-401 start'],
  ['PT501', 'PLC03', 'bar g', 4.0, '§3.7 setpoint'],
  ['FT502', 'PLC03', 'm3/h', 32.2, '§7.6 D(0)'],
  ['P501A_CUR', 'PLC03', 'A', 13, '§3.7 at 83.5 % and 32.2 m3/h (estimate)'],
  ['P501B_CUR', 'PLC03', 'A', 0, 'standby, stopped'],
  ['P501A_VIB_VEL', 'PLC03', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['P501A_VIB_HF', 'PLC03', 'g', 0.2, '§7.7 healthy band 0.1-0.3'],
  ['P501A_TBRG', 'PLC03', '°C', 55, '§7.7 healthy band 45-65'],
  ['P501B_VIB_VEL', 'PLC03', 'mm/s', 0, 'stopped'],
  ['P501B_VIB_HF', 'PLC03', 'g', 0, 'stopped'],
  ['P501B_TBRG', 'PLC03', '°C', 25, 'stopped, at ambient'],
]

const WW_FILTER_VALVES = ['210', '211', '212', '213', '214', '215']

// The §6.4 commands: [bare tag, PLC, type].
const WW_COMMANDS = [
  ['XV101_OPEN', 'PLC01', 'BOOL'],
  ['P101A_RUN', 'PLC01', 'BOOL'],
  ['P101B_RUN', 'PLC01', 'BOOL'],
  ['P101A_SPEED_SP', 'PLC01', 'REAL'],
  ['P101B_SPEED_SP', 'PLC01', 'REAL'],
  ['P102_RUN', 'PLC01', 'BOOL'],
  ['P102_SPEED_SP', 'PLC01', 'REAL'],
  ['M103_RUN', 'PLC01', 'BOOL'],
  ['M103_SPEED_SP', 'PLC01', 'REAL'],
  ...['A', 'B'].flatMap((x) => WW_FILTER_VALVES.map((v) => [`XV${v}${x}_OPEN`, 'PLC02', 'BOOL'])),
  ['P203_RUN', 'PLC02', 'BOOL'],
  ['B204_RUN', 'PLC02', 'BOOL'],
  ['P401A_RUN', 'PLC03', 'BOOL'],
  ['P401B_RUN', 'PLC03', 'BOOL'],
  ['P401A_SPEED_SP', 'PLC03', 'REAL'],
  ['P401B_SPEED_SP', 'PLC03', 'REAL'],
  ['P501A_RUN', 'PLC03', 'BOOL'],
  ['P501B_RUN', 'PLC03', 'BOOL'],
  ['P501A_SPEED_SP', 'PLC03', 'REAL'],
  ['P501B_SPEED_SP', 'PLC03', 'REAL'],
]

// The §6.3 feedbacks and switches: [bare tag, PLC].
const WW_FEEDBACKS = [
  ['ZSO101', 'PLC01'],
  ['LSHH101', 'PLC01'],
  ['P101A_RUNNING', 'PLC01'],
  ['P101B_RUNNING', 'PLC01'],
  ['P101A_FLT', 'PLC01'],
  ['P101B_FLT', 'PLC01'],
  ['M103_FLT', 'PLC01'],
  ['P102_RUNNING', 'PLC01'],
  ['M103_RUNNING', 'PLC01'],
  ['LSHH301_HW', 'PLC01'],
  ...['A', 'B'].flatMap((x) => WW_FILTER_VALVES.map((v) => [`ZSC${v}${x}`, 'PLC02'])),
  ['P203_RUNNING', 'PLC02'],
  ['B204_RUNNING', 'PLC02'],
  ['LSLL301_HW', 'PLC02'],
  ['LSHH301', 'PLC03'],
  ['LSLL301', 'PLC03'],
  ['P401A_RUNNING', 'PLC03'],
  ['P401B_RUNNING', 'PLC03'],
  ['P501A_RUNNING', 'PLC03'],
  ['P501B_RUNNING', 'PLC03'],
  ['P501A_FLT', 'PLC03'],
  ['P501B_FLT', 'PLC03'],
]

// The §6.6 TRUTH_ tags (bare; for datasets and tests only, never declared in a program): [tag, type].
const WW_WEAR_MODES = ['P101A_BEARING', 'P101B_BEARING', 'P203_BEARING', 'P501A_BEARING', 'P501B_BEARING', 'B204_BEARING', 'M103_GEARBOX', 'P102_DIAPHRAGM', 'P401A_DIAPHRAGM', 'P401B_DIAPHRAGM', 'F201A_FOULING', 'F201B_FOULING', 'B204_FILTER']
const WW_HEALTH_MACHINES = ['P101A', 'P101B', 'P203', 'P501A', 'P501B', 'B204', 'M103', 'P102', 'P401A', 'P401B', 'F201A', 'F201B']
const WW_TRUTHS = [
  ...['RAW_IN', 'FT101', 'FLOC_OUT', 'F201A_OUT', 'F201B_OUT', 'F201A_TO_WASTE', 'F201B_TO_WASTE', 'F201A_WASHWATER', 'F201B_WASHWATER', 'P203_FLOW', 'FT301', 'DEMAND', 'FT502', 'P102_DELIVERY', 'P401_DELIVERY'],
  ...['T101_VOLUME', 'T103_VOLUME', 'F201A_VOLUME', 'F201B_VOLUME', 'T301_VOLUME', 'T102_VOLUME', 'T401_VOLUME'],
  ...['T101_OVERFLOW', 'T103_OVERFLOW', 'F201A_OVERFLOW', 'F201B_OVERFLOW', 'T301_OVERFLOW'],
  ...['RAW_NTU', 'COAG_DOSE', 'COAG_EFF', 'FLOC_G', 'FLOC_GT', 'F201A_NTU', 'F201B_NTU', 'CL_INLET', 'CL_FINAL', 'PH_FINAL', 'CT', 'CT_INST', 'WATER_TEMP'],
  ...['F201A_SIGMA', 'F201B_SIGMA', 'F201A_SIGMA_IRR', 'F201B_SIGMA_IRR'],
  ...['P101A', 'P101B', 'P203', 'P501A', 'P501B'].flatMap((m) => [`${m}_CAVITATION`, `${m}_AIR`]),
  'B204_AIRFLOW',
  'M103_GEAR_EFF',
  ...WW_WEAR_MODES,
]
  .map((t) => [`TRUTH_${t}`, 'REAL'])
  .concat(WW_HEALTH_MACHINES.flatMap((m) => [[`TRUTH_${m}_HEALTH`, 'INT'], [`TRUTH_${m}_RUL_H`, 'REAL'], [`TRUTH_${m}_RUNH`, 'REAL'], [`TRUTH_${m}_REPLACED`, 'BOOL']]))

/**
 * One tag param, defaulting to its full name on its controller.
 * In: bare tag, PLC, direction ('out' the part writes it, 'in' it reads it), ST type, group, description.
 * Out: the param spec. Example: wwTagParam('DPT202A', 'PLC02', 'out', 'REAL', 'Comms/PLC02', 'F-201A head loss').
 */
function wwTagParam(bare, plc, dir, stType, group, desc) {
  const name = `${WW_PREFIX[plc] ?? ''}${bare}`
  return { type: 'tag', dir, stType, default: name, label: bare, group, desc }
}

/**
 * The part's tag params: every §6.2 transmitter and its quality bit, every §6.3 feedback, every §6.4 command and every
 * §6.6 TRUTH_ tag, each defaulting to its full name in wwTags.json. SIM_ tags are read by fixed name, not by param.
 * In: nothing. Out: the params object entries. Used once, to build `params` below.
 */
function wwTagParams() {
  const out = {}
  for (const [bare, plc, unit, , ] of WW_TRANSMITTERS) {
    out[bare] = { ...wwTagParam(bare, plc, 'out', 'REAL', `Comms/${plc}`, `${bare} as its transmitter reports it`), unit }
    out[`${bare}_Q`] = wwTagParam(`${bare}_Q`, plc, 'out', 'BOOL', `Comms/${plc}/Quality`, `${bare} quality: true while the signal is good`)
  }
  for (const [bare, plc] of WW_FEEDBACKS) out[bare] = wwTagParam(bare, plc, 'out', 'BOOL', `Comms/${plc}`, `${bare} feedback or switch`)
  for (const [bare, plc, type] of WW_COMMANDS) out[bare] = wwTagParam(bare, plc, 'in', type, `Comms/${plc}`, `${bare} command`)
  for (const [tag, type] of WW_TRUTHS) out[tag] = wwTagParam(tag, null, 'out', type, 'Truth', `${tag}: for datasets and tests only; no PLC reads it`)
  return out
}

// the rigs the modules contribute, built once
const WW_EQUIPMENT_RIG = wwEquipmentRig()
const WW_INSTRUMENT_RIG = wwInstrumentRig()
// the layout the instruments seat by
const WW_SITE = { equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }

let wwInstruments = null
// the works' physics state, made on the first step from the start conditions (P23)
let wwPlant = null

definePart({
  manifest: {
    id: 'ww.plant',
    name: 'WTP-3 Water Treatment Works',
    category: 'Equipment',
    materials: [...WW_EQUIPMENT_MATERIALS, ...WW_INSTRUMENT_MATERIALS],
    assets: [...WW_EQUIPMENT_ASSETS, ...WW_INSTRUMENT_ASSETS],
  },
  lamps: [...WW_EQUIPMENT_RIG.lamps, ...WW_INSTRUMENT_LAMPS],
  joints: [...WW_EQUIPMENT_RIG.joints.map((j) => j.name), ...WW_INSTRUMENT_JOINTS],
  params: {
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'The noise realisation when SIM_SEED is 0 or absent (P22).' },
    rawTurbidityNtu: { type: 'number', default: 5, min: 0, max: 100, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Raw turbidity when SIM_RAW_TURBIDITY is 0 or absent (§3.1, §5.3).' },
    waterTempC: { type: 'number', default: 15, min: 1, max: 40, step: 0.5, unit: '°C', label: 'Water temperature', group: 'Process', desc: 'Water temperature when SIM_WATER_TEMP is 0 or absent (§3.1, §5.3).' },
    t102StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, unit: '%', label: 'T-102 start level', group: 'Start state', desc: 'Coagulant day tank level at the start (§7.6).' },
    t401StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, unit: '%', label: 'T-401 start level', group: 'Start state', desc: 'Hypochlorite tank level at the start (§7.6).' },
    ...WW_INSTRUMENT_PARAMS,
    ...wwTagParams(),
  },
  rig() {
    return {
      links: [...WW_EQUIPMENT_RIG.links, ...wwPipingRig().links, ...WW_INSTRUMENT_RIG.links],
      joints: [...WW_EQUIPMENT_RIG.joints, ...WW_INSTRUMENT_RIG.joints],
      bounds: { length: WW_HALL.x1 - WW_HALL.x0, width: WW_HALL.z1 - WW_HALL.z0, top: WW_HALL.eaveY, centerX: 0, centerZ: 0 },
    }
  },
  geometry(g) {
    return [...wwEquipmentGeometry(g), ...wwPipingGeometry(g), ...wwInstrumentGeometry(g)]
  },
  step(ctx) {
    const p = ctx.params
    const commands = {}
    for (const [bare, , type] of WW_COMMANDS) {
      const tag = p[bare]
      commands[bare] = type === 'BOOL' ? (tag ? ctx.readTag(tag) === true : false) : tag ? ctx.readNumber(tag) : 0
    }
    // the SIM_ inputs by their fixed names (absent reads 0); the start conditions are read on this first step only
    const sim = (tag) => ctx.readNumber(tag)
    wwPlant ??= wwPhCreatePlant({ seed: p.seed, rawTurbidityNtu: p.rawTurbidityNtu, waterTempC: p.waterTempC, t102StartPct: p.t102StartPct, t401StartPct: p.t401StartPct }, sim)
    const { tx, feedback, truth, view } = wwPhTick(wwPlant, commands, sim, ctx.dt)

    // what the transmitters report, each with a good quality bit; test faults act on these after the part (P21)
    for (const [bare] of WW_TRANSMITTERS) {
      if (p[bare]) ctx.writeNumber(p[bare], tx[bare])
      if (p[`${bare}_Q`]) ctx.writeTag(p[`${bare}_Q`], true)
    }
    for (const [bare] of WW_FEEDBACKS) if (p[bare]) ctx.writeTag(p[bare], feedback[bare] === true)
    for (const [tag, type] of WW_TRUTHS) {
      if (!p[tag]) continue
      if (type === 'BOOL') ctx.writeTag(p[tag], truth[tag] === true)
      else ctx.writeNumber(p[tag], truth[tag])
    }

    // the visuals follow the true state; the instruments show what the transmitters report
    wwDriveEquipment(ctx, view)
    wwInstruments ??= wwCreateInstrumentDriver(WW_SITE)
    wwInstruments.drive(ctx, tx, view)
  },
})
