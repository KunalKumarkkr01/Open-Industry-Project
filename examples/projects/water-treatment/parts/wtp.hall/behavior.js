// WTP-B process hall: what stands round the plant inside the scene's building, and the control system's cabinets
// (docs/wtp/plant-layout.md). It owns no physics and writes no tag. Its step only reads tags that already exist, the
// PLC's outputs (its commands, alarms and status: the only tags a part can read), to light the cabinets' lamps and
// fill the HMI.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.hall` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, like wtp.plant, so its local
// metres are the plant's.
//
// The drawing is in ../_shared/wtpEnvironment.js (rack, cable ladders, floor paint, lights, T-301's roof rail,
// safety equipment and signs) and ../_shared/wtpCabinets.js (the PLC / VFD / MCC line-up and the remote I/O boxes).

// the lamp names, in the order the rig declares them: the high-bays, then the cabinets

// ---- from ../_shared/wtpEnvironment.js ----
const ENV_PI = Math.PI
const envR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const envV8 = (p) => p.map(envR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

/**
 * The built-in building's floor centre and the inside faces of its walls (2 x 2 sections of 10 m, 0.4 m walls), its
 * eave (the scene's bld_1 eaveHeight) and the top of the roof steel the hall's lights hang from: the underside of the
 * portal roof's sheeting over the ridge (envHangY), the highest the hall's dressing reaches.
 */
const ENV_HALL = { cx: 0.8, cz: 2.6, x0: -9.0, x1: 10.6, z0: -7.2, z1: 12.4, eave: 7, trussY: 8.70462273 }

/**
 * The building's low portal roof (bld_1 roofStyle 'portal', src/core/building/buildingRoof.ts): its rafters' underside
 * rises from the eave at the hall's -Z and +Z walls to the ridge over the hall's centre line (z = cz), `slope` per metre
 * (a 6 degree pitch), and the sheeting's underside, on the purlins, stands `deck` above it. One rafter stands on the
 * hall's centre line in x, its bottom flange `flange` wide; src/core/wtpHall.test.ts checks these against the roof.
 */
const ENV_ROOF = { halfWidth: 10, slope: 0.10510424, deck: 0.65358038, rafterX: 0.8, flange: 0.19 }

/**
 * The height a light hung at (x, z) hangs from: a rafter's bottom flange when it is under one, else the sheeting's
 * underside between the purlins.
 * In: world x and z inside the hall. Out: metres above the floor.
 * Example: envHangY(0.8, 2.6) is the centre rafter's underside at the ridge, about 8.05 m.
 */
function envHangY(x, z) {
  const rafter = ENV_HALL.eave + (ENV_ROOF.halfWidth - Math.abs(z - ENV_HALL.cz)) * ENV_ROOF.slope
  return Math.abs(x - ENV_ROOF.rafterX) <= ENV_ROOF.flange / 2 ? rafter : rafter + ENV_ROOF.deck
}

/**
 * The plant's positions the hall dressing is placed against, copied from wtpVisuals.js PLANT_LAYOUT and the WTP
 * sizes (checked by src/core/wtpHall.test.ts): the slab, T-301's centre, outer radius, roof top and ladder x, and the
 * hypochlorite skid.
 */
const ENV_PLANT = {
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
const ENV_BAY_Y = 6.3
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
function envLabel(name, text, at, size, color, rotation) {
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
function envHighBayLenses() {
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
function environmentRig() {
  const bays = envHighBayLenses()
  return { links: [...bays.links, ...envSignWords()], lamps: bays.lamps }
}

/**
 * The hall dressing drawn: every static piece, in buckets by material.
 * In: the geometry builder. Out: MeshPart[]. Rerun on a param edit only; it reads no params.
 * Example: wtp.hall's geometry(g) returns environmentGeometry(g) joined with the cabinets'.
 */
function environmentGeometry(g) {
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

// ---- from ../_shared/wtpCabinets.js ----
const CAB_PI = Math.PI
const cabR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const cabV8 = (p) => p.map(cabR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

// the line-up: backs 50 mm off the back wall's inside face (z -7.2), 600 mm deep, on a 100 mm plinth, 2.0 m tall
const CAB_BACK_Z = -7.15
const CAB_DEPTH = 0.6
const CAB_FRONT_Z = cabR8(CAB_BACK_Z + CAB_DEPTH)
const CAB_PLINTH = 0.1
const CAB_H = 2.0
const CAB_TOP = CAB_PLINTH + CAB_H
/** The line-up's sections, left to right as seen from the plant: x span, and what each is. */
const CAB_SECTIONS = {
  mcc: { x0: -8.7, x1: -7.9, tag: 'MCC-01', title: 'MCC-01  MOTOR STARTERS' },
  vfd: { x0: -7.9, x1: -7.3, tag: 'VFD-101', title: 'VFD-101  P-101 DRIVE' },
  plc: { x0: -7.3, x1: -6.1, tag: 'PLC-01', title: 'PLC-01 (CPU, I/O)' },
}
// the remote I/O boxes: on the front of a cable rack post (z -4.35, 120 mm square), 600 x 600 x 210 mm
const CAB_RIO_BACK_Z = -4.29
const CAB_RIO = { w: 0.6, h: 0.6, d: 0.21, y: 1.45 }
const CAB_RIO_FRONT_Z = cabR8(CAB_RIO_BACK_Z + CAB_RIO.d)
/** The remote I/O boxes: the rack post each hangs on, and its nameplate. */
const CAB_RIOS = {
  rio1: { x: -1.8, tag: 'RIO-01', title: 'RIO-01 FILTRATION' },
  rio2: { x: 7.3, tag: 'RIO-02', title: 'RIO-02 DOSING' },
}
const CAB_INSTR_TRAY_Y = 2.65

// ---- what the lamps and the HMI read -------------------------------------------------------------------------------

/** Every alarm the PLC raises: the HMI counts the ones standing. */
const CAB_ALL_ALARMS = ['ALM_LT101_FAULT', 'ALM_LT301_FAULT', 'ALM_LT101_LL', 'ALM_LT101_HH', 'ALM_LT301_LL', 'ALM_LT301_HH', 'ALM_P101_TRIP', 'ALM_P101_VIB_HI', 'ALM_P101_NOFLOW', 'ALM_DPT201_HI', 'ALM_DPT201_FAULT', 'ALM_AIT201_HI', 'ALM_AIT301_LO', 'ALM_AIT301_HI', 'ALM_AIT301_FAULT', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
/** The PLC's latched alarms: any one lights PLC-01's FAULT lamp. */
const CAB_LATCHED_ALARMS = ['ALM_LT101_FAULT', 'ALM_LT301_FAULT', 'ALM_DPT201_FAULT', 'ALM_AIT301_FAULT', 'ALM_P101_TRIP', 'ALM_P101_NOFLOW', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
// the latched alarms of the instruments and valves wired to each remote I/O box (plant-layout.md "I/O map")
const CAB_RIO1_ALARMS = ['ALM_DPT201_FAULT', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
const CAB_RIO2_ALARMS = ['ALM_LT301_FAULT', 'ALM_AIT301_FAULT']

// lamp colours, linear r,g,b: lit, then dark
const CAB_GREEN = [[0.1, 1, 0.2], [0.02, 0.12, 0.04]]
const CAB_RED = [[1, 0.06, 0.03], [0.14, 0.02, 0.02]]
const CAB_AMBER = [[1, 0.55, 0.02], [0.14, 0.08, 0.01]]
const CAB_WHITE = [[1, 0.97, 0.9], [0.22, 0.22, 0.22]]
const CAB_INK = [0.03, 0.03, 0.05]
// the HMI's ink: dark grey rows and a dark blue title (labels print on a pale plate)
const CAB_SCREEN_INK = [0.08, 0.09, 0.1]
const CAB_HMI_TITLE = [0.02, 0.1, 0.4]

/**
 * Every cabinet lamp's state from the tags as they stand this tick. RUN lamps on PLC-01 and the remote I/O boxes are
 * lit while the simulation runs (this is only called from the part's step), and so are the COMMS lamps.
 * In: readTag(name) → boolean for a tag, `supplyOn` (the hall lights' param, which MCC-01's SUPPLY lamp follows).
 * Out: { <lamp name>: boolean } for every name in CAB_LAMPS.
 * Example: Object.assign(ctx.lamps, cabinetLampStates((n) => ctx.readTag(n), p.lightsOn)).
 */
function cabinetLampStates(readTag, supplyOn) {
  const any = (names) => names.some((n) => readTag(n) === true)
  return {
    plcRun: true,
    plcFault: any(CAB_LATCHED_ALARMS),
    plcComms: true,
    // the PLC's run command to the drive: its run relay (P101_RUNNING) goes to the PLC, not onto the parts' bus
    vfdRun: readTag('P101_RUN') === true,
    vfdFault: readTag('ALM_P101_TRIP') === true,
    vfdComms: true,
    mccP202Run: readTag('P202_RUN') === true,
    mccP302Run: readTag('P302_RUN') === true,
    mccSupply: supplyOn === true,
    rio1Run: true,
    rio1Fault: any(CAB_RIO1_ALARMS),
    rio1Comms: true,
    rio2Run: true,
    rio2Fault: any(CAB_RIO2_ALARMS),
    rio2Comms: true,
  }
}

/**
 * The HMI's live lines: the control overview page an operator keeps up, from the PLC's commands, status and alarms.
 * In: readNumber(name) → number, readTag(name) → boolean. Out: { <display name>: text }, the names the HMI's label
 * links follow (each starts with `hmi`).
 * Example: for (const [k, v] of Object.entries(cabinetHmiLines(num, bool))) ctx.display(k, v).
 */
function cabinetHmiLines(readNumber, readTag) {
  const on = (name) => readTag(name) === true
  const pct = (name) => `${Math.round(readNumber(name))} %`
  const run = (name) => (on(name) ? 'RUN' : 'STOP')
  const valve = (name) => (on(name) ? 'OPEN' : 'SHUT')
  const standing = CAB_ALL_ALARMS.filter(on)
  return {
    hmiPumps: `P-101 ${run('P101_RUN')} ${pct('P101_SPEED_SP')}    P-202 ${run('P202_RUN')}`,
    hmiValves: `XV-101 ${valve('XV101_OPEN')}  XV-201 ${valve('XV201_OPEN')}  XV-202 ${valve('XV202_OPEN')}`,
    hmiDosing: `P-302 ${run('P302_RUN')} ${pct('P302_SPEED_SP')}  (CHLORINE PI)`,
    hmiFilter: on('BACKWASH_ACTIVE') ? 'F-201 BACKWASH IN PROGRESS' : 'F-201 IN SERVICE',
    hmiStatus: standing.length === 0 ? 'NO ACTIVE ALARMS' : `${standing.length} ALARM${standing.length > 1 ? 'S' : ''}: ${standing[0].slice(4)}`,
  }
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A panel-mounted 22 mm pilot lamp facing +Z, as a rig lamp link.
 * In: lamp name, centre of its lens, [lit, dark] colours, optional rest param. Out: a rig link.
 * Example: cabLamp('plcRun', [x, 1.55, z], CAB_GREEN).
 */
function cabLamp(name, at, colors, param) {
  return { name, shape: { kind: 'cylinder', radius: 0.011, height: 0.014 }, offset: cabV8(at), rotation: [cabR8(CAB_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: colors[0], offColor: colors[1], ...(param ? { param } : {}) }] }
}

/**
 * A text label facing +Z.
 * In: link name, text, where, [width, height], ink. Out: a rig label link. Example: cabText('lblPlc', 'PLC-01', ...).
 */
function cabText(name, text, at, size, color) {
  return { name, shape: { kind: 'label', text, size: cabV8(size), color: color ?? CAB_INK }, offset: cabV8(at) }
}

/**
 * A live HMI row: a label that follows a display the step publishes.
 * In: link name, the display name it follows, the text shown while nothing publishes it, where. Out: a rig label link.
 * Example: cabHmiLine('hmiLine1', 'hmiPumps', 'P-101 --', [x, 1.53, z]) for the pumps row.
 */
function cabHmiLine(name, from, text, at) {
  return { name, shape: { kind: 'label', text, textFrom: from, size: [0.34, 0.044], color: CAB_SCREEN_INK }, offset: cabV8(at) }
}

/**
 * The cabinets' rig: the lamps, nameplate and legend labels, the HMI's lines and the line-up's collider.
 * In: nothing. Out: { links, lamps } — the links, and the lamp names for definePart's `lamps`.
 * Example: wtp.hall's rig() joins these with environmentRig()'s.
 */
function cabinetsRig() {
  const z = CAB_FRONT_Z + 0.022 // the door's face
  const links = []
  const lamps = []
  const lamp = (name, at, colors, param) => {
    links.push(cabLamp(name, at, colors, param))
    lamps.push(name)
  }
  const legend = (name, text, at, w) => links.push(cabText(name, text, at, [w ?? 0.09, 0.024]))
  // nameplates, white traffolyte across each section's top band
  for (const [key, s] of Object.entries(CAB_SECTIONS)) links.push(cabText(`plate_${key}`, s.title, [(s.x0 + s.x1) / 2, CAB_TOP - 0.075, CAB_FRONT_Z + 0.006], [Math.min(0.56, s.x1 - s.x0 - 0.1), 0.05]))
  // PLC-01: the HMI on the left door, the lamps and buttons on the right door
  const plc = CAB_SECTIONS.plc
  const hx = plc.x0 + (plc.x1 - plc.x0) / 4
  const rx = plc.x1 - (plc.x1 - plc.x0) / 4
  const sz = z + 0.034
  // the HMI's overview page, grey in the ISA-101 style: a title row and five live rows filling the screen
  const rowY = (i) => 1.5725 - i * 0.045
  links.push(cabText('hmiTitle', 'WTP-B  CONTROL OVERVIEW', [hx, rowY(0), sz], [0.34, 0.044], CAB_HMI_TITLE))
  links.push(cabHmiLine('hmiLine1', 'hmiPumps', 'P-101 --    P-202 --', [hx, rowY(1), sz]))
  links.push(cabHmiLine('hmiLine2', 'hmiValves', 'XV-101 --  XV-201 --  XV-202 --', [hx, rowY(2), sz]))
  links.push(cabHmiLine('hmiLine3', 'hmiDosing', 'P-302 --', [hx, rowY(3), sz]))
  links.push(cabHmiLine('hmiLine4', 'hmiFilter', 'F-201 --', [hx, rowY(4), sz]))
  links.push(cabHmiLine('hmiLine5', 'hmiStatus', 'PLC STOPPED', [hx, rowY(5), sz]))
  links.push(cabText('lblHmi', 'HMI-01', [hx, 1.255, z + 0.004], [0.1, 0.022]))
  const lampY = 1.62
  lamp('plcRun', [rx - 0.12, lampY, z + 0.012], CAB_GREEN)
  lamp('plcFault', [rx, lampY, z + 0.012], CAB_RED)
  lamp('plcComms', [rx + 0.12, lampY, z + 0.012], CAB_AMBER)
  legend('lgPlcRun', 'RUN', [rx - 0.12, lampY - 0.045, z + 0.004])
  legend('lgPlcFault', 'FAULT', [rx, lampY - 0.045, z + 0.004])
  legend('lgPlcComms', 'COMMS', [rx + 0.12, lampY - 0.045, z + 0.004])
  legend('lgPlcEstop', 'EMERGENCY STOP', [rx, 1.27, z + 0.004], 0.16)
  legend('lgPlcReset', 'RESET', [rx - 0.09, 1.07, z + 0.004])
  legend('lgPlcTest', 'LAMP TEST', [rx + 0.09, 1.07, z + 0.004], 0.1)
  // VFD-101: the drive's keypad and its lamps
  const vfd = CAB_SECTIONS.vfd
  const vx = (vfd.x0 + vfd.x1) / 2
  lamp('vfdRun', [vx - 0.1, 1.2, z + 0.012], CAB_GREEN)
  lamp('vfdFault', [vx, 1.2, z + 0.012], CAB_RED)
  lamp('vfdComms', [vx + 0.1, 1.2, z + 0.012], CAB_AMBER)
  legend('lgVfdRun', 'RUN', [vx - 0.1, 1.155, z + 0.004])
  legend('lgVfdFault', 'TRIP', [vx, 1.155, z + 0.004])
  legend('lgVfdComms', 'PN', [vx + 0.1, 1.155, z + 0.004])
  links.push(cabText('lblVfdDanger', 'DANGER 400 V', [vx, 1.67, z + 0.006], [0.14, 0.022]))
  // MCC-01: a compartment each for P-202's starter, P-302's feeder and the hall's lighting and small power
  const mcc = CAB_SECTIONS.mcc
  const mx = (mcc.x0 + mcc.x1) / 2
  const comps = [['mccP202Run', 'P-202  BACKWASH PUMP  DOL', CAB_GREEN], ['mccP302Run', 'P-302  DOSING PUMP  FEEDER', CAB_GREEN], ['mccSupply', 'LIGHTING / SMALL POWER', CAB_WHITE]]
  comps.forEach(([name, text, colors], i) => {
    // the compartment door's centre, as cabLineup draws it: doors from 0.15 under the top, 0.62 apart
    const cy = CAB_TOP - 0.15 - 0.3 - i * 0.62
    lamp(name, [mx + 0.22, cy + 0.1, z + 0.012], colors, name === 'mccSupply' ? 'lightsOn' : undefined)
    links.push(cabText(`lg_${name}`, text, [mx - 0.02, cy + 0.2, z + 0.004], [0.5, 0.03]))
  })
  links.push(cabText('lblMccDanger', 'DANGER 400 V', [mx + 0.18, 0.3, z + 0.006], [0.14, 0.022]))
  // the remote I/O boxes: nameplate under the box, lamps in a row near the door's top
  for (const [key, r] of Object.entries(CAB_RIOS)) {
    const fz = CAB_RIO_FRONT_Z
    const ly = CAB_RIO.y + CAB_RIO.h / 2 - 0.09
    lamp(`${key}Run`, [r.x - 0.1, ly, fz + 0.01], CAB_GREEN)
    lamp(`${key}Fault`, [r.x, ly, fz + 0.01], CAB_RED)
    lamp(`${key}Comms`, [r.x + 0.1, ly, fz + 0.01], CAB_AMBER)
    legend(`lg_${key}Run`, 'RUN', [r.x - 0.1, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Fault`, 'FAULT', [r.x, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Comms`, 'COMMS', [r.x + 0.1, ly - 0.045, fz + 0.004])
    links.push(cabText(`plate_${key}`, r.title, [r.x, CAB_RIO.y - CAB_RIO.h / 2 - 0.07, fz - 0.057], [0.42, 0.06]))
    links.push(cabText(`lbl_${key}Io`, 'PROFINET REMOTE I/O  24 V DC', [r.x, CAB_RIO.y - 0.12, fz + 0.004], [0.34, 0.022]))
  }
  // the line-up is solid to the walking pilot
  const x0 = CAB_SECTIONS.mcc.x0
  const x1 = CAB_SECTIONS.plc.x1
  links.push({ name: 'lineupBody', shape: { kind: 'box', size: cabV8([x1 - x0, CAB_TOP, CAB_DEPTH]) }, offset: cabV8([(x0 + x1) / 2, CAB_TOP / 2, (CAB_BACK_Z + CAB_FRONT_Z) / 2]), hidden: true })
  return { links, lamps }
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * One cabinet door on the line-up's front: a raised panel with a swing handle on its opening edge.
 * In: the bucket helpers, the door's x span, its y span, which side opens (-1 left edge, +1 right edge).
 * Out: nothing. Example: cabDoor(bbox, box, -7.3, -6.7, 0.14, 2.06, 1).
 */
function cabDoor(bbox, box, x0, x1, y0, y1, opens) {
  const w = x1 - x0 - 0.012
  bbox('panelGrey', [w, y1 - y0, 0.02], [(x0 + x1) / 2, (y0 + y1) / 2, CAB_FRONT_Z + 0.01], 0.004)
  const hx = opens > 0 ? x1 - 0.06 : x0 + 0.06
  const hy = Math.min(1.15, (y0 + y1) / 2)
  box('black', [0.04, 0.2, 0.01], [hx, hy, CAB_FRONT_Z + 0.025])
  box('black', [0.025, 0.14, 0.03], [hx, hy - 0.01, CAB_FRONT_Z + 0.04])
}

/**
 * A pilot lamp's chrome bezel and a 22 mm push button, both facing +Z on a door.
 * In: the builder, the bucket helper, material, centre, radius. Out: nothing.
 * Example: cabBezel(g, put, 'stainless', [x, 1.6, z], 0.016).
 */
function cabBezel(g, put, mat, at, r) {
  put(mat, g.cylinder(r, 0.012, cabV8(at), { axis: 'z', segments: 18 }))
}

/**
 * The line-up drawn: plinth, cabinet bodies, doors and handles, the canopy, the HMI, the VFD's keypad and vent
 * grilles, MCC-01's isolator handles, the emergency stop and buttons, the nameplates' white plates and the warning
 * triangles. In: the builder, the bucket helpers. Out: nothing. Example: called once from cabinetsGeometry.
 */
function cabLineup(g, put, box, bbox) {
  const { mcc, vfd, plc } = CAB_SECTIONS
  const x0 = mcc.x0
  const x1 = plc.x1
  const zc = (CAB_BACK_Z + CAB_FRONT_Z) / 2
  const z = CAB_FRONT_Z + 0.022
  box('black', [x1 - x0 - 0.04, CAB_PLINTH, CAB_DEPTH - 0.04], [(x0 + x1) / 2, CAB_PLINTH / 2, zc])
  box('panelGrey', [x1 - x0 + 0.03, 0.02, CAB_DEPTH + 0.04], [(x0 + x1) / 2, CAB_TOP + 0.01, zc])
  for (const s of Object.values(CAB_SECTIONS)) {
    bbox('panelGrey', [s.x1 - s.x0 - 0.004, CAB_H, CAB_DEPTH], [(s.x0 + s.x1) / 2, CAB_PLINTH + CAB_H / 2, zc], 0.006)
    // the nameplate's white plate on the top band
    box('white', [Math.min(0.58, s.x1 - s.x0 - 0.08), 0.07, 0.004], [(s.x0 + s.x1) / 2, CAB_TOP - 0.075, CAB_FRONT_Z + 0.002])
  }
  const doorTop = CAB_TOP - 0.15
  // PLC-01: two doors meeting in the middle
  const pm = (plc.x0 + plc.x1) / 2
  cabDoor(bbox, box, plc.x0, pm, CAB_PLINTH + 0.03, doorTop, 1)
  cabDoor(bbox, box, pm, plc.x1, CAB_PLINTH + 0.03, doorTop, -1)
  // the HMI: a 15" panel in a black bezel
  const hx = plc.x0 + (plc.x1 - plc.x0) / 4
  bbox('black', [0.4, 0.33, 0.03], [hx, 1.46, z + 0.015], 0.006)
  box('screen', [0.35, 0.27, 0.004], [hx, 1.46, z + 0.031])
  box('white', [0.12, 0.03, 0.003], [hx, 1.255, z + 0.001])
  // the right door: lamp bezels, the emergency stop on its yellow plate, reset and lamp-test buttons
  const rx = plc.x1 - (plc.x1 - plc.x0) / 4
  for (const dx of [-0.12, 0, 0.12]) cabBezel(g, put, 'stainless', [rx + dx, 1.62, z + 0.006], 0.017)
  box('signYellow', [0.11, 0.11, 0.004], [rx, 1.35, z + 0.002])
  put('red', g.lathe([[0, 0], [0.02, 0], [0.02, 0.02], [0.034, 0.024], [0.036, 0.04], [0.025, 0.05], [0, 0.052]].map(cabV8), { axis: 'z', segments: 24, center: cabV8([rx, 1.35, z]) }))
  put('blue', g.cylinder(0.014, 0.02, cabV8([rx - 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
  put('white', g.cylinder(0.014, 0.02, cabV8([rx + 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
  for (const dx of [-0.09, 0.09]) cabBezel(g, put, 'stainless', [rx + dx, 1.12, z + 0.002], 0.019)
  // VFD-101: one door, the drive's keypad behind a window, vent grilles top and bottom
  const vx = (vfd.x0 + vfd.x1) / 2
  cabDoor(bbox, box, vfd.x0, vfd.x1, CAB_PLINTH + 0.03, doorTop, 1)
  bbox('black', [0.12, 0.16, 0.02], [vx, 1.45, z + 0.008], 0.004)
  box('screen', [0.08, 0.04, 0.003], [vx, 1.49, z + 0.019])
  for (const dx of [-0.1, 0, 0.1]) cabBezel(g, put, 'stainless', [vx + dx, 1.2, z + 0.006], 0.017)
  for (const gy of [1.86, 0.38]) {
    box('black', [0.36, 0.22, 0.01], [vx, gy, z + 0.002])
    for (let i = 0; i < 6; i++) box('panelGrey', [0.34, 0.012, 0.012], [vx, gy - 0.09 + i * 0.036, z + 0.009])
  }
  box('signYellow', [0.16, 0.035, 0.003], [vx, 1.67, z + 0.003])
  // MCC-01: three compartment doors, each with a rotary isolator (red handle on a yellow plate) and a lamp
  const mx = (mcc.x0 + mcc.x1) / 2
  for (let i = 0; i < 3; i++) {
    const top = doorTop - i * 0.62
    cabDoor(bbox, box, mcc.x0, mcc.x1, top - 0.6, top, 1)
    const cy = top - 0.3
    box('signYellow', [0.12, 0.12, 0.004], [mx - 0.2, cy, z + 0.002])
    put('red', g.cylinder(0.035, 0.03, cabV8([mx - 0.2, cy, z + 0.018]), { axis: 'z', segments: 20 }))
    box('red', [0.022, 0.1, 0.03], [mx - 0.2, cy + 0.03, z + 0.035])
    cabBezel(g, put, 'stainless', [mx + 0.22, cy + 0.1, z + 0.006], 0.017)
    box('white', [0.52, 0.034, 0.003], [mx - 0.02, cy + 0.2, z + 0.001])
  }
  box('signYellow', [0.16, 0.035, 0.003], [mx + 0.18, 0.3, z + 0.003])
  // the white legend plates under the lamps and buttons
  for (const dx of [-0.12, 0, 0.12]) box('white', [0.095, 0.028, 0.003], [rx + dx, 1.575, z + 0.001])
  for (const dx of [-0.1, 0, 0.1]) box('white', [0.095, 0.028, 0.003], [vx + dx, 1.155, z + 0.001])
  box('white', [0.17, 0.028, 0.003], [rx, 1.27, z + 0.001])
  for (const dx of [-0.09, 0.09]) box('white', [0.11, 0.028, 0.003], [rx + dx, 1.07, z + 0.001])
}

/**
 * A remote I/O box on its rack post: an IP66 steel enclosure with a hinged door, a quarter-turn lock, lamp bezels,
 * cable glands underneath, a conduit up to the instrument ladder and its nameplate's white plate on a bracket.
 * In: the builder, the bucket helpers, the post's x. Out: nothing. Example: cabRio(g, put, box, bbox, -1.8).
 */
function cabRio(g, put, box, bbox, x) {
  const { w, h, d, y } = CAB_RIO
  const zc = CAB_RIO_BACK_Z + d / 2
  const fz = CAB_RIO_FRONT_Z
  // the mounting channels clamped to the post
  for (const dy of [-0.2, 0.2]) box('galv', [0.5, 0.04, 0.06], [x, y + dy, CAB_RIO_BACK_Z - 0.03])
  bbox('panelGrey', [w, h, d - 0.02], [x, y, zc - 0.01], 0.01)
  bbox('panelGrey', [w - 0.02, h - 0.02, 0.02], [x, y, fz - 0.01], 0.006)
  // the door's hinges on the left and its quarter-turn lock on the right
  for (const dy of [-0.2, 0.2]) box('black', [0.02, 0.06, 0.02], [x - w / 2 - 0.005, y + dy, fz - 0.01])
  put('black', g.cylinder(0.015, 0.02, cabV8([x + w / 2 - 0.06, y, fz + 0.01]), { axis: 'z', segments: 14 }))
  const ly = y + h / 2 - 0.09
  for (const dx of [-0.1, 0, 0.1]) {
    cabBezel(g, put, 'stainless', [x + dx, ly, fz + 0.006], 0.017)
    box('white', [0.095, 0.028, 0.003], [x + dx, ly - 0.045, fz + 0.0015])
  }
  box('white', [0.36, 0.03, 0.003], [x, y - 0.12, fz + 0.0015])
  // cable glands on the gland plate underneath
  for (let i = 0; i < 6; i++) put('black', g.cylinder(0.012, 0.04, cabV8([x - 0.2 + i * 0.08, y - h / 2 - 0.02, zc]), { segments: 10 }))
  // the conduit from the top up into the instrument ladder
  const top = y + h / 2
  put('galv', g.cylinder(0.02, CAB_INSTR_TRAY_Y - top, cabV8([x - 0.15, (CAB_INSTR_TRAY_Y + top) / 2, -4.25]), { segments: 12 }))
  // the nameplate's white plate, on a bracket under the box
  box('galv', [0.03, 0.1, 0.02], [x, y - h / 2 - 0.04, CAB_RIO_FRONT_Z - 0.075])
  box('white', [0.46, 0.08, 0.004], [x, y - h / 2 - 0.07, CAB_RIO_FRONT_Z - 0.062])
}

/**
 * The cabinets drawn: the line-up and both remote I/O boxes, in buckets by material.
 * In: the geometry builder. Out: MeshPart[]. Example: wtp.hall's geometry(g) joins these with environmentGeometry's.
 */
function cabinetsGeometry(g) {
  const B = {}
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(cabV8(s), cabV8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(cabV8(s), cabV8(c), b ?? 0.006))
  cabLineup(g, put, box, bbox)
  for (const r of Object.values(CAB_RIOS)) cabRio(g, put, box, bbox, r.x)
  return Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
}

const HALL_LAMPS = [...environmentRig().lamps, ...cabinetsRig().lamps]
const HALL_BAY_LAMPS = environmentRig().lamps

definePart({
  lamps: HALL_LAMPS,
  params: {
    lightsOn: { type: 'boolean', default: true, label: 'Hall lights on', group: 'Hall', desc: 'Lights the LED high-bays and MCC-01\'s SUPPLY lamp.' },
  },
  geometry(g) {
    return [...environmentGeometry(g), ...cabinetsGeometry(g)]
  },
  step(ctx) {
    const on = ctx.params.lightsOn === true
    for (const name of HALL_BAY_LAMPS) ctx.setEmissive(name, on)
    const lamps = cabinetLampStates((n) => ctx.readTag(n), on)
    for (const [name, lit] of Object.entries(lamps)) ctx.setEmissive(name, lit)
    const lines = cabinetHmiLines((n) => ctx.readNumber(n), (n) => ctx.readTag(n))
    for (const [name, text] of Object.entries(lines)) ctx.display(name, text)
  },
})
