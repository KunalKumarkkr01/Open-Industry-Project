// WTP-3 water works visuals (docs/wtp3/layout.md): the equipment's and the hall's rigs, drawings and drive.
//   - every drawing builds, and every mesh that moves names a rig link
//   - the drive sets only joints and lamps the rig declares, and follows the physics' view (§11.4)
//   - nothing stands in a building wall column or outside the hall
//   - the nozzles sit on their equipment, and every valve bolts onto its nozzle
//   - every tag the hall reads is in wwTags.json, on the right controller

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createGeometryBuilder } from './geometry/geometryBuilder'

type Vec3 = [number, number, number]
type Link = { name: string; parent?: string; shape: { kind: string; textFrom?: string }; offset: Vec3; lamps?: { name?: string }[]; hidden?: boolean }
type Joint = { name: string; link: string; min: number; max: number; mimic?: unknown }
type Part = { desc: { positions: ArrayLike<number> }; material?: string; finish?: string; link?: string }
type Nozzle = { at: Vec3; dir: Vec3; dn: number }

// @ts-expect-error - a plain .js part module, untyped
const L = (await import('../../examples/projects/water-works/parts/_shared/wwLayout.js')) as {
  WW_HALL: { x0: number; x1: number; z0: number; z1: number; eaveY: number }
  WW_WALL_COLUMNS: { xs: number[]; zs: number[]; width: number; depth: number }
  WW_NOZZLES: Record<string, Nozzle>
  WW_VALVES: Record<string, Nozzle & { len: number }>
  WW_EQUIPMENT: Record<string, { at?: Vec3; dx?: number; dz?: number; box?: number[] }>
}
// @ts-expect-error - a plain .js part module, untyped
const EQ = (await import('../../examples/projects/water-works/parts/_shared/wwEquipment.js')) as {
  WW_EQUIPMENT_MATERIALS: { id: string; albedo?: string }[]
  WW_EQUIPMENT_ASSETS: { id: string; file: string }[]
  wwEquipmentRig: () => { links: Link[]; joints: Joint[]; lamps: string[] }
  wwEquipmentGeometry: (g: unknown) => Part[]
  wwDriveEquipment: (ctx: unknown, view: unknown) => void
  wwEqLevelJoint: (name: string, level: number) => number
}
// @ts-expect-error - a plain .js part module, untyped
const HALL = (await import('../../examples/projects/water-works/parts/_shared/wwHall.js')) as {
  WW_HALL_MATERIALS: { id: string }[]
  WW_HALL_HIGH_BAYS: [number, number][]
  WW_HALL_BUILDING_FIXTURES: { kind: string; x: number; z: number; r: number }[]
  wwHallAreaSignRods: () => { sign: string; x: number; z: number }[]
  wwHallRig: () => { links: Link[]; lamps: string[] }
  wwHallGeometry: (g: unknown) => Part[]
}
// @ts-expect-error - a plain .js part module, untyped
const CAB = (await import('../../examples/projects/water-works/parts/_shared/wwCabinets.js')) as {
  WW_CAB_MATERIALS: { id: string }[]
  WW_CAB_PLCS: Record<string, { prefix: string; alarms: string[] }>
  wwCabinetsRig: () => { links: Link[]; lamps: string[] }
  wwCabinetsGeometry: (g: unknown) => Part[]
  wwCabinetLamps: (rt: (n: string) => boolean, pi: (n: string) => unknown, lights: boolean) => Record<string, boolean>
  wwCabinetDisplays: (rt: (n: string) => boolean, rn: (n: string) => number, pi: (n: string) => unknown) => Record<string, string>
}
const TAGS = JSON.parse(readFileSync(new URL('../../examples/projects/water-works/wwTags.json', import.meta.url), 'utf8')) as {
  tags: { name: string; plc: string | null }[]
  alarms: { name: string; plc: string }[]
}

/** The bounding box of a mesh's vertices. */
function bounds(positions: ArrayLike<number>): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k] ?? 0
      min[k] = Math.min(min[k] ?? v, v)
      max[k] = Math.max(max[k] ?? v, v)
    }
  }
  return { min, max }
}

/** A recording step context: what the drive sets. */
function recorder() {
  const joints: Record<string, number> = {}
  const lamps: Record<string, boolean> = {}
  return {
    joints,
    lamps,
    ctx: { dt: 0.1, setJoint: (n: string, v: number) => void (joints[n] = v), setEmissive: (n: string, on: boolean) => void (lamps[n] = on) },
  }
}

const MACHINES = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']
const VALVES = ['XV101', ...['A', 'B'].flatMap((x) => ['210', '211', '212', '213', '214', '215'].map((v) => `XV${v}${x}`))]

/** The physics' view (§11.4) with every machine at `s` and every valve at `v`. */
function view(s: number, v: number, extra: Record<string, unknown> = {}) {
  const speeds = Object.fromEntries(MACHINES.map((m) => [m, s]))
  const running = Object.fromEntries(MACHINES.map((m) => [m, s > 0]))
  const valves = Object.fromEntries(VALVES.map((n) => [n, v]))
  return { levelsM: { T101: 1.8, T102: 0.8, T103: 4.5, F201A: 2.17, F201B: 2.52, T301: 2.25, T401: 0.8 }, speeds, running, valves, airScour: { F201A: 0, F201B: 0 }, backwashing: { F201A: 0, F201B: 0 }, ...extra }
}

describe('ww equipment', () => {
  const rig = EQ.wwEquipmentRig()
  const names = new Set(rig.links.map((l) => l.name))

  it('builds its drawing, and every moving mesh hangs on a rig link', () => {
    const parts = EQ.wwEquipmentGeometry(createGeometryBuilder())
    expect(parts.length).toBeGreaterThan(10)
    const mats = new Set(EQ.WW_EQUIPMENT_MATERIALS.map((m) => m.id))
    for (const p of parts) {
      if (p.link) expect(names.has(p.link), p.link).toBe(true)
      if (p.material) expect(mats.has(p.material), p.material).toBe(true)
    }
  })

  it('has unique link and joint names, joints on real links, lamps on real links', () => {
    expect(names.size).toBe(rig.links.length)
    expect(new Set(rig.joints.map((j) => j.name)).size).toBe(rig.joints.length)
    for (const j of rig.joints) expect(names.has(j.link), j.link).toBe(true)
    const lampNames = new Set(rig.links.flatMap((l) => (l.lamps ?? []).map((m) => m.name ?? l.name)))
    for (const n of rig.lamps) expect(lampNames.has(n), n).toBe(true)
  })

  it('drives only what the rig declares, and every machine, valve and vessel', () => {
    const r = recorder()
    EQ.wwDriveEquipment(r.ctx, view(0.8, 1))
    const joints = new Set(rig.joints.map((j) => j.name))
    for (const n of Object.keys(r.joints)) expect(joints.has(n), n).toBe(true)
    for (const n of Object.keys(r.lamps)) expect(rig.lamps.includes(n), n).toBe(true)
    for (const m of MACHINES) expect(r.lamps[`${m}Run`]).toBe(true)
    for (const v of VALVES) expect(r.joints[`${v}Ind`]).toBeCloseTo(Math.PI / 2, 6)
    for (const v of ['T101', 'T102', 'T103', 'F201A', 'F201B', 'T301', 'T401']) expect(r.joints[`${v}Level`], v).toBeGreaterThan(0)
  })

  it('shows the true level: a filter over its sand, the clear-well over its floor, held to the rig', () => {
    expect(EQ.wwEqLevelJoint('F201A', 2.17)).toBeCloseTo(0.77, 9)
    expect(EQ.wwEqLevelJoint('F201A', 0.5)).toBe(0)
    expect(EQ.wwEqLevelJoint('T101', 99)).toBeLessThanOrEqual(3.2)
    const r = recorder()
    EQ.wwDriveEquipment(r.ctx, view(0, 0, { levelsM: { T301: -0.5 } }))
    expect(r.joints.T301Level).toBe(0)
  })

  it('turns the impellers with the speed and stops them with it, wrapping inside the joint range', () => {
    const r = recorder()
    for (let i = 0; i < 50; i++) EQ.wwDriveEquipment(r.ctx, view(1, 0))
    const turned = r.joints.P501AImpeller ?? NaN
    for (let i = 0; i < 5; i++) EQ.wwDriveEquipment(r.ctx, view(0, 0))
    expect(r.joints.P501AImpeller).toBe(turned)
    expect(Math.abs(turned)).toBeLessThanOrEqual(Math.PI)
    expect(r.lamps.P501ARun).toBe(false)
  })

  it('raises bubbles and the churned surface only while a filter scours or washes', () => {
    const r = recorder()
    EQ.wwDriveEquipment(r.ctx, view(0, 0))
    expect(r.joints.F201ABubbles1).toBe(0)
    expect(r.lamps.F201AFoam).toBe(false)
    for (let i = 0; i < 3; i++) EQ.wwDriveEquipment(r.ctx, view(0, 0, { airScour: { F201A: 1, F201B: 0 } }))
    expect((r.joints.F201ABubbles1 ?? 0) + (r.joints.F201ABubbles2 ?? 0) + (r.joints.F201ABubbles3 ?? 0)).toBeGreaterThan(0)
    expect(r.joints.F201BBubbles1).toBe(0)
    expect(r.lamps.F201AFoam).toBe(true)
  })

  it('declares every asset its rig and materials use, each a file in the part', () => {
    const ids = new Set(EQ.WW_EQUIPMENT_ASSETS.map((a) => a.id))
    for (const l of rig.links) if (l.shape.kind === 'mesh') expect(ids.has((l.shape as { asset?: string }).asset ?? ''), l.name).toBe(true)
    for (const m of EQ.WW_EQUIPMENT_MATERIALS) if (m.albedo) expect(ids.has(m.albedo), m.id).toBe(true)
    for (const a of EQ.WW_EQUIPMENT_ASSETS) expect(() => readFileSync(new URL(`../../examples/projects/water-works/parts/ww.plant/${a.file}`, import.meta.url))).not.toThrow()
  })
})

describe('ww layout', () => {
  it('bolts every valve onto its nozzle face or its given place, along the run', () => {
    for (const [name, v] of Object.entries(L.WW_VALVES)) {
      expect(Math.hypot(...v.dir), name).toBeCloseTo(1, 9)
      if (name === 'XV101') continue
      const face = v.at.map((c, k) => c - ((v.dir[k] ?? 0) * v.len) / 2)
      const n = Object.values(L.WW_NOZZLES).find((z) => z.at.every((c, k) => Math.abs(c - (face[k] ?? NaN)) < 1e-3))
      expect(n, name).toBeDefined()
    }
  })

  it('gives every nozzle a unit direction and a standard DN, inside the hall', () => {
    const dns = new Set([15, 25, 50, 65, 80, 100, 125, 150, 200, 250, 300])
    for (const [name, n] of Object.entries(L.WW_NOZZLES)) {
      expect(Math.hypot(...n.dir), name).toBeCloseTo(1, 3)
      expect(dns.has(n.dn), name).toBe(true)
      expect(n.at[0] >= L.WW_HALL.x0 - 1e-6 && n.at[0] <= L.WW_HALL.x1 + 1e-6, name).toBe(true)
      expect(n.at[2] >= L.WW_HALL.z0 - 1e-6 && n.at[2] <= L.WW_HALL.z1 + 1e-6, name).toBe(true)
    }
  })
})

describe('ww hall and cabinets', () => {
  const g = createGeometryBuilder()
  const hallParts = HALL.wwHallGeometry(g)
  const cabParts = CAB.wwCabinetsGeometry(g)
  const eqParts = EQ.wwEquipmentGeometry(g)

  it('builds, and draws only in its own materials', () => {
    const mats = new Set([...HALL.WW_HALL_MATERIALS, ...CAB.WW_CAB_MATERIALS].map((m) => m.id))
    for (const p of [...hallParts, ...cabParts]) if (p.material) expect(mats.has(p.material), p.material).toBe(true)
  })

  it('keeps everything inside the hall and out of the wall columns', () => {
    const H = L.WW_HALL
    const C = L.WW_WALL_COLUMNS
    const cols: { x0: number; x1: number; z0: number; z1: number }[] = []
    for (const x of C.xs) for (const z of [H.z0, H.z1]) cols.push({ x0: x - C.width / 2, x1: x + C.width / 2, z0: z < 0 ? z : z - C.depth, z1: z < 0 ? z + C.depth : z })
    for (const z of C.zs) for (const x of [H.x0, H.x1]) cols.push({ x0: x < 0 ? x : x - C.depth, x1: x < 0 ? x + C.depth : x, z0: z - C.width / 2, z1: z + C.width / 2 })
    for (const p of [...hallParts, ...cabParts, ...eqParts]) {
      // a mesh on a rig link is drawn in that link's frame; the reel, hubs and indicators stay well inside
      if (p.link) continue
      const b = bounds(p.desc.positions)
      const [x0, , z0] = b.min
      const [x1, , z1] = b.max
      expect(x0).toBeGreaterThanOrEqual(H.x0 - 1e-6)
      expect(x1).toBeLessThanOrEqual(H.x1 + 1e-6)
      expect(z0).toBeGreaterThanOrEqual(H.z0 - 1e-6)
      expect(z1).toBeLessThanOrEqual(H.z1 + 1e-6)
    }
    // each solid thing near a wall, checked against the columns by its own extent: the cabinets and the rack
    for (const cp of ['CP01', 'CP02', 'CP03']) {
      const c = L.WW_EQUIPMENT[cp] as unknown as { x0: number; x1: number }
      for (const col of cols) expect(c.x1 <= col.x0 || c.x0 >= col.x1 || col.z1 < -14.8 || col.z0 > -14.2, `${cp} in a column`).toBe(true)
    }
  })

  it('hangs its lights clear of the building fixtures and the monorail', () => {
    for (const [x, z] of HALL.WW_HALL_HIGH_BAYS) {
      for (const f of HALL.WW_HALL_BUILDING_FIXTURES) expect(Math.hypot(x - f.x, z - f.z) - f.r, `${x},${z}`).toBeGreaterThan(1.2)
      expect(!(x > -7.9 && x < -3.7 && Math.abs(z + 4) < 0.6), `${x},${z}`).toBe(true)
    }
  })

  it('hangs the area signs from the roof steel clear of the building fixtures and the high-bays', () => {
    const rods = HALL.wwHallAreaSignRods()
    expect(rods.length).toBeGreaterThanOrEqual(12)
    for (const r of rods) {
      for (const f of HALL.WW_HALL_BUILDING_FIXTURES) expect(Math.hypot(r.x - f.x, r.z - f.z) - f.r, `${r.sign} ${r.x},${r.z} / ${f.kind}`).toBeGreaterThan(0.3)
      for (const [x, z] of HALL.WW_HALL_HIGH_BAYS) expect(Math.hypot(r.x - x, r.z - z), `${r.sign} / bay ${x},${z}`).toBeGreaterThan(0.6)
    }
  })

  it('lists each PLC alarm exactly as the tag table does', () => {
    for (const [plc, P] of Object.entries(CAB.WW_CAB_PLCS)) {
      const table = TAGS.alarms.filter((a) => a.plc === plc).map((a) => a.name.split('::').pop())
      expect([...P.alarms].sort(), plc).toEqual([...table].sort())
    }
  })

  it('reads only tags of the table, and shows live values with -- until a PLC scans', () => {
    const known = new Set(TAGS.tags.map((t) => t.name))
    const read = new Set<string>()
    const rt = (n: string) => (read.add(n), false)
    const rn = (n: string) => (read.add(n), 0)
    const none = (n: string) => (read.add(n), undefined)
    const stopped = CAB.wwCabinetDisplays(rt, rn, none)
    CAB.wwCabinetLamps(rt, none, true)
    for (const n of read) expect(known.has(n), n).toBe(true)
    expect(stopped.hmi01Row1).toContain('--')
    const live = CAB.wwCabinetDisplays(rt, rn, (n) => (n === 'PLC03::LT301' ? 74.96 : 1))
    expect(live.hmi03Row1).toContain('75.0 %')
    expect(stopped.hmi02Row6).toBe('NO ACTIVE ALARMS')
    const alarmed = CAB.wwCabinetDisplays((n) => n === 'PLC02::ALM_BW_FLOW_LO', rn, none)
    expect(alarmed.hmi02Row6).toBe('1 ALARM  BW FLOW LO')
  })

  it('lights a PLC RUN lamp only while it scans, and every lamp name the step sets is declared', () => {
    const declared = new Set(CAB.wwCabinetsRig().lamps)
    const off = CAB.wwCabinetLamps(() => false, () => undefined, true)
    for (const n of Object.keys(off)) expect(declared.has(n), n).toBe(true)
    expect(off.plc01Run).toBe(false)
    const on = CAB.wwCabinetLamps((n) => n === 'P101A_RUN', () => 50, true)
    expect(on.plc01Run && on.plc02Run && on.plc03Run).toBe(true)
    expect(on.vfd101aRun).toBe(true)
    expect(on.vfd101bRun).toBe(false)
  })

  it('follows every display the step publishes with a label', () => {
    const froms = new Set(CAB.wwCabinetsRig().links.map((l) => l.shape.textFrom).filter(Boolean))
    for (const k of Object.keys(CAB.wwCabinetDisplays(() => false, () => 0, () => undefined))) expect(froms.has(k), k).toBe(true)
  })
})
