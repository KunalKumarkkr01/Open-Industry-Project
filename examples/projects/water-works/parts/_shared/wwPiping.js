// WTP-3 water treatment works: the pipework of ww.plant, drawn nozzle to nozzle from wwLayout.js's WW_NOZZLES
// (docs/wtp3/contract.md §11.4, docs/wtp3/piping.md). Owned by the piping and instruments agent (W4).
//
// SCAFFOLD STUB (W0): nothing drawn yet. W4 replaces this file; ww.plant/part.js already calls both exports, so the
// replacement needs no part.js edit. §11.4 names no export for this module: these two are the scaffold's, after
// WTP-B's pipingLinks and piping geometry.

/**
 * The pipework's rig links (solid to the walking pilot).
 * In: nothing. Out: { links }.
 * Example: rig() { return { links: [..., ...wwPipingRig().links], ... } } in ww.plant/part.js.
 */
export function wwPipingRig() {
  return { links: [] }
}

/**
 * The pipework's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwPipingGeometry(g)] } in ww.plant/part.js.
 */
export function wwPipingGeometry(g) {
  return []
}
