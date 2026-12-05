// Test fixture: one process part with tags on three simulated controllers (src/plc/multiPlcChecks.test.ts).
// It publishes a level to each controller and reads one run command from each.

/** A tag param, read or written under the name it defaults to. */
const tagParam = (name, dir, stType) => ({ type: 'tag', dir, stType, default: name, label: name })

const START_LEVEL = 50
const FILL_RATE = 0.5
const DRAIN_RATE = 1

let state = null
definePart({
  manifest: { id: 'mplc.plant', name: 'Multi-PLC fixture plant', category: 'Equipment' },
  params: {
    LT101: tagParam('LT101', 'out', 'REAL'),
    DPT201: tagParam('PLC02::DPT201', 'out', 'REAL'),
    LT301: tagParam('PLC03::LT301', 'out', 'REAL'),
    P101_RUN: tagParam('P101_RUN', 'in', 'BOOL'),
    P202_RUN: tagParam('PLC02::P202_RUN', 'in', 'BOOL'),
    P301_RUN: tagParam('PLC03::P301_RUN', 'in', 'BOOL'),
  },
  rig() {
    return { links: [{ name: 'body', shape: { kind: 'box', size: [0.5, 0.5, 0.5] }, offset: [0, 0.25, 0] }], joints: [], bounds: { length: 0.5, width: 0.5, top: 0.5, bottom: 0 } }
  },
  step(ctx) {
    const p = ctx.params
    if (!state) state = { level: START_LEVEL }
    const draining = ctx.readTag(p.P101_RUN) || ctx.readTag(p.P202_RUN) || ctx.readTag(p.P301_RUN)
    state.level = draining ? Math.max(0, state.level - DRAIN_RATE * ctx.dt) : state.level + FILL_RATE * ctx.dt
    ctx.writeNumber(p.LT101, state.level)
    ctx.writeNumber(p.DPT201, state.level / 100)
    ctx.writeNumber(p.LT301, state.level)
  },
})
