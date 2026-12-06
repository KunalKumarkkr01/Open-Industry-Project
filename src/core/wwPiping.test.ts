// examples/projects/water-works/parts/_shared/wwPiping.js and wwInstruments.js: the WTP-3 works' pipework and field
// instruments, checked against docs/wtp3/contract.md and docs/wtp3/piping.md. The pipework as a pipefitter installs it:
// every line ends on its nozzle with a bolted flange, runs orthogonally, keeps clear of the walkways, the wall columns
// and the doors, is sized for its flow, is supported, and sends unfiltered water only to the drain. The instruments as
// the contract wires them: every transmitter and switch of wwTags.json has a bubble with its I/O point, and a bubble
// shows what its PLC reads, BAD and a red rim included.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type V3 = [number, number, number]
interface Run { id: string; service: string; dn: number; mat: string; pts: V3[]; gaps: [V3, V3][]; pvc?: boolean; from?: string | null; to?: string | null; valve?: string; bendR?: Record<number, number> }
interface Side { draw: boolean; dn: number; D: number; back: number }
interface Joint { c: V3; a: V3; A: Side; B: Side; kind: string; pcd: number; bolts: number; bolt: number }
interface Item { kind: string; tag: string; run: string; c: V3; d: V3; dn: number; lay: number; stem: V3; top?: V3; onNozzle?: boolean; pipeFace?: V3 }
interface Support { run: string; c: V3; dn: number; base?: number }
interface Reducer { from: V3; to: V3; rs: number; rl: number; small: number; large: number; eccentric: number }
interface Plan {
  runs: Run[]
  joints: Joint[]
  items: Item[]
  reducers: Reducer[]
  stands: Support[]
  brackets: (Support & { w: V3; dist: number; post?: boolean })[]
  legsUnder: Support[]
  smallValves: { run: string; c: V3; dir: number }[]
  markers: { run: string; c: V3; n: V3 }[]
  gullies: { run: string; c: V3; kind: string }[]
  anchors: Record<string, { c: V3; od?: number; surface?: string; axis?: string; dn?: number; lay?: number }>
}
interface Spec { od: number; flange?: number; t?: number; hubLen?: number; elbowR: number; span: number; pvc?: boolean }
interface Nozzle { at: V3; dir: V3; dn: number }
interface Link { name: string; shape: { kind: string; text?: string; textFrom?: string }; offset: V3; showParam?: string; lamps?: { name: string; emissive: number[]; offColor?: number[] }[] }
interface Piping {
  WW_PIPE_DN: Record<number, Spec>
  WW_PROVISIONAL_NOZZLES: Record<string, Nozzle>
  WW_REQUESTED_NOZZLES: string[]
  wwValve: (tag: string) => { at: V3; dir: V3; dn: number; len: number }
  WW_PIPING_MATERIALS: { id: string }[]
  wwNozzle: (n: string) => Nozzle
  wwPipingPlan: () => Plan
  wwPipeLegs: (pts: V3[], R: number, bendR?: Record<number, number>) => { straights: [V3, V3][]; arcs: { at: V3; d: number }[] }
  wwPipingRig: () => { links: Link[] }
  wwPipingGeometry: (g: unknown) => { material: string; instances?: unknown[] }[]
  wwEccentricRise: (l: number, s: number) => number
}
interface Instrument { id: string; tag: string; kind: string; io: string[]; value: (s: Record<string, unknown>) => string }
interface Instruments {
  WW_IO: Record<string, [string, string]>
  WW_INSTRUMENT_LIST: Instrument[]
  WW_INSTRUMENT_PARAMS: Record<string, { type: string; default: unknown }>
  WW_INSTRUMENT_ASSETS: unknown[]
  WW_INSTRUMENT_MATERIALS: { id: string }[]
  WW_INSTRUMENT_JOINTS: string[]
  WW_INSTRUMENT_LAMPS: string[]
  WW_BAD_RIM: number[]
  WW_GAUGE_SPAN: Record<string, { max: number }>
  wwIoCaption: (t: string[]) => string
  wwNeedleAngle: (bar: number, span: number) => number
  wwGaugePressures: (tx: Record<string, number>, view: unknown, z: Record<string, number>) => Record<string, number>
  wwPlcSeen: (tx: Record<string, number>, view: unknown, read: (t: string) => unknown) => { seen: Record<string, unknown>; bad: Set<string> }
  wwInstrumentDisplays: (seen: Record<string, unknown>, bad: Set<string>) => Record<string, string>
  wwInstrumentRims: (bad: Set<string>) => Record<string, boolean>
  wwInstrumentRig: () => { links: Link[]; joints: { name: string; link: string }[] }
  wwInstrumentGeometry: (g: unknown) => { material: string; link?: string }[]
  wwCreateInstrumentDriver: (site: unknown) => { drive: (ctx: unknown, tx: Record<string, number>, view: unknown) => void }
}
interface Layout {
  WW_HALL: { x0: number; x1: number; z0: number; z1: number }
  WW_WALL_COLUMNS: { xs: number[]; zs: number[]; width: number; depth: number }
  WW_DOORS: Record<string, { at: [number, number]; wall: string }>
  WW_EQUIPMENT: Record<string, { at?: V3; box?: number[]; top?: number }>
  WW_NOZZLES: Record<string, Nozzle>
  WW_VALVES?: Record<string, { at: V3; dir: V3; dn: number; len: number }>
}

const SHARED = '../../examples/projects/water-works/parts/_shared'
const P = (await import(`${SHARED}/wwPiping.js`)) as Piping
const I = (await import(`${SHARED}/wwInstruments.js`)) as Instruments
const L = (await import(`${SHARED}/wwLayout.js`)) as Layout
const tags = JSON.parse(readFileSync(new URL('../../examples/projects/water-works/wwTags.json', import.meta.url), 'utf8')) as { tags: { name: string; bare: string; plc: string | null; kind: string; io: string | null }[] }

const plan = P.wwPipingPlan()
const DN = P.WW_PIPE_DN
const run = (id: string): Run => {
  const r = plan.runs.find((q) => q.id === id)
  if (!r) throw new Error(`no run ${id}`)
  return r
}
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!]
const len = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!)
const dist = (a: readonly number[], b: readonly number[]): number => len(sub(a, b))
const MM = 0.001

/** Points along every run's centreline, every `step` metres (straights and elbow corners), with the run's radius. */
function samples(step = 0.05): { run: Run; p: V3; r: number }[] {
  const out: { run: Run; p: V3; r: number }[] = []
  for (const r of plan.runs) {
    const R = DN[r.dn]!.od / 2
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i]!
      const b = r.pts[i + 1]!
      const n = Math.max(1, Math.ceil(dist(a, b) / step))
      for (let k = 0; k <= n; k++) out.push({ run: r, p: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n], r: R })
    }
  }
  return out
}
/** Whether p lies on the segment a-b. */
const onSegment = (p: readonly number[], a: readonly number[], b: readonly number[]): boolean => Math.abs(dist(a, p) + dist(p, b) - dist(a, b)) < 1e-6
/** The straight legs of a run that the elbows leave. */
const straightsOf = (r: Run) => P.wwPipeLegs(r.pts, DN[r.dn]!.elbowR, r.bendR ?? {}).straights
/** The turn at corner i of a run, radians: 90 or 45 degrees. */
function turnAt(r: Run, i: number): number {
  const u = sub(r.pts[i - 1]!, r.pts[i]!)
  const v = sub(r.pts[i + 1]!, r.pts[i]!)
  const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v))
  return Math.PI - Math.acos(Math.max(-1, Math.min(1, c)))
}
/** An elbow's tangent length at corner i: its radius (long radius, or the run's declared short one) x tan(turn / 2). */
const tangentAt = (r: Run, i: number): number => (r.bendR?.[i] ?? DN[r.dn]!.elbowR) * Math.tan(turnAt(r, i) / 2)

describe('wwPiping › runs', () => {
  it('every leg runs along an axis, or at 45 degrees in an axis plane (an offset between two 45-degree elbows)', () => {
    for (const r of plan.runs) {
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const d = sub(r.pts[i + 1]!, r.pts[i]!).map(Math.abs)
        const nonZero = d.filter((c) => c > 1e-6)
        const ok = nonZero.length === 1 || (nonZero.length === 2 && Math.abs(nonZero[0]! - nonZero[1]!) < 1e-6)
        expect(ok, `${r.id} leg ${i}`).toBe(true)
      }
    }
  })

  it('every elbow fits its legs: the tangents at both ends of a leg add up to no more than its length', () => {
    for (const r of plan.runs) {
      const n = r.pts.length
      for (let i = 0; i + 1 < n; i++) {
        const tangents = (i > 0 ? tangentAt(r, i) : 0) + (i + 1 < n - 1 ? tangentAt(r, i + 1) : 0)
        expect(dist(r.pts[i]!, r.pts[i + 1]!), `${r.id} leg ${i}`).toBeGreaterThanOrEqual(tangents - MM)
      }
      // a short-radius (1 D) elbow is the exception, declared where a long one cannot fit
      for (const R of Object.values(r.bendR ?? {})) expect(R / DN[r.dn]!.od, r.id).toBeGreaterThan(0.9)
    }
  })

  it('every line that names a nozzle ends on its face, with a bolted flanged joint there (PVC lines use unions)', () => {
    for (const r of plan.runs) {
      for (const [end, name] of [[r.pts[0]!, r.from], [r.pts[r.pts.length - 1]!, r.to]] as const) {
        if (!name) continue
        const n = P.wwNozzle(name)
        if (r.valve && P.wwValve(r.valve.replace('-', '')).dn === n.dn && name.startsWith('F201')) {
          // a filter line ends on the far face of the actuated valve W3 bolts to the nozzle, clamped with long studs
          const v = plan.items.find((it) => it.tag === r.valve)!
          expect(v.onNozzle, r.valve).toBe(true)
          const nozzleSide: V3 = [v.c[0] - (v.d[0] * v.lay) / 2, v.c[1] - (v.d[1] * v.lay) / 2, v.c[2] - (v.d[2] * v.lay) / 2]
          expect(dist(nozzleSide, n.at), `${r.valve} on ${name}`).toBeLessThan(MM)
          const reduced = plan.reducers.some((rd) => dist(rd.to, v.pipeFace!) < MM && dist(rd.from, end) < MM)
          expect(dist(end, v.pipeFace!) < MM || reduced, `${r.id} → ${r.valve}`).toBe(true)
          expect(plan.joints.some((j) => j.kind === `wafer:${r.valve}` && j.bolts >= 4)).toBe(true)
          continue
        }
        // a pump's lines end on its reducers, which end on the nozzle (checked below)
        if (!/^P\d+[AB]?_(SUCTION|DISCHARGE)$/.test(name)) expect(dist(end, n.at), `${r.id} → ${name}`).toBeLessThan(2 * MM)
        if (DN[r.dn]!.pvc) continue
        const j = plan.joints.find((q) => q.kind === `nozzle:${name}`)
        expect(j, `${name} joint`).toBeTruthy()
        expect(dist(j!.c, n.at)).toBeLessThan(MM)
        expect(j!.bolts).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it("a nozzle W3 adds to WW_NOZZLES overrides the provisional one (the fallback never shadows W3's)", () => {
    for (const name of Object.keys(L.WW_NOZZLES)) expect(P.wwNozzle(name)).toBe(L.WW_NOZZLES[name])
    for (const name of Object.keys(P.WW_PROVISIONAL_NOZZLES)) expect(P.wwNozzle(name)).toBe(L.WW_NOZZLES[name] ?? P.WW_PROVISIONAL_NOZZLES[name])
    for (const name of P.WW_REQUESTED_NOZZLES) expect(P.WW_PROVISIONAL_NOZZLES[name], name).toBeTruthy()
  })

  it("the actuated valves sit where W3's layout puts them: on their filter nozzles, XV-101 in the raw line", () => {
    for (const it of plan.items.filter((q) => q.kind === 'butterfly')) {
      const v = P.wwValve(it.tag.replace('-', ''))
      expect(dist(it.c, v.at), it.tag).toBeLessThan(MM)
      expect(it.dn, it.tag).toBe(v.dn)
      const published = L.WW_VALVES?.[it.tag.replace('-', '')]
      if (published && !P.WW_REQUESTED_NOZZLES.some((n) => n.startsWith('F201') && it.tag.startsWith('XV-214'))) expect(dist(it.c, published.at), it.tag).toBeLessThan(MM)
    }
    expect(plan.items.filter((q) => q.kind === 'butterfly')).toHaveLength(13)
  })

  it('EN 1092-1 PN16 flange data: bigger sizes have more or bigger bolts, every flange is wider than its bolt circle', () => {
    for (const [dn, s] of Object.entries(DN)) {
      if (s.pvc) continue
      expect(s.flange!, `DN${dn}`).toBeGreaterThan((s as unknown as { pcd: number }).pcd)
      // long radius: 1.5 x the nominal size in inches (EN 10253-2 type 3D), so well over the pipe's outside diameter
      expect(s.elbowR / s.od, `DN${dn} long radius`).toBeGreaterThan(1.1)
    }
    expect(DN[150]!.flange).toBe(0.285)
    expect(DN[200]!.flange).toBe(0.34)
    expect(DN[250]!.flange).toBe(0.405)
  })
})

describe('wwPiping › inline items and joints', () => {
  it('every inline item lies on straight pipe, its span and both flanges clear of the elbows', () => {
    for (const it of plan.items) {
      if (it.onNozzle) continue
      const r = run(it.run)
      const spec = DN[it.dn]!
      const reach = it.lay / 2 + (spec.t ?? 0) + (spec.hubLen ?? 0) + (it.kind === 'butterfly' ? 2 * (spec.t ?? 0) : 0)
      const a: V3 = [it.c[0] - it.d[0] * reach, it.c[1] - it.d[1] * reach, it.c[2] - it.d[2] * reach]
      const b: V3 = [it.c[0] + it.d[0] * reach, it.c[1] + it.d[1] * reach, it.c[2] + it.d[2] * reach]
      const leg = straightsOf(r).find(([p, q]) => onSegment(a, p, q) && onSegment(b, p, q))
      expect(leg, `${it.tag} on ${r.id}`).toBeTruthy()
    }
  })

  it('no two inline items or spool joints on a run overlap', () => {
    for (const r of plan.runs) {
      const spans = plan.items.filter((it) => it.run === r.id).map((it) => {
        const spec = DN[it.dn]!
        const reach = it.lay / 2 + (spec.t ?? 0) + (spec.hubLen ?? 0)
        return { tag: it.tag, c: it.c, reach }
      })
      for (let i = 0; i < spans.length; i++) for (let k = i + 1; k < spans.length; k++) expect(dist(spans[i]!.c, spans[k]!.c), `${spans[i]!.tag} / ${spans[k]!.tag}`).toBeGreaterThan(spans[i]!.reach + spans[k]!.reach)
    }
  })

  it("the contract fixes these positions: XV-101 at (-17.2, 2.9, -6), FT-301 at (0, 4.2, -3); the riser meets W3's MX-102", () => {
    const at = (tag: string) => plan.items.find((it) => it.tag === tag)!
    expect(dist(at('XV-101').c, [-17.2, 2.9, -6.0])).toBeLessThan(MM)
    expect(dist(at('FT-301').c, [0, 4.2, -3.0])).toBeLessThan(MM)
    expect(run('100-RW-105').to).toBe('MX102_INLET')
    expect(run('100-CW-106').from).toBe('MX102_OUTLET')
    expect(P.wwNozzle('MX102_INLET').at[1]).toBeCloseTo(2.5, 6)
    expect(P.wwNozzle('MX102_OUTLET').at[1]).toBeCloseTo(3.4, 6)
  })

  it('the filtered-water header lies below the +5.2 outlet weir crest, so it runs full bore (R12)', () => {
    for (const p of run('150-FW-203').pts) expect(p[1] + DN[150]!.od / 2).toBeLessThan(5.2)
  })

  it('every pump suction has an eccentric reducer with its flat side up: the small end\'s top meets the line\'s top', () => {
    for (const pump of ['P101A', 'P101B', 'P203', 'P501A', 'P501B']) {
      const n = P.wwNozzle(`${pump}_SUCTION`)
      const rd = plan.reducers.find((q) => Math.abs(q.from[0] - n.at[0]) < 0.06 && Math.abs(q.from[2] - n.at[2]) < MM && q.eccentric > 0)
      expect(rd, pump).toBeTruthy()
      expect(rd!.eccentric).toBeCloseTo(P.wwEccentricRise(rd!.large, rd!.small), 9)
      // the large end's centre is lower by the rise, so both tops are level
      expect(rd!.from[1] + rd!.rs).toBeCloseTo(rd!.to[1] + rd!.rl, 6)
    }
  })

  it('a suction has no high point between its source and the pump (air would collect there)', () => {
    for (const id of ['150-RW-102', '150-RW-103A', '150-RW-103B', '200-BW-301', '150-DW-501A', '150-DW-501B']) {
      const r = run(id)
      const last = r.pts[r.pts.length - 1]![1]
      for (const p of r.pts) expect(p[1], id).toBeLessThanOrEqual(Math.max(last, r.pts[0]![1]) + MM)
    }
  })
})

describe('wwPiping › sizing', () => {
  // The design flows of contract §3 (m³/h; the air main's at its 1.31 bar abs discharge) and each line's limit (m/s):
  // pumped water 3.0, suctions 1.5, gravity lines 1.5 (flocculated water 0.5, so the floc is not sheared), air 20.
  // Two lines are sized by W3's nozzles and are over their limit; each is a recorded deviation with a request to W3
  // (docs/wtp3/requests/W4.md R4), named here so no other line can slip past:
  //   150-FL-201A/B: the DN150 influent nozzles, 0.84 m/s when one filter takes the whole 60 m³/h (0.42 at 30)
  //   100-OF-102: T-101's DN100 overflow nozzle, 2.6 m/s at the 84 m³/h inflow
  const FLOWS: [RegExp, number, number][] = [
    [/^100-RW-101$/, 84, 3.0],
    [/^150-RW-10[23]/, 71, 1.5],
    [/^100-(RW-10[45]|CW-106)/, 71, 3.0],
    [/^200-FL-200$/, 60, 0.5],
    [/^150-FL-201[AB]$/, 60, 0.9],
    [/^200-FL-201/, 60, 0.5],
    [/^150-FW-20[23]/, 60, 1.5],
    [/^150-WW-20[456]/, 36, 1.5],
    [/^200-BW-301$/, 106, 1.5],
    [/^150-BW-30[23]/, 106, 3.0],
    [/^100-AS-30[45]/, 210, 20],
    [/^250-BWW-306/, 240, 1.5],
    [/^150-OF-307/, 60, 1.5],
    [/^150-OF-103$/, 71, 1.5],
    [/^200-OF-102$/, 84, 1.5],
    [/^100-OF-102$/, 84, 3.0],
    [/^200-OF-302$/, 60, 1.5],
    [/^150-DW-50[123]/, 92.6, 3.0],
  ]
  // EN 10220 series 1 walls (m): about 3.6 mm to DN100, 4.5 to DN200, 6.3 above
  const bore = (dn: number) => DN[dn]!.od - 2 * (dn <= 100 ? 0.0036 : dn <= 200 ? 0.0045 : 0.0063)

  it('every steel line is sized for its design flow, and every steel line has a design flow', () => {
    for (const r of plan.runs) {
      if (r.pvc || DN[r.dn]!.pvc) continue
      const f = FLOWS.find(([re]) => re.test(r.id))
      expect(f, `${r.id} has no design flow`).toBeTruthy()
      const v = f![1] / 3600 / ((Math.PI / 4) * bore(r.dn) ** 2)
      expect(v, `${r.id} ${v.toFixed(2)} m/s`).toBeLessThanOrEqual(f![2])
    }
  })

  it('the backwash and filter sizes follow the contract: XV-214 DN250, FT-301 DN150, the riser DN100, the main DN150', () => {
    expect(plan.items.find((it) => it.tag === 'XV-214A')!.dn).toBe(250)
    expect(plan.items.find((it) => it.tag === 'FT-301')!.dn).toBe(150)
    expect(run('100-RW-105').dn).toBe(100)
    expect(run('150-DW-503').dn).toBe(150)
  })
})

describe('wwPiping › supports', () => {
  it('no horizontal steel leg spans further between supports than MSS SP-58 allows for its size', () => {
    const supports = [...plan.stands, ...plan.brackets, ...plan.legsUnder]
    for (const r of plan.runs) {
      if (DN[r.dn]!.pvc) continue
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const a = r.pts[i]!
        const b = r.pts[i + 1]!
        if (Math.abs(a[1] - b[1]) > 1e-6) continue
        const L0 = dist(a, b)
        const ts = [0, L0, ...supports.filter((s) => s.run === r.id && onSegment(s.c, a, b)).map((s) => dist(a, s.c))].sort((x, y) => x - y)
        for (let k = 1; k < ts.length; k++) expect(ts[k]! - ts[k - 1]!, `${r.id} leg ${i}`).toBeLessThanOrEqual(DN[r.dn]!.span)
      }
    }
  })

  it('every support sits on its run and stands on a floor (hall, roof, trench) below the pipe', () => {
    for (const s of [...plan.stands, ...plan.legsUnder]) {
      const r = run(s.run)
      expect(r.pts.some((p, i) => i + 1 < r.pts.length && onSegment(s.c, p, r.pts[i + 1]!)) || r.pts.some((p) => dist(p, s.c) < MM), `${s.run} support at ${s.c}`).toBe(true)
      expect([0, 3.6, -0.62]).toContain(s.base)
      expect(s.c[1] - DN[r.dn]!.od / 2).toBeGreaterThan(s.base!)
    }
  })

  it('a support standing on the clear-well roof is inside its footprint, one on the hall floor outside it', () => {
    const [x0, x1, z0, z1] = L.WW_EQUIPMENT.T301!.box!
    const inside = (c: V3) => c[0] > x0! && c[0] < x1! && c[2] > z0! && c[2] < z1!
    // a post bracket's post stands under its pipe, or beside it at the bracket's reach
    const foot = (s: Support & { w?: V3; dist?: number }): V3 => (s.w && s.w[1] > -0.5 ? [s.c[0] + s.w[0] * s.dist!, s.c[1], s.c[2] + s.w[2] * s.dist!] : s.c)
    for (const s of [...plan.stands, ...plan.legsUnder, ...plan.brackets.filter((b) => b.post)]) {
      if (s.base === 3.6) expect(inside(foot(s)), `${s.run} at ${s.c}`).toBe(true)
      if (s.base === 0) expect(inside(foot(s)), `${s.run} at ${s.c}`).toBe(false)
    }
  })
})

describe('wwPiping › routing and clearances (§9)', () => {
  const S = samples()

  it('no pipe stands in a wall column, outside the hall, or under the floor except in the P-501 trench', () => {
    const { x0, x1, z0, z1 } = L.WW_HALL
    const C = L.WW_WALL_COLUMNS
    for (const { run: r, p, r: rr } of S) {
      // the centreline stays in the hall (the raw supply and the works main end in the wall)
      expect(p[0], r.id).toBeGreaterThanOrEqual(x0 - 0.01)
      expect(p[0], r.id).toBeLessThanOrEqual(x1 + 0.01)
      expect(p[2] - rr, r.id).toBeGreaterThanOrEqual(z0)
      expect(p[2] + rr, r.id).toBeLessThanOrEqual(z1)
      for (const cx of C.xs) for (const wallZ of [z0, z1]) {
        const inX = Math.abs(p[0] - cx) < C.width / 2 + rr
        const inZ = Math.abs(p[2] - wallZ) < C.depth + rr
        expect(inX && inZ, `${r.id} in the column at x ${cx}`).toBe(false)
      }
      for (const cz of C.zs) for (const wallX of [x0, x1]) {
        const inZ = Math.abs(p[2] - cz) < C.width / 2 + rr
        const inX = Math.abs(p[0] - wallX) < C.depth + rr
        expect(inZ && inX, `${r.id} in the column at z ${cz}`).toBe(false)
      }
      if (p[1] < 0) expect(r.id, `${r.id} below the floor`).toMatch(/DW-501/)
    }
  })

  it("no pipe passes through the equipment: the tanks, filters, boxes, the clear-well's walls, the platform's legs and the stair", () => {
    const E = L.WW_EQUIPMENT as Record<string, { at: V3; d?: number; h?: number; dx?: number; dz?: number; top?: number; box?: number[] }>
    type Solid = { name: string; inside: (p: V3, r: number) => boolean; nozzles: string }
    const box = (name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, nozzles = '^$'): Solid => ({
      name,
      nozzles,
      inside: (p, r) => p[0] > x0 - r && p[0] < x1 + r && p[1] > y0 - r && p[1] < y1 + r && p[2] > z0 - r && p[2] < z1 + r,
    })
    const tank = (name: string, e: { at: V3; d?: number; h?: number }, nozzles: string): Solid => ({
      name,
      nozzles,
      inside: (p, r) => Math.hypot(p[0] - e.at[0], p[2] - e.at[2]) < e.d! / 2 + 0.01 + r && p[1] > e.at[1] && p[1] < e.at[1] + e.h! + 0.1,
    })
    const ofBox = (name: string, e: { at: V3; dx?: number; dz?: number; h?: number; top?: number }, y1: number, nozzles: string) => box(name, e.at[0] - e.dx! / 2, e.at[0] + e.dx! / 2, e.at[1], y1, e.at[2] - e.dz! / 2, e.at[2] + e.dz! / 2, nozzles)
    const [cx0, cx1, cz0, cz1] = E.T301!.box!
    const legs: [number, number][] = [[-0.75, -6.25], [-0.75, -3.75], [5.95, -6.25], [5.95, -3.75], [5.4, -6.25]]
    const solids: Solid[] = [
      tank('T-101', E.T101!, '^T101_'),
      tank('T-103', E.T103!, '^T103_'),
      ofBox('F-201A', E.F201A!, 7.8, '^F201A_'),
      ofBox('F-201B', E.F201B!, 7.8, '^F201B_'),
      ofBox('splitter box', E.SPLITTER_BOX!, 8.3, '^SPLITTER_'),
      ofBox('outlet weir box', E.OUTLET_WEIR_BOX!, 5.6, '^OUTLET_WEIR_BOX_'),
      ofBox('FTW weir box', E.FTW_WEIR_BOX!, 5.6, '^FTW_WEIR_BOX_'),
      ofBox('B-204 hood', { ...E.B204!, at: [E.B204!.at[0] - 0.05, 0, E.B204!.at[2]] }, 1.6, '^B204_'),
      box('the clear-well', cx0!, cx1!, 0, 3.6, cz0!, cz1!, '^T301_'),
      // the stair from the roof walkway: flight 1 along the roof's front strip, 2.1 m of headroom over its treads
      box('the stair', 2.27, 4.96, 3.6, 7.8, -1.0, 0.0),
      ...legs.map(([x, z]) => box(`the platform's leg at ${x}, ${z}`, x - 0.05, x + 0.05, 3.6, 7.8, z - 0.05, z + 0.05)),
    ]
    for (const r of plan.runs) {
      for (const { p, r: rr } of S.filter((q) => q.run === r) ) {
        for (const sld of solids) {
          // a line leaves its own nozzle's stub through the equipment's skin: the 0.35 m at that end are its own
          const own = [r.from, r.to].some((n) => n && new RegExp(sld.nozzles).test(n) && dist(p, P.wwNozzle(n).at) < 0.35)
          if (own) continue
          expect(sld.inside(p, rr), `${r.id} at ${p.map((c) => c.toFixed(2))} in ${sld.name}`).toBe(false)
        }
      }
    }
  })

  it('no pipe crosses a walkway below its headroom: the main walkway and the cabinet aisle 2.2 m, the roof walkway 5.8 m', () => {
    for (const { run: r, p, r: R } of S) {
      if (p[2] + R > 9 && p[2] - R < 15) expect(p[1] - R, `${r.id} over the main walkway`).toBeGreaterThanOrEqual(2.2)
      if (p[2] + R > -14.2 && p[2] - R < -11.6) expect(p[1] - R, `${r.id} in the cabinet aisle`).toBeGreaterThanOrEqual(2.2)
      const overRoofWalk = p[0] > -6.3 && p[0] < 6.3 && p[2] + R > -2.2 && p[2] - R < -0.6 && p[1] > 3.6
      if (overRoofWalk) expect(p[1] - R, `${r.id} over the roof walkway`).toBeGreaterThanOrEqual(5.8)
    }
  })

  it('no pipe passes through a door opening (2.5 m either side of its centre, up to 4.5 m)', () => {
    const { x0, x1, z0, z1 } = L.WW_HALL
    for (const d of Object.values(L.WW_DOORS)) {
      for (const { run: r, p, r: R } of S) {
        const near = d.wall === 'back' || d.wall === 'front' ? Math.abs(p[0] - d.at[0]) < 2.5 + R && Math.abs(p[2] - (d.wall === 'back' ? z0 : z1)) < 1.5 : Math.abs(p[2] - d.at[1]) < 2.5 + R && Math.abs(p[0] - (d.wall === 'west' ? x0 : x1)) < 1.5
        expect(near && p[1] - R < 4.5, `${r.id} at the ${d.wall} door`).toBe(false)
      }
    }
  })

  it('unfiltered water never enters the clear-well: overflows, washwater and filter-to-waste stay outside its walls', () => {
    const [x0, x1, z0, z1] = L.WW_EQUIPMENT.T301!.box!
    for (const { run: r, p } of S) {
      if (!/OVERFLOW|BACKWASH WASTE|TO WASTE/.test(r.service)) continue
      const inside = p[0] > x0! && p[0] < x1! && p[2] > z0! && p[2] < z1! && p[1] < 3.6
      expect(inside, `${r.id} at ${p}`).toBe(false)
    }
  })

  it('every drain drop ends over a tundish or gully with an air break, never into the drain itself', () => {
    for (const gl of plan.gullies) {
      const r = run(gl.run)
      const end = r.pts[r.pts.length - 1]!
      expect(Math.hypot(end[0] - gl.c[0], end[2] - gl.c[2])).toBeLessThan(MM)
      const rim = gl.kind === 'channel' ? 0.6 : 0.45
      expect(end[1] - rim, r.id).toBeGreaterThanOrEqual(0.15 - MM)
    }
    // every overflow and drain line has one
    for (const r of plan.runs.filter((q) => /^(OVERFLOW|BACKWASH WASTE)$/.test(q.service) || q.id === '150-WW-206')) expect(plan.gullies.some((gl) => gl.run === r.id), r.id).toBe(true)
  })

  it('the scour air main rises above the filters\' +7.5 overflow before it drops to the plenums (no backflow to the blower)', () => {
    const top = Math.max(...run('100-AS-304').pts.map((p) => p[1]))
    expect(top).toBeGreaterThan(7.5)
  })

  it('the backwash supply has an air-release vent at its high point, and the P-501 suctions a drain at their low points', () => {
    const bw = run('150-BW-302')
    const hi = Math.max(...bw.pts.map((p) => p[1]))
    expect(plan.smallValves.some((v) => v.run === bw.id && v.dir === 1 && Math.abs(v.c[1] - hi) < MM)).toBe(true)
    for (const id of ['150-DW-501A', '150-DW-501B']) expect(plan.smallValves.some((v) => v.run === id && v.dir === -1)).toBe(true)
  })
})

describe('wwPiping › identification', () => {
  it('every steel line longer than 2 m carries a line marker on straight pipe, clear of joints and items', () => {
    for (const r of plan.runs) {
      if (DN[r.dn]!.pvc) continue
      const total = r.pts.reduce((s, p, i) => (i ? s + dist(r.pts[i - 1]!, p) : 0), 0)
      // the P-501 suctions run under the trench cover; the short branches, and the riser's foot (FT-101 and PT-101 fill
      // it), carry the markers of the lines either side
      if (total > 2) expect(plan.markers.some((m) => m.run === r.id) || /DW-501|BW-303|RW-103|AS-305|RW-105|WW-204/.test(r.id), r.id).toBeTruthy()
    }
    for (const m of plan.markers) {
      const r = run(m.run)
      if (DN[r.dn]!.pvc) continue
      const legs = straightsOf(r)
      expect(legs.some(([a, b]) => onSegment(m.c, a, b)), `${r.id} marker`).toBe(true)
      for (const it of plan.items.filter((q) => q.run === r.id)) expect(dist(m.c, it.c), `${r.id} marker on ${it.tag}`).toBeGreaterThan(it.lay / 2 + 0.2)
    }
  })

  it('each marker label reads the line id with a flow arrow', () => {
    const labels = P.wwPipingRig().links
    expect(labels).toHaveLength(plan.markers.length)
    for (const l of labels) expect(l.shape.text).toMatch(/(→$|^←)/)
    expect(labels.some((l) => l.shape.text!.includes('FILTERED WATER  150-FW-203'))).toBe(true)
  })

  it('every line is painted in its service colour', () => {
    const paint: Record<string, string> = { 'RAW WATER': 'wwPaintRaw', 'COAGULATED WATER': 'wwPaintRaw', 'FLOCCULATED WATER': 'wwPaintRaw', 'FILTERED WATER': 'wwPaintDrink', 'BACKWASH WATER': 'wwPaintDrink', 'DRINKING WATER': 'wwPaintDrink', 'BACKWASH WASTE': 'wwPaintWaste', 'TO WASTE': 'wwPaintDrain', OVERFLOW: 'wwPaintDrain', 'SCOUR AIR': 'wwStainless', ALUM: 'wwPvcAlum', 'SODIUM HYPOCHLORITE': 'wwPvcHypo' }
    for (const r of plan.runs) expect(r.mat, r.id).toBe(paint[r.service])
  })
})

describe('wwPiping › geometry and the line list', () => {
  /** A geometry builder that records nothing but returns tokens, enough to run the drawing. */
  const fakeG = new Proxy({}, { get: () => (...args: unknown[]) => ({ args }) })

  it('draws without error, every material it uses is shipped in WW_INSTRUMENT_MATERIALS, and bolts and supports are instanced', () => {
    const ids = new Set(I.WW_INSTRUMENT_MATERIALS.map((m) => m.id))
    const parts = P.wwPipingGeometry(fakeG)
    for (const p of parts) expect(ids.has(p.material), p.material).toBe(true)
    const banks = parts.filter((p) => p.instances)
    expect(banks.length).toBeGreaterThan(10)
    expect(banks.reduce((n, b) => n + b.instances!.length, 0)).toBeGreaterThan(500)
  })

  it('docs/wtp3/piping.md lists every line, and every line it lists exists', () => {
    const doc = readFileSync(new URL('../../docs/wtp3/piping.md', import.meta.url), 'utf8')
    const listed = new Set([...doc.matchAll(/^\| (\d+-[A-Z]+-\d+[A-B]?) \|/gm)].map((m) => m[1]))
    for (const r of plan.runs) expect(listed.has(r.id), `${r.id} not in piping.md`).toBe(true)
    for (const id of listed) expect(plan.runs.some((r) => r.id === id), `${id} listed but not drawn`).toBe(true)
  })

  it('every top-level name of the two modules starts with ww / WW_ (a part\'s modules share one scope)', () => {
    for (const f of ['wwPiping.js', 'wwInstruments.js']) {
      const src = readFileSync(new URL(`${SHARED}/${f}`, import.meta.url), 'utf8')
      for (const m of src.matchAll(/^(?:export )?(?:const|let|function) (\w+)/gm)) expect(m[1], f).toMatch(/^(ww|WW_)/)
    }
  })
})

describe('wwInstruments › the tag table', () => {
  const field = tags.tags.filter((t) => t.kind === 'AI' || t.kind === 'DI')

  it('WW_IO holds every AI and DI tag of wwTags.json with its PLC and I/O point, and nothing else', () => {
    expect(Object.keys(I.WW_IO).sort()).toEqual(field.map((t) => t.bare).sort())
    for (const t of field) {
      const [plc, io] = I.WW_IO[t.bare]!
      expect(plc, t.name).toBe(`${t.plc!.slice(0, 3)}-${t.plc!.slice(3)}`)
      expect(io, t.name).toBe(t.io)
    }
  })

  it('every transmitter and switch has exactly one bubble, and the bubble\'s caption shows its I/O point', () => {
    for (const t of field) {
      const holders = I.WW_INSTRUMENT_LIST.filter((it) => it.io.includes(t.bare))
      expect(holders, t.name).toHaveLength(1)
      const point = t.io!.split(' ').slice(1).join(' ').replace(/^[A-Z]+-/, '')
      expect(I.wwIoCaption(holders[0]!.io), t.name).toContain(point.split(' ')[0])
    }
  })

  it('the clear-well switches are one body each with both contacts (§3.6): LSHH-301 to PLC-03 and PLC-01, LSLL-301 to PLC-03 and PLC-02', () => {
    expect(I.wwIoCaption(['LSHH301', 'LSHH301_HW'])).toBe('PLC-03 DI-2.0 · PLC-01 DI-2.7')
    expect(I.wwIoCaption(['LSLL301', 'LSLL301_HW'])).toBe('PLC-03 DI-2.1 · PLC-02 DI-2.2')
    expect(I.wwIoCaption(['FT101'])).toBe('PLC-01 · RIO-01 AI-1.0')
    expect(I.wwIoCaption(['P203_CUR'])).toBe('PLC-02 AI-4.3 (MCC CT)')
  })
})

describe('wwInstruments › live values', () => {
  const view = { levelsM: { T101: 1.8, T301: 2.25 }, running: { P101A: true, P501A: true }, valves: { XV101: 1, XV210A: 1 } }

  it('a bubble shows what the PLC reads: a faulted value, BAD and a red rim while its quality reads false', () => {
    const read = (t: string) => (t === 'FT301' ? -25 : t === 'FT301_Q' ? false : undefined)
    const { seen, bad } = I.wwPlcSeen({ FT301: 32.2, LT301: 75 }, view, read)
    expect(seen.FT301).toBe(-25)
    expect([...bad]).toEqual(['FT301'])
    const shown = I.wwInstrumentDisplays(seen, bad)
    expect(shown.tagFT301).toBe('FT-301  -25.0 m³/h  BAD')
    expect(shown.tagLT301).toBe('LT-301  75.0 %')
    const rims = I.wwInstrumentRims(bad)
    expect(rims.tagFT301Bad).toBe(true)
    expect(rims.tagLT301Bad).toBe(false)
  })

  it('with no controller scanning the bubbles show tx and the switch states the physics implies', () => {
    const { seen, bad } = I.wwPlcSeen({ FT301: 32.2 }, view, () => undefined)
    expect(seen.FT301).toBe(32.2)
    expect(bad.size).toBe(0)
    expect(seen.ZSO101).toBe(true)
    expect(seen.ZSC210A).toBe(false)
    expect(seen.ZSC211A).toBe(true)
    expect(seen.LSHH101).toBe(false)
    expect(seen.LSLL301).toBe(false)
    expect(I.wwPlcSeen({}, { ...view, levelsM: { T101: 2.9, T301: 0.2 } }, () => undefined).seen.LSHH101).toBe(true)
  })

  it('the lit red rim stays saturated red under the hall lights: no green or blue, red below full scale', () => {
    expect(I.WW_BAD_RIM[0]).toBeGreaterThan(0.3)
    expect(I.WW_BAD_RIM[0]).toBeLessThan(1)
    expect(I.WW_BAD_RIM[1]).toBe(0)
    expect(I.WW_BAD_RIM[2]).toBe(0)
  })

  it('the driver turns needles and indicators, lights rims, and shows captions only while showInstrumentTags is on', () => {
    const drv = I.wwCreateInstrumentDriver({})
    const shown: Record<string, string> = {}
    const ctx = { params: { showInstrumentTags: true, FT301: 'PLC03::FT301', FT301_Q: 'PLC03::FT301_Q' }, joints: {} as Record<string, number>, lamps: {} as Record<string, boolean>, simTime: 0, display: (n: string, t: string) => (shown[n] = t), readPlcInput: (t: string) => (t === 'PLC03::FT301_Q' ? false : undefined) }
    drv.drive(ctx, { FT301: 32.2, PT101: 0.85, PT501: 4.0 }, view)
    expect(shown.tagFT301).toMatch(/BAD$/)
    expect(ctx.lamps.tagFT301Bad).toBe(true)
    for (const j of I.WW_INSTRUMENT_JOINTS) expect(ctx.joints[j], j).toBeTypeOf('number')
    const quiet: Record<string, string> = {}
    I.wwCreateInstrumentDriver({}).drive({ ...ctx, params: { showInstrumentTags: false }, display: (n: string, t: string) => (quiet[n] = t) }, { FT301: 32.2 }, view)
    expect(Object.keys(quiet)).toHaveLength(0)
  })
})

describe('wwInstruments › gauges', () => {
  it('a needle sweeps 270 degrees, mid-scale straight up, and stops at the scale\'s ends', () => {
    expect(I.wwNeedleAngle(1.25, 2.5)).toBe(0)
    expect(I.wwNeedleAngle(0, 2.5)).toBeCloseTo((3 * Math.PI) / 4, 6)
    expect(I.wwNeedleAngle(9, 2.5)).toBeCloseTo((-3 * Math.PI) / 4, 6)
    expect(I.wwNeedleAngle(-1, 2.5)).toBeCloseTo((3 * Math.PI) / 4, 6)
  })

  it('a running pump\'s gauge reads its header, a stopped one its suction head; P-203 follows its curve with the flow', () => {
    const z = { PI101A: 1.5, PI101B: 1.5, PI203: 1.3, PI204: 1.9, PI501A: 1.2, PI501B: 1.2 }
    const run = I.wwGaugePressures({ PT101: 0.85, PT501: 4.0, FT204: 0, PT205: 0.31 }, { levelsM: { T101: 1.8, T301: 2.25 }, running: { P101A: true, P501A: true, P203: true, B204: true } }, z)
    expect(run.PI101A).toBeCloseTo(0.85, 6)
    expect(run.PI101B).toBeCloseTo((1.8 - 1.5) * 0.0981, 6)
    expect(run.PI501A).toBeCloseTo(4.0 - 0.2 * 0.0981, 6)
    expect(run.PI501B).toBeCloseTo((2.25 - 1.2) * 0.0981, 6)
    expect(run.PI204).toBeCloseTo(0.31, 6)
    const atRate = I.wwGaugePressures({ FT204: 100 }, { levelsM: { T301: 2.25 }, running: { P203: true } }, z).PI203
    expect(atRate).toBeLessThan(run.PI203!)
    expect(atRate).toBeCloseTo((2.25 + 10 - 3 - 1.3) * 0.0981, 6)
    // every reading fits its dial
    for (const [id, v] of Object.entries(run)) expect(v).toBeLessThanOrEqual(I.WW_GAUGE_SPAN[id]!.max)
  })
})

describe('wwInstruments › rig and interface (§11.4)', () => {
  const rig = I.wwInstrumentRig()

  it('exports the §11.4 interface; the promo toggle is a boolean param, on by default; no downloaded assets', () => {
    expect(I.WW_INSTRUMENT_PARAMS.showInstrumentTags).toMatchObject({ type: 'boolean', default: true })
    expect(I.WW_INSTRUMENT_ASSETS).toEqual([])
    expect(typeof I.wwInstrumentGeometry).toBe('function')
    expect(typeof I.wwCreateInstrumentDriver({}).drive).toBe('function')
  })

  it('every joint and lamp the module names is in its rig, and every link name is unique', () => {
    const names = rig.links.map((l) => l.name)
    expect(new Set(names).size).toBe(names.length)
    for (const j of I.WW_INSTRUMENT_JOINTS) expect(rig.joints.some((q) => q.name === j && names.includes(q.link)), j).toBe(true)
    const lamps = new Set(rig.links.flatMap((l) => (l.lamps ?? []).map((x) => x.name)))
    for (const l of I.WW_INSTRUMENT_LAMPS) expect(lamps.has(l), l).toBe(true)
  })

  it('every bubble has a live value line and an I/O line, hidden with showInstrumentTags, and the legend is there', () => {
    for (const it of I.WW_INSTRUMENT_LIST) {
      const value = rig.links.find((l) => l.name === `tag${it.id}Value`)
      expect(value?.shape.textFrom, it.id).toBe(`tag${it.id}`)
      expect(value?.showParam).toBe('showInstrumentTags')
      expect(rig.links.find((l) => l.name === `tag${it.id}Io`)?.shape.text).toBe(I.wwIoCaption(it.io))
    }
    expect(rig.links.some((l) => l.name === 'legendBoard' && l.showParam === 'showInstrumentTags')).toBe(true)
  })

  it('no tag bubble covers another as the front camera sees it: clustered bubbles stack, each readable', () => {
    const rims = rig.links.filter((l) => /^tag.*Rim$/.test(l.name)).map((l) => ({ name: l.name, c: l.offset as V3, size: (l.shape as { size?: V3 }).size as V3 }))
    expect(rims.length).toBe(I.WW_INSTRUMENT_LIST.length)
    for (let i = 0; i < rims.length; i++) {
      for (let j = i + 1; j < rims.length; j++) {
        const [a, b] = [rims[i]!, rims[j]!]
        const apartX = Math.abs(a.c[0] - b.c[0]) >= (a.size[0] + b.size[0]) / 2 - 1e-6
        const apartY = Math.abs(a.c[1] - b.c[1]) >= (a.size[1] + b.size[1]) / 2 - 1e-6
        const apartZ = Math.abs(a.c[2] - b.c[2]) >= 0.3
        expect(apartX || apartY || apartZ, `${a.name} / ${b.name}`).toBe(true)
      }
    }
  })

  it('every field instrument with a body carries an engraved ISA tag plate', () => {
    const plates = new Set(rig.links.filter((l) => l.name.startsWith('lbl')).map((l) => l.shape.text))
    for (const it of I.WW_INSTRUMENT_LIST) {
      // the bearing PT100s, the current and the M-103 / B-204 vibration bubbles have no body of their own; the valve
      // position switches are inside W3's indicators, which carry the valve's plate
      if (it.kind === 'current' || /^TT-\d{3}[AB]?$/.test(it.tag) && it.tag !== 'TT-101' || it.tag === 'VT-103' || it.tag === 'VT-204' || /^ZS[OC]-/.test(it.tag)) continue
      expect(plates.has(it.tag), it.tag).toBe(true)
    }
  })

  it('draws without error, in shipped materials, its needles on their hub links', () => {
    const fakeG = new Proxy({}, { get: () => (...args: unknown[]) => ({ args }) })
    const parts = I.wwInstrumentGeometry(fakeG)
    const ids = new Set(I.WW_INSTRUMENT_MATERIALS.map((m) => m.id))
    for (const p of parts) expect(ids.has(p.material), p.material).toBe(true)
    const linked = new Set(parts.filter((p) => p.link).map((p) => p.link))
    const names = new Set(rig.links.map((l) => l.name))
    for (const l of linked) expect(names.has(l!), l).toBe(true)
    expect([...linked].filter((l) => l!.endsWith('NeedleHub'))).toHaveLength(6)
  })
})
