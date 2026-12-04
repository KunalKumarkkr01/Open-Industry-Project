#!/usr/bin/env node
// Builds examples/projects/water-treatment-skab from examples/projects/water-treatment: the same part and program,
// with the plant's instrumentProfile set to skab, and the skab-compare spec.
//
//   node scripts/wtp/sync-skab-project.mjs [--check]
//
// The variant keeps its own copy of the part, because a project's library holds every part it uses
// (docs/part-sources.md). This script keeps the copy in step. It places the part with `add-part` (the CLI's param
// checks, the same placement and params as the main scene, plus instrumentProfile=skab), copies the program files
// the main manifest lists and tests/skab-compare.test.json byte for byte, and writes the manifest. Run it after every
// change to the part, the program or the spec. With --check it writes nothing and exits 1 when the committed folder
// differs from what it would build, so a test or CI can catch a copy that fell out of step.
//
// While the part declares no instrumentProfile param, the variant is built without it and the script says so: the
// scene then runs the industrial default.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const MAIN = join(ROOT, 'examples/projects/water-treatment')
const SKAB = join(ROOT, 'examples/projects/water-treatment-skab')
const SPEC = 'tests/skab-compare.test.json'

/**
 * Runs add-part for the plant into a folder, as the main scene places it plus extra params.
 * In: the target folder, the main scene's plant entry, the extra params ('k=v' strings).
 * Out: { status, output } of the CLI run.
 * Example: addPlant(tmp, plant, ['instrumentProfile=skab']) places the plant with SKAB-like transmitters.
 */
function addPlant(folder, plant, extra) {
  const params = [...Object.entries(plant.params ?? {}).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`), ...extra]
  const args = [join(ROOT, 'scripts/add-part.mjs'), folder, join(MAIN, 'parts', plant.packageId), '--id', plant.id,
    '--at', plant.position.join(','), '--rot', String(plant.rotationY ?? 0), ...(params.length ? ['--params', params.join(',')] : [])]
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' })
  return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

/**
 * Builds the variant into a new folder.
 * In: the folder to build into (it must not exist). Out: { profile: boolean } — whether instrumentProfile=skab was set.
 * Example: build(join(tmp, 'water-treatment-skab')) before comparing or moving it into place.
 */
export function build(folder) {
  const manifest = JSON.parse(readFileSync(join(MAIN, 'project.json'), 'utf8'))
  const scene = JSON.parse(readFileSync(join(MAIN, manifest.scene), 'utf8'))
  if (scene.parts.length !== 1) throw new Error(`the main scene holds ${scene.parts.length} parts; this script places only the plant`)
  const plant = scene.parts[0]
  let profile = true
  let r = addPlant(folder, plant, ['instrumentProfile=skab'])
  if (r.status !== 0 && /no param "instrumentProfile"/.test(r.output)) {
    profile = false
    rmSync(folder, { recursive: true, force: true })
    r = addPlant(folder, plant, [])
  }
  if (r.status !== 0) throw new Error(`add-part failed:\n${r.output}`)
  for (const file of [...manifest.program, SPEC]) {
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    cpSync(join(MAIN, file), join(folder, file))
  }
  const own = JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8'))
  const out = { ...own, name: `${manifest.name} (SKAB instrument profile)`, program: manifest.program, tests: [SPEC] }
  writeFileSync(join(folder, 'project.json'), JSON.stringify(out, null, 2) + '\n')
  return { profile }
}

/**
 * Lists a folder's files with their bytes.
 * In: a folder. Out: a Map from the relative path to the file's Buffer (an empty Map when it does not exist).
 * Example: files(SKAB).get('scene.json') is the committed scene.
 */
function files(folder) {
  const out = new Map()
  if (!existsSync(folder)) return out
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else out.set(relative(folder, p).split('\\').join('/'), readFileSync(p))
    }
  }
  walk(folder)
  return out
}

/**
 * The differences between two folders.
 * In: two Maps from files(). Out: lines such as "changed: scene.json" ("new" and "removed" are from the committed folder's side).
 * Example: diff(files(built), files(SKAB)) is empty when the variant is in step.
 */
export function diff(built, committed) {
  const lines = []
  for (const [p, b] of built) {
    if (!committed.has(p)) lines.push(`new: ${p}`)
    else if (!committed.get(p).equals(b)) lines.push(`changed: ${p}`)
  }
  for (const p of committed.keys()) if (!built.has(p)) lines.push(`removed: ${p}`)
  return lines
}

/**
 * Builds the variant and writes it, or with --check compares it.
 * In: argv without node and the script. Out: the exit code (0 in step or written, 1 out of step, 2 an error).
 * Example: `node scripts/wtp/sync-skab-project.mjs` after rebuilding the plant's behavior.js.
 */
export function main(argv) {
  const check = argv.includes('--check')
  const tmp = mkdtempSync(join(tmpdir(), 'wtp-skab-'))
  try {
    const built = join(tmp, 'water-treatment-skab')
    const { profile } = build(built)
    if (!profile) console.log('note: wtp.plant declares no instrumentProfile param yet, so the variant runs the industrial default; run this again once the physics adds it')
    const changes = diff(files(built), files(SKAB))
    if (check) {
      if (changes.length) {
        console.log(`water-treatment-skab is out of step with water-treatment (run node scripts/wtp/sync-skab-project.mjs):\n  ${changes.join('\n  ')}`)
        return 1
      }
      console.log('water-treatment-skab is in step')
      return 0
    }
    rmSync(SKAB, { recursive: true, force: true })
    cpSync(built, SKAB, { recursive: true })
    console.log(changes.length ? `wrote examples/projects/water-treatment-skab:\n  ${changes.join('\n  ')}` : 'water-treatment-skab was already in step')
    return 0
  } catch (e) {
    console.error(`sync-skab-project: ${e.message}`)
    return 2
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
