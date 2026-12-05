// The WTP-B tag bubbles through the real runner on the real project: during a project test's signal fault on FT-101,
// the bubble shows what the PLC reads (the stuck value; a disconnect's value with BAD and a lit red rim), while the
// dataset's true value stays the transmitter's own.

import initJolt from 'jolt-physics'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { folderFilesToProject } from '../../core/project/projectFolder'
import type { ProjectJSON } from '../../core/project/project'
import type { TestSpec } from '../../core/project/projectTest'
import { formatPartDiagnostics, validatePart } from '../../sim/validatePart'
import { runProjectTest } from './projectTestRunner'
// @ts-expect-error - a plain .mjs script helper, untyped
import { readProjectFolder } from '../../../scripts/lib/projectFolderFiles.mjs'

const Jolt = await initJolt()
const FOLDER = join(import.meta.dirname, '../../../examples/projects/water-treatment')
// when the fault starts, and how long after it the bubble is read: past the 0.25 s caption refresh and the one step
// the PLC's inputs trail the part
const FAULT_AT = 5
const SETTLED = 0.5
const STUCK_LPM = 80

/** The water-treatment project as test-project loads it. */
function loadProject(): ProjectJSON {
  const bakePart = (manifestJson: string, behaviorJs: string) => {
    const r = validatePart(JSON.parse(manifestJson), behaviorJs)
    return r.ok && r.package ? { package: r.package } : { error: formatPartDiagnostics(r.diagnostics) }
  }
  const loaded = folderFilesToProject(readProjectFolder(FOLDER), { bakePart })
  if (!loaded.ok) throw new Error(JSON.stringify(loaded.errors))
  return loaded.project
}

/** Run `spec` and record, each step after the fault has settled, FT-101's caption and red-rim lamp. */
function bubbleDuring(spec: TestSpec): { captions: Set<string>; rims: Set<boolean>; failed: string[] } {
  const project = loadProject()
  const plant = project.scene.parts.find((p) => 'packageId' in p && p.packageId === 'wtp.plant')!.id
  const captions = new Set<string>()
  const rims = new Set<boolean>()
  const result = runProjectTest(Jolt, project, spec, {
    onFrame: (frame) => {
      if (frame.simTime < FAULT_AT + SETTLED) return
      captions.add(String(frame.displays?.[plant]?.tagFT101))
      rims.add(frame.lamps?.[plant]?.tagFT101Bad === true)
    },
  })
  return { captions, rims, failed: result.checks.filter((c) => !c.ok).map((c) => c.detail) }
}

describe('WTP-B tag bubbles show what the PLC reads', () => {
  it('a stuck FT-101: the bubble shows the stuck value the PLC reads, the rim stays its colour', () => {
    const { captions, rims, failed } = bubbleDuring({
      duration: FAULT_AT + 2,
      faults: [{ at: FAULT_AT, kind: 'sensorStuck', tag: 'FT101', value: STUCK_LPM }],
      checks: [
        // the PLC reads the stuck value; the true flow is elsewhere
        { always: true, from: FAULT_AT + 0.1, tag: 'FT101', equals: STUCK_LPM },
        { at: FAULT_AT + 1, tag: 'TRUTH_FT101', min: STUCK_LPM + 10 },
      ],
    })
    expect(failed).toEqual([])
    expect([...captions]).toEqual([`FT-101  ${STUCK_LPM.toFixed(1)} l/min`])
    expect([...rims]).toEqual([false])
  }, 60_000)

  it('a disconnected FT-101: the bubble shows the under-range value with BAD, and its rim lights red', () => {
    const { captions, rims, failed } = bubbleDuring({
      duration: FAULT_AT + 2,
      faults: [{ at: FAULT_AT, kind: 'sensorDisconnect', tag: 'FT101', lo: 0, hi: 250 }],
      checks: [
        { always: true, from: FAULT_AT + 0.1, tag: 'FT101', equals: -62.5 },
        { always: true, from: FAULT_AT + 0.1, tag: 'FT101_Q', equals: false },
      ],
    })
    expect(failed).toEqual([])
    expect([...captions]).toEqual(['FT-101  -62.5 l/min  BAD'])
    expect([...rims]).toEqual([true])
  }, 60_000)
})
