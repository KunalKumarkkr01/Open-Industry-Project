// WTP-B water treatment plant: the one part that owns the plant's coupled physics and all of its visuals
// (docs/wtp/contract.md). It reads the PLC's command tags and the SIM_ degradation tags, steps the physics in
// ../_shared/wtpPhysics.js, and writes what each transmitter reports. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.plant` writes
// manifest.json and behavior.js beside it.
//
// The layout, the rig and the drawn equipment are in ../_shared/wtpVisuals.js. Each tank's water is a column on a
// prismatic joint whose top is the true level; each pump's coupling (or the dosing pump's fan) turns on a revolute
// joint at its true speed.

import { WTP, createPlantState, stepPlant, transmitterValues, wtpClamp } from '../_shared/wtpPhysics.js'
// T302_H: the hypochlorite tank's height, which the step turns LT302's level into a water depth with
import { PLANT_MATERIALS, T302_H, plantGeometry, plantRig } from '../_shared/wtpVisuals.js'

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.
const TRANSMITTERS = [
  ['LT101', '%', 'T-101 level'],
  ['FT101', 'l/min', 'P-101 discharge flow'],
  ['PT101', 'bar', 'P-101 discharge pressure'],
  ['TT101', '°C', 'Water temperature'],
  ['P101_VIB', 'g', 'P-101 accelerometer RMS'],
  ['P101_CUR', 'A', 'P-101 motor current'],
  ['P101_VOLT', 'V', 'P-101 motor voltage'],
  ['P101_TMOT', '°C', 'P-101 motor body temperature'],
  ['DPT201', 'bar', 'F-201 differential pressure'],
  ['AIT201', 'NTU', 'Filtered water turbidity'],
  ['LT301', '%', 'T-301 level'],
  ['AIT301', 'mg/L', 'Free chlorine residual'],
  ['AIT302', 'pH', 'pH'],
  ['LT302', '%', 'Hypochlorite tank level'],
]
const FEEDBACKS = [
  ['P101_RUNNING', 'P-101 run feedback'],
  ['ZSO101', 'XV-101 open limit switch'],
]
const COMMANDS = [
  ['XV101_OPEN', 'BOOL', 'Inlet valve open'],
  ['P101_RUN', 'BOOL', 'Intake pump run'],
  ['P101_SPEED_SP', 'REAL', 'Intake pump VFD speed setpoint, %'],
  ['XV201_OPEN', 'BOOL', 'Filter outlet valve open (closed during backwash)'],
  ['P202_RUN', 'BOOL', 'Backwash pump run'],
  ['P302_RUN', 'BOOL', 'Dosing pump run'],
  ['P302_SPEED_SP', 'REAL', 'Dosing pump stroke-rate setpoint, %'],
]
// Equipment degradation, written by a test's equipment faults toward the parts. They are fixed names, never PLC
// variables, so they are not tag params; a missing one reads 0.
const SIM_TAGS = { bearing: 'SIM_P101_BEARING', imbalance: 'SIM_P101_IMBALANCE', fouling: 'SIM_F201_FOULING', p302Wear: 'SIM_P302_WEAR', rawTurbidity: 'SIM_RAW_TURBIDITY' }

/**
 * The part's tag params, one per contract tag, each defaulting to the contract's name.
 * In: nothing. Out: the params object entries for the transmitters, their quality tags, feedbacks and commands.
 * Used once, to build `params` below.
 */
function tagParams() {
  const out = {}
  for (const [tag, unit, what] of TRANSMITTERS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Comms', desc: `${what} (${unit}).` }
    out[`${tag}_Q`] = { type: 'tag', dir: 'out', stType: 'BOOL', default: `${tag}_Q`, label: `${tag}_Q`, group: 'Comms/Quality', desc: `${tag} quality: true while the transmitter's signal is good.` }
  }
  for (const [tag, what] of FEEDBACKS) out[tag] = { type: 'tag', dir: 'out', stType: 'BOOL', default: tag, label: tag, group: 'Comms', desc: `${what}.` }
  for (const [tag, type, what] of COMMANDS) {
    out[tag] = { type: 'tag', dir: 'in', stType: type, default: tag, label: tag, group: 'Comms', desc: `${what}.`, ...(type === 'REAL' ? { unit: '%' } : {}) }
  }
  return out
}

// the plant's state: one per placed part, made on the first tick from the start params
let plant = null

definePart({
  manifest: {
    id: 'wtp.plant',
    name: 'WTP-B Water Treatment Plant',
    category: 'Equipment',
    materials: PLANT_MATERIALS,
    // the downloaded models and textures (examples/projects/water-treatment/ASSETS.md says where each came from)
    assets: [
      { id: 'valves', mime: 'model/gltf-binary', file: 'assets/9d3d04d413dff0b48884664c5dfa13cca0f3a2870a44876b5d5ca546bf2c3e2a.glb' },
      { id: 'lcp', mime: 'model/gltf-binary', file: 'assets/cc63390afe8319bc0591a67f23b0ee5aae20e9e404163458500031fe06411818.glb' },
      { id: 'texStainless', mime: 'image/webp', file: 'assets/bc54b4db0869ee6de35e2b0f1bb7fbdc5f326d0eabee713d106325b3f2dc4d4f.webp' },
      { id: 'texConcrete', mime: 'image/webp', file: 'assets/831e3ac59665567e144e9669f8922e3acb41198f83797d83d7a40c0ca22cab1b.webp' },
    ],
  },
  lamps: ['P101Run', 'P202Run', 'P302Run'],
  joints: ['t101Level', 't301Level', 't302Level', 'P101Impeller', 'P202Impeller', 'P302Impeller'],
  params: {
    rawInflowLpm: { type: 'number', default: WTP.RAW_INFLOW_LPM, min: 0, max: 400, step: 1, unit: 'l/min', label: 'Raw inflow', group: 'Process', desc: 'Mean raw water flow into T-101 while XV-101 is open. It swings slowly over the day.' },
    demandLpm: { type: 'number', default: WTP.DEMAND_LPM, min: 0, max: 300, step: 1, unit: 'l/min', label: 'Demand', group: 'Process', desc: 'Mean treated water drawn from T-301. It swings slowly over the day.' },
    rawTurbidityNtu: { type: 'number', default: WTP.RAW_TURBIDITY_NTU, min: 0, max: 500, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Turbidity of the raw water. SIM_RAW_TURBIDITY above 0 overrides it.' },
    dayLengthS: { type: 'number', default: WTP.DAY_S, min: 60, max: 172800, step: 60, unit: 's', label: 'Day length', group: 'Process', desc: 'The period of the daily swing in inflow, demand and water temperature.' },
    t101StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-101 start level (%)', group: 'Start state', desc: 'T-101 level when the run starts.' },
    t301StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-301 start level (%)', group: 'Start state', desc: 'T-301 level when the run starts.' },
    t302StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, label: 'T-302 start level (%)', group: 'Start state', desc: 'Hypochlorite tank level when the run starts.' },
    chlorineStart: { type: 'number', default: 1.0, min: 0, max: 5, step: 0.05, label: 'Start chlorine (mg/L)', group: 'Start state', desc: 'Free chlorine in T-301 when the run starts.' },
    clogStart: { type: 'number', default: 0.1, min: 0, max: 1.5, step: 0.01, label: 'Start filter clogging', group: 'Start state', desc: 'F-201 clogging when the run starts: 0 is a clean bed, about 0.6 reaches the 0.6 bar backwash point.' },
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'Change it to get another noise stream with the same process.' },
    ...tagParams(),
  },
  rig() {
    return plantRig()
  },
  geometry(g) {
    return plantGeometry(g)
  },
  step(ctx) {
    const p = ctx.params
    const rng = () => ctx.rng()
    if (!plant) {
      plant = createPlantState({ t101Pct: p.t101StartPct, t301Pct: p.t301StartPct, t302Pct: p.t302StartPct, chlorine: p.chlorineStart, clog: p.clogStart }, rng)
    }
    const bool = (name) => (name ? ctx.readTag(name) : false)
    const num = (name) => (name ? ctx.readNumber(name) : 0)
    const cmd = {
      xv101: bool(p.XV101_OPEN),
      p101Run: bool(p.P101_RUN),
      p101SpeedPct: num(p.P101_SPEED_SP),
      xv201: bool(p.XV201_OPEN),
      p202Run: bool(p.P202_RUN),
      p302Run: bool(p.P302_RUN),
      p302SpeedPct: num(p.P302_SPEED_SP),
    }
    const sim = {
      bearing: wtpClamp(ctx.readNumber(SIM_TAGS.bearing), 0, 1),
      imbalance: wtpClamp(ctx.readNumber(SIM_TAGS.imbalance), 0, 1),
      fouling: wtpClamp(ctx.readNumber(SIM_TAGS.fouling), 0, 1),
      p302Wear: wtpClamp(ctx.readNumber(SIM_TAGS.p302Wear), 0, 1),
      rawTurbidity: ctx.readNumber(SIM_TAGS.rawTurbidity) > 0 ? ctx.readNumber(SIM_TAGS.rawTurbidity) : p.rawTurbidityNtu,
    }
    const out = stepPlant(plant, cmd, sim, { rawInflowLpm: p.rawInflowLpm, demandLpm: p.demandLpm, dayS: p.dayLengthS }, ctx.dt, rng)
    const tx = transmitterValues(plant, rng)

    // what the transmitters report, each with a good quality bit; faults act on these after the part
    for (const [tag] of TRANSMITTERS) {
      const name = p[tag]
      if (name) ctx.writeNumber(name, tx[tag])
      const q = p[`${tag}_Q`]
      if (q) ctx.writeTag(q, true)
    }
    if (p.P101_RUNNING) ctx.writeTag(p.P101_RUNNING, out.p101Running)
    if (p.ZSO101) ctx.writeTag(p.ZSO101, out.xv101Open)

    // the visuals follow the true state
    ctx.joints.t101Level = out.level101M
    ctx.joints.t301Level = out.level301M
    ctx.joints.t302Level = (out.level302Pct / 100) * T302_H
    const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a)
    ctx.joints.P101Impeller = wrap(plant.p101Angle)
    ctx.joints.P202Impeller = wrap(plant.p202Angle)
    ctx.joints.P302Impeller = wrap(plant.p302Angle)
    ctx.lamps.P101Run = out.p101Running
    ctx.lamps.P202Run = plant.p202Speed > 0
    ctx.lamps.P302Run = cmd.p302Run && cmd.p302SpeedPct > 0
  },
})
