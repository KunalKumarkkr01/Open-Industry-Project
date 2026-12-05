// A building's eave: by default heightSections whole 12 m wall layers, or, set by eaveHeight, any height from
// BUILDING_MIN_EAVE_HEIGHT up, with the top wall layer cut at the eave (core/types/base.ts). Pins what a low building
// is made of and that its doors still fit, measured off the very GLBs the view draws.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { partFootprint } from '../parts/partGeometry'
import { defaultBuilding } from '../scene/scene'
import {
  BUILDING_FULL_WALL_HEIGHT,
  BUILDING_HALF_WALL_HEIGHT,
  BUILDING_MAX_EAVE_HEIGHT,
  BUILDING_MIN_EAVE_HEIGHT,
  buildingEaveHeight,
  buildingWallLayers,
} from '../types'
import type { BuildingPart } from '../types'
import { BUILDING_ROOF_DECK_RISE, interiorColumnHeight } from './buildingColumns'
import { DOCK_OPENING_HEIGHT } from './buildingDocks'
import { editBuildingParams } from './buildingEdit'
import { portalDeckUnderside } from './buildingRoof'

/** a 2 x 2 building, the WTP-B hall's size, with its eave set (undefined = left unset, as an older document has it) */
function hall(eaveHeight?: number, heightSections = 1): BuildingPart {
  const b = defaultBuilding()
  b.params.lengthSections = 2
  b.params.widthSections = 2
  b.params.heightSections = heightSections
  b.params.rules = []
  if (eaveHeight === undefined) delete b.params.eaveHeight
  else b.params.eaveHeight = eaveHeight
  return b
}

/**
 * The highest point (m) of a GLB's meshes, or of those on one node, read off the accessors' declared bounds.
 * In: the model's path under public/models, and optionally a node name. Out: metres above the model's base.
 * Example: glbTop('dockDoor/DockDoor', 'Door') is the top of a shut dock door's leaf.
 */
function glbTop(model: string, nodeName?: string): number {
  const bytes = readFileSync(new URL(`../../../public/models/${model}.glb`, import.meta.url))
  const jsonLength = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
    meshes: { primitives: { attributes: { POSITION: number } }[] }[]
    nodes: { name?: string; mesh?: number; translation?: number[] }[]
    accessors: { max: number[] }[]
  }
  let top = -Infinity
  for (const node of gltf.nodes) {
    if (node.mesh === undefined || (nodeName !== undefined && node.name !== nodeName)) continue
    for (const prim of gltf.meshes[node.mesh]!.primitives) {
      top = Math.max(top, gltf.accessors[prim.attributes.POSITION]!.max[1]! + (node.translation?.[1] ?? 0))
    }
  }
  return top
}

describe('the eave', () => {
  it('is heightSections whole layers when eaveHeight is unset, as before it existed', () => {
    expect(buildingEaveHeight(hall().params)).toBe(12)
    expect(buildingEaveHeight(hall(0, 2).params)).toBe(24)
  })

  it('is eaveHeight when set, held to the eave range', () => {
    expect(buildingEaveHeight(hall(7).params)).toBe(7)
    expect(buildingEaveHeight(hall(7, 3).params)).toBe(7) // eaveHeight wins over the layers
    expect(buildingEaveHeight(hall(2).params)).toBe(BUILDING_MIN_EAVE_HEIGHT)
    expect(buildingEaveHeight(hall(400).params)).toBe(BUILDING_MAX_EAVE_HEIGHT)
  })

  it('is made of whole wall layers and, for an eave between them, a top layer cut at the eave', () => {
    expect(buildingWallLayers(12)).toEqual([{ y: 0, height: 12 }])
    expect(buildingWallLayers(24)).toEqual([{ y: 0, height: 12 }, { y: 12, height: 12 }])
    expect(buildingWallLayers(7)).toEqual([{ y: 0, height: 7 }])
    expect(buildingWallLayers(18)).toEqual([{ y: 0, height: 12 }, { y: 12, height: 6 }])
    for (const eave of [4.5, 7, 12, 18.3, 48]) {
      const layers = buildingWallLayers(eave)
      const top = layers[layers.length - 1]!
      expect(top.y + top.height).toBeCloseTo(eave, 9)
      expect(layers.every((l) => l.height > 0 && l.height <= BUILDING_FULL_WALL_HEIGHT)).toBe(true)
    }
  })

  it('sets the columns and footprint of a low building (its colliders: sim/buildingColliders.test.ts)', () => {
    const low = hall(7)
    expect(partFootprint(low).y1).toBe(7)
    expect(interiorColumnHeight(low)).toBeCloseTo(7 + BUILDING_ROOF_DECK_RISE, 9)
  })

  it('is set and refused by the building edits like any other param', () => {
    expect(editBuildingParams(hall(), { eaveHeight: 7 }).params.eaveHeight).toBe(7)
    expect(editBuildingParams(hall(7), { eaveHeight: 0 }).params.eaveHeight).toBe(0)
    expect(() => editBuildingParams(hall(), { eaveHeight: 3 })).toThrow(/eaveHeight is 0 \(unset\) or a number from 4\.5 to 48 m/)
    expect(() => editBuildingParams(hall(), { eaveHeight: 60 })).toThrow(/eaveHeight=60 does not fit/)
  })
})

describe('the doors of the lowest building', () => {
  it('stand the personnel door, its EXIT sign and its safety kit wholly under the lowest eave', () => {
    // the door module is never cut (render/parts/building.ts), so all of it must fit under any eave
    expect(glbTop('building/Personnel_Door')).toBeLessThan(BUILDING_MIN_EAVE_HEIGHT)
  })

  it('opens a dock door under the lowest eave, its leaf and tracks against wall all the way up', () => {
    expect(DOCK_OPENING_HEIGHT).toBeLessThan(BUILDING_MIN_EAVE_HEIGHT)
    // A cut wall keeps the dock door's hardware whole: the leaf rises DOCK_OPENING_HEIGHT, and the tracks and spring
    // shaft run on past a low eave into the roof's wall band, which continues the wall BUILDING_HALF_WALL_HEIGHT above it
    const wallTop = BUILDING_MIN_EAVE_HEIGHT + BUILDING_HALF_WALL_HEIGHT
    expect(glbTop('dockDoor/DockDoor', 'Door') + DOCK_OPENING_HEIGHT).toBeLessThan(wallTop)
    expect(glbTop('dockDoor/DockDoor', 'Frame')).toBeLessThan(wallTop)
  })

  it("raises an open dock door under a portal roof's sheeting at the WTP-B hall's 7 m eave", () => {
    // a portal roof has no deep band to take the door's tracks: they are cut at the roof (render/parts/building.ts),
    // and the raised leaf must stay under the sheeting even at the eave wall, where the roof is lowest
    const portal = hall(7)
    portal.params.roofStyle = 'portal'
    expect(glbTop('dockDoor/DockDoor', 'Door') + DOCK_OPENING_HEIGHT).toBeLessThan(portalDeckUnderside(portal.params, 10))
  })
})
