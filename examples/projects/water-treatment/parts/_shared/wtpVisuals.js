// WTP-B plant visuals: the layout, the rig (links, joints, labels, colliders) and the drawn equipment
// (docs/wtp/contract.md "Process"). The part's step drives only the joints and lamps named here, and their names are
// fixed: t101Level, t301Level, t302Level (water depth, m), P101Impeller, P202Impeller, P302Impeller (angle, rad), and
// the lamps P101Run, P202Run, P302Run.
//
// Part-local metres, +X downstream, +Y up, +Z the front. T-101 raw tank, P-101 intake pump, F-201 pressure sand
// filter, XV-201 to T-301 (a covered concrete clear-well), XV-202 filter-to-waste on a drain branch, P-202 backwash pump
// in front between F-201 and T-301, and the hypochlorite skid (T-302, P-302) behind T-301. Every vessel is sized from
// WTP, so the drawn water stands where the physics has it; the rest of the layout follows the vessel radii.
//
// Pipes are DN50 (60.3 mm OD), the size that keeps 125 l/min near 1 m/s. The pump sets, the metering pump, T-101,
// T-302, the hand valves, the pressure gauges and LCP-01 are downloaded models (../../ASSETS.md), baked to plant
// metres with their origin where the rig places them; the rest is drawn here.

import { WTP } from './wtpPhysics.js'

const PI = Math.PI
const r8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const v8 = (p) => p.map(r8)

// rig colours, linear r,g,b
const RAW_WATER = [0.18, 0.16, 0.08]
const CLEAN_WATER = [0.05, 0.25, 0.6]
const HYPO = [0.45, 0.55, 0.08]
const GREEN = [0.1, 1, 0.2]
const LABEL_INK = [0.03, 0.03, 0.05]
const GLASS = [0.75, 0.85, 0.9]
const GUARD = [0.95, 0.55, 0.05]

// ---- the layout ----------------------------------------------------------------------------------------------------

const PLINTH_H = 0.3
const PIPE_R = 0.0302 // DN50
const BW_R = 0.0381 // DN65 backwash
const FLANGE_R = 0.0825 // DN50 PN16 flange
const BEND = 0.09 // 1.5 D long-radius elbows
const T101_R = Math.sqrt(WTP.T101_AREA_M2 / Math.PI)
const T101_H = WTP.T101_HEIGHT_M
const T301_R = Math.sqrt(WTP.T301_AREA_M2 / Math.PI)
const T301_H = WTP.T301_HEIGHT_M
// T-302's height from its volume; the part's step turns LT302's level into a depth with it. 0.32 m is the inside
// radius of the downloaded tank at its 0.5735 scale, and T302_H then ends just under its shoulder.
const T302_R = 0.32
export const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)
const T302_BASE = 0.12
// the downloaded T-302: outside radius and overall height (lid top) at that scale
const T302_RO = 0.328
const T302_TOP = 0.7416
// the clear-well's concrete wall
const T301_WALL = Math.min(0.2, Math.max(0.03, T301_R * 0.08))

// T-101's sight window, cut through the downloaded tank's front between its base ring and roof edge (ASSETS.md)
const T101_WIN = { width: 0.44, y0: PLINTH_H + 0.06, y1: PLINTH_H + T101_H - 0.08 }
const T101_X = -4.4
const P101_X = -2.6 // baseplate centre; suction faces -X
const F201_X = -1.0
const F201_R = 0.45
const F201_SHELL = [0.75, 2.05] // straight shell, y
const F201_HEAD = 0.225 // 2:1 ellipsoidal heads
const XV202_X = -0.25
const T301_RISER_X = 0.85
const T301_RO = T301_R + T301_WALL
// the clear-well's sight window, across its front
const T301_WIN = Math.min(0.9, Math.max(0.45, T301_R * 0.45))
// a large clear-well is set back so its front lines up with the front of the process train, and the train stays in view
const T301_Z = r8(-Math.max(0, T301_RO - 1.2))
// how far the shell stands from the tank's centre in x, at part-local z
const t301HalfChord = (z) => Math.sqrt(Math.max(0, T301_RO * T301_RO - (z - T301_Z) ** 2))
const T301_X = r8(T301_RISER_X + 0.32 + t301HalfChord(0))
const BW_Z = 1.35 // the backwash line, in front of the filter
const P202_X = 0.45
const P202_K = 1.1
// the hypochlorite skid stands beside T-301 on the downstream side, behind the demand line
const SKID_X = r8(T301_X + T301_RO + 0.85)
const SKID_Z = r8(Math.min(T301_Z, 0) - 1.0)
const T302_X = r8(SKID_X - 0.3)
const P302_X = r8(SKID_X + 0.4)
const P302_TOP = 0.3 // the dosing pump's stand, clear of the bund wall
const LCP = [-2.4, 0, -1.4]
const LCP_BOTTOM = 0.85 // the panel's underside on its stand: the gauges come to about 1.4 m
const PUMP_SHAFT = 0.4 // P-101 shaft height above the floor, = the T-101 outlet nozzle

// The downloaded pump set, baked 0.9 m long with its origin under the baseplate's centre (ASSETS.md): shaft height
// above the baseplate's underside, the suction flange face and the discharge flange's centre and top, and the
// stretch of shaft left bare where the model's coupling was cut out for the turning one.
const PUMP_MODEL = { shaft: 0.2161, suctionX: -0.4483, suctionR: 0.108, dischargeX: -0.358, dischargeTop: 0.4204, dischargeR: 0.071, couplingX: 0.0475 }
// the concrete plinth that brings the shaft to PUMP_SHAFT
const PUMP_PLINTH = r8(PUMP_SHAFT - PUMP_MODEL.shaft)
// the gate valve, baked bore along +X with its origin on the bore centre: flange to flange (DN50)
const GATE_VALVE_LEN = 0.311
const SLAB = {
  x0: T101_X - T101_R - 1.6,
  x1: Math.max(T301_X + T301_RO + 1.6, SKID_X + 1.0),
  z0: Math.min(SKID_Z - 0.75, T301_Z - T301_RO - 0.6, -2.2),
  z1: Math.max(BW_Z + 0.7, T301_Z + T301_RO + 0.9),
}

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep.
 * In: radius, facet count. Out: [up, width] pairs counter-clockwise. Used for every pipe run.
 */
function circle(r, n = 16) {
  const out = []
  for (let i = 0; i < n; i++) out.push([r8(r * Math.cos((2 * PI * i) / n)), r8(r * Math.sin((2 * PI * i) / n))])
  return out
}

/**
 * Round the right-angled corners of a 3-D polyline with circular arcs, the long-radius elbows of a pipe run.
 * In: the corner points, the bend radius, points per arc. Out: the smoothed centreline. g.fillet only bends in the
 * X-Y plane, and pipe runs turn in all three. Example: a riser that turns into a horizontal run.
 */
function bendPath(pts, radius, seg = 6) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]
    const a = pts[i - 1].map((c, k) => c - p[k])
    const b = pts[i + 1].map((c, k) => c - p[k])
    const la = Math.hypot(...a)
    const lb = Math.hypot(...b)
    const d = Math.min(radius, la / 2, lb / 2)
    const u = a.map((c) => c / la)
    const v = b.map((c) => c / lb)
    // a 90 degree corner: the arc's centre is d along both legs
    const c = p.map((q, k) => q + u[k] * d + v[k] * d)
    for (let s = 0; s <= seg; s++) {
      const t = (s / seg) * (PI / 2)
      out.push(c.map((q, k) => r8(q - v[k] * d * Math.cos(t) - u[k] * d * Math.sin(t))))
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** A point part-way along a straight segment. In: the ends, the fraction. Out: [x, y, z]. */
function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** A pump-local point turned by the pump's yaw (0 or PI about +Y), scaled and moved to its place. */
function placeLocal(local, k, yaw, at) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const x = local[0] * k
  const z = local[2] * k
  return v8([at[0] + c * x + s * z, at[1] + local[1] * k, at[2] - s * x + c * z])
}

/** A label link: an ISA tag plate facing the front (+Z). In: link name, text, where, optional size. */
function plate(name, text, at, size) {
  return { name, shape: { kind: 'label', text, size: size ?? [0.36, 0.1], color: LABEL_INK }, offset: v8(at) }
}

/**
 * A flanged wedge gate valve (the downloaded "Wedge gate valve"), bore along +X and handwheel up as baked.
 * In: link name, the inlet end, the run's direction ('+x', '-x', '+z', '-z', '+y'), a size factor (1 = DN50; 1.12
 * gives the DN65 backwash line's 185 mm flanges). Out: a mesh link centred on the run, turned so the bore follows it
 * and the handwheel stands up, or faces the front on a riser.
 * Example: handValve('hv101', [x, 0.4, 0], '+x') puts the suction isolating valve on a horizontal run.
 */
function handValve(name, at, dir, size = 1) {
  const len = GATE_VALVE_LEN * size
  const step = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1], '+y': [0, 1, 0] }[dir]
  const rot = { '+x': [0, 0, 0], '-x': [0, 0, 0], '+z': [0, PI / 2, 0], '-z': [0, PI / 2, 0], '+y': [0, PI / 2, PI / 2] }[dir]
  const centre = at.map((c, k) => c + (step[k] * len) / 2)
  return { name, shape: { kind: 'mesh', asset: 'gateValve', ...(size !== 1 ? { scale: size } : {}) }, offset: v8(centre), rotation: v8(rot) }
}

/**
 * A local pressure gauge (the downloaded "Pressure Gauge Animated", 100 mm dial facing +Z), standing on its stem.
 * In: link name, the stem's foot. Out: a mesh link. Example: gauge('pi101', [x, 0.7, 0]) on a tapping's elbow.
 */
function gauge(name, at) {
  return { name, shape: { kind: 'mesh', asset: 'gauge' }, offset: v8(at) }
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A tank's moving water: a telescoping stack of short columns whose top is the true level, and its colliders.
 * In: the tank's name, x, z, radius, height, the water colour, the plinth height, the glass (a see-through liner the
 * window shows; a whole HDPE shell on T-302). Out: { links, joints }. The leader joint `<name>Level` is the water
 * depth in metres; the others follow it, each held to its own limit, so the stack always fills from the plinth top
 * to the surface. Each column is no taller than the plinth, so at an empty tank the stack hides inside it.
 * Used for T-101, T-301 and T-302.
 */
function tankRig(name, x, z, radius, height, water, base, glass) {
  const count = Math.ceil(height / base)
  const seg = r8(height / count)
  const links = [
    { name: `${name}Plinth`, shape: { kind: 'cylinder', radius: r8(radius + 0.1), height: base }, offset: [x, r8(base / 2), z], hidden: true },
    // the glass a window shows; `glass.hidden` where the tank's own translucent wall is the glass (T-302)
    { name: `${name}Shell`, shape: { kind: 'cylinder', radius: r8(radius + glass.inset), height }, offset: [x, r8(base + height / 2), z], color: glass.color, opacity: glass.opacity, collision: 'none', metalness: 0.1, roughness: 0.15, ...(glass.hidden ? { hidden: true } : {}) },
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
 * A pump set's links: the downloaded model, the shaft hub on a revolute joint (the coupling or fan, drawn by
 * plantGeometry, turns with it), the see-through coupling guard or fan cowl it shows through, the run lamp, and a
 * collider over the set. In: the pump's name and its spec from PUMPS. Out: { links, joint }.
 * Example: pumpRig('P101', PUMPS.P101) gives P101Set, P101Hub, P101Guard, P101Lamp, P101Body and P101Impeller.
 */
function pumpRig(name, spec) {
  const { k, yaw, at, hub, guard, collider, model } = spec
  const lamp = spec.lamp ?? v8([spec.station[0], 1.13, spec.station[1] + 0.045])
  const look = guard.look ?? { color: GUARD, opacity: 0.32, outline: [0.55, 0.3, 0.02] }
  const links = [
    { name: `${name}Set`, shape: { kind: 'mesh', asset: model.asset, ...(k !== 1 ? { scale: k } : {}) }, offset: placeLocal(model.at, k, yaw, at), rotation: [0, r8(yaw), 0] },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: placeLocal(hub, k, yaw, at) },
    { name: `${name}Guard`, shape: guard.shape, offset: placeLocal(guard.at, k, yaw, at), ...(guard.rotation ? { rotation: guard.rotation } : {}), ...look, collision: 'none' },
    { name: `${name}Lamp`, shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: lamp, rotation: spec.lampRotation ?? [r8(PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: GREEN, name: `${name}Run` }] },
    { name: `${name}Body`, shape: { kind: 'box', size: v8(collider.size.map((c) => c * k)) }, offset: placeLocal(collider.at, k, yaw, at), hidden: true },
  ]
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: spec.axis ?? [1, 0, 0], min: -PI, max: PI, cosmetic: true } }
}

// The pump sets. Pump-local frame: origin on the floor under the baseplate centre, shaft along +X with the casing at
// -X (the suction end), the front +Z. `hub` is where the coupling sits, in that frame; `model.at` is where the
// downloaded set's origin goes (on its plinth).
const P101_AT = [P101_X, 0, 0]
const P202_AT = [P202_X, 0, BW_Z]
const P302_AT = [P302_X, P302_TOP, SKID_Z]
const COUPLING_AT = [PUMP_MODEL.couplingX, PUMP_SHAFT, 0]
// P-302's motor stands vertical; its fan, under the cowl cut from the model, turns about +Y. Pump-local, its origin
// on the middle of the pump's base.
const P302_FAN = [-0.039, 0.45, 0.097]
// its dosing head's middle, pump-local (the suction valve below it, the discharge valve above)
const P302_HEAD = [-0.2, 0.2, 0.14]
const PUMPS = {
  P101: {
    k: 1,
    yaw: 0,
    at: P101_AT,
    model: { asset: 'pumpSet', at: [0, PUMP_PLINTH, 0] },
    hub: COUPLING_AT,
    guard: { shape: { kind: 'box', size: [0.19, 0.13, 0.13] }, at: COUPLING_AT },
    station: [P101_X + 0.62, 0.3],
    collider: { size: [1.0, 0.62, 0.38], at: [0, 0.31, 0] },
  },
  P202: {
    k: P202_K,
    yaw: PI,
    at: P202_AT,
    model: { asset: 'pumpSet', at: [0, PUMP_PLINTH, 0] },
    hub: COUPLING_AT,
    guard: { shape: { kind: 'box', size: v8([0.19 * P202_K, 0.13 * P202_K, 0.13 * P202_K]) }, at: COUPLING_AT },
    station: [r8(P202_X - 0.62 * P202_K), BW_Z + 0.45],
    collider: { size: [1.0, 0.62, 0.38], at: [0, 0.31, 0] },
  },
  P302: {
    k: 1,
    yaw: 0,
    at: P302_AT,
    model: { asset: 'meteringPump', at: [0, 0, 0] },
    hub: P302_FAN,
    axis: [0, 1, 0],
    // the fan cowl, smoked so the fan shows through
    guard: { shape: { kind: 'cylinder', radius: 0.074, height: 0.1 }, at: P302_FAN, look: { color: [0.1, 0.11, 0.13], opacity: 0.45, outline: [0.3, 0.32, 0.35] } },
    // on top of the control unit, beside its status LEDs
    lamp: v8([P302_X + 0.118, P302_TOP + 0.553, SKID_Z - 0.017]),
    lampRotation: [0, 0, 0],
    collider: { size: [0.44, r8(P302_TOP + 0.55), 0.46], at: [0, r8(0.275 - P302_TOP / 2), 0] },
  },
}

// Pump-local ends of the suction and discharge pipework: the suction reducer's small end (DN50) and the top of the
// mating flange bolted to the discharge flange.
const REDUCER_LEN = 0.11
const PUMP_SUCTION_END = [r8(PUMP_MODEL.suctionX - 0.02 - REDUCER_LEN), PUMP_SHAFT, 0]
const PUMP_DISCHARGE_END = [PUMP_MODEL.dischargeX, r8(PUMP_PLINTH + PUMP_MODEL.dischargeTop + 0.02), 0]

// The nozzles and run ends the piping and the valves share, part-local.
const N = (() => {
  const t101Out = [T101_X + T101_R + 0.011, PUMP_SHAFT, 0]
  // the pipe ends at the pumps: the suction line's reducer and the discharge riser's mating flange (pumpNozzles)
  const p101Suction = placeLocal(PUMP_SUCTION_END, 1, 0, P101_AT)
  const p101Discharge = placeLocal(PUMP_DISCHARGE_END, 1, 0, P101_AT)
  const shaft202 = PUMP_SHAFT * P202_K
  const p202Suction = placeLocal(PUMP_SUCTION_END, P202_K, PI, P202_AT)
  const p202Discharge = placeLocal(PUMP_DISCHARGE_END, P202_K, PI, P202_AT)
  return {
    t101Out,
    t101In: [T101_X - T101_R - 0.011, PLINTH_H + T101_H - 0.18, 0],
    p101Suction,
    p101Discharge,
    f201In: [F201_X - F201_R - 0.03, 1.95, 0],
    f201Out: [F201_X + F201_R + 0.03, 0.82, 0],
    f201BwIn: [F201_X - 0.22, 0.62, 0.36],
    f201BwOut: [F201_X, 1.98, F201_R + 0.03],
    t301In: [T301_X - t301HalfChord(0), PLINTH_H + T301_H - 0.25, 0],
    // into the side where the backwash line meets the shell, else out of the front and round to it
    t301BwOut: Math.abs(BW_Z - T301_Z) < T301_RO - 0.25 ? [T301_X - t301HalfChord(BW_Z), shaft202, BW_Z] : [T301_X, shaft202, T301_Z + T301_RO],
    t301Demand: [T301_X + t301HalfChord(0), PUMP_SHAFT, 0],
    p202Suction,
    p202Discharge,
    shaft202,
    tundish: [XV202_X, 0, 0.9],
  }
})()

// Every pipe run: corner points (bends are rounded), radius, and the material it is drawn in.
const RUNS = (() => {
  const s = N
  const runs = {
    rawIn: { pts: [[SLAB.x0 + 0.05, 0.4, 0], [s.t101In[0] - 0.35, 0.4, 0], [s.t101In[0] - 0.35, s.t101In[1], 0], s.t101In], r: PIPE_R, mat: 'pipeRaw' },
    suction: { pts: [s.t101Out, s.p101Suction], r: PIPE_R, mat: 'pipeRaw' },
    discharge: { pts: [s.p101Discharge, [s.p101Discharge[0], 1.15, 0], [F201_X - F201_R - 0.3, 1.15, 0], [F201_X - F201_R - 0.3, s.f201In[1], 0], s.f201In], r: PIPE_R, mat: 'pipeRaw' },
    filtered: { pts: [s.f201Out, [T301_RISER_X, s.f201Out[1], 0], [T301_RISER_X, s.t301In[1], 0], s.t301In], r: PIPE_R, mat: 'pipeClean' },
    toWaste: { pts: [[XV202_X, s.f201Out[1], 0], [XV202_X, s.f201Out[1], 0.82], [XV202_X, 0.32, 0.82]], r: PIPE_R, mat: 'pipeClean' },
    bwWaste: { pts: [s.f201BwOut, [F201_X, s.f201BwOut[1], 0.98], [XV202_X, s.f201BwOut[1], 0.98], [XV202_X, 0.32, 0.98]], r: BW_R, mat: 'pipeRaw' },
    bwSuction: {
      pts: s.t301BwOut[2] === BW_Z ? [s.t301BwOut, s.p202Suction] : [s.t301BwOut, [s.t301BwOut[0], s.shaft202, BW_Z], s.p202Suction],
      r: BW_R,
      mat: 'pipeClean',
    },
    bwSupply: { pts: [s.p202Discharge, [s.p202Discharge[0], 1.25, BW_Z], [s.f201BwIn[0], 1.25, BW_Z], [s.f201BwIn[0], 1.25, 0.8], [s.f201BwIn[0], s.f201BwIn[1], 0.8], s.f201BwIn], r: BW_R, mat: 'pipeClean' },
    demand: { pts: [s.t301Demand, [SLAB.x1 - 0.25, PUMP_SHAFT, 0], [SLAB.x1 - 0.25, 0.02, 0]], r: PIPE_R, mat: 'pipeClean' },
  }
  return runs
})()

// Inline items on the runs: where along which run, for the flanges, the valves and the spools.
const XV101_AT = [RUNS.rawIn.pts[1][0] - 0.45, 0.4, 0]
const XV201_AT = [0.05, N.f201Out[1], 0]
const XV202_AT = [XV202_X, N.f201Out[1], 0.42]
const FT101_AT = [-2.05, 1.15, 0]
// Each centrifugal pump's discharge riser, pump-local: a gauge tapping just above the mating flange, its gauge out to
// the suction side, then the isolating valve.
const TAP_DY = 0.05
const TAP_OUT = 0.15
const RISER_VALVE_DY = 0.1
const RISER_TAP = [PUMP_DISCHARGE_END[0], r8(PUMP_DISCHARGE_END[1] + TAP_DY), 0]
const RISER_GAUGE = [r8(PUMP_DISCHARGE_END[0] - TAP_OUT), r8(PUMP_DISCHARGE_END[1] + TAP_DY + 0.008), 0]
// the filter's inlet and outlet gauges, on short necks off the pipe tops
const F201_GAUGES = [[N.f201In[0] - 0.12, N.f201In[1] + PIPE_R, 0], [N.f201Out[0] + 0.1, N.f201Out[1] + PIPE_R, 0]]
const GAUGE_NECK = 0.05
// LCP-01's stand: two posts behind the panel, the panel's back face on them
const LCP_BACK = r8(LCP[2] - 0.098)

/**
 * The plant's rig: every link the step code moves or lights, the water columns, the glass the windows show, the
 * downloaded models (tanks, pump sets, hand valves, gauges, the local control panel), the tag plates and the
 * colliders.
 * In: nothing (the layout is fixed by WTP). Out: { links, joints, bounds }.
 */
export function plantRig() {
  const t101 = tankRig('t101', T101_X, 0, T101_R, T101_H, RAW_WATER, PLINTH_H, { inset: 0.006, color: GLASS, opacity: 0.22 })
  // the downloaded tank, its sight window cut through the front (ASSETS.md); painted white over a faint brushed grain
  t101.links.push({ name: 't101Tank', shape: { kind: 'mesh', asset: 'tankT101', material: 'tankWhite' }, offset: [T101_X, PLINTH_H, 0] })
  const t301 = tankRig('t301', T301_X, T301_Z, T301_R, T301_H, CLEAN_WATER, PLINTH_H, { inset: 0.01, color: GLASS, opacity: 0.22 })
  // T-302's natural HDPE wall is the downloaded tank, translucent, so the rig's own glass is not drawn
  const t302 = tankRig('t302', T302_X, SKID_Z, T302_R, T302_H, HYPO, T302_BASE, { inset: 0.008, color: [0.92, 0.9, 0.78], opacity: 0.42, hidden: true })
  t302.links.push({ name: 't302Tank', shape: { kind: 'mesh', asset: 'tankT302' }, offset: [T302_X, T302_BASE, SKID_Z] })
  const p101 = pumpRig('P101', PUMPS.P101)
  const p202 = pumpRig('P202', PUMPS.P202)
  const p302 = pumpRig('P302', PUMPS.P302)
  const f201 = [
    { name: 'f201Body', shape: { kind: 'cylinder', radius: F201_R, height: 2.2 }, offset: [F201_X, 1.1, 0], hidden: true },
    // the tank walls, solid to the walking pilot (the shells and water are drawn only)
    { name: 't101Wall', shape: { kind: 'cylinder', radius: r8(T101_R + 0.01), height: T101_H }, offset: [T101_X, r8(PLINTH_H + T101_H / 2), 0], hidden: true },
    { name: 't301Wall', shape: { kind: 'cylinder', radius: r8(T301_RO), height: T301_H }, offset: [T301_X, r8(PLINTH_H + T301_H / 2), T301_Z], hidden: true },
  ]
  const valves = [
    handValve('hv101', [N.t101Out[0] + 0.06, PUMP_SHAFT, 0], '+x'),
    handValve('hv102', [N.p101Discharge[0], N.p101Discharge[1] + RISER_VALVE_DY, 0], '+y'),
    handValve('hv202', [N.p202Discharge[0], N.p202Discharge[1] + RISER_VALVE_DY * P202_K, BW_Z], '+y', 1.12),
    handValve('hv203', [N.p202Suction[0] + 0.1 + GATE_VALVE_LEN * 1.12, N.shaft202, BW_Z], '-x', 1.12),
    handValve('hv301', [N.t301Demand[0] + 0.12, PUMP_SHAFT, 0], '+x'),
    // the local gauges: each pump's discharge, the filter's inlet and outlet
    gauge('pi101', placeLocal(RISER_GAUGE, 1, 0, P101_AT)),
    gauge('pi202', placeLocal(RISER_GAUGE, P202_K, PI, P202_AT)),
    gauge('pi201', [F201_GAUGES[0][0], F201_GAUGES[0][1] + GAUGE_NECK, 0]),
    gauge('pi203', [F201_GAUGES[1][0], F201_GAUGES[1][1] + GAUGE_NECK, 0]),
    { name: 'lcp', shape: { kind: 'mesh', asset: 'lcp' }, offset: v8([LCP[0], LCP_BOTTOM, LCP_BACK]) },
    { name: 'lcpBody', shape: { kind: 'box', size: [0.64, r8(LCP_BOTTOM + 0.7), 0.3] }, offset: v8([LCP[0], (LCP_BOTTOM + 0.7) / 2, LCP[2]]), hidden: true },
  ]
  const front = (r) => r + 0.03
  const labels = [
    plate('lblT101', 'T-101', [T101_X, PLINTH_H + T101_H - 0.25, front(T101_R + 0.011)]),
    plate('lblP101', 'P-101', [PUMPS.P101.station[0], 1.36, PUMPS.P101.station[1] + 0.05], [0.24, 0.07]),
    plate('lblF201', 'F-201', [F201_X - 0.22, 2.0, front(F201_R) - 0.05]),
    plate('lblP202', 'P-202', [PUMPS.P202.station[0], 1.36, PUMPS.P202.station[1] + 0.05], [0.24, 0.07]),
    // on the roof slab's front edge, above the window
    plate('lblT301', 'T-301', [T301_X, PLINTH_H + T301_H + 0.09, r8(T301_Z + T301_RO + 0.07)], [0.5, 0.14]),
    plate('lblT302', 'T-302', [T302_X, T302_BASE + 0.5, SKID_Z + T302_RO + 0.012], [0.24, 0.07]),
    // on the front edge of the pump's stand
    plate('lblP302', 'P-302', [P302_X, P302_TOP - 0.05, SKID_Z + 0.252], [0.2, 0.06]),
    plate('lblXV101', 'XV-101', [XV101_AT[0], 0.72, 0.1], [0.2, 0.06]),
    plate('lblXV201', 'XV-201', [XV201_AT[0], 1.14, 0.1], [0.2, 0.06]),
    plate('lblXV202', 'XV-202', [XV202_AT[0] + 0.2, 1.14, XV202_AT[2]], [0.2, 0.06]),
    plate('lblLT101', 'LT-101', [T101_X + 0.25, PLINTH_H + T101_H + 0.33, 0.075], [0.2, 0.06]),
    plate('lblLT301', 'LT-301', [T301_X - T301_R * 0.5, PLINTH_H + T301_H + 0.51, T301_Z + 0.075], [0.2, 0.06]),
    plate('lblLT302', 'LT-302', [T302_X + 0.12, T302_BASE + T302_TOP + 0.3, SKID_Z + 0.08], [0.2, 0.06]),
    plate('lblFT101', 'FT-101', [FT101_AT[0], 1.5, 0.08], [0.2, 0.06]),
    plate('lblPT101', 'PT-101', [N.p101Discharge[0] + 0.02, 1.45, 0.16], [0.2, 0.06]),
    plate('lblTT101', 'TT-101', [N.t101Out[0] + 0.55, 0.66, 0.06], [0.2, 0.06]),
    plate('lblDPT201', 'DPT-201', [F201_X + 0.3, 1.62, F201_R + 0.16], [0.22, 0.06]),
    plate('lblAIT201', 'AIT-201', [0.45, 1.5, -0.24], [0.22, 0.06]),
    plate('lblAIT301', 'AIT-301 / AIT-302', [N.t301Demand[0] + 0.75, 1.75, 0.82], [0.42, 0.07]),
    // on the stand's crossbar, under the panel
    plate('lblLCP', 'LCP-01', [LCP[0], LCP_BOTTOM - 0.12, r8(LCP_BACK + 0.003)], [0.3, 0.08]),
  ]
  const top = PLINTH_H + Math.max(T101_H + 0.55, T301_H + 1.25)
  return {
    links: [...t101.links, ...t301.links, ...t302.links, ...p101.links, ...p202.links, ...p302.links, ...f201, ...valves, ...labels],
    joints: [...t101.joints, ...t301.joints, ...t302.joints, p101.joint, p202.joint, p302.joint],
    bounds: { length: r8(SLAB.x1 - SLAB.x0), width: r8(SLAB.z1 - SLAB.z0), top: r8(top), centerX: r8((SLAB.x0 + SLAB.x1) / 2), centerZ: r8((SLAB.z0 + SLAB.z1) / 2) },
  }
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

// The package materials plantGeometry draws in. Textured ones sample their albedo triplanar, so the builder's UVs
// (not in metres) never stretch them; the painted ones are flat PBR, as new equipment is.
export const PLANT_MATERIALS = [
  { id: 'stainless', albedo: 'texStainless', triplanar: { space: 'object', scale: 1.5, boost: 1.1 }, metalness: 0.85, roughness: 0.32 },
  { id: 'concrete', albedo: 'texConcrete', triplanar: { space: 'world', scale: 0.6 }, metalness: 0, roughness: 0.92 },
  // T-101's paint: the downloaded tank carries a flat white, given here a faint brushed grain
  { id: 'tankWhite', albedo: 'texStainless', triplanar: { space: 'object', scale: 1.2, boost: 1.35 }, color: [0.95, 0.95, 0.94], metalness: 0.05, roughness: 0.45 },
  { id: 'concreteWall', albedo: 'texConcrete', triplanar: { space: 'world', scale: 0.45, boost: 1.12 }, metalness: 0, roughness: 0.9 },
  { id: 'galv', albedo: 'texStainless', triplanar: { space: 'object', scale: 3 }, color: [0.78, 0.8, 0.8], metalness: 0.7, roughness: 0.55 },
  { id: 'alu', albedo: 'texStainless', triplanar: { space: 'object', scale: 4 }, color: [0.9, 0.92, 0.95], metalness: 0.6, roughness: 0.4 },
  { id: 'pipeRaw', color: [0.2, 0.32, 0.18], metalness: 0.25, roughness: 0.5 },
  { id: 'pipeClean', color: [0.08, 0.22, 0.45], metalness: 0.25, roughness: 0.5 },
  { id: 'pumpBlue', color: [0.02, 0.1, 0.38], metalness: 0.35, roughness: 0.42 },
  { id: 'motor', color: [0.16, 0.19, 0.21], metalness: 0.4, roughness: 0.48 },
  { id: 'vessel', color: [0.32, 0.45, 0.55], metalness: 0.3, roughness: 0.45 },
  { id: 'black', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.55 },
  { id: 'white', color: [0.8, 0.8, 0.78], metalness: 0.05, roughness: 0.5 },
  { id: 'red', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'green', color: [0.02, 0.4, 0.06], metalness: 0.2, roughness: 0.45 },
  { id: 'yellow', color: [0.85, 0.6, 0.02], metalness: 0.15, roughness: 0.5 },
  { id: 'hdpe', color: [0.85, 0.84, 0.75], metalness: 0, roughness: 0.6 },
  { id: 'sand', color: [0.55, 0.43, 0.25], metalness: 0, roughness: 0.95 },
  { id: 'water', color: [0.08, 0.25, 0.4], metalness: 0.1, roughness: 0.1 },
  { id: 'grate', color: [0.12, 0.12, 0.12], metalness: 0.5, roughness: 0.6 },
]

/**
 * The drawn plant: every static piece, in buckets by material, plus the parts that turn with each pump's hub.
 * In: the geometry builder. Out: MeshPart[]. Rerun on a param edit only; it reads no params.
 */
export function plantGeometry(g) {
  const B = {}
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, v8(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const box = (mat, s, c) => put(mat, g.box(v8(s), v8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(v8(s), v8(c), b ?? 0.006))
  const flange = (p, axis, r) => cyl('galv', r ?? FLANGE_R, 0.02, p, axis, 20)
  const hub = []

  slab(box)
  vesselT101(g, put, cyl, box)
  clearWell(g, put, cyl, box, bbox)
  filter(g, put, cyl, box)
  dosingSkid(g, put, cyl, box)
  for (const [name, spec] of Object.entries(PUMPS)) {
    if (name === 'P302') hub.push(...dosingPump(g, put, cyl, box, bbox, name, spec))
    else hub.push(...centrifugalPump(g, put, cyl, box, bbox, name, spec))
  }
  piping(g, put)
  valvesAndInstruments(g, put, cyl, box, bbox, flange)
  lcpStand(box)

  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  return parts.concat(hub)
}

/** The concrete floor slab and its edge: one surface the plant stands on, kerbed round its edge. */
function slab(box) {
  const { x0, x1, z0, z1 } = SLAB
  box('concrete', [x1 - x0, 0.03, z1 - z0], [(x0 + x1) / 2, 0.015, (z0 + z1) / 2])
  // a kerb along the edge, the bund a chemical and water plant floor has
  const k = 0.1
  box('concrete', [x1 - x0, 0.08, k], [(x0 + x1) / 2, 0.04, z0 + k / 2])
  box('concrete', [x1 - x0, 0.08, k], [(x0 + x1) / 2, 0.04, z1 - k / 2])
  box('concrete', [k, 0.08, z1 - z0 - 2 * k], [x0 + k / 2, 0.04, (z0 + z1) / 2])
  box('concrete', [k, 0.08, z1 - z0 - 2 * k], [x1 - k / 2, 0.04, (z0 + z1) / 2])
  // floor gullies with grates under the drain points: the filter-to-waste tundish and the two overflows
  for (const p of [[XV202_X, 0.9], [T101_X, -T101_R - 0.35], [T301_X + T301_R * 0.6, T301_Z - T301_RO * 0.8 - 0.35]]) {
    box('grate', [0.3, 0.012, 0.3], [p[0], 0.031, p[1]])
  }
}

/**
 * A vertical tank shell with a front sight window: a wall of `wall` thickness with a tall window cut through its
 * front, so the water column (a rig link) shows its true level, and a level scale beside the window.
 * In: the builder, centre x/z, inner radius, wall, base y, height, window width. Out: the shell (closed solid).
 */
function windowedShell(g, x, z, ri, wall, base, height, win) {
  const ro = ri + wall
  return g.subtract(
    g.cylinder(ro, height, v8([x, base + height / 2, z]), { segments: 56 }),
    g.cylinder(ri, height + 0.02, v8([x, base + height / 2, z]), { segments: 56 }),
    g.box(v8([win, height - 0.16, ro + 0.1]), v8([x, base + height / 2, z + (ro + 0.1) / 2])),
  )
}

/** The scale marks beside a window: a tick every tenth of the height, a longer one every half. */
function levelScale(put, g, x, z, ro, base, height, win) {
  const xs = x + win / 2 + 0.035
  const zs = z + Math.sqrt(Math.max(0, ro * ro - (xs - x) ** 2)) + 0.004
  for (let i = 0; i <= 10; i++) {
    const w = i % 5 === 0 ? 0.07 : 0.04
    put('black', g.box(v8([w, 0.008, 0.006]), v8([xs + w / 2 - 0.01, base + 0.08 + ((height - 0.16) * i) / 10, zs])))
  }
}

/**
 * T-101, the raw water tank: the downloaded tank (a rig link) on a concrete plinth, with what the plant adds to it:
 * a stainless frame round its cut sight window and a level scale beside it, a roof manway, a vent, the radar's
 * nozzle, a caged access ladder, the overflow and the process nozzles.
 */
function vesselT101(g, put, cyl, box) {
  const x = T101_X
  const ro = T101_R + 0.01
  const top = PLINTH_H + T101_H
  put('concrete', g.lathe([[0, 0], [T101_R + 0.12, 0], [T101_R + 0.12, PLINTH_H - 0.02], [T101_R + 0.1, PLINTH_H], [0, PLINTH_H]], { segments: 48, center: [x, 0, 0] }))
  windowFrame(g, put, box, x, ro, T101_WIN)
  levelScale(put, g, x, 0, ro, PLINTH_H, T101_H, T101_WIN.width + 0.1)
  // roof manway and its cover, a vent with a mesh-capped gooseneck
  cyl('stainless', 0.2, 0.06, [x - 0.18, top + 0.03, -0.12])
  cyl('stainless', 0.22, 0.02, [x - 0.18, top + 0.07, -0.12])
  vent(g, put, [x + 0.25, top, -0.2], 0.04)
  // a caged ladder up the front, left of the window, past the roof to a handhold
  const lx = x - 0.45
  ladder(g, put, box, [lx, 0, r8(Math.sqrt(ro * ro - 0.45 * 0.45) + 0.2)], top + 1.0)
  // overflow: a side nozzle at the top dropping to the floor gully behind
  const ov = [x, top - 0.12, -ro]
  put('pipeRaw', g.sweep(circle(PIPE_R), bendPath([ov, [x, ov[1], -T101_R - 0.35], [x, 0.12, -T101_R - 0.35]], BEND), { caps: true, frame: 'transport' }))
  cyl('galv', FLANGE_R, 0.02, [x, ov[1], -ro - 0.06], 'z')
  // nozzles where the piping meets the shell
  nozzle(g, put, cyl, N.t101Out, 'x', 1)
  nozzle(g, put, cyl, N.t101In, 'x', -1)
}

/**
 * A stainless frame round a sight window cut in a round shell's front: two upright angles and a curved sill and
 * head. In: the builder, bucket helpers, the tank's x, the shell's outer radius, the window { width, y0, y1 }.
 * Example: T-101's frame hides the ragged cut the window left in the downloaded tank's wall.
 */
function windowFrame(g, put, box, x, ro, win) {
  const half = win.width / 2
  const zs = Math.sqrt(ro * ro - half * half)
  for (const s of [-1, 1]) box('stainless', [0.05, win.y1 - win.y0 + 0.05, 0.012], [x + s * (half + 0.012), (win.y0 + win.y1) / 2, zs + 0.006])
  const arc = []
  for (let i = 0; i <= 12; i++) {
    const a = Math.asin((half + 0.035) / (ro + 0.006)) * (i / 6 - 1)
    arc.push([x + (ro + 0.006) * Math.sin(a), 0, (ro + 0.006) * Math.cos(a)])
  }
  for (const y of [win.y0, win.y1]) put('stainless', g.sweep([[-0.025, -0.006], [0.025, -0.006], [0.025, 0.006], [-0.025, 0.006]], arc.map((p) => v8([p[0], y, p[2]])), { caps: true, frame: 'transport' }))
}

/** A shell nozzle: a short stub out of the wall ending in a flange. In: the end point, axis, and which way is out. */
function nozzle(g, put, cyl, p, axis, sign, r) {
  const i = { x: 0, y: 1, z: 2 }[axis]
  const a = p.slice()
  a[i] -= sign * 0.06
  const c = lerp3(a, p, 0.5)
  cyl('stainless', r ?? PIPE_R + 0.002, 0.08, c, axis)
  const f = p.slice()
  f[i] += sign * 0.01
  cyl('galv', FLANGE_R, 0.02, f, axis)
}

/** A gooseneck vent: a riser turned down 180 degrees, capped with an insect screen. */
function vent(g, put, p, r) {
  const path = bendPath([p, [p[0], p[1] + 0.25, p[2]], [p[0] + 0.12, p[1] + 0.25, p[2]], [p[0] + 0.12, p[1] + 0.1, p[2]]], 0.05)
  put('stainless', g.sweep(circle(r, 14), path, { caps: true, frame: 'transport' }))
  put('grate', g.cylinder(r + 0.008, 0.03, v8([p[0] + 0.12, p[1] + 0.09, p[2]]), { segments: 14 }))
}

/**
 * T-301, the clear-well: a covered concrete reservoir sized from WTP, a front sight window cut through the wall,
 * a roof slab with an access hatch and vents, a cage ladder up the front, and an overflow to the floor gully.
 */
function clearWell(g, put, cyl, box, bbox) {
  const x = T301_X
  const zc = T301_Z
  const ri = T301_R + 0.006
  const ro = T301_R + T301_WALL
  const top = PLINTH_H + T301_H
  const win = T301_WIN
  put('concrete', g.lathe([[0, 0], [ro + 0.15, 0], [ro + 0.15, PLINTH_H - 0.03], [ro + 0.12, PLINTH_H], [0, PLINTH_H]], { segments: 64, center: [x, 0, zc] }))
  put('concreteWall', windowedShell(g, x, zc, ri, ro - ri, PLINTH_H, T301_H, win))
  levelScale(put, g, x, zc, ro, PLINTH_H, T301_H, win)
  // the window frame, stainless angles down both cut edges
  for (const s of [-1, 1]) {
    const xs = x + (s * win) / 2
    const zs = Math.sqrt(ro * ro - (win / 2) ** 2)
    box('stainless', [0.03, T301_H - 0.12, 0.04], [xs + s * 0.012, PLINTH_H + T301_H / 2, zc + zs + 0.01])
  }
  // the roof slab, a little proud of the wall, with a drip edge
  put('concreteWall', g.lathe([[0, top], [ro + 0.06, top], [ro + 0.06, top + 0.18], [0, top + 0.18]], { segments: 64, center: [x, 0, zc] }))
  const roof = top + 0.18
  // access hatch: a galvanised frame and a lid with a hasp, near the front
  const hx = x + Math.min(0.5, T301_R * 0.35)
  const hz = zc + Math.min(T301_R * 0.45, 1.0)
  bbox('galv', [0.8, 0.06, 0.8], [hx, roof + 0.03, hz], 0.008)
  bbox('galv', [0.72, 0.03, 0.72], [hx, roof + 0.075, hz], 0.006)
  box('black', [0.1, 0.02, 0.03], [hx, roof + 0.1, hz + 0.33])
  // two vents
  vent(g, put, [x - T301_R * 0.4, roof, zc - T301_R * 0.4], 0.06)
  vent(g, put, [x + T301_R * 0.45, roof, zc - T301_R * 0.3], 0.06)
  // a cage ladder from the plinth to the roof beside the window, with a handrail round the hatch side
  const lx = x + win / 2 + 0.55
  const lz = zc + Math.sqrt(Math.max(0, ro * ro - (lx - x) ** 2)) + 0.2
  if (lx < x + ro - 0.2) ladder(g, put, box, [lx, PLINTH_H, lz], roof + 1.0)
  // overflow: a side nozzle near the top, down the back to a floor gully
  const ox = x + T301_R * 0.6
  const oz = zc - Math.sqrt(Math.max(0, ro * ro - (ox - x) ** 2))
  const gz = zc - ro * 0.8 - 0.35
  put('pipeClean', g.sweep(circle(BW_R), bendPath([[ox, top - 0.15, oz + 0.05], [ox, top - 0.15, gz], [ox, 0.12, gz]], BEND), { caps: true, frame: 'transport' }))
  // nozzles
  nozzle(g, put, cyl, N.t301In, 'x', -1)
  nozzle(g, put, cyl, N.t301Demand, 'x', 1)
  if (N.t301BwOut[2] === BW_Z) nozzle(g, put, cyl, N.t301BwOut, 'x', -1, BW_R + 0.002)
  else nozzle(g, put, cyl, N.t301BwOut, 'z', 1, BW_R + 0.002)
}

/** A fixed ladder with a safety cage: two rails, rungs every 0.3 m, hoops from 2.2 m up. */
function ladder(g, put, box, base, topY) {
  const [x, y0, z] = base
  for (const s of [-1, 1]) box('galv', [0.05, topY - y0, 0.012], [x + s * 0.22, (y0 + topY) / 2, z])
  for (let y = y0 + 0.3; y < topY - 0.9; y += 0.3) put('galv', g.cylinder(0.012, 0.44, v8([x, y, z]), { axis: 'x', segments: 8 }))
  // stand-off brackets back to the wall
  for (let y = y0 + 0.5; y < topY - 1; y += 1.2) for (const s of [-1, 1]) box('galv', [0.03, 0.03, 0.2], [x + s * 0.22, y, z - 0.1])
  for (let y = y0 + 2.2; y < topY; y += 0.7) {
    const hoop = []
    for (let i = 0; i <= 12; i++) {
      const a = (PI * i) / 12
      hoop.push([x + 0.36 * Math.cos(a), y, z + 0.36 * Math.sin(a)])
    }
    put('galv', g.sweep(circle(0.01, 8), hoop.map(v8), { caps: true, frame: 'transport' }))
  }
}

/** F-201, the pressure sand filter: a painted vessel with 2:1 heads on three legs, sight glasses and a manway. */
function filter(g, put, cyl, box) {
  const x = F201_X
  const R = F201_R
  const [yb, yt] = F201_SHELL
  const prof = [[0, yb - F201_HEAD]]
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * (PI / 2)
    prof.push([r8(R * Math.sin(t)), r8(yb - F201_HEAD * Math.cos(t))])
  }
  prof.push([R, yt])
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * (PI / 2)
    prof.push([r8(R * Math.cos(t)), r8(yt + F201_HEAD * Math.sin(t))])
  }
  put('vessel', g.lathe(prof, { segments: 48, center: [x, 0, 0] }))
  // girth bands where the heads meet the shell
  for (const y of [yb, yt]) cyl('vessel', R + 0.008, 0.04, [x, y, 0], 'y', 48)
  // three pipe legs with base plates, on a concrete pad
  put('concrete', g.lathe([[0, 0], [R + 0.08, 0], [R + 0.08, 0.1], [0, 0.1]], { segments: 40, center: [x, 0, 0] }))
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 + (i * 2 * PI) / 3 + PI / 3
    const lx = x + 0.34 * Math.cos(a)
    const lz = 0.34 * Math.sin(a)
    cyl('vessel', 0.035, yb - 0.1, [lx, (yb + 0.1) / 2, lz], 'y', 14)
    box('galv', [0.14, 0.012, 0.14], [lx, 0.106, lz])
  }
  // top manway
  cyl('vessel', 0.14, 0.08, [x, yt + F201_HEAD + 0.02, 0])
  cyl('galv', 0.17, 0.03, [x, yt + F201_HEAD + 0.07, 0])
  // two round sight glasses on the front: the sand bed, and the water over it
  for (const [y, mat] of [[1.0, 'sand'], [1.7, 'water']]) {
    cyl('stainless', 0.085, 0.03, [x, y, R + 0.01], 'z', 24)
    cyl(mat, 0.065, 0.034, [x, y, R + 0.012], 'z', 24)
  }
  // nozzles
  nozzle(g, put, cyl, N.f201In, 'x', -1)
  nozzle(g, put, cyl, N.f201Out, 'x', 1)
  nozzle(g, put, cyl, N.f201BwIn, 'z', 1, BW_R + 0.002)
  nozzle(g, put, cyl, N.f201BwOut, 'z', 1, BW_R + 0.002)
  // a nameplate
  box('alu', [0.16, 0.1, 0.006], [x + 0.22, 1.35, Math.sqrt(R * R - 0.22 * 0.22) + 0.004])
}

/**
 * The hypochlorite skid behind T-301: a bunded tray, T-302 (a natural HDPE tank whose shell is the rig's translucent
 * link), its lid and fill cap, and the dosing pump's stand.
 */
function dosingSkid(g, put, cyl, box) {
  const z = SKID_Z
  const x0 = T302_X - T302_R - 0.15
  const x1 = P302_X + 0.35
  const zf = z + 0.45
  const zb = z - 0.45
  // the bund tray: a floor and four 0.25 m walls, chemical-resistant grey PE
  const cx = (x0 + x1) / 2
  const cz = (zf + zb) / 2
  box('hdpe', [x1 - x0, 0.03, zf - zb], [cx, 0.035, cz])
  box('hdpe', [x1 - x0, 0.25, 0.02], [cx, 0.15, zf])
  box('hdpe', [x1 - x0, 0.25, 0.02], [cx, 0.15, zb])
  box('hdpe', [0.02, 0.25, zf - zb], [x0, 0.15, cz])
  box('hdpe', [0.02, 0.25, zf - zb], [x1, 0.15, cz])
  // T-302 (the downloaded tank, a rig link) stands on a moulded base
  cyl('hdpe', T302_R + 0.03, T302_BASE - 0.05, [T302_X, (T302_BASE + 0.05) / 2, z], 'y', 32)
  const top = T302_BASE + T302_TOP
  // the stand for P-302, as wide and deep as the pump's feet
  box('galv', [0.46, 0.02, 0.48], [P302_X, P302_TOP - 0.01, z])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('galv', [0.03, P302_TOP - 0.05, 0.03], [P302_X + sx * 0.21, (P302_TOP + 0.05) / 2, z + sz * 0.22])
  // suction lance down through the tank's lid, over to the dosing head's foot valve; the dosing line out of its top
  const head = [P302_X + P302_HEAD[0], P302_TOP + P302_HEAD[1], z + P302_HEAD[2]]
  const lance = [T302_X + 0.1, top, z]
  put('white', g.sweep(circle(0.007, 8), bendPath([[lance[0], T302_BASE + 0.05, z], [lance[0], top + 0.15, z], [head[0] - 0.08, top + 0.15, z], [head[0] - 0.08, top + 0.15, head[2]], [head[0] - 0.08, head[1] - 0.06, head[2]], [head[0], head[1] - 0.06, head[2]]], 0.05), { caps: true, frame: 'transport' }))
  cyl('black', 0.04, 0.03, [lance[0], top + 0.012, z], 'y', 16)
  const out = [head[0], head[1] + 0.1, head[2]]
  // the dosing line rises beside the tank and drops through the roof to a lance near the inlet side
  const roof = PLINTH_H + T301_H + 0.18
  const dx = T301_X + Math.max(0.2, T301_RO - 0.45)
  put('white', g.sweep(circle(0.007, 8), bendPath([out, [out[0], roof + 0.35, out[2]], [out[0], roof + 0.35, T301_Z], [dx, roof + 0.35, T301_Z], [dx, roof + 0.02, T301_Z]], 0.06), { caps: true, frame: 'transport' }))
  cyl('stainless', 0.03, 0.05, [dx, roof + 0.025, T301_Z], 'y', 14)
}

/**
 * What the plant adds round a downloaded end-suction pump set: its concrete plinth, the suction reducer and the
 * flange mated to each pump flange, the discharge riser's gauge tapping, P-101's bearing accelerometer, and the
 * local control station on a post. In: the builder, the bucket helpers, its name and PUMPS spec.
 * Out: the hub MeshParts (the coupling and its marker), drawn in the hub link's own frame.
 * Example: centrifugalPump(g, put, cyl, box, bbox, 'P202', PUMPS.P202) for the backwash pump, 1.1 times P-101.
 */
function centrifugalPump(g, put, cyl, box, bbox, name, spec) {
  const { k, yaw, at } = spec
  const S = PUMP_SHAFT
  const M = PUMP_MODEL
  const L = {}
  const lput = (mat, d) => (L[mat] ??= []).push(d)
  const lc = (mat, r, h, c, axis, seg) => lput(mat, g.cylinder(r, h, c, { axis: axis ?? 'y', segments: seg ?? 20 }))
  // the plinth under the set's baseplate
  lput('concrete', g.bevelBox([1.0, PUMP_PLINTH, 0.38], [0, PUMP_PLINTH / 2, 0], 0.01))
  // suction: the flange bolted to the pump's, and a concentric reducer down to the DN50 line
  lc('galv', M.suctionR, 0.02, [M.suctionX - 0.01, S, 0], 'x', 28)
  lput('pipeRaw', g.lathe([[0, M.suctionX - 0.02], [0.05, M.suctionX - 0.02], [PIPE_R, M.suctionX - 0.02 - REDUCER_LEN], [0, M.suctionX - 0.02 - REDUCER_LEN]], { axis: 'x', segments: 24, center: [0, S, 0] }))
  // discharge: the flange bolted to the pump's, under the riser
  lc('galv', M.dischargeR, 0.02, [M.dischargeX, PUMP_PLINTH + M.dischargeTop + 0.01, 0], 'y', 24)
  // the gauge tapping: a half-inch nipple out of the riser and an elbow up to the gauge
  const tap = RISER_TAP
  lc('stainless', 0.008, TAP_OUT, [tap[0] - TAP_OUT / 2, tap[1], 0], 'x', 10)
  lc('stainless', 0.012, 0.02, [RISER_GAUGE[0], tap[1], 0], 'y', 10)
  // the bearing housing's vibration sensor (P-101's accelerometer)
  if (name === 'P101') {
    lc('stainless', 0.012, 0.04, [-0.12, S + 0.075, 0], 'y', 12)
    lc('black', 0.004, 0.08, [-0.12, S + 0.12, 0.03], 'z', 6)
  }
  // map the set into the plant (scale, turn, move)
  const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { scale: k, rotate: q, translate: at }))
  // local control station on a post at the motor end, facing the front: start, stop and the run lamp (a rig link)
  const [sx, sz] = spec.station
  box('galv', [0.04, 1.05, 0.04], [sx, 0.525, sz - 0.05])
  bbox('white', [0.13, 0.2, 0.08], [sx, 1.1, sz], 0.008)
  cyl('green', 0.012, 0.02, [sx - 0.03, 1.06, sz + 0.045], 'z', 16)
  cyl('red', 0.012, 0.02, [sx + 0.03, 1.06, sz + 0.045], 'z', 16)
  // the coupling, on the hub, in the gap cut for it: two half-couplings, the spacer, and a stripe that shows it turning
  const half = (x0, x1) => g.lathe([[0, x0], [0.045, x0], [0.045, x1], [0, x1]], { axis: 'x', segments: 24 })
  const coupling = g.transform(g.merge(half(-0.065, -0.022), half(0.018, 0.06), g.cylinder(0.018, 0.15, [0, 0, 0], { axis: 'x', segments: 12 })), { scale: k })
  const stripe = g.transform(g.box([0.1, 0.012, 0.014], [0, 0.046, 0]), { scale: k })
  return [
    { desc: coupling, material: 'stainless', link: `${name}Hub` },
    { desc: stripe, material: 'yellow', link: `${name}Hub` },
  ]
}

/**
 * What the plant adds to the downloaded metering pump (P-302, a rig link): the motor fan on the hub, turning about
 * the vertical motor's axis under the smoked cowl (the rig's guard), and the cowl's grille on top.
 * In: the builder, the bucket helpers, its name and PUMPS spec. Out: the hub MeshParts (the fan).
 */
function dosingPump(g, put, cyl, box, bbox, name, spec) {
  const fan = placeLocal(spec.hub, 1, 0, spec.at)
  cyl('grate', 0.07, 0.004, [fan[0], fan[1] + 0.051, fan[2]], 'y', 24)
  const blades = []
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3
    blades.push(g.transform(g.box([0.055, 0.03, 0.006], [0.037, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
  }
  return [{ desc: g.merge(...blades, g.cylinder(0.014, 0.034, [0, 0, 0], { segments: 14 })), material: 'yellow', link: `${name}Hub` }]
}

/** Every pipe run, with a flange pair wherever a run meets an inline item. */
function piping(g, put) {
  for (const run of Object.values(RUNS)) {
    put(run.mat, g.sweep(circle(run.r), bendPath(run.pts, run.r > PIPE_R ? BEND * 1.25 : BEND), { caps: true, frame: 'transport' }))
  }
  // pipe supports under the long overhead runs: a galvanised post with a U-bolt saddle
  const supports = [[-2.35, 1.15, 0], [-1.55, 1.15, 0.0], [F201_X + 0.6, 1.25, BW_Z], [P202_X - 1.0, 1.25, BW_Z], [T301_RISER_X - 0.25, 0.82, 0], [SLAB.x0 + 0.5, 0.4, 0]]
  for (const [x, y, z] of supports) {
    put('galv', g.box([0.05, y - PIPE_R - 0.02, 0.05], v8([x, (y - PIPE_R - 0.02) / 2, z])))
    put('galv', g.box([0.12, 0.01, 0.12], v8([x, 0.035, z])))
    put('galv', g.box([0.1, 0.012, 0.08], v8([x, y - PIPE_R - 0.014, z])))
  }
  // the drain tundish both waste lines fall into
  const [tx, , tz] = N.tundish
  put('galv', g.lathe([[0, 0.04], [0.04, 0.04], [0.14, 0.3], [0, 0.3]], { segments: 24, center: [tx, 0, tz] }))
  put('grate', g.cylinder(0.13, 0.006, v8([tx, 0.302, tz]), { segments: 24 }))
  put('galv', g.cylinder(0.035, 0.04, [tx, 0.02, tz], { segments: 14 }))
}

/**
 * The actuated valves (XV-101, XV-201, XV-202: wafer butterfly bodies with pneumatic rack-and-pinion actuators,
 * position indicators and solenoids), the flow, pressure and temperature transmitters, the level radars, the filter's
 * DP cell and the analysers. In: the builder and the bucket helpers.
 */
function valvesAndInstruments(g, put, cyl, box, bbox, flange) {
  // butterfly valves, the run along `axis`
  const xv = (p, axis) => {
    cyl('pumpBlue', 0.072, 0.05, p, axis, 24)
    const off = (d) => {
      const q = p.slice()
      q[{ x: 0, y: 1, z: 2 }[axis]] += d
      return q
    }
    flange(off(-0.035), axis)
    flange(off(0.035), axis)
    cyl('pumpBlue', 0.02, 0.1, [p[0], p[1] + 0.11, p[2]])
    box('galv', [0.09, 0.012, 0.09], [p[0], p[1] + 0.16, p[2]])
    const along = axis === 'x' ? [0.2, 0.08, 0.09] : [0.09, 0.08, 0.2]
    bbox('alu', along, [p[0], p[1] + 0.21, p[2]], 0.01)
    const ends = axis === 'x' ? [[0.012, 0.085, 0.095], 0.1, 'x'] : [[0.095, 0.085, 0.012], 0.1, 'z']
    for (const s of [-1, 1]) box('black', ends[0], ends[2] === 'x' ? [p[0] + s * ends[1], p[1] + 0.21, p[2]] : [p[0], p[1] + 0.21, p[2] + s * ends[1]])
    // limit switch box and its yellow dome
    bbox('black', [0.08, 0.05, 0.07], [p[0], p[1] + 0.275, p[2]], 0.006)
    cyl('yellow', 0.026, 0.03, [p[0], p[1] + 0.315, p[2]], 'y', 20)
    // solenoid valve on the actuator's front
    bbox('black', [0.04, 0.05, 0.03], [p[0] + (axis === 'x' ? 0.04 : 0.06), p[1] + 0.21, p[2] + (axis === 'x' ? 0.06 : 0.0)], 0.004)
  }
  xv(XV101_AT, 'x')
  xv(XV201_AT, 'x')
  xv(XV202_AT, 'z')

  // a transmitter head: a two-compartment housing on a neck, its display facing +Z
  const head = (p) => {
    cyl('white', 0.045, 0.1, p, 'z', 24)
    cyl('white', 0.048, 0.015, [p[0], p[1], p[2] + 0.05], 'z', 24)
    cyl('black', 0.034, 0.004, [p[0], p[1], p[2] + 0.06], 'z', 24)
    cyl('white', 0.048, 0.015, [p[0], p[1], p[2] - 0.05], 'z', 24)
    cyl('stainless', 0.01, 0.03, [p[0] + 0.05, p[1], p[2]], 'x', 10)
  }
  const neck = (from, to) => cyl('stainless', 0.012, Math.abs(to - from[1]), [from[0], (from[1] + to) / 2, from[2]])

  // FT-101: a magnetic flowmeter spool on the discharge run, converter on top
  cyl('pumpBlue', 0.075, 0.2, FT101_AT, 'x', 28)
  flange([FT101_AT[0] - 0.11, FT101_AT[1], 0], 'x')
  flange([FT101_AT[0] + 0.11, FT101_AT[1], 0], 'x')
  neck([FT101_AT[0], FT101_AT[1] + 0.07, 0], FT101_AT[1] + 0.2)
  head([FT101_AT[0], FT101_AT[1] + 0.24, 0.0])
  // PT-101 on the discharge just after the bend, with its isolating valve
  const pt = [N.p101Discharge[0] + 0.12, 1.15, 0]
  neck([pt[0], pt[1] + PIPE_R, 0], pt[1] + 0.18)
  cyl('red', 0.014, 0.05, [pt[0], pt[1] + 0.09, 0.02], 'z', 10)
  head([pt[0], pt[1] + 0.22, 0])
  // TT-101 in a thermowell on the suction line
  const tt = [N.t101Out[0] + 0.55, PUMP_SHAFT, 0]
  neck([tt[0], tt[1] + PIPE_R, 0], tt[1] + 0.12)
  cyl('white', 0.035, 0.07, [tt[0], tt[1] + 0.16, 0], 'y', 20)
  // LT-101 and LT-301: radar transmitters on roof nozzles
  const radar = (p) => {
    cyl('galv', 0.075, 0.02, [p[0], p[1] + 0.01, p[2]])
    cyl('stainless', 0.04, 0.1, [p[0], p[1] + 0.07, p[2]])
    head([p[0], p[1] + 0.17, p[2]])
  }
  radar([T101_X + 0.25, PLINTH_H + T101_H, 0])
  radar([T301_X - T301_R * 0.5, PLINTH_H + T301_H + 0.18, T301_Z])
  // LT-302: an ultrasonic sensor on the hypochlorite tank's lid
  const l302 = [T302_X + 0.12, T302_BASE + T302_TOP, SKID_Z]
  cyl('black', 0.035, 0.08, [l302[0], l302[1] + 0.04, l302[2]], 'y', 18)
  cyl('white', 0.045, 0.07, [l302[0], l302[1] + 0.12, l302[2]], 'y', 18)
  // DPT-201: a DP cell on a bracket on the filter's front, impulse lines up to the inlet and down to the outlet
  const dp = [F201_X + 0.3, 1.32, F201_R + 0.12]
  box('galv', [0.08, 0.2, 0.012], [dp[0], dp[1], dp[2] - 0.08])
  bbox('stainless', [0.09, 0.07, 0.07], [dp[0], dp[1] - 0.07, dp[2] - 0.03], 0.006)
  head([dp[0], dp[1] + 0.03, dp[2]])
  for (const [y, s] of [[1.9, 1], [0.86, -1]]) {
    const path = bendPath([[dp[0] + s * 0.03, dp[1] - 0.07, dp[2] - 0.03], [dp[0] + s * 0.03, y, dp[2] - 0.03], [dp[0] + s * 0.03, y, F201_R * 0.4]], 0.04)
    put('stainless', g.sweep(circle(0.005, 8), path, { caps: true, frame: 'transport' }))
  }
  // the necks the filter's inlet and outlet gauges (rig links) stand on
  for (const p of F201_GAUGES) neck(p, p[1] + GAUGE_NECK)
  // AIT-201: a turbidimeter on a stand behind the filtered-water line, fed by a sample tube
  analyserStand(g, put, box, bbox, [0.45, 0, -0.35], 1, [[0.45, 0.82, 0], 0.82])
  // AIT-301 / AIT-302: chlorine and pH analysers on a panel by the demand line
  analyserStand(g, put, box, bbox, [N.t301Demand[0] + 0.75, 0, 0.7], 2, [[N.t301Demand[0] + 0.75, PUMP_SHAFT, 0], PUMP_SHAFT])
}

/**
 * An analyser panel: a stainless backboard on two posts, `count` analyser housings with dark screens, and the sample
 * tube from the process line. In: the builder, buckets, the panel's foot, the analyser count, [tap point, tap y].
 */
function analyserStand(g, put, box, bbox, at, count, tap) {
  const [x, , z] = at
  const w = 0.3 + 0.3 * count
  for (const s of [-1, 1]) box('galv', [0.05, 1.6, 0.05], [x + (s * w) / 2, 0.8, z])
  box('stainless', [w + 0.1, 0.9, 0.012], [x, 1.1, z + 0.03])
  for (let i = 0; i < count; i++) {
    const cx = x - w / 2 + 0.3 * (i + 0.5) + 0.15
    bbox('white', [0.22, 0.28, 0.1], [cx, 1.2, z + 0.09], 0.01)
    box('black', [0.15, 0.09, 0.004], [cx, 1.26, z + 0.142])
    box('pumpBlue', [0.06, 0.15, 0.06], [cx, 0.86, z + 0.07])
  }
  // sample tube: up from the tap, across to the panel, into the first flow cell
  const [p, y] = tap
  const path = bendPath([[p[0], y + PIPE_R, p[2]], [p[0], y + 0.15, p[2]], [p[0], y + 0.15, z + 0.12], [x - w / 2 + 0.3, y + 0.15, z + 0.12], [x - w / 2 + 0.3, 0.8, z + 0.12]].filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1], q[2] - a[i - 1][2]) > 1e-6), 0.05)
  put('white', g.sweep(circle(0.006, 8), path, { caps: true, frame: 'transport' }))
}

/**
 * LCP-01's stand (the panel itself is the downloaded model on the rig): two galvanised posts behind it on a
 * concrete pad, a crossbar under the panel carrying its tag plate, and a rain hood over the top.
 * In: the box helper. Out: nothing; it adds to the buckets.
 */
function lcpStand(box) {
  const [x, , z] = LCP
  const zp = LCP_BACK - 0.03
  box('concrete', [0.7, 0.06, 0.36], [x, 0.03, z])
  for (const s of [-1, 1]) {
    box('galv', [0.05, LCP_BOTTOM + 0.75, 0.05], [x + s * 0.24, (LCP_BOTTOM + 0.75) / 2, zp])
    box('galv', [0.12, 0.01, 0.12], [x + s * 0.24, 0.065, zp])
  }
  box('galv', [0.6, 0.12, 0.02], [x, LCP_BOTTOM - 0.12, LCP_BACK - 0.01])
  box('galv', [0.68, 0.012, 0.3], [x, LCP_BOTTOM + 0.76, z + 0.02])
}

// re-exported for the part's own uses and tests
export const PLANT_LAYOUT = { T101_X, T301_X, T301_Z, F201_X, P101_X, P202_X, SKID_X, SKID_Z, SLAB }
