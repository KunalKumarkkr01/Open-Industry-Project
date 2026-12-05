// The instrument and equipment faults through the real runner: a transmitter part reports a level that rises
// 10 %/s, the program copies what it reads to its own outputs, and the faults corrupt the report on the PLC side.
// A SIM_ tag written by an equipment fault reaches a part's ctx.readNumber, in a step part and in a react part.

import initJolt from 'jolt-physics'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { unregisterPackage } from '../../core/parts/partRegistry'
import { PROJECT_VERSION } from '../../core/project/project'
import type { ProjectJSON } from '../../core/project/project'
import { SCENE_VERSION } from '../../core/types'
import type { SdkPart } from '../../core/types'
import { DatasetSampler } from '../../core/project/projectTest'
import type { TestSpec } from '../../core/project/projectTest'
import { buildPackage } from '../../sim/buildPackage'
import { runProjectTest } from './projectTestRunner'
import { waitCheck } from '../../sim/partSleep'

// every part left out of a step unasked is asked the long way too, and the two must agree (partSleep.ts)
beforeAll(() => void (waitCheck.on = true))
afterAll(() => void (waitCheck.on = false))

const Jolt = await initJolt()

// LT101 = 50 + 10·t, its quality bit always good, and what it reads of SIM_WEAR (a tag no program drives)
const TRANSMITTER = `
definePart({
  joints: ['j1'],
  params: {
    levelTag: { type: 'tag', dir: 'out', stType: 'REAL', default: 'LT101' },
    qualityTag: { type: 'tag', dir: 'out', stType: 'BOOL', default: 'LT101_Q' },
  },
  step(ctx) {
    ctx.writeNumber(ctx.params.levelTag, 50 + 10 * ctx.simTime)
    ctx.writeTag(ctx.params.qualityTag, true)
    ctx.writeNumber('WearSeen', ctx.readNumber('SIM_WEAR'))
  },
})
`

// the same read from a part called only when its inputs change
const REACTIVE = `
definePart({
  joints: ['j1'],
  react(ctx) { ctx.writeNumber('WearSeenR', ctx.readNumber('SIM_WEAR')) },
})
`

const PROGRAM = 'VAR_INPUT LT101 : REAL; LT101_Q : BOOL; END_VAR\nVAR_OUTPUT Level : REAL; Healthy : BOOL; END_VAR\nLevel := LT101;\nHealthy := LT101_Q;'

const rig = {
  kind: 'rig' as const,
  links: [
    { name: 'base', shape: { kind: 'frame' as const }, offset: [0, 0, 0] as [number, number, number] },
    { name: 'arm', parent: 'base', shape: { kind: 'box' as const, size: [0.1, 0.1, 0.1] as [number, number, number] }, offset: [0, 0.2, 0] as [number, number, number] },
  ],
  joints: [{ name: 'j1', link: 'arm', type: 'revolute' as const, axis: [0, 1, 0] as [number, number, number], min: -1, max: 1 }],
}

function project(): ProjectJSON {
  const part = (id: string, packageId: string): SdkPart => ({ id, type: 'part', packageId, position: [0, 0, 0], rotationY: 0, params: {} }) as SdkPart
  return {
    version: PROJECT_VERSION,
    name: 'Transmitter',
    packages: [buildPackage({ id: 'test.xmtr', name: 'Transmitter', geometry: rig }, TRANSMITTER), buildPackage({ id: 'test.react', name: 'Reactive', geometry: rig }, REACTIVE)],
    scene: { version: SCENE_VERSION, parts: [part('lt', 'test.xmtr'), part('r', 'test.react')] },
    stProgram: PROGRAM,
  }
}

const failures = (spec: TestSpec): string[] =>
  runProjectTest(Jolt, project(), spec)
    .checks.filter((c) => !c.ok)
    .map((c) => c.detail)

describe('runProjectTest - instrument faults on a REAL tag', () => {
  afterEach(() => {
    unregisterPackage('test.xmtr')
    unregisterPackage('test.react')
  })

  it('without a fault the program reads the true level', () => {
    expect(failures({ duration: 3, checks: [{ at: 2, tag: 'Level', near: 70, tolerance: 0.5 }, { always: true, from: 0.2, tag: 'Healthy', equals: true }] })).toEqual([])
  })

  it('sensorDisconnect: under range and quality false inside the window, the true value after it', () => {
    expect(
      failures({
        duration: 3,
        faults: [{ at: 1, until: 2, kind: 'sensorDisconnect', tag: 'LT101', lo: 0, hi: 100 }],
        checks: [
          { at: 0.9, tag: 'Healthy', equals: true },
          { always: true, from: 1.2, until: 1.9, tag: 'Level', equals: -25 },
          { always: true, from: 1.2, until: 1.9, tag: 'Healthy', equals: false },
          { always: true, from: 1.2, until: 1.9, tag: 'LT101_Q', equals: false }, // a check reads the wire, as the PLC does
          { at: 2.5, tag: 'Level', near: 75, tolerance: 0.5 },
          { at: 2.5, tag: 'Healthy', equals: true },
        ],
      }),
    ).toEqual([])
  })

  it('sensorStuck holds the value at onset, or the given one, and quality stays good', () => {
    expect(
      failures({
        duration: 3,
        faults: [{ at: 1, until: 2, kind: 'sensorStuck', tag: 'LT101' }],
        checks: [
          { always: true, from: 1.2, until: 1.9, tag: 'Level', near: 60, tolerance: 0.4 },
          { always: true, tag: 'Healthy', equals: true, from: 0.2 },
          { at: 2.5, tag: 'Level', near: 75, tolerance: 0.5 },
        ],
      }),
    ).toEqual([])
    expect(failures({ duration: 2, faults: [{ at: 1, kind: 'sensorStuck', tag: 'LT101', value: 12 }], checks: [{ always: true, from: 1.2, tag: 'Level', equals: 12 }] })).toEqual([])
  })

  it('sensorDrift adds rate times the time since onset', () => {
    // at 3 s the level is 80 and the drift 2 x 2 s
    expect(failures({ duration: 4, faults: [{ at: 1, kind: 'sensorDrift', tag: 'LT101', rate: 2 }], checks: [{ at: 0.9, tag: 'Level', near: 59, tolerance: 0.5 }, { at: 3, tag: 'Level', near: 84, tolerance: 0.6 }] })).toEqual([])
  })

  it('refuses a value fault whose tag no part wrote, rather than passing on a run it never touched', () => {
    expect(() => failures({ duration: 1, faults: [{ at: 0.5, kind: 'sensorDrift', tag: 'LT10', rate: 1 }], checks: [{ at: 0.2, tag: 'Level', min: 0 }] })).toThrow(
      /faults\[0\] \(sensorDrift\(LT10\)\): no part wrote "LT10" while the fault was in effect/,
    )
  })
})

describe('runProjectTest - equipmentFault', () => {
  afterEach(() => {
    unregisterPackage('test.xmtr')
    unregisterPackage('test.react')
  })

  it('a part reads the SIM_ tag with ctx.readNumber as it ramps, in step and react, and 0 outside the window', () => {
    expect(
      failures({
        duration: 4,
        faults: [{ at: 1, until: 3, kind: 'equipmentFault', tag: 'SIM_WEAR', from: 0, to: 1, rampSeconds: 1 }],
        checks: [
          { at: 0.5, tag: 'WearSeen', equals: 0 },
          { at: 1.5, tag: 'WearSeen', near: 0.5, tolerance: 0.05 },
          { at: 1.5, tag: 'WearSeenR', near: 0.5, tolerance: 0.05 },
          { at: 2.5, tag: 'WearSeen', equals: 1 },
          { at: 2.5, tag: 'WearSeenR', equals: 1 },
          { at: 3.5, tag: 'WearSeen', equals: 0 },
          { at: 3.5, tag: 'WearSeenR', equals: 0 },
          // the sample carries the tag too, 0 when it is not in effect
          { at: 0.5, tag: 'SIM_WEAR', equals: 0 },
          { at: 1.5, tag: 'SIM_WEAR', near: 0.5, tolerance: 0.05 },
        ],
      }),
    ).toEqual([])
  })
})

describe('runProjectTest - dataset', () => {
  afterEach(() => {
    unregisterPackage('test.xmtr')
    unregisterPackage('test.react')
  })

  const spec: TestSpec = {
    duration: 3,
    faults: [
      { at: 1, until: 2, kind: 'sensorNoise', tag: 'LT101', sigma: 1, seed: 3 },
      { at: 2, kind: 'sensorDisconnect', tag: 'LT101', lo: 0, hi: 100 },
      { at: 0.5, kind: 'equipmentFault', tag: 'SIM_WEAR', from: 0, to: 1, rampSeconds: 1 },
    ],
    checks: [{ at: 0.2, tag: 'Healthy', equals: true }],
  }
  const sampled = (): DatasetSampler => {
    const s = new DatasetSampler(2, ['LT101', 'LT101_Q', 'Level', 'SIM_WEAR'], spec.faults!)
    runProjectTest(Jolt, project(), spec, { dataset: s })
    return s
  }

  it('writes the PLC view, the true values, a column per fault and the label, at the fixed rate', () => {
    const csv = sampled().csv()
    const rows = csv.trimEnd().split('\n').map((l) => l.split(','))
    const head = rows[0]!
    expect(head).toEqual([
      't',
      'LT101',
      'LT101_Q',
      'Level',
      'SIM_WEAR',
      'LT101__true',
      'LT101_Q__true',
      'fault:sensorNoise:LT101',
      'fault:sensorDisconnect:LT101',
      'fault:equipmentFault:SIM_WEAR',
      'label',
    ])
    const col = (name: string) => head.indexOf(name)
    const at = (t: number) => rows.find((r) => r[0] === String(t))!
    expect(rows.length).toBe(1 + 7) // 0 .. 3 s at 2 Hz
    expect(at(0.5)[col('label')]).toBe('normal')
    expect(at(1)[col('label')]).toBe('equipmentFault')
    expect(at(1.5)[col('label')]).toBe('sensorNoise+equipmentFault')
    expect(at(2.5)[col('label')]).toBe('sensorDisconnect+equipmentFault')
    expect(at(2.5).slice(col('fault:sensorNoise:LT101'))).toEqual(['0', '1', '1', 'sensorDisconnect+equipmentFault'])
    // unfaulted, the tag is its true value as the PLC holds it (a REAL, 32 bits); disconnected, the true value goes on rising
    expect(Number(at(0.5)[col('LT101')])).toBeCloseTo(Number(at(0.5)[col('LT101__true')]), 4)
    expect(Number(at(2.5)[col('LT101')])).toBe(-25)
    expect(at(2.5)[col('LT101_Q')]).toBe('0')
    expect(at(2.5)[col('LT101_Q__true')]).toBe('1')
    expect(Number(at(2.5)[col('LT101__true')])).toBeCloseTo(75, 0)
    // noisy: off the true value, not by much
    const off = Math.abs(Number(at(1.5)[col('LT101')]) - Number(at(1.5)[col('LT101__true')]))
    expect(off).toBeGreaterThan(0)
    expect(off).toBeLessThan(5)
    expect(Number(at(1)[col('SIM_WEAR')])).toBeCloseTo(0.5, 1)
  })

  it('is the same dataset on every run', () => {
    expect(sampled().csv()).toBe(sampled().csv())
  })

  // A dataset of every tag is given the whole table only on the steps that keep a row, while the checks read their own
  // few tags on every step: the rows and the verdict must be what they are when every step's sample is whole.
  it('of every tag, holds the values a dataset of named columns holds, and leaves the verdict as it is', () => {
    const named = sampled().csv().trimEnd().split('\n').map((l) => l.split(','))
    const all = new DatasetSampler(2, 'all', spec.faults!)
    const withAll = runProjectTest(Jolt, project(), spec, { dataset: all })
    const rows = all.csv().trimEnd().split('\n').map((l) => l.split(','))
    expect(rows.length).toBe(named.length)
    expect(rows[0]).toEqual(expect.arrayContaining(['LT101', 'LT101_Q', 'Level', 'SIM_WEAR', 'Healthy', 'WearSeen']))
    for (const name of named[0]!) {
      const k = rows[0]!.indexOf(name)
      const j = named[0]!.indexOf(name)
      expect(rows.map((r) => r[k]), name).toEqual(named.map((r) => r[j]))
    }
    const without = runProjectTest(Jolt, project(), spec)
    expect(withAll.checks).toEqual(without.checks)
  })
})
