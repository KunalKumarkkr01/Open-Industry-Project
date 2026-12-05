// examples/projects/water-treatment/parts/_shared/wtpInstruments.js: what the plant's gauges and tag bubbles show.
// The needles must read against the printed faces, the derived gauge pressures must follow the hydraulics, and every
// bubble must show what the PLC reads (the transmitter values, with any fault or force on them), never a truth value.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Rng = () => number
interface Out { flow: number; discharge: number; filterDp: number; backwashing: boolean; backwashFlow: number; level301M: number; lshh101: boolean; lshh301: boolean; xv101Open: boolean; xv201Closed: boolean; xv202Closed: boolean }
interface Elev { eye101: number; f201In: number; f201Out: number; f201Top: number; f201BwIn: number; t301Floor: number; pi101: number; pi202: number; pi201: number; pi203: number }
interface Instruments {
  GAUGE_FACES: { dial4bar: { max: number; red: number }; dial16bar: { max: number; red: number } }
  IO_LIST: Record<string, [string, string]>
  needleAngle: (bar: number, span: number) => number
  gaugePressures: (out: Out, p202Speed: number, z: Elev) => Record<'PI101' | 'PI202' | 'PI201' | 'PI203', number>
  gaugeElevations: (site: unknown) => Elev
  instrumentDisplays: (tx: Record<string, number>, fb: Out, pi: Record<string, number>, bad?: Set<string>) => Record<string, string>
  plcView: (tx: Record<string, number>, fb: Out, readPlc: ReadPlc) => { tx: Record<string, number>; fb: Out; bad: Set<string> }
  badRims: (bad: Set<string>) => Record<string, boolean>
  INSTRUMENT_LAMPS: string[]
  ioCaption: (tags: string[]) => string
  createInstrumentDriver: (site: unknown) => { drive: (ctx: FakeCtx, tx: Record<string, number>, out: Out & { t: number }, plant: Record<string, number>, readPlc?: ReadPlc) => void }
}
type ReadPlc = (tag: string) => number | boolean | undefined
interface FakeCtx { params: Record<string, unknown>; joints: Record<string, number>; lamps: Record<string, boolean>; display: (name: string, value: string) => void }
interface Physics {
  WTP: { BAR_PER_M: number; ALKALINITY_MG: number; RAW_INFLOW_LPM: number; DEMAND_LPM: number; DAY_S: number; BACKWASH_RATE_M_H: number }
  seededRng: (seed: number) => Rng
  createPlantState: (init: Record<string, number>, rng: Rng) => { p202Speed: number }
  stepPlant: (state: unknown, cmd: Record<string, unknown>, sim: Record<string, number>, env: Record<string, number>, dt: number, rng: Rng) => Out
}

// @ts-expect-error - a plain .js part module, untyped
const I = (await import('../../examples/projects/water-treatment/parts/_shared/wtpInstruments.js')) as Instruments
// @ts-expect-error - a plain .js part module, untyped
const P = (await import('../../examples/projects/water-treatment/parts/_shared/wtpPhysics.js')) as Physics
// @ts-expect-error - a plain .js part module, untyped
const V = (await import('../../examples/projects/water-treatment/parts/_shared/wtpVisuals.js')) as { INSTRUMENT_SITE: unknown; plantRig: () => { links: { name: string }[] } }
const { INSTRUMENT_SITE } = V
const z = I.gaugeElevations(INSTRUMENT_SITE)
const B = P.WTP.BAR_PER_M

/** A step result with only what the gauges and bubbles read; the rest are a quiet plant. */
function out(over: Partial<Out>): Out {
  return { flow: 0, discharge: 0, filterDp: 0, backwashing: false, backwashFlow: 0, level301M: 2, lshh101: false, lshh301: false, xv101Open: false, xv201Closed: true, xv202Closed: true, ...over }
}

describe('gauge needles', () => {
  it('stand at mid-scale for half the span and sweep 135 degrees either way, clockwise as the value rises', () => {
    expect(I.needleAngle(2, 4)).toBeCloseTo(0, 9)
    expect(I.needleAngle(0, 4)).toBeCloseTo((3 * Math.PI) / 4, 6)
    expect(I.needleAngle(4, 4)).toBeCloseTo((-3 * Math.PI) / 4, 6)
    // the face prints 1 bar 67.5 degrees left of the top
    expect(I.needleAngle(1, 4)).toBeCloseTo((67.5 * Math.PI) / 180, 6)
  })

  it('stop at the ends of the scale, as the stop pins do, and read zero for a bad value', () => {
    expect(I.needleAngle(-0.5, 4)).toBe(I.needleAngle(0, 4))
    expect(I.needleAngle(9, 1.6)).toBe(I.needleAngle(1.6, 1.6))
    expect(I.needleAngle(Number.NaN, 4)).toBe(I.needleAngle(0, 4))
  })

  it('use the faces the dial script draws', () => {
    const script = readFileSync(new URL('../../scripts/wtp/build-gauge-dials.mjs', import.meta.url), 'utf8')
    for (const [id, face] of Object.entries(I.GAUGE_FACES)) {
      expect(script).toMatch(new RegExp(`id: '${id}', max: ${face.max}[,\\s].*red: ${face.red.toFixed(1)}`))
    }
  })
})

describe('gauge pressures', () => {
  it('filtering: the outlet gauge reads the inlet less the filter dP, plus the water between the dials', () => {
    const pi = I.gaugePressures(out({ flow: 125, discharge: 1.2, filterDp: 0.3 }), 0, z)
    expect(pi.PI101).toBeCloseTo(1.2 - (z.pi101 - z.eye101) * B, 9)
    expect(pi.PI201).toBeLessThan(pi.PI101)
    expect(pi.PI203).toBeCloseTo(pi.PI201 + (z.pi201 - z.pi203) * B - 0.3, 9)
  })

  it('backwash: the water runs up through the bed, so the bottom gauge reads more than the top one', () => {
    const pi = I.gaugePressures(out({ backwashing: true, backwashFlow: 420, filterDp: -0.3, discharge: 0.15 }), 1, z)
    expect(pi.PI203).toBeGreaterThan(pi.PI201 + 0.3)
    expect(pi.PI202).toBeGreaterThan(pi.PI203)
    expect(pi.PI202).toBeLessThan(I.GAUGE_FACES.dial16bar.red)
  })

  it('P-202 stopped reads T-301 over its flooded casing, and no gauge reads below its zero stop', () => {
    const pi = I.gaugePressures(out({ level301M: 2.4 }), 0, z)
    expect(pi.PI202).toBeCloseTo((2.4 + z.t301Floor - z.pi202) * B, 9)
    expect(Math.min(pi.PI101, pi.PI201, pi.PI203)).toBe(0)
  })

  it('at the plant duty point every gauge reads inside the face, under the red band', () => {
    const rng = P.seededRng(1)
    const st = P.createPlantState({ t101Pct: 60, t301Pct: 60, t302Pct: 80, chlorine: 1, sigma: 0, alkalinity: P.WTP.ALKALINITY_MG }, rng)
    const env = { rawInflowLpm: P.WTP.RAW_INFLOW_LPM, demandLpm: P.WTP.DEMAND_LPM, dayS: P.WTP.DAY_S, backwashRateMh: P.WTP.BACKWASH_RATE_M_H }
    const cmd = { xv101: true, p101Run: true, p101SpeedPct: 60, xv201: true, xv202: false, p202Run: false, p302Run: false, p302SpeedPct: 0 }
    let o = out({})
    for (let i = 0; i < 300; i++) o = P.stepPlant(st, cmd, {}, env, 0.1, rng)
    const pi = I.gaugePressures(o, st.p202Speed, z)
    for (const k of ['PI101', 'PI201', 'PI203'] as const) {
      expect(pi[k]).toBeGreaterThan(0.1)
      expect(pi[k]).toBeLessThan(I.GAUGE_FACES.dial4bar.red)
    }
  })
})

describe('tag bubbles', () => {
  const tx = { LT101: 61.24, FT101: 124.96, PT101: 0.613, TT101: 18.04, P101_VIB: 0.214, P101_VIB_VEL: 2.06, P101_TMOT: 88.31, DPT201: 0.1234, AIT201: 0.183, LT301: 59.9, AIT301: 0.987, AIT302: 7.456, LT302: 79.95 }
  const pi = { PI101: 0.55, PI202: 0.21, PI201: 0.4, PI203: 0.37 }

  it('show the transmitter values the part writes, with units, not the true process values', () => {
    // the true flow (999) and level differ from what the transmitters report: the bubbles follow the transmitters
    const d = I.instrumentDisplays(tx, out({ flow: 999, discharge: 3 }), pi)
    expect(d.tagFT101).toBe('FT-101  125.0 l/min')
    expect(d.tagLT101).toBe('LT-101  61.2 %')
    expect(d.tagPT101).toBe('PT-101  0.61 bar')
    expect(d.tagDPT201).toBe('DPT-201  0.123 bar')
    expect(d.tagVT101).toBe('VT-101  0.21 g  2.1 mm/s')
    expect(d.tagAIT302).toBe('AIT-302  pH 7.46')
    expect(d.tagPI101).toBe('PI-101  0.55 bar')
    for (const text of Object.values(d)) expect(text).not.toMatch(/TRUTH|999/)
  })

  it('format an out-of-range transmitter value as it is, and a dash for no number', () => {
    const d = I.instrumentDisplays({ ...tx, LT301: -25, FT101: Number.NaN }, out({}), pi)
    expect(d.tagLT301).toBe('LT-301  -25.0 %')
    expect(d.tagFT101).toBe('FT-101  ---- l/min')
  })

  it('read the PLC view where the controller has a reading, and the part\'s own value where it has none', () => {
    const plc: Record<string, number | boolean> = { FT101: 80, LT101_Q: false, ZSC201: false }
    const v = I.plcView(tx, out({ xv201Closed: true }), (t) => plc[t])
    expect(v.tx.FT101).toBe(80)
    expect(v.tx.LT101).toBe(tx.LT101)
    expect(v.fb.xv201Closed).toBe(false)
    expect([...v.bad]).toEqual(['LT101'])
    // no controller scanning: everything as the part wrote it, and nothing bad
    const none = I.plcView(tx, out({ xv201Closed: true }), () => undefined)
    expect(none.tx).toEqual(tx)
    expect(none.fb.xv201Closed).toBe(true)
    expect(none.bad.size).toBe(0)
  })

  it('mark a bad tag after its value, on every bubble that shows it', () => {
    const d = I.instrumentDisplays({ ...tx, P101_VIB_VEL: -2.5 }, out({}), pi, new Set(['P101_VIB_VEL']))
    expect(d.tagVT101).toBe('VT-101  0.21 g  -2.5 mm/s  BAD')
    expect(d.tagFT101).toBe('FT-101  125.0 l/min')
    expect(I.badRims(new Set(['P101_VIB_VEL']))).toMatchObject({ tagVT101Bad: true, tagFT101Bad: false })
    // a red rim for every wired bubble, declared as the part's lamps; none for the local gauges
    expect(Object.keys(I.badRims(new Set()))).toHaveLength(17)
    for (const name of Object.keys(I.badRims(new Set()))) expect(I.INSTRUMENT_LAMPS).toContain(name)
    expect(I.INSTRUMENT_LAMPS).not.toContain('tagPI101Bad')
  })

  it('show the switch states the part writes', () => {
    const d = I.instrumentDisplays(tx, out({ lshh101: true, xv101Open: true, xv201Closed: false }), pi)
    expect(d.tagLSHH101).toBe('LSHH-101  TRIP')
    expect(d.tagLSHH301).toBe('LSHH-301  normal')
    expect(d.tagZSO101).toBe('ZSO-101  OPEN')
    expect(d.tagZSC201).toBe('ZSC-201  not closed')
  })
})

describe('the step driver', () => {
  it('turns each needle to its own gauge reading, the indicators with the valves, and publishes every caption', () => {
    const shown: Record<string, string> = {}
    const ctx: FakeCtx = { params: { showInstrumentTags: true }, joints: {}, lamps: {}, display: (n, v) => (shown[n] = v) }
    const o = { ...out({ flow: 125, discharge: 1.1, filterDp: 0.2, lshh301: true }), t: 10 }
    I.createInstrumentDriver(INSTRUMENT_SITE).drive(ctx, { FT101: 125 }, o, { p202Speed: 0, xv101: 1, xv201: 0.5, xv202: 0 })
    const pi = I.gaugePressures(o, 0, z)
    expect(ctx.joints.PI101Needle).toBeCloseTo(I.needleAngle(pi.PI101, 4), 9)
    expect(ctx.joints.PI201Needle).toBeCloseTo(I.needleAngle(pi.PI201, 4), 9)
    expect(ctx.joints.PI203Needle).toBeCloseTo(I.needleAngle(pi.PI203, 4), 9)
    expect(ctx.joints.PI202Needle).toBeCloseTo(I.needleAngle(pi.PI202, 1.6), 9)
    expect(ctx.joints.PI101Needle).not.toBeCloseTo(I.needleAngle(0, 4), 3)
    expect(ctx.joints.XV101Indicator).toBeCloseTo(Math.PI / 2, 6)
    expect(ctx.joints.XV201Indicator).toBeCloseTo(Math.PI / 4, 6)
    expect(ctx.lamps).toMatchObject({ LSHH101Led: false, LSHH301Led: true, tagFT101Bad: false })
    expect(shown.tagFT101).toBe('FT-101  125.0 l/min')
    expect(Object.keys(shown)).toHaveLength(21)
  })

  it("shows what the PLC reads: a stuck value on the bubble, and a disconnect's value with BAD and a lit red rim", () => {
    const shown: Record<string, string> = {}
    const ctx: FakeCtx = { params: { showInstrumentTags: true }, joints: {}, lamps: {}, display: (n, v) => (shown[n] = v) }
    const plc: Record<string, number | boolean> = { FT101: 80, FT101_Q: true, LT301: -25, LT301_Q: false, LSHH101: true }
    const o = { ...out({ flow: 125, lshh101: false }), t: 10 }
    I.createInstrumentDriver(INSTRUMENT_SITE).drive(ctx, { FT101: 125, LT301: 60 }, o, { p202Speed: 0, xv101: 0, xv201: 0, xv202: 0 }, (t) => plc[t])
    expect(shown.tagFT101).toBe('FT-101  80.0 l/min')
    expect(shown.tagLT301).toBe('LT-301  -25.0 %  BAD')
    expect(shown.tagLSHH101).toBe('LSHH-101  TRIP')
    expect(ctx.lamps.tagFT101Bad).toBe(false)
    expect(ctx.lamps.tagLT301Bad).toBe(true)
    // the switch's own LED follows the plant, not the PLC's reading
    expect(ctx.lamps.LSHH101Led).toBe(false)
  })

  it('publishes no captions while the tags are hidden', () => {
    const shown: Record<string, string> = {}
    const ctx: FakeCtx = { params: { showInstrumentTags: false }, joints: {}, lamps: {}, display: (n, v) => (shown[n] = v) }
    I.createInstrumentDriver(INSTRUMENT_SITE).drive(ctx, {}, { ...out({}), t: 1 }, { p202Speed: 0, xv101: 0, xv201: 0, xv202: 0 })
    expect(shown).toEqual({})
    expect(ctx.joints.PI101Needle).toBeDefined()
  })
})

describe('identification', () => {
  it('gives every instrument with a tag bubble an engraved tag plate', () => {
    const { plantRig } = V
    const names = new Set(plantRig().links.map((l) => l.name))
    const bubbles = [...names].filter((n) => /^tag[A-Z0-9]+Value$/.test(n)).map((n) => n.slice(3, -5))
    expect(bubbles).toHaveLength(21)
    for (const id of bubbles) expect(names, id).toContain(`lbl${id}`)
  })
})

describe('the I/O list', () => {
  it('wires every transmitter and switch the part writes, and no two signals share a point', () => {
    const part = readFileSync(new URL('../../examples/projects/water-treatment/parts/wtp.plant/part.js', import.meta.url), 'utf8')
    const block = (name: string) => part.slice(part.indexOf(`const ${name} = [`), part.indexOf(']\n', part.indexOf(`const ${name} = [`)))
    const tags = [...`${block('TRANSMITTERS')}${block('FEEDBACKS')}${block('COMMANDS')}`.matchAll(/\['([A-Z0-9_]+)'/g)].map((m) => m[1]!)
    expect(tags.length).toBeGreaterThan(25)
    for (const t of tags) expect(I.IO_LIST, t).toHaveProperty(t)
    const points = Object.values(I.IO_LIST).filter(([, p]) => p !== 'PN').map(([c, p]) => `${c} ${p}`)
    expect(new Set(points).size).toBe(points.length)
  })

  it('captions name the PLC, the cabinet and the point', () => {
    expect(I.ioCaption(['FT101'])).toBe('PLC-01 · RIO-01 · AI-1.0')
    expect(I.ioCaption(['LT101'])).toBe('PLC-01 · AI-4.0')
    expect(I.ioCaption(['P101_VIB', 'P101_VIB_VEL'])).toBe('PLC-01 · RIO-01 · AI-1.2/1.3')
    expect(I.ioCaption([])).toBe('local gauge · not wired')
  })
})
