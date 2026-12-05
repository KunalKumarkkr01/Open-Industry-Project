// WTP-3 water treatment works: the hall round the plant inside the scene's building, and the control system's
// cabinets (docs/wtp3/contract.md §9, §11.4). It owns no physics and writes no tag. Its step may read only PLC outputs
// (alarms, commands, status) for the cabinet lamps and the HMI text; docs/wtp3/layout.md lists them.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.hall --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's.
//
// SCAFFOLD STUB (W0): empty. A part needs one rig link, so it has a small hidden marker at the origin. The visuals
// agent (W3) replaces this file with the hall (wwHall.js) and the cabinets (wwCabinets.js).

definePart({
  manifest: { id: 'ww.hall', name: 'WTP-3 Process Hall', category: 'Structure' },
  params: {},
  rig() {
    return {
      links: [{ name: 'wwHallOrigin', shape: { kind: 'box', size: [0.1, 0.1, 0.1] }, offset: [0, 0.05, 0], hidden: true }],
      joints: [],
      bounds: { length: 0.1, width: 0.1, top: 0.1, centerX: 0, centerZ: 0 },
    }
  },
  step(ctx) {},
})
