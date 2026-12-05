// WTP-B plant instruments: every sensor the PLC reads, every local gauge, their tag plates, their floating P&ID tag
// bubbles with live values, and the I/O list that says where each one is wired (docs/wtp/plant-layout.md, "I/O map").
//
// The layout (where the pipes, vessels and pumps are) belongs to ./wtpVisuals.js, which hands it over as a `site`
// object (INSTRUMENT_SITE). This module draws at real size, from the makers' usual dimensions:
//   - PT-101 and DPT-201: dual-compartment housings on coplanar sensor modules, on two- and three-valve manifolds,
//     with root valves and 12 mm impulse tubing; DPT-201 on a 2" pipe stand.
//   - FT-101: a DN50 electromagnetic flow tube (200 mm lay length, PN16 flanges) with its converter on a neck.
//   - LT-101 and LT-301: flanged DN80 radar transmitters on roof nozzles; LT-302 an ultrasonic sensor on T-302's lid.
//   - TT-101: a thermowell with an extension and a DIN form B head (the transmitter sits in the head).
//   - VT-101: an accelerometer stud on P-101's bearing housing, its cable run to a junction box on the station post.
//   - AIT-201, AIT-301, AIT-302: analysers on stainless panels with sun roofs, sample lines in and drains out.
//   - LSHH-101 and LSHH-301: vibrating-fork level switches, LSHH-301 on an extension through T-301's roof.
//   - ZSO-101, ZSC-201, ZSC-202: valve position switch boxes on the actuators, their indicator drums turning with
//     the valve (red face shut, green face open).
//   - PI-101, PI-202, PI-201, PI-203: the downloaded 100 mm gauges (../../ASSETS.md) with the plant's own bar faces
//     and their needles on revolute joints.
//
// Live values. A label link with `textFrom` shows what the step publishes with ctx.display, so each bubble reads its
// transmitter's value as the PLC reads it (ctx.readPlcInput): the `tx` value the part writes (calibration error,
// noise and NE 43 saturation included), with anything between the part and the PLC on top - a project test's signal
// fault (sensorStuck, sensorDrift, sensorNoise, sensorDisconnect) or a force held in the editor. Never a TRUTH_ value.
// While no controller is scanning the bubbles show `tx` itself. A tag whose `<TAG>_Q` quality bit the PLC reads as
// false (a disconnect) shows BAD after its value, and its bubble's rim lights red. The gauges are local and unwired: they show the process pressure itself.
//
// Gauge pressures. The physics gives P-101's discharge pressure (bar g at the pump's eye), the flow, F-201's
// differential pressure and the backwash flow, but no pressure at F-201 or P-202. gaugePressures derives them,
// read-only, with the hydrostatic head between elevations (rho g, WTP.BAR_PER_M) and a share of the pipework loss:
//   filtering:  P(F-201 inlet nozzle)  = discharge - (z_in - z_eye) rho g - K_UP Q^2
//               P(F-201 outlet nozzle) = P(inlet) + (z_in - z_out) rho g - filterDp
//   backwash:   P(F-201 top)    = K_WASTE Qbw^2   (the waste line falls freely to the tundish)
//               P(F-201 bottom) = P(top) + (z_top - z_bottom) rho g + |filterDp|
//               P(P-202)        = P(bottom) + (z_bottom - z_gauge) rho g + K_BW_SUPPLY Qbw^2
//   P-202 stopped: T-301's static head through the pump's flooded casing.
// Each gauge then reads that pressure less the head between the tapping and its own dial. A gauge cannot read below
// its zero stop, so a value under 0 reads 0.

import { WTP } from './wtpPhysics.js'

// (the part's modules are joined into one scope, so these helpers take names wtpVisuals.js does not use)
const HALF_TURN = Math.PI
const fix8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const fix8v = (p) => p.map(fix8)

// ---- the gauges --------------------------------------------------------------------------------------------------

// The downloaded gauge (ASSETS.md): its needle pivot, from its `Needle_3` node, and the plane the needle sweeps, just
// in front of the dial (z 0.024) and behind the glass (z 0.0275). Its own needle node is hidden.
const NEEDLE_PIVOT = [-0.00076, 0.08104, 0.025]
const GAUGE_NEEDLE_NODE = 'Object_12'
// The faces scripts/wtp/build-gauge-dials.mjs draws: span (bar) and where the red band starts. 270 degrees of sweep,
// mid-scale straight up. Keep in step with FACES in that script.
export const GAUGE_FACES = {
  dial4bar: { max: 4, red: 2.0 },
  dial16bar: { max: 1.6, red: 1.0 },
}
const SWEEP = 1.5 * HALF_TURN
// Pipework loss shares (bar per (l/min)^2) for the derived gauge pressures (header): about half of the DN40 discharge
// run's loss lies between P-101 and F-201 (HV-102, FT-101, four elbows); the DN65 waste line falls freely, 0.02 bar at
// 424 l/min; the DN65 backwash supply (HV-202, four elbows, 6 m) about 0.08 bar at 424 l/min.
const K_UP = 0.5 * WTP.K_DOWN
const K_WASTE = 1.1e-7
const K_BW_SUPPLY = 4.5e-7

/**
 * The needle's joint angle for a reading on a dial face.
 * In: the pressure (bar), the face's span (bar). Out: radians about the dial's +Z, 0 at mid-scale, clockwise
 * negative; a reading below 0 or past full scale stops at the end of the scale, as the needle's stop pins do.
 * Example: needleAngle(2, 4) is 0 (straight up); needleAngle(0, 4) is +3 pi / 4; needleAngle(9, 4) is -3 pi / 4.
 */
export function needleAngle(bar, span) {
  const f = Math.min(1, Math.max(0, (Number.isFinite(bar) ? bar : 0) / span))
  return fix8(-(f - 0.5) * SWEEP)
}

/**
 * The elevations the gauge pressures are worked out at, from the layout.
 * In: the site (INSTRUMENT_SITE). Out: { eye101, f201In, f201Out, f201Top, f201BwIn, t301Floor, pi101, pi202, pi201,
 * pi203 } in m: P-101's eye, F-201's nozzles, T-301's floor (P-202's casing is flooded from it) and each needle pivot.
 * Example: gaugeElevations(site).pi201 is the height of PI-201's needle pivot, about 2.11 m.
 */
export function gaugeElevations(site) {
  const s = site
  const dial = NEEDLE_PIVOT[1]
  return {
    eye101: s.PUMP_SHAFT,
    f201In: s.N.f201In[1],
    f201Out: s.N.f201Out[1],
    f201Top: s.N.f201BwOut[1],
    f201BwIn: s.N.f201BwIn[1],
    t301Floor: s.PLINTH_H,
    pi101: s.gauges.pi101[1] + dial,
    pi202: s.gauges.pi202[1] + dial,
    pi201: s.gauges.pi201[1] + dial,
    pi203: s.gauges.pi203[1] + dial,
  }
}

/**
 * What each local gauge reads (bar g), derived from the step's own results (module header).
 * In: the step's `out`, P-202's speed (0..1), the elevations from gaugeElevations. Out: { PI101, PI202, PI201, PI203 }.
 * Example: at the 125 l/min duty point PI101 is about 0.6 bar and PI203 reads PI201's pressure less DPT-201's dP
 * plus the 1.1 m of water between the two dials.
 */
export function gaugePressures(out, p202Speed, z) {
  const B = WTP.BAR_PER_M
  const q = out.flow
  const qbw = out.backwashFlow
  const pi101 = out.discharge - (z.pi101 - z.eye101) * B
  let inlet
  let outlet
  if (out.backwashing) {
    const top = K_WASTE * qbw * qbw
    inlet = top - (z.f201In - z.f201Top) * B
    outlet = top + (z.f201Top - z.f201Out) * B - out.filterDp
  } else {
    inlet = out.discharge - (z.f201In - z.eye101) * B - K_UP * q * q
    outlet = inlet + (z.f201In - z.f201Out) * B - out.filterDp
  }
  let pi202
  if (p202Speed > 0) {
    const bottom = outlet + (z.f201Out - z.f201BwIn) * B
    pi202 = bottom + (z.f201BwIn - z.pi202) * B + K_BW_SUPPLY * qbw * qbw
  } else pi202 = (out.level301M + z.t301Floor - z.pi202) * B
  const zero = (p) => Math.max(0, p)
  return {
    PI101: zero(pi101),
    PI202: zero(pi202),
    PI201: zero(inlet - (z.pi201 - z.f201In) * B),
    PI203: zero(outlet - (z.pi203 - z.f201Out) * B),
  }
}

// ---- the instrument list -----------------------------------------------------------------------------------------

// Tag bubble rim colours, one per measured variable (linear r,g,b), and the legend's words for them.
const KIND = {
  pressure: { color: [0.95, 0.32, 0.02], legend: 'PT · DPT · PI   pressure' },
  flow: { color: [0.02, 0.3, 0.95], legend: 'FT   flow' },
  level: { color: [0.08, 0.6, 0.1], legend: 'LT   level' },
  temperature: { color: [0.8, 0.03, 0.02], legend: 'TT   temperature' },
  vibration: { color: [0.42, 0.08, 0.72], legend: 'VT   vibration' },
  analysis: { color: [0.92, 0.7, 0.02], legend: 'AIT   analysis' },
  switch: { color: [0.42, 0.45, 0.48], legend: 'LSHH · ZSO · ZSC   switches' },
}

// The I/O list: each PLC tag, the cabinet and point it is wired to, as docs/wtp/plant-layout.md ("I/O map") gives
// them: `<signal type>-<module>.<channel>` on PLC-01's own I/O or on a remote I/O station, and P-101's current and
// voltage read from VFD-101 over PROFINET. Change both together.
export const PLC_NAME = 'PLC-01'
export const IO_LIST = {
  LT101: ['PLC-01', 'AI-4.0'],
  TT101: ['PLC-01', 'AI-4.1'],
  LSHH101: ['PLC-01', 'DI-2.0'],
  ZSO101: ['PLC-01', 'DI-2.1'],
  P101_RUNNING: ['PLC-01', 'DI-2.2'],
  XV101_OPEN: ['PLC-01', 'DO-3.0'],
  P101_RUN: ['PLC-01', 'DO-3.1'],
  P202_RUN: ['PLC-01', 'DO-3.2'],
  P101_SPEED_SP: ['PLC-01', 'AO-5.0'],
  P101_CUR: ['VFD-101', 'PN'],
  P101_VOLT: ['VFD-101', 'PN'],
  FT101: ['RIO-01', 'AI-1.0'],
  PT101: ['RIO-01', 'AI-1.1'],
  P101_VIB: ['RIO-01', 'AI-1.2'],
  P101_VIB_VEL: ['RIO-01', 'AI-1.3'],
  P101_TMOT: ['RIO-01', 'AI-1.4'],
  DPT201: ['RIO-01', 'AI-1.5'],
  AIT201: ['RIO-01', 'AI-1.6'],
  ZSC201: ['RIO-01', 'DI-2.0'],
  ZSC202: ['RIO-01', 'DI-2.1'],
  XV201_OPEN: ['RIO-01', 'DO-3.0'],
  XV202_OPEN: ['RIO-01', 'DO-3.1'],
  LT301: ['RIO-02', 'AI-1.0'],
  AIT301: ['RIO-02', 'AI-1.1'],
  AIT302: ['RIO-02', 'AI-1.2'],
  LT302: ['RIO-02', 'AI-1.3'],
  LSHH301: ['RIO-02', 'DI-2.0'],
  P302_RUN: ['RIO-02', 'DO-3.0'],
  P302_SPEED_SP: ['RIO-02', 'AO-4.0'],
}

/**
 * The second line of a tag bubble: the PLC and the I/O points the instrument's tags are wired to.
 * In: the tag names (one or more, on one cabinet). Out: text, or the local-gauge note for none.
 * Example: ioCaption(['FT101']) is 'PLC-01 · RIO-01 · AI-1.0'; ioCaption(['LT101']) is 'PLC-01 · AI-4.0';
 * ioCaption(['P101_VIB', 'P101_VIB_VEL']) ends 'AI-1.2/1.3'.
 */
export function ioCaption(tags) {
  if (tags.length === 0) return 'local gauge · not wired'
  const [cab] = IO_LIST[tags[0]]
  const points = tags.map((t, i) => (i === 0 ? IO_LIST[t][1] : IO_LIST[t][1].replace(/^[A-Z]+-/, '')))
  return cab === PLC_NAME ? `${PLC_NAME} · ${points.join('/')}` : `${PLC_NAME} · ${cab} · ${points.join('/')}`
}

// the switch states the bubbles show, by contract tag: the step result's field that holds each
const FEEDBACK_FIELDS = { LSHH101: 'lshh101', LSHH301: 'lshh301', ZSO101: 'xv101Open', ZSC201: 'xv201Closed', ZSC202: 'xv202Closed' }
// the reader for a step with no controller reading: every tag reads as not read
const NO_PLC = () => undefined
const NO_BAD = new Set()

/**
 * What the PLC reads of the part's outputs: each transmitter value and switch state replaced by the controller's own
 * reading where it has one (so a test's signal fault or a held force shows), and the tags whose quality bit it reads
 * as bad.
 * In: tx and fb as instrumentDisplays takes them; readPlc(tag), the controller's reading of a contract tag, or
 * undefined when it has none (no controller scanning). Out: { tx, fb, bad }, bad a Set of contract tags.
 * Example: plcView({ FT101: 125 }, fb, (t) => (t === 'FT101' ? 80 : t === 'FT101_Q' ? false : undefined)) gives
 * tx.FT101 80 and bad { 'FT101' }.
 */
export function plcView(tx, fb, readPlc) {
  const seenTx = { ...tx }
  const seenFb = { ...fb }
  const bad = new Set()
  for (const tag in tx) {
    const v = readPlc(tag)
    if (typeof v === 'number') seenTx[tag] = v
    if (readPlc(`${tag}_Q`) === false) bad.add(tag)
  }
  for (const tag in FEEDBACK_FIELDS) {
    const v = readPlc(tag)
    if (v !== undefined) seenFb[FEEDBACK_FIELDS[tag]] = v === true || (typeof v === 'number' && v !== 0)
  }
  return { tx: seenTx, fb: seenFb, bad }
}

/** A number with fixed decimals, or the dash a display shows for a bad reading. */
function fmt(v, d) {
  return Number.isFinite(v) ? v.toFixed(d) : '----'
}

// Every instrument with a bubble: id (the display and link stem), the ISA tag, the kind, the PLC tags it is wired to,
// and what its bubble shows. `value` reads only the part's own outputs: `tx` (the transmitter values it writes to
// the PLC), `fb` (the switch states it writes) or `pi` (the local gauges).
const INSTRUMENTS = [
  { id: 'LT101', tag: 'LT-101', kind: 'level', io: ['LT101'], value: (tx) => `${fmt(tx.LT101, 1)} %` },
  { id: 'LSHH101', tag: 'LSHH-101', kind: 'switch', io: ['LSHH101'], value: (tx, fb) => (fb.lshh101 ? 'TRIP' : 'normal') },
  { id: 'TT101', tag: 'TT-101', kind: 'temperature', io: ['TT101'], value: (tx) => `${fmt(tx.TT101, 1)} °C` },
  { id: 'PI101', tag: 'PI-101', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI101, 2)} bar` },
  { id: 'PT101', tag: 'PT-101', kind: 'pressure', io: ['PT101'], value: (tx) => `${fmt(tx.PT101, 2)} bar` },
  { id: 'FT101', tag: 'FT-101', kind: 'flow', io: ['FT101'], value: (tx) => `${fmt(tx.FT101, 1)} l/min` },
  { id: 'VT101', tag: 'VT-101', kind: 'vibration', io: ['P101_VIB', 'P101_VIB_VEL'], value: (tx) => `${fmt(tx.P101_VIB, 2)} g  ${fmt(tx.P101_VIB_VEL, 1)} mm/s` },
  { id: 'TT102', tag: 'TT-102', kind: 'temperature', io: ['P101_TMOT'], value: (tx) => `motor ${fmt(tx.P101_TMOT, 1)} °C` },
  { id: 'ZSO101', tag: 'ZSO-101', kind: 'switch', io: ['ZSO101'], value: (tx, fb) => (fb.xv101Open ? 'OPEN' : 'not open') },
  { id: 'PI201', tag: 'PI-201', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI201, 2)} bar` },
  { id: 'DPT201', tag: 'DPT-201', kind: 'pressure', io: ['DPT201'], value: (tx) => `${fmt(tx.DPT201, 3)} bar` },
  { id: 'PI203', tag: 'PI-203', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI203, 2)} bar` },
  { id: 'ZSC201', tag: 'ZSC-201', kind: 'switch', io: ['ZSC201'], value: (tx, fb) => (fb.xv201Closed ? 'CLOSED' : 'not closed') },
  { id: 'ZSC202', tag: 'ZSC-202', kind: 'switch', io: ['ZSC202'], value: (tx, fb) => (fb.xv202Closed ? 'CLOSED' : 'not closed') },
  { id: 'AIT201', tag: 'AIT-201', kind: 'analysis', io: ['AIT201'], value: (tx) => `${fmt(tx.AIT201, 2)} NTU` },
  { id: 'PI202', tag: 'PI-202', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI202, 2)} bar` },
  { id: 'LT301', tag: 'LT-301', kind: 'level', io: ['LT301'], value: (tx) => `${fmt(tx.LT301, 1)} %` },
  { id: 'LSHH301', tag: 'LSHH-301', kind: 'switch', io: ['LSHH301'], value: (tx, fb) => (fb.lshh301 ? 'TRIP' : 'normal') },
  { id: 'AIT301', tag: 'AIT-301', kind: 'analysis', io: ['AIT301'], value: (tx) => `Cl2 ${fmt(tx.AIT301, 2)} mg/L` },
  { id: 'AIT302', tag: 'AIT-302', kind: 'analysis', io: ['AIT302'], value: (tx) => `pH ${fmt(tx.AIT302, 2)}` },
  { id: 'LT302', tag: 'LT-302', kind: 'level', io: ['LT302'], value: (tx) => `${fmt(tx.LT302, 1)} %` },
]

/**
 * The live captions of every tag bubble, from the part's outputs as the PLC reads them (never a TRUTH_ value).
 * In: tx (the transmitter values), fb (the switch states: { lshh101, lshh301, xv101Open, xv201Closed, xv202Closed }),
 * pi (the gauge readings from gaugePressures), bad (optional: the contract tags whose quality reads bad, plcView).
 * Out: { 'tag<ID>': 'TAG  value unit' } for ctx.display, with '  BAD' after a bad tag's value.
 * Example: instrumentDisplays({ FT101: 125.31, ... }, fb, pi).tagFT101 is 'FT-101  125.3 l/min'; with
 * bad = new Set(['FT101']) and FT101 -62.5 it is 'FT-101  -62.5 l/min  BAD'.
 */
export function instrumentDisplays(tx, fb, pi, bad = NO_BAD) {
  const out = {}
  for (const it of INSTRUMENTS) out[`tag${it.id}`] = `${it.tag}  ${it.value(tx, fb, pi)}${it.io.some((t) => bad.has(t)) ? '  BAD' : ''}`
  return out
}

/** The lamp that lights a wired instrument's bubble rim red while its quality reads bad. */
function badLamp(it) {
  return `tag${it.id}Bad`
}

/**
 * Each wired bubble's red-rim lamp: lit while one of its tags reads bad.
 * In: bad, the Set plcView gives. Out: { 'tag<ID>Bad': boolean } for ctx.lamps.
 * Example: badRims(new Set(['FT101'])).tagFT101Bad is true, .tagLT101Bad false.
 */
export function badRims(bad) {
  const out = {}
  for (const it of INSTRUMENTS) if (it.io.length > 0) out[badLamp(it)] = it.io.some((t) => bad.has(t))
  return out
}

// ---- the package's additions -------------------------------------------------------------------------------------

export const INSTRUMENT_PARAMS = {
  showInstrumentTags: {
    type: 'boolean',
    default: true,
    label: 'Show instrument tags',
    group: 'View',
    desc: 'Floating tag bubbles over every instrument with its live value and I/O point, and their legend. Off for clean promotional shots; the engraved tag plates stay.',
  },
}
const SHOW = 'showInstrumentTags'

// the dial faces (drawn by scripts/wtp/build-gauge-dials.mjs, ASSETS.md)
export const INSTRUMENT_ASSETS = [
  { id: 'texDial4bar', mime: 'image/webp', file: 'assets/a7210faf180dc523df26c11eb7eb1fc2d845e6399ceccb970d0dd311f8f33ae6.webp' },
  { id: 'texDial16bar', mime: 'image/webp', file: 'assets/63a76dd0ee436db1299e034d4802e4a64b78c54143c14c22ac7c093b99a6f4b6.webp' },
]

export const INSTRUMENT_MATERIALS = [
  { id: 'dial4bar', albedo: 'texDial4bar', metalness: 0, roughness: 0.35 },
  { id: 'dial16bar', albedo: 'texDial16bar', metalness: 0, roughness: 0.35 },
  // die-cast aluminium housings, painted: transmitter blue-grey, radar and head silver, covers dark
  { id: 'instrBlue', albedo: 'texStainless', triplanar: { space: 'object', scale: 6 }, color: [0.2, 0.32, 0.5], metalness: 0.35, roughness: 0.42 },
  { id: 'instrAlu', albedo: 'texStainless', triplanar: { space: 'object', scale: 6 }, color: [0.72, 0.74, 0.76], metalness: 0.55, roughness: 0.38 },
  { id: 'instrCover', color: [0.14, 0.15, 0.17], metalness: 0.3, roughness: 0.5 },
  { id: 'instrGlass', color: [0.06, 0.1, 0.12], metalness: 0.2, roughness: 0.06 },
  { id: 'lcd', color: [0.42, 0.5, 0.42], metalness: 0, roughness: 0.25 },
  { id: 'cable', color: [0.02, 0.02, 0.022], metalness: 0, roughness: 0.75 },
  { id: 'acrylic', color: [0.72, 0.82, 0.86], metalness: 0, roughness: 0.06 },
  { id: 'sampleTube', color: [0.75, 0.85, 0.95], metalness: 0, roughness: 0.3 },
  { id: 'drainGrey', color: [0.36, 0.37, 0.38], metalness: 0.1, roughness: 0.55 },
]

// the needles' and the valve indicators' joints, and the level switches' LEDs
export const INSTRUMENT_JOINTS = ['PI101Needle', 'PI202Needle', 'PI201Needle', 'PI203Needle', 'XV101Indicator', 'XV201Indicator', 'XV202Indicator']
// and each wired tag bubble's red rim (badRims)
export const INSTRUMENT_LAMPS = ['LSHH101Led', 'LSHH301Led', ...INSTRUMENTS.filter((it) => it.io.length > 0).map(badLamp)]
// each gauge: its link, its needle's joint, its face, and how far it is turned on its stem about +Y (PI-202 faces
// front-right, out from behind HV-202's handwheel)
const GAUGES = [
  ['pi101', 'PI101Needle', 'dial4bar', 0],
  ['pi202', 'PI202Needle', 'dial16bar', HALF_TURN / 4],
  ['pi201', 'PI201Needle', 'dial4bar', 0],
  ['pi203', 'PI203Needle', 'dial4bar', 0],
]

/** A gauge-local point turned by the gauge's yaw about +Y. In: [x, y, z], radians. Out: [x, y, z]. */
function yawed(p, yaw) {
  return [p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw), p[1], -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw)]
}
const VALVES = [
  ['xv101', 'XV101Indicator', 'xv101At'],
  ['xv201', 'XV201Indicator', 'xv201At'],
  ['xv202', 'XV202Indicator', 'xv202At'],
]

// ---- where things are ---------------------------------------------------------------------------------------------

// heights above a butterfly valve's bore: the top of its actuator, the switch box's middle and the indicator drum
const SWITCH_BOX_Y = 0.3175
const INDICATOR_Y = 0.377
// a level switch's local frame: +Z out of the mounting, the LED on its head
const LSHH_HEAD_Z = 0.125
// on a roof the switch stands on a flanged stub 78 mm tall, so its parts start this much higher
const LSHH_ROOF_Z0 = 0.048
// T-101's level switch, round the shell from the front towards +X (clear of the sight window and the ladder)
const LSHH101_DEG = 55
// FT-101's flange faces (gasket planes) either side of its centre, and its flanges' thickness (docs/wtp/piping.md)
const FT_FACE = 0.12
const FT_FLANGE_T = 0.02
// the radars' nozzle stubs: on T-101's steel roof, and the sleeve standing out of T-301's slab
const LT101_STUB = 0.1
const LT301_STUB = 0.07
// how far in front of P-101's shaft its motor's side is, where TT-102's plate sits
const TT102_PLATE_Z = 0.1
// VT-101's junction box on P-101's station post: its height, and how far its middle stands in front of the post
const VT_JB_Y = 0.6
const VT_JB_DZ = 0.055

/**
 * Where each instrument's parts go, from the layout: the anchor its bubble's leader starts at, the bubble, and the
 * engraved tag plate. In: the site.
 * Out: { places: { id: { anchor, bubble } }, plates: [[link, text, at, size, yaw?]], at }.
 * Example: instrumentPlaces(site).places.FT101.bubble is above FT-101's converter.
 */
function instrumentPlaces(s) {
  const at = {
    pt101: [fix8(s.N.p101Discharge[0] + 0.12), s.dischargeY, 0],
    ft101: s.FT101_AT,
    tt101: [fix8(s.N.t101Out[0] + 0.55), s.N.t101Out[1], 0],
    vt101: fix8v([s.P101_AT[0] - 0.12, s.PUMP_SHAFT + 0.055, 0]),
    lt101: [fix8(s.T101.x + 0.25), fix8(s.PLINTH_H + s.T101.h), 0],
    lt301: [fix8(s.T301.x - s.T301.r * 0.5), s.T301.roof, s.T301.z],
    lshh301: [fix8(s.T301.x - s.T301.r * 0.5), s.T301.roof, fix8(s.T301.z + 0.6)],
    // on the lid, the side away from the suction lance
    lt302: fix8v([s.T302.x - 0.08, s.T302.base + s.T302.top, s.T302.z]),
    dpt201: [fix8(s.F201.x + 0.3), 1.24, fix8(s.F201.r + 0.13)],
    ait201: [0.45, 0, -0.38],
    ait301: [fix8(s.N.t301Demand[0] + 0.75), 0, 0.7],
  }
  const lshhA = (LSHH101_DEG * HALF_TURN) / 180
  const t101R = s.T101.r + 0.01
  at.lshh101 = fix8v([s.T101.x + t101R * Math.sin(lshhA), s.PLINTH_H + 0.95 * s.T101.h, t101R * Math.cos(lshhA)])
  const panel301 = at.ait301[0]
  const g = s.gauges
  const top = (p, dy) => fix8v([p[0], p[1] + dy, p[2]])
  const places = {
    LT101: { anchor: top(at.lt101, 0.33), bubble: top(at.lt101, 0.62) },
    LSHH101: { anchor: top(at.lshh101, 0.03), bubble: fix8v([at.lshh101[0] + 0.45, at.lshh101[1] + 0.3, at.lshh101[2] + 0.1]) },
    TT101: { anchor: top(at.tt101, 0.23), bubble: fix8v([at.tt101[0] - 0.2, 0.98, 0.3]) },
    PI101: { anchor: top(g.pi101, 0.13), bubble: fix8v([g.pi101[0] - 0.15, 1.26, 0.3]) },
    PT101: { anchor: top(at.pt101, 0.38), bubble: top(at.pt101, 0.64) },
    FT101: { anchor: top(at.ft101, 0.24), bubble: top(at.ft101, 0.62) },
    VT101: { anchor: top(at.vt101, 0.08), bubble: fix8v([at.vt101[0] - 0.03, 0.98, 0.42]) },
    // from the top of the motor's terminal box, where the winding sensor's leads come out
    TT102: { anchor: fix8v([s.P101_AT[0] + 0.22, 0.53, 0]), bubble: fix8v([s.P101_AT[0] + 0.5, 0.8, 0.5]) },
    ZSO101: { anchor: top(s.xv101At, INDICATOR_Y + 0.03), bubble: top(s.xv101At, 0.72) },
    PI201: { anchor: top(g.pi201, 0.13), bubble: top(g.pi201, 0.4) },
    DPT201: { anchor: top(at.dpt201, 0.27), bubble: top(at.dpt201, 0.88) },
    // PI-203's and ZSC-202's bubbles stand left of the waste line's drop, which would hide them from the front
    PI203: { anchor: top(g.pi203, 0.13), bubble: fix8v([g.pi203[0] - 0.2, 1.56, g.pi203[2] + 0.3]) },
    ZSC201: { anchor: top(s.xv201At, INDICATOR_Y + 0.03), bubble: top(s.xv201At, 0.75) },
    ZSC202: { anchor: top(s.xv202At, INDICATOR_Y + 0.03), bubble: fix8v([s.xv202At[0] - 0.32, s.xv202At[1] + 1.04, s.xv202At[2]]) },
    AIT201: { anchor: fix8v([at.ait201[0], 1.872, at.ait201[2] + 0.14]), bubble: fix8v([at.ait201[0], 2.08, at.ait201[2] + 0.14]) },
    PI202: { anchor: top(g.pi202, 0.13), bubble: fix8v([g.pi202[0] + 0.1, 1.42, g.pi202[2] + 0.25]) },
    LT301: { anchor: top(at.lt301, 0.33), bubble: top(at.lt301, 0.62) },
    LSHH301: { anchor: top(at.lshh301, 0.23), bubble: fix8v([at.lshh301[0] + 0.6, at.lshh301[1] + 0.42, at.lshh301[2]]) },
    AIT301: { anchor: fix8v([panel301 - 0.16, 1.872, at.ait301[2] + 0.14]), bubble: fix8v([panel301 - 0.2, 2.08, at.ait301[2] + 0.14]) },
    AIT302: { anchor: fix8v([panel301 + 0.16, 1.872, at.ait301[2] + 0.14]), bubble: fix8v([panel301 + 0.2, 2.28, at.ait301[2] + 0.14]) },
    LT302: { anchor: top(at.lt302, 0.17), bubble: top(at.lt302, 0.5) },
  }
  // the engraved plates: the existing plate links keep their names (wtpVisuals had them as large signs)
  const small = [0.09, 0.026]
  const plates = [
    ['lblLT101', 'LT-101', fix8v([at.lt101[0], at.lt101[1] + LT101_STUB + 0.05, at.lt101[2] + 0.032]), small],
    ['lblLT301', 'LT-301', fix8v([at.lt301[0], at.lt301[1] + LT301_STUB + 0.05, at.lt301[2] + 0.032]), small],
    ['lblLT302', 'LT-302', fix8v([at.lt302[0], at.lt302[1] + 0.05, at.lt302[2] + 0.0415]), [0.06, 0.02]],
    ['lblFT101', 'FT-101', fix8v([at.ft101[0], at.ft101[1] + 0.012, 0.07]), small],
    ['lblPT101', 'PT-101', fix8v([at.pt101[0], at.pt101[1] + s.PIPE_R + 0.2, 0.032]), [0.06, 0.02]],
    ['lblTT101', 'TT-101', fix8v([at.tt101[0], at.tt101[1] + 0.105, 0.012]), [0.07, 0.022]],
    ['lblDPT201', 'DPT-201', fix8v([at.dpt201[0], at.dpt201[1] + 0.09, at.dpt201[2] + 0.032]), [0.06, 0.02]],
    ['lblAIT201', 'AIT-201', fix8v([at.ait201[0], 1.6, at.ait201[2] + 0.042]), [0.12, 0.035]],
    ['lblAIT301', 'AIT-301', fix8v([panel301 - 0.16, 1.6, 0.742]), [0.12, 0.035]],
    ['lblAIT302', 'AIT-302', fix8v([panel301 + 0.16, 1.6, 0.742]), [0.12, 0.035]],
    ['lblVT101', 'VT-101', fix8v([s.p101Station[0], VT_JB_Y, s.p101Station[1] - 0.05 + VT_JB_DZ + 0.031]), [0.07, 0.022]],
    ['lblPI101', 'PI-101', fix8v([g.pi101[0], g.pi101[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblPI202', 'PI-202', fix8v(g.pi202.map((c, k) => c + yawed([0, 0.012, 0.014], HALF_TURN / 4)[k])), [0.05, 0.016], HALF_TURN / 4],
    ['lblPI201', 'PI-201', fix8v([g.pi201[0], g.pi201[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblPI203', 'PI-203', fix8v([g.pi203[0], g.pi203[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblZSO101', 'ZSO-101', fix8v([s.xv101At[0], s.xv101At[1] + SWITCH_BOX_Y, s.xv101At[2] + 0.0415]), [0.07, 0.022]],
    ['lblZSC201', 'ZSC-201', fix8v([s.xv201At[0], s.xv201At[1] + SWITCH_BOX_Y, s.xv201At[2] + 0.0415]), [0.07, 0.022]],
    // LSHH-101's on the shell under the switch, turned with it; LSHH-301's on its roof stub; TT-102's on the motor's
    // side, where its winding sensor's leads come out
    ['lblLSHH101', 'LSHH-101', fix8v([at.lshh101[0] + Math.sin(lshhA) * 0.004, at.lshh101[1] - 0.09, at.lshh101[2] + Math.cos(lshhA) * 0.004]), [0.08, 0.024], lshhA],
    ['lblLSHH301', 'LSHH-301', fix8v([at.lshh301[0], at.lshh301[1] + 0.048, at.lshh301[2] + 0.0255]), [0.07, 0.02]],
    ['lblTT102', 'TT-102', fix8v([s.P101_AT[0] + 0.32, s.PUMP_SHAFT, TT102_PLATE_Z]), [0.07, 0.022]],
    ['lblZSC202', 'ZSC-202', fix8v([s.xv202At[0], s.xv202At[1] + SWITCH_BOX_Y, s.xv202At[2] + 0.0415]), [0.07, 0.022]],
  ]
  return { places, plates, at }
}

// ---- the rig ------------------------------------------------------------------------------------------------------

// a bubble's two lines and its rim (m), and the rim's colour while a tag of it reads bad (linear r,g,b)
const BAD_RIM = [1, 0.02, 0.02]
const BUBBLE_W = 0.5
const VALUE_H = 0.085
const IO_H = 0.05
const RIM = 0.012
const INK = [0.03, 0.03, 0.05]
const DOME = [0.82, 0.88, 0.92]

/**
 * One instrument's floating tag bubble: a coloured rim, the live value line (textFrom the step's display), the I/O
 * line, and a leader down to the instrument, all hidden by showInstrumentTags. A wired instrument's rim is a lamp that
 * lights red while its quality reads bad (badRims); dark, it shows its kind's colour (the lamp's offColor).
 * In: the instrument, its { anchor, bubble }. Out: rig links.
 * Example: bubbleLinks(FT-101's entry, place) gives tagFT101Rim, tagFT101Value, tagFT101Io and its leader links.
 */
function bubbleLinks(it, place) {
  const { color } = KIND[it.kind]
  const [bx, by, bz] = place.bubble
  const inner = VALUE_H + IO_H + 0.004
  const rimH = inner + 2 * RIM
  const look = { collision: 'none', showParam: SHOW }
  const links = [
    { name: `tag${it.id}Rim`, shape: { kind: 'box', size: fix8v([BUBBLE_W + 2 * RIM, rimH, 0.008]) }, offset: fix8v([bx, by, bz]), metalness: 0.1, roughness: 0.5, ...look, ...(it.io.length > 0 ? { lamps: [{ emissive: BAD_RIM, offColor: color, name: badLamp(it) }] } : { color }) },
    { name: `tag${it.id}Value`, shape: { kind: 'label', text: it.tag, textFrom: `tag${it.id}`, size: [BUBBLE_W, VALUE_H], color: INK }, offset: fix8v([bx, by + inner / 2 - VALUE_H / 2, bz + 0.0045]), showParam: SHOW },
    { name: `tag${it.id}Io`, shape: { kind: 'label', text: ioCaption(it.io), size: [BUBBLE_W, IO_H], color: [0.18, 0.2, 0.24] }, offset: fix8v([bx, by - inner / 2 + IO_H / 2, bz + 0.0045]), showParam: SHOW },
  ]
  // the leader: up from the anchor to the bubble's underside, then across to under its middle
  const [ax, ay, az] = place.anchor
  const foot = by - rimH / 2
  const seg = (name, a, b) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (len < 0.01) return
    const rot = Math.abs(b[0] - a[0]) > 1e-6 ? [0, 0, HALF_TURN / 2] : Math.abs(b[2] - a[2]) > 1e-6 ? [HALF_TURN / 2, 0, 0] : [0, 0, 0]
    links.push({ name, shape: { kind: 'cylinder', radius: 0.004, height: fix8(len) }, offset: fix8v(a.map((c, k) => (c + b[k]) / 2)), rotation: fix8v(rot), color, ...look })
  }
  const rise = Math.max(ay, foot - 0.08)
  seg(`tag${it.id}Lead1`, [ax, ay, az], [ax, rise, az])
  seg(`tag${it.id}Lead2`, [ax, rise, az], [bx, rise, az])
  seg(`tag${it.id}Lead3`, [bx, rise, az], [bx, rise, bz])
  seg(`tag${it.id}Lead4`, [bx, rise, bz], [bx, foot, bz])
  return links
}

/**
 * The legend board on its own post beside the AIT-301/302 panel: a heading and one swatch and line per kind.
 * In: the board's centre. Out: rig links, all hidden by showInstrumentTags.
 */
function legendLinks(c) {
  const look = { collision: 'none', showParam: SHOW }
  const rows = Object.values(KIND)
  const rowH = 0.058
  const h = 0.11 + rows.length * rowH
  const [x, y, z] = c
  const links = [
    { name: 'legendBoard', shape: { kind: 'box', size: [0.5, fix8(h), 0.012] }, offset: fix8v([x, y, z]), color: [0.9, 0.9, 0.88], roughness: 0.6, ...look },
    { name: 'legendPost', shape: { kind: 'box', size: [0.05, fix8(y - h / 2), 0.05] }, offset: fix8v([x, (y - h / 2) / 2, z - 0.035]), color: [0.6, 0.62, 0.62], metalness: 0.6, roughness: 0.5, ...look },
    { name: 'legendTitle', shape: { kind: 'label', text: 'INSTRUMENT TAGS  ISA-5.1', size: [0.46, 0.05], color: INK }, offset: fix8v([x, y + h / 2 - 0.045, z + 0.0065]), showParam: SHOW },
  ]
  rows.forEach((k, i) => {
    const ry = y + h / 2 - 0.1 - (i + 0.5) * rowH
    links.push({ name: `legendSwatch${i}`, shape: { kind: 'box', size: [0.05, 0.04, 0.006] }, offset: fix8v([x - 0.2, ry, z + 0.009]), color: k.color, ...look })
    links.push({ name: `legendRow${i}`, shape: { kind: 'label', text: k.legend, size: [0.36, 0.042], color: INK }, offset: fix8v([x + 0.04, ry, z + 0.0065]), showParam: SHOW })
  })
  return links
}

/**
 * The instruments' rig: the gauges (the downloaded model with the plant's face, its own needle hidden) and their
 * needle hubs, the valve indicators' hubs and domes, the level switches' LEDs, the engraved tag plates, the tag
 * bubbles and the legend. In: the site. Out: { links, joints }.
 * Example: plantRig() in wtpVisuals.js adds instrumentRig(INSTRUMENT_SITE) to its own links and joints.
 */
export function instrumentRig(site) {
  const s = site
  const { places, plates, at } = instrumentPlaces(s)
  const links = []
  const joints = []
  for (const [name, joint, face, yaw] of GAUGES) {
    const p = s.gauges[name]
    const turn = yaw ? { rotation: [0, fix8(yaw), 0] } : {}
    const pivot = yawed(NEEDLE_PIVOT, yaw)
    links.push({ name, shape: { kind: 'mesh', asset: 'gauge', materials: { Dial: face }, hideNodes: [GAUGE_NEEDLE_NODE] }, offset: fix8v(p), ...turn })
    links.push({ name: `${name}Needle`, shape: { kind: 'frame' }, offset: fix8v(p.map((c, k) => c + pivot[k])), ...turn })
    joints.push({ name: joint, link: `${name}Needle`, type: 'revolute', axis: [0, 0, 1], min: fix8(-SWEEP / 2), max: fix8(SWEEP / 2), cosmetic: true })
  }
  for (const [name, joint, key] of VALVES) {
    const p = s[key]
    links.push({ name: `${name}Indicator`, shape: { kind: 'frame' }, offset: fix8v([p[0], p[1] + INDICATOR_Y, p[2]]) })
    links.push({ name: `${name}Dome`, shape: { kind: 'cylinder', radius: 0.031, height: 0.042 }, offset: fix8v([p[0], p[1] + INDICATOR_Y + 0.003, p[2]]), color: DOME, opacity: 0.28, metalness: 0.1, roughness: 0.05, collision: 'none' })
    joints.push({ name: joint, link: `${name}Indicator`, type: 'revolute', axis: [0, 1, 0], min: 0, max: fix8(HALF_TURN / 2), cosmetic: true })
  }
  // the level switches' LEDs, on top of each head (LSHH-301's head faces up out of the roof)
  const lshhA = (LSHH101_DEG * HALF_TURN) / 180
  const led101 = fix8v([at.lshh101[0] + Math.sin(lshhA) * LSHH_HEAD_Z, at.lshh101[1] + 0.027, at.lshh101[2] + Math.cos(lshhA) * LSHH_HEAD_Z])
  const led301 = fix8v([at.lshh301[0], at.lshh301[1] + LSHH_ROOF_Z0 + LSHH_HEAD_Z, at.lshh301[2] + 0.027])
  for (const [name, p, rot] of [['LSHH101Led', led101, [0, 0, 0]], ['LSHH301Led', led301, [HALF_TURN / 2, 0, 0]]]) {
    links.push({ name: `${name}Lens`, shape: { kind: 'cylinder', radius: 0.006, height: 0.004 }, offset: p, rotation: fix8v(rot), collision: 'none', lamps: [{ emissive: [1, 0.12, 0.05], name }] })
  }
  for (const [name, text, p, size, yaw] of plates) links.push({ name, shape: { kind: 'label', text, size, color: INK }, offset: p, ...(yaw ? { rotation: [0, fix8(yaw), 0] } : {}) })
  for (const it of INSTRUMENTS) links.push(...bubbleLinks(it, places[it.id]))
  links.push(...legendLinks(fix8v([at.ait301[0] + 0.95, 1.4, at.ait301[2]])))
  return { links, joints }
}

// ---- the drawing --------------------------------------------------------------------------------------------------

/**
 * The drawn instruments, into the plant's material buckets, plus the parts that turn on the instruments' joints
 * (the gauge needles and the valve indicator drums).
 * In: the geometry builder, the plant's bucket function put(material, desc), the site. Out: MeshPart[] on hub links.
 * Example: plantGeometry in wtpVisuals.js adds instrumentGeometry(g, put, INSTRUMENT_SITE) to its own parts.
 */
export function instrumentGeometry(g, put, site) {
  const s = site
  const k = kit(g, put, s)
  const { at } = instrumentPlaces(s)
  pressureTransmitter(k, at.pt101, s.PIPE_R)
  magFlowmeter(k, at.ft101, s.FLANGE_R)
  thermowell(k, at.tt101, s.PIPE_R)
  accelerometer(k, at.vt101, s)
  radar(k, at.lt101, LT101_STUB)
  radar(k, at.lt301, LT301_STUB)
  ultrasonic(k, at.lt302)
  dpTransmitter(k, at.dpt201, s)
  gaugeCocks(k, s)
  levelSwitch(g, put, at.lshh101, [0, Math.sin((LSHH101_DEG * HALF_TURN) / 360), 0, Math.cos((LSHH101_DEG * HALF_TURN) / 360)], false)
  // LSHH-301 stands on the roof slab, its extension tube down to the trip level
  levelSwitch(g, put, at.lshh301, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], true)
  for (const [, , key] of VALVES) switchBox(k, s[key])
  analyserPanel(k, at.ait201, [{ kind: 'turbidity' }], [0.45, s.N.f201Out[1], 0], s.PIPE_R)
  analyserPanel(k, at.ait301, [{ kind: 'chlorine' }, { kind: 'ph' }], [at.ait301[0], s.PUMP_SHAFT, 0], s.PIPE_R)
  return [...GAUGES.map(([name]) => ({ desc: needle(g), material: 'black', link: `${name}Needle` })), ...indicatorDrums(g)]
}

/**
 * The drawing helpers every instrument uses, bound to the builder and the buckets.
 * In: the builder, put, the site (its bendPath and circle). Out: { g, put, cyl, box, bbox, tube }.
 */
function kit(g, put, s) {
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, fix8v(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const box = (mat, size, c) => put(mat, g.box(fix8v(size), fix8v(c)))
  const bbox = (mat, size, c, b) => put(mat, g.bevelBox(fix8v(size), fix8v(c), b ?? 0.004))
  const tube = (mat, pts, r, bend) => put(mat, g.sweep(s.circle(r, 10), pts.length > 2 ? s.bendPath(pts.map(v8), bend ?? 0.03, 4) : pts.map(v8), { caps: true, frame: 'transport' }))
  return { g, put, cyl, box, bbox, tube }
}

/**
 * A gauge's needle in its hub's frame: a tapered black pointer straight up (mid-scale) with a short tail, and the
 * hub cap. In: the builder. Out: the merged desc. Its tip reaches the scale's minor ticks (31 mm).
 */
function needle(g) {
  return g.merge(g.box([0.0024, 0.028, 0.0007], [0, 0.007, 0]), g.box([0.0012, 0.012, 0.0007], [0, 0.025, 0]), g.cylinder(0.0028, 0.0016, [0, 0, 0.0008], { axis: 'z', segments: 14 }))
}

/**
 * The position indicator drums of the valve switch boxes, on their hubs: a red vane across the front (the valve
 * shut, at rest) and a green one across the side, which the joint turns to the front as the valve opens.
 * In: the builder. Out: MeshParts on xv101Indicator, xv201Indicator, xv202Indicator.
 */
function indicatorDrums(g) {
  const out = []
  for (const [name] of VALVES) {
    out.push({ desc: g.box([0.046, 0.026, 0.01], [0, 0.004, 0]), material: 'red', link: `${name}Indicator` })
    out.push({ desc: g.box([0.01, 0.026, 0.046], [0, 0.004, 0]), material: 'green', link: `${name}Indicator` })
  }
  return out
}

/**
 * A transmitter's dual-compartment housing, the display cover facing +Z: a die-cast body, two screw covers, the
 * display glass, two cable glands, on a neck over a stainless sensor module and its coplanar flange.
 * In: the kit, the housing's centre, the flange's underside y. Out: nothing (buckets).
 * Example: PT-101's housing stands 0.19 m over its manifold.
 */
function housing(k, c, flangeY) {
  const { cyl, box } = k
  const [x, y, z] = c
  cyl('instrBlue', 0.046, 0.1, c, 'z', 28)
  cyl('instrCover', 0.05, 0.02, [x, y, z + 0.055], 'z', 28)
  cyl('instrCover', 0.05, 0.02, [x, y, z - 0.055], 'z', 28)
  cyl('lcd', 0.032, 0.004, [x, y, z + 0.066], 'z', 24)
  for (const s of [-1, 1]) {
    cyl('instrBlue', 0.013, 0.02, [x + s * 0.052, y - 0.008, z], 'x', 12)
    cyl('black', 0.011, 0.018, [x + s * 0.07, y - 0.008, z], 'x', 6)
  }
  // the neck, the sensor module, and the coplanar flange it is bolted to
  const moduleTop = y - 0.044
  cyl('instrBlue', 0.018, 0.024, [x, moduleTop + 0.01, z], 'y', 16)
  cyl('stainless', 0.03, moduleTop - flangeY - 0.026, [x, (moduleTop + flangeY + 0.026) / 2, z], 'y', 24)
  box('stainless', [0.085, 0.026, 0.055], [x, flangeY + 0.013, z])
}

/**
 * A valve manifold block with its handles out of the front: two valves (block and bleed) or three (two isolating,
 * the equaliser in red). In: the kit, the block's centre, the valve count. Out: nothing.
 */
function manifold(k, c, count) {
  const { cyl, box, bbox } = k
  const [x, y, z] = c
  bbox('stainless', [count === 3 ? 0.1 : 0.06, 0.05, 0.06], c, 0.004)
  const xs = count === 3 ? [-0.03, 0, 0.03] : [-0.012, 0.012]
  xs.forEach((dx, i) => {
    const vy = count === 3 ? y : y + (i === 0 ? 0.008 : -0.008)
    cyl('stainless', 0.005, 0.03, [x + dx, vy, z + 0.045], 'z', 8)
    box(count === 3 && i === 1 ? 'red' : 'black', [0.006, 0.04, 0.006], [x + dx, vy, z + 0.062])
  })
}

/** A small ball valve on a tapping: a body block, its stem and a red lever along the run. In: kit, centre, the run's axis. */
function rootValve(k, c, axis) {
  const { cyl, box } = k
  box('stainless', axis === 'y' ? [0.032, 0.034, 0.032] : [0.034, 0.032, 0.032], c)
  cyl('stainless', 0.004, 0.025, [c[0], c[1], c[2] + 0.025], 'z', 8)
  box('red', axis === 'y' ? [0.006, 0.06, 0.006] : [0.06, 0.006, 0.006], [c[0], c[1] + (axis === 'y' ? 0.02 : 0), c[2] + 0.04])
}

/**
 * PT-101 on top of P-101's discharge run: a boss, a root valve, a nipple, a two-valve manifold and the transmitter.
 * In: the kit, the tapping on the pipe's centreline, the pipe's radius.
 */
function pressureTransmitter(k, p, pipeR) {
  const { cyl } = k
  const [x, y, z] = p
  const top = y + pipeR
  cyl('stainless', 0.014, 0.02, [x, top + 0.008, z], 'y', 12)
  rootValve(k, [x, top + 0.035, z], 'y')
  cyl('stainless', 0.008, 0.03, [x, top + 0.065, z], 'y', 10)
  manifold(k, [x, top + 0.105, z], 2)
  housing(k, [x, top + 0.28, z], top + 0.13)
}

/**
 * FT-101: a DN50 electromagnetic flow tube in the discharge run, its own PN16 flanges with their faces 240 mm apart
 * (docs/wtp/piping.md: the pipe code draws the mating flanges, the gaskets and the studs), the lined tube's housing
 * with a flow arrow and earth straps, and its converter on a neck with the display to the front.
 * In: the kit, the tube's centre, the PN16 flange radius.
 */
function magFlowmeter(k, c, flangeR) {
  const { cyl, box, bbox } = k
  const [x, y, z] = c
  for (const s of [-1, 1]) {
    cyl('instrBlue', flangeR, FT_FLANGE_T, [x + s * (FT_FACE - FT_FLANGE_T / 2), y, z], 'x', 28)
    // the earth strap from the meter's flange over the joint to the pipe's
    box('stainless', [0.04, 0.012, 0.002], [x + s * FT_FACE, y - 0.02, z + flangeR + 0.002])
  }
  // the flow tube's housing between its flanges, with a flat saddle for the neck
  cyl('instrBlue', 0.068, 2 * (FT_FACE - FT_FLANGE_T), c, 'x', 32)
  box('instrBlue', [0.09, 0.02, 0.07], [x, y + 0.062, z])
  box('yellow', [0.07, 0.008, 0.003], [x, y - 0.035, z + 0.06])
  box('yellow', [0.012, 0.018, 0.003], [x + 0.038, y - 0.035, z + 0.06])
  // the neck and the converter
  cyl('instrBlue', 0.022, 0.05, [x, y + 0.097, z], 'y', 16)
  const cy = y + 0.122 + 0.06
  bbox('instrAlu', [0.15, 0.12, 0.1], [x, cy, z], 0.012)
  bbox('instrCover', [0.13, 0.1, 0.012], [x, cy, z + 0.054], 0.006)
  box('lcd', [0.07, 0.045, 0.004], [x, cy + 0.01, z + 0.061])
  for (const s of [-1, 1]) cyl('black', 0.011, 0.025, [x + s * 0.04, cy - 0.072, z], 'y', 6)
  box('alu', [0.002, 0.05, 0.07], [x + 0.076, cy, z])
}

/**
 * TT-101 on top of the suction line: a weldolet boss, the thermowell's hex, an extension nipple with a union, and
 * the aluminium DIN form B head with its domed lid and cable gland. In: the kit, the tapping, the pipe radius.
 */
function thermowell(k, p, pipeR) {
  const { g, put, cyl } = k
  const [x, y, z] = p
  const top = y + pipeR
  cyl('stainless', 0.016, 0.025, [x, top + 0.008, z], 'y', 14)
  cyl('stainless', 0.016, 0.012, [x, top + 0.026, z], 'y', 6)
  cyl('stainless', 0.0095, 0.1, [x, top + 0.08, z], 'y', 12)
  cyl('stainless', 0.014, 0.014, [x, top + 0.075, z], 'y', 6)
  // the head: body, lid and its dome, the chain lug and the gland
  const hy = top + 0.13
  cyl('instrAlu', 0.038, 0.045, [x, hy + 0.0225, z], 'y', 28)
  put('instrAlu', g.lathe([[0, hy + 0.045], [0.04, hy + 0.045], [0.04, hy + 0.055], [0.03, hy + 0.068], [0, hy + 0.072]], { segments: 28, center: [x, 0, z] }))
  cyl('black', 0.009, 0.022, [x + 0.045, hy + 0.02, z], 'x', 6)
}

/**
 * VT-101 on P-101's bearing housing: a hex mounting base, the stainless accelerometer, its M12 connector, and the
 * black cable down to the floor and along to a junction box on the local station's post.
 * In: the kit, the top of the bearing housing under the sensor, the site (P-101's station).
 */
function accelerometer(k, p, s) {
  const { cyl, bbox, tube } = k
  const [x, y, z] = p
  cyl('stainless', 0.014, 0.01, [x, y + 0.005, z], 'y', 6)
  cyl('stainless', 0.0125, 0.045, [x, y + 0.0325, z], 'y', 20)
  cyl('stainless', 0.0075, 0.014, [x, y + 0.062, z], 'y', 12)
  cyl('black', 0.0095, 0.022, [x, y + 0.078, z], 'y', 12)
  // the station's post stands 0.05 behind the station; the box hangs on its front, the cable rises beside the post
  const [sx, sz] = s.p101Station
  const jbz = sz - 0.05 + VT_JB_DZ
  const cx = sx + 0.03
  tube('cable', [[x, y + 0.089, z], [x, y + 0.12, z], [x, y + 0.12, 0.24], [x, 0.04, 0.24], [cx, 0.04, 0.24], [cx, 0.04, jbz], [cx, VT_JB_Y - 0.055, jbz]], 0.0035, 0.04)
  bbox('instrCover', [0.1, 0.11, 0.06], [sx, VT_JB_Y, jbz], 0.006)
}

/**
 * A flanged DN80 radar level transmitter on a roof nozzle: the stub and its flange (a short stub on a steel roof, a
 * sleeve through a slab), the sensor's flange with eight bolts, the antenna's adapter, and the aluminium housing
 * with its lid and cable glands. In: the kit, the roof point, the stub's height.
 */
function radar(k, p, stub) {
  const { cyl, box } = k
  const [x, y, z] = p
  cyl('stainless', 0.0445, stub, [x, y + stub / 2, z], 'y', 24)
  const fy = y + stub
  cyl('galv', 0.1, 0.018, [x, fy - 0.009, z], 'y', 32)
  cyl('stainless', 0.1, 0.016, [x, fy + 0.008, z], 'y', 32)
  for (let i = 0; i < 8; i++) {
    const a = HALF_TURN / 8 + (i * HALF_TURN) / 4
    cyl('galv', 0.008, 0.05, [x + 0.08 * Math.cos(a), fy + 0.004, z + 0.08 * Math.sin(a)], 'y', 6)
  }
  cyl('stainless', 0.028, 0.06, [x, fy + 0.046, z], 'y', 20)
  const hy = fy + 0.076
  cyl('instrAlu', 0.05, 0.09, [x, hy + 0.045, z], 'y', 28)
  cyl('instrAlu', 0.052, 0.025, [x, hy + 0.1, z], 'y', 28)
  cyl('instrGlass', 0.036, 0.004, [x, hy + 0.113, z], 'y', 24)
  for (const s of [-1, 1]) cyl('black', 0.011, 0.024, [x + s * 0.058, hy + 0.035, z], 'x', 6)
  box('alu', [0.05, 0.03, 0.002], [x, hy + 0.045, z + 0.05])
}

/**
 * LT-302: an ultrasonic level sensor screwed into T-302's lid: its G 1½ thread boss, the PBT body, the head with the
 * display window to the front, and the cable gland. In: the kit, the lid point.
 */
function ultrasonic(k, p) {
  const { cyl, box } = k
  const [x, y, z] = p
  cyl('black', 0.03, 0.03, [x, y + 0.015, z], 'y', 24)
  cyl('white', 0.04, 0.07, [x, y + 0.065, z], 'y', 28)
  cyl('white', 0.046, 0.04, [x, y + 0.12, z], 'y', 28)
  cyl('instrCover', 0.047, 0.01, [x, y + 0.145, z], 'y', 28)
  box('lcd', [0.04, 0.022, 0.003], [x, y + 0.12, z + 0.046])
  cyl('black', 0.008, 0.02, [x + 0.05, y + 0.11, z], 'x', 6)
}

/**
 * DPT-201 on a 2" pipe stand in front of F-201: the stand with its base plate and U-bolt bracket, a three-valve
 * manifold, the transmitter, and 12 mm impulse tubing from root valves on the filter's shell, the high side from
 * under the inlet (1.9 m) and the low side from over the underdrain (0.86 m).
 * In: the kit, the manifold's centre, the site (F-201's centre and radius).
 */
function dpTransmitter(k, p, s) {
  const { cyl, box, tube } = k
  const [x, y, z] = p
  // the stand between the transmitter and the vessel, its bracket plate in front of it held by two U-bolts
  const pz = z - 0.085
  cyl('galv', 0.0302, 1.45, [x, 0.725, pz], 'y', 16)
  box('galv', [0.18, 0.012, 0.18], [x, 0.006, pz])
  cyl('galv', 0.034, 0.012, [x, 1.456, pz], 'y', 16)
  box('galv', [0.1, 0.16, 0.006], [x, y + 0.06, pz + 0.034])
  for (const dy of [0.0, 0.12]) box('galv', [0.075, 0.008, 0.07], [x, y + dy, pz])
  box('galv', [0.05, 0.05, 0.02], [x, y, z - 0.04])
  manifold(k, [x, y, z], 3)
  housing(k, [x, y + 0.175, z], y + 0.025)
  // impulse tubing out of the manifold's two ports, round to root valves on the shell
  const port = y - 0.025
  const shellZ = (dx) => Math.sqrt(Math.max(0, s.F201.r * s.F201.r - (x + dx - s.F201.x) ** 2))
  const hi = -0.03
  const lo = 0.03
  // each line steps out sideways past the stand's post before it turns back to the shell
  const hx = x + hi - 0.06
  const lx = x + lo + 0.04
  const zh = shellZ(hx - x)
  const zl = shellZ(lx - x)
  tube('stainless', [[x + hi, port, z], [x + hi, port - 0.05, z], [hx, port - 0.05, z], [hx, 1.9, z], [hx, 1.9, zh + 0.05]], 0.006, 0.03)
  tube('stainless', [[x + lo, port, z], [x + lo, port - 0.05, z], [lx, port - 0.05, z], [lx, 0.86, z], [lx, 0.86, zl + 0.05]], 0.006, 0.03)
  for (const [vx, vy, vz] of [[hx, 1.9, zh], [lx, 0.86, zl]]) {
    cyl('stainless', 0.012, 0.04, [vx, vy, vz + 0.005], 'z', 12)
    rootValve(k, [vx, vy, vz + 0.035], 'z')
  }
}

/**
 * The filter gauges' half-inch necks off the inlet and outlet pipe tops, each with a gauge cock (a small block and
 * lever) under the gauge. In: the kit, the site (the gauge feet).
 */
function gaugeCocks(k, s) {
  const { cyl, box } = k
  for (const p of s.f201GaugeTaps) {
    const h = s.gaugeNeck
    cyl('stainless', 0.0085, h, [p[0], p[1] + h / 2, p[2]], 'y', 12)
    box('stainless', [0.022, 0.02, 0.022], [p[0], p[1] + h * 0.45, p[2]])
    box('black', [0.04, 0.005, 0.005], [p[0] + 0.015, p[1] + h * 0.45, p[2] + 0.014])
  }
}

/**
 * A vibrating-fork level switch: a socket welded to the shell, the hex, the stainless body, the head with its cover
 * (the LED is a rig lamp on top), and the M12 plug; on a roof, the extension tube that carries the fork down to the
 * trip level is inside the tank. Drawn in a local frame with +Z out of the mounting, then turned by `rot`.
 * In: the builder, put, the mounting point, the turn (a quaternion), whether it stands on a slab (a flange instead of a
 * welded socket). Out: nothing.
 */
function levelSwitch(g, put, p, rot, onRoof) {
  const L = {}
  const lput = (mat, d) => (L[mat] ??= []).push(d)
  const lc = (mat, r, h, zc, seg) => lput(mat, g.cylinder(r, h, [0, 0, zc], { axis: 'z', segments: seg ?? 20 }))
  if (onRoof) {
    lc('galv', 0.075, 0.018, 0.009, 28)
    lc('stainless', 0.024, 0.06, 0.048)
  } else lc('stainless', 0.024, 0.03, 0.015)
  const z0 = onRoof ? LSHH_ROOF_Z0 : 0
  lc('stainless', 0.02, 0.012, z0 + 0.036, 6)
  lc('stainless', 0.017, 0.06, z0 + 0.072)
  lput('instrBlue', g.cylinder(0.026, 0.045, [0, 0, z0 + LSHH_HEAD_Z - 0.003], { axis: 'z', segments: 24 }))
  lput('instrCover', g.cylinder(0.027, 0.01, [0, 0, z0 + LSHH_HEAD_Z + 0.022], { axis: 'z', segments: 24 }))
  lput('black', g.cylinder(0.008, 0.024, [0, 0, z0 + LSHH_HEAD_Z + 0.039], { axis: 'z', segments: 12 }))
  for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { rotate: rot, translate: p }))
}

/**
 * A valve's position switch box on its actuator: a NAMUR mounting bracket, the aluminium box with its cover and cable
 * gland, and the indicator's base (the drum turns on a rig hub under a clear dome).
 * In: the kit, the valve's bore centre.
 */
function switchBox(k, p) {
  const { cyl, box, bbox } = k
  const [x, y, z] = p
  box('galv', [0.07, 0.03, 0.05], [x, y + 0.265, z])
  bbox('instrAlu', [0.11, 0.075, 0.08], [x, y + SWITCH_BOX_Y, z], 0.008)
  box('instrCover', [0.1, 0.012, 0.07], [x, y + SWITCH_BOX_Y + 0.04, z])
  cyl('black', 0.01, 0.022, [x + 0.064, y + SWITCH_BOX_Y - 0.01, z], 'x', 6)
  cyl('instrCover', 0.033, 0.008, [x, y + INDICATOR_Y - 0.021, z], 'y', 24)
}

/**
 * An analyser panel: a stainless backboard on two galvanised posts under a sun roof, one controller per analyser
 * (its screen and keys), the sensors below (a turbidimeter body, or a clear flow cell with its probe), the sample
 * line in from the process tap through a needle valve, the drains to a gutter, and the junction box.
 * In: the kit, the panel's foot (on the floor, centre), the analysers [{ kind }], the tap on the process pipe's
 * centreline, the pipe's radius.
 */
function analyserPanel(k, at, units, tap, pipeR) {
  const { cyl, box, bbox, tube } = k
  const [x, , z] = at
  const w = 0.3 + 0.32 * units.length
  for (const s of [-1, 1]) {
    box('galv', [0.05, 1.86, 0.05], [x + (s * w) / 2, 0.93, z])
    box('galv', [0.12, 0.01, 0.12], [x + (s * w) / 2, 0.005, z])
  }
  box('stainless', [w + 0.06, 1.0, 0.012], [x, 1.15, z + 0.031])
  // the sun roof, on two brackets
  box('galv', [w + 0.2, 0.01, 0.4], [x, 1.865, z + 0.14])
  for (const s of [-1, 1]) box('galv', [0.03, 0.03, 0.34], [x + (s * w) / 2, 1.845, z + 0.14])
  const xs = units.map((u, i) => x - w / 2 + 0.15 + 0.32 * (i + 0.5))
  units.forEach((u, i) => {
    const cx = xs[i]
    const zf = z + 0.037
    // the controller: a 144 mm housing, its screen and keys
    bbox('white', [0.144, 0.144, 0.06], [cx, 1.42, zf + 0.03], 0.008)
    box('lcd', [0.1, 0.07, 0.003], [cx, 1.44, zf + 0.061])
    for (let b = 0; b < 4; b++) box('black', [0.016, 0.01, 0.004], [cx - 0.036 + b * 0.024, 1.375, zf + 0.061])
    if (u.kind === 'turbidity') {
      // a process turbidimeter: the body, its measuring chamber's black cap, the flow-in and drain fittings
      bbox('white', [0.17, 0.26, 0.13], [cx, 0.98, zf + 0.065], 0.012)
      cyl('black', 0.05, 0.05, [cx, 1.135, zf + 0.065], 'y', 24)
      tube('cable', [[cx, 1.16, zf + 0.065], [cx, 1.348, zf + 0.065]], 0.004)
    } else {
      // a clear flow cell and its probe from the top
      box('acrylic', [0.09, 0.2, 0.07], [cx, 0.98, zf + 0.035])
      cyl('black', 0.012, 0.17, [cx, 1.12, zf + 0.035], 'y', 14)
      cyl('instrCover', 0.016, 0.03, [cx, 1.22, zf + 0.035], 'y', 14)
      tube('cable', [[cx, 1.235, zf + 0.035], [cx, 1.348, zf + 0.035]], 0.004)
    }
    // the drain to the gutter
    tube('drainGrey', [[cx, 0.85, zf + 0.06], [cx, 0.12, zf + 0.06]], 0.006)
  })
  box('drainGrey', [w, 0.06, 0.08], [x, 0.09, z + 0.1])
  // the sample line: up off the process pipe through a needle valve, across to the panel, into the first sensor
  const [tx, ty, tz] = tap
  const sy = ty + pipeR + 0.14
  cyl('stainless', 0.01, 0.03, [tx, ty + pipeR + 0.015, tz], 'y', 10)
  box('stainless', [0.03, 0.03, 0.03], [tx, ty + pipeR + 0.045, tz])
  box('black', [0.006, 0.006, 0.04], [tx, ty + pipeR + 0.065, tz + 0.02])
  // into the first sensor's side at mid-depth, and on from it to the next
  const sz = z + 0.08
  const xin = xs[0] - 0.12
  tube('sampleTube', [[tx, ty + pipeR + 0.06, tz], [tx, sy, tz], [tx, sy, sz], [xin, sy, sz], [xin, 0.92, sz], [xs[0] - 0.03, 0.92, sz]], 0.005, 0.04)
  for (let i = 1; i < xs.length; i++) tube('sampleTube', [[xs[i - 1] + 0.03, 0.88, sz], [xs[i] - 0.03, 0.88, sz]], 0.005)
  // the junction box on the right-hand post, its conduit down to the floor
  bbox('instrCover', [0.16, 0.16, 0.08], [x + w / 2, 1.62, z - 0.07], 0.006)
  cyl('galv', 0.012, 1.5, [x + w / 2 + 0.05, 0.79, z - 0.07], 'y', 10)
}

// ---- the step -----------------------------------------------------------------------------------------------------

// how often the bubbles' captions are rebuilt (s of sim time): each caption repaints only when its text changes
const DISPLAY_PERIOD_S = 0.25

/**
 * The step's half of the instruments: turns the gauge needles and the valve indicators, lights the level switches'
 * LEDs, and publishes every bubble's caption and rim each tick (rebuilt every DISPLAY_PERIOD_S) from what the PLC
 * reads (plcView).
 * In: the site. Out: { drive(ctx, tx, out, plant, readPlc?) }, one per placed part; readPlc(tag) is the controller's
 * reading of a contract tag or undefined (omitted: the bubbles show tx and the switch states as written).
 * Example: in the part's step, `instruments ??= createInstrumentDriver(INSTRUMENT_SITE)` then
 * `instruments.drive(ctx, tx, out, plant, (t) => ctx.readPlcInput(t))` after the transmitters are written.
 */
export function createInstrumentDriver(site) {
  const z = gaugeElevations(site)
  let shown = null
  let rims = null
  let nextAt = -Infinity
  return {
    drive(ctx, tx, out, plant, readPlc = NO_PLC) {
      const pi = gaugePressures(out, plant.p202Speed, z)
      for (const [name, joint, face] of GAUGES) ctx.joints[joint] = needleAngle(pi[`PI${name.slice(2)}`], GAUGE_FACES[face].max)
      ctx.joints.XV101Indicator = fix8(plant.xv101 * (HALF_TURN / 2))
      ctx.joints.XV201Indicator = fix8(plant.xv201 * (HALF_TURN / 2))
      ctx.joints.XV202Indicator = fix8(plant.xv202 * (HALF_TURN / 2))
      ctx.lamps.LSHH101Led = out.lshh101
      ctx.lamps.LSHH301Led = out.lshh301
      if (!ctx.params[SHOW]) return
      if (!shown || out.t >= nextAt) {
        const seen = plcView(tx, out, readPlc)
        shown = instrumentDisplays(seen.tx, seen.fb, pi, seen.bad)
        rims = badRims(seen.bad)
        nextAt = out.t + DISPLAY_PERIOD_S
      }
      for (const name in shown) ctx.display(name, shown[name])
      for (const name in rims) ctx.lamps[name] = rims[name]
    },
  }
}
