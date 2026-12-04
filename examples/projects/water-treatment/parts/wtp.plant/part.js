// WTP-B water treatment plant: the one part that owns the plant's coupled physics and all of its visuals
// (docs/wtp/contract.md). It reads the PLC's command tags and the SIM_ degradation tags, steps the physics in
// ../_shared/wtpPhysics.js, and writes what each transmitter reports. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.plant` writes
// manifest.json and behavior.js beside it.
//
// Layout, part-local metres, +X downstream: T-101 raw tank, P-101 intake pump, F-201 sand filter with P-202 (the
// backwash pump) in front of it, T-301 treated tank, and the dosing skid (T-302 and P-302) behind T-301. Each tank's
// water is a column on a prismatic joint whose top is the true level; each pump's impeller turns on a revolute
// joint at its true speed.

import { START_SIGMA, WTP, createPlantState, seededRng, stepPlant, transmitterValues, wtpClamp } from '../_shared/wtpPhysics.js'

// rig colours, linear r,g,b
const STEEL = [0.55, 0.57, 0.6]
const SHELL = [0.75, 0.82, 0.88]
const RAW_WATER = [0.18, 0.16, 0.08]
const CLEAN_WATER = [0.05, 0.25, 0.6]
const HYPO = [0.45, 0.55, 0.08]
const PUMP_BLUE = [0.04, 0.12, 0.45]
const MOTOR_GREY = [0.2, 0.22, 0.25]
const CONCRETE = [0.42, 0.42, 0.4]
const PIPE = [0.3, 0.33, 0.36]
const SAND = [0.55, 0.45, 0.28]
const GREEN = [0.1, 1, 0.2]
const LABEL_INK = [0.03, 0.03, 0.05]

const PLINTH_H = 0.3
// tank radii follow the areas in WTP, so the drawn water stands where the physics has it
const T101_R = Math.sqrt(WTP.T101_AREA_M2 / Math.PI)
const T301_R = Math.sqrt(WTP.T301_AREA_M2 / Math.PI)
const T302_R = 0.3
const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)
const T101_X = -4.2
const P101_X = -2.5
const F201_X = -0.8
const T301_X = 1.6
const SKID_Z = -1.7
const PIPE_Y = 0.45
const r8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))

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

/**
 * A tank: a plinth, a see-through shell, and the water as a telescoping stack of short columns.
 * In: the tank's name, x, z, radius, height, the water colour, the plinth height. Out: { links, joints }. The leader
 * joint `<name>Level` is the water depth in metres; the others follow it, each held to its own limit, so the stack
 * always fills from the plinth top to the surface and nothing hangs below the plinth. Each column is no taller than
 * the plinth, so at an empty tank the stack hides inside it. Used for T-101, T-301 and T-302.
 */
function tank(name, x, z, radius, height, water, plinth) {
  const base = plinth ?? PLINTH_H
  const count = Math.ceil(height / base)
  const seg = r8(height / count)
  const links = [
    { name: `${name}Plinth`, shape: { kind: 'cylinder', radius: r8(radius + 0.08), height: base }, offset: [x, r8(base / 2), z], color: CONCRETE },
    { name: `${name}Shell`, shape: { kind: 'cylinder', radius: r8(radius + 0.02), height }, offset: [x, r8(base + height / 2), z], color: SHELL, opacity: 0.28, collision: 'none', metalness: 0.2, roughness: 0.2 },
    { name: `${name}Rim`, shape: { kind: 'cylinder', radius: r8(radius + 0.05), height: 0.04 }, offset: [x, r8(base + height), z], color: STEEL, metalness: 0.6, roughness: 0.4 },
  ]
  const joints = []
  for (let i = 1; i <= count; i++) {
    links.push({ name: `${name}Water${i}`, shape: { kind: 'frame' }, offset: [x, base, z] })
    links.push({ name: `${name}Column${i}`, parent: `${name}Water${i}`, shape: { kind: 'cylinder', radius: r8(radius - 0.01), height: seg }, offset: [0, r8(-seg / 2), 0], color: water, collision: 'none', roughness: 0.15 })
    const leader = i === count
    joints.push({
      name: leader ? `${name}Level` : `${name}Level${i}`,
      link: `${name}Water${i}`,
      type: 'prismatic',
      axis: [0, 1, 0],
      min: 0,
      max: leader ? height : r8(i * seg),
      cosmetic: true,
      ...(leader ? {} : { mimic: { joint: `${name}Level` } }),
    })
  }
  return { links, joints }
}

/**
 * A centrifugal pump on a skid: motor, volute, an open impeller with four blades on a revolute joint, and a run lamp.
 * In: the pump's name, x, z and size (1 for P-101); the impeller faces +Z. Out: { links, joint }, the joint
 * `<name>Impeller` in radians. Used for P-101 and P-202, and smaller for P-302.
 */
function pump(name, x, z, size) {
  const k = size
  const links = [
    { name: `${name}Skid`, shape: { kind: 'box', size: [r8(0.9 * k), 0.08, r8(0.5 * k)] }, offset: [x, 0.04, z], color: STEEL, metalness: 0.5 },
    { name: `${name}Motor`, shape: { kind: 'cylinder', radius: r8(0.13 * k), height: r8(0.42 * k) }, offset: [r8(x - 0.18 * k), r8(0.08 + 0.17 * k), z], rotation: [0, 0, r8(Math.PI / 2)], color: MOTOR_GREY, metalness: 0.4 },
    { name: `${name}Volute`, shape: { kind: 'cylinder', radius: r8(0.17 * k), height: r8(0.12 * k) }, offset: [r8(x + 0.18 * k), r8(0.08 + 0.17 * k), z], rotation: [r8(Math.PI / 2), 0, 0], color: PUMP_BLUE, metalness: 0.3 },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: [r8(x + 0.18 * k), r8(0.08 + 0.17 * k), r8(z + 0.07 * k)] },
    { name: `${name}Lamp`, shape: { kind: 'box', size: [0.05, 0.05, 0.05] }, offset: [r8(x - 0.18 * k), r8(0.08 + 0.32 * k), z], lamps: [{ emissive: GREEN, name: `${name}Run` }] },
  ]
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    links.push({
      name: `${name}Blade${i}`,
      parent: `${name}Hub`,
      shape: { kind: 'box', size: [r8(0.13 * k), r8(0.03 * k), r8(0.02 * k)] },
      offset: [r8(0.065 * k * Math.cos(a)), r8(0.065 * k * Math.sin(a)), 0],
      rotation: [0, 0, r8(a)],
      color: [0.9, 0.55, 0.1],
      collision: 'none',
    })
  }
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: [0, 0, 1], min: -Math.PI, max: Math.PI, cosmetic: true } }
}

/**
 * A straight pipe run between two points that share two coordinates.
 * In: the link name, the start and end [x, y, z], the radius. Out: one cylinder link along that run.
 * Used for the plant's piping.
 */
function pipe(name, a, b, radius) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(d[0], d[1], d[2])
  const mid = [r8((a[0] + b[0]) / 2), r8((a[1] + b[1]) / 2), r8((a[2] + b[2]) / 2)]
  // a cylinder runs along local +Y: turn it onto X or Z
  const rotation = Math.abs(d[0]) > 1e-9 ? [0, 0, r8(Math.PI / 2)] : Math.abs(d[2]) > 1e-9 ? [r8(Math.PI / 2), 0, 0] : [0, 0, 0]
  return { name, shape: { kind: 'cylinder', radius: radius ?? 0.04, height: r8(len) }, offset: mid, rotation, color: PIPE, metalness: 0.5, roughness: 0.45, collision: 'none' }
}

/**
 * A caption facing the front (+Z).
 * In: the link name, the text, where. Out: a label link. Used to name each item of equipment.
 */
function label(name, text, at) {
  return { name, shape: { kind: 'label', text, size: [0.5, 0.14], color: LABEL_INK }, offset: at }
}

// the plant's state: one per placed part, made on the first tick from the start params. Its two random streams come
// from the seed param alone (ctx.rng is seeded from every param, so a profile change would reseed the physics).
let plant = null
let physicsRng = null
let instrumentRng = null

definePart({
  manifest: {
    id: 'wtp.plant',
    name: 'WTP-B Water Treatment Plant',
    category: 'Equipment',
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
    ...tagParams(),
  },
  rig() {
    const t101 = tank('t101', T101_X, 0, T101_R, WTP.T101_HEIGHT_M, RAW_WATER)
    const t301 = tank('t301', T301_X, 0, T301_R, WTP.T301_HEIGHT_M, CLEAN_WATER)
    const t302 = tank('t302', T301_X, SKID_Z, T302_R, T302_H, HYPO, 0.12)
    const p101 = pump('P101', P101_X, 0, 1)
    const p202 = pump('P202', F201_X, 1.3, 0.8)
    const p302 = pump('P302', r8(T301_X + 0.75), SKID_Z, 0.5)
    const f201 = [
      { name: 'f201Plinth', shape: { kind: 'cylinder', radius: 0.55, height: PLINTH_H }, offset: [F201_X, r8(PLINTH_H / 2), 0], color: CONCRETE },
      { name: 'f201Vessel', shape: { kind: 'cylinder', radius: 0.45, height: 1.8 }, offset: [F201_X, r8(PLINTH_H + 0.9), 0], color: [0.6, 0.62, 0.66], metalness: 0.5, roughness: 0.35 },
      { name: 'f201Dome', shape: { kind: 'cylinder', radius: 0.3, height: 0.2 }, offset: [F201_X, r8(PLINTH_H + 1.9), 0], color: [0.6, 0.62, 0.66], metalness: 0.5 },
      { name: 'f201Window', shape: { kind: 'box', size: [0.3, 0.6, 0.02] }, offset: [F201_X, r8(PLINTH_H + 0.6), 0.45], color: SAND, collision: 'none' },
      { name: 'xv201', shape: { kind: 'cylinder', radius: 0.08, height: 0.12 }, offset: [r8(F201_X + 0.75), PIPE_Y, 0], color: [0.75, 0.1, 0.08] },
      { name: 'xv101', shape: { kind: 'cylinder', radius: 0.08, height: 0.12 }, offset: [r8(T101_X - 0.9), 1.9, 0], color: [0.75, 0.1, 0.08] },
    ]
    const skid = [{ name: 'skidBase', shape: { kind: 'box', size: [1.8, 0.1, 1.0] }, offset: [r8(T301_X + 0.35), 0.05, SKID_Z], color: STEEL, metalness: 0.5 }]
    const pipes = [
      pipe('pipeRawIn', [T101_X - 1.4, 1.9, 0], [T101_X - T101_R, 1.9, 0]),
      pipe('pipeSuction', [T101_X + T101_R, PIPE_Y, 0], [P101_X + 0.18, PIPE_Y, 0]),
      pipe('pipeSuctionDrop', [P101_X + 0.18, PIPE_Y, 0], [P101_X + 0.18, 0.25, 0]),
      pipe('pipeDischarge', [P101_X + 0.3, 0.25, 0.02], [F201_X - 0.45, 0.25, 0.02]),
      pipe('pipeFilterOut', [F201_X + 0.45, PIPE_Y, 0], [T301_X - T301_R, PIPE_Y, 0]),
      pipe('pipeBackwash', [F201_X + 0.14, 0.22, 1.3], [F201_X + 0.14, 0.22, 0.45], 0.035),
      pipe('pipeDemand', [T301_X + T301_R, PIPE_Y, 0], [T301_X + T301_R + 1.0, PIPE_Y, 0]),
      pipe('pipeDose', [T301_X + 0.84, 0.3, SKID_Z + 0.2], [T301_X + 0.84, 0.3, -T301_R], 0.015),
    ]
    const labels = [
      label('lblT101', 'T-101', [T101_X, 2.65, r8(T101_R + 0.05)]),
      label('lblP101', 'P-101', [P101_X, 0.75, 0.35]),
      label('lblF201', 'F-201', [F201_X, 2.45, 0.5]),
      label('lblP202', 'P-202', [F201_X, 0.6, 1.6]),
      label('lblT301', 'T-301', [T301_X, 2.65, r8(T301_R + 0.05)]),
      label('lblSkid', 'T-302 / P-302', [r8(T301_X + 0.35), 1.15, r8(SKID_Z + 0.5)]),
    ]
    return {
      links: [...t101.links, ...t301.links, ...t302.links, ...p101.links, ...p202.links, ...p302.links, ...f201, ...skid, ...pipes, ...labels],
      joints: [...t101.joints, ...t301.joints, ...t302.joints, p101.joint, p202.joint, p302.joint],
      bounds: { length: 8.9, width: 3.7, top: 2.75, centerX: -1.155, centerZ: -0.35 },
    }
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
  },
})
