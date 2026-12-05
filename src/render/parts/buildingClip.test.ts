import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferGeometry, Matrix4, PlaneGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clipBelow } from './buildingClip'

// A wall panel in miniature: a 10 x 12 plane standing in the module's XY plane, its uv running 0..1 up its height
// (the texture's scale), and a second uv set as a lightmap has.
function panel(): BufferGeometry {
  const g = new PlaneGeometry(10, 12, 1, 1).translate(5, 6, 0)
  g.setAttribute('uv1', g.getAttribute('uv').clone())
  return g
}

const triangles = (g: BufferGeometry): number => g.index!.count / 3
/** the drawn corners' values of `name` component `c`, over every index the geometry draws */
const drawn = (g: BufferGeometry, name: string, c: number): number[] => {
  const attr = g.getAttribute(name)
  return [...g.index!.array].map((i) => [attr.getX, attr.getY, attr.getZ][c]!.call(attr, i))
}

describe('clipBelow', () => {
  it('keeps the part under the cut and drops the rest', () => {
    const cut = clipBelow(panel(), new Matrix4(), 7)
    const ys = drawn(cut, 'position', 1)
    expect(Math.max(...ys)).toBeCloseTo(7, 6)
    expect(Math.min(...ys)).toBeCloseTo(0, 6)
    // the cut panel is the bottom of the full one: 10 x 7 of area, nothing scaled
    cut.computeBoundingBox()
    expect(cut.boundingBox!.max.x - cut.boundingBox!.min.x).toBeCloseTo(10, 6)
  })

  it('interpolates the texture and lightmap uvs to the cut, so the art keeps its scale', () => {
    const cut = clipBelow(panel(), new Matrix4(), 7)
    const position = cut.getAttribute('position')
    const uv = cut.getAttribute('uv')
    const uv1 = cut.getAttribute('uv1')
    for (const i of cut.index!.array) {
      // the full panel's v runs y / 12, and still does on the cut one
      expect(uv.getY(i)).toBeCloseTo(position.getY(i) / 12, 6)
      expect(uv1.getY(i)).toBeCloseTo(position.getY(i) / 12, 6)
    }
  })

  it('keeps normals unit length', () => {
    const box = new BoxGeometry(1, 12, 1).translate(0, 6, 0)
    const cut = clipBelow(box, new Matrix4(), 4.3)
    const n = cut.getAttribute('normal')
    for (const i of cut.index!.array) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 6)
    expect(Math.max(...drawn(cut, 'position', 1))).toBeCloseTo(4.3, 6)
  })

  it('reads the cut in the module frame through the mesh transform', () => {
    // the panel authored 2 m low, lifted back into place by its node transform: a cut at 7 is still 7 in the module
    const low = panel().translate(0, -2, 0)
    const cut = clipBelow(low, new Matrix4().makeTranslation(0, 2, 0), 7)
    expect(Math.max(...drawn(cut, 'position', 1))).toBeCloseTo(5, 6)
  })

  it('returns the source itself when nothing reaches above the cut', () => {
    const g = panel()
    expect(clipBelow(g, new Matrix4(), 12)).toBe(g)
    expect(clipBelow(g, new Matrix4(), 20)).toBe(g)
  })

  it('drops a piece wholly above the cut and keeps one wholly below it untouched', () => {
    const both = mergeGeometries([new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new BoxGeometry(1, 1, 1).translate(0, 9.5, 0)])!
    const cut = clipBelow(both, new Matrix4(), 5)
    expect(triangles(cut)).toBe(12)
    expect(Math.max(...drawn(cut, 'position', 1))).toBeCloseTo(1, 6)
  })
})
