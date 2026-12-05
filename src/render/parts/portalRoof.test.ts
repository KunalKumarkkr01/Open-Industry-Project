// The drawn portal roof (portalRoof.ts): its height, that the walls cut along it meet the sheeting with no gap, and that
// its steel stands on the walls it spans.
import { describe, expect, it } from 'vitest'
import { Box3, Matrix4, PlaneGeometry, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { defaultBuilding } from '../../core/scene/scene'
import {
  PORTAL_EAVE_BAND,
  portalDeckUnderside,
  portalRafterUnderside,
  portalRidgeTop,
  portalWallTop,
} from '../../core/building/buildingRoof'
import { clipBelowPlane } from './buildingClip'
import { moduleCutPlane, portalRoofLayout, portalWallPlanes } from './portalRoof'

const hall = defaultBuilding().params
hall.lengthSections = 2
hall.widthSections = 2
hall.eaveHeight = 7
hall.roofStyle = 'portal'

/** the unit box the building draws its steel with (common.ts unitBox), and the world box each matrix draws it as */
const UNIT = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5))
const boxesOf = (matrices: Matrix4[]): Box3[] => matrices.map((m) => UNIT.clone().applyMatrix4(m))

describe('the portal roof as drawn', () => {
  const layout = portalRoofLayout(hall)
  layout.deck.computeBoundingBox()
  const deck = layout.deck.boundingBox!

  it('tops out at the ridge, well under the truss roof\'s 13 m, and stands under 1 m over the eave at the walls', () => {
    expect(deck.max.y).toBeCloseTo(portalRidgeTop(hall), 2)
    expect(deck.max.y).toBeLessThan(9)
    const steel = boxesOf([...layout.rafters, ...layout.purlins])
    expect(Math.max(...steel.map((b) => b.max.y))).toBeLessThan(portalDeckUnderside(hall, 0) + 0.01)
    // the sheeting's edge over each eave wall stands under 1 m above the eave
    const pos = layout.deck.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(Math.abs(pos.getZ(i)) - 10) < 0.05) expect(pos.getY(i) - 7).toBeLessThan(1)
    }
  })

  it('covers the walls and their 0.25 m panels on every side, the gables\' verges included', () => {
    expect(deck.min.x).toBeLessThan(-10.25)
    expect(deck.max.x).toBeGreaterThan(10.25)
    expect(deck.min.z).toBeLessThan(-10.25)
    expect(deck.max.z).toBeGreaterThan(10.25)
  })

  it('lands its rafters on the eave walls\' tops and meets them at the ridge', () => {
    const rafters = boxesOf(layout.rafters)
    // the bottom flanges' lowest points: the eave, where they sit on the wall columns
    expect(Math.min(...rafters.map((b) => b.min.y))).toBeCloseTo(7, 2)
    for (const b of rafters) expect(b.min.y).toBeGreaterThanOrEqual(portalRafterUnderside(hall, Math.max(Math.abs(b.min.z), Math.abs(b.max.z))) - 0.03)
    // each slope's rafters run past the ridge line, so the two meet with no notch
    expect(rafters.some((b) => b.min.z < 0 && b.max.z > 0)).toBe(true)
  })

  it('cuts a gable wall along the roof\'s profile, its top inside the sheeting all the way across', () => {
    // a 20 m x 12 m gable panel standing on the eave across the building's width (x = -10, z from -10 to 10)
    const panel = new PlaneGeometry(20, 12, 8, 1).rotateY(Math.PI / 2).translate(-10, 7 + 6, 0)
    let cut: BufferGeometry = panel
    for (const plane of portalWallPlanes(hall)) cut = clipBelowPlane(cut, new Matrix4(), moduleCutPlane(plane, new Matrix4()))
    const pos = cut.getAttribute('position')
    const tops = new Map<number, number>()
    for (const i of cut.index!.array) {
      const z = Math.round(pos.getZ(i) * 1000) / 1000
      tops.set(z, Math.max(tops.get(z) ?? -Infinity, pos.getY(i)))
    }
    for (const [z, top] of tops) {
      expect(top).toBeCloseTo(portalWallTop(hall, z), 3)
      expect(top).toBeGreaterThan(portalDeckUnderside(hall, z))
    }
    expect(tops.get(0)).toBeCloseTo(portalWallTop(hall, 0), 3)
    expect(tops.get(10)).toBeCloseTo(7 + PORTAL_EAVE_BAND, 3)
  })

  it('carries a cut plane into a module\'s frame, so a placed module is cut where the building says', () => {
    const placement = new Matrix4().makeTranslation(-10, 7, 10).multiply(new Matrix4().makeRotationY(Math.PI / 2))
    const [plane] = portalWallPlanes(hall)
    const local = moduleCutPlane(plane, placement)
    const q = new Vector3(3, 0.4, 0.2)
    const p = q.clone().applyMatrix4(placement)
    const inBuilding = plane[0] * p.x + plane[1] * p.y + plane[2] * p.z + plane[3]
    const inModule = local[0] * q.x + local[1] * q.y + local[2] * q.z + local[3]
    expect(inModule).toBeCloseTo(inBuilding, 9)
  })
})
