// Test fixture: a link part that carries values between two controllers (src/plc/multiPlcChecks.test.ts). Each
// controller has memory of its own, so a value passes from one to another only through a part like this one.

/** A tag param, read or written under the name it defaults to. */
const tagParam = (name, dir, stType) => ({ type: 'tag', dir, stType, default: name, label: name })

definePart({
  manifest: { id: 'mplc.link', name: 'Multi-PLC fixture link', category: 'Equipment' },
  params: {
    permitIn: tagParam('PLC03::BW_PERMIT', 'in', 'BOOL'),
    permitOut: tagParam('PLC02::CW_ROOM', 'out', 'BOOL'),
    requestIn: tagParam('PLC02::BW_REQ', 'in', 'BOOL'),
    requestOut: tagParam('PLC03::BW_REQ_IN', 'out', 'BOOL'),
  },
  rig() {
    return { links: [{ name: 'body', shape: { kind: 'box', size: [0.2, 0.2, 0.2] }, offset: [0, 0.1, 0] }], joints: [], bounds: { length: 0.2, width: 0.2, top: 0.2, bottom: 0 } }
  },
  step(ctx) {
    const p = ctx.params
    ctx.writeTag(p.permitOut, ctx.readTag(p.permitIn))
    ctx.writeTag(p.requestOut, ctx.readTag(p.requestIn))
  },
})
