// Test fixture: a link part that carries values between two controllers (src/plc/multiPlcChecks.test.ts). Each
// controller has memory of its own, so a value passes from one to another only through a part like this one.

/** A tag param, read or written under the name it defaults to. */
const tagParam = (name, dir, stType) => ({ type: 'tag', dir, stType, default: name, label: name })

definePart({
  params: {
    permitIn: tagParam('PLC03::BW_PERMIT', 'in', 'BOOL'),
    permitOut: tagParam('PLC02::CW_ROOM', 'out', 'BOOL'),
    requestIn: tagParam('PLC02::BW_REQ', 'in', 'BOOL'),
    requestOut: tagParam('PLC03::BW_REQ_IN', 'out', 'BOOL'),
  },
  step(ctx) {
    const p = ctx.params
    ctx.writeTag(p.permitOut, ctx.readTag(p.permitIn))
    ctx.writeTag(p.requestOut, ctx.readTag(p.requestIn))
  },
})
