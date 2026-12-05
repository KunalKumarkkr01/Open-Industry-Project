// ctx.readPlcInput through the real runner: a part reads what the controller was handed as its inputs, a signal
// fault included, while the tags it writes (and so the program's view and the dataset's true values) stay its own.
// A reactive part that reads it is called when it changes; one that does not is left waiting.

import initJolt from 'jolt-physics'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { unregisterPackage } from '../../core/parts/partRegistry'
import { PROJECT_VERSION } from '../../core/project/project'
import type { ProjectJSON } from '../../core/project/project'
import { SCENE_VERSION } from '../../core/types'
import type { SdkPart } from '../../core/types'
import type { TestSpec } from '../../core/project/projectTest'
import { buildPackage } from '../../sim/buildPackage'
import { runProjectTest } from './projectTestRunner'
import { waitCheck } from '../../sim/partSleep'
import { plcInputView } from '../../sim/plcHost'

// every part left out of a step unasked is asked the long way too, and the two must agree (partSleep.ts)
beforeAll(() => void (waitCheck.on = true))
afterAll(() => void (waitCheck.on = false))

const Jolt = await initJolt()

// LT101 = 50 + 10·t with a good quality bit; it reports back what the controller read of both
const TRANSMITTER = `
definePart({
  joints: ['j1'],
  step(ctx) {
    ctx.writeNumber('LT101', 50 + 10 * ctx.simTime)
    ctx.writeTag('LT101_Q', true)
    const seen = ctx.readPlcInput('LT101')
    ctx.writeTag('SeenSet', seen !== undefined)
    if (seen !== undefined) ctx.writeNumber('Seen', seen)
    if (ctx.readPlcInput('LT101_Q') !== undefined) ctx.writeTag('SeenQ', ctx.readPlcInput('LT101_Q'))
  },
})
`

// a reactive part that reads it, and one that does not and counts its calls
const REACTIVE = `
definePart({
  joints: ['j1'],
  react(ctx) {
    const seen = ctx.readPlcInput('LT101')
    if (seen !== undefined) ctx.writeNumber('SeenR', seen)
  },
})
`
const COUNTER = `
let calls = 0
definePart({
  joints: ['j1'],
  react(ctx) { calls++; ctx.writeNumber('CounterCalls', calls) },
})
`

const PROGRAM = 'VAR_INPUT LT101 : REAL; LT101_Q : BOOL; END_VAR\nVAR_OUTPUT Level : REAL; END_VAR\nLevel := LT101;'
// its only output settles on the first scan, so a reactive part is not woken by the outputs
const QUIET_PROGRAM = 'VAR_INPUT LT101 : REAL; END_VAR\nVAR_OUTPUT Ready : BOOL; END_VAR\nReady := LT101 > 0.0;'

const rig = {
  kind: 'rig' as const,
  links: [
    { name: 'base', shape: { kind: 'frame' as const }, offset: [0, 0, 0] as [number, number, number] },
    { name: 'arm', parent: 'base', shape: { kind: 'box' as const, size: [0.1, 0.1, 0.1] as [number, number, number] }, offset: [0, 0.2, 0] as [number, number, number] },
  ],
  joints: [{ name: 'j1', link: 'arm', type: 'revolute' as const, axis: [0, 1, 0] as [number, number, number], min: -1, max: 1 }],
}

const PACKAGES = { 'test.xmtr': TRANSMITTER, 'test.reactSeen': REACTIVE, 'test.counter': COUNTER }

/** The scene: the transmitter, a reactive reader and a reactive part that reads nothing, run by `program`. */
function project(program = PROGRAM): ProjectJSON {
  const part = (id: string, packageId: string): SdkPart => ({ id, type: 'part', packageId, position: [0, 0, 0], rotationY: 0, params: {} }) as SdkPart
  return {
    version: PROJECT_VERSION,
    name: 'PLC inputs',
    packages: Object.entries(PACKAGES).map(([id, src]) => buildPackage({ id, name: id, geometry: rig }, src)),
    scene: { version: SCENE_VERSION, parts: [part('lt', 'test.xmtr'), part('r', 'test.reactSeen'), part('c', 'test.counter')] },
    stProgram: program,
  }
}

const failures = (spec: TestSpec, program?: string): string[] =>
  runProjectTest(Jolt, project(program), spec)
    .checks.filter((c) => !c.ok)
    .map((c) => c.detail)

describe('ctx.readPlcInput', () => {
  afterEach(() => {
    for (const id of Object.keys(PACKAGES)) unregisterPackage(id)
  })

  it('is undefined before the first scan, then reads what the program read, one step behind the part', () => {
    expect(
      failures({
        duration: 3,
        checks: [
          { at: 0, tag: 'SeenSet', equals: false },
          { always: true, from: 0.1, tag: 'SeenSet', equals: true },
          { at: 2, tag: 'Seen', near: 70, tolerance: 0.5 },
          { at: 2, tag: 'Level', near: 70, tolerance: 0.5 },
          { always: true, from: 0.1, tag: 'SeenQ', equals: true },
        ],
      }),
    ).toEqual([])
  })

  it('reads a sensorStuck value, as the program does, while the part keeps writing the true level', () => {
    expect(
      failures({
        duration: 3,
        faults: [{ at: 1, until: 2, kind: 'sensorStuck', tag: 'LT101', value: 12 }],
        checks: [
          { always: true, from: 1.05, until: 1.95, tag: 'Seen', equals: 12 },
          { always: true, from: 1.2, until: 1.95, tag: 'Level', equals: 12 },
          { always: true, from: 1.05, until: 1.95, tag: 'SeenR', equals: 12 },
          // the fault lifts and both read the transmitter again
          { at: 2.5, tag: 'Seen', near: 75, tolerance: 0.5 },
          { at: 2.5, tag: 'SeenR', near: 75, tolerance: 0.5 },
        ],
      }),
    ).toEqual([])
  })

  it('reads a disconnect: the under-range value and a bad quality bit', () => {
    expect(
      failures({
        duration: 3,
        faults: [{ at: 1, until: 2, kind: 'sensorDisconnect', tag: 'LT101', lo: 0, hi: 100 }],
        checks: [
          { always: true, from: 1.05, until: 1.95, tag: 'Seen', equals: -25 },
          { always: true, from: 1.05, until: 1.95, tag: 'SeenQ', equals: false },
          { at: 2.5, tag: 'SeenQ', equals: true },
        ],
      }),
    ).toEqual([])
  })

  it('wakes a reactive part that reads it as it changes, and leaves one that does not waiting', () => {
    expect(
      failures({
        duration: 3,
        checks: [
          { at: 2, tag: 'SeenR', near: 70, tolerance: 0.5 },
          { at: 2.9, tag: 'SeenR', near: 79, tolerance: 0.5 },
          // the first steps (no outputs, then the first scan's) and nothing after: the program's outputs hold
          { at: 2.9, tag: 'CounterCalls', max: 5 },
        ],
      }, QUIET_PROGRAM),
    ).toEqual([])
  })
})

describe('plcInputView', () => {
  it('is the writes themselves with no force on them, and a copy with each force on a tag the parts write', () => {
    const writes = { FT101: 125, FT101_Q: true }
    expect(plcInputView(writes, {})).toBe(writes)
    expect(plcInputView(writes, { Other: 3 })).toBe(writes)
    const forced = plcInputView(writes, { FT101: 80, P101_RUN: true, Text: 'x' })
    expect(forced).toEqual({ FT101: 80, FT101_Q: true })
    expect(writes.FT101).toBe(125)
  })
})
