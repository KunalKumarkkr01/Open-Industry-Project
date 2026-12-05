// WTP-B pipework: every process line between the equipment nozzles, drawn as a pipefitter would install it
// (docs/wtp/piping.md is the line list and the interface for the instruments).
//
// Each line has its DN size from the flows in docs/wtp/contract.md: DN50 for raw, filtered and treated water
// (125-200 l/min, about 1 m/s), DN80 for the backwash supply, return and waste (40 m/h over F-201's 0.64 m², about
// 425 l/min) and the overflows, and d20 (DN15) PVC-U for the hypochlorite. Flanges are EN 1092-1 PN16 weld-neck
// with their real outside diameters, raised faces, gaskets, studs and nuts. Elbows are long-radius (1.5 D) and
// butt-welded. The pumps have an eccentric reducer, flat side up, on the suction and a concentric increaser on
// the discharge. Supports (floor stands, dummy legs, wall and tank brackets, U-bolt clamps) carry every run, and
// each line is painted in its service colour with line-ID and flow-direction markers.
//
// This module reads nothing from wtpVisuals.js: wtpVisuals builds the layout object (`PIPE_LAYOUT`, the nozzles,
// valve positions and vessel dimensions) and passes it in. Bolts, nuts, flanges, gaskets, weld beads and U-bolts are
// instanced templates; the rest is merged per material.

// The part's modules are joined into one scope when it is built, so everything private lives inside this closure
// and only the names exported below are top-level.
const WTP_PIPING = (() => {
  const PI = Math.PI
  const r8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
  const v8 = (p) => p.map(r8)

  // ---- standards data ------------------------------------------------------------------------------------------------

  /**
   * Pipe and flange sizes, metres. Pipe OD from EN 10220 (d20 for the PVC-U line, ISO 1452); flanges EN 1092-1 PN16
   * type 11 weld-neck: outside diameter, bolt circle (PCD), bolt count and size, plate thickness, raised-face and hub
   * diameters, hub length. Elbows are long-radius, 1.5 D centre radius (EN 10253 type 3D on DN15 PVC is a socket
   * elbow, about 1.25 d). Example: PIPE_DN[80].flange is 0.2 (a DN80 PN16 flange is 200 mm across).
   */
  const PIPE_DN = {
    15: { od: 0.02, flange: 0.095, pcd: 0.065, bolts: 4, bolt: 0.012, plate: 0.016, rf: 0.045, hub: 0.032, hubLen: 0.035, elbowR: 0.025 },
    40: { od: 0.0483, flange: 0.15, pcd: 0.11, bolts: 4, bolt: 0.016, plate: 0.018, rf: 0.088, hub: 0.064, hubLen: 0.045, elbowR: 0.0572 },
    50: { od: 0.0603, flange: 0.165, pcd: 0.125, bolts: 4, bolt: 0.016, plate: 0.018, rf: 0.102, hub: 0.075, hubLen: 0.045, elbowR: 0.0762 },
    80: { od: 0.0889, flange: 0.2, pcd: 0.16, bolts: 8, bolt: 0.016, plate: 0.018, rf: 0.138, hub: 0.105, hubLen: 0.05, elbowR: 0.1143 },
    100: { od: 0.1143, flange: 0.22, pcd: 0.18, bolts: 8, bolt: 0.016, plate: 0.018, rf: 0.158, hub: 0.131, hubLen: 0.052, elbowR: 0.1524 },
  }
  const GASKET = 0.002
  const RF_H = 0.002
  // a flange's face, from the back of its plate to its raised face; the gasket plane is half a gasket further on
  const FLANGE_T = RF_H + 0.018
  /**
   * From a nozzle's end (the back of its flange) to the face of the item bolted on it: flange, raised face, gasket.
   * wtpVisuals uses it to stand HV-101 straight on T-101's outlet nozzle. Example: 0.022 m.
   */
  const NOZZLE_FACE = r8(FLANGE_T + GASKET)
  // concentric and eccentric reducer lengths (EN 10253-2): DN50 x 40, DN80 x 50, DN100 x 80
  const REDUCER_LEN = { '50x40': 0.076, '80x50': 0.09, '100x80': 0.102 }
  // M16 and M12 nut: across-corners radius and height
  const NUT = { 0.016: { r: 0.0139, h: 0.013 }, 0.012: { r: 0.0104, h: 0.01 } }
  // the slab's top: the floor every stand stands on
  const FLOOR_Y = 0.03
  // the vent and drain valves' nipple size (DN15)
  const SMALL_R = 0.0107

  /**
   * How far an eccentric reducer, flat side up, lifts the line's centre above the pump's nozzle centre.
   * In: the large and small DN. Out: metres. Example: eccentricRise(80, 50) is 0.0143, so P-101's suction line runs
   * 14.3 mm above the shaft and its top stays level into the pump.
   */
  function eccentricRise(large, small) {
    return r8((PIPE_DN[large].od - PIPE_DN[small].od) / 2)
  }

  // ---- materials -----------------------------------------------------------------------------------------------------

  // Line colours, linear r,g,b: raw water green (RAL 6010), drinking and filtered water blue (RAL 5012), backwash
  // waste brown (RAL 8001), drains and overflows grey (RAL 7037), hypochlorite yellow-orange PVC-U.
  const PAINT = {
    paintRaw: [0.13, 0.38, 0.1],
    paintDrink: [0.02, 0.2, 0.46],
    paintWaste: [0.26, 0.1, 0.03],
    paintDrain: [0.45, 0.46, 0.43],
  }
  const LABEL_INK = [0.03, 0.03, 0.05]

  /**
   * The package materials the pipework draws in: painted carbon steel per service (a worn-paint albedo, tinted, sampled
   * triplanar in world space so the wear is the same density on every pipe), satin PVC-U, zinc-plated bolting and the
   * gaskets. wtpVisuals adds them to PLANT_MATERIALS. Example: { id: 'paintRaw', ... } is the green raw-water paint.
   */
  const PIPING_MATERIALS = [
    ...Object.entries(PAINT).map(([id, color]) => ({ id, albedo: 'texPaintWear', triplanar: { space: 'world', scale: 1.2, boost: 1.1 }, color, metalness: 0.05, roughness: 0.52 })),
    { id: 'pvcHypo', color: [0.9, 0.42, 0.03], metalness: 0, roughness: 0.36 },
    { id: 'pvcGrey', color: [0.32, 0.34, 0.36], metalness: 0, roughness: 0.4 },
    { id: 'boltZinc', albedo: 'texStainless', triplanar: { space: 'object', scale: 20 }, color: [0.72, 0.72, 0.68], metalness: 0.85, roughness: 0.38 },
    { id: 'gasket', color: [0.03, 0.03, 0.03], metalness: 0, roughness: 0.85 },
  ]

  // ---- vectors -------------------------------------------------------------------------------------------------------

  // Vector helpers on [x, y, z] arrays: add(a, b), sub(a, b), mul(a, s), dot(a, b), cross(a, b), len(a), unit(a).
  // Example: unit([3, 0, 4]) is [0.6, 0, 0.8].
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const len = (a) => Math.hypot(a[0], a[1], a[2])
  const unit = (a) => mul(a, 1 / len(a))
  const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
  const UP = [0, 1, 0]

  /**
   * The quaternion of the rotation whose columns are the given orthonormal, right-handed axes.
   * In: where local X, Y and Z go. Out: [x, y, z, w]. Example: basisQuat([0,1,0], [-1,0,0], [0,0,1]) turns X to Y.
   */
  function basisQuat(ex, ey, ez) {
    const [m00, m10, m20] = ex
    const [m01, m11, m21] = ey
    const [m02, m12, m22] = ez
    const tr = m00 + m11 + m22
    let q
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2
      q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1 + m00 - m11 - m22) * 2
      q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
    } else if (m11 > m22) {
      const s = Math.sqrt(1 + m11 - m00 - m22) * 2
      q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]
    } else {
      const s = Math.sqrt(1 + m22 - m00 - m11) * 2
      q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]
    }
    return v8(q)
  }

  /**
   * The rotation that turns local +Y onto a unit vector, for laying a Y-axis template (flange, stud, weld bead) along
   * a pipe. In: the unit vector `a`. Out: a quaternion [x, y, z, w]. Example: yTo([1, 0, 0]) lays a flange along X.
   */
  function yTo(a) {
    const ref = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const ez = unit(cross(ref, a))
    return basisQuat(cross(a, ez), a, ez)
  }

  /**
   * Two unit vectors square to a pipe axis and to each other, for laying bolts round a flange.
   * In: the unit axis `a`. Out: [u, v]; u is vertical on a horizontal pipe. Example: across([1, 0, 0]) is [Y, Z].
   */
  function across(a) {
    const u = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    return [u, cross(a, u)]
  }

  /**
   * A round section for g.sweep or g.loft. In: the radius, the facet count, how far up its centre sits (an eccentric
   * reducer's small end). Out: [up, width] pairs, counter-clockwise. Example: circle(0.03015) is a DN50 pipe's section.
   */
  function circle(r, n = 24, up0 = 0) {
    const out = []
    for (let i = 0; i < n; i++) out.push([r8(up0 + r * Math.cos((2 * PI * i) / n)), r8(r * Math.sin((2 * PI * i) / n))])
    return out
  }

  /**
   * The axis a straight, axis-aligned leg runs along. In: the leg's direction vector. Out: 'x', 'y' or 'z'.
   * Example: axisOf([0, -0.4, 0]) is 'y', for g.cylinder's `axis` option.
   */
  function axisOf(d) {
    const a = [Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])]
    return a[0] > a[1] && a[0] > a[2] ? 'x' : a[1] > a[2] ? 'y' : 'z'
  }

  // ---- the plan: runs, joints, supports, fittings ---------------------------------------------------------------------

  /**
   * Split an orthogonal polyline into straight legs and long-radius elbows.
   * In: the corner points, the elbow centre radius, tighter radii by corner index. Out: { straights: [[a, b]], arcs: [{ o, u, v, d, at }] }: each arc
   * turns from leg direction -u to v about centre o with radius d, at corner `at`. An end leg may be used up to its
   * full length (a flange can sit straight on an elbow), an inner leg shares its length with the next elbow.
   * Example: legs([[0,0,0],[1,0,0],[1,1,0]], 0.076) gives two straights and one elbow.
   */
  function legs(pts, R, bendR = {}) {
    const straights = []
    const arcs = []
    let from = pts[0]
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i]
      const a = sub(pts[i - 1], p)
      const b = sub(pts[i + 1], p)
      const la = len(a)
      const lb = len(b)
      const d = Math.min(bendR[i] ?? R, i === 1 ? la : la / 2, i === pts.length - 2 ? lb : lb / 2)
      const u = unit(a)
      const v = unit(b)
      straights.push([from, add(p, mul(u, d))])
      arcs.push({ o: add(p, add(mul(u, d), mul(v, d))), u, v, d, at: p })
      from = add(p, mul(v, d))
    }
    straights.push([from, pts[pts.length - 1]])
    return { straights, arcs }
  }

  /**
   * Points along an elbow's centreline, for sweeping the elbow. In: an arc from legs(), the point count less one.
   * Out: [x, y, z] points from the incoming leg's tangent point to the outgoing one's. Example: arcPoints(arcs[0]).
   */
  function arcPoints(arc, seg = 10) {
    const out = []
    for (let s = 0; s <= seg; s++) {
      const t = (s / seg) * (PI / 2)
      out.push(v8(sub(sub(arc.o, mul(arc.v, arc.d * Math.cos(t))), mul(arc.u, arc.d * Math.sin(t)))))
    }
    return out
  }

  /** The point a fraction of the way along a segment. In: its ends a, b and t (0..1). Out: [x, y, z]. Example: along(a, b, 0.5) is the middle. */
  const along = (a, b, t) => add(a, mul(sub(b, a), t))

  /**
   * One end of a flanged joint: whether this code draws it, its size and paint, and how far its back face stands
   * from the gasket plane (for the bolts). In: the DN, the paint, options { draw, D (outside diameter, when it must
   * match a bought-in item's flange), back (an outside item's flange thickness), slip }. Out: a side record.
   * Example: side(50, 'paintRaw', { draw: false, back: 0.02 }) is a gate valve's own flange.
   */
  function side(dn, mat, o = {}) {
    // o.slip: a slip-on flange (no hub), where an elbow follows the flange too closely for a weld neck
    const draw = o.draw ?? true
    return { draw, dn, mat, D: o.D ?? PIPE_DN[dn].flange, slip: o.slip === true, back: draw ? GASKET / 2 + FLANGE_T : GASKET / 2 + (o.back ?? FLANGE_T) }
  }

  /**
   * A flanged joint: two flanges with a gasket between, bolted. In: the gasket plane's centre, the unit axis (from
   * side A to side B), the two sides, and optional { pcd, bolts, bolt } when the flanges are not the standard ones.
   * Out: the joint record the drawing turns into flanges, gasket, studs and nuts.
   * Example: joint(face, [1,0,0], side(50, 'paintRaw'), side(50, 'paintRaw')) is a spool break on a DN50 line.
   */
  function joint(c, a, A, B, o = {}) {
    const spec = PIPE_DN[A.draw ? A.dn : B.dn]
    const D = Math.min(A.D, B.D)
    const pcd = o.pcd ?? (D === spec.flange ? spec.pcd : r8(D - 0.04))
    const bolt = o.bolt ?? spec.bolt
    return { c: v8(c), a, A, B, pcd, bolts: o.bolts ?? spec.bolts, bolt, gasketR: r8((pcd - bolt) / 2 - 0.002) }
  }

  /**
   * The whole pipework as data: the runs (centreline, size, paint, the stretches left open for inline items), the
   * flanged joints, reducers, supports, vent and drain valves, floor sleeves and line markers.
   * In: the layout from wtpVisuals (PIPE_LAYOUT). Out: { runs, joints, reducers, stands, legsUnder, brackets,
   * smallValves, sleeves, markers, pvc }. Pure data; pipingGeometry draws it and the tests check it.
   * Example: pipingPlan(PIPE_LAYOUT).runs.find((r) => r.id === '50-RW-103') is the P-101 discharge.
   */
  function pipingPlan(L) {
    const { N } = L
    const runs = []
    const joints = []
    const reducers = []
    const stands = []
    const legsUnder = []
    const brackets = []
    const smallValves = []
    const sleeves = []
    const markers = []
    const tees = []
    const stubs = []
    const run = (id, service, dn, mat, pts, extra = {}) => {
      // extra: { bendR: { [corner index]: radius } for a tighter elbow, pvc, unions, ballValve }
      const r = { id, service, dn, mat, pts: pts.map(v8), gaps: [], ...extra }
      runs.push(r)
      return r
    }
    const valveSpec = (hv) => {
      const d = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1], '+y': [0, 1, 0] }[hv.dir]
      const length = L.gateLen * hv.size
      return { a: hv.at, b: add(hv.at, mul(d, length)), d }
    }
    // a hand valve on run `r`: the pipe stops at its faces, a flange of ours bolted to each of its flanges
    const handValve = (r, hv) => {
      const { a, b, d } = valveSpec(hv)
      r.gaps.push([a, b])
      const valve = side(r.dn, r.mat, { draw: false, back: 0.02 * hv.size, D: PIPE_DN[r.dn].flange })
      joints.push(joint(sub(a, mul(d, GASKET / 2)), d, side(r.dn, r.mat), valve))
      joints.push(joint(add(b, mul(d, GASKET / 2)), d, valve, side(r.dn, r.mat)))
    }
    // a wafer valve (XV): its two line flanges are the actuated valve's own drawing (docs/wtp/piping.md); ours are the
    // pipe up to their backs and the long studs through both
    const wafer = (r, c, axis) => {
      const d = AXIS[axis]
      r.gaps.push([sub(c, mul(d, 0.045)), add(c, mul(d, 0.045))])
      const xv = side(r.dn, r.mat, { draw: false, back: 0.045 - GASKET / 2 })
      joints.push(joint(c, d, xv, xv))
    }
    // FT-101's magmeter: its own flanges end at ±0.12, the pipe flanges bolt on outside
    const meter = (r, c, axis, half) => {
      const d = AXIS[axis]
      const fa = sub(c, mul(d, half))
      const fb = add(c, mul(d, half))
      r.gaps.push([fa, fb])
      const body = side(r.dn, r.mat, { draw: false, back: 0.02 })
      joints.push(joint(sub(fa, mul(d, GASKET / 2)), d, side(r.dn, r.mat), body))
      joints.push(joint(add(fb, mul(d, GASKET / 2)), d, body, side(r.dn, r.mat)))
    }
    // a spool break in a long straight run
    const spool = (r, c, axis) => joints.push(joint(c, AXIS[axis], side(r.dn, r.mat), side(r.dn, r.mat)))
    // a floor stand under a horizontal pipe, or a dummy leg under an elbow that turns up
    const stand = (r, c, axis) => stands.push({ c: v8(c), axis, dn: r.dn, mat: r.mat })
    const dummyLeg = (r, corner) => legsUnder.push({ c: v8(corner), dn: r.dn, mat: r.mat })
    // a bracket from a wall, a tank shell or a post: `w` the unit way to the wall, `dist` from the pipe's centre
    const bracket = (r, c, pipeAxis, w, dist) => brackets.push({ c: v8(c), pipeAxis, w: v8(w), dist: r8(dist), dn: r.dn })
    // a DN15 vent (up) or drain (down) valve on the pipe's top or bottom
    const smallValve = (r, c, dir) => smallValves.push({ c: v8(c), dir, od: PIPE_DN[r.dn].od })
    const marker = (r, c, n, size) => markers.push({ run: r.id, c: v8(c), n, size })

    // every vessel nozzle: the vessel's flange on the nozzle stub, a gasket and ours (or a valve bolted straight on)
    for (const nz of L.nozzles) {
      const d = mul(AXIS[nz.axis], nz.sign)
      const c = add(nz.p, mul(d, FLANGE_T + GASKET / 2))
      const B = nz.valve ? side(nz.dn, nz.mat, { draw: false, back: 0.02 * nz.valve, D: PIPE_DN[nz.dn].flange }) : side(nz.dn, nz.line, { slip: nz.slip })
      joints.push(joint(c, d, side(nz.dn, nz.mat), B))
    }

    // ---- raw water -----------------------------------------------------------------------------------------------
    const rawX = L.slab.x0 + 0.36
    const riseX = N.t101In[0] - 0.35
    const rw101 = run('50-RW-101', 'RAW WATER', 50, 'paintRaw', [[rawX, FLOOR_Y, 0], [rawX, 0.4, 0], [riseX, 0.4, 0], [riseX, N.t101In[1], 0], N.t101In])
    sleeves.push({ c: [rawX, FLOOR_Y, 0], dn: 50 })
    wafer(rw101, L.xv.XV101, 'x')
    dummyLeg(rw101, [riseX, 0.4, 0])
    bracket(rw101, [riseX, 1.35, 0], 'y', [1, 0, 0], L.t101.x - L.t101.ro - riseX)
    marker(rw101, [riseX, 0.86, 0], [0, 0, 1])

    const sy = N.t101Out[1]
    const rw102 = run('50-RW-102', 'RAW WATER', 50, 'paintRaw', [N.t101Out, [N.p101Suction[0], sy, 0]])
    handValve(rw102, L.hv.hv101)
    stand(rw102, [-3.38, sy, 0], 'x')

    const p101 = pumpEnds(L, 'P101', 80, 50, 40, 50, 'paintRaw')
    reducers.push(...p101.reducers)
    joints.push(...p101.joints)
    const rw103 = run('50-RW-103', 'RAW WATER', 50, 'paintRaw', [p101.riserFoot, [N.p101Discharge[0], 1.15, 0], [-1.75, 1.15, 0], [-1.75, N.f201In[1], 0], N.f201In])
    handValve(rw103, L.hv.hv102)
    meter(rw103, L.ft101, 'x', 0.12)
    stand(rw103, [-2.35, 1.15, 0], 'x')
    dummyLeg(rw103, [-1.75, 1.15, 0])
    marker(rw103, [-2.56, 1.15, 0], [0, 0, 1])
    marker(rw103, [-1.75, 1.55, 0], [0, 0, 1])

    // ---- filtered water ------------------------------------------------------------------------------------------
    const fy = N.f201Out[1]
    const riserX = L.t301RiserX
    const fw201 = run('50-FW-201', 'FILTERED WATER', 50, 'paintDrink', [N.f201Out, [riserX, fy, 0], [riserX, N.t301In[1], 0], N.t301In])
    wafer(fw201, L.xv.XV201, 'x')
    stand(fw201, [0.6, fy, 0], 'x')
    smallValve(fw201, [0.71, fy, 0], -1)
    dummyLeg(fw201, [riserX, fy, 0])
    spool(fw201, [riserX, 2.4, 0], 'y')
    const wallX = L.t301.x - Math.sqrt(L.t301.ro ** 2 - L.t301.z ** 2)
    for (const y of [1.7, 3.2]) bracket(fw201, [riserX, y, 0], 'y', [1, 0, 0], wallX - riserX)
    marker(fw201, [0.27, fy, 0], [0, 0, 1], [0.26, 0.036])
    marker(fw201, [riserX, 2.85, 0], [0, 0, 1])

    // filter to waste: a branch tee on the filtered line, through XV-202, down into the tundish with an air break
    const ww202 = run('50-WW-202', 'TO WASTE', 50, 'paintDrain', [[L.xv202X, fy, 0], [L.xv202X, fy, 0.82], [L.xv202X, 0.45, 0.82]])
    tees.push({ c: [L.xv202X, fy, 0], main: 'x', branch: [0, 0, 1], dn: 50, mat: 'paintDrink', branchMat: 'paintDrain' })
    wafer(ww202, L.xv.XV202, 'z')
    stand(ww202, [L.xv202X, fy, 0.2], 'z')
    marker(ww202, [L.xv202X, fy, 0.6], [1, 0, 0], [0.2, 0.036])

    // ---- backwash ------------------------------------------------------------------------------------------------
    const bwZ = L.bwZ
    const p202 = pumpEnds(L, 'P202', 100, 80, 50, 80, 'paintDrink')
    reducers.push(...p202.reducers)
    joints.push(...p202.joints)
    const bwy = N.t301BwOut[1]
    // the clear-well's nozzle stands only 0.15 m behind the line: a slip-on flange and a 0.095 m elbow fit there
    const bw301 = run('80-BW-301', 'BACKWASH WATER', 80, 'paintDrink', [N.t301BwOut, [N.t301BwOut[0], bwy, bwZ], [N.p202Suction[0], bwy, bwZ]], { bendR: { 1: 0.095 } })
    handValve(bw301, L.hv.hv203)
    for (const x of [1.8, 3.05]) stand(bw301, [x, bwy, bwZ], 'x')
    smallValve(bw301, [2.05, bwy, bwZ], -1)
    spool(bw301, [2.3, bwy, bwZ], 'x')
    marker(bw301, [2.7, bwy, bwZ], [0, 0, 1])

    const bwTop = 1.4
    const bwIn = N.f201BwIn
    const bw302 = run('80-BW-302', 'BACKWASH WATER', 80, 'paintDrink', [p202.riserFoot, [p202.riserFoot[0], bwTop, bwZ], [bwIn[0], bwTop, bwZ], [bwIn[0], bwIn[1], bwZ], bwIn])
    handValve(bw302, L.hv.hv202)
    spool(bw302, [-0.6, bwTop, bwZ], 'x')
    smallValve(bw302, [-1.0, bwTop, bwZ], 1)
    smallValve(bw302, [bwIn[0], bwIn[1], 1.05], -1)
    dummyLeg(bw302, [bwIn[0], bwIn[1], bwZ])
    marker(bw302, [0.3, bwTop, bwZ], [0, 0, 1])

    // backwash waste: off the filter's top nozzle, across and down into the tundish beside the filter-to-waste drop
    const bo = N.f201BwOut
    const wz = 0.98
    const bww = run('80-BWW-303', 'BACKWASH WASTE', 80, 'paintWaste', [bo, [bo[0], bo[1], wz], [L.xv202X, bo[1], wz], [L.xv202X, 0.5, wz]])
    marker(bww, [-0.62, bo[1], wz], [0, 0, 1])
    // one post carries both: the supply sits on its head, an arm clamps the waste drop
    stand(bw302, [L.xv202X, bwTop, bwZ], 'x')
    brackets.push({ c: [L.xv202X, 1.0, wz], pipeAxis: 'y', w: [0, 0, 1], dist: r8(bwZ - wz - 0.03), dn: 80, post: true })

    // ---- treated water out ---------------------------------------------------------------------------------------
    const outX = L.slab.x1 - 0.25
    const dw401 = run('50-DW-401', 'DRINKING WATER', 50, 'paintDrink', [N.t301Demand, [outX, N.t301Demand[1], 0], [outX, FLOOR_Y, 0]])
    handValve(dw401, L.hv.hv301)
    stand(dw401, [6.55, N.t301Demand[1], 0], 'x')
    sleeves.push({ c: [outX, FLOOR_Y, 0], dn: 50 })
    marker(dw401, [6.95, N.t301Demand[1], 0], [0, 0, 1])

    // ---- overflows -----------------------------------------------------------------------------------------------
    const t1 = L.t101
    const ov1 = [t1.x, t1.top - 0.12, -t1.ro]
    const gz1 = -t1.r - 0.35
    stubs.push({ p: ov1, d: [0, 0, -1], dn: 80, mat: 'stainless' })
    joints.push(joint(add(ov1, [0, 0, -(FLANGE_T + GASKET / 2)]), [0, 0, -1], side(80, 'stainless'), side(80, 'paintDrain')))
    const of102 = run('80-OF-102', 'OVERFLOW', 80, 'paintDrain', [ov1, [t1.x, ov1[1], gz1], [t1.x, 0.25, gz1]])
    bracket(of102, [t1.x, 1.2, gz1], 'y', [0, 0, 1], -t1.ro - gz1)
    marker(of102, [t1.x, 1.65, gz1], [0, 0, -1])

    const t3 = L.t301
    const ox = t3.x + t3.r * 0.6
    const oz = t3.z - Math.sqrt(t3.ro ** 2 - (ox - t3.x) ** 2)
    const gz3 = t3.z - t3.ro * 0.8 - 0.35
    const ov3 = [ox, t3.top - 0.15, oz]
    stubs.push({ p: ov3, d: [0, 0, -1], dn: 80, mat: 'paintDrain' })
    joints.push(joint(add(ov3, [0, 0, -(FLANGE_T + GASKET / 2)]), [0, 0, -1], side(80, 'paintDrain'), side(80, 'paintDrain')))
    const of302 = run('80-OF-302', 'OVERFLOW', 80, 'paintDrain', [ov3, [ox, ov3[1], gz3], [ox, 0.25, gz3]])
    const toCentre = [t3.x - ox, 0, t3.z - gz3]
    for (const y of [1.3, 2.55, 3.7]) bracket(of302, [ox, y, gz3], 'y', unit(toCentre), len(toCentre) - t3.ro)
    marker(of302, [ox, 1.9, gz3], [0, 0, -1])

    // ---- hypochlorite (PVC-U d20, socket elbows and unions) --------------------------------------------------------
    const D = L.dosing
    const lanceTop = D.t302Top + 0.15
    const hy501 = run('15-HY-501', 'SODIUM HYPOCHLORITE', 15, 'pvcHypo', [
      [D.lanceX, D.t302Base + 0.05, D.skidZ], [D.lanceX, lanceTop, D.skidZ], [D.head[0] - 0.08, lanceTop, D.skidZ],
      [D.head[0] - 0.08, lanceTop, D.head[2]], [D.head[0] - 0.08, D.head[1] - 0.06, D.head[2]], [D.head[0], D.head[1] - 0.06, D.head[2]],
    ], { pvc: true, unions: [[D.head[0] - 0.08, D.head[1] + 0.1, D.head[2]]] })
    marker(hy501, [(D.lanceX + D.head[0] - 0.08) / 2, lanceTop, D.skidZ], [0, 0, 1], [0.2, 0.024])

    const out = [D.head[0], D.head[1] + 0.1, D.head[2]]
    const hyY = 2.2
    const roofY = t3.roof
    // up off the dosing head, forward clear of the pump's stand and of the suction line, then up beside the pump
    const hz = r8(D.head[2] + 0.145)
    const upX = out[0]
    // up the clear-well's shell, clear of its roof slab's edge
    const wallHalf = Math.sqrt(t3.ro ** 2 - (hz - t3.z) ** 2)
    const roofHalf = Math.sqrt((t3.ro + 0.06) ** 2 - (hz - t3.z) ** 2)
    const riseHX = r8(t3.x + roofHalf + 0.1)
    const quillX = r8(t3.x + wallHalf - 0.35)
    const hy502 = run('15-HY-502', 'SODIUM HYPOCHLORITE', 15, 'pvcHypo', [
      out, [upX, 0.75, out[2]], [upX, 0.75, hz], [upX, hyY, hz], [riseHX, hyY, hz], [riseHX, roofY + 0.14, hz], [quillX, roofY + 0.14, hz], [quillX, roofY + 0.055, hz],
    ], { pvc: true, unions: [[out[0], 0.66, out[2]], [quillX, roofY + 0.075, hz]], ballValve: [upX, 1.0, hz] })
    // the strut post on the skid the dosing line is clipped to (in front of it, clear of the pump's stand), and the
    // tray it crosses the gap to T-301 on
    const post = { x: upX, z: r8(hz + 0.035), y0: D.bundFloor, y1: hyY + 0.03 }
    for (const y of [1.35, 1.8]) brackets.push({ c: [upX, y, hz], pipeAxis: 'y', w: [0, 0, 1], dist: 0.035, dn: 15, clip: true })
    const toWall = [t3.x - riseHX, 0, t3.z - hz]
    for (const y of [2.75, 3.4, 4.05]) bracket(hy502, [riseHX, y, hz], 'y', unit(toWall), len(toWall) - t3.ro)
    marker(hy502, [(upX + riseHX) / 2, hyY, hz], [0, 0, 1], [0.24, 0.024])
    marker(hy502, [riseHX, 3.1, hz], [0, 0, 1], [0.24, 0.024])

    return {
      runs, joints, reducers, stands, legsUnder, brackets, smallValves, sleeves, markers, tees, stubs,
      hypo: { post, tray: { x0: riseHX, x1: upX, y: hyY, z: hz }, roofStand: [r8((quillX + riseHX) / 2), roofY, hz], quill: [quillX, roofY, hz] },
      tundish: L.tundish,
    }
  }

  /**
   * A centrifugal pump's pipe connections: the suction flange matched to the pump's own, an eccentric reducer (flat
   * side up) to the line, the discharge flange and a concentric increaser. In: the layout, the pump's name, the
   * suction's large and small DN, the discharge's small and large DN, the paint. Out: { joints, reducers, riserFoot }:
   * riserFoot is where the discharge line's straight pipe starts, at the top of the increaser.
   * Example: pumpEnds(L, 'P202', 100, 80, 50, 80, 'paintDrink') for the backwash pump, 1.1 times P-101.
   */
  function pumpEnds(L, name, sucL, sucS, disS, disL, mat) {
    const { k, yaw, at } = L.pumps[name]
    const M = L.pumpModel
    const place = (p) => {
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      return v8([at[0] + c * p[0] * k + s * p[2] * k, at[1] + p[1] * k, at[2] - s * p[0] * k + c * p[2] * k])
    }
    const out = v8([-Math.cos(yaw), 0, Math.sin(yaw)])
    const joints = []
    const reducers = []
    // suction: the pump's flange face, ours matched to it, then the reducer to the line
    const sFace = place([M.suctionX, L.shaft, 0])
    const pumpSide = side(sucL, mat, { draw: false, back: 0.02 * k, D: 2 * M.suctionR * k })
    joints.push(joint(add(sFace, mul(out, GASKET / 2)), out, pumpSide, side(sucL, mat, { D: r8(2 * M.suctionR * k) })))
    const large = add(sFace, mul(out, GASKET + FLANGE_T))
    const small = place([M.suctionX - 0.02 - L.reducerLen, L.shaft, 0])
    reducers.push({ from: v8(small), to: v8(large), rs: PIPE_DN[sucS].od / 2, rl: PIPE_DN[sucL].od / 2, eccentric: eccentricRise(sucL, sucS), mat })
    // discharge: the pump's flange top, ours, the increaser up to the line size
    const dFace = place([M.dischargeX, L.pumpPlinth + M.dischargeTop, 0])
    const up = [0, 1, 0]
    joints.push(joint(add(dFace, [0, GASKET / 2, 0]), up, side(disS, mat, { draw: false, back: 0.02 * k, D: 2 * M.dischargeR * k }), side(disS, mat, { D: r8(2 * M.dischargeR * k) })))
    const foot = add(dFace, [0, GASKET + FLANGE_T, 0])
    const incLen = REDUCER_LEN[`${disL}x${disS}`]
    const top = add(foot, [0, incLen, 0])
    reducers.push({ from: v8(foot), to: v8(top), rs: PIPE_DN[disS].od / 2, rl: PIPE_DN[disL].od / 2, eccentric: 0, mat })
    return { joints, reducers, riserFoot: v8(top) }
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------

  /**
   * Draw the pipework. Pipes, elbows, reducers, supports and fittings go into the plant's material buckets through
   * `put`; flanges, gaskets, studs, nuts, weld beads and U-bolts come back as instanced MeshParts.
   * In: the geometry builder, the bucket helper put(material, desc), the layout. Out: MeshPart[] (the instanced banks).
   * Example: plantGeometry calls `parts.push(...pipingGeometry(g, put, PIPE_LAYOUT))`.
   */
  function pipingGeometry(g, put, L) {
    const plan = pipingPlan(L)
    const banks = new Map()
    // an instanced template: one bank per template and material
    const inst = (key, mat, make, position, quaternion, scale) => {
      const id = `${key}|${mat}`
      if (!banks.has(id)) banks.set(id, { desc: make(), material: mat, instances: [] })
      banks.get(id).instances.push({ position: v8(position), ...(quaternion ? { quaternion } : {}), ...(scale ? { scale: v8(scale) } : {}) })
    }
    const box = (mat, s, c) => put(mat, g.box(v8(s), v8(c)))
    const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, v8(c), { axis: axis ?? 'y', segments: seg ?? 20 }))

    for (const r of plan.runs) drawRun(g, put, inst, r)
    for (const t of plan.tees) drawTee(g, inst, t)
    for (const j of plan.joints) drawJoint(g, inst, j)
    for (const rd of plan.reducers) drawReducer(g, put, rd)
    for (const s of plan.stubs) cyl(s.mat, PIPE_DN[s.dn].od / 2 + 0.002, 0.08, sub(s.p, mul(s.d, 0.04)), axisOf(s.d), 28)
    for (const s of plan.stands) floorStand(g, put, inst, s)
    for (const s of plan.legsUnder) dummyLegAt(put, g, s)
    for (const b of plan.brackets) wallBracket(g, put, inst, b)
    for (const v of plan.smallValves) smallValve(g, put, v)
    for (const s of plan.sleeves) {
      cyl('galv', PIPE_DN[s.dn].od / 2 + 0.014, 0.06, [s.c[0], FLOOR_Y + 0.03, s.c[2]], 'y', 24)
      box('galv', [0.22, 0.008, 0.22], [s.c[0], FLOOR_Y + 0.004, s.c[2]])
    }
    for (const m of plan.markers) {
      const r = plan.runs.find((q) => q.id === m.run)
      const spec = PIPE_DN[r.dn]
      const size = m.size ?? markerSize(r.dn)
      const axis = axisOf(flowAt(r, m.c))
      // the marker's white backing band round the pipe, the label plate on its front
      cyl('white', spec.od / 2 + 0.0015, size[0] + 0.03, m.c, axis, 24)
    }
    hypoSupports(g, put, box, plan.hypo)
    tundish(g, put, plan.tundish)
    return [...banks.values()]
  }

  /**
   * A line marker plate's size by line size: the text a little over half the pipe's diameter high.
   * In: the DN. Out: [width, height] in metres. Example: markerSize(80) is [0.42, 0.05].
   */
  function markerSize(dn) {
    return dn >= 80 ? [0.42, 0.05] : [0.36, 0.036]
  }


  /**
   * One run: its straight lengths (less the stretches inline items fill), long-radius or socket elbows, and a weld bead
   * at each butt weld (or a socket on the PVC), plus the PVC unions and ball valve. In: builder, bucket helper,
   * instancer, the run. Out: nothing; adds to the buckets and instances. Example: drawRun(g, put, inst, rw101).
   */
  function drawRun(g, put, inst, r) {
    const spec = PIPE_DN[r.dn]
    const R = spec.od / 2
    const seg = r.pvc ? 16 : 24
    const { straights, arcs } = legs(r.pts, spec.elbowR, r.bendR)
    for (const [a, b] of straights) {
      for (const [p, q] of openStretches(a, b, r.gaps)) {
        const l = len(sub(q, p))
        if (l < 1e-4) continue
        put(r.mat, g.cylinder(R, r8(l), v8(along(p, q, 0.5)), { axis: axisOf(sub(q, p)), segments: seg }))
      }
    }
    const ring = r.pvc
      ? { key: 'socket15', make: () => g.cylinder(R + 0.0035, 0.024, [0, 0, 0], { segments: 16 }), off: 0.008 }
      : { key: `weld${r.dn}`, make: () => g.cylinder(R + 0.0016, 0.007, [0, 0, 0], { segments: 24 }), off: 0 }
    for (const arc of arcs) {
      put(r.mat, g.sweep(circle(R, seg), arcPoints(arc), { caps: true, frame: 'transport' }))
      for (const [p, d] of [[add(arc.at, mul(arc.u, arc.d)), arc.u], [add(arc.at, mul(arc.v, arc.d)), arc.v]]) {
        inst(ring.key, r.mat, ring.make, add(p, mul(d, ring.off)), yTo(d))
      }
    }
    for (const u of r.unions ?? []) {
      const d = AXIS[axisOf(sub(r.pts[1], r.pts[0]))]
      inst('union15', r.mat, () => g.merge(g.cylinder(R + 0.009, 0.022, [0, 0, 0], { segments: 8 }), g.cylinder(R + 0.006, 0.036, [0, 0, 0], { segments: 16 })), u, yTo(legThrough(r, u) ?? d))
    }
    if (r.ballValve) pvcBallValve(g, put, r.ballValve, legThrough(r, r.ballValve))
  }


  /**
   * The parts of a straight leg the pipe is drawn on: the leg less every gap (an inline item's span) lying on it.
   * In: the leg's ends, the run's gaps as [from, to] point pairs. Out: [[from, to]] stretches.
   * Example: the discharge's horizontal leg less FT-101's 240 mm gap is two stretches.
   */
  function openStretches(a, b, gaps) {
    const d = sub(b, a)
    const L2 = dot(d, d)
    const cuts = []
    for (const [p, q] of gaps) {
      const tp = dot(sub(p, a), d) / L2
      const tq = dot(sub(q, a), d) / L2
      const onLine = len(sub(along(a, b, tp), p)) < 1e-6 && len(sub(along(a, b, tq), q)) < 1e-6
      if (!onLine) continue
      const lo = Math.max(0, Math.min(tp, tq))
      const hi = Math.min(1, Math.max(tp, tq))
      if (hi > lo) cuts.push([lo, hi])
    }
    cuts.sort((x, y) => x[0] - y[0])
    const out = []
    let t = 0
    for (const [lo, hi] of cuts) {
      if (lo > t) out.push([along(a, b, t), along(a, b, lo)])
      t = Math.max(t, hi)
    }
    if (t < 1) out.push([along(a, b, t), b])
    return out
  }

  /**
   * An equal tee's three butt welds (the branch run itself starts on the main's centreline).
   * In: the builder, the instancer, { c (centre), main (axis letter), branch (unit vector), dn, mat, branchMat }.
   * Out: nothing; adds weld-bead instances. Example: the filter-to-waste branch off the filtered-water line.
   */
  function drawTee(g, inst, t) {
    const spec = PIPE_DN[t.dn]
    const C = 0.064 // DN50 equal tee, centre to end (EN 10253)
    const m = AXIS[t.main]
    for (const s of [-1, 1]) inst(`weld${t.dn}`, t.mat, () => g.cylinder(spec.od / 2 + 0.0016, 0.007, [0, 0, 0], { segments: 24 }), add(t.c, mul(m, s * C)), yTo(m))
    inst(`weld${t.dn}`, t.branchMat, () => g.cylinder(spec.od / 2 + 0.0016, 0.007, [0, 0, 0], { segments: 24 }), add(t.c, mul(t.branch, C)), yTo(t.branch))
  }

  /**
   * A weld-neck flange, as a unit template: raised face up at y = 0, the plate and the tapered hub below it.
   * In: the builder, the DN (hub and neck), the outside diameter, slip (a slip-on: a short fillet weld, no hub).
   * Out: a closed lathe. Example: flangeDesc(g, 50, 0.165, false) is a DN50 PN16 weld-neck flange.
   */
  function flangeDesc(g, dn, D, slip) {
    const s = PIPE_DN[dn]
    const y0 = -(FLANGE_T + (slip ? 0.006 : s.hubLen))
    return g.lathe([
      [0, y0], [s.od / 2 + (slip ? 0.004 : 0.0012), y0], [slip ? s.od / 2 + 0.006 : s.hub / 2, -FLANGE_T], [D / 2 - 0.002, -FLANGE_T], [D / 2, -FLANGE_T + 0.002],
      [D / 2, -RF_H - 0.002], [D / 2 - 0.002, -RF_H], [s.rf / 2, -RF_H], [s.rf / 2, 0], [0, 0],
    ], { segments: 40 })
  }

  /**
   * Draw a flanged joint from joint(): our flange(s), the gasket, and the studs with a nut at each end, all instanced.
   * In: the builder, the instancer, the joint record. Out: nothing; adds instances.
   * Example: drawJoint(g, inst, plan.joints[0]) bolts T-101's outlet nozzle to HV-101.
   */
  function drawJoint(g, inst, j) {
    const { c, a, A, B } = j
    if (A.draw) inst(`flange${A.dn}-${A.D}-${A.slip}`, A.mat, () => flangeDesc(g, A.dn, A.D, A.slip), sub(c, mul(a, GASKET / 2)), yTo(a))
    if (B.draw) inst(`flange${B.dn}-${B.D}-${B.slip}`, B.mat, () => flangeDesc(g, B.dn, B.D, B.slip), add(c, mul(a, GASKET / 2)), yTo(mul(a, -1)))
    if (A.draw || B.draw) inst('gasket', 'gasket', () => g.cylinder(1, 1, [0, 0, 0], { segments: 32 }), c, yTo(a), [j.gasketR, GASKET, j.gasketR])
    const nut = NUT[j.bolt]
    const [u, v] = across(a)
    const reach = nut.h + 0.004
    const back = A.back
    const front = B.back
    const stud = back + front + 2 * reach
    const q = yTo(a)
    for (let k = 0; k < j.bolts; k++) {
      // bolt holes straddle the centrelines (EN 1092-1)
      const t = ((k + 0.5) * 2 * PI) / j.bolts
      const p = add(c, add(mul(u, (Math.cos(t) * j.pcd) / 2), mul(v, (Math.sin(t) * j.pcd) / 2)))
      inst('stud', 'boltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 8 }), add(p, mul(a, (front - back) / 2)), q, [j.bolt / 2, stud, j.bolt / 2])
      inst('nut', 'boltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 6 }), sub(p, mul(a, back + nut.h / 2)), q, [nut.r, nut.h, nut.r])
      inst('nut', 'boltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 6 }), add(p, mul(a, front + nut.h / 2)), q, [nut.r, nut.h, nut.r])
    }
  }

  /**
   * A reducer: concentric (a cone) or eccentric with its flat side up (the small end's centre lifted `eccentric`).
   * In: builder, bucket helper, { from (small end centre, on the large end's axis line for an eccentric one), to,
   * rs, rl, eccentric, mat }. Out: nothing; adds to the buckets. Example: P-101's DN80 x DN50 suction reducer.
   */
  function drawReducer(g, put, rd) {
    const d = sub(rd.to, rd.from)
    if (rd.eccentric > 0) {
      // the loft's level frame keeps section `up` vertical on a horizontal path
      put(rd.mat, g.loft([circle(rd.rs, 28, rd.eccentric), circle(rd.rl, 28)], [rd.from, rd.to], { caps: true }))
      return
    }
    const ax = axisOf(d)
    const lo = rd.from[1] < rd.to[1] ? rd.from : rd.to
    const hi = lo === rd.from ? rd.to : rd.from
    const rlo = lo === rd.from ? rd.rs : rd.rl
    const rhi = lo === rd.from ? rd.rl : rd.rs
    if (ax !== 'y') throw new Error('wtpPiping: concentric reducers are drawn on risers only')
    put(rd.mat, g.lathe([[0, lo[1]], [rlo, lo[1]], [rhi, hi[1]], [0, hi[1]]], { segments: 28, center: [lo[0], 0, lo[2]] }))
  }

  /**
   * A U-bolt clamp, as a template: the pipe along local Z, the support it bolts to below (-Y), the rod arched over the
   * pipe with a nut on each leg under the support. In: builder, DN. Out: a merged desc.
   * Example: uBoltDesc(g, 80) is the clamp every DN80 stand and bracket instances.
   */
  function uBoltDesc(g, dn) {
    const R = PIPE_DN[dn].od / 2
    const rod = dn >= 50 ? 0.005 : 0.003
    const ru = R + rod
    const foot = -(R + 0.016)
    const path = [[ru, foot, 0], [ru, 0, 0]]
    for (let i = 1; i < 12; i++) path.push([ru * Math.cos((PI * i) / 12), ru * Math.sin((PI * i) / 12), 0])
    path.push([-ru, 0, 0], [-ru, foot, 0])
    const nut = (x) => g.cylinder(rod * 1.9, rod * 1.6, [x, foot + 0.004, 0], { segments: 6 })
    return g.merge(g.sweep(circle(rod, 8), path.map(v8), { caps: true, frame: 'transport' }), nut(ru), nut(-ru))
  }

  /**
   * How to turn the U-bolt template for a pipe resting on a support. In: the pipe's axis letter, the unit way `w` from
   * the pipe to the support. Out: a quaternion. Example: clampQuat('x', [0, -1, 0]) for a floor stand under an X run.
   */
  function clampQuat(pipeAxis, w) {
    const ez = AXIS[pipeAxis]
    const ey = mul(w, -1)
    return basisQuat(cross(ey, ez), ey, ez)
  }

  /**
   * A floor stand under a horizontal pipe: base plate with anchors, a square-hollow-section post, a cross plate under
   * the pipe, and the U-bolt. In: builder, bucket helper, instancer, { c (pipe centre), axis, dn }.
   * Out: nothing; adds to the buckets and instances. Example: the stand under the discharge between PT-101 and FT-101.
   */
  function floorStand(g, put, inst, s) {
    const R = PIPE_DN[s.dn].od / 2
    const top = s.c[1] - R
    const [x, , z] = s.c
    const cross_ = s.axis === 'x' ? [0.08, 0.012, 2 * R + 0.1] : [2 * R + 0.1, 0.012, 0.08]
    put('galv', g.box(v8(cross_), v8([x, top - 0.006, z])))
    const post0 = FLOOR_Y + 0.012
    const post1 = top - 0.012
    put('galv', g.box([0.05, r8(post1 - post0), 0.05], v8([x, (post0 + post1) / 2, z])))
    put('galv', g.box([0.16, 0.012, 0.16], v8([x, FLOOR_Y + 0.006, z])))
    for (const dx of [-0.055, 0.055]) for (const dz of [-0.055, 0.055]) put('boltZinc', g.cylinder(0.006, 0.022, v8([x + dx, FLOOR_Y + 0.016, z + dz]), { segments: 6 }))
    inst(`ubolt${s.dn}`, 'galv', () => uBoltDesc(g, s.dn), s.c, clampQuat(s.axis, [0, -1, 0]))
  }

  /**
   * A dummy leg: a galvanised pipe stub under an elbow that turns up, down to an anchored base plate.
   * In: the bucket helper, the builder, { c (the elbow's corner), dn }. Out: nothing; adds to the buckets.
   * Example: the leg under the filtered-water riser's foot beside T-301.
   */
  function dummyLegAt(put, g, s) {
    const R = PIPE_DN[s.dn].od / 2
    const [x, y, z] = s.c
    const y0 = FLOOR_Y + 0.012
    const y1 = y - R * 0.4
    // galvanised, so it reads as a support and not as the line running on into the floor
    put('galv', g.cylinder(r8(R * 0.8), r8(y1 - y0), v8([x, (y0 + y1) / 2, z]), { segments: 20 }))
    put('galv', g.box([0.16, 0.012, 0.16], v8([x, FLOOR_Y + 0.006, z])))
    for (const dx of [-0.055, 0.055]) for (const dz of [-0.055, 0.055]) put('boltZinc', g.cylinder(0.006, 0.022, v8([x + dx, FLOOR_Y + 0.016, z + dz]), { segments: 6 }))
  }

  /**
   * A bracket from a wall, tank shell or post: a square arm from the wall plate to the pipe, and its U-bolt (or a
   * plastic pipe clip on the PVC). In: builder, bucket helper, instancer, { c, pipeAxis, w, dist, dn, clip, post }.
   * Out: nothing; adds to the buckets and instances. Example: the brackets holding the filtered riser to T-301.
   */
  function wallBracket(g, put, inst, b) {
    const R = PIPE_DN[b.dn].od / 2
    const arm0 = R + (b.dn >= 50 ? 0.016 : 0.006)
    const armLen = b.dist - arm0
    const yaw = Math.atan2(-b.w[2], b.w[0])
    const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
    const t = b.dn >= 50 ? 0.04 : 0.025
    if (armLen > 0.005) {
      const mid = add(b.c, mul(b.w, arm0 + armLen / 2))
      put('galv', g.transform(g.box([r8(armLen), t, t], [0, 0, 0]), { rotate: v8(q), translate: v8(mid) }))
    }
    if (!b.post) {
      const plate = add(b.c, mul(b.w, b.dist - 0.005))
      put('galv', g.transform(g.box([0.01, 0.12, 0.1], [0, 0, 0]), { rotate: v8(q), translate: v8(plate) }))
    }
    if (b.clip) {
      inst('clip15', 'pvcGrey', () => g.merge(g.cylinder(R + 0.004, 0.018, [0, 0, 0], { segments: 12 }), g.box([0.012, 0.018, 0.02], [0, 0, R + 0.008])), b.c, basisQuat(cross(UP, b.w), UP, b.w))
      return
    }
    inst(`ubolt${b.dn}`, 'galv', () => uBoltDesc(g, b.dn), b.c, clampQuat(b.pipeAxis, b.w))
  }

  /**
   * A DN15 vent (on the pipe's top) or drain (underneath): a nipple, a ball valve with its lever, and a plug.
   * In: builder, bucket helper, { c (pipe centre), dir (+1 up, -1 down), od }. Out: nothing; adds to the buckets.
   * Example: the drain under the backwash supply's low leg.
   */
  function smallValve(g, put, v) {
    const s = v.dir
    const at = (h) => v8([v.c[0], v.c[1] + s * (v.od / 2 + h), v.c[2]])
    put('stainless', g.cylinder(SMALL_R, 0.045, at(0.018), { segments: 14 }))
    put('stainless', g.cylinder(0.017, 0.05, at(0.062), { segments: 6 }))
    put('stainless', g.cylinder(0.02, 0.026, at(0.062), { segments: 18 }))
    put('red', g.box([0.012, 0.008, 0.11], at(0.062).map((c, k) => (k === 2 ? c + 0.055 : k === 1 ? c + s * 0.026 : c))))
    put('galv', g.cylinder(0.012, 0.014, at(0.095), { segments: 6 }))
  }

  /**
   * A PVC-U ball valve with its red handle. In: the builder, the bucket helper, its centre, the run's unit direction.
   * Out: nothing; adds to the buckets. Example: the isolating valve on the dosing line above P-302.
   */
  function pvcBallValve(g, put, p, d) {
    const ax = axisOf(d)
    put('pvcGrey', g.cylinder(0.024, 0.07, v8(p), { axis: ax, segments: 16 }))
    put('pvcGrey', g.cylinder(0.019, 0.1, v8(p), { axis: ax, segments: 8 }))
    put('red', g.box([0.012, 0.012, 0.075], v8([p[0], p[1], p[2] + 0.055])))
  }

  /**
   * The hypochlorite line's supports: the strut post on the skid, the galvanised angle tray it crosses the gap to
   * T-301 on, the roof stand, and the stainless injection quill. In: builder, bucket helper, box helper, the plan's hypo.
   * Out: nothing; adds to the buckets.
   */
  function hypoSupports(g, put, box, h) {
    const { post, tray, roofStand, quill } = h
    box('galv', [0.041, r8(post.y1 - post.y0), 0.041], [post.x, (post.y0 + post.y1) / 2, post.z + 0.0205])
    box('galv', [0.12, 0.008, 0.12], [post.x, post.y0 + 0.004, post.z + 0.0205])
    const x0 = Math.min(tray.x0, tray.x1) - 0.03
    const x1 = Math.max(tray.x0, tray.x1) + 0.03
    const ty = tray.y - 0.011
    box('galv', [r8(x1 - x0), 0.003, 0.04], [(x0 + x1) / 2, ty, tray.z])
    box('galv', [r8(x1 - x0), 0.03, 0.003], [(x0 + x1) / 2, ty + 0.015, tray.z - 0.02])
    // the roof stand: a block and a saddle
    const [rx, ry, rz] = roofStand
    box('concrete', [0.15, 0.1, 0.15], [rx, ry + 0.05, rz])
    box('galv', [0.05, 0.025, 0.06], [rx, ry + 0.1125, rz])
    // the injection quill: a stainless boss through the roof
    put('stainless', g.cylinder(0.03, 0.05, v8([quill[0], quill[1] + 0.025, quill[2]]), { segments: 16 }))
    put('stainless', g.cylinder(0.038, 0.012, v8([quill[0], quill[1] + 0.006, quill[2]]), { segments: 6 }))
  }

  /**
   * The drain tundish the two waste lines discharge into, on three legs over its floor drain, with an air break above.
   * In: the builder, the bucket helper, its foot [x, y, z]. Out: nothing; adds to the buckets.
   */
  function tundish(g, put, t) {
    const [tx, , tz] = t
    put('galv', g.lathe([[0, 0.04], [0.04, 0.04], [0.14, 0.3], [0, 0.3]], { segments: 24, center: [tx, 0, tz] }))
    put('grate', g.cylinder(0.13, 0.006, v8([tx, 0.302, tz]), { segments: 24 }))
    put('galv', g.cylinder(0.035, 0.04, [tx, 0.02, tz], { segments: 14 }))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      put('galv', g.box([0.02, 0.2, 0.02], v8([tx + 0.1 * Math.cos(a), 0.13, tz + 0.1 * Math.sin(a)])))
    }
  }

  // ---- labels --------------------------------------------------------------------------------------------------------

  /**
   * The line markers: a label plate on each marker's white band, reading along the pipe with the flow arrow, e.g.
   * "RAW WATER  50-RW-103  →". In: the layout. Out: rig label links (lblLine1, lblLine2, ...), facing the marker's
   * side. On a vertical pipe the text reads upward. Example: plantRig adds `...pipingLinks(PIPE_LAYOUT)`.
   */
  function pipingLinks(L) {
    const plan = pipingPlan(L)
    return plan.markers.map((m, i) => {
      const r = plan.runs.find((q) => q.id === m.run)
      const spec = PIPE_DN[r.dn]
      const size = m.size ?? markerSize(r.dn)
      const flow = flowAt(r, m.c)
      const n = m.n
      let t
      if (Math.abs(flow[1]) > 0.5) t = UP
      else {
        const right = cross(UP, n)
        t = dot(flow, right) >= 0 ? flow : mul(flow, -1)
      }
      const forward = dot(flow, t) > 0
      const text = forward ? `${r.service}  ${r.id}  →` : `←  ${r.service}  ${r.id}`
      const ey = cross(n, t)
      return {
        name: `lblLine${i + 1}`,
        shape: { kind: 'label', text, size, color: LABEL_INK },
        offset: v8(add(m.c, mul(n, spec.od / 2 + 0.0035))),
        quat: basisQuat(t, ey, n),
      }
    })
  }

  /**
   * The unit flow direction of the run's straight leg that holds point `p`, or null when `p` is on none.
   * In: a run from pipingPlan, a part-local point. Out: [x, y, z] or null.
   * Example: legThrough(rw103, [-2.56, 1.15, 0]) is [1, 0, 0], the discharge running toward F-201.
   */
  function legThrough(r, p) {
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i]
      const d = sub(r.pts[i + 1], a)
      const t = dot(sub(p, a), d) / dot(d, d)
      if (t >= 0 && t <= 1 && len(sub(along(a, r.pts[i + 1], t), p)) < 1e-6) return unit(d)
    }
    return null
  }

  /**
   * The flow direction at a line marker, which must sit on the run's straight pipe.
   * In: a run, the marker's centre. Out: the unit direction; throws if the marker is off the run (a layout error).
   * Example: flowAt(bw302, [0.3, 1.4, 1.35]) is [-1, 0, 0], so its label reads "← BACKWASH WATER ...".
   */
  function flowAt(r, c) {
    const d = legThrough(r, c)
    if (!d) throw new Error(`wtpPiping: marker at ${c} is not on run ${r.id}`)
    return d
  }

  return { PIPE_DN, NOZZLE_FACE, PIPING_MATERIALS, eccentricRise, pipingPlan, pipingGeometry, pipingLinks }
})()

export const PIPE_DN = WTP_PIPING.PIPE_DN
export const NOZZLE_FACE = WTP_PIPING.NOZZLE_FACE
export const PIPING_MATERIALS = WTP_PIPING.PIPING_MATERIALS
export const eccentricRise = WTP_PIPING.eccentricRise
export const pipingPlan = WTP_PIPING.pipingPlan
export const pipingGeometry = WTP_PIPING.pipingGeometry
export const pipingLinks = WTP_PIPING.pipingLinks
