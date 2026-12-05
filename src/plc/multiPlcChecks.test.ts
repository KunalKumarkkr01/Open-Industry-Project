// The static checks on a program across three simulated controllers (src/plc/controllerChecks.ts, scripts/check-st.mjs,
// check-wiring.mjs, validate-project.mjs), run as a user runs them, on the fixture project in fixtures/multi-plc:
// PLC-01 runs the code outside every PROGRAM, PLC-02 and PLC-03 one PROGRAM each, and a link part carries values
// between PLC-02 and PLC-03. The fixture as committed is clean; each defect is made in a copy of it, so each case
// reports exactly its own problems: a syntax error stops every controller, which would hide a tag typo next to it.

import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const repo = fileURLToPath(new URL('../..', import.meta.url))
const fixture = fileURLToPath(new URL('./fixtures/multi-plc', import.meta.url))
const scratch = mkdtempSync(join(tmpdir(), 'multi-plc-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

/** each CLI starts vite, a few seconds, and a case runs three of them */
const CLI_TIMEOUT_MS = 120_000

/**
 * Copies the fixture to a scratch folder and applies a defect to the copy.
 * In: the copy's name and a function that edits files in it. Out: the copy's path.
 * Example: variant('typo', (dir) => edit(dir, 'scene.json', ...)) is a folder holding the fixture with that edit.
 */
function variant(name: string, change: (dir: string) => void = () => {}): string {
  const dir = join(scratch, name)
  cpSync(fixture, dir, { recursive: true })
  change(dir)
  return dir
}

/** The parts of the fixture's files the defects edit. */
interface SceneDoc {
  parts: { id: string; params: Record<string, string> }[]
}
interface TestDoc {
  checks: unknown[]
}
interface RulesDoc {
  rules: { when: { tag: string } }[]
}
interface ManifestDoc {
  controller: { programs: unknown[] }
}

/**
 * Rewrites one JSON file of a project copy.
 * In: the folder, the file's path in it, and a function that changes the parsed value in place. Out: nothing.
 * Example: editJson<TestDoc>(dir, 'tests/link.test.json', (t) => t.checks.push(...)).
 */
function editJson<T>(dir: string, file: string, change: (value: T) => void): void {
  const value = JSON.parse(readFileSync(join(dir, file), 'utf8')) as T
  change(value)
  writeFileSync(join(dir, file), JSON.stringify(value, null, 2) + '\n')
}

/**
 * Runs one of the repo's npm scripts on a folder.
 * In: the script name and its arguments. Out: its exit code, stdout and stderr.
 * Example: cli('check-st', dir).code is 0 for a program that compiles.
 */
function cli(script: string, ...args: string[]): { code: number; out: string; err: string } {
  const r = spawnSync('node', [join(repo, 'scripts', `${script}.mjs`), ...args], { cwd: repo, encoding: 'utf8' })
  return { code: r.status ?? -1, out: r.stdout, err: r.stderr }
}

interface WiringJson {
  errors: number
  warnings: number
  projects: { problems: { severity: string; kind: string; tag: string; message: string }[] }[]
}

/** check-wiring's problems as `severity kind tag`, in its order. */
function wiringRows(dir: string): { code: number; rows: string[] } {
  const r = cli('check-wiring', dir, '--json')
  const json = JSON.parse(r.out) as WiringJson
  return { code: r.code, rows: json.projects.flatMap((p) => p.problems.map((x) => `${x.severity} ${x.kind} ${x.tag}`)) }
}

/** validate-project's lines that are about the program's controllers. */
function validateRows(dir: string): { code: number; rows: string[] } {
  const r = cli('validate-project', dir)
  const rows = `${r.out}\n${r.err}`.split('\n').filter((l) => l.includes('"Multi-PLC fixture": ') || /problem\(s\) with the program's controllers/.test(l))
  return { code: r.code, rows: rows.map((l) => l.trim()) }
}

describe('a project on three simulated controllers', () => {
  it(
    'passes every check when it is correct',
    () => {
      const dir = variant('good')
      const st = cli('check-st', dir)
      expect(st.code).toBe(0)
      expect(st.out).toContain('✓ PLC01: its share of the program compiles')
      expect(st.out).toContain('✓ PLC03: its share of the program compiles')
      expect(st.err).toBe('')
      expect(wiringRows(dir)).toEqual({ code: 0, rows: [] })
      expect(validateRows(dir)).toEqual({ code: 0, rows: [] })
    },
    CLI_TIMEOUT_MS,
  )

  it(
    "reports a typo in a PLC-02 tag, a controller nobody has, and a test's and a dataset rule's tag that name nothing",
    () => {
      const dir = variant('typo', (d) => {
        editJson<SceneDoc>(d, 'scene.json', (s) => {
          s.parts.find((p) => p.id === 'link')!.params.permitOut = 'PLC02::CW_ROMM'
          s.parts.find((p) => p.id === 'plant')!.params.P301_RUN = 'PLC04::P301_RUN'
        })
        editJson<TestDoc>(d, 'tests/link.test.json', (t) => t.checks.push({ at: 4, tag: 'PLC02::BW_REQQ', equals: false }))
        editJson<RulesDoc>(d, 'tests/link.rules.json', (r) => (r.rules[0]!.when.tag = 'PLC03::LT3O1'))
      })
      // the program itself is fine
      expect(cli('check-st', dir).code).toBe(0)
      expect(wiringRows(dir)).toEqual({
        code: 1,
        rows: ['error controller PLC04', 'error test-tag PLC02::BW_REQQ', 'error test-tag PLC03::LT3O1', 'warning unread PLC02::CW_ROMM'],
      })
      const v = validateRows(dir)
      expect(v.code).toBe(1)
      // (warnings go to stdout and errors to stderr, so the order between the two is not the report's)
      expect([...v.rows].sort()).toEqual([
        '✗ "Multi-PLC fixture": PLC04: the scene has no controller named PLC04 (scene.json plcs: PLC01, PLC02, PLC03), so the tag connects to nothing',
        '✗ "Multi-PLC fixture": PLC02::BW_REQQ: named by tests/link.test.json, but PLC02\'s program does not declare it, and no part wires it',
        '✗ "Multi-PLC fixture": PLC03::LT3O1: named by tests/link.rules.json, but PLC03\'s program does not declare it, and no part wires it',
        '✗ 3 problem(s) with the program\'s controllers or the tags that name them',
        'warning: "Multi-PLC fixture": PLC02::CW_ROMM: written by link (PLC02::CW_ROOM) but the program does not read it. PLC02\'s program does not declare it, which is usually a typo',
      ].sort())
    },
    CLI_TIMEOUT_MS,
  )

  it(
    "reports a syntax error in PLC-03's program in its file, against PLC-03, and as stopping every controller",
    () => {
      const dir = variant('syntax', (d) => {
        const file = join(d, 'plc/plc03.st')
        writeFileSync(file, readFileSync(file, 'utf8').replace('BW_PERMIT := LT301 > 40.0;', 'BW_PERMIT := LT301 > 40.0'))
      })
      const st = cli('check-st', dir)
      expect(st.code).toBe(1)
      expect(st.err.split('\n').filter((l) => l.includes('.st:'))).toEqual([`${dir}/plc/plc03.st:12:1: PLC03: expected ';'`])
      expect(st.out).toContain('✗ PLC02: does not compile')
      // check-wiring keeps the part-side checks of a program that does not compile, and fails on it
      expect(wiringRows(dir)).toEqual({ code: 1, rows: ['error compile ', 'warning unread LT101', 'warning undriven P101_RUN'] })
      expect(validateRows(dir)).toEqual({
        code: 1,
        rows: [
          '✗ "Multi-PLC fixture": the program does not compile on PLC01, PLC02, PLC03: expected \';\' (plc/plc03.st:12:1)',
          '✗ 1 problem(s) with the program\'s controllers or the tags that name them',
        ],
      })
    },
    CLI_TIMEOUT_MS,
  )

  it(
    "gives no false warning when PLC-01's code is a PROGRAM too: each controller runs one instance, so each keeps bare names",
    () => {
      const dir = variant('allprog', (d) => {
        writeFileSync(join(d, 'plc/plc01.st'), 'PROGRAM Intake\nVAR_INPUT\n  LT101 : REAL;\nEND_VAR\nVAR_OUTPUT\n  P101_RUN : BOOL;\nEND_VAR\nP101_RUN := LT101 > 80.0;\nEND_PROGRAM\n')
        editJson<ManifestDoc>(d, 'project.json', (m) => (m.controller.programs[0] = { name: 'Intake', type: 'Intake', task: 'T01' }))
      })
      expect(cli('check-st', dir).code).toBe(0)
      expect(wiringRows(dir)).toEqual({ code: 0, rows: [] })
      expect(validateRows(dir)).toEqual({ code: 0, rows: [] })
    },
    CLI_TIMEOUT_MS,
  )
})
