// WTP-3 water treatment works: one PLC-to-PLC link (docs/wtp3/contract.md §8.1). Each controller has memory of its
// own, so a value passes from one to another only through a part like this one: it reads the source controller's
// VAR_OUTPUT and writes the destination's VAR_INPUT, every physics step. A value therefore crosses in about one task
// period (0.1 s), as over a 100 ms PROFINET I-Device exchange. A `commsLoss` fault on the placement drops the link.
//
// Three placements: link12, link13 and link23. In each, side A is the lower-numbered PLC. Each has eight BOOL and
// eight REAL channels per direction (bAtoB1..8, bBtoA1..8, rAtoB1..8, rBtoA1..8), each with an In tag (the source's
// TX_ output) and an Out tag (the destination's RX input). The assignments are §8.2's, set on the placements in
// scene.json and listed in wwTags.json `links`; unused channels are blank.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.link --force` writes
// manifest.json and behavior.js beside it.

// [channel group, ST type, label]
const WW_LINK_GROUPS = [
  ['bAtoB', 'BOOL', 'BOOL, A to B'],
  ['bBtoA', 'BOOL', 'BOOL, B to A'],
  ['rAtoB', 'REAL', 'REAL, A to B'],
  ['rBtoA', 'REAL', 'REAL, B to A'],
]
const WW_LINK_CHANNELS = 8

/**
 * The link's channel params: an In and an Out tag param per channel, blank by default.
 * In: nothing. Out: the params object. Example: params.rBtoA2In is PLC02::TX_FLOW_LIMIT on link12 (§8.2).
 */
function wwLinkParams() {
  const out = {}
  for (const [group, stType, label] of WW_LINK_GROUPS) {
    for (let i = 1; i <= WW_LINK_CHANNELS; i++) {
      out[`${group}${i}In`] = { type: 'tag', dir: 'in', stType, default: '', label: `${group}${i} in`, group: `Channels/${group}`, desc: `Channel ${i} (${label}): the source controller's TX_ output.` }
      out[`${group}${i}Out`] = { type: 'tag', dir: 'out', stType, default: '', label: `${group}${i} out`, group: `Channels/${group}`, desc: `Channel ${i} (${label}): the destination controller's RX input.` }
    }
  }
  return out
}

definePart({
  manifest: { id: 'ww.link', name: 'WTP-3 PLC-to-PLC link', category: 'Equipment' },
  params: wwLinkParams(),
  rig() {
    // a small network switch inside the cabinet
    return {
      links: [{ name: 'wwLinkSwitch', shape: { kind: 'box', size: [0.2, 0.05, 0.12] }, offset: [0, 0.025, 0] }],
      joints: [],
      bounds: { length: 0.2, width: 0.12, top: 0.05, bottom: 0 },
    }
  },
  step(ctx) {
    const p = ctx.params
    for (const [group, stType] of WW_LINK_GROUPS) {
      for (let i = 1; i <= WW_LINK_CHANNELS; i++) {
        const from = p[`${group}${i}In`]
        const to = p[`${group}${i}Out`]
        if (!from || !to) continue
        if (stType === 'BOOL') ctx.writeTag(to, ctx.readTag(from) === true)
        else ctx.writeNumber(to, ctx.readNumber(from))
      }
    }
  },
})
