// The command-line side of the checks for a program on several controllers (src/plc/controllerChecks.ts), shared by
// check-wiring and validate-project: reading a project folder's dataset rules files, and saying where in the
// program's files a compile error is. The checks themselves run in src, through vite, as the app's do.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { columnsOf } from '../wtp/check-dataset.mjs'

const RULES_SUFFIX = '.rules.json'

/**
 * The tags each dataset rules file in a project folder's tests/ names (`*.rules.json`, read by
 * scripts/wtp/check-dataset.mjs). A rule marked `skipIfMissing` names a tag that may not exist yet, so it is left out.
 * In: the project folder, and src/plc/controllerChecks.ts ruleColumnTags. Out: [{ label, tags }], label as
 * `tests/<file>`; [] when there is no tests/ folder. A file that is not JSON is left to check-dataset to report.
 * Example: readRuleTags('examples/projects/x', ruleColumnTags) is [{ label: 'tests/a.rules.json', tags: ['LT101'] }].
 */
export function readRuleTags(folder, ruleColumnTags) {
  let names
  try {
    names = readdirSync(join(folder, 'tests')).filter((n) => n.toLowerCase().endsWith(RULES_SUFFIX))
  } catch {
    return []
  }
  const out = []
  for (const name of names.sort()) {
    let doc
    try {
      doc = JSON.parse(readFileSync(join(folder, 'tests', name), 'utf8'))
    } catch {
      continue
    }
    const rules = Array.isArray(doc?.rules) ? doc.rules.filter((r) => r && typeof r === 'object' && r.skipIfMissing !== true) : []
    out.push({ label: `tests/${name}`, tags: ruleColumnTags(rules.flatMap((r) => columnsOf(r))) })
  }
  return out
}

/**
 * Where an offset in a project folder's joined program is, as `file:line:col`, the way check-st reports it.
 * In: the folder, the offset, and src/core/project/projectFolder.ts joinProgramFiles and programFileOffset.
 * Out: the place, or null when the folder's manifest names no program files.
 * Example: programPlace('fixtures/multi-plc', 412, fns) is 'plc/plc03.st:12:1'.
 */
export function programPlace(folder, offset, { joinProgramFiles, programFileOffset }) {
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8'))
  } catch {
    return null
  }
  const refs = Array.isArray(manifest.program) ? manifest.program.filter((p) => typeof p === 'string') : typeof manifest.stProgram === 'string' ? [manifest.stProgram] : []
  if (refs.length === 0) return null
  const texts = refs.map((ref) => {
    try {
      return readFileSync(join(folder, ref), 'utf8')
    } catch {
      return ''
    }
  })
  if (offset > joinProgramFiles(texts).length) return null
  const place = programFileOffset(texts, offset)
  const before = texts[place.file].slice(0, place.offset)
  const line = before.split('\n').length
  return `${refs[place.file]}:${line}:${place.offset - before.lastIndexOf('\n')}`
}

/**
 * A named-controller problem as one line of a CLI report: its tag, its message, and for a compile error the place in
 * the program files when the target is a folder.
 * In: the problem, the folder (or null), and the two projectFolder.ts functions programPlace needs. Out: the line.
 * Example: problemLine({ tag: 'PLC02::X', message: 'read by ...' }, null, fns) is 'PLC02::X: read by ...'.
 */
export function problemLine(problem, folder, fns) {
  const place = folder && problem.offset !== undefined ? programPlace(folder, problem.offset, fns) : null
  const head = problem.kind === 'compile' ? '' : problem.tag ? `${problem.tag}: ` : ''
  return `${head}${problem.message}${place ? ` (${place})` : ''}`
}
