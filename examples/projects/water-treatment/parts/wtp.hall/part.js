// WTP-B process hall: what stands round the plant inside the scene's building, and the control system's cabinets
// (docs/wtp/plant-layout.md). It owns no physics and writes no tag. Its step only reads tags that already exist, the
// PLC's outputs (its commands, alarms and status: the only tags a part can read), to light the cabinets' lamps and
// fill the HMI.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.hall` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, like wtp.plant, so its local
// metres are the plant's.
//
// The drawing is in ../_shared/wtpEnvironment.js (rack, cable ladders, floor paint, lights, T-301's roof rail,
// safety equipment and signs) and ../_shared/wtpCabinets.js (the PLC / VFD / MCC line-up and the remote I/O boxes).

import { ENV_HALL, ENV_MATERIALS, environmentGeometry, environmentRig } from '../_shared/wtpEnvironment.js'
import { cabinetHmiLines, cabinetLampStates, cabinetsGeometry, cabinetsRig } from '../_shared/wtpCabinets.js'

// the lamp names, in the order the rig declares them: the high-bays, then the cabinets
const HALL_LAMPS = [...environmentRig().lamps, ...cabinetsRig().lamps]
const HALL_BAY_LAMPS = environmentRig().lamps

definePart({
  manifest: {
    id: 'wtp.hall',
    name: 'WTP-B Process Hall',
    category: 'Structure',
    materials: ENV_MATERIALS,
    // the brushed stainless texture the galvanised and stainless materials sample (ASSETS.md: ambientCG Metal 009, CC0)
    assets: [{ id: 'texStainless', mime: 'image/webp', file: 'assets/bc54b4db0869ee6de35e2b0f1bb7fbdc5f326d0eabee713d106325b3f2dc4d4f.webp' }],
  },
  lamps: HALL_LAMPS,
  params: {
    lightsOn: { type: 'boolean', default: true, label: 'Hall lights on', group: 'Hall', desc: 'Lights the LED high-bays and MCC-01\'s SUPPLY lamp.' },
  },
  rig() {
    const env = environmentRig()
    const cab = cabinetsRig()
    return {
      links: [...env.links, ...cab.links],
      joints: [],
      bounds: { length: ENV_HALL.x1 - ENV_HALL.x0, width: ENV_HALL.z1 - ENV_HALL.z0, top: ENV_HALL.trussY, centerX: ENV_HALL.cx, centerZ: ENV_HALL.cz },
    }
  },
  geometry(g) {
    return [...environmentGeometry(g), ...cabinetsGeometry(g)]
  },
  step(ctx) {
    const on = ctx.params.lightsOn === true
    for (const name of HALL_BAY_LAMPS) ctx.setEmissive(name, on)
    const lamps = cabinetLampStates((n) => ctx.readTag(n), on)
    for (const [name, lit] of Object.entries(lamps)) ctx.setEmissive(name, lit)
    const lines = cabinetHmiLines((n) => ctx.readNumber(n), (n) => ctx.readTag(n))
    for (const [name, text] of Object.entries(lines)) ctx.display(name, text)
  },
})
