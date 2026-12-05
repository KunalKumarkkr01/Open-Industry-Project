// examples/projects/water-treatment/parts/_shared/wtpEnvironment.js and wtpCabinets.js: the WTP-B process hall and
// its control cabinets (the wtp.hall part). These pin what the hall promises the rest of the project: that it stands
// where the plant is, that the cabinets' lamps and HMI follow the PLC's tags, and that docs/wtp/plant-layout.md wires
// every contract tag exactly once (the instrument tag plates take their I/O points from that table).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildingEaveHeight } from './types'
import type { BuildingParams } from './types'
import { PORTAL_RAFTER_FLANGE, portalDeckUnderside, portalFrameXs, portalRafterUnderside } from './building/buildingRoof'

interface Layout { T301_X: number; T301_Z: number; SKID_X: number; SKID_Z: number; SLAB: { x0: number; x1: number; z0: number; z1: number } }
interface Env {
  ENV_HALL: { cx: number; cz: number; x0: number; x1: number; z0: number; z1: number; eave: number; trussY: number }
  ENV_BAY_Y: number
  ENV_ROOF: { halfWidth: number; slope: number; deck: number; rafterX: number; flange: number }
  envHangY: (x: number, z: number) => number
  ENV_PLANT: { slab: { x0: number; x1: number; z0: number; z1: number }; t301: { x: number; z: number; ro: number; roof: number; ladderX: number }; skid: { x: number; z: number } }
}
interface Cab {
  CAB_LATCHED_ALARMS: string[]
  cabinetLampStates: (readTag: (n: string) => boolean, supplyOn: boolean) => Record<string, boolean>
  cabinetHmiLines: (readNumber: (n: string) => number, readTag: (n: string) => boolean) => Record<string, string>
  cabinetsRig: () => { links: { name: string; shape: { kind: string; textFrom?: string } }[]; lamps: string[] }
}

// @ts-expect-error - a plain .js part module, untyped
const V = (await import('../../examples/projects/water-treatment/parts/_shared/wtpVisuals.js')) as { PLANT_LAYOUT: Layout }
// @ts-expect-error - a plain .js part module, untyped
const W = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPhysics.js')) as { WTP: { T301_AREA_M2: number; T301_HEIGHT_M: number } }
// @ts-expect-error - a plain .js part module, untyped
const E = (await import('../../examples/projects/water-treatment/parts/_shared/wtpEnvironment.js')) as Env
// @ts-expect-error - a plain .js part module, untyped
const C = (await import('../../examples/projects/water-treatment/parts/_shared/wtpCabinets.js')) as Cab

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

describe('the hall stands where the plant is', () => {
  it("copies the plant's slab, T-301 and skid positions exactly", () => {
    const L = V.PLANT_LAYOUT
    const P = E.ENV_PLANT
    for (const k of ['x0', 'x1', 'z0', 'z1'] as const) expect(P.slab[k]).toBeCloseTo(L.SLAB[k], 6)
    expect(P.t301.x).toBeCloseTo(L.T301_X, 6)
    expect(P.t301.z).toBeCloseTo(L.T301_Z, 6)
    expect(P.skid.x).toBeCloseTo(L.SKID_X, 6)
    expect(P.skid.z).toBeCloseTo(L.SKID_Z, 6)
    // T-301's outer radius and roof top, as wtpVisuals.js derives them from WTP
    const r = Math.sqrt(W.WTP.T301_AREA_M2 / Math.PI)
    expect(P.t301.ro).toBeCloseTo(r + Math.min(0.2, Math.max(0.03, r * 0.08)), 6)
    expect(P.t301.roof).toBeCloseTo(0.3 + W.WTP.T301_HEIGHT_M + 0.18, 6)
  })

  it('matches the building in the scene, with walkways round the slab and headroom over T-301', () => {
    const scene = JSON.parse(read('examples/projects/water-treatment/scene.json')) as { parts: { type: string; packageId?: string; position: number[]; rotationY: number; params: BuildingParams }[] }
    const bld = scene.parts.find((p) => p.type === 'building')!
    const hall = scene.parts.find((p) => p.packageId === 'wtp.hall')!
    const plant = scene.parts.find((p) => p.packageId === 'wtp.plant')!
    const H = E.ENV_HALL
    expect(bld.position).toEqual([H.cx, 0, H.cz])
    expect(hall.position).toEqual(plant.position)
    expect(hall.rotationY).toBe(plant.rotationY)
    // the inside faces of 10 m sections with 0.4 m walls
    expect(H.x0).toBeCloseTo(H.cx - (bld.params.lengthSections * 10) / 2 + 0.2, 6)
    expect(H.z1).toBeCloseTo(H.cz + (bld.params.widthSections * 10) / 2 - 0.2, 6)
    const s = E.ENV_PLANT.slab
    for (const gap of [s.x0 - H.x0, H.x1 - s.x1, s.z0 - H.z0, H.z1 - s.z1]) expect(gap).toBeGreaterThanOrEqual(1.5)
    // the hall's eave and roof are the building's low portal roof, and the high-bays hang between T-301's roof rail and
    // the rafters
    const eave = buildingEaveHeight(bld.params)
    expect(H.eave).toBe(eave)
    expect(bld.params.roofStyle).toBe('portal')
    expect(bld.rotationY).toBe(0)
    const railTop = E.ENV_PLANT.t301.roof + 1.1
    expect(eave - railTop).toBeGreaterThanOrEqual(1.4)
    expect(E.ENV_BAY_Y - railTop).toBeGreaterThanOrEqual(0.6)
    expect(E.ENV_BAY_Y).toBeGreaterThanOrEqual(6)
    expect(E.ENV_BAY_Y).toBeLessThanOrEqual(6.5)
    expect(eave - E.ENV_BAY_Y).toBeGreaterThanOrEqual(0.5)
    expect(E.ENV_ROOF.halfWidth).toBe((bld.params.widthSections * 10) / 2)
    expect(E.ENV_ROOF.flange).toBe(PORTAL_RAFTER_FLANGE)
    expect(portalFrameXs(bld.params.lengthSections).map((x) => x + H.cx)).toContain(E.ENV_ROOF.rafterX)
  })

  it("hangs the high-bays from the portal roof's rafters and sheeting, where the building draws them", () => {
    const scene = JSON.parse(read('examples/projects/water-treatment/scene.json')) as { parts: { type: string; params: BuildingParams }[] }
    const bld = scene.parts.find((p) => p.type === 'building')!
    const H = E.ENV_HALL
    // under the centre rafter a light hangs from its bottom flange; elsewhere from the sheeting's underside
    for (const z of [-3.2, 2.6, 8.4, H.z0, H.z1]) {
      const local = z - H.cz
      expect(E.envHangY(E.ENV_ROOF.rafterX, z)).toBeCloseTo(portalRafterUnderside(bld.params, local), 6)
      expect(E.envHangY(-5.6, z)).toBeCloseTo(portalDeckUnderside(bld.params, local), 6)
    }
    // the hall's top is the sheeting's underside over the ridge, the highest a hanger reaches
    expect(H.trussY).toBeCloseTo(portalDeckUnderside(bld.params, 0), 6)
  })
})

describe('the cabinet lamps and HMI read the PLC tags', () => {
  const tags = (on: string[]) => (n: string) => on.includes(n)
  it('lights RUN and COMMS while running and FAULT only on a latched alarm', () => {
    const quiet = C.cabinetLampStates(tags([]), true)
    expect(quiet.plcRun && quiet.plcComms && quiet.rio1Run && quiet.rio2Comms).toBe(true)
    expect(quiet.plcFault || quiet.vfdFault || quiet.rio1Fault || quiet.rio2Fault).toBe(false)
    for (const alarm of C.CAB_LATCHED_ALARMS) expect(C.cabinetLampStates(tags([alarm]), true).plcFault).toBe(true)
    // a standing alarm that does not latch (a low level) leaves the FAULT lamp dark
    expect(C.cabinetLampStates(tags(['ALM_LT101_LL']), true).plcFault).toBe(false)
    expect(C.cabinetLampStates(tags(['ALM_P101_TRIP']), true).vfdFault).toBe(true)
    expect(C.cabinetLampStates(tags(['ALM_XV202_FAIL']), true).rio1Fault).toBe(true)
    expect(C.cabinetLampStates(tags(['ALM_AIT301_FAULT']), true).rio2Fault).toBe(true)
    expect(C.cabinetLampStates(tags(['ALM_AIT301_FAULT']), true).rio1Fault).toBe(false)
  })

  it('follows the run commands and the supply', () => {
    const s = C.cabinetLampStates(tags(['P101_RUN', 'P302_RUN']), false)
    expect([s.vfdRun, s.mccP202Run, s.mccP302Run, s.mccSupply]).toEqual([true, false, true, false])
  })

  it('declares a rig lamp for every state it sets, and an HMI label for every line it publishes', () => {
    const rig = C.cabinetsRig()
    expect(Object.keys(C.cabinetLampStates(tags([]), true)).sort()).toEqual([...rig.lamps].sort())
    const lines = C.cabinetHmiLines(() => 0, tags([]))
    const followed = rig.links.map((l) => l.shape.textFrom).filter(Boolean)
    expect(Object.keys(lines).sort()).toEqual([...followed].sort())
  })

  it('shows the commands, setpoints, backwash and standing alarms', () => {
    const num = (n: string) => ({ P101_SPEED_SP: 71.6, P302_SPEED_SP: 28 })[n] ?? 0
    const lines = C.cabinetHmiLines(num, tags(['P101_RUN', 'XV201_OPEN', 'BACKWASH_ACTIVE', 'ALM_LT301_HH', 'ALM_P101_VIB_HI']))
    expect(lines.hmiPumps).toBe('P-101 RUN 72 %    P-202 STOP')
    expect(lines.hmiValves).toBe('XV-101 SHUT  XV-201 OPEN  XV-202 SHUT')
    expect(lines.hmiFilter).toBe('F-201 BACKWASH IN PROGRESS')
    expect(lines.hmiStatus).toBe('2 ALARMS: LT301_HH')
    expect(C.cabinetHmiLines(num, tags([])).hmiStatus).toBe('NO ACTIVE ALARMS')
  })
})

describe('docs/wtp/plant-layout.md I/O map', () => {
  it('wires every contract tag of the plant exactly once, to a cabinet the hall draws', () => {
    // the tags the plant and the PLC exchange, from the program's I/O declarations: transmitters and feedbacks in,
    // commands out; not the quality bits, RESET, or the PLC's own alarms and status
    const program = read('examples/projects/water-treatment/plc/program.st')
    const blocks = [...program.matchAll(/VAR_(?:INPUT|OUTPUT)\s([\s\S]*?)END_VAR/g)].map((m) => m[1] ?? '').filter((b) => /\b(LT101|XV101_OPEN) :/.test(b))
    const names = blocks.flatMap((b) => [...b.matchAll(/^\s*(\w+) :/gm)].map((m) => m[1] ?? ''))
    const contract = names.filter((n) => !n.endsWith('_Q') && n !== 'RESET' && !n.startsWith('ALM_') && n !== 'BACKWASH_ACTIVE').sort()
    expect(contract).toHaveLength(29)
    const rows = read('docs/wtp/plant-layout.md').split('\n').filter((l) => /^\| [A-Z0-9_]+ \| .* \| (AI|AO|DI|DO|PN) \|/.test(l))
    const mapped = rows.map((l) => (l.split('|')[1] ?? '').trim())
    expect([...mapped].sort()).toEqual(contract)
    for (const l of rows) expect(l.split('|')[4]).toMatch(/PLC-01|VFD-101|MCC-01|RIO-01|RIO-02/)
  })
})
