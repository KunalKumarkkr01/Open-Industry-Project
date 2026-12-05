// WTP-3 water treatment works: the hall round the plant inside the scene's building, and the control system's
// cabinets (docs/wtp3/contract.md §9, §11.4). It owns no physics and writes no tag. Its step reads the PLCs' outputs
// (alarms, commands, status) for the cabinet lamps and VFD keypads, and what each PLC reads (ctx.readPlcInput) for the
// HMIs' live values; docs/wtp3/layout.md lists every tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.hall --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's. The drawing is in ../_shared/wwHall.js (rack, floor, lights, safety, signs) and
// ../_shared/wwCabinets.js (the three line-ups and the remote I/O boxes).

import { WW_CAB_HMI_PERIOD_S, WW_CAB_MATERIALS, wwCabinetDisplays, wwCabinetLamps, wwCabinetsGeometry, wwCabinetsRig } from '../_shared/wwCabinets.js'
import { WW_HALL_MATERIALS, wwHallGeometry, wwHallRig } from '../_shared/wwHall.js'
import { WW_HALL } from '../_shared/wwLayout.js'

// the rigs, built once: the lamp names in the order the rig declares them
const WW_HALL_PART_RIG = wwHallRig()
const WW_CAB_PART_RIG = wwCabinetsRig()

// when the HMIs were last refreshed (sim seconds), so a noisy value redraws them about once a second
let wwHallLastHmiT = -Infinity

definePart({
  manifest: {
    id: 'ww.hall',
    name: 'WTP-3 Process Hall',
    category: 'Structure',
    materials: [...WW_HALL_MATERIALS, ...WW_CAB_MATERIALS],
    // the brushed stainless texture the galvanised and stainless materials sample (ASSETS.md: ambientCG Metal 009, CC0)
    assets: [{ id: 'wwHallTexMetal', mime: 'image/webp', file: 'assets/bc54b4db0869ee6de35e2b0f1bb7fbdc5f326d0eabee713d106325b3f2dc4d4f.webp' }],
  },
  lamps: [...WW_HALL_PART_RIG.lamps, ...WW_CAB_PART_RIG.lamps],
  params: {
    lightsOn: { type: 'boolean', default: true, label: 'Hall lights on', group: 'Hall', desc: "Lights the hall's LED high-bays and the MCCs' supply lamps." },
  },
  rig() {
    return {
      links: [...WW_HALL_PART_RIG.links, ...WW_CAB_PART_RIG.links],
      joints: [],
      bounds: { length: WW_HALL.x1 - WW_HALL.x0, width: WW_HALL.z1 - WW_HALL.z0, top: WW_HALL.eaveY, centerX: 0, centerZ: 0 },
    }
  },
  geometry(g) {
    return [...wwHallGeometry(g), ...wwCabinetsGeometry(g)]
  },
  step(ctx) {
    const lightsOn = ctx.params.lightsOn === true
    for (const name of WW_HALL_PART_RIG.lamps) ctx.setEmissive(name, lightsOn)
    const readTag = (n) => ctx.readTag(n)
    const readNumber = (n) => ctx.readNumber(n)
    const plcIn = (n) => ctx.readPlcInput(n)
    for (const [name, lit] of Object.entries(wwCabinetLamps(readTag, plcIn, lightsOn))) ctx.setEmissive(name, lit)
    if (ctx.simTime - wwHallLastHmiT < WW_CAB_HMI_PERIOD_S && ctx.simTime >= wwHallLastHmiT) return
    wwHallLastHmiT = ctx.simTime
    for (const [name, text] of Object.entries(wwCabinetDisplays(readTag, readNumber, plcIn))) ctx.display(name, text)
  },
})
