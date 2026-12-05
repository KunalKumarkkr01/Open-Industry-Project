import { BufferAttribute, BufferGeometry } from 'three'
import type { Matrix4 } from 'three'

/** a corner this close to the cut (m) counts as on it: kept, and never split off into a sliver */
const ON_CUT = 1e-5

/**
 * A plane a module's geometry is cut by, in the module's frame: the cut keeps every point where
 * a * x + b * y + c * z + d <= 0. [0, 1, 0, -h] keeps what is at or below height h; a sloped plane keeps what is under a
 * roof's pitch.
 */
export type CutPlane = readonly [a: number, b: number, c: number, d: number]

/**
 * The part of a module's geometry at or below a height, for a wall layer cut short of its full 12 m (a building
 * whose eave is not a whole number of layers, core/types/base.ts buildingWallLayers). Every triangle wholly below the
 * cut is kept, every one wholly above it is dropped, and each one the cut crosses is clipped to it. A new corner on
 * the cut takes every attribute interpolated along its edge (normals renormalised), the texture and lightmap uvs
 * included, so the art keeps its scale: the cut wall is the bottom of the full one, not a squashed copy.
 *
 * The cut is horizontal in the module's frame. `local` maps the geometry into that frame (a template child's
 * transform); a corner's height there is an affine function of its position, so interpolating along an edge is exact.
 * The source's own vertices are carried over as they are and the cut's new corners appended, so the result is the
 * source's index minus the dropped triangles, plus the clipped ones. Draw groups are not carried: the building's
 * modules have one group per mesh.
 *
 * In: the geometry, its transform into the module frame, and the cut's height in that frame.
 * Out: a new geometry, or the source itself when nothing of it reaches above the cut.
 * Example: clipBelow(child.geometry, child.local, tpl.anchor.y + 7) is a 12 m wall module's lowest 7 m.
 */
export function clipBelow(geometry: BufferGeometry, local: Matrix4, cutY: number): BufferGeometry {
  return clipBelowPlane(geometry, local, [0, 1, 0, -cutY])
}

/**
 * The part of a module's geometry on the kept side of any plane: clipBelow's cut, tilted. A gable wall under a pitched
 * roof is cut by the roof's two slopes in turn, which keeps what is under both.
 * In: the geometry, its transform into the module frame, and the plane in that frame. Out: a new geometry, or the
 * source itself when nothing of it lies beyond the plane.
 * Example: clipBelowPlane(g, local, [0, 1, 0.1, -8]) keeps what is under y = 8 - 0.1 z, a roof falling toward +z.
 */
export function clipBelowPlane(geometry: BufferGeometry, local: Matrix4, plane: CutPlane): BufferGeometry {
  const [a, b, c, d] = plane
  const pos = geometry.getAttribute('position')
  const n = pos.count
  const e = local.elements
  const above = new Float64Array(n)
  let anyAbove = false
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const mx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!
    const my = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!
    const mz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!
    above[i] = a * mx + b * my + c * mz + d
    if (above[i]! > ON_CUT) anyAbove = true
  }
  if (!anyAbove) return geometry

  // every attribute as a growable float list, the source's vertices first
  const names = Object.keys(geometry.attributes)
  const lists = names.map((name) => {
    const attr = geometry.getAttribute(name)
    const size = attr.itemSize
    const values: number[] = new Array<number>(n * size)
    // getX..getW, not the raw array: they undo a normalised integer attribute's packing
    const read = [attr.getX, attr.getY, attr.getZ, attr.getW].slice(0, size)
    for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) values[i * size + c] = read[c]!.call(attr, i)
    return { name, size, values }
  })
  let count = n
  // the new corner on edge (a, b), shared by the two triangles either side of that edge
  const onEdge = new Map<number, number>()
  const cutCorner = (a: number, b: number): number => {
    const key = a < b ? a * n + b : b * n + a
    const known = onEdge.get(key)
    if (known !== undefined) return known
    const t = above[a]! / (above[a]! - above[b]!)
    for (const list of lists) {
      const { size, values } = list
      for (let c = 0; c < size; c++) values.push(values[a * size + c]! + t * (values[b * size + c]! - values[a * size + c]!))
      if (list.name === 'normal') {
        const at = count * size
        const len = Math.hypot(values[at]!, values[at + 1]!, values[at + 2]!) || 1
        for (let c = 0; c < 3; c++) values[at + c] = values[at + c]! / len
      }
      // a tangent's w is its handedness, a sign, not a quantity to blend
      if (list.name === 'tangent' && size === 4) values[count * size + 3] = values[a * size + 3]!
    }
    onEdge.set(key, count)
    return count++
  }

  const index = geometry.index
  const triCount = (index ? index.count : n) / 3
  const vert = (k: number): number => (index ? index.getX(k) : k)
  const out: number[] = []
  for (let t = 0; t < triCount; t++) {
    const tri = [vert(3 * t), vert(3 * t + 1), vert(3 * t + 2)]
    const kept = tri.filter((v) => above[v]! <= ON_CUT).length
    if (kept === 3) {
      out.push(tri[0]!, tri[1]!, tri[2]!)
      continue
    }
    if (kept === 0) continue
    // the triangle's outline walked in order (keeping its winding), each crossing edge leaving its cut corner
    const poly: number[] = []
    for (let k = 0; k < 3; k++) {
      const a = tri[k]!
      const b = tri[(k + 1) % 3]!
      const aIn = above[a]! <= ON_CUT
      const bIn = above[b]! <= ON_CUT
      if (aIn) poly.push(a)
      if (aIn !== bIn) poly.push(cutCorner(a, b))
    }
    for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0]!, poly[k]!, poly[k + 1]!)
  }

  const clipped = new BufferGeometry()
  for (const { name, size, values } of lists) clipped.setAttribute(name, new BufferAttribute(new Float32Array(values), size))
  clipped.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1))
  clipped.name = `${geometry.name || 'module'}:cut${plane.map((v) => v.toFixed(3)).join(',')}`
  clipped.computeBoundingBox()
  clipped.computeBoundingSphere()
  return clipped
}
