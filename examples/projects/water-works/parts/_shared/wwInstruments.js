// WTP-3 water treatment works: the field instruments of ww.plant (docs/wtp3/contract.md §6, §11.4). Owned by the
// piping and instruments agent (W4).
//
// SCAFFOLD STUB (W0): the interface of §11.4 with no instrument drawn yet. W4 replaces this file; ww.plant/part.js
// already calls every export, so the replacement needs no part.js edit. wwInstrumentRig and WW_INSTRUMENT_MATERIALS are
// additions to §11.4's list: an instrument's needle or indicator needs a rig joint, and its drawing a material.

/** The instruments' own params (display options), spread into ww.plant's params. */
export const WW_INSTRUMENT_PARAMS = {}

/** The instruments' downloaded models and textures (manifest `assets`). */
export const WW_INSTRUMENT_ASSETS = []

/** The materials the instruments draw in (manifest `materials`). */
export const WW_INSTRUMENT_MATERIALS = []

/** The names of the instruments' joints (needles, valve indicators), which the driver sets in ctx.joints. */
export const WW_INSTRUMENT_JOINTS = []

/** The names of the instruments' lamps (switch LEDs), which the driver sets in ctx.lamps. */
export const WW_INSTRUMENT_LAMPS = []

/**
 * The instruments' rig.
 * In: nothing. Out: { links, joints }: the rig links and the joint definitions named in WW_INSTRUMENT_JOINTS.
 * Example: rig() { return { links: [..., ...wwInstrumentRig().links], ... } } in ww.plant/part.js.
 */
export function wwInstrumentRig() {
  return { links: [], joints: [] }
}

/**
 * The instruments' drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwInstrumentGeometry(g)] } in ww.plant/part.js.
 */
export function wwInstrumentGeometry(g) {
  return []
}

/**
 * The instruments' driver: needles, indicators, LEDs and tag bubbles.
 * In: site, the layout the instruments seat by ({ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES } from wwLayout.js).
 * Out: { drive(ctx, tx, view) }, called once per step with tx, each §6.2 bare tag's reported value (what the PLC sees,
 * before test faults), and view, the physics' view of the step (§11.4).
 * Example: instruments ??= wwCreateInstrumentDriver(site); instruments.drive(ctx, tx, view)
 */
export function wwCreateInstrumentDriver(site) {
  return { drive(ctx, tx, view) {} }
}
