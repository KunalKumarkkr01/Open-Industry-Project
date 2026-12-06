// WTP-3 water treatment works: the drawn process equipment of ww.plant (docs/wtp3/contract.md §3, §9, §11.4), owned
// by the visuals workstream (W3). docs/wtp3/layout.md says what is drawn where and lists every rig name below.
//
// World metres, +X downstream, +Y up, +Z the front (the camera side); the part stands at the origin, so the positions
// are wwLayout.js's. The pump sets and metering pumps are downloaded models (examples/projects/water-works/ASSETS.md);
// the rest is drawn here. Every water level, impeller, coupling, the flocculator reel, the valve indicators, the air
// scour, the backwash and the run lamps follow the physics' frozen `view` (§11.4) in wwDriveEquipment.
//
// Rig names the step sets (stable; layout.md "Rig names"):
//   joints  <V>Level (water depth above the column's base, m) for V in T101, T102, T103, F201A, F201B, T301, T401, with
//           followers <V>Level<i>; <M>Impeller (rad) for the pumps, metering pumps and B-204's fan; M103Reel (rad);
//           <XV>Ind (rad, 0 shut ... pi/2 open) for every WW_VALVES entry; F201ABubbles1..3, F201BBubbles1..3 (m);
//           F201AFoam, F201BFoam (m)
//   lamps   <M>Run for every machine of view.running; F201AFoam, F201BFoam (the wash's churned surface)
//
// Every top-level name starts with ww / WW_ (wwEq / WW_EQ_ for this file's own), because the part's modules are joined
// into one scope when it is built (§11.3).

import { WW_ELEV, WW_EQUIPMENT, WW_NOZZLES, WW_PUMP_SETS, WW_VALVES } from './wwLayout.js'

const WW_EQ_PI = Math.PI
const wwEqR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(6))
const wwEqV8 = (p) => p.map(wwEqR8)

// ---- materials and assets ------------------------------------------------------------------------------------------

/** The equipment's downloaded models and textures (manifest `assets`), each logged in ASSETS.md. */
export const WW_EQUIPMENT_ASSETS = [
  { id: 'wwEqPumpSet', mime: 'model/gltf-binary', file: 'assets/0c68faa89faf455da614c763f68dbe2d615ff47dfbe09315253cc876064f3424.glb' },
  { id: 'wwEqMeteringPump', mime: 'model/gltf-binary', file: 'assets/421c00f6947e30c428088fc36116f56f04fbe8ebd40e8259fccd6149339ad35b.glb' },
  { id: 'wwEqPolyTank', mime: 'model/gltf-binary', file: 'assets/921c694e063cb0cf8f2bd438787609ba16296b74b6fd73b24c69ea0568aa6586.glb' },
  { id: 'wwEqTexMetal', mime: 'image/webp', file: 'assets/bc54b4db0869ee6de35e2b0f1bb7fbdc5f326d0eabee713d106325b3f2dc4d4f.webp' },
  { id: 'wwEqTexConcrete', mime: 'image/webp', file: 'assets/831e3ac59665567e144e9669f8922e3acb41198f83797d83d7a40c0ca22cab1b.webp' },
  // the pneumatic rack-and-pinion actuator with its NAMUR solenoid, modelled for this works (scripts/wtp/blender/ww_actuator.py)
  { id: 'wwEqActuator', mime: 'model/gltf-binary', file: 'assets/b46ec5916b66b81c6e36ce90611c373685b6c94caa44e935f8ce59453f6de261.glb' },
]

/**
 * The materials the equipment draws in (manifest `materials`), linear r,g,b. The textured ones sample their albedo
 * triplanar so the builder's UVs never stretch them; painted steel is flat PBR, as new plant is.
 */
export const WW_EQUIPMENT_MATERIALS = [
  { id: 'eqConcrete', albedo: 'wwEqTexConcrete', triplanar: { space: 'world', scale: 0.6 }, metalness: 0, roughness: 0.92 },
  { id: 'eqConcreteWall', albedo: 'wwEqTexConcrete', triplanar: { space: 'world', scale: 0.4, boost: 1.12 }, metalness: 0, roughness: 0.9 },
  { id: 'eqStainless', albedo: 'wwEqTexMetal', triplanar: { space: 'object', scale: 1.5, boost: 1.1 }, metalness: 0.85, roughness: 0.32 },
  { id: 'eqGalv', albedo: 'wwEqTexMetal', triplanar: { space: 'object', scale: 3 }, color: [0.76, 0.78, 0.78], metalness: 0.7, roughness: 0.55 },
  // the vessels' paint: T-101 and T-103 a light grey (RAL 7035) with a faint grain, the filter boxes a pale blue
  { id: 'eqTankPaint', albedo: 'wwEqTexMetal', triplanar: { space: 'object', scale: 1.2, boost: 1.3 }, color: [0.7, 0.72, 0.7], metalness: 0.05, roughness: 0.48 },
  { id: 'eqFilterPaint', color: [0.2, 0.34, 0.48], metalness: 0.3, roughness: 0.45 },
  { id: 'eqHoodPaint', color: [0.55, 0.57, 0.55], metalness: 0.12, roughness: 0.5 },
  { id: 'eqSteelGrey', color: [0.16, 0.17, 0.18], metalness: 0.5, roughness: 0.5 },
  { id: 'eqMotor', color: [0.16, 0.19, 0.21], metalness: 0.4, roughness: 0.48 },
  { id: 'eqPumpBlue', color: [0.02, 0.1, 0.38], metalness: 0.35, roughness: 0.42 },
  { id: 'eqYellow', color: [0.85, 0.58, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'eqHazard', pattern: { kind: 'stripes', colors: [[0.85, 0.6, 0.02], [0.015, 0.015, 0.015]], angle: 45 }, triplanar: { space: 'world', scale: 4 }, metalness: 0, roughness: 0.6 },
  { id: 'eqBlack', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.55 },
  { id: 'eqWhite', color: [0.82, 0.82, 0.8], metalness: 0.05, roughness: 0.5 },
  { id: 'eqRed', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'eqGreen', color: [0.02, 0.4, 0.06], metalness: 0.2, roughness: 0.45 },
  { id: 'eqHdpe', color: [0.82, 0.82, 0.76], metalness: 0, roughness: 0.6 },
  { id: 'eqBundCoat', color: [0.32, 0.34, 0.33], metalness: 0, roughness: 0.75 },
  { id: 'eqSand', color: [0.55, 0.43, 0.25], metalness: 0, roughness: 0.95 },
  { id: 'eqGravel', color: [0.3, 0.28, 0.25], metalness: 0, roughness: 0.95 },
  { id: 'eqBubble', color: [0.85, 0.92, 0.95], metalness: 0.1, roughness: 0.2 },
  { id: 'eqDark', color: [0.03, 0.035, 0.04], metalness: 0, roughness: 0.9 },
]

// ---- colours of the rig's own links (linear r,g,b) -----------------------------------------------------------------

const WW_EQ_RAW_WATER = [0.16, 0.15, 0.08]
const WW_EQ_FLOC_WATER = [0.2, 0.19, 0.12]
const WW_EQ_FILTER_WATER = [0.07, 0.2, 0.24]
const WW_EQ_CLEAN_WATER = [0.04, 0.2, 0.42]
const WW_EQ_ALUM = [0.62, 0.58, 0.42]
const WW_EQ_HYPO = [0.45, 0.55, 0.08]
const WW_EQ_GLASS = [0.75, 0.85, 0.9]
const WW_EQ_GUARD = [0.95, 0.55, 0.05]
const WW_EQ_LAMP_GREEN = [0.1, 1, 0.2]
const WW_EQ_INK = [0.03, 0.03, 0.05]
const WW_EQ_FOAM = [0.75, 0.8, 0.78]

// ---- the equipment's own dimensions --------------------------------------------------------------------------------

// vessels' steel shells: outer radius over the inner, nozzle stub length (wwLayout.js WW_NOZZLES)
const WW_EQ_SHELL = 0.01
const WW_EQ_STUB = 0.2
const WW_EQ_FILTER_STUB = 0.15
// T-101: inner radius 1.5 (21.2 m3 to the 3.0 overflow, §3.2), the roof's cone rise at the centre
const WW_EQ_T101 = { x: WW_EQUIPMENT.T101.at[0], z: WW_EQUIPMENT.T101.at[2], r: WW_EQUIPMENT.T101.d / 2, h: WW_EQUIPMENT.T101.h, coneRise: 0.15 }
// T-101's front sight window, and T-103's
const WW_EQ_T101_WIN = { width: 0.5, y0: 0.35, y1: 3.0 }
// T-103: inner radius 1.5, base on the clear-well roof, tank 4.8 tall; the reel (§3.3): tip radius 1.1, blades 0.15
// wide over 3.6 m; the drive on the bridge, its top about +9.3
const WW_EQ_T103 = { x: WW_EQUIPMENT.T103.at[0], z: WW_EQUIPMENT.T103.at[2], r: WW_EQUIPMENT.T103.d / 2, base: WW_EQUIPMENT.T103.at[1], h: WW_EQUIPMENT.T103.h }
const WW_EQ_T103_WIN = { width: 0.5, y0: 4.0, y1: 8.15 }
const WW_EQ_REEL = { tip: 1.1, bladeW: 0.15, y0: 4.15, y1: 7.75, innerR: 0.55 }
const WW_EQ_BRIDGE_Y = 8.55
// the filters: plenum 0.4, gravel 0.3, sand 0.7 (§3.4); wall 10 mm plate; the gullet at each box's west end, the two
// washwater troughs along x, their lip at +5.6 and 0.35 deep
const WW_EQ_FILTER = { wall: 0.012, plenumTop: 4.0, gravelTop: 4.3, sandTop: WW_ELEV.SAND_SURFACE, gulletW: 0.4, troughW: 0.3, troughDepth: 0.35, top: 7.8 }
const WW_EQ_FILTER_WIN = { width: 0.7, y0: 4.02, y1: 7.45 }
// the clear-well's west-wall windows, one per compartment (§9.2 T301_COMPARTMENTS)
const WW_EQ_T301_WIN = { width: 1.0, y0: 0.4, y1: 3.0 }
// the IBC (1000 l, 1.2 x 1.0 x 1.16) in its bund, and T-401 (the downloaded tank, scaled to 0.8 m across)
const WW_EQ_IBC = { x: -14.7, z: 4.0, w: 1.2, d: 1.0, pallet: 0.15, h: 1.16, bundFloor: 0.05 }
const WW_EQ_T401_SCALE = 1.22
const WW_EQ_T401_BASE = 0.12
// the downloaded pump set, at scale 1 (ASSETS.md): shaft height over the baseplate's underside, the coupling's x, the
// suction and discharge flanges
const WW_EQ_PUMP_MODEL = { shaft: 0.2161, suctionX: -0.4483, dischargeX: -0.358, dischargeTop: 0.4204, couplingX: 0.0475 }
// the metering pump's dosing head and its motor's fan, pump-local (origin on the middle of its base, front +Z)
const WW_EQ_DOSER_HEAD = [-0.2, 0.2, 0.14]
const WW_EQ_DOSER_FAN = [-0.039, 0.45, 0.097]
// shown rotation: a coupling or fan drawn at its true 1450-2900 rpm strobes at the frame rate, so it is shown at this
// many revolutions a second at full speed, still in proportion to the speed
const WW_EQ_SHOWN_REV_S = 3
// the flocculator reel's top speed, 7.8 rpm at 50 Hz (§3.3); shown at its true speed
const WW_EQ_REEL_RPM = 7.8
// the air scour's bubble rise, shown: a bubble crosses the water over the bed in this many seconds
const WW_EQ_BUBBLE_RISE_S = 1.6
const WW_EQ_BUBBLE_LAYERS = 3

/** The machines whose run lamp, impeller or fan the drive moves: view.speeds / view.running keys (§11.4). */
const WW_EQ_MACHINES = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep.
 * In: radius, facet count. Out: [up, width] pairs counter-clockwise. Example: wwEqTube(0.021) for a 42 mm handrail.
 */
function wwEqTube(r, n = 12) {
  const out = []
  for (let i = 0; i < n; i++) out.push([wwEqR8(r * Math.cos((2 * WW_EQ_PI * i) / n)), wwEqR8(r * Math.sin((2 * WW_EQ_PI * i) / n))])
  return out
}

/**
 * The unit quaternion of a member's frame: local +X along a direction, local +Y as near to up as the direction allows
 * (or toward +Z for a vertical member), so a stringer's depth stays in its vertical plane.
 * In: a direction [x, y, z] (any length). Out: [x, y, z, w]. Example: wwEqFrameQuat([0, 1, 0]) stands a member up.
 */
function wwEqFrameQuat(d) {
  const l = Math.hypot(d[0], d[1], d[2])
  const X = [d[0] / l, d[1] / l, d[2] / l]
  const ref = Math.abs(X[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]
  const k = ref[0] * X[0] + ref[1] * X[1] + ref[2] * X[2]
  const y0 = [ref[0] - k * X[0], ref[1] - k * X[1], ref[2] - k * X[2]]
  const ly = Math.hypot(...y0)
  const Y = y0.map((c) => c / ly)
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
  // the rotation matrix's columns are X, Y, Z: convert it to a quaternion
  const [m00, m10, m20] = X
  const [m01, m11, m21] = Y
  const [m02, m12, m22] = Z
  const tr = m00 + m11 + m22
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1)
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

/**
 * A straight member between two points: a box whose x runs from a to b, `size` [depth, width] in the member's own frame
 * (its local y, kept as near to up as it can be, and z). In: builder, a, b, size.
 * Out: a mesh description. Example: wwEqBeam(g, [0, 0, 0], [2, 1.5, 0], [0.2, 0.01]) for a stair stringer.
 */
function wwEqBeam(g, a, b, size) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(d[0], d[1], d[2])
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  return g.transform(g.box(wwEqV8([len, size[0], size[1]]), [0, 0, 0]), { rotate: wwEqFrameQuat(d), translate: wwEqV8(c) })
}

/**
 * A point of a set turned about +Y by `yaw`, scaled by k and moved to `at` (three.js's rotation.y convention).
 * In: the local point, scale, yaw (rad), the set's origin. Out: [x, y, z].
 * Example: wwEqPlace([0.5, 0, 0], 1, Math.PI / 2, [0, 0, 0]) is [0, 0, -0.5].
 */
function wwEqPlace(local, k, yaw, at) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const x = local[0] * k
  const z = local[2] * k
  return wwEqV8([at[0] + c * x + s * z, at[1] + local[1] * k, at[2] - s * x + c * z])
}

/**
 * A guard rail along a polyline on a deck: posts at most 1.5 m apart, a 42 mm top rail at 1.1 m, a knee rail at
 * 0.55 m and a 150 mm toe board (EN ISO 14122-3).
 * In: builder, bucket helper, the [x, z] corners, the deck's y, the rail's material. Out: nothing.
 * Example: wwEqRail(g, put, [[-0.8, -3.7], [6.0, -3.7]], 7.8, 'eqYellow') along the platform's front.
 */
function wwEqRail(g, put, pts, y, mat = 'eqYellow') {
  const H = 1.1
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-6) continue
    const n = Math.max(1, Math.ceil(len / 1.5))
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n
      put(mat, g.cylinder(0.024, H, wwEqV8([ax + (bx - ax) * t, y + H / 2, az + (bz - az) * t]), { segments: 10 }))
    }
    put(mat, wwEqBeam(g, [ax, y + 0.075, az], [bx, y + 0.075, bz], [0.15, 0.008]))
  }
  for (const h of [H, H / 2]) put(mat, g.sweep(wwEqTube(0.021, 10), pts.map(([x, z]) => wwEqV8([x, y + h, z])), { caps: true }))
}

/**
 * A guard rail along a stair flight: posts at the ends and the middle, a sloping top and knee rail.
 * In: builder, bucket helper, the rail's foot and head at tread level, material. Out: nothing.
 * Example: wwEqStairRail(g, put, [x, 3.6, 0], [x, 5.7, -2.69]).
 */
function wwEqStairRail(g, put, a, b, mat = 'eqYellow') {
  const H = 0.95
  for (const t of [0, 0.5, 1]) {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    put(mat, g.cylinder(0.024, H + 0.05, wwEqV8([p[0], p[1] + (H + 0.05) / 2, p[2]]), { segments: 10 }))
  }
  for (const h of [H, H / 2]) put(mat, g.sweep(wwEqTube(0.021, 10), [wwEqV8([a[0], a[1] + h, a[2]]), wwEqV8([b[0], b[1] + h, b[2]])], { caps: true }))
}

/**
 * A steel stair flight: two channel stringers and chequer-plate treads at a 0.2 m rise, with a rail each side.
 * In: builder, bucket helper, tread bucket, foot [x, y, z] (centre of the bottom nosing), head (centre of the top
 * nosing), clear width. Out: nothing. Example: wwEqFlight(g, put, tread, [7.4, 0, 4.0], [7.4, 3.6, -0.95], 1.2).
 */
function wwEqFlight(g, put, tread, foot, head, width) {
  const rise = head[1] - foot[1]
  const steps = Math.max(2, Math.round(rise / 0.2))
  const run = [head[0] - foot[0], head[2] - foot[2]]
  const runLen = Math.hypot(run[0], run[1])
  const u = [run[0] / runLen, run[1] / runLen]
  // across the flight: the run turned a quarter
  const a = [-u[1], u[0]]
  const hw = width / 2 + 0.05
  for (const s of [-1, 1]) {
    const o = [a[0] * hw * s, a[1] * hw * s]
    put('eqGalv', wwEqBeam(g, [foot[0] + o[0], foot[1] - 0.05, foot[2] + o[1]], [head[0] + o[0], head[1] - 0.05, head[2] + o[1]], [0.18, 0.012]))
    wwEqStairRail(g, put, [foot[0] + o[0] * 1.08, foot[1], foot[2] + o[1] * 1.08], [head[0] + o[0] * 1.08, head[1], head[2] + o[1] * 1.08])
  }
  const going = runLen / steps
  for (let i = 1; i <= steps; i++) {
    const t = (i - 0.5) / steps
    const c = [foot[0] + run[0] * t, foot[1] + rise * (i / steps) - 0.015, foot[2] + run[1] * t]
    const yaw = Math.atan2(-u[1], u[0])
    tread(g.transform(g.box(wwEqV8([going + 0.03, 0.03, width]), [0, 0, 0]), { rotate: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], translate: wwEqV8(c) }))
  }
}

/**
 * A fixed ladder with a safety cage: two stiles, rungs every 0.3 m, hoops from 2.2 m up, stand-offs to the wall.
 * In: builder, bucket helper, the foot [x, y, z] (centre between the stiles), top y, the side it faces (+1 front +Z,
 * -1 back, or 'x+' / 'x-' for an east or west face). Out: nothing. Example: wwEqLadder(g, put, [x, 0, z], 3.4, 1).
 */
function wwEqLadder(g, put, foot, topY, face = 1) {
  const [x, y0, z] = foot
  const alongX = face === 1 || face === -1
  const sgn = alongX ? face : face === 'x+' ? 1 : -1
  const at = (d, y, out) => (alongX ? [x + d, y, z + sgn * out] : [x + sgn * out, y, z + d])
  for (const s of [-1, 1]) put('eqGalv', g.box(wwEqV8(alongX ? [0.06, topY - y0, 0.012] : [0.012, topY - y0, 0.06]), wwEqV8(at(s * 0.22, (y0 + topY) / 2, 0))))
  for (let y = y0 + 0.3; y < topY - 0.9; y += 0.3) put('eqGalv', g.cylinder(0.012, 0.44, wwEqV8(at(0, y, 0)), { axis: alongX ? 'x' : 'z', segments: 8 }))
  for (let y = y0 + 0.5; y < topY - 0.8; y += 1.5) for (const s of [-1, 1]) put('eqGalv', g.box(wwEqV8(alongX ? [0.03, 0.03, 0.2] : [0.2, 0.03, 0.03]), wwEqV8(at(s * 0.22, y, -0.1))))
  for (let y = y0 + 2.2; y < topY; y += 0.75) {
    const hoop = []
    for (let i = 0; i <= 12; i++) {
      const t = (WW_EQ_PI * i) / 12
      hoop.push(wwEqV8(at(0.36 * Math.cos(t), y, 0.36 * Math.sin(t))))
    }
    put('eqGalv', g.sweep(wwEqTube(0.01, 8), hoop, { caps: true, frame: 'transport' }))
  }
  // three cage bars up the hoops
  for (const t of [0.25, 0.5, 0.75]) {
    const p0 = at(0.36 * Math.cos(WW_EQ_PI * t), y0 + 2.2, 0.36 * Math.sin(WW_EQ_PI * t))
    const p1 = at(0.36 * Math.cos(WW_EQ_PI * t), topY, 0.36 * Math.sin(WW_EQ_PI * t))
    put('eqGalv', wwEqBeam(g, p0, p1, [0.04, 0.006]))
  }
}

/**
 * A nozzle stub out of a vessel wall to its flange face: a pipe stub and a reinforcing pad, in the vessel's paint.
 * In: builder, bucket helper, the nozzle (WW_NOZZLES entry), stub length, material. Out: nothing.
 * Example: wwEqStub(g, put, WW_NOZZLES.T101_OUTLET, 0.2, 'eqTankPaint').
 */
function wwEqStub(g, put, n, len, mat) {
  const r = wwEqPipeR(n.dn)
  const axis = Math.abs(n.dir[0]) > 0.5 ? 'x' : Math.abs(n.dir[1]) > 0.5 ? 'y' : 'z'
  const c = n.at.map((v, k) => v - (n.dir[k] * len) / 2)
  // an oblique stub (the level switch) is drawn as a member along its direction
  if (Math.abs(n.dir[0]) > 0.01 && Math.abs(n.dir[2]) > 0.01) {
    const b = n.at.map((v, k) => v - n.dir[k] * len)
    put(mat, wwEqBeam(g, b, n.at, [r * 1.8, r * 1.8]))
    return
  }
  put(mat, g.cylinder(r + 0.004, len, wwEqV8(c), { axis, segments: 20 }))
  const pad = n.at.map((v, k) => v - n.dir[k] * (len - 0.006))
  put(mat, g.cylinder(r * 1.6, 0.012, wwEqV8(pad), { axis, segments: 24 }))
}

/**
 * The z of a round vessel's front face at an x offset from its axis, for a plate on the shell.
 * In: the vessel { x, z, r }, the x offset. Out: z. Example: wwEqShellZ(WW_EQ_T101, 0.65) is about -4.637.
 */
function wwEqShellZ(v, dx) {
  const ro = v.r + WW_EQ_SHELL
  return v.z + Math.sqrt(ro * ro - dx * dx)
}

/** A pipe's outside radius from its DN (EN 10220 series 1). In: DN. Out: metres. Example: wwEqPipeR(100) is 0.0571. */
function wwEqPipeR(dn) {
  const od = { 15: 21.3, 25: 33.7, 50: 60.3, 65: 76.1, 80: 88.9, 100: 114.3, 125: 139.7, 150: 168.3, 200: 219.1, 250: 273 }[dn] ?? dn * 1.1
  return od / 2000
}

/**
 * A text plate on a rig label link facing the way given.
 * In: link name, text, where, [w, h], facing ('+z' default, '-z', '+x', '-x', '+y'). Out: a rig link.
 * Example: wwEqPlate('lblT101', 'T-101', [x, 2.6, z], [0.5, 0.12]).
 */
function wwEqPlate(name, text, at, size, facing = '+z') {
  const rot = { '+z': [0, 0, 0], '-z': [0, WW_EQ_PI, 0], '+x': [0, WW_EQ_PI / 2, 0], '-x': [0, -WW_EQ_PI / 2, 0], '+y': [-WW_EQ_PI / 2, 0, 0] }[facing]
  return { name, shape: { kind: 'label', text, size: wwEqV8(size), color: WW_EQ_INK }, offset: wwEqV8(at), ...(facing === '+z' ? {} : { rotation: wwEqV8(rot) }) }
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A vessel's moving water: a telescoping stack of columns whose top is the true level, each no taller than the depth
 * that hides it below the column's base (a plinth, the sand, the floor), so an empty vessel shows no water.
 * In: name (the leader joint is `<name>Level`), spec { at: [x, base, z], radius | size: [sx, sz], height, hide, color,
 * opacity }. Out: { links, joints }. Example: wwEqLevelRig('T101', { at: [-15, 0, -6], radius: 1.49, height: 3.2, hide: 3.3, ... }).
 */
function wwEqLevelRig(name, spec) {
  const count = Math.max(1, Math.ceil(spec.height / spec.hide - 1e-9))
  const seg = wwEqR8(spec.height / count)
  const shape = spec.radius ? { kind: 'cylinder', radius: spec.radius, height: seg } : { kind: 'box', size: wwEqV8([spec.size[0], seg, spec.size[1]]) }
  const links = []
  const joints = []
  for (let i = 1; i <= count; i++) {
    const leader = i === count
    links.push({ name: `${name}Water${i}`, shape: { kind: 'frame' }, offset: wwEqV8(spec.at) })
    links.push({ name: `${name}Column${i}`, parent: `${name}Water${i}`, shape, offset: [0, wwEqR8(-seg / 2), 0], color: spec.color, collision: 'none', roughness: 0.12, metalness: 0.05, ...(spec.opacity ? { opacity: spec.opacity } : {}) })
    joints.push({
      name: leader ? `${name}Level` : `${name}Level${i}`,
      link: `${name}Water${i}`,
      type: 'prismatic',
      axis: [0, 1, 0],
      min: 0,
      max: leader ? wwEqR8(spec.height) : wwEqR8(i * seg),
      cosmetic: true,
      ...(leader ? {} : { mimic: { joint: `${name}Level` } }),
    })
  }
  return { links, joints }
}

// What each level rig shows: its column base, its height over that base, the depth that hides a column and how the
// view's level (metres, §11.4) maps to the joint. `from` is subtracted from the view's level.
const WW_EQ_LEVELS = {
  T101: { spec: { at: [WW_EQ_T101.x, 0, WW_EQ_T101.z], radius: WW_EQ_T101.r - 0.01, height: 3.15, hide: 3.2, color: WW_EQ_RAW_WATER }, from: 0 },
  T103: { spec: { at: [WW_EQ_T103.x, WW_EQ_T103.base, WW_EQ_T103.z], radius: WW_EQ_T103.r - 0.01, height: 4.75, hide: 0.34, color: WW_EQ_FLOC_WATER, opacity: 0.6 }, from: 0 },
  F201A: { spec: { at: [WW_EQUIPMENT.F201A.at[0], WW_EQ_FILTER.sandTop, WW_EQUIPMENT.F201A.at[2]], size: [2.45, 1.95], height: 2.75, hide: 1.4, color: WW_EQ_FILTER_WATER, opacity: 0.8 }, from: WW_EQ_FILTER.sandTop - WW_EQUIPMENT.F201A.at[1] },
  F201B: { spec: { at: [WW_EQUIPMENT.F201B.at[0], WW_EQ_FILTER.sandTop, WW_EQUIPMENT.F201B.at[2]], size: [2.45, 1.95], height: 2.75, hide: 1.4, color: WW_EQ_FILTER_WATER, opacity: 0.8 }, from: WW_EQ_FILTER.sandTop - WW_EQUIPMENT.F201B.at[1] },
  T102: { spec: { at: [WW_EQ_IBC.x, WW_EQ_IBC.bundFloor + WW_EQ_IBC.pallet + 0.02, WW_EQ_IBC.z], size: [1.08, 0.88], height: 0.93, hide: 0.17, color: WW_EQ_ALUM, opacity: 0.85 }, from: 0 },
  T401: { spec: { at: [WW_EQUIPMENT.T401_BUND.at[0], WW_EQ_T401_BASE + 0.01, WW_EQUIPMENT.T401_BUND.at[2]], radius: 0.38, height: 0.76, hide: 0.12, color: WW_EQ_HYPO }, from: 0 },
}
// T-301's five compartments: one level, five columns (one per pass, between the baffle walls), seen through the
// west wall's windows; the leader is compartment 5's
const WW_EQ_T301_PASSES = [1, 2, 3, 4, 5].map((k) => {
  const c = WW_EQUIPMENT.T301_COMPARTMENTS
  const z0 = c.z0 + c.pitch * (k - 1) + (k === 1 ? 0 : c.baffle / 2)
  const z1 = c.z0 + c.pitch * k - (k === c.count ? 0 : c.baffle / 2)
  return { k, z0, z1 }
})

/**
 * T-301's water: one column per pass between the baffles, all following `T301Level` (the water depth over the floor,
 * clamped at 0 when the level is in the sump). In: nothing. Out: { links, joints }.
 * Example: the drive sets ctx.joints.T301Level = Math.max(0, view.levelsM.T301).
 */
function wwEqT301WaterRig() {
  const c = WW_EQUIPMENT.T301_COMPARTMENTS
  const H = WW_ELEV.T301_OVERFLOW + 0.05
  const links = []
  const joints = []
  for (const p of WW_EQ_T301_PASSES) {
    const leader = p.k === 5
    links.push({ name: `T301Water${p.k}`, shape: { kind: 'frame' }, offset: wwEqV8([(c.x0 + c.x1) / 2, 0, (p.z0 + p.z1) / 2]) })
    links.push({ name: `T301Column${p.k}`, parent: `T301Water${p.k}`, shape: { kind: 'box', size: wwEqV8([c.x1 - c.x0 - 0.02, H, p.z1 - p.z0 - 0.02]) }, offset: [0, wwEqR8(-H / 2), 0], color: WW_EQ_CLEAN_WATER, opacity: 0.55, collision: 'none', roughness: 0.08, metalness: 0.05 })
    joints.push({ name: leader ? 'T301Level' : `T301Level${p.k}`, link: `T301Water${p.k}`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: wwEqR8(H), cosmetic: true, ...(leader ? {} : { mimic: { joint: 'T301Level' } }) })
  }
  return { links, joints }
}

// The end-suction pump sets (WW_PUMP_SETS) and where each one's local control station stands, [x, z] of the post
const WW_EQ_PUMP_AT = {
  P101A: [WW_EQUIPMENT.P101A.at[0], WW_EQUIPMENT.P101A.at[2]],
  P101B: [WW_EQUIPMENT.P101B.at[0], WW_EQUIPMENT.P101B.at[2]],
  P203: [WW_EQUIPMENT.P203.at[0], WW_EQUIPMENT.P203.at[2]],
  P501A: [WW_EQUIPMENT.P501A.at[0], WW_EQUIPMENT.P501A.at[2]],
  P501B: [WW_EQUIPMENT.P501B.at[0], WW_EQUIPMENT.P501B.at[2]],
}
// the station's post: at the motor end, on the plinth's front (+Z) side
const wwEqStationAt = (name) => {
  const [x, z] = WW_EQ_PUMP_AT[name]
  const { plinth } = WW_PUMP_SETS[name]
  const half = name.startsWith('P501') ? 1.0 : 0.8
  return [wwEqR8(x + half - 0.25), wwEqR8(z + (name.startsWith('P501') ? 0.4 : 0.35) + 0.25), plinth]
}

/**
 * An end-suction pump set's links: the downloaded model on its plinth, the shaft hub on a revolute joint (the coupling,
 * drawn by wwEquipmentGeometry, turns with it), the see-through coupling guard, the run lamp on the local station and
 * a collider. In: the pump's name (a WW_PUMP_SETS key). Out: { links, joint }.
 * Example: wwEqPumpRig('P501A') gives P501ASet, P501AHub, P501AGuard, P501ALamp, P501ABody and joint P501AImpeller.
 */
function wwEqPumpRig(name) {
  const { k, plinth, yaw } = WW_PUMP_SETS[name]
  const [x, z] = WW_EQ_PUMP_AT[name]
  const at = [x, plinth, z]
  const hub = [WW_EQ_PUMP_MODEL.couplingX, WW_EQ_PUMP_MODEL.shaft, 0]
  const [sx, sz] = wwEqStationAt(name)
  const links = [
    { name: `${name}Set`, shape: { kind: 'mesh', asset: 'wwEqPumpSet', scale: k }, offset: wwEqV8(at), rotation: [0, wwEqR8(yaw), 0] },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: wwEqPlace(hub, k, yaw, at) },
    { name: `${name}Guard`, shape: { kind: 'box', size: wwEqV8([0.2 * k, 0.14 * k, 0.14 * k]) }, offset: wwEqPlace(hub, k, yaw, at), color: WW_EQ_GUARD, opacity: 0.32, outline: [0.55, 0.3, 0.02], collision: 'none' },
    { name: `${name}Lamp`, shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([sx - 0.03, 1.18, sz + 0.05]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: `${name}Run` }] },
    { name: `${name}Body`, shape: { kind: 'box', size: wwEqV8([0.95 * k, 0.45 * k, 0.32 * k]) }, offset: wwEqV8([x, plinth + 0.225 * k, z]), hidden: true },
  ]
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: [1, 0, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true } }
}

// The metering pumps on their bund-wall panels: base centre and yaw (the pump's front faces away from the wall)
const WW_EQ_DOSERS = {
  P102: { at: [-13.25, WW_EQUIPMENT.P102.at[1], WW_EQUIPMENT.P102.at[2]], yaw: WW_EQ_PI / 2 },
  P401A: { at: [12.495, WW_EQUIPMENT.P401A.at[1], WW_EQUIPMENT.P401A.at[2]], yaw: -WW_EQ_PI / 2 },
  P401B: { at: [12.495, WW_EQUIPMENT.P401B.at[1], WW_EQUIPMENT.P401B.at[2]], yaw: -WW_EQ_PI / 2 },
}

/**
 * A metering pump's links: the downloaded pump, its motor fan's hub on a revolute joint about the vertical motor, the
 * smoked fan cowl, the run lamp on the control unit and a collider. In: name (a WW_EQ_DOSERS key). Out: { links, joint }.
 * Example: wwEqDoserRig('P102') gives P102Set, P102Hub, P102Cowl, P102Lamp, P102Body and joint P102Impeller.
 */
function wwEqDoserRig(name) {
  const { at, yaw } = WW_EQ_DOSERS[name]
  const fan = wwEqPlace(WW_EQ_DOSER_FAN, 1, yaw, at)
  const links = [
    { name: `${name}Set`, shape: { kind: 'mesh', asset: 'wwEqMeteringPump' }, offset: wwEqV8(at), rotation: [0, wwEqR8(yaw), 0] },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: fan },
    { name: `${name}Cowl`, shape: { kind: 'cylinder', radius: 0.074, height: 0.1 }, offset: fan, color: [0.1, 0.11, 0.13], opacity: 0.45, outline: [0.3, 0.32, 0.35], collision: 'none' },
    { name: `${name}Lamp`, shape: { kind: 'cylinder', radius: 0.012, height: 0.02 }, offset: wwEqPlace([0.118, 0.553, -0.017], 1, yaw, at), collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: `${name}Run` }] },
    { name: `${name}Body`, shape: { kind: 'box', size: [0.44, 0.55, 0.46] }, offset: wwEqV8([at[0], at[1] + 0.275, at[2]]), rotation: [0, wwEqR8(yaw), 0], hidden: true },
  ]
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true } }
}

// B-204's acoustic hood: x -3.4 ... -1.6, z 1.55 ... 2.85, 1.6 tall on a 0.1 m base frame; its cooling fan under a
// grille on the roof
const WW_EQ_HOOD = (() => {
  const b = WW_EQUIPMENT.B204
  return { x0: b.at[0] - b.dx / 2, x1: b.at[0] + b.dx / 2, z0: b.at[2] - b.dz / 2, z1: b.at[2] + b.dz / 2, h: b.h, fan: [b.at[0] - 0.35, b.h, b.at[2] - 0.2] }
})()
const WW_EQ_B204_STATION = [WW_EQ_HOOD.x1 + 0.35, WW_EQ_HOOD.z1 + 0.05]
const WW_EQ_M103_DRIVE = [WW_EQ_T103.x, WW_EQ_BRIDGE_Y, WW_EQ_T103.z]

/**
 * The actuated valve's indicator: a frame on top of the actuator turned by `<XV>Ind`, carrying the yellow and black
 * position dome (drawn by wwEquipmentGeometry). In: the valve's name (a WW_VALVES key). Out: { link, joint }.
 * Example: wwEqValveRig('XV101') gives the link XV101Indicator and the joint XV101Ind.
 */
function wwEqValveRig(name) {
  const v = WW_VALVES[name]
  const top = wwEqActuatorTop(v)
  // the modelled actuator lies along the run, its solenoid to the front (+Z), or to +X on a run along z
  const alongX = Math.abs(v.dir[0]) > 0.5
  return {
    actuator: { name: `${name}Actuator`, shape: { kind: 'mesh', asset: 'wwEqActuator' }, offset: wwEqV8([top[0], top[1] - 0.11, top[2]]), ...(alongX ? {} : { rotation: [0, wwEqR8(WW_EQ_PI / 2), 0] }), collision: 'none' },
    link: { name: `${name}Indicator`, shape: { kind: 'frame' }, offset: wwEqV8(top) },
    joint: { name: `${name}Ind`, link: `${name}Indicator`, type: 'revolute', axis: [0, 1, 0], min: 0, max: wwEqR8(WW_EQ_PI / 2), cosmetic: true },
  }
}

/** The top of a valve's actuator, where its indicator sits. In: a WW_VALVES entry. Out: [x, y, z]. */
function wwEqActuatorTop(v) {
  const r = wwEqPipeR(v.dn)
  return [v.at[0], v.at[1] + r + 0.06 + 0.12 + 0.11, v.at[2]]
}

// the air-scour bubble layers: a frame per layer, lifted from the sand to the surface while a filter scours
const wwEqBubbleRig = (f) => {
  const [x, , z] = WW_EQUIPMENT[f].at
  const links = []
  const joints = []
  for (let i = 1; i <= WW_EQ_BUBBLE_LAYERS; i++) {
    links.push({ name: `${f}BubbleLayer${i}`, shape: { kind: 'frame' }, offset: wwEqV8([x, WW_EQ_FILTER.sandTop - 0.1, z]) })
    joints.push({ name: `${f}Bubbles${i}`, link: `${f}BubbleLayer${i}`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: 3, cosmetic: true })
  }
  // the churned surface of a wash: a pale layer on the water, lit while the filter scours or washes
  links.push({ name: `${f}FoamFrame`, shape: { kind: 'frame' }, offset: wwEqV8([x, WW_EQ_FILTER.sandTop, z]) })
  links.push({ name: `${f}FoamSheet`, parent: `${f}FoamFrame`, shape: { kind: 'box', size: [2.4, 0.012, 1.9] }, offset: [0, 0.012, 0], collision: 'none', lamps: [{ emissive: WW_EQ_FOAM, offColor: WW_EQ_FILTER_WATER, opacity: 0.85, name: `${f}Foam` }] })
  joints.push({ name: `${f}Foam`, link: `${f}FoamFrame`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: 3, cosmetic: true })
  return { links, joints }
}

/**
 * The equipment's rig: the water columns and glass, the downloaded models, the moving hubs, reel, valve indicators and
 * bubbles, the run lamps, the tag plates and the colliders.
 * In: nothing. Out: { links, joints, lamps }: the rig links, the rig joints (each with its `name`), and the lamp names.
 * Example: const rig = wwEquipmentRig(); rig.joints.map((j) => j.name) lists what wwDriveEquipment may set in ctx.joints.
 */
export function wwEquipmentRig() {
  const links = []
  const joints = []
  const lamps = []
  for (const [name, l] of Object.entries(WW_EQ_LEVELS)) {
    const r = wwEqLevelRig(name, l.spec)
    links.push(...r.links)
    joints.push(...r.joints)
  }
  const t301 = wwEqT301WaterRig()
  links.push(...t301.links)
  joints.push(...t301.joints)
  for (const name of Object.keys(WW_EQ_PUMP_AT)) {
    const p = wwEqPumpRig(name)
    links.push(...p.links)
    joints.push(p.joint)
  }
  for (const name of Object.keys(WW_EQ_DOSERS)) {
    const p = wwEqDoserRig(name)
    links.push(...p.links)
    joints.push(p.joint)
  }
  // B-204's cooling fan under its grille, and its run lamp on the local station
  links.push({ name: 'B204Hub', shape: { kind: 'frame' }, offset: wwEqV8([WW_EQ_HOOD.fan[0], WW_EQ_HOOD.h - 0.06, WW_EQ_HOOD.fan[2]]) })
  joints.push({ name: 'B204Impeller', link: 'B204Hub', type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true })
  links.push({ name: 'B204Lamp', shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([WW_EQ_B204_STATION[0] - 0.03, 1.18, WW_EQ_B204_STATION[1] + 0.05]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: 'B204Run' }] })
  links.push({ name: 'B204Body', shape: { kind: 'box', size: wwEqV8([WW_EQ_HOOD.x1 - WW_EQ_HOOD.x0, WW_EQ_HOOD.h, WW_EQ_HOOD.z1 - WW_EQ_HOOD.z0]) }, offset: wwEqV8([(WW_EQ_HOOD.x0 + WW_EQ_HOOD.x1) / 2, WW_EQ_HOOD.h / 2, (WW_EQ_HOOD.z0 + WW_EQ_HOOD.z1) / 2]), hidden: true })
  // M-103: the reel on its vertical shaft, and the drive's run lamp on the bridge's local station
  links.push({ name: 'M103Reel', shape: { kind: 'frame' }, offset: wwEqV8([WW_EQ_T103.x, 0, WW_EQ_T103.z]) })
  joints.push({ name: 'M103Reel', link: 'M103Reel', type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true })
  links.push({ name: 'M103Lamp', shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([WW_EQ_T103.x + 0.75, WW_EQ_BRIDGE_Y + 1.13, WW_EQ_T103.z + 0.55]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: 'M103Run' }] })
  for (const name of Object.keys(WW_VALVES)) {
    const v = wwEqValveRig(name)
    links.push(v.actuator, v.link)
    joints.push(v.joint)
  }
  for (const f of ['F201A', 'F201B']) {
    const b = wwEqBubbleRig(f)
    links.push(...b.links)
    joints.push(...b.joints)
    lamps.push(`${f}Foam`)
  }
  links.push(...wwEqGlassLinks(), ...wwEqPlates(), ...wwEqColliders())
  lamps.unshift(...WW_EQ_MACHINES.map((m) => `${m}Run`))
  return { links, joints, lamps }
}

/**
 * The see-through glass of every sight window (rig links: a drawn mesh cannot be translucent): T-101's and T-103's
 * curved fronts as thin cylinders inside the shell, the filters' front windows and T-301's five west-wall windows.
 * In: nothing. Out: rig links. Example: wwEquipmentRig() adds them.
 */
function wwEqGlassLinks() {
  const glass = (name, shape, at) => ({ name, shape, offset: wwEqV8(at), color: WW_EQ_GLASS, opacity: 0.18, metalness: 0.1, roughness: 0.05, collision: 'none' })
  const out = [
    glass('T101Glass', { kind: 'cylinder', radius: WW_EQ_T101.r + 0.004, height: WW_EQ_T101_WIN.y1 - WW_EQ_T101_WIN.y0 + 0.04 }, [WW_EQ_T101.x, (WW_EQ_T101_WIN.y0 + WW_EQ_T101_WIN.y1) / 2, WW_EQ_T101.z]),
    glass('T103Glass', { kind: 'cylinder', radius: WW_EQ_T103.r + 0.004, height: WW_EQ_T103_WIN.y1 - WW_EQ_T103_WIN.y0 + 0.04 }, [WW_EQ_T103.x, (WW_EQ_T103_WIN.y0 + WW_EQ_T103_WIN.y1) / 2, WW_EQ_T103.z]),
  ]
  // T-102's natural HDPE bottle inside its cage, and T-401 (the downloaded tank, its own material translucent)
  const ibcY = WW_EQ_IBC.bundFloor + WW_EQ_IBC.pallet
  out.push({ name: 'T102Bottle', shape: { kind: 'box', size: wwEqV8([WW_EQ_IBC.w - 0.05, WW_EQ_IBC.h - WW_EQ_IBC.pallet - 0.04, WW_EQ_IBC.d - 0.05]) }, offset: wwEqV8([WW_EQ_IBC.x, ibcY + (WW_EQ_IBC.h - WW_EQ_IBC.pallet - 0.04) / 2, WW_EQ_IBC.z]), color: [0.9, 0.89, 0.82], opacity: 0.45, roughness: 0.5, collision: 'none' })
  const t401 = WW_EQUIPMENT.T401_BUND.at
  out.push({ name: 'T401Tank', shape: { kind: 'mesh', asset: 'wwEqPolyTank', scale: WW_EQ_T401_SCALE }, offset: wwEqV8([t401[0], WW_EQ_T401_BASE, t401[2]]) })
  for (const f of ['F201A', 'F201B']) {
    const [x, , z] = WW_EQUIPMENT[f].at
    out.push(glass(`${f}Glass`, { kind: 'box', size: wwEqV8([WW_EQ_FILTER_WIN.width + 0.04, WW_EQ_FILTER_WIN.y1 - WW_EQ_FILTER_WIN.y0 + 0.04, 0.012]) }, [x, (WW_EQ_FILTER_WIN.y0 + WW_EQ_FILTER_WIN.y1) / 2, z + WW_EQUIPMENT[f].dz / 2 - WW_EQ_FILTER.wall / 2]))
  }
  const x0 = WW_EQUIPMENT.T301.box[0]
  for (const p of WW_EQ_T301_PASSES) {
    out.push(glass(`T301Glass${p.k}`, { kind: 'box', size: wwEqV8([0.03, WW_EQ_T301_WIN.y1 - WW_EQ_T301_WIN.y0, WW_EQ_T301_WIN.width]) }, [x0 + 0.15, (WW_EQ_T301_WIN.y0 + WW_EQ_T301_WIN.y1) / 2, (p.z0 + p.z1) / 2]))
  }
  return out
}

/**
 * The equipment's tag plates (ISA tags on white traffolyte), facing the front unless a vessel is better read from
 * elsewhere. In: nothing. Out: rig label links. Example: wwEquipmentRig() adds them.
 */
function wwEqPlates() {
  const E = WW_EQUIPMENT
  const out = [
    wwEqPlate('lblT101', 'T-101  RAW WATER TANK', [WW_EQ_T101.x - 0.65, 2.55, wwEqShellZ(WW_EQ_T101, 0.65) + 0.009], [0.6, 0.075]),
    wwEqPlate('lblT102', 'T-102  ALUMINIUM SULPHATE', [E.T102_BUND.at[0], 0.42, E.T102_BUND.at[2] + E.T102_BUND.dz / 2 + 0.006], [0.62, 0.07]),
    wwEqPlate('lblP102', 'P-102  COAGULANT DOSING', [E.T102_BUND.at[0] + E.T102_BUND.dx / 2 + 0.026, 1.52, E.T102_BUND.at[2]], [0.9, 0.08], '+x'),
    wwEqPlate('lblP102b', 'ALUMINIUM SULPHATE 48 %', [E.T102_BUND.at[0] + E.T102_BUND.dx / 2 + 0.026, 1.43, E.T102_BUND.at[2]], [0.9, 0.06], '+x'),
    wwEqPlate('lblMX102', 'MX-102', [-8.5, 2.95, -5.927], [0.18, 0.05]),
    wwEqPlate('lblT103', 'T-103  FLOCCULATOR', [WW_EQ_T103.x - 0.65, 7.9, wwEqShellZ(WW_EQ_T103, 0.65) + 0.009], [0.6, 0.075]),
    wwEqPlate('lblM103', 'M-103', [WW_EQ_T103.x + 0.75, WW_EQ_BRIDGE_Y + 1.33, WW_EQ_T103.z + 0.6], [0.16, 0.05]),
    wwEqPlate('lblF201A', 'F-201A', [E.F201A.at[0] - 0.75, 7.4, E.F201A.at[2] + E.F201A.dz / 2 + 0.006], [0.36, 0.09]),
    wwEqPlate('lblF201B', 'F-201B', [E.F201B.at[0] - 0.75, 7.4, E.F201B.at[2] + E.F201B.dz / 2 + 0.006], [0.36, 0.09]),
    wwEqPlate('lblT301', 'T-301  CLEAR WATER TANK  288 m³', [-3.8, 3.42, E.T301.box[3] + 0.054], [1.3, 0.14]),
    wwEqPlate('lblT301W', 'T-301  COMPARTMENTS 1 - 5', [E.T301.box[0] - 0.054, 3.42, -4.0], [1.0, 0.1], '-x'),
    wwEqPlate('lblB204', 'B-204  AIR SCOUR BLOWER', [(WW_EQ_HOOD.x0 + WW_EQ_HOOD.x1) / 2, 1.35, WW_EQ_HOOD.z1 + 0.005], [0.62, 0.07]),
    wwEqPlate('lblT401', 'T-401  SODIUM HYPOCHLORITE', [E.T401_BUND.at[0], 0.22, E.T401_BUND.at[2] + E.T401_BUND.bundDz / 2 + 0.006], [0.6, 0.065]),
    wwEqPlate('lblSplitter', 'INFLUENT SPLITTER', [-1.6, 8.15, -2.995], [0.4, 0.06]),
    wwEqPlate('lblOutletWeir', 'FILTERED WATER WEIR', [-1.6, 5.45, -6.695], [0.42, 0.055]),
    wwEqPlate('lblFtwWeir', 'FILTER TO WASTE', [-1.6, 5.45, -2.495], [0.36, 0.05]),
    wwEqPlate('lblMonorail', 'SWL 0.5 t', [-5.8, 10.95, WW_EQUIPMENT.MONORAIL.at[2] + 0.009], [0.3, 0.07]),
  ]
  for (const name of Object.keys(WW_EQ_PUMP_AT)) {
    const [sx, sz] = wwEqStationAt(name)
    out.push(wwEqPlate(`lbl${name}`, name.replace(/^P(\d+)/, 'P-$1'), [sx, 1.38, sz + 0.046], [0.24, 0.06]))
  }
  const bx = E.T401_BUND.at[0] - E.T401_BUND.bundDx / 2 - 0.026
  const bz = (WW_EQ_DOSERS.P401A.at[2] + WW_EQ_DOSERS.P401B.at[2]) / 2
  out.push(wwEqPlate('lblP401', 'P-401A / P-401B  HYPOCHLORITE DOSING', [bx, 1.52, bz], [1.4, 0.08], '-x'))
  out.push(wwEqPlate('lblP401b', 'SODIUM HYPOCHLORITE 10 %', [bx, 1.43, bz], [1.0, 0.06], '-x'))
  for (const [name, v] of Object.entries(WW_VALVES)) {
    const t = wwEqActuatorTop(v)
    const ahead = Math.abs(v.dir[2]) > 0.5 ? 0.13 : 0.075
    out.push(wwEqPlate(`lbl${name}`, name.replace(/^XV/, 'XV-'), [t[0], t[1] - 0.2, t[2] + ahead], [0.15, 0.04]))
  }
  return out
}

/** The solid bodies the walking pilot meets: the vessels and the clear-well block. In: nothing. Out: hidden rig links. */
function wwEqColliders() {
  const E = WW_EQUIPMENT
  const [x0, x1, z0, z1] = E.T301.box
  return [
    { name: 'T101Body', shape: { kind: 'cylinder', radius: WW_EQ_T101.r + 0.02, height: WW_EQ_T101.h }, offset: wwEqV8([WW_EQ_T101.x, WW_EQ_T101.h / 2, WW_EQ_T101.z]), hidden: true },
    { name: 'T301Body', shape: { kind: 'box', size: wwEqV8([x1 - x0, E.T301.top, z1 - z0]) }, offset: wwEqV8([(x0 + x1) / 2, E.T301.top / 2, (z0 + z1) / 2]), hidden: true },
    { name: 'T102Bund', shape: { kind: 'box', size: wwEqV8([E.T102_BUND.dx, E.T102_BUND.h, E.T102_BUND.dz]) }, offset: wwEqV8([E.T102_BUND.at[0], E.T102_BUND.h / 2, E.T102_BUND.at[2]]), hidden: true },
    { name: 'T401Bund', shape: { kind: 'box', size: wwEqV8([E.T401_BUND.bundDx, 0.3, E.T401_BUND.bundDz]) }, offset: wwEqV8([E.T401_BUND.at[0], 0.15, E.T401_BUND.at[2]]), hidden: true },
  ]
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * The equipment's drawn meshes: every static piece in buckets by material, the treads, and the parts that move with a
 * rig link (couplings, fans, the reel, the valve indicators, the bubbles).
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [...wwEquipmentGeometry(g), ...] } in ww.plant/part.js.
 */
export function wwEquipmentGeometry(g) {
  const B = {}
  const treads = []
  const moving = []
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const tread = (d) => treads.push(d)
  const box = (mat, s, c) => put(mat, g.box(wwEqV8(s), wwEqV8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(wwEqV8(s), wwEqV8(c), b ?? 0.006))
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, wwEqV8(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const dd = { g, put, tread, box, bbox, cyl, moving }
  wwEqDrawT101(dd)
  for (const n of ['P101A', 'P101B', 'P203', 'P501A', 'P501B']) wwEqDrawPumpSet(dd, n)
  wwEqDrawMixer(dd)
  wwEqDrawCoagulant(dd)
  wwEqDrawClearWell(dd)
  wwEqDrawT103(dd)
  wwEqDrawSplitterAndWeirs(dd)
  wwEqDrawFilters(dd)
  wwEqDrawPlatformAndStairs(dd)
  wwEqDrawBlower(dd)
  wwEqDrawHypochlorite(dd)
  wwEqDrawDosers(dd)
  wwEqDrawValves(dd)
  wwEqDrawCabling(dd)
  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  if (treads.length) parts.push({ desc: g.merge(...treads), finish: 'tread' })
  return parts.concat(moving)
}

/**
 * A round tank's welded shell with a sight window cut through its front: a closed solid the window shows into.
 * In: builder, centre x and z, inner radius, base y, height, window { width, y0, y1 }. Out: a mesh description.
 * Example: wwEqWindowedShell(g, -15, -6, 1.5, 0, 3.2, WW_EQ_T101_WIN).
 */
function wwEqWindowedShell(g, x, z, ri, base, height, win) {
  const ro = ri + WW_EQ_SHELL
  const shell = g.subtract(g.cylinder(ro, height, wwEqV8([x, base + height / 2, z]), { segments: 64 }), g.cylinder(ri, height + 0.02, wwEqV8([x, base + height / 2, z]), { segments: 64 }))
  return g.subtract(shell, g.box(wwEqV8([win.width, win.y1 - win.y0, 0.4]), wwEqV8([x, (win.y0 + win.y1) / 2, z + ro])))
}

/**
 * The frame and scale round a round tank's sight window: stainless flat bars down both cut edges and over the head and
 * sill, and a level scale (a tick every tenth of the span, a long one every half) beside it.
 * In: the drawing helpers, x, z, outer radius, the window, the scale's 0 and 100 % heights. Out: nothing.
 * Example: wwEqWindowFrame(dd, -15, -6, 1.51, WW_EQ_T101_WIN, 0, 3.0).
 */
function wwEqWindowFrame(dd, x, z, ro, win, s0, s1) {
  const { g, put, box } = dd
  const half = win.width / 2
  const zs = z + Math.sqrt(ro * ro - half * half)
  for (const s of [-1, 1]) box('eqStainless', [0.05, win.y1 - win.y0 + 0.05, 0.012], [x + s * (half + 0.012), (win.y0 + win.y1) / 2, zs + 0.006])
  const arc = []
  for (let i = 0; i <= 12; i++) {
    const a = Math.asin((half + 0.035) / (ro + 0.006)) * (i / 6 - 1)
    arc.push([x + (ro + 0.006) * Math.sin(a), 0, z + (ro + 0.006) * Math.cos(a)])
  }
  for (const y of [win.y0, win.y1]) put('eqStainless', g.sweep([[-0.025, -0.006], [0.025, -0.006], [0.025, 0.006], [-0.025, 0.006]], arc.map((p) => wwEqV8([p[0], y, p[2]])), { caps: true, frame: 'transport' }))
  const xs = x + half + 0.06
  const zz = z + Math.sqrt(Math.max(0, ro * ro - (xs - x) ** 2)) + 0.004
  for (let i = 0; i <= 10; i++) {
    const w = i % 5 === 0 ? 0.07 : 0.04
    box('eqBlack', [w, 0.01, 0.006], [xs + w / 2 - 0.01, s0 + ((s1 - s0) * i) / 10, zz])
  }
}

/**
 * A caged ladder standing off a round shell, turned to face out along the radius at angle `a`.
 * In: the drawing helpers, the foot (0.2 m off the shell), the angle (rad, from +X toward +Z), top y.
 * Out: nothing. Example: T-101's ladder on its west-front quarter.
 */
function wwEqLadderRadial(dd, foot, a, topY) {
  const { g, put } = dd
  const L = {}
  const lput = (m, d) => (L[m] ??= []).push(d)
  wwEqLadder(g, lput, [0, foot[1], 0], topY, 1)
  const yaw = WW_EQ_PI / 2 - a
  const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (const [m, list] of Object.entries(L)) put(m, g.transform(g.merge(...list), { rotate: q, translate: wwEqV8([foot[0], 0, foot[2]]) }))
}

/**
 * T-101, the raw-water tank: a welded steel tank in light grey on its concrete ring beam, a cone roof with a manway, a
 * vent and a part-ring of handrail at the ladder head, a caged ladder, a shell manway, the sight window and its scale,
 * and the nozzle stubs. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawT101(dd) {
  const { g, put, cyl, box } = dd
  const { x, z, r, h, coneRise } = WW_EQ_T101
  const ro = r + WW_EQ_SHELL
  put('eqTankPaint', wwEqWindowedShell(g, x, z, r, 0, h, WW_EQ_T101_WIN))
  // the concrete ring beam it stands on, and the shell's foot angle
  put('eqConcrete', g.lathe([[ro - 0.25, 0], [ro + 0.25, 0], [ro + 0.25, 0.04], [ro + 0.2, 0.06], [ro - 0.25, 0.06]], { segments: 64, center: [x, 0, z] }))
  put('eqTankPaint', g.lathe([[ro, 0.06], [ro + 0.06, 0.06], [ro + 0.06, 0.075], [ro, 0.075]], { segments: 64, center: [x, 0, z] }))
  // the cone roof on its curb angle, and a stiffening band at mid height (cut at the window)
  put('eqTankPaint', g.lathe([[0, h - 0.02], [ro + 0.03, h - 0.02], [ro + 0.03, h], [0, h + coneRise]], { segments: 64, center: [x, 0, z] }))
  const band = g.subtract(g.cylinder(ro + 0.025, 0.08, wwEqV8([x, 1.6, z]), { segments: 64 }), g.cylinder(ro - 0.005, 0.1, wwEqV8([x, 1.6, z]), { segments: 64 }))
  put('eqTankPaint', g.subtract(band, g.box(wwEqV8([WW_EQ_T101_WIN.width + 0.08, 0.2, 0.5]), wwEqV8([x, 1.6, z + ro]))))
  // anchor chairs round the foot
  for (let i = 0; i < 8; i++) {
    const a = (i * WW_EQ_PI) / 4 + WW_EQ_PI / 8
    const c = [x + (ro + 0.05) * Math.cos(a), 0.15, z + (ro + 0.05) * Math.sin(a)]
    put('eqTankPaint', g.transform(g.box([0.1, 0.18, 0.14], [0, 0, 0]), { rotate: [0, Math.sin(-a / 2), 0, Math.cos(-a / 2)], translate: wwEqV8(c) }))
  }
  wwEqWindowFrame(dd, x, z, ro, WW_EQ_T101_WIN, 0, WW_ELEV.T101_OVERFLOW)
  // the roof manway and a vent with a mesh-capped mushroom head
  const roofAt = (rr) => h + coneRise * (1 - rr / ro)
  cyl('eqTankPaint', 0.3, 0.12, [x - 0.5, roofAt(0.55) + 0.04, z + 0.2])
  cyl('eqTankPaint', 0.33, 0.025, [x - 0.5, roofAt(0.55) + 0.11, z + 0.2])
  const vp = [x + 0.2, roofAt(0.36), z - 0.3]
  cyl('eqTankPaint', 0.08, 0.35, [vp[0], vp[1] + 0.17, vp[2]], 'y', 16)
  put('eqTankPaint', g.lathe([[0, vp[1] + 0.28], [0.16, vp[1] + 0.28], [0.16, vp[1] + 0.3], [0, vp[1] + 0.38]], { segments: 20, center: wwEqV8([vp[0], 0, vp[2]]) }))
  // a caged ladder up the west-front quarter, to a part-ring of handrail on the roof
  const la = (WW_EQ_PI * 3) / 4
  wwEqLadderRadial(dd, [x + (ro + 0.2) * Math.cos(la), 0, z + (ro + 0.2) * Math.sin(la)], la, h + 1.0)
  const ring = []
  for (let i = 0; i <= 10; i++) {
    const a = la - 0.7 + (1.4 * i) / 10
    ring.push([x + (ro - 0.08) * Math.cos(a), z + (ro - 0.08) * Math.sin(a)])
  }
  wwEqRail(g, put, ring, h + 0.03)
  // a shell manway low on the north-west side
  const ma = WW_EQ_PI * 1.15
  const mc = [x + (ro + 0.08) * Math.cos(ma), 0.75, z + (ro + 0.08) * Math.sin(ma)]
  put('eqTankPaint', g.transform(g.cylinder(0.32, 0.16, [0, 0, 0], { axis: 'x', segments: 28 }), { rotate: [0, Math.sin(-ma / 2), 0, Math.cos(-ma / 2)], translate: wwEqV8(mc) }))
  for (const n of ['T101_INLET', 'T101_OUTLET', 'T101_OVERFLOW', 'T101_LS']) wwEqStub(g, put, WW_NOZZLES[n], WW_EQ_STUB, 'eqTankPaint')
  const lt = WW_NOZZLES.T101_LT.at
  wwEqStub(g, put, WW_NOZZLES.T101_LT, lt[1] - roofAt(Math.hypot(lt[0] - x, lt[2] - z)) + 0.02, 'eqTankPaint')
  box('eqWhite', [0.64, 0.1, 0.006], [x - 0.65, 2.55, wwEqShellZ(WW_EQ_T101, 0.65) + 0.003])
}

/**
 * A pump set's plinth, grout and holding-down bolts, its local control station (post, box with start, stop and a
 * lockable stop; the run lamp is a rig link), and the coupling that turns on its hub.
 * In: the drawing helpers, the pump's name (a WW_PUMP_SETS key). Out: nothing.
 */
function wwEqDrawPumpSet(dd, name) {
  const { g, box, bbox, cyl, moving } = dd
  const { k, plinth } = WW_PUMP_SETS[name]
  const [x, z] = WW_EQ_PUMP_AT[name]
  const E = WW_EQUIPMENT[name]
  bbox('eqConcrete', [E.dx, plinth, E.dz], [x, plinth / 2, z], 0.02)
  box('eqDark', [0.9 * k, 0.012, 0.3 * k], [x, plinth + 0.006, z])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('eqGalv', 0.012, 0.05, [x + sx * 0.42 * k, plinth + 0.03, z + sz * 0.13 * k], 'y', 8)
  const [sx, sz] = wwEqStationAt(name)
  box('eqGalv', [0.05, 1.12, 0.05], [sx, 0.56, sz - 0.05])
  box('eqGalv', [0.2, 0.012, 0.2], [sx, 0.006, sz - 0.05])
  bbox('eqWhite', [0.16, 0.24, 0.09], [sx, 1.15, sz], 0.008)
  cyl('eqGreen', 0.013, 0.02, [sx + 0.035, 1.18, sz + 0.05], 'z', 16)
  cyl('eqRed', 0.016, 0.025, [sx, 1.1, sz + 0.05], 'z', 16)
  cyl('eqYellow', 0.03, 0.004, [sx, 1.1, sz + 0.046], 'z', 20)
  box('eqWhite', [0.26, 0.07, 0.004], [sx, 1.38, sz + 0.043])
  const half = (a, b) => g.lathe([[0, a], [0.045, a], [0.045, b], [0, b]], { axis: 'x', segments: 24 })
  const coupling = g.transform(g.merge(half(-0.065, -0.022), half(0.018, 0.06), g.cylinder(0.018, 0.15, [0, 0, 0], { axis: 'x', segments: 12 })), { scale: k })
  const stripe = g.transform(g.box([0.1, 0.012, 0.014], [0, 0.046, 0]), { scale: k })
  moving.push({ desc: coupling, material: 'eqStainless', link: `${name}Hub` }, { desc: stripe, material: 'eqYellow', link: `${name}Hub` })
}

// ---- the motors' cabling --------------------------------------------------------------------------------------------

// The power ladder on the rack (wwHall.js draws it: z = PIPE_RACK.z - 0.53, at +3.6) and the branches off it to the
// rack-fed pump sets: one 0.2 m ladder per pair along the local stations' x, on stanchions behind the stations.
// P-203 and B-204, in front of the clear-well, are fed through ducts cast in the floor.
const WW_EQ_CABLE = { ladderY: WW_EQUIPMENT.PIPE_RACK.trayPower, rackSouthZ: WW_EQUIPMENT.PIPE_RACK.z - 0.53 + 0.15, branchW: 0.2, midZ: -8.7, conduitR: 0.0125, flexR: 0.014, cableR: 0.0045, jbY: 1.72 }
const WW_EQ_CABLE_BRANCHES = [['P101A', 'P101B'], ['P501A', 'P501B']]
const WW_EQ_FLOOR_FED = ['P203']

/**
 * Points along a smooth curve through the given points (centripetal-free Catmull-Rom, ends held), for g.sweep.
 * In: the points [[x, y, z], ...] (3 or more), samples per span. Out: the sampled points.
 * Example: wwEqSmooth([[0, 1, 0], [0, 0.5, 0.2], [0.4, 0.4, 0.3]], 8) for a flexible conduit's drape.
 */
function wwEqSmooth(pts, n = 8) {
  const out = []
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
    for (let j = 0; j < n; j++) {
      const t = j / n
      const t2 = t * t
      const t3 = t2 * t
      out.push(wwEqV8([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))))
    }
  }
  out.push(wwEqV8(pts[pts.length - 1]))
  return out
}

/**
 * A pump set's motor terminal box and its DE bearing housing's sensor boss, from its discharge flange (the same
 * points the instruments seat on, wwInstruments.js pumpSeats), scaled with the model.
 * In: the pump's name. Out: { tb, brg } world points on top of each. Example: wwEqPumpPoints('P101A').tb.
 */
function wwEqPumpPoints(name) {
  const [x, y, z] = WW_NOZZLES[`${name}_DISCHARGE`].at
  const f = WW_PUMP_SETS[name].k / 1.1
  return { tb: [x + 0.85 * f, y + 0.04 * f, z], brg: [x + 0.35 * f, y - 0.1 * f, z] }
}

/**
 * A straight cable ladder along x or z: two side rails and rungs every 0.3 m, the cables laid in it.
 * In: drawing helpers, the start and end of its centreline (differing in x or z only), its width. Out: nothing.
 */
function wwEqCableLadder(dd, a, b, width) {
  const { box, cyl } = dd
  const alongX = a[0] !== b[0]
  const len = Math.abs(alongX ? b[0] - a[0] : b[2] - a[2])
  const mid = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]
  for (const s of [-1, 1]) {
    const c = alongX ? [mid[0], mid[1] + 0.034, mid[2] + (s * width) / 2] : [mid[0] + (s * width) / 2, mid[1] + 0.034, mid[2]]
    box('eqGalv', alongX ? [len, 0.08, 0.004] : [0.004, 0.08, len], c)
  }
  const lo = alongX ? Math.min(a[0], b[0]) : Math.min(a[2], b[2])
  for (let t = 0.15; t < len; t += 0.3) box('eqGalv', alongX ? [0.025, 0.012, width] : [width, 0.012, 0.025], alongX ? [lo + t, a[1], a[2]] : [a[0], a[1], lo + t])
  for (const dx of [-0.03, 0.03]) cyl('eqBlack', 0.013, len, alongX ? [mid[0], mid[1] + 0.02, mid[2] + dx] : [mid[0] + dx, mid[1] + 0.02, mid[2]], alongX ? 'x' : 'z', 10)
}

/**
 * The cabling of a machine's local station: a galvanised conduit down from above (or up from the floor duct) into the
 * station's top or bottom, a flexible conduit from the station to the motor's terminal box, and, on a rack-fed
 * station, the instrument junction box on the stanchion with the armoured cable to the DE bearing's sensors.
 * In: drawing helpers, the station's [x, z], the terminal box's entry point, the bearing's sensor point (or null),
 * whether it is fed from the floor. Out: nothing.
 * Example: wwEqStationCabling(dd, wwEqStationAt('P203'), tb, brg, true).
 */
function wwEqStationCabling(dd, [sx, sz], tb, brg, fromFloor) {
  const { g, put, box, cyl } = dd
  const C = WW_EQ_CABLE
  const post = sz - 0.105
  if (fromFloor) {
    // the duct's cast-in bend at the floor and the conduit up into the station's underside
    cyl('eqDark', 0.05, 0.012, [sx + 0.05, 0.006, sz], 'y', 16)
    cyl('eqGalv', C.conduitR, 1.03 - 0.012, [sx + 0.05, (1.03 + 0.012) / 2, sz], 'y', 12)
  }
  if (!fromFloor) {
    // the stanchion (41 mm strut) from the floor to the branch ladder, and the conduit down its face into the top
    box('eqGalv', [0.041, C.ladderY, 0.041], [sx, C.ladderY / 2, post])
    box('eqGalv', [0.16, 0.012, 0.16], [sx, 0.006, post])
    box('eqGalv', [C.branchW + 0.08, 0.041, 0.041], [sx, C.ladderY - 0.021, post])
    cyl('eqGalv', C.conduitR, C.ladderY - 1.36, [sx + 0.05, (C.ladderY + 1.36) / 2, sz - 0.06], 'y', 12)
    cyl('eqGalv', C.conduitR, 0.06, [sx + 0.05, 1.36, sz - 0.03], 'z', 12)
    cyl('eqGalv', C.conduitR, 0.09, [sx + 0.05, 1.315, sz], 'y', 12)
    // the instrument junction box on the stanchion, its gland plate and the cable up to the ladder
    put('eqHoodPaint', g.bevelBox(wwEqV8([0.2, 0.2, 0.09]), wwEqV8([sx - 0.13, C.jbY, post + 0.066]), 0.008))
    cyl('eqBlack', C.cableR * 1.6, C.ladderY - C.jbY - 0.1, [sx - 0.13, (C.ladderY + C.jbY + 0.1) / 2, post + 0.03], 'y', 8)
    const brgCable = [[sx - 0.13, C.jbY - 0.1, post + 0.066], [sx - 0.13, 0.9, post + 0.08], [brg[0] + 0.25, brg[1] + 0.2, brg[2] + 0.22], [brg[0] + 0.03, brg[1] + 0.06, brg[2] + 0.1]]
    put('eqBlack', g.sweep(wwEqTube(C.cableR, 8), wwEqSmooth(brgCable, 6), { caps: true, frame: 'transport' }))
  }
  // the flexible conduit from the station's underside to the terminal box, draped clear of the floor
  const flex = [[sx - 0.04, 1.03, sz], [sx - 0.04, 0.8, sz - 0.02], [tb[0] + 0.12, tb[1] + 0.12, tb[2] + 0.2], [tb[0], tb[1] + 0.03, tb[2] + 0.11]]
  put('eqBlack', g.sweep(wwEqTube(C.flexR, 10), wwEqSmooth(flex, 6), { caps: true, frame: 'transport' }))
  put('eqGalv', g.cylinder(C.flexR + 0.006, 0.03, wwEqV8([sx - 0.04, 1.015, sz]), { segments: 10 }))
}

/**
 * The motors' cabling: the branch ladders off the rack's power ladder to the rack-fed pump pairs (stanchions behind
 * each local station and one midway), and each station's conduits, flexible conduit and junction box.
 * In: the drawing helpers. Out: nothing. Example: wwEquipmentGeometry calls it once.
 */
function wwEqDrawCabling(dd) {
  const { box } = dd
  const C = WW_EQ_CABLE
  for (const pair of WW_EQ_CABLE_BRANCHES) {
    const [sx] = wwEqStationAt(pair[0])
    const far = Math.max(...pair.map((n) => wwEqStationAt(n)[1])) - 0.105 + 0.12
    wwEqCableLadder(dd, [sx, C.ladderY, C.rackSouthZ], [sx, C.ladderY, far], C.branchW)
    // the stanchion midway along the branch
    box('eqGalv', [0.041, C.ladderY, 0.041], [sx, C.ladderY / 2, C.midZ])
    box('eqGalv', [0.16, 0.012, 0.16], [sx, 0.006, C.midZ])
    box('eqGalv', [C.branchW + 0.08, 0.041, 0.041], [sx, C.ladderY - 0.021, C.midZ])
    for (const n of pair) {
      const { tb, brg } = wwEqPumpPoints(n)
      wwEqStationCabling(dd, wwEqStationAt(n), tb, brg, false)
    }
  }
  for (const n of WW_EQ_FLOOR_FED) {
    const { tb, brg } = wwEqPumpPoints(n)
    wwEqStationCabling(dd, wwEqStationAt(n), tb, brg, true)
  }
  // B-204's motor is inside its hood: the flexible conduit enters the hood's east side through a gland
  const hoodEntry = [WW_EQ_HOOD.x1 + 0.005, 0.45, WW_EQ_HOOD.z1 - 0.3]
  wwEqStationCabling(dd, WW_EQ_B204_STATION, hoodEntry, null, true)
}

/**
 * MX-102, the six-element static mixer: a DN100 flanged stainless spool on the rising main, its element joints marked
 * by bands, the dosing quill's boss with its isolating ball valve, and a nameplate. In: the drawing helpers.
 */
function wwEqDrawMixer(dd) {
  const { cyl, box } = dd
  const a = WW_NOZZLES.MX102_INLET.at
  const b = WW_NOZZLES.MX102_OUTLET.at
  const r = wwEqPipeR(100)
  const len = b[1] - a[1]
  cyl('eqStainless', r, len - 0.04, [a[0], (a[1] + b[1]) / 2, a[2]])
  for (const y of [a[1] + 0.01, b[1] - 0.01]) cyl('eqStainless', 0.11, 0.02, [a[0], y, a[2]], 'y', 24)
  for (let i = 1; i < 6; i++) cyl('eqStainless', r + 0.004, 0.012, [a[0], a[1] + (len * i) / 6, a[2]])
  const q = WW_NOZZLES.MX102_DOSING_QUILL
  cyl('eqStainless', 0.025, 0.16, [q.at[0], q.at[1], q.at[2] + 0.08], 'z', 14)
  box('eqBlack', [0.05, 0.05, 0.06], [q.at[0], q.at[1], q.at[2] + 0.03])
  box('eqRed', [0.08, 0.012, 0.015], [q.at[0] + 0.03, q.at[1] + 0.035, q.at[2] + 0.03])
  box('eqWhite', [0.2, 0.06, 0.004], [a[0], 2.95, a[2] + r + 0.012])
}

/**
 * A chemical bund: coated concrete walls round a coated floor with a sump, its coping painted safety yellow.
 * In: the drawing helpers, centre x and z, outside size, wall height, wall thickness. Out: nothing.
 * Example: wwEqBund(dd, -15, 4, 3.0, 2.5, 0.6, 0.2) for T-102's.
 */
function wwEqBund(dd, x, z, dx, dz, h, t) {
  const { box } = dd
  box('eqBundCoat', [dx - 2 * t, 0.05, dz - 2 * t], [x, 0.025, z])
  box('eqConcrete', [dx, h, t], [x, h / 2, z - dz / 2 + t / 2])
  box('eqConcrete', [dx, h, t], [x, h / 2, z + dz / 2 - t / 2])
  box('eqConcrete', [t, h, dz - 2 * t], [x - dx / 2 + t / 2, h / 2, z])
  box('eqConcrete', [t, h, dz - 2 * t], [x + dx / 2 - t / 2, h / 2, z])
  for (const s of [-1, 1]) box('eqYellow', [dx + 0.004, 0.012, t + 0.004], [x, h + 0.006, z + s * (dz / 2 - t / 2)])
  for (const s of [-1, 1]) box('eqYellow', [t + 0.004, 0.012, dz - 2 * t], [x + s * (dx / 2 - t / 2), h + 0.006, z])
  box('eqDark', [0.3, 0.012, 0.3], [x - dx / 2 + t + 0.2, 0.056, z + dz / 2 - t - 0.2])
}

/**
 * A 1000 l IBC: a steel pallet, a galvanised tube cage over the bottle, the bottle's filler cap and the DN50 outlet
 * valve on its front (the bottle itself is a rig link, translucent, with the level column inside).
 * In: the drawing helpers, the IBC's place { x, z, w, d, pallet, h, bundFloor }. Out: nothing.
 */
function wwEqIbc(dd, ibc) {
  const { g, put, box, cyl } = dd
  const { x, z, w, d, pallet, h, bundFloor } = ibc
  const y0 = bundFloor
  box('eqSteelGrey', [w, 0.03, d], [x, y0 + pallet - 0.015, z])
  for (const s of [-1, 0, 1]) box('eqSteelGrey', [w, pallet - 0.03, 0.1], [x, y0 + (pallet - 0.03) / 2, z + s * (d / 2 - 0.05)])
  box('eqHdpe', [w - 0.06, 0.04, d - 0.06], [x, y0 + pallet + 0.02, z])
  const top = y0 + h
  const tube = (a, b) => put('eqGalv', g.sweep(wwEqTube(0.01, 8), [wwEqV8(a), wwEqV8(b)], { caps: true }))
  for (let i = 0; i <= 7; i++) {
    const t = -w / 2 + (w * i) / 7
    for (const s of [-1, 1]) tube([x + t, y0 + pallet, z + (s * d) / 2], [x + t, top, z + (s * d) / 2])
  }
  for (let i = 1; i < 6; i++) {
    const t = -d / 2 + (d * i) / 6
    for (const s of [-1, 1]) tube([x + (s * w) / 2, y0 + pallet, z + t], [x + (s * w) / 2, top, z + t])
  }
  for (let i = 0; i <= 6; i++) {
    const yy = y0 + pallet + 0.02 + ((top - y0 - pallet - 0.02) * i) / 6
    tube([x - w / 2, yy, z - d / 2], [x + w / 2, yy, z - d / 2])
    tube([x - w / 2, yy, z + d / 2], [x + w / 2, yy, z + d / 2])
    tube([x - w / 2, yy, z - d / 2], [x - w / 2, yy, z + d / 2])
    tube([x + w / 2, yy, z - d / 2], [x + w / 2, yy, z + d / 2])
  }
  cyl('eqHdpe', 0.11, 0.06, [x, top - 0.02, z])
  cyl('eqBlack', 0.12, 0.04, [x, top + 0.02, z])
  const n = WW_NOZZLES.T102_OUTLET
  cyl('eqBlack', 0.045, 0.1, [n.at[0] - 0.05, n.at[1], n.at[2]], 'x', 16)
  box('eqBlack', [0.12, 0.02, 0.03], [n.at[0] - 0.05, n.at[1] + 0.06, n.at[2]])
}

/**
 * A metering pump's backboard on a bund wall: a white polypropylene board on two posts, the pump's shelf on brackets,
 * a calibration column, and the pump's fan (on its hub) under the smoked cowl. In: the drawing helpers, the board's
 * face x, its centre z, which way it faces (+1 +X, -1 -X), its width. Out: nothing.
 */
function wwEqDoserBoard(dd, fx, zc, face, width) {
  const { g, put, box, cyl } = dd
  box('eqHdpe', [0.02, 1.5, width], [fx - face * 0.01, 0.95, zc])
  for (const s of [-1, 1]) box('eqGalv', [0.06, 1.8, 0.06], [fx - face * 0.03, 0.9, zc + (s * width) / 2])
  box('eqWhite', [0.004, 0.25, width - 0.1], [fx + face * 0.002, 1.5, zc])
}

/**
 * The coagulant area: the bund, T-102 (the IBC) and P-102's panel on the bund's east wall with the shelf and a
 * calibration column. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawCoagulant(dd) {
  const { g, put, box, cyl } = dd
  const bund = WW_EQUIPMENT.T102_BUND
  wwEqBund(dd, bund.at[0], bund.at[2], bund.dx, bund.dz, bund.h, 0.2)
  wwEqIbc(dd, WW_EQ_IBC)
  const fx = bund.at[0] + bund.dx / 2 + 0.02
  const zc = bund.at[2]
  wwEqDoserBoard(dd, fx, zc, 1, 1.3)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P102)
  cyl('eqHdpe', 0.03, 0.5, [fx + 0.05, 1.3, zc - 0.48])
  cyl('eqBlack', 0.035, 0.02, [fx + 0.05, 1.56, zc - 0.48])
  box('eqWhite', [0.64, 0.08, 0.004], [bund.at[0], 0.42, bund.at[2] + bund.dz / 2 + 0.003])
}

/**
 * A metering pump's shelf on two brackets off its board. In: the drawing helpers, the pump's WW_EQ_DOSERS entry.
 * Out: nothing.
 */
function wwEqDoserShelf(dd, p) {
  const { g, put, box } = dd
  const [x, y, z] = p.at
  const back = x - Math.sin(p.yaw) * 0.25
  box('eqGalv', [0.5, 0.02, 0.52], [x, y - 0.01, z])
  for (const s of [-1, 1]) put('eqGalv', wwEqBeam(g, [back, y - 0.35, z + s * 0.2], [x + Math.sin(p.yaw) * 0.22, y - 0.02, z + s * 0.2], [0.03, 0.03]))
}

/** The metering pumps' fans on their hubs, and their grilles. In: the drawing helpers. Out: nothing. */
function wwEqDrawDosers(dd) {
  const { g, cyl, moving } = dd
  for (const [name, p] of Object.entries(WW_EQ_DOSERS)) {
    const fan = wwEqPlace(WW_EQ_DOSER_FAN, 1, p.yaw, p.at)
    cyl('eqDark', 0.07, 0.004, [fan[0], fan[1] + 0.051, fan[2]], 'y', 24)
    const blades = []
    for (let i = 0; i < 6; i++) {
      const a = (i * WW_EQ_PI) / 3
      blades.push(g.transform(g.box([0.055, 0.03, 0.006], [0.037, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
    }
    moving.push({ desc: g.merge(...blades, g.cylinder(0.014, 0.034, [0, 0, 0], { segments: 14 })), material: 'eqYellow', link: `${name}Hub` })
  }
}

/**
 * T-301, the clear-well: a reinforced concrete box 12.6 x 8.6 x 3.6 (§3.6) with a 0.35 m roof slab, the four baffle
 * walls inside with their serpentine openings, five sight windows through its west wall (one per pass, framed in
 * stainless, each with a level scale), roof hatches, vents, an upstand kerb and a guard rail round the roof edge, the
 * walkway painted on the roof, the formwork's tie cones on the front, and the puddle flanges of the wall penetrations.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawClearWell(dd) {
  const { g, put, box, bbox, cyl } = dd
  const T = WW_EQUIPMENT.T301
  const [x0, x1, z0, z1] = T.box
  const w = T.wall
  const top = T.top
  const roofU = WW_ELEV.ROOF_SLAB_UNDERSIDE
  const C = WW_EQUIPMENT.T301_COMPARTMENTS
  const win = WW_EQ_T301_WIN
  let west = g.box(wwEqV8([w, roofU, z1 - z0]), wwEqV8([x0 + w / 2, roofU / 2, (z0 + z1) / 2]))
  west = g.subtract(west, ...WW_EQ_T301_PASSES.map((p) => g.box(wwEqV8([w + 0.1, win.y1 - win.y0, win.width]), wwEqV8([x0 + w / 2, (win.y0 + win.y1) / 2, (p.z0 + p.z1) / 2]))))
  put('eqConcreteWall', west)
  box('eqConcreteWall', [w, roofU, z1 - z0], [x1 - w / 2, roofU / 2, (z0 + z1) / 2])
  box('eqConcreteWall', [x1 - x0 - 2 * w, roofU, w], [(x0 + x1) / 2, roofU / 2, z0 + w / 2])
  box('eqConcreteWall', [x1 - x0 - 2 * w, roofU, w], [(x0 + x1) / 2, roofU / 2, z1 - w / 2])
  // the roof slab, 50 mm proud of the walls, and its upstand kerb
  box('eqConcreteWall', [x1 - x0 + 0.1, top - roofU, z1 - z0 + 0.1], [(x0 + x1) / 2, (top + roofU) / 2, (z0 + z1) / 2])
  const k = 0.15
  box('eqConcreteWall', [x1 - x0 + 0.1, 0.15, k], [(x0 + x1) / 2, top + 0.075, z0 - 0.05 + k / 2])
  box('eqConcreteWall', [x1 - x0 + 0.1, 0.15, k], [(x0 + x1) / 2, top + 0.075, z1 + 0.05 - k / 2])
  box('eqConcreteWall', [k, 0.15, z1 - z0 - 0.2], [x0 - 0.05 + k / 2, top + 0.075, (z0 + z1) / 2])
  box('eqConcreteWall', [k, 0.15, z1 - z0 - 0.2], [x1 + 0.05 - k / 2, top + 0.075, (z0 + z1) / 2])
  // the floor inside; the baffle walls (structural, floor to roof) with 1.2 m openings at alternate ends, so the
  // water snakes from pass 1 at the back to the sump in pass 5's east end
  box('eqConcrete', [C.x1 - C.x0, 0.02, z1 - z0 - 2 * w], [(x0 + x1) / 2, 0.01, (z0 + z1) / 2])
  const gap = 1.2
  for (let i = 1; i < C.count; i++) {
    const zb = C.z0 + C.pitch * i
    const openEast = i % 2 === 1
    const xa = openEast ? C.x0 : C.x0 + gap
    const xb = openEast ? C.x1 - gap : C.x1
    box('eqConcreteWall', [xb - xa, roofU, C.baffle], [(xa + xb) / 2, roofU / 2, zb])
  }
  // the windows' stainless frames, a level scale beside each (0 at the floor, 10 ticks to the 3.0 overflow) and a
  // pass-number plate over each
  for (const p of WW_EQ_T301_PASSES) {
    const zc = (p.z0 + p.z1) / 2
    const hw = win.width / 2
    const yc = (win.y0 + win.y1) / 2
    const hgt = win.y1 - win.y0
    for (const s of [-1, 1]) box('eqStainless', [0.012, hgt + 0.1, 0.05], [x0 - 0.006, yc, zc + s * (hw + 0.025)])
    for (const y of [win.y0 - 0.025, win.y1 + 0.025]) box('eqStainless', [0.012, 0.05, win.width + 0.1], [x0 - 0.006, y, zc])
    for (let i = 0; i <= 10; i++) {
      const wd = i % 5 === 0 ? 0.08 : 0.045
      box('eqBlack', [0.006, 0.012, wd], [x0 - 0.004, (WW_ELEV.T301_OVERFLOW * i) / 10, zc + hw + 0.06 + wd / 2])
    }
  }
  // roof hatches over pass 1, the sump and pass 3; two vents with insect screens
  for (const [hx, hz] of [[3.0, -7.2], [5.4, -1.45], [-5.3, -3.0]]) {
    bbox('eqGalv', [0.9, 0.08, 0.9], [hx, top + 0.04, hz], 0.01)
    bbox('eqGalv', [0.82, 0.03, 0.82], [hx, top + 0.095, hz], 0.006)
    box('eqBlack', [0.12, 0.025, 0.03], [hx, top + 0.12, hz + 0.38])
  }
  for (const [vx, vz] of [[-5.4, -7.5], [5.5, -7.5]]) {
    cyl('eqGalv', 0.1, 0.5, [vx, top + 0.25, vz])
    put('eqGalv', g.lathe([[0, top + 0.5], [0.22, top + 0.5], [0.22, top + 0.52], [0, top + 0.62]], { segments: 20, center: wwEqV8([vx, 0, vz]) }))
  }
  // the roof walkway painted green between yellow lines; the guard rail round the roof edge, open where the stair
  // to the roof lands at the walkway's east end; a rail along the gallery's edge with gaps to reach the valves
  const wk = WW_EQUIPMENT.ROOF_WALKWAY.box
  box('eqGreen', [wk[1] - wk[0] - 0.4, 0.004, wk[3] - wk[2]], [(wk[0] + wk[1]) / 2, top + 0.002, (wk[2] + wk[3]) / 2])
  for (const zz of [wk[2], wk[3]]) box('eqYellow', [wk[1] - wk[0] - 0.4, 0.005, 0.06], [(wk[0] + wk[1]) / 2, top + 0.003, zz])
  const e = 0.12
  wwEqRail(g, put, [[x1 - e, wk[2] + 0.05], [x1 - e, z0 + e], [x0 + e, z0 + e], [x0 + e, z1 - e], [x1 - e, z1 - e], [x1 - e, -0.9]], top + 0.15)
  wwEqRail(g, put, [[-0.6, wk[2] - 0.08], [0.9, wk[2] - 0.08]], top)
  wwEqRail(g, put, [[2.3, wk[2] - 0.08], [3.9, wk[2] - 0.08]], top)
  // the front face: expansion joints, the formwork's tie cones in rows, the nameplate's white plate
  for (const xx of [-2.1, 2.1]) box('eqDark', [0.02, roofU, 0.006], [xx, roofU / 2, z1 + 0.002])
  for (let xx = x0 + 0.6; xx < x1 - 0.3; xx += 1.2) for (const yy of [0.6, 1.8, 3.0]) cyl('eqDark', 0.012, 0.006, [xx, yy, z1 + 0.002], 'z', 8)
  box('eqWhite', [1.36, 0.17, 0.004], [-3.8, 3.42, z1 + 0.051])
  // the west nameplate on the slab's edge, above the alum line that runs under the slab
  box('eqWhite', [0.004, 0.13, 1.06], [x0 - 0.051, 3.42, -4.0])
  // the puddle flanges where the suction lines and the overflow pass through the walls
  for (const n of ['T301_P203_SUCTION', 'T301_P501A_SUCTION', 'T301_P501B_SUCTION', 'T301_OVERFLOW']) {
    const nz = WW_NOZZLES[n]
    const axis = Math.abs(nz.dir[0]) > 0.5 ? 'x' : 'z'
    cyl('eqDark', wwEqPipeR(nz.dn) * 1.6, 0.01, nz.at.map((v, i) => v - nz.dir[i] * 0.004), axis, 24)
  }
  // the roof tappings: sockets cast into the slab
  for (const n of ['T301_LT', 'T301_LSHH', 'T301_LSLL', 'T301_AIT401_SAMPLE']) {
    const nz = WW_NOZZLES[n]
    cyl('eqStainless', wwEqPipeR(nz.dn) + 0.004, nz.at[1] - top, [nz.at[0], (nz.at[1] + top) / 2, nz.at[2]])
  }
}

/**
 * T-103, the flocculator on the clear-well's roof: its shell with a front sight window, the curb angle, the outlet
 * launder behind the +8.1 weir, the bridge across the top (two channels, a chequer-plate deck, rails), M-103's drive on
 * it (a helical-bevel gearbox under the 0.37 kW motor), the reel that turns on M103Reel (shaft, two arms top and
 * bottom carrying four blades), a caged ladder from the roof, the nozzle stubs, and the monorail over it with its hoist
 * parked. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawT103(dd) {
  const { g, put, tread, box, bbox, cyl, moving } = dd
  const { x, z, r, base, h } = WW_EQ_T103
  const ro = r + WW_EQ_SHELL
  const top = base + h
  put('eqTankPaint', wwEqWindowedShell(g, x, z, r, base, h, WW_EQ_T103_WIN))
  put('eqTankPaint', g.lathe([[ro, base], [ro + 0.06, base], [ro + 0.06, base + 0.02], [ro, base + 0.02]], { segments: 64, center: [x, 0, z] }))
  put('eqTankPaint', g.lathe([[ro, top - 0.06], [ro + 0.07, top - 0.06], [ro + 0.07, top], [ro, top]], { segments: 64, center: [x, 0, z] }))
  cyl('eqDark', r, 0.02, [x, base + 0.01, z], 'y', 48)
  wwEqWindowFrame(dd, x, z, ro, WW_EQ_T103_WIN, base, base + 4.5)
  // the outlet launder along the east wall inside, its weir crest at +8.1
  box('eqTankPaint', [0.012, 0.3, 1.4], [x + r - 0.3, WW_ELEV.FLOC_WL - 0.15, z])
  box('eqTankPaint', [0.3, 0.012, 1.4], [x + r - 0.15, WW_ELEV.FLOC_WL - 0.3, z])
  // the bridge: two channels east-west across the rim, a chequer-plate deck between them, rails both sides
  const bw = 0.9
  for (const s of [-1, 1]) box('eqSteelGrey', [2 * ro + 0.3, 0.2, 0.08], [x, top + 0.1, z + s * (bw / 2 + 0.04)])
  tread(g.box(wwEqV8([2 * ro + 0.3, 0.03, bw]), wwEqV8([x, WW_EQ_BRIDGE_Y - 0.015, z])))
  for (const s of [-1, 1]) wwEqRail(g, put, [[x - ro - 0.15, z + s * (bw / 2 + 0.06)], [x + ro + 0.15, z + s * (bw / 2 + 0.06)]], WW_EQ_BRIDGE_Y)
  // M-103's drive: a gearbox on a base plate on the bridge, the motor on top, its fan cowl at about +9.3
  const [dx, dy, dz] = WW_EQ_M103_DRIVE
  box('eqSteelGrey', [0.5, 0.03, 0.5], [dx, dy + 0.015, dz])
  bbox('eqMotor', [0.34, 0.32, 0.3], [dx, dy + 0.19, dz], 0.02)
  cyl('eqMotor', 0.12, 0.2, [dx, dy + 0.45, dz])
  cyl('eqMotor', 0.09, 0.2, [dx, dy + 0.62, dz])
  cyl('eqGalv', 0.1, 0.08, [dx, dy + 0.76, dz])
  box('eqMotor', [0.1, 0.08, 0.1], [dx + 0.13, dy + 0.5, dz])
  // its local control station on the bridge
  box('eqGalv', [0.05, 1.1, 0.05], [x + 0.75, dy + 0.55, z + 0.5])
  bbox('eqWhite', [0.16, 0.24, 0.09], [x + 0.75, dy + 1.12, z + 0.55], 0.008)
  cyl('eqRed', 0.016, 0.025, [x + 0.75, dy + 1.06, z + 0.6], 'z', 16)
  box('eqWhite', [0.18, 0.06, 0.004], [x + 0.75, dy + 1.33, z + 0.597])
  // the reel on M103Reel (drawn in the reel frame: x, z about the tank's axis, y in world metres)
  const R = []
  const rb = (s, c) => R.push(g.box(wwEqV8(s), wwEqV8(c)))
  const { y0, y1, tip, bladeW, innerR } = WW_EQ_REEL
  R.push(g.cylinder(0.04, dy - y0 + 0.1, wwEqV8([0, (dy + y0) / 2, 0]), { segments: 14 }))
  for (const y of [y0 + 0.1, y1 - 0.1]) rb([2 * tip, 0.08, 0.06], [0, y, 0])
  for (const s of [-1, 1]) {
    rb([bladeW, y1 - y0, 0.025], [s * (tip - bladeW / 2), (y0 + y1) / 2, 0])
    rb([bladeW, y1 - y0, 0.025], [s * (innerR + bladeW / 2), (y0 + y1) / 2, 0])
    for (const y of [5.3, 6.6]) rb([tip - innerR, 0.04, 0.03], [(s * (tip + innerR)) / 2, y, 0])
  }
  moving.push({ desc: g.merge(...R), material: 'eqFilterPaint', link: 'M103Reel' })
  moving.push({ desc: g.box([0.03, 0.4, 0.084], [0.03, dy - 0.4, 0]), material: 'eqYellow', link: 'M103Reel' })
  cyl('eqSteelGrey', 0.08, 0.15, [x, base + 0.1, z])
  // a caged ladder up the shell's south-east side from the roof walkway to the bridge
  const la = WW_EQ_PI / 4
  wwEqLadderRadial(dd, [x + (ro + 0.2) * Math.cos(la), base, z + (ro + 0.2) * Math.sin(la)], la, WW_EQ_BRIDGE_Y + 1.0)
  for (const n of ['T103_INLET', 'T103_OUTLET', 'T103_OVERFLOW']) wwEqStub(g, put, WW_NOZZLES[n], WW_EQ_STUB, 'eqTankPaint')
  box('eqWhite', [0.64, 0.1, 0.006], [x - 0.65, 7.9, wwEqShellZ(WW_EQ_T103, 0.65) + 0.003])
  // the monorail: a yellow I-beam at +10.8 from over the drive west to the drop zone at x -7.6, end stops, two
  // hangers up to the roof steel; its chain hoist parked over the drive
  const M = WW_EQUIPMENT.MONORAIL
  const my = M.at[1]
  const mz = M.at[2]
  const mx0 = M.x0 - 0.2
  const mx1 = M.x1 + 0.3
  const mc = (mx0 + mx1) / 2
  box('eqYellow', [mx1 - mx0, 0.014, 0.15], [mc, my + 0.007, mz])
  box('eqYellow', [mx1 - mx0, 0.014, 0.15], [mc, my + 0.293, mz])
  box('eqYellow', [mx1 - mx0, 0.272, 0.009], [mc, my + 0.15, mz])
  for (const ex of [mx0, mx1]) box('eqRed', [0.02, 0.32, 0.17], [ex, my + 0.15, mz])
  const hangTop = 12.6
  for (const hx of [mx0 + 0.3, mx1 - 0.3]) box('eqSteelGrey', [0.1, hangTop - my - 0.3, 0.1], [hx, (hangTop + my + 0.3) / 2, mz])
  const hx = M.x1
  bbox('eqYellow', [0.28, 0.24, 0.22], [hx, my - 0.17, mz], 0.02)
  for (const s of [-1, 1]) cyl('eqSteelGrey', 0.04, 0.03, [hx + s * 0.08, my + 0.02, mz - 0.09], 'z', 12)
  cyl('eqSteelGrey', 0.006, 0.45, [hx, my - 0.5, mz])
  bbox('eqYellow', [0.08, 0.12, 0.06], [hx, my - 0.78, mz], 0.01)
  box('eqWhite', [0.32, 0.08, 0.004], [-5.8, 10.95, mz + 0.0065])
}

/**
 * An open-topped steel box: four walls, a floor, a flange round the rim and vertical stiffeners every 0.5 m.
 * In: the drawing helpers, centre x and z, size, bottom and top y, material. Out: nothing.
 * Example: wwEqOpenBox(dd, -1.6, -4.0, 1.0, 2.0, 7.3, 8.3, 'eqFilterPaint') for the splitter box.
 */
function wwEqOpenBox(dd, x, z, dx, dz, y0, y1, mat) {
  const { box } = dd
  const t = 0.012
  const h = y1 - y0
  const yc = (y0 + y1) / 2
  box(mat, [dx, h, t], [x, yc, z - dz / 2 + t / 2])
  box(mat, [dx, h, t], [x, yc, z + dz / 2 - t / 2])
  box(mat, [t, h, dz - 2 * t], [x - dx / 2 + t / 2, yc, z])
  box(mat, [t, h, dz - 2 * t], [x + dx / 2 - t / 2, yc, z])
  box(mat, [dx, t, dz], [x, y0 + t / 2, z])
  for (const s of [-1, 1]) box(mat, [dx + 0.08, 0.012, 0.05], [x, y1 - 0.006, z + s * (dz / 2 + 0.013)])
  for (const s of [-1, 1]) box(mat, [0.05, 0.012, dz + 0.08], [x + s * (dx / 2 + 0.013), y1 - 0.006, z])
  for (let xx = x - dx / 2 + 0.25; xx < x + dx / 2; xx += 0.5) box(mat, [0.05, h - 0.1, 0.012], [xx, yc, z - dz / 2 - 0.006])
}

/**
 * The influent splitter box on its stand over the roof, and the two weir boxes on the roof (the filtered-water outlet
 * weir and the filter-to-waste weir): steel boxes with their weir plates and grating covers, the nozzle stubs and the
 * white plates of their nameplates. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawSplitterAndWeirs(dd) {
  const { g, put, tread, box, cyl } = dd
  const S = WW_EQUIPMENT.SPLITTER_BOX
  const [sx, sy, sz] = S.at
  const sTop = sy + 1.0
  wwEqOpenBox(dd, sx, sz, S.dx, S.dz, sy, sTop, 'eqFilterPaint')
  // the two weir plates at +7.7, each closing off an outlet chamber on the box's east side, and the divider between
  for (const s of [-1, 1]) box('eqFilterPaint', [0.012, WW_ELEV.FILTER_INLET_WEIR - sy, S.dz / 2 - 0.05], [sx + 0.15, (sy + WW_ELEV.FILTER_INLET_WEIR) / 2, sz + s * (S.dz / 4)])
  box('eqFilterPaint', [0.35, sTop - sy, 0.012], [sx + 0.32, (sy + sTop) / 2, sz])
  // the stand: four legs to the roof, bracing on both sides
  for (const ox of [-1, 1]) for (const oz of [-1, 1]) box('eqSteelGrey', [0.1, sy - 3.6, 0.1], [sx + ox * (S.dx / 2 - 0.05), (sy + 3.6) / 2, sz + oz * (S.dz / 2 - 0.05)])
  for (const oz of [-1, 1]) put('eqSteelGrey', wwEqBeam(g, [sx - S.dx / 2 + 0.05, 3.8, sz + oz * (S.dz / 2 - 0.05)], [sx + S.dx / 2 - 0.05, sy - 0.2, sz + oz * (S.dz / 2 - 0.05)], [0.06, 0.06]))
  tread(g.box(wwEqV8([S.dx - 0.05, 0.03, 0.4]), wwEqV8([sx, sTop + 0.015, sz - S.dz / 2 + 0.2])))
  box('eqWhite', [0.42, 0.07, 0.004], [sx, 8.15, sz + S.dz / 2 + 0.003])
  for (const n of ['SPLITTER_IN', 'SPLITTER_OUT_A', 'SPLITTER_OUT_B']) wwEqStub(g, put, WW_NOZZLES[n], 0.1, 'eqFilterPaint')
  for (const key of ['OUTLET_WEIR_BOX', 'FTW_WEIR_BOX']) {
    const W = WW_EQUIPMENT[key]
    const [wx, wy, wz] = W.at
    wwEqOpenBox(dd, wx, wz, W.dx, W.dz, wy, W.top, 'eqFilterPaint')
    box('eqFilterPaint', [0.012, WW_ELEV.OUTLET_WEIR_CREST - wy, W.dz - 0.03], [wx, (wy + WW_ELEV.OUTLET_WEIR_CREST) / 2, wz])
    tread(g.box(wwEqV8([W.dx + 0.02, 0.025, W.dz + 0.02]), wwEqV8([wx, W.top + 0.0125, wz])))
    box('eqWhite', [0.44, 0.065, 0.004], [wx, 5.45, wz + W.dz / 2 + 0.002])
    wwEqStub(g, put, WW_NOZZLES[`${key}_IN`], 0.15, 'eqFilterPaint')
  }
  wwEqStub(g, put, WW_NOZZLES.FTW_WEIR_BOX_OUT, 0.15, 'eqFilterPaint')
  const dose = WW_NOZZLES.OUTLET_WEIR_BOX_DOSE
  cyl('eqStainless', 0.012, 0.1, [dose.at[0], dose.at[1] - 0.05, dose.at[2]], 'y', 10)
}

/**
 * F-201A/B, the rapid gravity sand filters: painted steel boxes on the clear-well's roof with girders and stiffeners, a
 * front sight window, the plenum, nozzle floor, gravel and sand inside, the washwater gullet at the west end and two
 * troughs along x, the air-scour lateral header, an internal overflow box, the nozzle stubs, and the bubbles that rise
 * on their rig layers while a filter scours. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawFilters(dd) {
  const { g, put, box, cyl, moving } = dd
  const F = WW_EQ_FILTER
  const W = WW_EQ_FILTER_WIN
  for (const f of ['F201A', 'F201B']) {
    const E = WW_EQUIPMENT[f]
    const [x, y0, z] = E.at
    const { dx, dz } = E
    const y1 = F.top
    const h = y1 - y0
    const yc = (y0 + y1) / 2
    const t = F.wall
    const zf = z + dz / 2
    let front = g.box(wwEqV8([dx, h, t]), wwEqV8([x, yc, zf - t / 2]))
    front = g.subtract(front, g.box(wwEqV8([W.width, W.y1 - W.y0, 0.1]), wwEqV8([x, (W.y0 + W.y1) / 2, zf - t / 2])))
    put('eqFilterPaint', front)
    box('eqFilterPaint', [dx, h, t], [x, yc, z - dz / 2 + t / 2])
    box('eqFilterPaint', [t, h, dz - 2 * t], [x - dx / 2 + t / 2, yc, z])
    box('eqFilterPaint', [t, h, dz - 2 * t], [x + dx / 2 - t / 2, yc, z])
    // a girder round the top and one at mid height (cut at the window), stiffeners on the back
    for (const s of [-1, 1]) box('eqFilterPaint', [dx + 0.1, 0.1, 0.05], [x, y1 - 0.05, z + s * (dz / 2 + 0.025)])
    for (const s of [-1, 1]) box('eqFilterPaint', [0.05, 0.1, dz], [x + s * (dx / 2 + 0.025), y1 - 0.05, z])
    for (const s of [-1, 1]) box('eqFilterPaint', [(dx - W.width) / 2 - 0.06, 0.08, 0.05], [x + s * (dx / 2 + W.width / 2 + 0.06) / 2, 6.6, zf + 0.025])
    box('eqFilterPaint', [dx + 0.1, 0.08, 0.05], [x, 6.6, z - dz / 2 - 0.025])
    for (let xx = x - dx / 2 + 0.45; xx < x + dx / 2 - 0.2; xx += 0.5) box('eqFilterPaint', [0.08, h - 0.15, 0.05], [xx, yc, z - dz / 2 - 0.025])
    // the window's frame
    const wy = (W.y0 + W.y1) / 2
    const wh = W.y1 - W.y0
    for (const s of [-1, 1]) box('eqStainless', [0.05, wh + 0.1, 0.012], [x + s * (W.width / 2 + 0.025), wy, zf + 0.006])
    for (const yy of [W.y0 - 0.025, W.y1 + 0.025]) box('eqStainless', [W.width + 0.1, 0.05, 0.012], [x, yy, zf + 0.006])
    // inside: the plenum's dark void, the nozzle floor with its mushroom heads, the gravel and the sand
    const iw = dx - 2 * t
    const id = dz - 2 * t
    box('eqDark', [iw, F.plenumTop - y0 - 0.03, id], [x, (y0 + F.plenumTop - 0.03) / 2, z])
    box('eqGalv', [iw, 0.03, id], [x, F.plenumTop - 0.015, z])
    for (let i = 0; i < 7; i++) cyl('eqBlack', 0.022, 0.04, [x - 0.33 + i * 0.11, F.plenumTop + 0.02, zf - t - 0.04], 'y', 10)
    box('eqGravel', [iw - F.gulletW, F.gravelTop - F.plenumTop, id], [x + F.gulletW / 2, (F.plenumTop + F.gravelTop) / 2, z])
    box('eqSand', [iw - F.gulletW, F.sandTop - F.gravelTop, id], [x + F.gulletW / 2, (F.gravelTop + F.sandTop) / 2, z])
    // the gullet at the west end: a channel from the plenum's top to 0.15 over the trough lip
    const gx = x - dx / 2 + t + F.gulletW
    box('eqFilterPaint', [0.012, WW_ELEV.TROUGH_LIP + 0.15 - F.plenumTop, id], [gx, (F.plenumTop + WW_ELEV.TROUGH_LIP + 0.15) / 2, z])
    box('eqFilterPaint', [F.gulletW, 0.012, id], [gx - F.gulletW / 2, F.sandTop, z])
    // the two washwater troughs along x, lip +5.6, 0.35 deep, from the gullet to the east wall
    for (const tz of [z - id / 6 - 0.1, z + id / 6 + 0.1]) {
      const tx0 = gx
      const tx1 = x + dx / 2 - t
      const tl = tx1 - tx0
      const tc = (tx0 + tx1) / 2
      const ty = WW_ELEV.TROUGH_LIP
      box('eqFilterPaint', [tl, F.troughDepth, 0.008], [tc, ty - F.troughDepth / 2, tz - F.troughW / 2])
      box('eqFilterPaint', [tl, F.troughDepth, 0.008], [tc, ty - F.troughDepth / 2, tz + F.troughW / 2])
      box('eqFilterPaint', [tl, 0.008, F.troughW], [tc, ty - F.troughDepth, tz])
      for (const s of [-1, 1]) box('eqStainless', [tl, 0.006, 0.02], [tc, ty, tz + s * (F.troughW / 2 + 0.006)])
    }
    // the air-scour header across the plenum's top, with its drop legs into the nozzle floor
    cyl('eqStainless', 0.05, iw - 0.1, [x, F.plenumTop + 0.06, z - 0.3], 'x', 16)
    for (let i = 0; i < 6; i++) cyl('eqStainless', 0.018, 0.05, [x - iw / 2 + 0.25 + (i * (iw - 0.5)) / 5, F.plenumTop + 0.03, z - 0.3], 'y', 10)
    // the internal overflow box at the back: crest +7.5, drained by the overflow nozzle
    const on = WW_NOZZLES[`${f}_OVERFLOW`]
    box('eqFilterPaint', [0.4, 0.3, 0.012], [on.at[0], WW_ELEV.FILTER_OVERFLOW - 0.15, z - dz / 2 + 0.25])
    box('eqFilterPaint', [0.4, 0.012, 0.25], [on.at[0], WW_ELEV.FILTER_OVERFLOW - 0.3, z - dz / 2 + 0.125])
    for (const n of ['AIR', 'BACKWASH', 'WASTE', 'OUTLET', 'DRAIN', 'INLET', 'OVERFLOW', 'DP_HI', 'DP_LO']) wwEqStub(g, put, WW_NOZZLES[`${f}_${n}`], WW_EQ_FILTER_STUB, 'eqFilterPaint')
    // the bearing beams it stands on, and the nameplate's white plate
    for (const s of [-1, 1]) box('eqSteelGrey', [dx + 0.1, 0.06, 0.15], [x, y0 + 0.03, z + s * (dz / 2 - 0.1)])
    box('eqWhite', [0.4, 0.11, 0.004], [x - 0.75, 7.4, zf + 0.002])
    // the bubbles on their three layers: a scatter of small white beads across the bed, each layer 0.3 m deep
    let seed = f === 'F201A' ? 11 : 29
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let L = 1; L <= WW_EQ_BUBBLE_LAYERS; L++) {
      const beads = []
      for (let i = 0; i < 60; i++) {
        const bx = (rnd() - 0.5) * (iw - F.gulletW - 0.1) + F.gulletW / 2
        const bz = (rnd() - 0.5) * (id - 0.1)
        const by = rnd() * 0.3
        const r = 0.012 + rnd() * 0.02
        beads.push(g.cylinder(r, r * 1.6, wwEqV8([bx, by, bz]), { segments: 8 }))
      }
      moving.push({ desc: g.merge(...beads), material: 'eqBubble', link: `${f}BubbleLayer${L}` })
    }
  }
}

/**
 * The filter top platform at +7.8 (§9.2): grating strips over the filter walls with open wells over each filter, its
 * legs to the roof, a guard rail round the edge and round each well; the stair from the roof walkway (two flights at
 * 38 degrees with a landing at +5.7, docs/wtp3/layout.md); and the stair from the floor to the roof with its landing.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawPlatformAndStairs(dd) {
  const { g, put, tread, box } = dd
  const P = WW_EQUIPMENT.FILTER_PLATFORM
  const [px0, px1, pz0, pz1] = P.box
  const y = P.y
  const deck = (xa, xb, za, zb) => tread(g.box(wwEqV8([xb - xa, 0.04, zb - za]), wwEqV8([(xa + xb) / 2, y - 0.02, (za + zb) / 2])))
  const A = WW_EQUIPMENT.F201A
  const Bf = WW_EQUIPMENT.F201B
  const wellZ0 = A.at[2] - A.dz / 2 + 0.3
  const wellZ1 = A.at[2] + A.dz / 2 - 0.3
  const wells = [A, Bf].map((f) => [f.at[0] - f.dx / 2 + 0.3, f.at[0] + f.dx / 2 - 0.3])
  // the strips: front, back, the west end, between the filters, the east end (the stair head)
  deck(px0, px1, wellZ1, pz1)
  deck(px0, px1, pz0, wellZ0)
  deck(px0, wells[0][0], wellZ0, wellZ1)
  deck(wells[0][1], wells[1][0], wellZ0, wellZ1)
  deck(wells[1][1], px1, wellZ0, wellZ1)
  // the deck's edge channels and the legs where it stands past the filters
  for (const zz of [pz0, pz1]) box('eqSteelGrey', [px1 - px0, 0.15, 0.06], [(px0 + px1) / 2, y - 0.1, zz])
  for (const xx of [px0, px1]) box('eqSteelGrey', [0.06, 0.15, pz1 - pz0], [xx, y - 0.1, (pz0 + pz1) / 2])
  for (const [lx, lz] of [[px0 + 0.05, pz0 + 0.05], [px0 + 0.05, pz1 - 0.05], [px1 - 0.05, pz0 + 0.05], [px1 - 0.05, pz1 - 0.05], [5.4, pz0 + 0.05]]) box('eqSteelGrey', [0.1, y - 3.6, 0.1], [lx, (y + 3.6) / 2, lz])
  // the guard rail round the platform, open at the stair head (x 4.96 ... 5.96 on the front edge), and round each well
  const sx0 = 4.96
  const sx1 = 5.96
  wwEqRail(g, put, [[sx0 - 0.05, pz1 - 0.04], [px0 + 0.04, pz1 - 0.04], [px0 + 0.04, pz0 + 0.04], [px1 - 0.04, pz0 + 0.04], [px1 - 0.04, pz1 - 0.04], [sx1 + 0.04, pz1 - 0.04]], y)
  for (const [wx0, wx1] of wells) wwEqRail(g, put, [[wx0, wellZ0], [wx1, wellZ0], [wx1, wellZ1], [wx0, wellZ1], [wx0, wellZ0]], y)
  // the stair from the roof walkway: flight 1 east along the roof's front strip, the landing at +5.7, flight 2 north
  // up to the platform's front edge
  const run = (5.7 - 3.6) / Math.tan((38 * WW_EQ_PI) / 180)
  const zc1 = -0.5
  const top = WW_EQUIPMENT.T301.top
  wwEqFlight(g, put, tread, [sx0 - run, top, zc1], [sx0, 5.7, zc1], 1.0)
  tread(g.box(wwEqV8([sx1 - sx0, 0.04, 1.0]), wwEqV8([(sx0 + sx1) / 2, 5.68, zc1])))
  box('eqSteelGrey', [sx1 - sx0 + 0.1, 0.15, 1.05], [(sx0 + sx1) / 2, 5.58, zc1])
  for (const [lx, lz] of [[sx0 + 0.05, zc1 + 0.45], [sx1 - 0.05, zc1 + 0.45], [sx1 - 0.05, zc1 - 0.45]]) box('eqSteelGrey', [0.08, 5.6 - top, 0.08], [lx, (5.6 + top) / 2, lz])
  wwEqRail(g, put, [[sx0, zc1 + 0.52], [sx1 + 0.04, zc1 + 0.52], [sx1 + 0.04, zc1 - 0.5]], 5.7)
  wwEqFlight(g, put, tread, [(sx0 + sx1) / 2, 5.7, zc1 - 0.5], [(sx0 + sx1) / 2, y, pz1], 1.0)
  // the stair from the floor to the roof (§9.2): one flight north at about 36 degrees, then a landing across the
  // trench to the roof walkway's east end
  const S = WW_EQUIPMENT.STAIR_TO_ROOF
  const [tx0, tx1, tz0, tz1] = S.box
  const tcx = (tx0 + tx1) / 2
  const trun = S.top / Math.tan((S.pitchDeg * WW_EQ_PI) / 180)
  wwEqFlight(g, put, tread, [tcx, 0, tz1], [tcx, S.top, tz1 - trun], S.width)
  const wk = WW_EQUIPMENT.ROOF_WALKWAY.box
  const lz0 = wk[2]
  const lz1 = tz1 - trun
  const lx0 = WW_EQUIPMENT.T301.box[1] + 0.05
  tread(g.box(wwEqV8([tx1 + 0.05 - lx0, 0.04, lz1 - lz0]), wwEqV8([(lx0 + tx1 + 0.05) / 2, S.top - 0.02, (lz0 + lz1) / 2])))
  box('eqSteelGrey', [tx1 + 0.05 - lx0, 0.15, 0.06], [(lx0 + tx1 + 0.05) / 2, S.top - 0.1, lz0])
  for (const [lx, lz] of [[tx1, lz0 + 0.05], [tx1, lz1 - 0.05], [7.25, lz0 + 0.05]]) box('eqSteelGrey', [0.1, S.top, 0.1], [lx, S.top / 2, lz])
  wwEqRail(g, put, [[lx0 + 0.05, lz0 + 0.04], [tx1 + 0.02, lz0 + 0.04], [tx1 + 0.02, lz1]], S.top)
  wwEqRail(g, put, [[lx0 + 0.05, lz1 - 0.04], [tx0 - 0.08, lz1 - 0.04]], S.top)
}

/**
 * B-204 in its acoustic hood: a painted sheet-steel enclosure on a base frame, louvred vents, a double door with
 * handles, the inlet filter-silencer on the west face, the cooling fan under a grille on the roof (its blades turn on
 * B204Hub), the discharge stub through the roof and the local control station. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawBlower(dd) {
  const { g, box, bbox, cyl, moving } = dd
  const { x0, x1, z0, z1, h, fan } = WW_EQ_HOOD
  const xc = (x0 + x1) / 2
  const zc = (z0 + z1) / 2
  box('eqSteelGrey', [x1 - x0, 0.1, z1 - z0], [xc, 0.05, zc])
  bbox('eqHoodPaint', [x1 - x0, h - 0.1, z1 - z0], [xc, 0.1 + (h - 0.1) / 2, zc], 0.02)
  // the doors on the front, their handles and the louvres beside them
  for (const s of [-1, 1]) {
    box('eqHoodPaint', [0.6, 1.2, 0.012], [xc + s * 0.31 - 0.2, 0.75, z1 + 0.006])
    box('eqBlack', [0.03, 0.18, 0.03], [xc - 0.2 + s * 0.06, 0.85, z1 + 0.025])
  }
  for (let i = 0; i < 8; i++) box('eqSteelGrey', [0.4, 0.02, 0.025], [x1 - 0.3, 0.45 + i * 0.1, z1 + 0.012])
  for (let i = 0; i < 8; i++) box('eqSteelGrey', [0.025, 0.02, 0.6], [x1 + 0.012, 0.45 + i * 0.1, zc])
  // the inlet filter-silencer on the west face: a round canister with its rain hood, on a flange at B204_INLET
  const n = WW_NOZZLES.B204_INLET
  cyl('eqHoodPaint', 0.2, 0.08, [n.at[0] - 0.04, n.at[1], n.at[2]], 'x', 24)
  cyl('eqSteelGrey', 0.24, 0.42, [n.at[0] - 0.29, n.at[1], n.at[2]], 'x', 28)
  cyl('eqDark', 0.2, 0.02, [n.at[0] - 0.505, n.at[1], n.at[2]], 'x', 24)
  cyl('eqSteelGrey', 0.27, 0.02, [n.at[0] - 0.52, n.at[1], n.at[2]], 'x', 28)
  // the roof grille and the cooling fan under it (on the hub, turning)
  cyl('eqDark', 0.26, 0.02, [fan[0], h + 0.01, fan[2]], 'y', 28)
  for (let i = -2; i <= 2; i++) box('eqSteelGrey', [0.5, 0.012, 0.012], [fan[0], h + 0.025, fan[2] + i * 0.1])
  const blades = []
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * WW_EQ_PI) / 5
    blades.push(g.transform(g.box([0.2, 0.01, 0.07], [0.12, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
  }
  moving.push({ desc: g.merge(...blades, g.cylinder(0.04, 0.04, [0, 0, 0], { segments: 14 })), material: 'eqSteelGrey', link: 'B204Hub' })
  // the discharge stub through the roof
  const dn = WW_NOZZLES.B204_DISCHARGE
  cyl('eqHoodPaint', wwEqPipeR(dn.dn) + 0.003, dn.at[1] - h, [dn.at[0], (dn.at[1] + h) / 2, dn.at[2]], 'y', 20)
  box('eqWhite', [0.64, 0.08, 0.004], [xc, 1.35, z1 + 0.002])
  // the local control station by the hood's front-east corner
  const [sx, sz] = WW_EQ_B204_STATION
  box('eqGalv', [0.05, 1.12, 0.05], [sx, 0.56, sz - 0.05])
  bbox('eqWhite', [0.16, 0.24, 0.09], [sx, 1.15, sz], 0.008)
  cyl('eqRed', 0.016, 0.025, [sx, 1.1, sz + 0.05], 'z', 16)
  cyl('eqYellow', 0.03, 0.004, [sx, 1.1, sz + 0.046], 'z', 20)
}

/**
 * The hypochlorite area: the bund, T-401 (the downloaded HDPE tank, translucent, with the level column inside) on its
 * base, the suction lance's head, and P-401A/B's board on the bund's west wall with their shelves.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawHypochlorite(dd) {
  const { box, cyl } = dd
  const T = WW_EQUIPMENT.T401_BUND
  const [x, , z] = T.at
  wwEqBund(dd, x, z, T.bundDx, T.bundDz, 0.3, 0.12)
  cyl('eqHdpe', 0.43, WW_EQ_T401_BASE - 0.05, [x, (WW_EQ_T401_BASE + 0.05) / 2, z], 'y', 32)
  const o = WW_NOZZLES.T401_OUTLET
  cyl('eqBlack', 0.04, 0.03, [o.at[0], o.at[1] - 0.015, o.at[2]], 'y', 16)
  const fx = x - T.bundDx / 2 - 0.02
  wwEqDoserBoard(dd, fx, (WW_EQ_DOSERS.P401A.at[2] + WW_EQ_DOSERS.P401B.at[2]) / 2, -1, 2.0)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P401A)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P401B)
  box('eqWhite', [0.62, 0.075, 0.004], [x, 0.22, z + T.bundDz / 2 + 0.003])
}

/**
 * The actuated valves (WW_VALVES): a wafer butterfly body in blue epoxy, a stem and mounting bracket, a pneumatic
 * rack-and-pinion actuator with its end caps, the solenoid valve on its side, and the yellow and black position
 * indicator on top, which turns with <XV>Ind. A filter valve's actuator stands up; XV-101's too.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawValves(dd) {
  const { g, box, cyl, moving } = dd
  for (const [name, v] of Object.entries(WW_VALVES)) {
    const r = wwEqPipeR(v.dn)
    const axis = Math.abs(v.dir[0]) > 0.5 ? 'x' : Math.abs(v.dir[1]) > 0.5 ? 'y' : 'z'
    const [x, y, z] = v.at
    cyl('eqPumpBlue', r + 0.035, v.len, v.at, axis, 28)
    // two lugs at the top and bottom where the clamp bolts pass
    for (const s of [-1, 1]) box('eqPumpBlue', [axis === 'x' ? v.len : 0.05, 0.04, axis === 'z' ? v.len : 0.05], [x, y + s * (r + 0.05), z])
    const top = wwEqActuatorTop(v)
    cyl('eqStainless', 0.018, top[1] - 0.17 - (y + r + 0.06), [x, (top[1] - 0.17 + y + r + 0.06) / 2, z], 'y', 10)
    box('eqGalv', [0.1, 0.012, 0.1], [x, top[1] - 0.17, z])
    // the actuator itself is the modelled one (wwEqValveRig's <XV>Actuator link)
    // the indicator on its frame: a black base and a yellow dome with a black stripe that shows the disc's position
    cyl('eqBlack', 0.05, 0.02, [x, top[1] - 0.05, z], 'y', 20)
    const dome = g.lathe([[0, 0], [0.045, 0], [0.045, 0.02], [0.03, 0.045], [0, 0.05]], { segments: 20 })
    moving.push({ desc: dome, material: 'eqYellow', link: `${name}Indicator` })
    moving.push({ desc: g.box([0.1, 0.012, 0.014], [0, 0.04, 0]), material: 'eqBlack', link: `${name}Indicator` })
  }
}

// ---- the drive -----------------------------------------------------------------------------------------------------

// The angles the drive integrates between steps (one placed part per script instance)
const wwEqAngle = {}
let wwEqBubblePhase = 0

/**
 * Wrap an angle to the revolute joints' -pi ... pi. In: rad. Out: rad. Example: wwEqWrap(4) is 4 - 2 pi.
 */
function wwEqWrap(a) {
  const t = 2 * WW_EQ_PI
  return a - t * Math.floor((a + WW_EQ_PI) / t)
}

/**
 * The joint value a vessel's level rig shows for the physics' level: the depth above the column's base, held to the
 * rig's range. In: the vessel's name (a WW_EQ_LEVELS key), the level in metres (view.levelsM). Out: metres.
 * Example: wwEqLevelJoint('F201A', 2.17) is 0.77 (the water 0.77 m over the sand).
 */
export function wwEqLevelJoint(name, levelM) {
  const L = WW_EQ_LEVELS[name]
  const v = (Number.isFinite(levelM) ? levelM : 0) - L.from
  return Math.max(0, Math.min(L.spec.height, v))
}

/**
 * Move the equipment to follow the plant: water columns, impellers and couplings, the flocculator reel, the valve
 * indicators, the air-scour bubbles and the wash's churned surface, and the run lamps.
 * In: ctx, the part's step context (ctx.dt, ctx.setJoint, ctx.setEmissive); view, the physics' view of this step
 * (§11.4: levelsM, speeds, valves, running, airScour, backwashing). Out: nothing.
 * Example: wwDriveEquipment(ctx, view) once per step, after the physics.
 */
export function wwDriveEquipment(ctx, view) {
  const dt = Number.isFinite(ctx.dt) ? ctx.dt : 0
  const levels = view.levelsM ?? {}
  for (const name of Object.keys(WW_EQ_LEVELS)) ctx.setJoint(`${name}Level`, wwEqLevelJoint(name, levels[name]))
  ctx.setJoint('T301Level', Math.max(0, Math.min(WW_ELEV.T301_OVERFLOW + 0.05, Number(levels.T301) || 0)))
  const speeds = view.speeds ?? {}
  const running = view.running ?? {}
  for (const m of WW_EQ_MACHINES) {
    const s = Math.max(0, Number(speeds[m]) || 0)
    const rate = m === 'M103' ? (WW_EQ_REEL_RPM / 60) * 2 * WW_EQ_PI : WW_EQ_SHOWN_REV_S * 2 * WW_EQ_PI
    wwEqAngle[m] = wwEqWrap((wwEqAngle[m] ?? 0) + s * rate * dt)
    ctx.setJoint(m === 'M103' ? 'M103Reel' : `${m}Impeller`, wwEqAngle[m])
    ctx.setEmissive(`${m}Run`, running[m] === true)
  }
  const valves = view.valves ?? {}
  for (const v of Object.keys(WW_VALVES)) ctx.setJoint(`${v}Ind`, Math.max(0, Math.min(1, Number(valves[v]) || 0)) * (WW_EQ_PI / 2))
  // the air scour: three bead layers rising through the water over the sand in turn; parked in the sand when off.
  // A wash churns the surface: the foam layer lights and bobs on the water.
  wwEqBubblePhase = (wwEqBubblePhase + dt / WW_EQ_BUBBLE_RISE_S) % 1
  for (const f of ['F201A', 'F201B']) {
    const depth = wwEqLevelJoint(f, levels[f])
    const scour = Math.max(0, Number(view.airScour?.[f]) || 0)
    const wash = Math.max(0, Number(view.backwashing?.[f]) || 0)
    for (let i = 1; i <= WW_EQ_BUBBLE_LAYERS; i++) {
      const p = (wwEqBubblePhase + (i - 1) / WW_EQ_BUBBLE_LAYERS) % 1
      ctx.setJoint(`${f}Bubbles${i}`, scour > 0.05 && depth > 0.35 ? 0.1 + p * (depth - 0.3) : 0)
    }
    const churn = scour > 0.05 || wash > 0.05
    const bob = churn ? 0.015 * Math.sin(wwEqBubblePhase * 2 * WW_EQ_PI * 3) : 0
    ctx.setJoint(`${f}Foam`, Math.max(0, depth + bob))
    ctx.setEmissive(`${f}Foam`, churn)
  }
}
