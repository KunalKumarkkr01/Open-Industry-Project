// WTP-3 water treatment works: the process hall's dressing, drawn for the ww.hall part (docs/wtp3/contract.md §9,
// docs/wtp3/layout.md "The hall"). The building shell is the scene's built-in building (bld_1: 4 x 3 sections, an
// 11 m eave, a portal roof); its own lamp and fan in every 10 m cell cannot be switched off, so the hall's lights hang
// between them. This module draws what stands inside it:
//   - the pipe and cable rack along z -11 (§9.2 PIPE_RACK): posts every 6 m, the pipe tier at +4.5, the instrument and
//     power ladders at +3.2 and +3.6, the ladders' cross-overs to the cabinet tops and risers down to the remote I/O
//   - floor paint: the main walkway, the aisles, keep-clear zones at the cabinets and doors, the loading zones at the
//     dock doors, the chemical areas; the covered floor trench of the P-501 suctions; the works drain channel
//   - LED high-bays hung from the roof steel, and hanging area signs
//   - safety equipment: emergency showers and eyewashes by both chemical bunds, extinguishers, a first-aid point, call
//     points, a life ring at the filter platform's stair, signs
//
// World metres, like wwLayout.js. Every top-level name starts with wwHall / WW_HALL_ (but not WW_HALL itself, the
// layout's), so it stays unique when the build joins this file with others.

import { WW_CLEARANCE, WW_DOORS, WW_EQUIPMENT, WW_HALL, WW_WALL_COLUMNS } from './wwLayout.js'

const WW_HALL_PI = Math.PI
const wwHallR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(6))
const wwHallV8 = (p) => p.map(wwHallR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

/**
 * The building's portal roof (contract §9, scaffold.md): the rafters' underside rises from the eave at the ±Z walls
 * to the ridge at z = 0 by tan 6 degrees a metre; the purlins sit on the rafters, and a light hangs from a purlin's
 * underside, `purlin` above the rafter's.
 */
export const WW_HALL_ROOF = { eave: WW_HALL.eaveY, halfWidth: 15, slope: Math.tan((6 * WW_HALL_PI) / 180), purlin: 0.45 }

/**
 * The height a light hung at z hangs from: the purlins' underside there.
 * In: world z inside the hall. Out: metres above the floor. Example: wwHallHangY(-4) is about 12.6.
 */
export function wwHallHangY(z) {
  const R = WW_HALL_ROOF
  return R.eave + (R.halfWidth - Math.abs(z)) * R.slope + R.purlin
}

/**
 * The building's own fixtures (src/render/parts/building.ts buildPortalRoof, measured from Roof_B.glb): in each 10 m
 * cell a 2.6 m lamp strip at the cell's x + 4.8 and a 1.6 m fan at x + 3.2, near z + 5.1 and z + 7.4 (moved onto the
 * nearest purlin). The hall's own lights keep 1.5 m or more clear of them. Out: [{ kind, x, z, r }].
 */
export const WW_HALL_BUILDING_FIXTURES = (() => {
  const out = []
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      out.push({ kind: 'lamp', x: -20 + 10 * i + 4.8, z: -15 + 10 * j + 5.1, r: 1.3 })
      out.push({ kind: 'fan', x: -20 + 10 * i + 3.2, z: -15 + 10 * j + 7.4, r: 0.8 })
    }
  }
  return out
})()

/**
 * The hall's LED high-bays, [x, z]: over the cabinet aisle, the process areas and the walkway, clear of the building's
 * lamps and fans and of the mixer monorail's hoist path (x -7.6 ... -4.0 at z -4).
 */
export const WW_HALL_HIGH_BAYS = [
  [-14.5, -12.8], [2.5, -12.8], [14.0, -12.8],
  [-13.0, -4.5], [1.5, -5.5], [11.0, -4.5],
  [-15.0, 5.5], [-5.0, 5.5], [5.0, 5.5], [15.0, 5.5],
  [-10.0, 12.0], [0.0, 12.0], [10.0, 12.0],
]
const WW_HALL_BAY_DROP = 1.6
const WW_HALL_BAY_R = 0.24

// the rack (§9.2): one row of T-posts at z -11, the pipe tier's cross arms at the top, the ladders on cantilevers
const WW_HALL_RACK = WW_EQUIPMENT.PIPE_RACK
const WW_HALL_RACK_ARM = 0.6
const WW_HALL_TRAY_W = 0.3
const WW_HALL_TRAY_RAIL = 0.08
// the ladders run on the rack's north side (toward the cabinets), the pipes on its top
const WW_HALL_TRAY_Z = WW_HALL_RACK.z - 0.35

// floor paint, a hair over the floor
const WW_HALL_PAINT_Y = 0.003
const WW_HALL_LINE_W = 0.08

// the works drain: a grated channel along the clear-well's back, where the overflows fall (layout.md)
export const WW_HALL_DRAIN = { z: -9.2, x0: -17.5, x1: 8.0, w: 0.3 }
// the P-501 suction trench (§9.2): along the clear-well's east wall, and a branch to each pump
export const WW_HALL_TRENCH = { x0: 6.4, x1: 7.2, z0: -6.95, z1: -0.1, branches: [[-6.6, 8.6], [-4.0, 8.6]], w: 0.6 }

// the safety stations: [x, z] of each emergency shower, extinguisher stand and first-aid point
const WW_HALL_SHOWERS = [[-12.4, 6.3], [16.4, 4.6]]
const WW_HALL_EXTINGUISHERS = [[-12.0, -13.9, 'CO2'], [7.6, -13.9, 'CO2'], [11.4, -13.9, 'CO2'], [-6.0, 13.6, 'FOAM'], [17.8, 8.0, 'FOAM'], [-17.8, 1.8, 'FOAM']]

// rig colours, linear r,g,b
const WW_HALL_INK = [0.03, 0.03, 0.05]
const WW_HALL_LED = [1, 0.96, 0.88]
const WW_HALL_RED = [0.6, 0.02, 0.02]
const WW_HALL_GREEN = [0.0, 0.32, 0.1]
const WW_HALL_BLUE = [0.0, 0.12, 0.45]

/** The hall part's package materials: galvanised and painted steel, floor paints, safety colours. */
export const WW_HALL_MATERIALS = [
  { id: 'hallGalv', albedo: 'wwHallTexMetal', triplanar: { space: 'object', scale: 3 }, color: [0.74, 0.76, 0.76], metalness: 0.7, roughness: 0.55 },
  { id: 'hallStainless', albedo: 'wwHallTexMetal', triplanar: { space: 'object', scale: 1.5, boost: 1.1 }, metalness: 0.85, roughness: 0.32 },
  { id: 'hallSteel', color: [0.12, 0.2, 0.32], metalness: 0.4, roughness: 0.5 },
  { id: 'hallYellow', color: [0.85, 0.58, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'hallPaintYellow', color: [0.85, 0.6, 0.02], metalness: 0, roughness: 0.65 },
  { id: 'hallPaintGreen', color: [0.05, 0.2, 0.09], metalness: 0, roughness: 0.75 },
  { id: 'hallPaintWhite', color: [0.8, 0.8, 0.78], metalness: 0, roughness: 0.7 },
  { id: 'hallHazard', pattern: { kind: 'stripes', colors: [[0.85, 0.6, 0.02], [0.015, 0.015, 0.015]], angle: 45 }, triplanar: { space: 'world', scale: 3 }, metalness: 0, roughness: 0.65 },
  { id: 'hallSignYellow', color: [0.9, 0.65, 0.02], metalness: 0.05, roughness: 0.5 },
  { id: 'hallSignGreen', color: [0.0, 0.35, 0.12], metalness: 0.05, roughness: 0.5 },
  { id: 'hallSignBlue', color: [0.0, 0.12, 0.45], metalness: 0.05, roughness: 0.5 },
  { id: 'hallSignRed', color: [0.6, 0.02, 0.02], metalness: 0.05, roughness: 0.5 },
  { id: 'hallExtRed', color: [0.55, 0.02, 0.015], metalness: 0.3, roughness: 0.35 },
  { id: 'hallBlack', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.6 },
  { id: 'hallCable', color: [0.015, 0.015, 0.018], metalness: 0, roughness: 0.75 },
  { id: 'hallWhite', color: [0.85, 0.85, 0.83], metalness: 0.05, roughness: 0.5 },
  { id: 'hallLedHousing', color: [0.12, 0.13, 0.14], metalness: 0.6, roughness: 0.45 },
  { id: 'hallDark', color: [0.03, 0.035, 0.04], metalness: 0, roughness: 0.9 },
]

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep. In: radius, facet count. Out: [up, width] pairs. Example: wwHallTube(0.021).
 */
function wwHallTube(r, n = 12) {
  const out = []
  for (let i = 0; i < n; i++) out.push([wwHallR8(r * Math.cos((2 * WW_HALL_PI * i) / n)), wwHallR8(r * Math.sin((2 * WW_HALL_PI * i) / n))])
  return out
}

/**
 * A text plate on a rig label link, facing +Z unless a yaw is given.
 * In: link name, text, where, [w, h], ink, optional yaw (rad about +Y). Out: a rig link.
 * Example: wwHallLabel('signHypo1', 'DANGER', [x, 1.9, z], [0.3, 0.075], WW_HALL_INK).
 */
function wwHallLabel(name, text, at, size, color, yaw) {
  return { name, shape: { kind: 'label', text, size: wwHallV8(size), color: color ?? WW_HALL_INK }, offset: wwHallV8(at), ...(yaw ? { rotation: [0, wwHallR8(yaw), 0] } : {}) }
}

/**
 * A straight cable ladder: two side rails and rungs every 0.3 m, with cables laid in it.
 * In: the builder, the bucket helper, the start and end of its centreline (they differ in one axis), its width.
 * Out: nothing. Example: wwHallLadder(g, put, [x0, 3.2, z], [x1, 3.2, z], 0.3) for the instrument ladder.
 */
function wwHallLadder(g, put, a, b, width) {
  const axis = a[0] !== b[0] ? 0 : a[1] !== b[1] ? 1 : 2
  const len = Math.abs(b[axis] - a[axis])
  const mid = a.map((c, k) => (c + b[k]) / 2)
  const vertical = axis === 1
  const across = axis === 0 ? 2 : 0
  for (const s of [-1, 1]) {
    const c = [...mid]
    c[across] += (s * width) / 2
    if (!vertical) c[1] += WW_HALL_TRAY_RAIL / 2 - 0.006
    const size = [0, 0, 0]
    size[axis] = len
    size[across] = 0.004
    size[vertical ? 2 : 1] = WW_HALL_TRAY_RAIL
    put('hallGalv', g.box(wwHallV8(size), wwHallV8(c)))
  }
  for (let t = 0.15; t < len; t += 0.3) {
    const c = [...a]
    c[axis] = Math.min(a[axis], b[axis]) + t
    const size = [0.025, 0.012, 0.025]
    size[across] = width
    put('hallGalv', g.box(wwHallV8(size), wwHallV8(c)))
  }
  const n = vertical ? 2 : 4
  for (let i = 0; i < n; i++) {
    const c = [...mid]
    c[across] += (i - (n - 1) / 2) * 0.055
    if (vertical) c[2] += 0.03
    else c[1] += 0.02
    put('hallCable', g.cylinder(0.011 + 0.004 * (i % 2), len, wwHallV8(c), { axis: ['x', 'y', 'z'][axis], segments: 10 }))
  }
}

// ---- the rack, ladders, trench and drain ---------------------------------------------------------------------------

/**
 * The pipe and cable rack: T-posts on base plates every 6 m, a cross arm at the top carrying two longitudinal beams (the
 * pipe tier, top of steel +4.5), two cantilevers for the ladders, knee braces, X-bracing in the end bays, and the two
 * cable ladders the whole length; their cross-overs to each line-up's top, and risers down to the remote I/O boxes.
 * In: the builder, the bucket helpers. Out: nothing.
 */
function wwHallRack(g, put, box) {
  const R = WW_HALL_RACK
  const posts = []
  for (let x = R.x0; x <= R.x1 + 1e-6; x += R.postPitch) posts.push(x)
  const steel = (s, c) => put('hallSteel', g.box(wwHallV8(s), wwHallV8(c)))
  for (const x of posts) {
    steel([0.2, R.top - 0.2, 0.2], [x, (R.top - 0.2) / 2, R.z])
    steel([0.2, 0.012, 2 * WW_HALL_RACK_ARM], [x, R.top - 0.006, R.z])
    steel([0.12, 0.19, 2 * WW_HALL_RACK_ARM], [x, R.top - 0.105, R.z])
    put('hallGalv', g.box([0.36, 0.02, 0.36], wwHallV8([x, 0.01, R.z])))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('hallGalv', g.cylinder(0.012, 0.05, wwHallV8([x + sx * 0.13, 0.035, R.z + sz * 0.13]), { segments: 6 }))
    // the ladders' cantilevers on the north face, with a knee brace under each
    for (const y of [R.trayInstrument, R.trayPower]) {
      steel([0.08, 0.06, 0.55], [x, y - 0.03, R.z - 0.275 - 0.1])
      put('hallSteel', wwHallBrace(g, [x, y - 0.35, R.z - 0.1], [x, y - 0.06, R.z - 0.5]))
    }
  }
  // the pipe tier's longitudinal beams
  for (const s of [-1, 1]) steel([R.x1 - R.x0 + 0.2, 0.12, 0.1], [(R.x0 + R.x1) / 2, R.top - 0.26, R.z + s * (WW_HALL_RACK_ARM - 0.05)])
  // X-bracing in the two end bays
  for (const [xa, xb] of [[posts[0], posts[1]], [posts[posts.length - 2], posts[posts.length - 1]]]) {
    put('hallSteel', wwHallBrace(g, [xa, 0.3, R.z + 0.12], [xb, R.top - 0.4, R.z + 0.12]))
    put('hallSteel', wwHallBrace(g, [xb, 0.3, R.z + 0.12], [xa, R.top - 0.4, R.z + 0.12]))
  }
  const tz = WW_HALL_TRAY_Z - 0.18
  wwHallLadder(g, put, [R.x0 - 0.1, R.trayInstrument, tz], [R.x1 + 0.1, R.trayInstrument, tz], WW_HALL_TRAY_W)
  wwHallLadder(g, put, [R.x0 - 0.1, R.trayPower, tz], [R.x1 + 0.1, R.trayPower, tz], WW_HALL_TRAY_W)
  // the cross-overs: along -z over the aisle to each line-up, then down into its top
  const cabTop = 2.12
  const endZ = WW_EQUIPMENT.CP01.back + 0.25
  for (const [cp, dxs] of [['CP01', [0.4, 4.4]], ['CP02', [0.5, 3.2]], ['CP03', [0.5, 3.4]]]) {
    const c = WW_EQUIPMENT[cp]
    for (const [k, y] of [[0, R.trayInstrument], [1, R.trayPower]]) {
      const x = c.x0 + dxs[k]
      wwHallLadder(g, put, [x, y, tz - WW_HALL_TRAY_W / 2], [x, y, endZ], WW_HALL_TRAY_W)
      wwHallLadder(g, put, [x, cabTop, endZ - 0.06], [x, y, endZ - 0.06], WW_HALL_TRAY_W)
      box('hallGalv', [WW_HALL_TRAY_W + 0.1, 0.04, 0.05], [x, y - 0.02, (tz + endZ) / 2])
      put('hallGalv', g.cylinder(0.008, 12.4 - y, wwHallV8([x, (12.4 + y) / 2, (tz + endZ) / 2]), { segments: 6 }))
    }
  }
  // the risers to RIO-01 and RIO-03 down the post faces
  for (const key of ['RIO01', 'RIO03']) {
    const [x, y] = WW_EQUIPMENT[key].at
    wwHallLadder(g, put, [x + 0.42, y + 0.3, R.z - 0.16], [x + 0.42, R.trayInstrument, R.z - 0.16], 0.2)
  }
}

/** A diagonal brace between two points: an angle section. In: the builder, ends. Out: a mesh description. */
function wwHallBrace(g, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...d)
  const v = d.map((c) => c / len)
  const dot = v[0]
  const q0 = dot < -0.999999 ? [0, 1, 0, 0] : [0, -v[2], v[1], 1 + dot]
  const n = Math.hypot(...q0)
  const q = q0.map((c) => c / n)
  return g.transform(g.box(wwHallV8([len, 0.06, 0.06]), [0, 0, 0]), { rotate: q, translate: wwHallV8(a.map((c, k) => (c + b[k]) / 2)) })
}

/**
 * The covered floor trench of the P-501 suctions (§9.2) and the works drain: chequer-plate covers and gratings flush
 * with the floor over a dark slot, with a steel kerb angle round each.
 * In: the builder, the tread bucket, the bucket helper. Out: nothing.
 */
function wwHallTrenchAndDrain(g, tread, put) {
  const T = WW_HALL_TRENCH
  const cover = (x0, x1, z0, z1) => {
    tread(g.box(wwHallV8([x1 - x0, 0.01, z1 - z0]), wwHallV8([(x0 + x1) / 2, 0.005, (z0 + z1) / 2])))
    for (const [a, b] of [[[x0, z0], [x1, z0]], [[x0, z1], [x1, z1]], [[x0, z0], [x0, z1]], [[x1, z0], [x1, z1]]]) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const alongX = a[1] === b[1]
      put('hallGalv', g.box(wwHallV8(alongX ? [len, 0.012, 0.03] : [0.03, 0.012, len]), wwHallV8([(a[0] + b[0]) / 2, 0.006, (a[1] + b[1]) / 2])))
    }
  }
  cover(T.x0, T.x1, T.z0, T.z1)
  for (const [z, x1] of T.branches) cover(T.x1, x1, z - T.w / 2, z + T.w / 2)
  // the works drain: a grating over a dark channel
  const D = WW_HALL_DRAIN
  put('hallDark', g.box(wwHallV8([D.x1 - D.x0, 0.004, D.w]), wwHallV8([(D.x0 + D.x1) / 2, 0.002, D.z])))
  for (let x = D.x0 + 0.05; x < D.x1; x += 0.05) put('hallGalv', g.box(wwHallV8([0.006, 0.01, D.w - 0.02]), wwHallV8([x, 0.006, D.z])))
  for (const s of [-1, 1]) put('hallGalv', g.box(wwHallV8([D.x1 - D.x0, 0.012, 0.03]), wwHallV8([(D.x0 + D.x1) / 2, 0.006, D.z + (s * D.w) / 2])))
}

// ---- floor markings ------------------------------------------------------------------------------------------------

/**
 * The painted floor: the main walkway and the aisles filled green between yellow lines, keep-clear hatching in front
 * of the line-ups and at every door, the loading zones inside the dock doors, the chemical areas edged in yellow, and
 * stencilled zone names on the walkway (rig labels).
 * In: the bucket helper and builder. Out: nothing.
 */
function wwHallFloor(g, put) {
  const y = WW_HALL_PAINT_Y
  const box = (m, s, c) => put(m, g.box(wwHallV8(s), wwHallV8(c)))
  const fill = (x0, x1, z0, z1) => box('hallPaintGreen', [x1 - x0, 0.003, z1 - z0], [(x0 + x1) / 2, y, (z0 + z1) / 2])
  const line = (x0, x1, z0, z1) => box('hallPaintYellow', [Math.max(x1 - x0, WW_HALL_LINE_W), 0.004, Math.max(z1 - z0, WW_HALL_LINE_W)], [(x0 + x1) / 2, y + 0.001, (z0 + z1) / 2])
  const walk = (x0, x1, z0, z1) => {
    fill(x0, x1, z0, z1)
    if (x1 - x0 > z1 - z0) {
      line(x0, x1, z0, z0)
      line(x0, x1, z1, z1)
    } else {
      line(x0, x0, z0, z1)
      line(x1, x1, z0, z1)
    }
  }
  const hatch = (x0, x1, z0, z1) => box('hallHazard', [x1 - x0, 0.003, z1 - z0], [(x0 + x1) / 2, y + 0.0005, (z0 + z1) / 2])
  const col = WW_WALL_COLUMNS
  // the main walkway along the front, short of the wall columns
  const mw = WW_CLEARANCE.mainWalkway
  walk(WW_HALL.x0 + col.depth + 0.1, WW_HALL.x1 - col.depth - 0.1, mw.z0, WW_HALL.z1 - col.depth - 0.1)
  // the cabinet aisle, with keep-clear hatching 0.8 m deep in front of each line-up
  const ca = WW_CLEARANCE.cabinetAisle
  walk(WW_HALL.x0 + col.depth + 0.1, WW_HALL.x1 - col.depth - 0.1, ca.z0 + 0.8, ca.z1)
  for (const cp of ['CP01', 'CP02', 'CP03']) hatch(WW_EQUIPMENT[cp].x0, WW_EQUIPMENT[cp].x1, ca.z0, ca.z0 + 0.8)
  // the cross aisles from the cabinet aisle to the main walkway: between the intake pumps and the clear-well, and
  // between the clear-well and the P-501 skid
  walk(-9.3, -7.2, -10.4, mw.z0)
  walk(7.25, 8.4, -10.4, -1.2)
  walk(8.1, 9.3, 4.2, mw.z0)
  // the drop zone under the monorail's west end
  hatch(-8.1, -7.1, -4.5, -3.5)
  // keep clear at every door, and the loading zones inside the dock doors
  const doorZone = (d, depth, width) => {
    const [x, z] = d.at
    if (d.wall === 'back') hatch(x - width / 2, x + width / 2, WW_HALL.z0 + 0.05, WW_HALL.z0 + depth)
    if (d.wall === 'front') hatch(x - width / 2, x + width / 2, WW_HALL.z1 - depth, WW_HALL.z1 - 0.05)
    if (d.wall === 'west') hatch(WW_HALL.x0 + 0.05, WW_HALL.x0 + depth, z - width / 2, z + width / 2)
    if (d.wall === 'east') hatch(WW_HALL.x1 - depth, WW_HALL.x1 - 0.05, z - width / 2, z + width / 2)
  }
  doorZone(WW_DOORS.personnel, 1.0, 1.6)
  doorZone(WW_DOORS.emergency, 1.0, 1.6)
  doorZone(WW_DOORS.westDock, 3.0, 4.0)
  doorZone(WW_DOORS.eastDock, 3.0, 4.0)
  // the chemical areas: a yellow line round each bund 0.6 m out
  const ring = (x0, x1, z0, z1) => {
    line(x0, x1, z0, z0)
    line(x0, x1, z1, z1)
    line(x0, x0, z0, z1)
    line(x1, x1, z0, z1)
  }
  const cb = WW_EQUIPMENT.T102_BUND
  ring(cb.at[0] - cb.dx / 2 - 0.6, cb.at[0] + cb.dx / 2 + 1.2, cb.at[2] - cb.dz / 2 - 0.6, cb.at[2] + cb.dz / 2 + 0.6)
  const hb = WW_EQUIPMENT.T401_BUND
  ring(hb.at[0] - hb.bundDx / 2 - 1.2, hb.at[0] + hb.bundDx / 2 + 0.6, hb.at[2] - hb.bundDz / 2 - 0.6, hb.at[2] + hb.bundDz / 2 + 0.6)
}

// ---- lights --------------------------------------------------------------------------------------------------------

/**
 * The LED high-bays' bodies: a finned round housing, a driver box on top and two suspension wires up to the purlins.
 * In: the builder, the bucket helper. Out: nothing. The lit lenses are rig links (wwHallRig).
 */
function wwHallHighBays(g, put) {
  for (const [x, z] of WW_HALL_HIGH_BAYS) {
    const hang = wwHallHangY(z)
    const yb = hang - WW_HALL_BAY_DROP
    const prof = [[0, yb], [WW_HALL_BAY_R, yb], [WW_HALL_BAY_R, yb + 0.03]]
    for (let i = 0; i < 5; i++) {
      const y = yb + 0.03 + i * 0.022
      prof.push([WW_HALL_BAY_R - 0.03, y], [WW_HALL_BAY_R - 0.03, y + 0.011], [WW_HALL_BAY_R - 0.005, y + 0.011], [WW_HALL_BAY_R - 0.005, y + 0.022])
    }
    prof.push([0.08, yb + 0.15], [0, yb + 0.15])
    put('hallLedHousing', g.lathe(prof.map(wwHallV8), { segments: 32, center: wwHallV8([x, 0, z]) }))
    put('hallLedHousing', g.box(wwHallV8([0.16, 0.08, 0.1]), wwHallV8([x, yb + 0.19, z])))
    for (const s of [-1, 1]) put('hallGalv', g.cylinder(0.004, hang - yb - 0.23, wwHallV8([x + s * 0.06, (hang + yb + 0.23) / 2, z]), { segments: 6 }))
  }
}

// ---- safety equipment ----------------------------------------------------------------------------------------------

/**
 * A combined emergency shower and eyewash: a yellow riser on a floor flange, the shower head and its pull rod, the
 * eyewash bowl with its push flag at 1 m, and the green sign board on top.
 * In: the builder, the bucket helper, [x, z]. Out: nothing. Example: by each chemical bund.
 */
function wwHallShower(g, put, [x, z]) {
  put('hallGalv', g.cylinder(0.11, 0.02, wwHallV8([x, 0.01, z]), { segments: 16 }))
  put('hallYellow', g.cylinder(0.022, 2.3, wwHallV8([x, 1.17, z]), { segments: 14 }))
  put('hallYellow', g.cylinder(0.018, 0.55, wwHallV8([x, 2.28, z + 0.27]), { axis: 'z', segments: 12 }))
  put('hallYellow', g.lathe([[0.03, 2.28], [0.14, 2.2], [0.14, 2.18], [0, 2.18]].map(wwHallV8), { segments: 24, center: wwHallV8([x, 0, z + 0.52]) }))
  put('hallGalv', g.cylinder(0.005, 0.5, wwHallV8([x, 2.0, z + 0.3]), { segments: 6 }))
  put('hallYellow', g.box([0.16, 0.12, 0.012], wwHallV8([x, 1.7, z + 0.3])))
  put('hallYellow', g.cylinder(0.016, 0.3, wwHallV8([x, 1.0, z + 0.15]), { axis: 'z', segments: 12 }))
  put('hallStainless', g.lathe([[0, 0.935], [0.035, 0.935], [0.145, 1.04], [0.155, 1.05], [0.15, 1.05], [0.04, 0.92], [0, 0.92]].map(wwHallV8), { segments: 28, center: wwHallV8([x, 0, z + 0.38]) }))
  put('hallSignGreen', g.box([0.44, 0.3, 0.012], wwHallV8([x, 2.62, z + 0.02])))
}

/**
 * A portable extinguisher on a floor stand with its sign board: red cylinder, a cream band (foam) or black (CO2), the
 * valve, handle and hose or horn. In: the builder, the bucket helper, [x, z, kind]. Out: nothing.
 */
function wwHallExtinguisher(g, put, [x, z, kind]) {
  put('hallExtRed', g.box([0.36, 0.02, 0.3], wwHallV8([x, 0.01, z])))
  put('hallExtRed', g.box([0.05, 1.9, 0.05], wwHallV8([x, 0.95, z - 0.12])))
  put('hallExtRed', g.lathe([[0, 0.03], [0.075, 0.03], [0.08, 0.05], [0.08, 0.51], [0.06, 0.57], [0.025, 0.59], [0, 0.59]].map(wwHallV8), { segments: 24, center: wwHallV8([x, 0, z]) }))
  put(kind === 'CO2' ? 'hallBlack' : 'hallWhite', g.cylinder(0.0815, 0.08, wwHallV8([x, 0.45, z]), { segments: 24 }))
  put('hallBlack', g.box([0.05, 0.08, 0.04], wwHallV8([x, 0.63, z])))
  put('hallBlack', g.box([0.14, 0.015, 0.025], wwHallV8([x + 0.05, 0.68, z])))
  put('hallBlack', g.cylinder(0.009, 0.36, wwHallV8([x + 0.11, 0.45, z + 0.04]), { segments: 8 }))
  put('hallSignRed', g.box([0.32, 0.24, 0.01], wwHallV8([x, 1.75, z - 0.09])))
}

/**
 * The hanging area signs over the process areas: double-sided boards hung on drop rods from a strut clamped to the
 * purlins, one per stage, lettered big enough to read across the hall (a 0.36 m line). `y` is the board's centre.
 * Out: [{ stage, lines, x, z, y }]. Example: wwHallGeometry draws the boards, wwHallRig their words.
 */
const WW_HALL_AREA_SIGNS = [
  { stage: '1', lines: ['INTAKE'], x: -12.5, z: -1.2, y: 6.8 },
  { stage: '2', lines: ['COAGULATION', '& FLOCCULATION'], x: -10.6, z: 6.6, y: 6.4 },
  { stage: '3', lines: ['FILTRATION'], x: 1.0, z: 1.4, y: 10.0 },
  { stage: '4', lines: ['CLEAR WATER TANK', '& DISINFECTION'], x: -3.4, z: 3.5, y: 5.4 },
  { stage: '5', lines: ['HIGH LIFT PUMPING', '& DISTRIBUTION'], x: 13.0, z: -2.0, y: 6.6 },
  { stage: 'CP', lines: ['CONTROL PANELS', 'PLC-01 · 02 · 03'], x: -5.0, z: -12.9, y: 5.6 },
]
// the area boards' lettering: a line's height, the board's margins, the stage number's square, the board's depth
const WW_HALL_SIGN_LINE_H = 0.36
const WW_HALL_SIGN_PAD = 0.12
const WW_HALL_SIGN_CHAR_W = 0.2
const WW_HALL_SIGN_DEPTH = 0.04
// the drop rods stand this fraction of the board's half-width out from its centre
const WW_HALL_SIGN_ROD = 0.75

/**
 * Where each area sign's two drop rods meet the roof steel, so they can be kept clear of the building's lamps and fans
 * and the hall's high-bays. In: nothing. Out: [{ sign, x, z }]. Example: wwHallAreaSignRods()[0] for INTAKE's west rod.
 */
export function wwHallAreaSignRods() {
  return WW_HALL_AREA_SIGNS.flatMap((s) => {
    const { w } = wwHallSignSize(s)
    return [-1, 1].map((d) => ({ sign: s.lines[0], x: wwHallR8(s.x + (d * w * WW_HALL_SIGN_ROD) / 2), z: s.z }))
  })
}

/**
 * An area board's size from its lines: the stage square on the left, the longest line's width, and the margins.
 * In: a WW_HALL_AREA_SIGNS entry. Out: { w, h, square }, metres. Example: wwHallSignSize(WW_HALL_AREA_SIGNS[0]).w is
 * about 2.3 for INTAKE.
 */
function wwHallSignSize(s) {
  const longest = Math.max(...s.lines.map((l) => l.length))
  const h = s.lines.length * WW_HALL_SIGN_LINE_H + 2 * WW_HALL_SIGN_PAD
  const square = h - 2 * WW_HALL_SIGN_PAD * 0.5
  return { w: wwHallR8(Math.max(2.2, longest * WW_HALL_SIGN_CHAR_W + square + 3 * WW_HALL_SIGN_PAD)), h: wwHallR8(h), square: wwHallR8(square) }
}

/**
 * The safety and area boards drawn (their words are rig labels): the hanging area boards, the chemical hazard boards
 * on posts at each bund, the first-aid board, the PPE board at the personnel door, fire exit boards over the doors,
 * call points, and a life ring on its post at the filter platform's stair head.
 * In: the builder, the bucket helper. Out: nothing.
 */
function wwHallBoards(g, put) {
  for (const s of WW_HALL_AREA_SIGNS) {
    const { w, h, square } = wwHallSignSize(s)
    const top = s.y + h / 2
    // the board: a white aluminium panel in a green edge frame, the stage number's green square at its left
    put('hallWhite', g.box(wwHallV8([w, h, WW_HALL_SIGN_DEPTH]), wwHallV8([s.x, s.y, s.z])))
    for (const dy of [-1, 1]) put('hallSignGreen', g.box(wwHallV8([w + 0.04, 0.05, WW_HALL_SIGN_DEPTH + 0.01]), wwHallV8([s.x, s.y + (dy * (h + 0.05)) / 2, s.z])))
    for (const dx of [-1, 1]) put('hallSignGreen', g.box(wwHallV8([0.05, h, WW_HALL_SIGN_DEPTH + 0.01]), wwHallV8([s.x + (dx * (w + 0.05)) / 2, s.y, s.z])))
    put('hallSignGreen', g.box(wwHallV8([square, square, WW_HALL_SIGN_DEPTH + 0.006]), wwHallV8([s.x - w / 2 + WW_HALL_SIGN_PAD * 0.5 + square / 2, s.y, s.z])))
    // hung from a strut across two purlins: drop rods with turnbuckles to eye bolts on the board's top edge
    const hang = wwHallHangY(s.z)
    const rodX = (w / 2) * WW_HALL_SIGN_ROD
    put('hallGalv', g.box(wwHallV8([w * 0.9, 0.041, 0.041]), wwHallV8([s.x, hang - 0.02, s.z])))
    for (const d of [-1, 1]) {
      const x = s.x + d * rodX
      put('hallGalv', g.cylinder(0.006, hang - top - 0.05, wwHallV8([x, (hang + top + 0.05) / 2, s.z]), { segments: 6 }))
      put('hallGalv', g.cylinder(0.014, 0.12, wwHallV8([x, top + 0.45, s.z]), { segments: 8 }))
      put('hallGalv', g.box([0.05, 0.05, 0.012], wwHallV8([x, top + 0.04, s.z])))
    }
  }
  // the hazard boards on posts at each bund's front corner
  for (const [x, z] of WW_HALL_HAZARD_POSTS) {
    put('hallGalv', g.box([0.05, 2.0, 0.05], wwHallV8([x, 1.0, z])))
    put('hallGalv', g.box([0.2, 0.012, 0.2], wwHallV8([x, 0.006, z])))
    put('hallSignYellow', g.box([0.62, 0.44, 0.01], wwHallV8([x, 1.75, z + 0.035])))
    put('hallBlack', g.box([0.62, 0.1, 0.0105], wwHallV8([x, 1.9, z + 0.035])))
  }
  // the first-aid board and the PPE board beside the personnel door, on the back wall
  const [dx] = WW_DOORS.personnel.at
  const wz = WW_HALL.z0 + 0.006
  put('hallSignGreen', g.box([0.4, 0.4, 0.01], wwHallV8([dx + 1.6, 1.6, wz])))
  put('hallWhite', g.box([0.4, 0.3, 0.15], wwHallV8([dx + 1.6, 1.15, wz + 0.075])))
  put('hallSignBlue', g.box([0.6, 0.4, 0.01], wwHallV8([dx - 1.6, 1.6, wz])))
  // fire exit boards over the doors, and a red call point beside each
  for (const d of [WW_DOORS.personnel, WW_DOORS.emergency]) {
    const [x, z] = d.at
    const zz = d.wall === 'back' ? WW_HALL.z0 + 0.006 : WW_HALL.z1 - 0.006
    put('hallSignGreen', g.box([0.6, 0.2, 0.01], wwHallV8([x, 2.55, zz])))
    put('hallSignRed', g.box([0.09, 0.09, 0.05], wwHallV8([x + 0.85, 1.4, zz + (d.wall === 'back' ? 0.025 : -0.025)])))
  }
  // the clear-well's front wall: ear protection over B-204, and the confined-space warning by the roof stair
  for (const w of WW_HALL_WALL_SIGNS) put(w.board, g.box(wwHallV8([w.w, w.h, 0.01]), wwHallV8([w.x, w.y, WW_HALL_CW_FRONT + 0.005])))
  // a life ring on its post at the filter platform's west end (the filters are open water)
  const lr = WW_HALL_LIFE_RING
  put('hallGalv', g.box([0.05, 1.5, 0.05], wwHallV8([lr[0], lr[1] + 0.75, lr[2]])))
  const ring = []
  for (let i = 0; i <= 24; i++) {
    const a = (2 * WW_HALL_PI * i) / 24
    ring.push(wwHallV8([lr[0] + 0.25 * Math.cos(a), lr[1] + 1.15 + 0.25 * Math.sin(a), lr[2] + 0.05]))
  }
  put('hallExtRed', g.sweep(wwHallTube(0.045, 10), ring, { caps: true, frame: 'transport' }))
}

// the signs on the clear-well's front wall (its face at z = T301.box[3]): the board's material and size, and its lines
const WW_HALL_CW_FRONT = WW_EQUIPMENT.T301.box[3]
const WW_HALL_WALL_SIGNS = [
  { board: 'hallSignBlue', x: -2.5, y: 2.35, w: 0.6, h: 0.4, ink: [0.0, 0.12, 0.45], lines: ['EAR PROTECTION', 'MUST BE WORN'] },
  { board: 'hallSignYellow', x: 2.9, y: 2.35, w: 0.6, h: 0.4, ink: [0.03, 0.03, 0.05], lines: ['DANGER', 'CONFINED SPACE', 'PERMIT TO WORK'] },
]

// the life ring's post foot on the filter platform's west end, by its front rail
const WW_HALL_LIFE_RING = [-0.55, WW_EQUIPMENT.FILTER_PLATFORM.y, -3.82]

// the hazard boards' posts, [x, z]: at the coagulant bund's front-east corner and the hypochlorite bund's front-west
const WW_HALL_HAZARD_POSTS = [
  [WW_EQUIPMENT.T102_BUND.at[0] + WW_EQUIPMENT.T102_BUND.dx / 2 + 0.9, WW_EQUIPMENT.T102_BUND.at[2] + WW_EQUIPMENT.T102_BUND.dz / 2 + 0.3],
  [WW_EQUIPMENT.T401_BUND.at[0] - WW_EQUIPMENT.T401_BUND.bundDx / 2 - 0.9, WW_EQUIPMENT.T401_BUND.at[2] + WW_EQUIPMENT.T401_BUND.bundDz / 2 + 0.3],
]

/**
 * The words on the boards: labels on their coloured boards, in the board's colour or black.
 * In: nothing. Out: rig label links. Example: wwHallRig() adds them.
 */
function wwHallSignWords() {
  const out = []
  WW_HALL_AREA_SIGNS.forEach((s, i) => {
    const { w, h, square } = wwHallSignSize(s)
    const face = WW_HALL_SIGN_DEPTH / 2 + 0.006
    const squareX = -w / 2 + WW_HALL_SIGN_PAD * 0.5 + square / 2
    const textW = w - square - 2.5 * WW_HALL_SIGN_PAD
    const textX = squareX + square / 2 + WW_HALL_SIGN_PAD + textW / 2
    // both faces: front (+z) and back, the back's x mirrored so it reads left to right from behind
    for (const [side, dz, yaw, sx] of [['', face, 0, 1], ['Back', -face, WW_HALL_PI, -1]]) {
      const num = square * 0.8
      out.push(wwHallLabel(`signArea${side}${i}N`, s.stage, [s.x + sx * squareX, s.y, s.z + dz], [num, num], WW_HALL_GREEN, yaw))
      s.lines.forEach((line, k) => {
        const y = s.y + h / 2 - WW_HALL_SIGN_PAD - (k + 0.5) * WW_HALL_SIGN_LINE_H
        out.push(wwHallLabel(`signArea${side}${i}L${k}`, line, [s.x + sx * textX, y, s.z + dz], [textW, WW_HALL_SIGN_LINE_H * 0.92], WW_HALL_INK, yaw))
      })
    }
  })
  const [c, h] = WW_HALL_HAZARD_POSTS
  const hz = (p) => p[1] + 0.042
  const chem = [
    ['Coag', c, 'ALUMINIUM SULPHATE', 'CORROSIVE · DO NOT MIX WITH HYPOCHLORITE'],
    ['Hypo', h, 'SODIUM HYPOCHLORITE', 'CORROSIVE · KEEP AWAY FROM ACIDS'],
  ]
  for (const [k, p, name, warn] of chem) {
    out.push(wwHallLabel(`sign${k}1`, 'DANGER', [p[0], 1.9, hz(p)], [0.3, 0.075]))
    out.push(wwHallLabel(`sign${k}2`, name, [p[0], 1.79, hz(p)], [0.56, 0.075]))
    out.push(wwHallLabel(`sign${k}3`, warn, [p[0], 1.69, hz(p)], [0.56, 0.05]))
    out.push(wwHallLabel(`sign${k}4`, 'WEAR FACE SHIELD AND GLOVES', [p[0], 1.6, hz(p)], [0.56, 0.05]))
  }
  WW_HALL_SHOWERS.forEach(([x, z], i) => {
    out.push(wwHallLabel(`signShower${i}a`, 'EMERGENCY SHOWER', [x, 2.67, z + 0.03], [0.4, 0.08], WW_HALL_GREEN))
    out.push(wwHallLabel(`signShower${i}b`, 'EYE WASH', [x, 2.56, z + 0.03], [0.3, 0.08], WW_HALL_GREEN))
  })
  WW_HALL_EXTINGUISHERS.forEach(([x, z, kind], i) => {
    out.push(wwHallLabel(`signExt${i}a`, 'FIRE', [x, 1.8, z - 0.083], [0.27, 0.08], WW_HALL_RED))
    out.push(wwHallLabel(`signExt${i}b`, `EXTINGUISHER  ${kind}`, [x, 1.7, z - 0.083], [0.27, 0.06], WW_HALL_RED))
  })
  const [dx] = WW_DOORS.personnel.at
  const wz = WW_HALL.z0 + 0.013
  out.push(wwHallLabel('signFirstAid', 'FIRST AID', [dx + 1.6, 1.6, wz], [0.34, 0.08], WW_HALL_GREEN))
  out.push(wwHallLabel('signPpe1', 'SAFETY FOOTWEAR, HI-VIS', [dx - 1.6, 1.69, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signPpe2', 'AND EAR PROTECTION', [dx - 1.6, 1.6, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signPpe3', 'MUST BE WORN', [dx - 1.6, 1.51, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signExitBack', 'FIRE EXIT', [dx, 2.55, wz], [0.5, 0.14], WW_HALL_GREEN))
  out.push(wwHallLabel('signExitFront', 'FIRE EXIT', [WW_DOORS.emergency.at[0], 2.55, WW_HALL.z1 - 0.013], [0.5, 0.14], WW_HALL_GREEN, WW_HALL_PI))
  WW_HALL_WALL_SIGNS.forEach((w, i) => {
    const lh = (w.h - 0.08) / w.lines.length
    w.lines.forEach((t, k) => out.push(wwHallLabel(`signWall${i}L${k}`, t, [w.x, w.y + w.h / 2 - 0.04 - (k + 0.5) * lh, WW_HALL_CW_FRONT + 0.012], [w.w - 0.06, lh * 0.9], w.ink)))
  })
  out.push(wwHallLabel('signDrinking', 'DRINKING WATER WORKS · AUTHORISED PERSONS ONLY', [dx - 3.6, 2.2, wz], [1.2, 0.08], WW_HALL_BLUE))
  return out
}

// ---- workshop props ------------------------------------------------------------------------------------------------

// The spare-parts rack against the east wall between its columns (z -5 and +5), clear of the outgoing main at z -5.6;
// the tool cabinet against the clear-well's front wall between B-204 and P-203, facing the front; the washdown hose
// reel on the rack post at x -6, over the works drain.
const WW_HALL_SPARES = { x: 19.62, z0: -3.9, z1: -1.7, depth: 0.6, levels: [0.12, 0.62, 1.12, 1.62], h: 2.0 }
const WW_HALL_TOOLS = { x: 0.6, z: WW_EQUIPMENT.T301.box[3] + 0.27, w: 1.1, d: 0.5 }
const WW_HALL_HOSE_REEL = { x: -6.0, y: 1.25, z: WW_EQUIPMENT.PIPE_RACK.z + 0.1 + 0.16 }

/**
 * The spare-parts rack: a galvanised boltless shelving bay against the east wall, its four shelves carrying what a
 * works keeps in stock: a boxed spare motor, a pump impeller and mechanical seals, bearing boxes, filter nozzles in
 * crates, valve actuators and blue storage bins. In: the builder, the bucket helper. Out: nothing.
 */
function wwHallSparesRack(g, put) {
  const S = WW_HALL_SPARES
  const xf = S.x - S.depth / 2
  const xb = S.x + S.depth / 2
  for (const x of [xf + 0.02, xb - 0.02]) for (const z of [S.z0 + 0.02, S.z1 - 0.02]) put('hallSignBlue', g.box([0.04, S.h, 0.04], wwHallV8([x, S.h / 2, z])))
  for (const y of S.levels) {
    put('hallGalv', g.box(wwHallV8([S.depth, 0.02, S.z1 - S.z0]), wwHallV8([S.x, y, (S.z0 + S.z1) / 2])))
    put('hallYellow', g.box(wwHallV8([0.03, 0.05, S.z1 - S.z0]), wwHallV8([xf + 0.015, y - 0.015, (S.z0 + S.z1) / 2])))
  }
  const zc = (S.z0 + S.z1) / 2
  const shelf = (i) => S.levels[i] + 0.01
  // bottom: the boxed spare motor and a pallet of mechanical seals
  put('hallWhite', g.box([0.5, 0.36, 0.5], wwHallV8([S.x, shelf(0) + 0.18, S.z0 + 0.4])))
  put('hallDark', g.box([0.36, 0.3, 0.45], wwHallV8([S.x + 0.02, shelf(0) + 0.15, zc + 0.35])))
  // the spare impeller on its side, and bearing boxes
  put('hallStainless', g.lathe([[0.04, 0], [0.17, 0], [0.17, 0.012], [0.06, 0.05], [0.04, 0.09]].map((q) => wwHallV8([q[0], q[1] + shelf(1)])), { segments: 28, center: wwHallV8([S.x, 0, S.z0 + 0.35]) }))
  for (let i = 0; i < 4; i++) put(i % 2 ? 'hallSignRed' : 'hallSignBlue', g.box([0.2, 0.12, 0.2], wwHallV8([S.x, shelf(1) + 0.06, zc + 0.05 + i * 0.22])))
  // filter nozzles in crates and a spare valve actuator
  for (let i = 0; i < 3; i++) put('hallBlack', g.box([0.4, 0.22, 0.4], wwHallV8([S.x, shelf(2) + 0.11, S.z0 + 0.3 + i * 0.6])))
  put('hallStainless', g.box([0.12, 0.12, 0.3], wwHallV8([S.x, shelf(2) + 0.29, S.z0 + 0.9])))
  // storage bins on the top shelf
  for (let i = 0; i < 6; i++) put('hallSignBlue', g.box([0.32, 0.16, 0.3], wwHallV8([S.x, shelf(3) + 0.08, S.z0 + 0.2 + i * 0.35])))
}

/**
 * The tool cabinet: a red roller cabinet with its drawers' handles and a tool chest on top.
 * In: the builder, the bucket helper. Out: nothing.
 */
function wwHallToolCabinet(g, put) {
  const T = WW_HALL_TOOLS
  const fz = T.z + T.d / 2
  put('hallExtRed', g.bevelBox(wwHallV8([T.w, 0.9, T.d]), wwHallV8([T.x, 0.55, T.z]), 0.012))
  put('hallExtRed', g.bevelBox(wwHallV8([T.w - 0.04, 0.4, T.d - 0.06]), wwHallV8([T.x, 1.22, T.z - 0.02]), 0.012))
  put('hallBlack', g.box(wwHallV8([T.w + 0.01, 0.025, T.d + 0.01]), wwHallV8([T.x, 1.012, T.z])))
  for (let i = 0; i < 6; i++) put('hallStainless', g.box(wwHallV8([T.w * 0.8, 0.018, 0.015]), wwHallV8([T.x, 0.2 + i * 0.13, fz + 0.008])))
  for (let i = 0; i < 3; i++) put('hallStainless', g.box(wwHallV8([(T.w - 0.04) * 0.8, 0.015, 0.015]), wwHallV8([T.x, 1.1 + i * 0.1, fz - 0.022])))
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) put('hallBlack', g.cylinder(0.045, 0.03, wwHallV8([T.x + dx * (T.w / 2 - 0.08), 0.05, T.z + dz * 0.15]), { axis: 'x', segments: 12 }))
}

/**
 * The washdown hose reel: a red drum on a wall bracket on the rack post, the green hose wound on it with its
 * nozzle hung on a clip, and its isolating valve on the service-water riser. In: the builder, the bucket helper.
 * Out: nothing.
 */
function wwHallHoseReel(g, put) {
  const { x, y, z } = WW_HALL_HOSE_REEL
  put('hallGalv', g.box([0.3, 0.3, 0.02], wwHallV8([x, y, z - 0.15])))
  put('hallGalv', g.cylinder(0.02, 0.15, wwHallV8([x, y, z - 0.075]), { axis: 'z', segments: 10 }))
  for (const dz of [-0.06, 0.06]) put('hallExtRed', g.cylinder(0.26, 0.012, wwHallV8([x, y, z + dz]), { axis: 'z', segments: 32 }))
  put('hallExtRed', g.cylinder(0.08, 0.12, wwHallV8([x, y, z]), { axis: 'z', segments: 20 }))
  put('hallPaintGreen', g.cylinder(0.2, 0.11, wwHallV8([x, y, z]), { axis: 'z', segments: 28 }))
  const hose = [[x + 0.2, y - 0.02, z], [x + 0.32, y - 0.35, z + 0.03], [x + 0.3, y - 0.62, z + 0.04]]
  put('hallPaintGreen', g.sweep(wwHallTube(0.013, 10), hose.map(wwHallV8), { caps: true, frame: 'transport' }))
  put('hallBlack', g.cylinder(0.018, 0.16, wwHallV8([x + 0.3, y - 0.7, z + 0.04]), { segments: 12 }))
  // the service-water riser up from the floor duct to the reel's swivel, clipped to the post, with its ball valve
  put('hallDark', g.cylinder(0.04, 0.01, wwHallV8([x - 0.16, 0.005, z - 0.1]), { segments: 14 }))
  put('hallStainless', g.cylinder(0.013, y, wwHallV8([x - 0.16, y / 2, z - 0.1]), { segments: 10 }))
  put('hallStainless', g.cylinder(0.013, 0.16, wwHallV8([x - 0.08, y, z - 0.1]), { axis: 'x', segments: 10 }))
  put('hallStainless', g.cylinder(0.02, 0.05, wwHallV8([x - 0.16, y - 0.3, z - 0.1]), { segments: 12 }))
  put('hallSignRed', g.box([0.11, 0.012, 0.02], wwHallV8([x - 0.16, y - 0.27, z - 0.06])))
}

// ---- the rig and geometry ------------------------------------------------------------------------------------------

/**
 * The hall's rig: the high-bays' lit lenses (lamps lit while `lightsOn` is on) and every sign's words.
 * In: nothing. Out: { links, lamps }. Example: ww.hall's rig() joins these with wwCabinetsRig()'s.
 */
export function wwHallRig() {
  const links = []
  const lamps = []
  WW_HALL_HIGH_BAYS.forEach(([x, z], i) => {
    const name = `highBay${i}`
    lamps.push(name)
    links.push({ name, shape: { kind: 'cylinder', radius: WW_HALL_BAY_R - 0.02, height: 0.012 }, offset: wwHallV8([x, wwHallHangY(z) - WW_HALL_BAY_DROP - 0.004, z]), collision: 'none', lamps: [{ emissive: WW_HALL_LED, offColor: [0.55, 0.56, 0.58], param: 'lightsOn' }] })
  })
  links.push(...wwHallSignWords())
  return { links, lamps }
}

/**
 * The hall's dressing drawn: every static piece, in buckets by material, and the trench covers' tread plate.
 * In: the geometry builder. Out: MeshPart[]. Example: ww.hall's geometry(g) joins these with wwCabinetsGeometry's.
 */
export function wwHallGeometry(g) {
  const B = {}
  const treads = []
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(wwHallV8(s), wwHallV8(c)))
  wwHallRack(g, put, box)
  wwHallTrenchAndDrain(g, (d) => treads.push(d), put)
  wwHallFloor(g, put)
  wwHallHighBays(g, put)
  for (const s of WW_HALL_SHOWERS) wwHallShower(g, put, s)
  for (const e of WW_HALL_EXTINGUISHERS) wwHallExtinguisher(g, put, e)
  wwHallBoards(g, put)
  wwHallSparesRack(g, put)
  wwHallToolCabinet(g, put)
  wwHallHoseReel(g, put)
  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  if (treads.length) parts.push({ desc: g.merge(...treads), finish: 'tread' })
  return parts
}
