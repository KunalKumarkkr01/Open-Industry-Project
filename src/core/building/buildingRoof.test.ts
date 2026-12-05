// A building's roof style (buildingRoof.ts): the truss roof every older document has, and the low portal-frame roof
// whose walls stop well under 1 m over the eave. Pins the portal roof's heights, which the drawn roof
// (render/parts/portalRoof.test.ts), the interior columns and the WTP-B hall's lamp hangers all read.
import { describe, expect, it } from 'vitest'
import { defaultBuilding } from '../scene/scene'
import type { BuildingPart } from '../types'
import { BUILDING_ROOF_DECK_RISE, interiorColumnHeight } from './buildingColumns'
import {
  PORTAL_EAVE_BAND,
  PORTAL_PITCH_DEG,
  PORTAL_PURLIN_SPACING,
  PORTAL_SLOPE,
  buildingRoofStyle,
  portalDeckUnderside,
  portalFrameXs,
  portalNearestPurlin,
  portalPurlinOffsets,
  portalPurlinUnderside,
  portalRafterUnderside,
  portalRidgeTop,
  portalWallTop,
} from './buildingRoof'

/** a 2 x 2 building with a 7 m eave, the WTP-B hall's shell, with its roof style set (undefined = left unset) */
function hall(roofStyle?: 'truss' | 'portal'): BuildingPart {
  const b = defaultBuilding()
  b.params.lengthSections = 2
  b.params.widthSections = 2
  b.params.eaveHeight = 7
  b.params.columnSpacing = 1
  if (roofStyle === undefined) delete b.params.roofStyle
  else b.params.roofStyle = roofStyle
  return b
}

describe('the roof style', () => {
  it('is the truss roof for a building saved before roofStyle existed, and for a new one', () => {
    expect(buildingRoofStyle(hall().params)).toBe('truss')
    expect(buildingRoofStyle(defaultBuilding().params)).toBe('truss')
    expect(buildingRoofStyle(hall('portal').params)).toBe('portal')
  })

  it('leaves the truss roof\'s columns as they were', () => {
    expect(interiorColumnHeight(hall())).toBeCloseTo(7 + BUILDING_ROOF_DECK_RISE, 9)
    expect(interiorColumnHeight(hall('truss'), 4)).toBeCloseTo(7 + BUILDING_ROOF_DECK_RISE, 9)
  })
})

describe('the portal roof', () => {
  const p = hall('portal').params

  it('pitches at 5-10 degrees and stands its walls well under 1 m over the eave', () => {
    expect(PORTAL_PITCH_DEG).toBeGreaterThanOrEqual(5)
    expect(PORTAL_PITCH_DEG).toBeLessThanOrEqual(10)
    expect(PORTAL_EAVE_BAND).toBeGreaterThan(0.3)
    expect(PORTAL_EAVE_BAND).toBeLessThan(0.8)
    expect(portalWallTop(p, 10) - 7).toBeCloseTo(PORTAL_EAVE_BAND, 9)
  })

  it('rises from the eave at the walls to the ridge over the centre line', () => {
    expect(portalRafterUnderside(p, 10)).toBeCloseTo(7, 9)
    expect(portalRafterUnderside(p, -10)).toBeCloseTo(7, 9)
    expect(portalRafterUnderside(p, 0)).toBeCloseTo(7 + 10 * PORTAL_SLOPE, 9)
    expect(portalRafterUnderside(p, 3)).toBeCloseTo(portalRafterUnderside(p, -3), 9)
    // outside the footprint it stays at the eave: nothing is asked of the roof there but the overhang
    expect(portalRafterUnderside(p, 14)).toBeCloseTo(7, 9)
    // under 9 m to the top of the ridge, where the truss roof's walls stood 13 m
    expect(portalRidgeTop(p)).toBeGreaterThan(8.5)
    expect(portalRidgeTop(p)).toBeLessThan(9)
  })

  it('stacks rafter, purlins and sheeting in that order, the walls stopping inside the sheeting', () => {
    for (const z of [-10, -4.2, 0, 6, 10]) {
      expect(portalPurlinUnderside(p, z)).toBeGreaterThan(portalRafterUnderside(p, z))
      expect(portalDeckUnderside(p, z)).toBeGreaterThan(portalPurlinUnderside(p, z))
      expect(portalWallTop(p, z)).toBeGreaterThan(portalDeckUnderside(p, z))
      expect(portalWallTop(p, z)).toBeLessThan(portalDeckUnderside(p, z) + 0.05)
    }
  })

  it('spaces the purlins evenly from eave to ridge, and hangs a lamp from the nearest', () => {
    const offsets = portalPurlinOffsets(p)
    expect(offsets[0]).toBeCloseTo(0.15, 9)
    expect(offsets[offsets.length - 1]).toBeCloseTo(9.85, 9)
    for (let k = 1; k < offsets.length; k++) {
      expect((offsets[k]! - offsets[k - 1]!) / Math.cos((PORTAL_PITCH_DEG * Math.PI) / 180)).toBeLessThanOrEqual(PORTAL_PURLIN_SPACING + 1e-9)
    }
    const purlinZs = offsets.flatMap((o) => [10 - o, o - 10])
    for (const z of [-9.9, -5.12, -0.4, 0.4, 5.12, 7.4]) {
      const at = portalNearestPurlin(p, z)
      expect(purlinZs.some((pz) => Math.abs(pz - at) < 1e-9)).toBe(true)
      expect(Math.sign(at)).toBe(Math.sign(z))
      expect(Math.abs(at - z)).toBeLessThanOrEqual(PORTAL_PURLIN_SPACING / 2)
    }
  })

  it('stands a frame on each section line and just inside each gable', () => {
    expect(portalFrameXs(2)).toEqual([-9.5, 0, 9.5])
    expect(portalFrameXs(4)).toEqual([-19.5, -10, 0, 10, 19.5])
  })

  it('stands the interior columns up to the rafter over them', () => {
    const b = hall('portal')
    expect(interiorColumnHeight(b, 0)).toBeCloseTo(portalRafterUnderside(b.params, 0), 9)
    expect(interiorColumnHeight(b, 5)).toBeCloseTo(portalRafterUnderside(b.params, 5), 9)
    expect(interiorColumnHeight(b, 0)).toBeLessThan(7 + BUILDING_ROOF_DECK_RISE)
  })
})
