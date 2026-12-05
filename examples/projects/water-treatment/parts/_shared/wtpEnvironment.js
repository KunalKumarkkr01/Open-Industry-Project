// WTP-B process hall dressing: what a small water treatment works has round its process plant, drawn for the
// wtp.hall part (docs/wtp/plant-layout.md). The building shell itself is the scene's built-in building (2 x 2
// sections with a 7 m eave, centred at ENV_HALL.cx, ENV_HALL.cz); this module draws what stands inside it:
//   - the cable rack along the back of the slab, its two cable ladders (instrument and power), the cross-overs to the
//     control panel line-up, the riser ladders on the rack posts and the covered floor trenches to the equipment
//   - painted floor markings: walkways, a keep-clear zone at the panels, the loading zone at the dock door, the
//     chemical area round the hypochlorite skid and the slab's kerb painted safety yellow
//   - LED high-bay lights (the lenses are rig lamps, lit while the `lightsOn` param is on)
//   - a guard rail round T-301's roof, with a self-closing gate at the ladder
//   - an emergency shower and eyewash by the hypochlorite skid, fire extinguishers and safety signs
//
// Part-local metres are the plant's (+X downstream, +Y up, +Z the plant's front): the hall part stands at the world
// origin like the plant. The plant's positions this module needs are copied into ENV_PLANT, not imported, so this
// part's behavior does not pull in the plant's modules; src/core/wtpHall.test.ts checks them against PLANT_LAYOUT.
//
// Every top-level name starts with ENV_ / env so it stays unique when the build joins this file with others.

const ENV_PI = Math.PI
const envR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const envV8 = (p) => p.map(envR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

/**
 * The built-in building's floor centre and the inside faces of its walls (2 x 2 sections of 10 m, 0.4 m walls), its
 * eave (the scene's bld_1 eaveHeight) and the top of the roof steel the hall's lights hang from: the underside of the
 * portal roof's sheeting over the ridge (envHangY), the highest the hall's dressing reaches.
 */
export const ENV_HALL = { cx: 0.8, cz: 2.6, x0: -9.0, x1: 10.6, z0: -7.2, z1: 12.4, eave: 7, trussY: 8.70462273 }

/**
 * The building's low portal roof (bld_1 roofStyle 'portal', src/core/building/buildingRoof.ts): its rafters' underside
 * rises from the eave at the hall's -Z and +Z walls to the ridge over the hall's centre line (z = cz), `slope` per metre
 * (a 6 degree pitch), and the sheeting's underside, on the purlins, stands `deck` above it. One rafter stands on the
 * hall's centre line in x, its bottom flange `flange` wide; src/core/wtpHall.test.ts checks these against the roof.
 */
export const ENV_ROOF = { halfWidth: 10, slope: 0.10510424, deck: 0.65358038, rafterX: 0.8, flange: 0.19 }

/**
 * The height a light hung at (x, z) hangs from: a rafter's bottom flange when it is under one, else the sheeting's
 * underside between the purlins.
 * In: world x and z inside the hall. Out: metres above the floor.
 * Example: envHangY(0.8, 2.6) is the centre rafter's underside at the ridge, about 8.05 m.
 */
export function envHangY(x, z) {
  const rafter = ENV_HALL.eave + (ENV_ROOF.halfWidth - Math.abs(z - ENV_HALL.cz)) * ENV_ROOF.slope
  return Math.abs(x - ENV_ROOF.rafterX) <= ENV_ROOF.flange / 2 ? rafter : rafter + ENV_ROOF.deck
}

/**
 * The plant's positions the hall dressing is placed against, copied from wtpVisuals.js PLANT_LAYOUT and the WTP
 * sizes (checked by src/core/wtpHall.test.ts): the slab, T-301's centre, outer radius, roof top and ladder x, and the
 * hypochlorite skid.
 */
export const ENV_PLANT = {
  slab: { x0: -6.56418958, x1: 7.78788516, z0: -4.57029196, z1: 2.1, top: 0.03, kerb: 0.1, kerbH: 0.08 },
  t301: { x: 3.35273918, z: -1.38514598, ro: 2.58514598, roof: 4.48, ladderX: 4.35273918 },
  skid: { x: 6.78788516, z: -2.38514598 },
}

// the cable rack along the slab's back edge: post stations, the arms the two ladders sit on
const ENV_RACK_Z = -4.35
const ENV_RACK_POSTS = [-7.4, -5.0, -1.8, 0.8, 3.0, 5.2, 7.3]
const ENV_RACK_X0 = -7.75
const ENV_RACK_X1 = 7.45
const ENV_INSTR_Y = 2.65 // top of the instrument ladder's arms
const ENV_POWER_Y = 3.15 // top of the power ladder's arms
const ENV_TRAY_W = 0.3
const ENV_TRAY_RAIL = 0.08
// where each ladder crosses the aisle to the panel line-up, and where it drops into the panel tops
const ENV_INSTR_CROSS_X = -6.7
const ENV_POWER_CROSS_X = -7.6
const ENV_CROSS_END_Z = -6.95
const ENV_PANEL_TOP = 2.12
// the two rack posts that carry a remote I/O box, a riser ladder and a floor trench
const ENV_RIO_POSTS = [-1.8, 7.3]

// floor paint: a hair above the building floor (y 0) and the plant slab (y 0.03)
const ENV_FLOOR_Y = 0.003
const ENV_SLAB_PAINT_Y = 0.033
const ENV_LINE_W = 0.075
// the walkways: the main one along the plant's front, the back aisle, the left aisle and the entrance
const ENV_WALK_FRONT = [2.5, 3.7]
const ENV_WALK_BACK = [-5.65, -4.65]
const ENV_WALK_LEFT = [-8.6, -7.4]
const ENV_DOOR_X = -4.2 // the personnel door's centre on the -Z wall
const ENV_DOCK_Z = -2.4 // the dock door's centre on the +X wall
const ENV_DOCK_HALF = 1.5
// the loading zone inside the dock door: the dock leveler takes the first 2.6 m of floor
const ENV_LOADING_X0 = 7.95

// LED high-bays: a 3 x 3 grid hung at 6.3 m from the roof (envHangY), 0.7 m over T-301's roof rail and 1.1 m or more
// under the rafters
const ENV_BAY_XS = [-5.6, 0.8, 7.2]
const ENV_BAY_ZS = [-3.2, 2.6, 8.4]
export const ENV_BAY_Y = 6.3
const ENV_BAY_R = 0.22

// T-301's roof guard rail: inside the slab's edge, a gap and gate at the ladder
const ENV_RAIL_R = envR8(ENV_PLANT.t301.ro - 0.1)
const ENV_RAIL_GAP = 0.17 // half the gap, radians: about 0.8 m of rail left open at the ladder
const ENV_RAIL_H = 1.1

// the emergency shower and eyewash, and the extinguisher stand, beside the hypochlorite skid
const ENV_EYEWASH = [8.4, 0, -0.35]
const ENV_EXT_STAND = [8.3, 0, -4.7]
// the hypochlorite hazard sign's post, at the skid's front right corner
const ENV_SKID_SIGN = [7.62, 0, -1.72]

// rig colours, linear r,g,b
const ENV_INK = [0.03, 0.03, 0.05]
const ENV_LED = [1, 0.96, 0.88]

/**
 * The hall part's package materials: painted and galvanised steel, floor paints and safety colours.
 * In: nothing. Out: the manifest's `materials` list; the textured ones sample the part's stainless texture triplanar.
 * Example: definePart({ manifest: { materials: ENV_MATERIALS, ... } }).
 */
export const ENV_MATERIALS = [
  { id: 'galv', albedo: 'texStainless', triplanar: { space: 'object', scale: 3 }, color: [0.74, 0.76, 0.76], metalness: 0.7, roughness: 0.55 },
  { id: 'stainless', albedo: 'texStainless', triplanar: { space: 'object', scale: 1.5, boost: 1.1 }, metalness: 0.85, roughness: 0.32 },
  { id: 'steelGrey', color: [0.2, 0.22, 0.23], metalness: 0.45, roughness: 0.55 },
  { id: 'panelGrey', color: [0.6, 0.62, 0.6], metalness: 0.12, roughness: 0.5 },
  { id: 'safetyYellow', color: [0.8, 0.52, 0.02], metalness: 0.25, roughness: 0.45 },
  { id: 'paintYellow', color: [0.85, 0.6, 0.02], metalness: 0, roughness: 0.65 },
  { id: 'paintGreen', color: [0.04, 0.22, 0.08], metalness: 0, roughness: 0.7 },
  { id: 'hazard', pattern: { kind: 'stripes', colors: [[0.85, 0.6, 0.02], [0.015, 0.015, 0.015]], angle: 45 }, triplanar: { space: 'world', scale: 3 }, metalness: 0, roughness: 0.65 },
  { id: 'signYellow', color: [0.9, 0.65, 0.02], metalness: 0.05, roughness: 0.5 },
  { id: 'signGreen', color: [0.0, 0.35, 0.12], metalness: 0.05, roughness: 0.5 },
  { id: 'signBlue', color: [0.0, 0.12, 0.45], metalness: 0.05, roughness: 0.5 },
  { id: 'signRed', color: [0.6, 0.02, 0.02], metalness: 0.05, roughness: 0.5 },
  { id: 'extRed', color: [0.55, 0.02, 0.015], metalness: 0.3, roughness: 0.35 },
  { id: 'black', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.6 },
  { id: 'cable', color: [0.015, 0.015, 0.018], metalness: 0, roughness: 0.75 },
  { id: 'white', color: [0.85, 0.85, 0.83], metalness: 0.05, roughness: 0.5 },
  { id: 'ledHousing', color: [0.12, 0.13, 0.14], metalness: 0.6, roughness: 0.45 },
  { id: 'screen', color: [0.01, 0.015, 0.03], metalness: 0.3, roughness: 0.15 },
  { id: 'red', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'blue', color: [0.02, 0.1, 0.45], metalness: 0.2, roughness: 0.45 },
]

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep.
 * In: radius, facet count. Out: [up, width] pairs counter-clockwise. Example: envTube(0.021) for a 42 mm handrail.
 */
function envTube(r, n = 12) {
  const out = []
  for (let i = 0; i < n; i++) out.push([envR8(r * Math.cos((2 * ENV_PI * i) / n)), envR8(r * Math.sin((2 * ENV_PI * i) / n))])
  return out
}

/**
 * A box turned about +Y, for anything that does not run along an axis (a toe board on a round roof, a gate bar).
 * In: the builder, size [along, up, across], centre, yaw (radians, +Y right-handed). Out: a mesh description.
 * Example: envYawBox(g, [0.9, 0.15, 0.006], [x, y, z], a) for one toe-board bay.
 */
function envYawBox(g, size, center, yaw) {
  return g.transform(g.box(envV8(size), [0, 0, 0]), { rotate: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], translate: envV8(center) })
}

/**
 * A text plate on a rig label link: canvas text on a plane facing local +Z.
 * In: link name, text, where, [width, height], ink colour, optional rotation. Out: a rig link.
 * Example: envLabel('lblSkidDanger', 'DANGER', [x, 1.8, z], [0.4, 0.08], ENV_INK) on a yellow sign board.
 */
export function envLabel(name, text, at, size, color, rotation) {
  return { name, shape: { kind: 'label', text, size: envV8(size), color: color ?? ENV_INK }, offset: envV8(at), ...(rotation ? { rotation: envV8(rotation) } : {}) }
}

/**
 * A straight cable ladder: two side rails and rungs every 0.3 m, with a few cables laid in it.
 * In: the builder, the bucket helper, the start and end of its centreline on its rung level (they differ in one
 * axis), its width, whether it stands vertical (a riser: the rails are then flat bars on edge).
 * Out: nothing; it puts galvanised steel and cables into the buckets.
 * Example: envLadder(g, put, [x0, 2.65, z], [x1, 2.65, z], 0.3) for the instrument ladder along the rack.
 */
function envLadder(g, put, a, b, width) {
  const axis = a[0] !== b[0] ? 0 : a[1] !== b[1] ? 1 : 2
  const len = Math.abs(b[axis] - a[axis])
  const mid = a.map((c, k) => (c + b[k]) / 2)
  const vertical = axis === 1
  // the axis across the ladder: z for a run along x, x for a run along z or a riser
  const across = axis === 0 ? 2 : 0
  for (const s of [-1, 1]) {
    const c = [...mid]
    c[across] += (s * width) / 2
    if (!vertical) c[1] += ENV_TRAY_RAIL / 2 - 0.006
    const size = [0, 0, 0]
    size[axis] = len
    size[across] = 0.004
    size[vertical ? 2 : 1] = ENV_TRAY_RAIL
    put('galv', g.box(envV8(size), envV8(c)))
  }
  for (let t = 0.15; t < len; t += 0.3) {
    const c = [...a]
    c[axis] = Math.min(a[axis], b[axis]) + t
    const size = [0.025, 0.012, 0.025]
    size[across] = width
    put('galv', g.box(envV8(size), envV8(c)))
  }
  // cables: three laid on the rungs of a horizontal run, two strapped up a riser
  const n = vertical ? 2 : 3
  for (let i = 0; i < n; i++) {
    const c = [...mid]
    c[across] += (i - (n - 1) / 2) * 0.06
    if (vertical) c[2] += 0.03
    else c[1] += 0.02
    const r = 0.011 + 0.003 * (i % 2)
    put('cable', g.cylinder(r, len, envV8(c), { axis: ['x', 'y', 'z'][axis], segments: 10 }))
  }
}

// ---- the cable rack, ladders and trenches --------------------------------------------------------------------------

/**
 * The cable rack along the slab's back edge and the cable routes from the panel line-up to the equipment.
 * In: the builder, the bucket helpers. Out: nothing; MeshParts go into the buckets, the trench covers into `tread`.
 * Example: called once from environmentGeometry.
 */
function envCableRack(g, put, box, tread) {
  const top = ENV_PLANT.slab.top
  for (const x of ENV_RACK_POSTS) {
    // a post off the slab (the first, at the inlet end) stands on the hall floor
    const y0 = x < ENV_PLANT.slab.x0 ? 0 : top
    const h = ENV_POWER_Y + 0.1 - y0
    box('galv', [0.12, h, 0.12], [x, y0 + h / 2, ENV_RACK_Z])
    box('galv', [0.26, 0.016, 0.26], [x, y0 + 0.008, ENV_RACK_Z])
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('galv', g.cylinder(0.009, 0.03, envV8([x + sx * 0.09, y0 + 0.02, ENV_RACK_Z + sz * 0.09]), { segments: 6 }))
    // the two cantilever arms the ladders sit on, with a knee brace under each
    for (const y of [ENV_INSTR_Y, ENV_POWER_Y]) {
      box('galv', [0.08, 0.06, ENV_TRAY_W + 0.16], [x, y - 0.03, ENV_RACK_Z])
      for (const s of [-1, 1]) put('galv', envYawBox(g, [0.03, 0.26, 0.03], [x, y - 0.17, ENV_RACK_Z + s * 0.1], 0))
    }
  }
  envLadder(g, put, [ENV_RACK_X0, ENV_INSTR_Y, ENV_RACK_Z], [ENV_RACK_X1, ENV_INSTR_Y, ENV_RACK_Z], ENV_TRAY_W)
  envLadder(g, put, [ENV_RACK_X0, ENV_POWER_Y, ENV_RACK_Z], [ENV_RACK_X1, ENV_POWER_Y, ENV_RACK_Z], ENV_TRAY_W)
  // the cross-overs to the line-up: along z over the aisle, then down into the panel top, which carries the end
  for (const [x, y] of [[ENV_INSTR_CROSS_X, ENV_INSTR_Y], [ENV_POWER_CROSS_X, ENV_POWER_Y]]) {
    const z0 = ENV_RACK_Z - ENV_TRAY_W / 2
    envLadder(g, put, [x, y, z0], [x, y, ENV_CROSS_END_Z], ENV_TRAY_W)
    envLadder(g, put, [x, ENV_PANEL_TOP, ENV_CROSS_END_Z - 0.06], [x, y, ENV_CROSS_END_Z - 0.06], ENV_TRAY_W)
    // a hanger from the rack's arm halfway over the aisle
    const zm = (z0 + ENV_CROSS_END_Z) / 2
    box('galv', [ENV_TRAY_W + 0.12, 0.04, 0.05], [x, y - 0.02, zm])
  }
  // at each remote I/O post: a riser ladder down the post's +X face into a covered floor trench
  for (const x of ENV_RIO_POSTS) envLadder(g, put, [x + 0.17, top, ENV_RACK_Z], [x + 0.17, ENV_POWER_Y, ENV_RACK_Z], 0.2)
  // the floor trenches, chequer-plate covers flush with the slab: RIO-01's to P-101, F-201 and across to P-202;
  // RIO-02's to the dosing skid
  const trenches = [
    [[-1.8 + 0.17, ENV_RACK_Z], [-1.8 + 0.17, -0.9]],
    [[-2.9, -0.9], [0.4, -0.9]],
    [[0.2, -0.9], [0.2, 0.95]],
    [[7.3 + 0.17, ENV_RACK_Z], [7.3 + 0.17, -2.98]],
  ]
  for (const [a, b] of trenches) {
    const w = 0.4
    const lx = Math.abs(b[0] - a[0]) || w
    const lz = Math.abs(b[1] - a[1]) || w
    tread(g.box(envV8([lx + (lx === w ? 0 : w), 0.008, lz + (lz === w ? 0 : w)]), envV8([(a[0] + b[0]) / 2, top + 0.004, (a[1] + b[1]) / 2])))
  }
}

// ---- floor markings ------------------------------------------------------------------------------------------------

/**
 * The painted floor: walkway edge lines (and the walkways filled green), a keep-clear zone in front of the panel
 * line-up, the loading zone inside the dock door, and the slab's kerb painted safety yellow.
 * In: the bucket helpers. Out: nothing. Example: called once from environmentGeometry.
 */
function envFloorMarkings(box) {
  const { x0: hx0, x1: hx1, z0: hz0 } = ENV_HALL
  const s = ENV_PLANT.slab
  const y = ENV_FLOOR_Y
  const line = (xa, xb, za, zb) => box('paintYellow', [Math.max(xb - xa, ENV_LINE_W), 0.004, Math.max(zb - za, ENV_LINE_W)], [(xa + xb) / 2, y + 0.001, (za + zb) / 2])
  const fill = (xa, xb, za, zb) => box('paintGreen', [xb - xa, 0.003, zb - za], [(xa + xb) / 2, y, (za + zb) / 2])
  // the main walkway along the plant's front, wall to wall
  const [f0, f1] = ENV_WALK_FRONT
  fill(hx0 + 0.2, hx1 - 0.2, f0, f1)
  line(hx0 + 0.2, hx1 - 0.2, f0, f0)
  line(hx0 + 0.2, hx1 - 0.2, f1, f1)
  // the left aisle, from the back aisle to the front walkway
  const [l0, l1] = ENV_WALK_LEFT
  const [b0, b1] = ENV_WALK_BACK
  fill(l0, l1, b0, f0)
  line(l0, l0, b0, f0)
  line(l1, l1, b1, f0)
  // the back aisle, behind the slab to the loading zone
  fill(l0, ENV_LOADING_X0 - 0.1, b0, b1)
  line(l0, ENV_DOOR_X - 0.6, b0, b0)
  line(ENV_DOOR_X + 0.6, ENV_LOADING_X0 - 0.1, b0, b0)
  line(l1, ENV_LOADING_X0 - 0.1, b1, b1)
  // the entrance: from the personnel door to the back aisle
  fill(ENV_DOOR_X - 0.6, ENV_DOOR_X + 0.6, hz0 + 0.05, b0)
  line(ENV_DOOR_X - 0.6, ENV_DOOR_X - 0.6, hz0 + 0.05, b0)
  line(ENV_DOOR_X + 0.6, ENV_DOOR_X + 0.6, hz0 + 0.05, b0)
  // keep clear in front of the panel line-up: its doors swing here
  box('hazard', [2.7, 0.003, 0.8], [-7.4, y, -6.13])
  // the loading zone inside the dock door, hatched and edged, to the slab's kerb
  box('hazard', [hx1 - ENV_LOADING_X0 - 0.2, 0.003, 2 * ENV_DOCK_HALF], [(ENV_LOADING_X0 + hx1 - 0.2) / 2, y, ENV_DOCK_Z])
  // the kerb round the slab painted safety yellow: a skin a hair over the plant's concrete kerb
  const k = s.kerb + 0.004
  const kh = s.kerbH + 0.003
  const len = s.x1 - s.x0 + 0.004
  box('paintYellow', [len, kh, k], [(s.x0 + s.x1) / 2, kh / 2, s.z0 + s.kerb / 2])
  box('paintYellow', [len, kh, k], [(s.x0 + s.x1) / 2, kh / 2, s.z1 - s.kerb / 2])
  box('paintYellow', [k, kh, s.z1 - s.z0 - 2 * s.kerb], [s.x0 + s.kerb / 2, kh / 2, (s.z0 + s.z1) / 2])
  box('paintYellow', [k, kh, s.z1 - s.z0 - 2 * s.kerb], [s.x1 - s.kerb / 2, kh / 2, (s.z0 + s.z1) / 2])
  // on the slab: the chemical area round the hypochlorite skid, edged in yellow
  const cz0 = ENV_PLANT.skid.z - 0.75
  const cz1 = ENV_PLANT.skid.z + 0.75
  const cx1 = s.x1 - s.kerb - 0.05
  const cx0 = ENV_PLANT.skid.x - 0.55
  const sy = ENV_SLAB_PAINT_Y
  box('paintYellow', [cx1 - cx0, 0.004, ENV_LINE_W], [(cx0 + cx1) / 2, sy, cz1])
  box('paintYellow', [ENV_LINE_W, 0.004, cz1 - cz0], [cx1, sy, (cz0 + cz1) / 2])
}

// ---- lights and crane ----------------------------------------------------------------------------------------------

/**
 * The LED high-bays' bodies: a finned round housing, a driver box on top and two suspension wires up to the roof.
 * In: the builder, the bucket helpers. Out: nothing. The lit lenses are rig links (envHighBayLenses).
 * Example: called once from environmentGeometry.
 */
function envHighBays(g, put, box) {
  for (const x of ENV_BAY_XS) {
    for (const z of ENV_BAY_ZS) {
      // a finned heat sink: a stack of rings over the lens
      const prof = [[0, ENV_BAY_Y], [ENV_BAY_R, ENV_BAY_Y], [ENV_BAY_R, ENV_BAY_Y + 0.03]]
      for (let i = 0; i < 5; i++) {
        const y = ENV_BAY_Y + 0.03 + i * 0.02
        prof.push([ENV_BAY_R - 0.03, y], [ENV_BAY_R - 0.03, y + 0.01], [ENV_BAY_R - 0.005, y + 0.01], [ENV_BAY_R - 0.005, y + 0.02])
      }
      prof.push([0.08, ENV_BAY_Y + 0.14], [0, ENV_BAY_Y + 0.14])
      put('ledHousing', g.lathe(prof.map(envV8), { segments: 32, center: envV8([x, 0, z]) }))
      box('ledHousing', [0.16, 0.08, 0.1], [x, ENV_BAY_Y + 0.18, z])
      const hangY = envHangY(x, z)
      for (const s of [-1, 1]) put('galv', g.cylinder(0.004, hangY - ENV_BAY_Y - 0.2, envV8([x + s * 0.06, (hangY + ENV_BAY_Y + 0.2) / 2, z]), { segments: 6 }))
    }
  }
}

/**
 * The high-bays' lit lenses: one rig lamp per light, lit while the part's `lightsOn` param is on.
 * In: nothing. Out: { links, lamps } — the lens links and their lamp names (for definePart's `lamps`).
 * Example: const bays = envHighBayLenses(); rig links ...bays.links; lamps ...bays.lamps.
 */
export function envHighBayLenses() {
  const links = []
  const lamps = []
  let i = 0
  for (const x of ENV_BAY_XS) {
    for (const z of ENV_BAY_ZS) {
      const name = `highBay${i++}`
      lamps.push(name)
      links.push({ name, shape: { kind: 'cylinder', radius: ENV_BAY_R - 0.02, height: 0.012 }, offset: envV8([x, ENV_BAY_Y - 0.004, z]), collision: 'none', lamps: [{ emissive: ENV_LED, offColor: [0.55, 0.56, 0.58], param: 'lightsOn' }] })
    }
  }
  return { links, lamps }
}

// ---- T-301's roof guard rail ---------------------------------------------------------------------------------------

/**
 * A guard rail round T-301's roof: posts about 0.9 m apart, a top rail at 1.1 m, a knee rail and a toe board,
 * open at the cage ladder where a self-closing yellow gate swings shut across the gap.
 * In: the builder, the bucket helpers. Out: nothing. Example: called once from environmentGeometry.
 */
function envRoofRail(g, put) {
  const { x, z, roof, ladderX } = ENV_PLANT.t301
  const r = ENV_RAIL_R
  const ladderA = Math.acos((ladderX - x) / r)
  const a0 = ladderA + ENV_RAIL_GAP
  const a1 = ladderA - ENV_RAIL_GAP + 2 * ENV_PI
  const at = (a, h) => envV8([x + r * Math.cos(a), roof + h, z + r * Math.sin(a)])
  const bays = Math.ceil(((a1 - a0) * r) / 0.9)
  for (let i = 0; i <= bays; i++) {
    const a = a0 + ((a1 - a0) * i) / bays
    put('paintYellow', g.cylinder(0.02, ENV_RAIL_H, at(a, ENV_RAIL_H / 2), { segments: 10 }))
    put('galv', g.box([0.12, 0.012, 0.08], at(a, 0.006)))
    if (i === bays) continue
    // the toe board, one straight plate a bay
    const am = a + (a1 - a0) / bays / 2
    const chord = 2 * r * Math.sin((a1 - a0) / bays / 2)
    put('paintYellow', envYawBox(g, [chord, 0.15, 0.006], at(am, 0.075), Math.atan2(-Math.cos(am), -Math.sin(am))))
  }
  for (const h of [ENV_RAIL_H, ENV_RAIL_H / 2]) {
    const pts = []
    for (let i = 0; i <= 96; i++) pts.push(at(a0 + ((a1 - a0) * i) / 96, h))
    put('paintYellow', g.sweep(envTube(0.021), pts, { caps: true }))
  }
  // the self-closing gate across the gap: two bars on a hinge post, swung shut
  const p0 = at(a0, 0)
  const p1 = at(ladderA - ENV_RAIL_GAP, 0)
  const mid = [(p0[0] + p1[0]) / 2, 0, (p0[2] + p1[2]) / 2]
  const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) - 0.06
  const yaw = Math.atan2(-(p1[2] - p0[2]), p1[0] - p0[0])
  for (const h of [ENV_RAIL_H - 0.05, ENV_RAIL_H / 2]) put('safetyYellow', envYawBox(g, [len, 0.04, 0.04], [mid[0], roof + h, mid[2]], yaw))
  put('safetyYellow', envYawBox(g, [0.04, ENV_RAIL_H - 0.45, 0.04], [p1[0] + (p0[0] - p1[0]) * 0.03, roof + 0.3 + (ENV_RAIL_H - 0.45) / 2, p1[2] + (p0[2] - p1[2]) * 0.03], yaw))
}

// ---- safety equipment ----------------------------------------------------------------------------------------------

/**
 * The combined emergency shower and eyewash: a yellow-coated riser on a floor flange, the shower head on its arm
 * with a pull rod, and the eyewash bowl with its push flag at 1 m. It stands beside the hypochlorite skid, a few
 * seconds' walk from it (ANSI Z358.1 asks for 10 s).
 * In: the builder, the bucket helpers. Out: nothing. Example: called once from environmentGeometry.
 */
function envEyewash(g, put, box) {
  const [x, , z] = ENV_EYEWASH
  put('galv', g.cylinder(0.11, 0.02, envV8([x, 0.01, z]), { segments: 16 }))
  put('paintYellow', g.cylinder(0.022, 2.3, envV8([x, 1.17, z]), { segments: 14 }))
  // the shower arm and head
  put('paintYellow', g.cylinder(0.018, 0.55, envV8([x, 2.28, z + 0.27]), { axis: 'z', segments: 12 }))
  put('paintYellow', g.lathe([[0.03, 0], [0.14, -0.08], [0.14, -0.1], [0, -0.1]].map(([r, y]) => envV8([r, 2.28 + y])), { segments: 24, center: envV8([x, 0, z + 0.52]) }))
  // the pull rod and its triangle handle
  put('galv', g.cylinder(0.005, 0.5, envV8([x, 2.0, z + 0.3]), { segments: 6 }))
  box('paintYellow', [0.16, 0.12, 0.012], [x, 1.7, z + 0.3])
  // the eyewash: an arm to a stainless bowl, two spray heads and the green push flag
  put('paintYellow', g.cylinder(0.016, 0.3, envV8([x, 1.0, z + 0.15]), { axis: 'z', segments: 12 }))
  put('stainless', g.lathe([[0.04, -0.12], [0.15, 0], [0.155, 0.01], [0.145, 0.01], [0.035, -0.105], [0, -0.105]].map(([r, y]) => envV8([r, 1.04 + y])), { segments: 28, center: envV8([x, 0, z + 0.38]) }))
  for (const s of [-1, 1]) put('paintGreen', g.cylinder(0.022, 0.05, envV8([x + s * 0.05, 1.07, z + 0.38]), { segments: 12 }))
  box('signGreen', [0.18, 0.08, 0.012], [x + 0.18, 1.02, z + 0.42])
  // the sign board on top of the riser
  box('signGreen', [0.44, 0.3, 0.012], [x, 2.62, z + 0.02])
  put('paintYellow', g.cylinder(0.012, 0.18, envV8([x, 2.4, z]), { segments: 8 }))
}

/**
 * A portable foam fire extinguisher: a red cylinder with its cream type band, valve, handle and hose, standing at
 * `at` (the foot of the cylinder). In: the builder, the bucket helpers, where. Out: nothing.
 * Example: envExtinguisher(g, put, box, [x, 0.03, z]) on the stand by the skid.
 */
function envExtinguisher(g, put, box, at) {
  const [x, y, z] = at
  put('extRed', g.lathe([[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.48], [0.06, 0.54], [0.025, 0.56], [0, 0.56]].map(([r, h]) => envV8([r, y + h])), { segments: 24, center: envV8([x, 0, z]) }))
  put('white', g.cylinder(0.0815, 0.08, envV8([x, y + 0.42, z]), { segments: 24 }))
  box('black', [0.05, 0.08, 0.04], [x, y + 0.6, z])
  box('black', [0.14, 0.015, 0.025], [x + 0.05, y + 0.65, z])
  put('black', g.cylinder(0.009, 0.36, envV8([x + 0.11, y + 0.42, z + 0.04]), { segments: 8 }))
}

/**
 * The foam extinguisher on its stand by the skid, the hypochlorite hazard and no-smoking signs on their post at the
 * skid, and the PPE sign by the entrance: the coloured boards behind the sign plates. (The personnel doors bring
 * their own extinguisher, call point and exit sign, so the line-up beside the entrance is covered.)
 * In: the builder, the bucket helpers. Out: nothing. Example: called once from environmentGeometry.
 */
function envSafety(g, put, box) {
  // foam on a floor stand by the skid, with its sign on the stand's post
  const [sx, , sz] = ENV_EXT_STAND
  box('extRed', [0.36, 0.02, 0.36], [sx, 0.01, sz])
  box('extRed', [0.05, 1.9, 0.05], [sx, 0.95, sz - 0.12])
  envExtinguisher(g, put, box, [sx, 0.03, sz])
  box('signRed', [0.32, 0.24, 0.01], [sx, 1.75, sz - 0.09])
  // the hypochlorite hazard sign, and the no-smoking sign under it, on a post at the skid
  const [hx, , hz] = ENV_SKID_SIGN
  box('galv', [0.05, 2.0, 0.05], [hx, ENV_PLANT.slab.top + 1.0, hz])
  box('galv', [0.2, 0.012, 0.2], [hx, ENV_PLANT.slab.top + 0.006, hz])
  box('signYellow', [0.6, 0.42, 0.01], [hx, 1.75, hz + 0.035])
  box('black', [0.6, 0.1, 0.0105], [hx, 1.9, hz + 0.035])
  box('signRed', [0.44, 0.16, 0.01], [hx, 1.38, hz + 0.035])
  // the PPE sign on the back wall beside the entrance
  box('signBlue', [0.54, 0.34, 0.01], [ENV_DOOR_X + 1.3, 1.6, ENV_HALL.z0 + 0.006])
}

/**
 * The words on the safety signs: plates on their coloured boards, each in the board's colour or black.
 * In: nothing. Out: rig label links. Example: environmentRig() adds them.
 */
function envSignWords() {
  const [sx, , sz] = ENV_EXT_STAND
  const [hx, , hz] = ENV_SKID_SIGN
  const [ex, , ez] = ENV_EYEWASH
  const wallZ = ENV_HALL.z0 + 0.013
  const red = [0.6, 0.02, 0.02]
  const green = [0.0, 0.32, 0.1]
  const blue = [0.0, 0.12, 0.45]
  const hzz = hz + 0.042
  return [
    envLabel('signExtSkid1', 'FIRE', [sx, 1.8, sz - 0.083], [0.27, 0.08], red),
    envLabel('signExtSkid2', 'EXTINGUISHER  FOAM', [sx, 1.7, sz - 0.083], [0.27, 0.06], red),
    envLabel('signSkid1', 'DANGER', [hx, 1.9, hzz], [0.3, 0.075], ENV_INK),
    envLabel('signSkid2', 'SODIUM HYPOCHLORITE', [hx, 1.79, hzz], [0.54, 0.075], ENV_INK),
    envLabel('signSkid3', 'CORROSIVE · KEEP AWAY FROM ACIDS', [hx, 1.69, hzz], [0.54, 0.055], ENV_INK),
    envLabel('signSkid4', 'WEAR FACE SHIELD AND GLOVES', [hx, 1.61, hzz], [0.54, 0.055], ENV_INK),
    envLabel('signNoSmoking', 'NO SMOKING OR NAKED FLAMES', [hx, 1.38, hzz], [0.4, 0.07], red),
    envLabel('signEyewash1', 'EMERGENCY SHOWER', [ex, 2.67, ez + 0.03], [0.4, 0.08], green),
    envLabel('signEyewash2', 'EYE WASH', [ex, 2.56, ez + 0.03], [0.3, 0.08], green),
    envLabel('signPpe1', 'SAFETY FOOTWEAR, HI-VIS', [ENV_DOOR_X + 1.3, 1.69, wallZ], [0.48, 0.07], blue),
    envLabel('signPpe2', 'AND EAR PROTECTION', [ENV_DOOR_X + 1.3, 1.6, wallZ], [0.48, 0.07], blue),
    envLabel('signPpe3', 'MUST BE WORN', [ENV_DOOR_X + 1.3, 1.51, wallZ], [0.48, 0.07], blue),
  ]
}

// ---- the part's rig and geometry -----------------------------------------------------------------------------------

/**
 * The hall dressing's rig links: the high-bay lenses (lamps) and the sign words.
 * In: nothing. Out: { links, lamps }. Example: wtp.hall's rig() joins these with the cabinets' links.
 */
export function environmentRig() {
  const bays = envHighBayLenses()
  return { links: [...bays.links, ...envSignWords()], lamps: bays.lamps }
}

/**
 * The hall dressing drawn: every static piece, in buckets by material.
 * In: the geometry builder. Out: MeshPart[]. Rerun on a param edit only; it reads no params.
 * Example: wtp.hall's geometry(g) returns environmentGeometry(g) joined with the cabinets'.
 */
export function environmentGeometry(g) {
  const B = {}
  const treads = []
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(envV8(s), envV8(c)))
  envCableRack(g, put, box, (d) => treads.push(d))
  envFloorMarkings(box)
  envHighBays(g, put, box)
  envRoofRail(g, put)
  envEyewash(g, put, box)
  envSafety(g, put, box)
  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  if (treads.length) parts.push({ desc: g.merge(...treads), finish: 'tread' })
  return parts
}
