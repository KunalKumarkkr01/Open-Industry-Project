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

import { START_SIGMA, WTP, createPlantState, seededRng, stepPlant, transmitterValues, wtpClamp } from '../_shared/wtpPhysics.js'
// T302_H: the hypochlorite tank's height, which the step turns LT302's level into a water depth with
import { INSTRUMENT_SITE, PLANT_MATERIALS, T302_H, plantGeometry, plantRig } from '../_shared/wtpVisuals.js'
// the instruments' needles, indicators, LEDs and live tag bubbles (../_shared/wtpInstruments.js)
import { INSTRUMENT_ASSETS, INSTRUMENT_JOINTS, INSTRUMENT_LAMPS, INSTRUMENT_MATERIALS, INSTRUMENT_PARAMS, createInstrumentDriver } from '../_shared/wtpInstruments.js'

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.
const TRANSMITTERS = [
  ['LT101', '%', 'T-101 level'],
  ['FT101', 'l/min', 'P-101 discharge flow'],
  ['PT101', 'bar', 'P-101 discharge pressure'],
  ['TT101', '°C', 'Water temperature'],
  ['P101_VIB', 'g', 'P-101 acceleration RMS'],
  ['P101_VIB_VEL', 'mm/s', 'P-101 velocity RMS (ISO 10816)'],
  ['P101_CUR', 'A', 'P-101 motor-side RMS current (from the VFD)'],
  ['P101_VOLT', 'V', 'P-101 motor-side RMS voltage (from the VFD, V/f)'],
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
  ['ZSC201', 'XV-201 closed limit switch'],
  ['ZSC202', 'XV-202 (filter-to-waste) closed limit switch'],
  ['LSHH101', 'T-101 high-high level switch, independent of LT101 (trips at 95 %)'],
  ['LSHH301', 'T-301 high-high level switch, independent of LT301 (trips at 95 %)'],
]
// Truth-only diagnostics for dataset labels and tests. The PLC must never read them (contract, "The one rule").
const TRUTHS = [
  ['TRUTH_T101_OVERFLOW', 'l/min', 'T-101 overflow over its weir'],
  ['TRUTH_T301_OVERFLOW', 'l/min', 'T-301 overflow over its weir'],
  ['TRUTH_FT101', 'l/min', 'P-101 true flow'],
  ['TRUTH_CAVITATION', '0-1', 'P-101 cavitation intensity'],
  ['TRUTH_AIR_ENTRAINMENT', '0-1', 'P-101 air entrainment fraction'],
  ['TRUTH_F201_TO_WASTE', 'l/min', 'Filtered water sent to drain through XV-202'],
]
const COMMANDS = [
  ['XV101_OPEN', 'BOOL', 'Inlet valve open'],
  ['P101_RUN', 'BOOL', 'Intake pump run'],
  ['P101_SPEED_SP', 'REAL', 'Intake pump VFD speed setpoint, %'],
  ['XV201_OPEN', 'BOOL', 'Filter outlet valve open (closed during backwash)'],
  ['XV202_OPEN', 'BOOL', 'Filter-to-waste valve open (only during ripening, with XV-201 shut)'],
  ['P202_RUN', 'BOOL', 'Backwash pump run'],
  ['P302_RUN', 'BOOL', 'Dosing pump run'],
  ['P302_SPEED_SP', 'REAL', 'Dosing pump stroke-rate setpoint, %'],
]
// Equipment degradation, written by a test's equipment faults toward the parts. They are fixed names, never PLC
// variables, so they are not tag params; a missing one reads 0.
const SIM_TAGS = {
  bearing: 'SIM_P101_BEARING',
  imbalance: 'SIM_P101_IMBALANCE',
  strainer: 'SIM_P101_STRAINER',
  fouling: 'SIM_F201_FOULING',
  p302Wear: 'SIM_P302_WEAR',
  rawTurbidity: 'SIM_RAW_TURBIDITY',
  waterTemp: 'SIM_WATER_TEMP',
}

/**
 * The part's tag params, one per contract tag, each defaulting to the contract's name.
 * In: nothing. Out: the params object entries for the transmitters, their quality tags, feedbacks, truth tags and
 * commands.
 * Used once, to build `params` below.
 */
function tagParams() {
  const out = {}
  for (const [tag, unit, what] of TRANSMITTERS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Comms', desc: `${what} (${unit}).` }
    out[`${tag}_Q`] = { type: 'tag', dir: 'out', stType: 'BOOL', default: `${tag}_Q`, label: `${tag}_Q`, group: 'Comms/Quality', desc: `${tag} quality: true while the transmitter's signal is good.` }
  }
  for (const [tag, what] of FEEDBACKS) out[tag] = { type: 'tag', dir: 'out', stType: 'BOOL', default: tag, label: tag, group: 'Comms', desc: `${what}.` }
  for (const [tag, unit, what] of TRUTHS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Truth', desc: `${what} (${unit}). For dataset labels and tests only; the PLC never reads it.` }
  }
  for (const [tag, type, what] of COMMANDS) {
    out[tag] = { type: 'tag', dir: 'in', stType: type, default: tag, label: tag, group: 'Comms', desc: `${what}.`, ...(type === 'REAL' ? { unit: '%' } : {}) }
  }
  return out
}

// the plant's state: one per placed part, made on the first tick from the start params. Its two random streams come
// from the seed param alone (ctx.rng is seeded from every param, so a profile change would reseed the physics).
let plant = null
let physicsRng = null
let instrumentRng = null
let instruments = null

definePart({
  manifest: {
    id: 'wtp.plant',
    name: 'WTP-B Water Treatment Plant',
    category: 'Equipment',
    materials: [...PLANT_MATERIALS, ...INSTRUMENT_MATERIALS],
    // the downloaded models and textures (examples/projects/water-treatment/ASSETS.md says where each came from)
    assets: [
      { id: 'pumpSet', mime: 'model/gltf-binary', file: 'assets/0c68faa89faf455da614c763f68dbe2d615ff47dfbe09315253cc876064f3424.glb' },
      { id: 'meteringPump', mime: 'model/gltf-binary', file: 'assets/421c00f6947e30c428088fc36116f56f04fbe8ebd40e8259fccd6149339ad35b.glb' },
      { id: 'tankT101', mime: 'model/gltf-binary', file: 'assets/c732937edccbd3d49d9d8a728494130893961b4565c4981aadcff4ea988f249f.glb' },
      { id: 'tankT302', mime: 'model/gltf-binary', file: 'assets/921c694e063cb0cf8f2bd438787609ba16296b74b6fd73b24c69ea0568aa6586.glb' },
      { id: 'gateValve', mime: 'model/gltf-binary', file: 'assets/69cc1703b3c6f390a9de01421c0a9538fd4622ff8c69c0a270377b7e490e8c3b.glb' },
      { id: 'gauge', mime: 'model/gltf-binary', file: 'assets/f3cfcfeec6bf0ac34c693ac4f8c7d823b8d02e0442765e3d9296eb93e16d25d5.glb' },
      { id: 'lcp', mime: 'model/gltf-binary', file: 'assets/ce7942051428fdfd089537293cc4fdfbb9e3af15afec299f0d6fcd48ad1eb7fe.glb' },
      { id: 'texStainless', mime: 'image/webp', file: 'assets/bc54b4db0869ee6de35e2b0f1bb7fbdc5f326d0eabee713d106325b3f2dc4d4f.webp' },
      { id: 'texConcrete', mime: 'image/webp', file: 'assets/831e3ac59665567e144e9669f8922e3acb41198f83797d83d7a40c0ca22cab1b.webp' },
      // the pipework's worn-paint albedo, generated for this project (wtpPiping.js, ASSETS.md)
      { id: 'texPaintWear', mime: 'image/webp', file: 'assets/81d4cc199d3fc254bb55dec4845b9bc05b35572b42cf243354b6655fd2377aab.webp' },
      ...INSTRUMENT_ASSETS,
    ],
  },
  lamps: ['P101Run', 'P202Run', 'P302Run', ...INSTRUMENT_LAMPS],
  joints: ['t101Level', 't301Level', 't302Level', 'P101Impeller', 'P202Impeller', 'P302Impeller', ...INSTRUMENT_JOINTS],
  params: {
    rawInflowLpm: { type: 'number', default: WTP.RAW_INFLOW_LPM, min: 0, max: 400, step: 1, unit: 'l/min', label: 'Raw inflow', group: 'Process', desc: 'Mean raw water flow into T-101 while XV-101 is open. It swings slowly over the day.' },
    demandLpm: { type: 'number', default: WTP.DEMAND_LPM, min: 0, max: 300, step: 1, unit: 'l/min', label: 'Demand', group: 'Process', desc: 'Mean treated water drawn from T-301. It swings slowly over the day.' },
    rawTurbidityNtu: { type: 'number', default: WTP.RAW_TURBIDITY_NTU, min: 0, max: 500, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Turbidity of the raw water. SIM_RAW_TURBIDITY above 0 overrides it.' },
    dayLengthS: { type: 'number', default: WTP.DAY_S, min: 60, max: 172800, step: 60, unit: 's', label: 'Day length', group: 'Process', desc: 'The period of the daily swing in inflow, demand and water temperature.' },
    t101StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-101 start level (%)', group: 'Start state', desc: 'T-101 level when the run starts.' },
    t301StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-301 start level (%)', group: 'Start state', desc: 'T-301 level when the run starts.' },
    t302StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, label: 'T-302 start level (%)', group: 'Start state', desc: 'Hypochlorite tank level when the run starts.' },
    chlorineStart: { type: 'number', default: 1.0, min: 0, max: 5, step: 0.05, label: 'Start chlorine (mg/L)', group: 'Start state', desc: 'Free chlorine in T-301 when the run starts.' },
    depositStart: { type: 'number', default: START_SIGMA, min: 0, max: 6000, step: 50, unit: 'g/m²', label: 'Start filter deposit', group: 'Start state', desc: 'Solids held in F-201 when the run starts. 0 is a clean bed; about 2850 g/m² reaches the 0.6 bar backwash point at 125 l/min, about 33 h of 5 NTU water.' },
    backwashRateMh: { type: 'number', default: WTP.BACKWASH_RATE_M_H, min: 20, max: 60, step: 1, unit: 'm/h', label: 'Backwash rate', group: 'Process', desc: 'P-202 backwash rate over the filter area. 40 m/h lifts 0.55 mm sand by 20-30 %.' },
    alkalinityMg: { type: 'number', default: WTP.ALKALINITY_MG, min: 5, max: 400, step: 5, unit: 'mg/L CaCO3', label: 'Alkalinity', group: 'Process', desc: 'Raw water alkalinity. It buffers the pH rise the hypochlorite causes.' },
    instrumentProfile: {
      type: 'enum',
      default: 'industrial',
      options: [{ value: 'industrial', label: 'Industrial (datasheet transmitters)' }, { value: 'skab', label: 'SKAB channel artefacts' }],
      label: 'Instrument profile',
      group: 'Process',
      desc: 'How the transmitters report the same physics. skab adds the SKAB rig\'s PT101 zero error and steps and its noisy current and voltage, for the SKAB comparison only.',
    },
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'Picks the run: its healthy vibration baseline, its instruments\' calibration errors and its noise. The process is the same for every seed.' },
    ...INSTRUMENT_PARAMS,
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
    if (!plant) {
      physicsRng = seededRng(p.seed * 2 + 1)
      instrumentRng = seededRng(p.seed * 2 + 2)
      plant = createPlantState({ t101Pct: p.t101StartPct, t301Pct: p.t301StartPct, t302Pct: p.t302StartPct, chlorine: p.chlorineStart, sigma: p.depositStart, alkalinity: p.alkalinityMg }, physicsRng)
    }
    const bool = (name) => (name ? ctx.readTag(name) : false)
    const num = (name) => (name ? ctx.readNumber(name) : 0)
    const cmd = {
      xv101: bool(p.XV101_OPEN),
      p101Run: bool(p.P101_RUN),
      p101SpeedPct: num(p.P101_SPEED_SP),
      xv201: bool(p.XV201_OPEN),
      xv202: bool(p.XV202_OPEN),
      p202Run: bool(p.P202_RUN),
      p302Run: bool(p.P302_RUN),
      p302SpeedPct: num(p.P302_SPEED_SP),
    }
    const sim = {
      bearing: wtpClamp(ctx.readNumber(SIM_TAGS.bearing), 0, 1),
      imbalance: wtpClamp(ctx.readNumber(SIM_TAGS.imbalance), 0, 1),
      strainer: wtpClamp(ctx.readNumber(SIM_TAGS.strainer), 0, 1),
      fouling: wtpClamp(ctx.readNumber(SIM_TAGS.fouling), 0, 1),
      p302Wear: wtpClamp(ctx.readNumber(SIM_TAGS.p302Wear), 0, 1),
      rawTurbidity: ctx.readNumber(SIM_TAGS.rawTurbidity) > 0 ? ctx.readNumber(SIM_TAGS.rawTurbidity) : p.rawTurbidityNtu,
      // 0 (the tag absent) means no override; water at 0 °C is outside this plant's range anyway
      waterTemp: ctx.readNumber(SIM_TAGS.waterTemp),
    }
    const env = { rawInflowLpm: p.rawInflowLpm, demandLpm: p.demandLpm, dayS: p.dayLengthS, backwashRateMh: p.backwashRateMh }
    const out = stepPlant(plant, cmd, sim, env, ctx.dt, physicsRng)
    const tx = transmitterValues(plant, instrumentRng, p.instrumentProfile, ctx.dt)

    // what the transmitters report, each with a good quality bit; faults act on these after the part
    for (const [tag] of TRANSMITTERS) {
      const name = p[tag]
      if (name) ctx.writeNumber(name, tx[tag])
      const q = p[`${tag}_Q`]
      if (q) ctx.writeTag(q, true)
    }
    if (p.P101_RUNNING) ctx.writeTag(p.P101_RUNNING, out.p101Running)
    if (p.ZSO101) ctx.writeTag(p.ZSO101, out.xv101Open)
    if (p.ZSC201) ctx.writeTag(p.ZSC201, out.xv201Closed)
    if (p.ZSC202) ctx.writeTag(p.ZSC202, out.xv202Closed)
    if (p.LSHH101) ctx.writeTag(p.LSHH101, out.lshh101)
    if (p.LSHH301) ctx.writeTag(p.LSHH301, out.lshh301)
    const truth = {
      TRUTH_T101_OVERFLOW: out.overflow101,
      TRUTH_T301_OVERFLOW: out.overflow301,
      TRUTH_FT101: out.flow,
      TRUTH_CAVITATION: out.cavitation,
      TRUTH_AIR_ENTRAINMENT: out.air,
      TRUTH_F201_TO_WASTE: out.toWaste,
    }
    for (const [tag] of TRUTHS) if (p[tag]) ctx.writeNumber(p[tag], truth[tag])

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
    // the gauges, valve indicators and switch LEDs follow the plant; the tag bubbles show what the PLC reads of the
    // transmitters and switches (a test's signal fault or a held force included), display only
    instruments ??= createInstrumentDriver(INSTRUMENT_SITE)
    instruments.drive(ctx, tx, out, plant, (tag) => (p[tag] ? ctx.readPlcInput(p[tag]) : undefined))
  },
})
