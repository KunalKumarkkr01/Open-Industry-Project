// examples/projects/water-treatment/parts/_shared/wtpPiping.js: the WTP-B pipework's plan, checked against the
// interface docs/wtp/piping.md gives the instruments and against how a pipefitter installs a line: every run ends
// on its nozzle, every tapping sits on straight pipe, every elbow fits its legs, and nothing floats.
import { describe, expect, it } from 'vitest'

type V3 = [number, number, number]
interface Run { id: string; service: string; dn: number; mat: string; pts: V3[]; gaps: [V3, V3][]; pvc?: boolean; bendR?: Record<number, number> }
interface Side { draw: boolean; dn: number; D: number; back: number }
interface Joint { c: V3; a: V3; A: Side; B: Side; pcd: number; bolts: number; bolt: number }
interface Plan {
  runs: Run[]
  joints: Joint[]
  stands: { c: V3; axis: string; dn: number }[]
  legsUnder: { c: V3; dn: number }[]
  brackets: { c: V3; pipeAxis: string; w: V3; dist: number; dn: number }[]
  markers: { run: string; c: V3; n: V3 }[]
  reducers: { from: V3; to: V3; rs: number; rl: number; eccentric: number }[]
}
interface Spec { od: number; flange: number; pcd: number; bolts: number; elbowR: number }
interface Link { name: string; shape: { kind: string; text?: string }; offset: V3 }
interface Layout { N: Record<string, V3>; hv: Record<string, { at: V3; dir: string; size: number }>; gateLen: number }

// @ts-expect-error - a plain .js part module, untyped
const P = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPiping.js')) as {
  PIPE_DN: Record<number, Spec>
  pipingPlan: (l: Layout) => Plan
  pipingLinks: (l: Layout) => Link[]
  eccentricRise: (a: number, b: number) => number
}
// @ts-expect-error - a plain .js part module, untyped
const V = (await import('../../examples/projects/water-treatment/parts/_shared/wtpVisuals.js')) as { PIPE_LAYOUT: Layout; plantRig: () => { links: Link[] } }
const L = V.PIPE_LAYOUT
const plan = P.pipingPlan(L)
const run = (id: string): Run => {
  const r = plan.runs.find((q) => q.id === id)
  if (!r) throw new Error(`no run ${id}`)
  return r
}
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
const MM = 0.001

/**
 * Where a point falls on a run's centreline. In: the run, the point. Out: the leg index and the point's distance from
 * the leg's two ends, or null when it is on no leg. Example: onStraight(run('50-RW-103'), [-2.838, 1.15, 0]) is leg 1.
 */
function onStraight(r: Run, p: V3): { leg: number; fromStart: number; fromEnd: number } | null {
  for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i]!
    const b = r.pts[i + 1]!
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2
    const t = ((p[0] - a[0]) * d[0]! + (p[1] - a[1]) * d[1]! + (p[2] - a[2]) * d[2]!) / l2
    const q = [a[0] + d[0]! * t, a[1] + d[1]! * t, a[2] + d[2]! * t]
    if (t >= 0 && t <= 1 && dist(q, p) < MM) return { leg: i, fromStart: t * Math.sqrt(l2), fromEnd: (1 - t) * Math.sqrt(l2) }
  }
  return null
}

/**
 * Whether a point lies inside one of the run's gaps, the span an inline item (valve, magmeter) fills.
 * In: the run, the point. Out: true or false. Example: FT-101's centre is in a gap of 50-RW-103.
 */
function inGap(r: Run, p: V3): boolean {
  return r.gaps.some(([a, b]) => dist(a, p) + dist(p, b) - dist(a, b) < MM)
}

/**
 * Assert a point is on plain straight pipe: on a leg, clear of its elbows and of every gap and flanged joint.
 * In: the run, the point, the clearance in metres. Out: nothing; fails the test otherwise.
 * Example: expectOnPipe(run('50-DW-401'), [6.285, 0.4, 0], 0.01) for AIT-301's sample tap.
 */
function expectOnPipe(r: Run, p: V3, clear: number): void {
  const at = onStraight(r, p)
  expect(at, `${p} on ${r.id}`).not.toBeNull()
  const R = P.PIPE_DN[r.dn]!.elbowR
  if (at!.leg > 0) expect(at!.fromStart, `${p} clear of the elbow before it`).toBeGreaterThan(R + clear - MM)
  if (at!.leg < r.pts.length - 2) expect(at!.fromEnd, `${p} clear of the elbow after it`).toBeGreaterThan(R + clear - MM)
  expect(inGap(r, p), `${p} not inside an inline item`).toBe(false)
  for (const j of plan.joints) {
    const along = Math.abs((p[0] - j.c[0]) * j.a[0] + (p[1] - j.c[1]) * j.a[1] + (p[2] - j.c[2]) * j.a[2])
    const off = Math.sqrt(Math.max(0, dist(p, j.c) ** 2 - along ** 2))
    if (off < MM) expect(along, `${p} clear of the flange joint at ${j.c}`).toBeGreaterThan(Math.min(j.A.back, j.B.back) + clear - MM)
  }
}

describe('WTP-B pipework (wtpPiping.js)', () => {
  it('ends every line on its equipment nozzle', () => {
    const N = L.N
    const ends: [string, 'start' | 'end', V3][] = [
      ['50-RW-101', 'end', N.t101In!], ['50-RW-102', 'start', N.t101Out!], ['50-RW-103', 'end', N.f201In!],
      ['50-FW-201', 'start', N.f201Out!], ['50-FW-201', 'end', N.t301In!], ['80-BW-301', 'start', N.t301BwOut!],
      ['80-BW-302', 'end', N.f201BwIn!], ['80-BWW-303', 'start', N.f201BwOut!], ['50-DW-401', 'start', N.t301Demand!],
    ]
    for (const [id, which, nozzle] of ends) {
      const r = run(id)
      const p = which === 'start' ? r.pts[0]! : r.pts[r.pts.length - 1]!
      expect(dist(p, nozzle), `${id} ${which}`).toBeLessThan(MM)
    }
  })

  it('keeps the suction lines level into the eccentric reducers, flat side up', () => {
    expect(P.eccentricRise(80, 50)).toBeCloseTo(0.0143, 4)
    for (const r of plan.reducers.filter((q) => q.eccentric > 0)) {
      // the tops line up: small end centre + its radius = large end centre + its radius
      expect(r.from[1] + r.eccentric + r.rs).toBeCloseTo(r.to[1] + r.rl, 6)
    }
    expect(run('50-RW-102').pts.every((p) => Math.abs(p[1] - 0.4143) < MM)).toBe(true)
  })

  it('leaves FT-101 its 240 mm gap between flange faces, as docs/wtp/piping.md says', () => {
    const r = run('50-RW-103')
    const gap = r.gaps.find(([a, b]) => Math.abs((a[0] + b[0]) / 2 + 2.05) < MM && Math.abs(a[1] - 1.15) < MM)
    expect(gap).toBeDefined()
    expect(Math.min(gap![0][0], gap![1][0])).toBeCloseTo(-2.17, 6)
    expect(Math.max(gap![0][0], gap![1][0])).toBeCloseTo(-1.93, 6)
  })

  it('puts every instrument tapping in docs/wtp/piping.md on plain straight pipe', () => {
    const anchors: [string, V3][] = [
      ['50-RW-103', [-2.838, 1.15, 0]], // PT-101
      ['50-RW-102', [-3.275, 0.4143, 0]], // TT-101
      ['50-RW-103', [-1.6, 1.95, 0]], // PI-201
      ['50-FW-201', [-0.42, 0.82, 0]], // PI-203
      ['50-FW-201', [0.45, 0.82, 0]], // AIT-201
      ['50-DW-401', [6.285, 0.4, 0]], // AIT-301
    ]
    for (const [id, p] of anchors) expectOnPipe(run(id), p, 0.01)
  })

  it('bolts every joint with the EN 1092-1 PN16 pattern for its size', () => {
    for (const j of plan.joints) {
      const spec = P.PIPE_DN[j.A.draw ? j.A.dn : j.B.dn]!
      const standard = Math.min(j.A.D, j.B.D) === spec.flange
      if (standard) expect([j.pcd, j.bolts], `joint at ${j.c}`).toEqual([spec.pcd, spec.bolts])
      // the bolts clear the pipe and stay inside the flange
      expect(j.pcd / 2 - j.bolt / 2).toBeGreaterThan(spec.od / 2)
      expect(j.pcd / 2 + j.bolt / 2).toBeLessThan(Math.min(j.A.D, j.B.D) / 2)
    }
    expect(P.PIPE_DN[50]!.flange).toBe(0.165)
    expect(P.PIPE_DN[80]!.flange).toBe(0.2)
  })

  it('gives every elbow its full long radius, except where the plan says otherwise', () => {
    for (const r of plan.runs) {
      for (let i = 1; i + 1 < r.pts.length; i++) {
        const la = dist(r.pts[i]!, r.pts[i - 1]!)
        const lb = dist(r.pts[i]!, r.pts[i + 1]!)
        const R = r.bendR?.[i] ?? P.PIPE_DN[r.dn]!.elbowR
        expect(i === 1 ? la : la / 2, `${r.id} corner ${i}`).toBeGreaterThanOrEqual(R)
        expect(i === r.pts.length - 2 ? lb : lb / 2, `${r.id} corner ${i}`).toBeGreaterThanOrEqual(R)
      }
    }
  })

  it('routes square: every leg runs along X, Y or Z', () => {
    for (const r of plan.runs) {
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const d = r.pts[i + 1]!.map((c, k) => Math.abs(c - r.pts[i]![k]!))
        expect(d.filter((c) => c > MM).length, `${r.id} leg ${i}`).toBe(1)
      }
    }
  })

  it('supports every steel line: stands and legs on the floor, clamps on the pipe', () => {
    const supportsOn = (r: Run): number =>
      plan.stands.filter((s) => onStraight(r, s.c)).length +
      plan.legsUnder.filter((s) => r.pts.some((p) => dist(p, s.c) < MM)).length +
      plan.brackets.filter((b) => onStraight(r, b.c)).length
    for (const r of plan.runs.filter((q) => !q.pvc && !['50-RW-103', '80-BWW-303'].includes(q.id))) {
      expect(supportsOn(r), r.id).toBeGreaterThan(0)
    }
    // the backwash waste hangs off the filter nozzle and the shared post's arm
    expect(plan.brackets.some((b) => onStraight(run('80-BWW-303'), b.c))).toBe(true)
    for (const s of plan.stands) expect(onStraight(plan.runs.find((r) => onStraight(r, s.c))!, s.c), `stand at ${s.c}`).not.toBeNull()
    for (const b of plan.brackets) expect(b.dist, `bracket at ${b.c}`).toBeGreaterThan(P.PIPE_DN[b.dn]!.od / 2)
  })

  it('labels each line with its service, ID and flow arrow, readable on straight pipe', () => {
    const links = P.pipingLinks(L)
    expect(links.length).toBe(plan.markers.length)
    expect(new Set(links.map((l) => l.name)).size).toBe(links.length)
    for (const [i, m] of plan.markers.entries()) {
      const r = run(m.run)
      expectOnPipe(r, m.c, 0.12)
      expect(links[i]!.shape.text).toContain(r.id)
      expect(links[i]!.shape.text).toMatch(/[→←]/)
    }
    // and the rig carries them, with no name clashing with the plant's own links
    const names = V.plantRig().links.map((l) => l.name)
    expect(new Set(names).size).toBe(names.length)
    for (const l of links) expect(names).toContain(l.name)
  })
})
