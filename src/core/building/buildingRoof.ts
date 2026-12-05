// A building's roof, by its `roofStyle` param.
//
// 'truss' (the default, and every building saved before the param existed): the Roof_A/B modules
// (public/models/building), deep trusses whose deck stands 5.74 m over the eave inside a 6 m wall band.
//
// 'portal': the roof of a small portal-frame shed, drawn procedurally (render/parts/portalRoof.ts). A steel rafter
// rises from each eave to a ridge along the building's length (local X) at a low pitch, on every 10 m section line
// where the wall modules have a column. Purlins run along X on top of the rafters, the profiled sheeting lies on the
// purlins, and the walls stop just under the sheeting: the eave walls (local ±Z) by a band well under 1 m, the gable
// walls (local ±X) along the roof's slope. The heights here are the one source for the drawn roof, the interior
// columns that stand under its rafters (buildingColumns.ts) and the WTP-B hall's lamp hangers (src/core/wtpHall.test.ts).

import { BUILDING_SECTION_SIZE, buildingEaveHeight } from '../types'
import type { BuildingParams } from '../types'

/** a building's roof style (BuildingParams.roofStyle) */
export type RoofStyle = NonNullable<BuildingParams['roofStyle']>

/** the roof pitch: a low duo-pitch, as a small portal-frame shed has (5-10°) */
export const PORTAL_PITCH_DEG = 6
/** the rafters' depth, perpendicular to the slope: a ~457 mm universal beam spans a 20 m portal */
export const PORTAL_RAFTER_DEPTH = 0.45
/** the rafters' flange width and the flanges' and web's thickness */
export const PORTAL_RAFTER_FLANGE = 0.19
export const PORTAL_RAFTER_FLANGE_THICKNESS = 0.016
export const PORTAL_RAFTER_WEB = 0.01
/** the purlins' depth (perpendicular to the slope) and width: a 200 mm cold-rolled Z-purlin */
export const PORTAL_PURLIN_DEPTH = 0.2
export const PORTAL_PURLIN_WIDTH = 0.075
/** the most the purlins are apart along the slope, and how far the first and last stand in from the eave and ridge */
export const PORTAL_PURLIN_SPACING = 1.6
export const PORTAL_PURLIN_EDGE = 0.15
/** the profiled sheeting's thickness */
export const PORTAL_SHEET_THICKNESS = 0.04
/** how far the sheeting runs past the footprint at the eaves (over the 0.25 m wall panels and a gutter) and the gables */
export const PORTAL_EAVE_OVERHANG = 0.45
export const PORTAL_VERGE_OVERHANG = 0.35
/** how far the end frames stand in from the gable walls: on the middle of the wall modules' 1 m deep columns */
export const PORTAL_END_FRAME_INSET = 0.5

const PITCH = (PORTAL_PITCH_DEG * Math.PI) / 180
/** the roof's rise per metre run */
export const PORTAL_SLOPE = Math.tan(PITCH)
/** a depth measured perpendicular to the slope, as a height */
const vertical = (depth: number): number => depth / Math.cos(PITCH)

/** the building params the roof reads */
export type RoofParams = Pick<BuildingParams, 'heightSections' | 'eaveHeight' | 'widthSections' | 'roofStyle'>

/**
 * The building's roof style: its `roofStyle`, or 'truss' for a building saved before the param existed.
 * In: the building's params. Out: the style. Example: buildingRoofStyle({ ...params, roofStyle: 'portal' }) === 'portal'.
 */
export function buildingRoofStyle(params: Pick<BuildingParams, 'roofStyle'>): RoofStyle {
  return params.roofStyle === 'portal' ? 'portal' : 'truss'
}

/** half the building's width (local Z), the run from an eave to the ridge */
const halfWidth = (params: RoofParams): number => (params.widthSections * BUILDING_SECTION_SIZE) / 2

/**
 * The underside of a portal roof's rafters at a building-local z: the eave at the ±Z walls, rising to the ridge at z = 0.
 * In: the building's params and a local z (clamped to the footprint). Out: metres above the building's floor.
 * Example: for a 2-section-wide building with a 7 m eave, portalRafterUnderside(params, 10) === 7 and at z = 0 it is
 * 7 + 10 * PORTAL_SLOPE, about 8.05 m.
 */
export function portalRafterUnderside(params: RoofParams, z: number): number {
  const h = halfWidth(params)
  return buildingEaveHeight(params) + (h - Math.min(h, Math.abs(z))) * PORTAL_SLOPE
}

/**
 * The underside of a portal roof's sheeting at a building-local z: the rafters' top, where the purlins stand, plus the
 * purlins. What a lamp hung off the deck hangs from.
 * In: the building's params and a local z. Out: metres above the floor.
 * Example: portalDeckUnderside(params, 10) is the eave + about 0.65 m.
 */
export function portalDeckUnderside(params: RoofParams, z: number): number {
  return portalRafterUnderside(params, z) + vertical(PORTAL_RAFTER_DEPTH + PORTAL_PURLIN_DEPTH)
}

/**
 * The underside of a portal roof's purlins at a building-local z: the rafters' top, which the purlins sit on.
 * In: the building's params and a local z. Out: metres above the floor.
 * Example: a lamp hung from a purlin at z hangs from portalPurlinUnderside(params, z).
 */
export function portalPurlinUnderside(params: RoofParams, z: number): number {
  return portalRafterUnderside(params, z) + vertical(PORTAL_RAFTER_DEPTH)
}

/**
 * The line the walls stop at under a portal roof: the middle of the sheeting, so the cladding's top edge is buried in the
 * sheet and no slot shows between them. At the eave walls it is the band's height over the eave.
 * In: the building's params and a local z. Out: metres above the floor.
 * Example: portalWallTop(params, 10) - eave is PORTAL_EAVE_BAND, about 0.67 m.
 */
export function portalWallTop(params: RoofParams, z: number): number {
  return portalDeckUnderside(params, z) + vertical(PORTAL_SHEET_THICKNESS) / 2
}

/** how far the eave walls' band stands over the eave under a portal roof: well under 1 m */
export const PORTAL_EAVE_BAND = vertical(PORTAL_RAFTER_DEPTH + PORTAL_PURLIN_DEPTH + PORTAL_SHEET_THICKNESS / 2)

/**
 * The top of a portal roof: the sheeting's top at the ridge.
 * In: the building's params. Out: metres above the floor.
 * Example: a 2-section-wide building with a 7 m eave tops out at about 8.75 m.
 */
export function portalRidgeTop(params: RoofParams): number {
  return portalDeckUnderside(params, 0) + vertical(PORTAL_SHEET_THICKNESS)
}

/**
 * The purlins' horizontal distances in from an eave wall line toward the ridge, the same on both slopes: the first and
 * last PORTAL_PURLIN_EDGE in from the eave and the ridge, the rest evenly between, at most PORTAL_PURLIN_SPACING apart
 * along the slope.
 * In: the building's params. Out: the distances, eave first.
 * Example: a 2-section-wide building's purlins stand about 1.4 m apart from 0.15 m to 9.85 m in from each eave.
 */
export function portalPurlinOffsets(params: RoofParams): number[] {
  const run = halfWidth(params) - 2 * PORTAL_PURLIN_EDGE
  const gaps = Math.max(1, Math.ceil(vertical(run) / PORTAL_PURLIN_SPACING))
  return Array.from({ length: gaps + 1 }, (_, k) => PORTAL_PURLIN_EDGE + (k * run) / gaps)
}

/**
 * The portal frames' building-local x: one on every interior section line, where the eave walls' modules have a
 * column, and one just inside each gable wall.
 * In: the building's length in sections. Out: the frames' x, -X end first.
 * Example: portalFrameXs(2) is [-9.5, 0, 9.5].
 */
export function portalFrameXs(lengthSections: number): number[] {
  const half = (lengthSections * BUILDING_SECTION_SIZE) / 2
  const xs = [-half + PORTAL_END_FRAME_INSET]
  for (let i = 1; i < lengthSections; i++) xs.push(-half + i * BUILDING_SECTION_SIZE)
  xs.push(half - PORTAL_END_FRAME_INSET)
  return xs
}

/**
 * The building-local z of the portal roof's purlin nearest a point, on the slope that point is under: where a lamp
 * near it is hung from.
 * In: the building's params and a local z. Out: the purlin's local z.
 * Example: in a 2-section-wide building, portalNearestPurlin(params, 5.1) is the +Z slope's purlin nearest 5.1 m.
 */
export function portalNearestPurlin(params: RoofParams, z: number): number {
  const side = z < 0 ? -1 : 1
  const fromEave = halfWidth(params) - Math.abs(z)
  const nearest = portalPurlinOffsets(params).reduce((best, o) => (Math.abs(o - fromEave) < Math.abs(best - fromEave) ? o : best))
  return side * (halfWidth(params) - nearest)
}
