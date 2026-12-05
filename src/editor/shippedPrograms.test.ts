/// <reference types="node" />
// Every ST program that ships has to compile under the current rules.
//
// The checker is strict (no implicit narrowing, TIME is not a number), and
// strictness is a breaking change for source that already exists. The bundled programs are
// the ones a user meets first (the editor's sample, the example project), so a rule that
// breaks one of them breaks the first thing a new user sees. Compiling them here means that
// can't happen quietly.
//
// Lives in the editor layer, not src/plc: the PLC core is portable
// (`"types": []`, no node), and this test needs the filesystem. The editor is also what
// actually loads these programs, so it is the right owner.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateController } from '../core/controller'
import { joinProgramFiles } from '../core/project/projectFolder'
import { validateScenePlcs } from '../core/scene/scenePlcs'
import { compile, controllerRuns, runnableSource } from '../plc'

// `public/programs` is currently empty. It is kept here because stFiles()
// tolerates a missing root, so any .st dropped there later is compiled without a code change.
const ROOTS = ['public/programs', 'examples']

/** Every `.st` file under a root, recursively. */
function stFiles(dir: string): string[] {
  let out: string[] = []
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return [] // a root that doesn't exist yet is not a failure
  }
  for (const name of entries) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out = out.concat(stFiles(full))
    else if (name.endsWith('.st')) out.push(full)
  }
  return out
}

const programs = ROOTS.flatMap(stFiles)

/** A project whose program is split over several files (project.json `program`), each file a part of one program. */
interface SplitProgram { folder: string; files: string[] }

/**
 * The split program a `.st` file belongs to, or null for a file that is a whole program on its own.
 * In: the file's path. Out: the project folder and its program files in order, when the file is one of several.
 * Example: examples/projects/water-works/plc/plc01.st → { folder: 'examples/projects/water-works', files: [lib.st, ...] }.
 */
function splitProgramOf(file: string): SplitProgram | null {
  const folder = dirname(dirname(file))
  const manifestPath = join(folder, 'project.json')
  if (!existsSync(manifestPath)) return null
  const program = (JSON.parse(readFileSync(manifestPath, 'utf8')) as { program?: unknown }).program
  if (!Array.isArray(program) || program.length < 2) return null
  const files = program.map((p) => join(folder, String(p)))
  return files.includes(file) ? { folder, files } : null
}

/**
 * Compile a split program as the simulator runs it: the files joined in order, and each controller's share compiled
 * on its own from the project's controller table and the scene's controllers (as check-st does).
 * In: the split program. Out: nothing; throws what the first share that does not compile throws.
 */
function compileSplit({ folder, files }: SplitProgram): void {
  const source = joinProgramFiles(files.map((f) => readFileSync(f, 'utf8')))
  const manifest = JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8')) as { controller?: unknown; scene?: string }
  const checked = manifest.controller === undefined ? null : validateController(manifest.controller)
  if (checked && !checked.ok) throw new Error(checked.errors.join('; '))
  const table = checked?.ok ? checked.controller : null
  const scene = JSON.parse(readFileSync(join(folder, manifest.scene ?? 'scene.json'), 'utf8')) as { plcs?: unknown }
  const plcs = validateScenePlcs(scene.plcs, []) ?? []
  const defaultName = plcs[0]?.name
  const simulated = plcs.slice(1).filter((c) => c.runsOn === 'app').map((c) => c.name)
  for (const run of controllerRuns(source, table, 100, { ...(defaultName !== undefined ? { defaultName } : {}), simulated })) {
    compile(runnableSource(run.source, run.table))
  }
}

const singles = programs.filter((f) => splitProgramOf(f) === null)
const splits = [...new Map(programs.flatMap((f) => [splitProgramOf(f)].filter((s) => s !== null)).map((s) => [s.folder, s])).values()]

describe('shipped ST programs', () => {
  it('finds the bundled programs (a silent zero here would make this suite vacuous)', () => {
    expect(programs.length).toBeGreaterThan(0)
  })

  for (const file of singles) {
    it(`compiles ${file.replace(/\\/g, '/')}`, () => {
      expect(() => compile(readFileSync(file, 'utf8'))).not.toThrow()
    })
  }

  // a program split over several files compiles only as a whole, each controller's share as it runs
  for (const split of splits) {
    it(`compiles ${split.folder}'s program files together, per controller`, () => {
      expect(() => compileSplit(split)).not.toThrow()
    })
  }
})
