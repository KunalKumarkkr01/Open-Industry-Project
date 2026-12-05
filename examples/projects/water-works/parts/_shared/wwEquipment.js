// WTP-3 water treatment works: the drawn equipment of ww.plant (docs/wtp3/contract.md §9, §11.4). Owned by the
// visuals agent (W3).
//
// SCAFFOLD STUB (W0): the interface of §11.4 with nothing drawn yet. The rig holds one plain box where the clear-well
// stands, so the scene shows where the treatment block is. W3 replaces this file; ww.plant/part.js already calls every
// export, so the replacement needs no part.js edit.

import { WW_EQUIPMENT } from './wwLayout.js'

/** The materials the equipment draws in (manifest `materials`). */
export const WW_EQUIPMENT_MATERIALS = []

/** The equipment's downloaded models and textures (manifest `assets`), each logged in ASSETS.md. */
export const WW_EQUIPMENT_ASSETS = []

/**
 * The equipment's rig.
 * In: nothing. Out: { links, joints, lamps }: the rig links, the rig joints (each with its `name`), and the lamp names.
 * Example: const rig = wwEquipmentRig(); rig.joints.map((j) => j.name) lists what wwDriveEquipment may set in ctx.joints.
 */
export function wwEquipmentRig() {
  const t301 = WW_EQUIPMENT.T301
  const [x0, x1, z0, z1] = t301.box
  return {
    links: [{ name: 'wwT301Block', shape: { kind: 'box', size: [x1 - x0, t301.top, z1 - z0] }, offset: [(x0 + x1) / 2, t301.top / 2, (z0 + z1) / 2] }],
    joints: [],
    lamps: [],
  }
}

/**
 * The equipment's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [...wwEquipmentGeometry(g), ...] } in ww.plant/part.js.
 */
export function wwEquipmentGeometry(g) {
  return []
}

/**
 * Move the equipment to follow the plant: water columns, impellers and couplings, valve indicators, air-scour bubbles,
 * running lamps.
 * In: ctx, the part's step context (ctx.joints, ctx.lamps); view, the physics' view of this step (§11.4: levelsM,
 * speeds, valves, running, airScour, backwashing). Out: nothing.
 * Example: wwDriveEquipment(ctx, view) once per step, after the physics.
 */
export function wwDriveEquipment(ctx, view) {}
