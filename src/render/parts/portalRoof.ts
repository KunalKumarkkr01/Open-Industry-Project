// A building's portal roof (core/building/buildingRoof.ts), drawn from boxes and one sheeting slab: the steel the
// building draws as instanced boxes and the deck it textures with the truss roof's own Roof_01 sheeting. Pure
// layout, no materials, so its geometry is checked in node (portalRoof.test.ts).
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3, Vector4 } from 'three'
import {
  PORTAL_EAVE_BAND,
  PORTAL_EAVE_OVERHANG,
  PORTAL_PURLIN_DEPTH,
  PORTAL_PURLIN_WIDTH,
  PORTAL_RAFTER_DEPTH,
  PORTAL_RAFTER_FLANGE,
  PORTAL_RAFTER_FLANGE_THICKNESS,
  PORTAL_RAFTER_WEB,
  PORTAL_SHEET_THICKNESS,
  PORTAL_SLOPE,
  PORTAL_VERGE_OVERHANG,
  portalFrameXs,
  portalPurlinOffsets,
} from '../../core/building/buildingRoof'
import type { RoofParams } from '../../core/building/buildingRoof'
import { BUILDING_SECTION_SIZE, buildingEaveHeight } from '../../core/types'
import type { BuildingParams } from '../../core/types'
import type { CutPlane } from './buildingClip'

/** the sheeting's texture repeats once per 10 m, as on the truss roof's deck (Roof_A/B's Roof_01 uvs) */
const SHEET_METRES_PER_UV = BUILDING_SECTION_SIZE
/** the eave gutter's square section, hung under the sheeting's edge */
const GUTTER_SIZE = 0.15
/** the ridge cap's width down each slope and its thickness over the sheeting */
const RIDGE_CAP_WIDTH = 0.3
const RIDGE_CAP_THICKNESS = 0.02
/** the barge flashing over each verge: its thickness, and how far it runs down past the sheeting's underside */
const BARGE_THICKNESS = 0.03
const BARGE_DROP = 0.12

const COS = 1 / Math.sqrt(1 + PORTAL_SLOPE * PORTAL_SLOPE)
const SIN = PORTAL_SLOPE * COS

/** the params the drawn roof reads */
export type PortalRoofParams = RoofParams & Pick<BuildingParams, 'lengthSections'>

/** the portal roof's drawables: unit-box matrices for the steel and the trim, and the sheeting's geometry */
export interface PortalRoofLayout {
  /** the rafters, three boxes each (two flanges and the web) */
  rafters: Matrix4[]
  /** the purlins, one box each, end to end under the sheeting */
  purlins: Matrix4[]
  /** the gutters, the ridge cap and the barge flashings */
  trim: Matrix4[]
  /** both slopes' sheeting, its uvs in 10 m tiles with the ribs running down the slope */
  deck: BufferGeometry
}

/**
 * A point on one slope, in building-local metres. A slope's frame: `r` is the horizontal distance from the ridge
 * toward the eave on side `s` (+1 the +Z slope, -1 the -Z one), `h` the height perpendicular to the slope over the
 * rafters' underside. r may run past the eave (the overhang) or past the ridge (where the two slopes' members meet).
 * In: the eave, the half width, the side, x, r and h. Out: the point.
 * Example: slopePoint(7, 10, 1, 0, 10, 0) is (0, 7, 10), the rafters' underside at the +Z eave.
 */
function slopePoint(eave: number, halfW: number, s: 1 | -1, x: number, r: number, h: number): Vector3 {
  return new Vector3(x, eave + (halfW - r) * PORTAL_SLOPE + h * COS, s * (r + h * SIN))
}

/**
 * The matrix that draws the unit box as a member lying on one slope: spanning x from xa to xb, r from r0 to r1, and h
 * from h0 to h1 (slopePoint's frame), its faces square to the slope.
 * In: the eave, the half width, the side and the member's extents. Out: a unit-box instance matrix.
 * Example: slopeBox(7, 10, 1, -0.1, 0.1, 0, 10, 0, 0.45) is a 0.2 m wide, 0.45 m deep beam from the ridge to the +Z eave.
 */
function slopeBox(eave: number, halfW: number, s: 1 | -1, xa: number, xb: number, r0: number, r1: number, h0: number, h1: number): Matrix4 {
  const centre = slopePoint(eave, halfW, s, (xa + xb) / 2, (r0 + r1) / 2, (h0 + h1) / 2)
  const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), s * Math.atan(PORTAL_SLOPE))
  return new Matrix4().compose(centre, turn, new Vector3(xb - xa, h1 - h0, (r1 - r0) / COS))
}

/**
 * The sheeting of one slope as a slab: x from xa to xb, r from r0 to r1, its underside on the purlins. Top and bottom
 * take the Roof_01 uvs (u along X, v down the slope, one per 10 m); the four thin edges take the same uvs.
 * In: the eave, the half width, the side and the slab's extents. Out: a non-indexed geometry with normals.
 * Example: sheetSlab(7, 10, 1, -10.35, 10.35, -0.08, 10.45) is the +Z slope of a 20 x 20 m building's roof.
 */
function sheetSlab(eave: number, halfW: number, s: 1 | -1, xa: number, xb: number, r0: number, r1: number): BufferGeometry {
  const under = PORTAL_RAFTER_DEPTH + PORTAL_PURLIN_DEPTH
  const top = under + PORTAL_SHEET_THICKNESS
  const p = (x: number, r: number, h: number): Vector3 => slopePoint(eave, halfW, s, x, r, h)
  const uv = (x: number, r: number): [number, number] => [x / SHEET_METRES_PER_UV, r / COS / SHEET_METRES_PER_UV]
  // each face as four corners walked counter-clockwise seen from outside (for s = +1; s = -1 mirrors z, so it flips)
  const faces: [number, number, number][][] = [
    [[xa, r0, top], [xa, r1, top], [xb, r1, top], [xb, r0, top]], // top
    [[xa, r0, under], [xb, r0, under], [xb, r1, under], [xa, r1, under]], // underside
    [[xa, r1, under], [xb, r1, under], [xb, r1, top], [xa, r1, top]], // eave edge
    [[xa, r0, under], [xa, r0, top], [xb, r0, top], [xb, r0, under]], // ridge edge
    [[xa, r0, under], [xa, r1, under], [xa, r1, top], [xa, r0, top]], // -X verge
    [[xb, r0, under], [xb, r0, top], [xb, r1, top], [xb, r1, under]], // +X verge
  ]
  const positions: number[] = []
  const uvs: number[] = []
  for (const quad of faces) {
    const corners = s === 1 ? quad : [...quad].reverse()
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, r, h] = corners[k]!
      positions.push(...p(x, r, h).toArray())
      uvs.push(...uv(x, r))
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  g.computeVertexNormals()
  return g
}

/**
 * Two non-indexed geometries with the same attributes as one.
 * In: the geometries. Out: a new geometry holding both. Example: joinGeometries(sheetSlab(..., 1, ...), sheetSlab(..., -1, ...)).
 */
function joinGeometries(a: BufferGeometry, b: BufferGeometry): BufferGeometry {
  const out = new BufferGeometry()
  for (const name of Object.keys(a.attributes)) {
    const x = a.getAttribute(name)
    const y = b.getAttribute(name)
    const values = new Float32Array(x.array.length + y.array.length)
    values.set(x.array as Float32Array, 0)
    values.set(y.array as Float32Array, x.array.length)
    out.setAttribute(name, new BufferAttribute(values, x.itemSize))
  }
  a.dispose()
  b.dispose()
  return out
}

/**
 * The portal roof's drawables, in building-local metres (the building's floor centre at the origin).
 * In: the building's params. Out: the steel and trim as unit-box matrices and the sheeting's geometry (the caller owns
 * and retires it).
 * Example: portalRoofLayout(hall.params).rafters.length is 3 x 2 x the frame count (two slopes, three boxes each).
 */
export function portalRoofLayout(params: PortalRoofParams): PortalRoofLayout {
  const eave = buildingEaveHeight(params)
  const halfW = (params.widthSections * BUILDING_SECTION_SIZE) / 2
  const halfL = (params.lengthSections * BUILDING_SECTION_SIZE) / 2
  const D = PORTAL_RAFTER_DEPTH
  const tf = PORTAL_RAFTER_FLANGE_THICKNESS
  const under = D + PORTAL_PURLIN_DEPTH
  const top = under + PORTAL_SHEET_THICKNESS
  const xa = -halfL - PORTAL_VERGE_OVERHANG
  const xb = halfL + PORTAL_VERGE_OVERHANG
  const rEdge = halfW + PORTAL_EAVE_OVERHANG
  const box = (s: 1 | -1, x0: number, x1: number, r0: number, r1: number, h0: number, h1: number): Matrix4 =>
    slopeBox(eave, halfW, s, x0, x1, r0, r1, h0, h1)

  const rafters: Matrix4[] = []
  const purlins: Matrix4[] = []
  const trim: Matrix4[] = []
  // the two slopes' members run on past the ridge by what their depth leans over, so they meet without a notch
  const rafterOverRidge = -D * PORTAL_SLOPE
  const sheetOverRidge = -top * PORTAL_SLOPE
  for (const s of [1, -1] as const) {
    for (const x of portalFrameXs(params.lengthSections)) {
      const f = PORTAL_RAFTER_FLANGE / 2
      const w = PORTAL_RAFTER_WEB / 2
      rafters.push(box(s, x - f, x + f, rafterOverRidge, halfW, 0, tf))
      rafters.push(box(s, x - f, x + f, rafterOverRidge, halfW, D - tf, D))
      rafters.push(box(s, x - w, x + w, rafterOverRidge, halfW, tf, D - tf))
    }
    // the purlins run out under the verges, which they carry
    for (const offset of portalPurlinOffsets(params)) {
      const r = halfW - offset
      const half = PORTAL_PURLIN_WIDTH / 2
      purlins.push(box(s, xa, xb, r - half, r + half, D, under))
    }
    trim.push(box(s, xa, xb, rEdge - GUTTER_SIZE, rEdge, under - GUTTER_SIZE, under)) // the gutter
    trim.push(box(s, xa, xb, sheetOverRidge, RIDGE_CAP_WIDTH, top, top + RIDGE_CAP_THICKNESS)) // the ridge cap
    for (const xEdge of [xa, xb]) {
      const inward = xEdge < 0 ? BARGE_THICKNESS : -BARGE_THICKNESS
      trim.push(box(s, Math.min(xEdge, xEdge + inward), Math.max(xEdge, xEdge + inward), sheetOverRidge, rEdge, under - BARGE_DROP, top + RIDGE_CAP_THICKNESS))
    }
  }
  const deck = joinGeometries(sheetSlab(eave, halfW, 1, xa, xb, sheetOverRidge, rEdge), sheetSlab(eave, halfW, -1, xa, xb, sheetOverRidge, rEdge))
  deck.computeBoundingBox()
  deck.computeBoundingSphere()
  return { rafters, purlins, trim, deck }
}

/**
 * The two planes a wall stops at under a portal roof, in building-local metres (buildingRoof.ts portalWallTop): each
 * keeps what is under one slope, so a wall cut by both is cut along the roof's whole profile, ridge included.
 * In: the building's params. Out: the planes, the +Z slope's first.
 * Example: a gable wall module cut by both (clipBelowPlane, once per plane) meets the sheeting all along the verge.
 */
export function portalWallPlanes(params: RoofParams): [CutPlane, CutPlane] {
  const halfW = (params.widthSections * BUILDING_SECTION_SIZE) / 2
  const ridge = buildingEaveHeight(params) + PORTAL_EAVE_BAND + halfW * PORTAL_SLOPE
  // y <= ridge - s * z * slope, as a * x + b * y + c * z + d <= 0
  return [
    [0, 1, PORTAL_SLOPE, -ridge],
    [0, 1, -PORTAL_SLOPE, -ridge],
  ]
}

const tmpPlane = new Vector4()
const tmpTranspose = new Matrix4()

/**
 * A building-local cut plane carried into a module's own frame, for a module placed by `placement` (module frame to
 * building-local): a point q of the module is kept when the plane keeps placement * q.
 * In: the plane and the placement. Out: the plane in the module's frame.
 * Example: moduleCutPlane(portalWallPlanes(p)[0], placeModule(...)) cuts that gable module along the +Z slope.
 */
export function moduleCutPlane(plane: CutPlane, placement: Matrix4): CutPlane {
  tmpPlane.set(plane[0], plane[1], plane[2], plane[3]).applyMatrix4(tmpTranspose.copy(placement).transpose())
  return [tmpPlane.x, tmpPlane.y, tmpPlane.z, tmpPlane.w]
}
