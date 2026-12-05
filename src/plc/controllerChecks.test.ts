// The pieces of the multi-controller checks that need no project folder (controllerChecks.ts, and the bare-name warning
// in sceneProgram.ts as it counts a table's instances per controller). multiPlcChecks.test.ts runs the CLIs end to end.

import { describe, expect, it } from 'vitest'
import type { Controller } from '../core/controller'
import type { ScenePlc } from '../core/scene/scenePlcs'
import { controllersAt, ruleColumnTags, spansControllers } from './controllerChecks'
import { wrappedProgramWarning } from './sceneProgram'

const plc = (name: string): ScenePlc => ({ name, runsOn: 'app', protocol: 'serve', connect: true })

const SOURCE = `FUNCTION_BLOCK Hold
VAR_INPUT x : BOOL; END_VAR
END_FUNCTION_BLOCK

PROGRAM Intake
VAR_INPUT LT101 : REAL; END_VAR
VAR_OUTPUT P101_RUN : BOOL; END_VAR
P101_RUN := LT101 > 80.0;
END_PROGRAM

PROGRAM Filtration
VAR_INPUT DPT201 : REAL; END_VAR
VAR_OUTPUT BW_REQ : BOOL; END_VAR
BW_REQ := DPT201 > 0.6;
END_PROGRAM
`

/** PLC01 runs Intake, PLC02 runs Filtration: every PROGRAM, one instance per controller */
const TABLE: Controller = {
  tasks: [
    { name: 'T01', intervalMs: 100, priority: 10 },
    { name: 'T02', intervalMs: 100, priority: 10, plc: 'PLC02' },
  ],
  programs: [
    { name: 'Intake', type: 'Intake', task: 'T01' },
    { name: 'Filtration', type: 'Filtration', task: 'T02' },
  ],
}

describe('ruleColumnTags', () => {
  it('keeps the tags a dataset rule names, reads a true-value column as its tag, and drops t, label and fault columns', () => {
    expect(ruleColumnTags(['t', 'PLC02::DPT201', 'PLC02::DPT201__true', 'fault:sensorStuck:LT101', 'label', 'TRUTH_LT301'])).toEqual(['PLC02::DPT201', 'TRUTH_LT301'])
  })
})

describe('spansControllers', () => {
  it('is false for a project on one controller, so its checks stay as they were', () => {
    expect(spansControllers(null, undefined)).toBe(false)
    expect(spansControllers({ ...TABLE, tasks: [TABLE.tasks[0]!] }, [plc('PLC01')])).toBe(false)
  })
  it('is true when the scene lists several controllers, or a task runs on one other than the default', () => {
    expect(spansControllers(null, [plc('PLC01'), plc('PLC02')])).toBe(true)
    expect(spansControllers(TABLE, undefined)).toBe(true)
    expect(spansControllers(TABLE, [plc('PLC02')])).toBe(false)
  })
})

describe('controllersAt', () => {
  const at = controllersAt(SOURCE, TABLE, 'PLC01')
  it('names the controllers that run the PROGRAM a place is in', () => {
    expect(at(SOURCE.indexOf('BW_REQ :='))).toEqual(['PLC02'])
    expect(at(SOURCE.indexOf('P101_RUN :='))).toEqual(['PLC01'])
  })
  it('names none for a place outside every PROGRAM, which every controller compiles', () => {
    expect(at(SOURCE.indexOf('FUNCTION_BLOCK'))).toEqual([])
  })
})

describe('wrappedProgramWarning with a table across controllers', () => {
  const refs = ['LT101', 'P101_RUN', 'PLC02::DPT201', 'PLC02::BW_REQ']
  it('says nothing when the default controller runs one PROGRAM: its variables keep their bare names', () => {
    expect(wrappedProgramWarning('Works', SOURCE, refs, { controller: TABLE, defaultName: 'PLC01' })).toBeNull()
  })
  it('still warns, as before, when the PROGRAMs are counted without the table', () => {
    expect(wrappedProgramWarning('Works', SOURCE, refs)).toContain('the whole program is inside PROGRAMs Intake, Filtration')
  })
  it("warns when the default controller itself runs two PROGRAMs, counting only its own", () => {
    const both: Controller = { tasks: [TABLE.tasks[0]!], programs: [{ name: 'Intake', type: 'Intake', task: 'T01' }, { name: 'Filtration', type: 'Filtration', task: 'T01' }] }
    expect(wrappedProgramWarning('Works', SOURCE, refs, { controller: both, defaultName: 'PLC01' })).toContain('PROGRAMs Intake, Filtration')
  })
})
