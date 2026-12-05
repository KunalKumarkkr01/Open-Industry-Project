// The instrument and equipment faults (sensorStuck on a REAL tag, sensorDrift, sensorNoise, sensorDisconnect,
// equipmentFault), their spec validation, and the fixed-rate dataset sampler. The runner's half, with a real part
// and program, is in editor/project/projectTestRunnerFaults.test.ts.

import { describe, expect, it } from 'vitest'
import { DatasetSampler, describeFault, disconnectValue, FaultInjector, faultTarget, gaussian, rampValue, validateTestSpec } from './projectTest'
import type { ResolvedFault, TestFault } from './projectTest'

const base = { duration: 100, checks: [{ at: 1, tag: 'x', equals: true }] }
const faultsOf = (faults: unknown[]) => validateTestSpec({ ...base, faults })
const errorsOf = (faults: unknown[]): string[] => {
  const r = faultsOf(faults)
  return r.ok ? [] : r.errors
}

describe('validateTestSpec - value faults', () => {
  it('accepts each new kind and keeps exactly its own fields', () => {
    const r = faultsOf([
      { at: 1, kind: 'sensorStuck', tag: 'LT101' },
      { at: 1, until: 5, kind: 'sensorStuck', tag: 'LT101', value: 42.5 },
      { at: 2, kind: 'sensorDrift', tag: 'PT101', rate: 0.01 },
      { at: 3, kind: 'sensorNoise', tag: 'FT101', sigma: 2 },
      { at: 3, kind: 'sensorNoise', tag: 'FT101', sigma: 2, seed: 7 },
      { at: 4, until: 6, kind: 'sensorDisconnect', tag: 'LT101', lo: 0, hi: 100 },
      { at: 5, kind: 'equipmentFault', tag: 'SIM_P101_BEARING', from: 0, to: 0.8, rampSeconds: 60 },
    ])
    expect(r.ok && r.spec.faults).toEqual([
      { at: 1, kind: 'sensorStuck', tag: 'LT101' },
      { at: 1, until: 5, kind: 'sensorStuck', tag: 'LT101', value: 42.5 },
      { at: 2, kind: 'sensorDrift', tag: 'PT101', rate: 0.01 },
      { at: 3, kind: 'sensorNoise', tag: 'FT101', sigma: 2 },
      { at: 3, kind: 'sensorNoise', tag: 'FT101', sigma: 2, seed: 7 },
      { at: 4, until: 6, kind: 'sensorDisconnect', tag: 'LT101', lo: 0, hi: 100 },
      { at: 5, kind: 'equipmentFault', tag: 'SIM_P101_BEARING', from: 0, to: 0.8, rampSeconds: 60 },
    ])
  })

  it('keeps the BOOL sensorStuck as it was: a part and a true or false value', () => {
    const r = faultsOf([{ at: 1, kind: 'sensorStuck', part: 'pe1', value: true }])
    expect(r.ok && r.spec.faults).toEqual([{ at: 1, kind: 'sensorStuck', part: 'pe1', value: true }])
    expect(errorsOf([{ at: 1, kind: 'sensorStuck', part: 'pe1' }])).toEqual(['faults[0].value must be true or false: what the stuck sensor reads'])
  })

  it('names what is wrong with each field', () => {
    expect(errorsOf([{ at: 1, kind: 'sensorDrift', tag: 'PT101' }])).toEqual(['faults[0].rate is required for sensorDrift'])
    expect(errorsOf([{ at: 1, kind: 'sensorDrift', tag: 'PT101', rate: 'fast' }])).toEqual(['faults[0].rate must be a finite number'])
    expect(errorsOf([{ at: 1, kind: 'sensorNoise', tag: 'FT101', sigma: 0 }])).toEqual(['faults[0].sigma must be above 0: the noise\'s standard deviation'])
    expect(errorsOf([{ at: 1, kind: 'sensorNoise', tag: 'FT101', sigma: 1, seed: 1.5 }])).toEqual(['faults[0].seed must be a whole number'])
    expect(errorsOf([{ at: 1, kind: 'sensorNoise', tag: 'FT101', sigma: 1, rate: 2 }])).toEqual(['faults[0].rate is only for sensorDrift'])
    expect(errorsOf([{ at: 1, kind: 'sensorDisconnect', tag: 'LT101', lo: 100, hi: 0 }])).toEqual(['faults[0]: hi (0) must be above lo (100): the transmitter\'s range'])
    expect(errorsOf([{ at: 1, kind: 'sensorDisconnect', tag: 'LT101', lo: 0 }])).toEqual(['faults[0].hi is required for sensorDisconnect'])
    expect(errorsOf([{ at: 1, kind: 'equipmentFault', tag: 'P101_BEARING', from: 0, to: 1, rampSeconds: 5 }])).toEqual([
      'faults[0].tag must be a SIM_ tag (equipment degradation a part reads), not "P101_BEARING"',
    ])
    expect(errorsOf([{ at: 1, kind: 'equipmentFault', tag: 'SIM_X', from: 0, to: 1, rampSeconds: -1 }])).toEqual(['faults[0].rampSeconds must be a time ≥ 0'])
    expect(errorsOf([{ at: 1, kind: 'sensorDrift', rate: 1 }])).toEqual(['faults[0].tag must be a tag name'])
    expect(errorsOf([{ at: 1, kind: 'sensorDrift', part: 'lt', tag: 'LT101', rate: 1 }])).toEqual(['faults[0].part is not for sensorDrift: it names a tag ("tag")'])
    expect(errorsOf([{ at: 1, kind: 'sensorStuck', part: 'lt', tag: 'LT101', value: true }])).toEqual([
      'faults[0]: a sensorStuck takes "part" (a BOOL sensor) or "tag" (a REAL transmitter), not both',
      'faults[0].value must be a number: what the stuck transmitter reads (leave it out to hold the value at onset)',
    ])
    expect(errorsOf([{ at: 1, kind: 'actuatorDead', part: 'm1', tag: 'Run' }])).toEqual([
      'faults[0].tag is only for a REAL sensorStuck, sensorDrift, sensorNoise, sensorDisconnect and equipmentFault',
    ])
    expect(errorsOf([{ at: 1, kind: 'sensorDrift', tag: 'PT101', rate: 1, typo: 1 }])[0]).toMatch(/^faults\[0\]\.typo is not a key here/)
  })

  it('describes a value fault by its tag', () => {
    const f: TestFault = { at: 0, kind: 'sensorDrift', tag: 'PT101', rate: 1 }
    expect(describeFault(f)).toBe('sensorDrift(PT101)')
    expect(faultTarget(f)).toBe('PT101')
    expect(faultTarget({ at: 0, kind: 'commsLoss' })).toBe('all')
    expect(faultTarget({ at: 0, kind: 'jam', zone: { min: [4, 0, -0.5], max: [5, 1, 0.5] } })).toBe('4 0 -0.5..5 1 0.5')
  })
})

/** The injector's toPlc output for one value fault over a list of (time, live value) steps. */
function run(r: ResolvedFault, steps: [number, Record<string, number | boolean>][], side: ResolvedFault['side'] = 'toPlc') {
  const inj = new FaultInjector([r])
  return steps.map(([t, live]) => inj.overrides(side, t, live))
}

describe('FaultInjector - value faults', () => {
  it('sensorStuck on a REAL tag holds the value it read at onset, only inside its window', () => {
    const r: ResolvedFault = { fault: { at: 1, until: 3, kind: 'sensorStuck', tag: 'LT' }, side: 'toPlc', forced: {}, tag: 'LT' }
    expect(run(r, [[0.5, { LT: 10 }], [1, { LT: 11 }], [2, { LT: 12 }], [2.99, { LT: 13 }], [3, { LT: 14 }]])).toEqual([{}, { LT: 11 }, { LT: 11 }, { LT: 11 }, {}])
  })

  it('sensorStuck with a value reads that value', () => {
    const r: ResolvedFault = { fault: { at: 1, kind: 'sensorStuck', tag: 'LT', value: 99 }, side: 'toPlc', forced: {}, tag: 'LT' }
    expect(run(r, [[1, { LT: 11 }], [2, { LT: 12 }]])).toEqual([{ LT: 99 }, { LT: 99 }])
  })

  it('sensorDrift adds rate times the time since onset', () => {
    const r: ResolvedFault = { fault: { at: 10, kind: 'sensorDrift', tag: 'PT', rate: 0.5 }, side: 'toPlc', forced: {}, tag: 'PT' }
    expect(run(r, [[9, { PT: 2 }], [10, { PT: 2 }], [14, { PT: 2 }], [20, { PT: 3 }]])).toEqual([{}, { PT: 2 }, { PT: 4 }, { PT: 8 }])
  })

  it('sensorDisconnect reads 0 mA and drives the quality tag false when the run has one', () => {
    const fault: TestFault = { at: 1, until: 2, kind: 'sensorDisconnect', tag: 'LT', lo: 0, hi: 100 }
    const withQ: ResolvedFault = { fault, side: 'toPlc', forced: {}, tag: 'LT', quality: { key: 'LT_Q', always: false } }
    expect(run(withQ, [[0, { LT: 50, LT_Q: true }], [1, { LT: 50, LT_Q: true }], [2, { LT: 50, LT_Q: true }]])).toEqual([{}, { LT: -25, LT_Q: false }, {}])
    // no quality tag in the run: none is made up
    expect(run(withQ, [[1, { LT: 50 }]])).toEqual([{ LT: -25 }])
    // the program declares one: it is forced whether a part writes it or not
    const declared: ResolvedFault = { ...withQ, quality: { key: 'LT_Q', always: true } }
    expect(run(declared, [[1, { LT: 50 }]])).toEqual([{ LT: -25, LT_Q: false }])
    expect(disconnectValue(4, 20)).toBe(0)
  })

  it('sensorNoise is the same on every run with one seed, different with another, and of the asked sigma', () => {
    const noise = (seed: number) => {
      const r: ResolvedFault = { fault: { at: 0, kind: 'sensorNoise', tag: 'FT', sigma: 2, seed }, side: 'toPlc', forced: {}, tag: 'FT' }
      return run(r, Array.from({ length: 4000 }, (_, i): [number, Record<string, number>] => [i * 0.01, { FT: 100 }])).map((o) => (o.FT as number) - 100)
    }
    const a = noise(1)
    expect(noise(1)).toEqual(a)
    expect(noise(2)).not.toEqual(a)
    const mean = a.reduce((s, v) => s + v, 0) / a.length
    const sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / a.length)
    expect(Math.abs(mean)).toBeLessThan(0.15)
    expect(sd).toBeGreaterThan(1.9)
    expect(sd).toBeLessThan(2.1)
    // two noise faults on different tags with one seed draw different noise
    const on = (tag: string): ResolvedFault => ({ fault: { at: 0, kind: 'sensorNoise', tag, sigma: 1, seed: 1 }, side: 'toPlc', forced: {}, tag })
    const both = new FaultInjector([on('A'), on('B')]).overrides('toPlc', 0, { A: 0, B: 0 })
    expect(both.A).not.toBe(both.B)
    // the generator alone is repeatable
    const g1 = gaussian(5)
    const g2 = gaussian(5)
    expect([g1(), g1(), g1()]).toEqual([g2(), g2(), g2()])
  })

  it('a later fault on the same tag acts on what the earlier one left', () => {
    const stuck: ResolvedFault = { fault: { at: 0, kind: 'sensorStuck', tag: 'PT', value: 5 }, side: 'toPlc', forced: {}, tag: 'PT' }
    const drift: ResolvedFault = { fault: { at: 0, kind: 'sensorDrift', tag: 'PT', rate: 1 }, side: 'toPlc', forced: {}, tag: 'PT' }
    expect(new FaultInjector([stuck, drift]).overrides('toPlc', 2, { PT: 1 })).toEqual({ PT: 7 })
  })

  it('refuses a REAL fault on a BOOL tag, and lists a fault that never found its tag', () => {
    const r: ResolvedFault = { fault: { at: 0, kind: 'sensorDrift', tag: 'PE', rate: 1 }, side: 'toPlc', forced: {}, tag: 'PE' }
    expect(() => run(r, [[0, { PE: true }]])).toThrow(/"PE" reads true, not a number; a sensorDrift fault acts on a REAL tag/)
    const inj = new FaultInjector([r])
    inj.overrides('toPlc', 0, { Other: 1 })
    expect(inj.untouched()).toEqual([r])
    inj.overrides('toPlc', 1, { PE: 1 })
    expect(inj.untouched()).toEqual([])
  })

  it('equipmentFault ramps its SIM_ tag toward the parts, and is absent outside its window', () => {
    const r: ResolvedFault = { fault: { at: 10, until: 40, kind: 'equipmentFault', tag: 'SIM_W', from: 0.2, to: 0.8, rampSeconds: 20 }, side: 'toPart', forced: {}, tag: 'SIM_W' }
    const out = run(r, [[5, {}], [10, {}], [20, {}], [30, {}], [35, {}], [40, {}]], 'toPart')
    expect(out.map((o) => (o.SIM_W === undefined ? undefined : Number((o.SIM_W as number).toFixed(9))))).toEqual([undefined, 0.2, 0.5, 0.8, 0.8, undefined])
    // nothing on the PLC side
    expect(new FaultInjector([r]).overrides('toPlc', 20, {})).toEqual({})
    expect(rampValue(0, 0.8, 1200, 600)).toBe(0.4)
    expect(rampValue(0, 1, 0, 0)).toBe(1)
  })
})

describe('DatasetSampler', () => {
  const faults: TestFault[] = [
    { at: 1, until: 2, kind: 'sensorDisconnect', tag: 'LT', lo: 0, hi: 100 },
    { at: 1.5, kind: 'equipmentFault', tag: 'SIM_W', from: 0, to: 1, rampSeconds: 1 },
    { at: 3, kind: 'sensorDrift', tag: 'LT', rate: 1 },
    { at: 3, kind: 'sensorDrift', tag: 'LT', rate: 2 },
  ]

  it('writes a row at each sample time, with true values, one column per fault and a joined label', () => {
    const s = new DatasetSampler(2, ['LT', 'Run'], faults)
    // a 10 Hz run: a row at 0, 0.5, 1, ...
    for (let i = 1; i <= 40; i++) {
      const t = i / 10
      const time = (i - 1) / 10
      const active = faults.map((f) => f.at <= time + 1e-9 && (f.until === undefined || time + 1e-9 < f.until))
      s.sample(t, { tags: { LT: active[0] ? -25 : 50, Run: !active[0], Other: 1, '\u0000probe0': 3 }, truth: { LT: 50 }, active })
    }
    expect(s.columns()).toEqual(['t', 'LT', 'Run', 'LT__true', 'fault:sensorDisconnect:LT', 'fault:equipmentFault:SIM_W', 'fault:sensorDrift:LT', 'fault:sensorDrift:LT#2', 'label'])
    const lines = s.csv().trimEnd().split('\n')
    expect(lines.length).toBe(1 + 9) // 0 .. 4 s at 2 Hz
    expect(lines[1]).toBe('0,50,1,50,0,0,0,0,normal')
    expect(lines[3]).toBe('1,50,1,50,0,0,0,0,normal') // the step sampled at 1 s ran from 0.9 s, before the fault
    expect(lines[4]).toBe('1.5,-25,0,50,1,0,0,0,sensorDisconnect')
    expect(lines[5]).toBe('2,-25,0,50,1,1,0,0,sensorDisconnect+equipmentFault')
    expect(lines[9]).toBe('4,50,1,50,0,1,1,1,equipmentFault+sensorDrift')
  })

  it('with every tag, lists the tags it saw by name, and repeats a row when a step is longer than the period', () => {
    const s = new DatasetSampler(4, 'all', [])
    s.sample(0.5, { tags: { b: 2, a: 'x,y' }, truth: {}, active: [] })
    expect(s.columns()).toEqual(['t', 'a', 'b', 'label'])
    expect(s.csv()).toBe('t,a,b,label\n0,"x,y",2,normal\n0.25,"x,y",2,normal\n0.5,"x,y",2,normal\n')
    expect(() => new DatasetSampler(0, 'all', [])).toThrow(/positive number/)
  })

  it('says when a row is due, and keeps none on a step before it', () => {
    const s = new DatasetSampler(2, 'all', [])
    expect(s.due(0)).toBe(true)
    s.sample(0, { tags: { a: 1 }, truth: {}, active: [] })
    expect(s.due(0.25)).toBe(false)
    s.sample(0.25, { tags: { a: 2 }, truth: {}, active: [] })
    expect(s.length).toBe(1)
    expect(s.due(0.5 - 1e-12)).toBe(true) // within the sampler's tolerance of 0.5 s
  })
})
