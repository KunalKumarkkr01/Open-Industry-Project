#!/usr/bin/env node
// Keeps the plant part in examples/projects/water-treatment-skab in step with examples/projects/water-treatment.
//
//   node scripts/wtp/sync-skab-project.mjs [--check]
//
// The variant keeps its own copy of the part, because a project's library holds every part it uses
// (docs/part-sources.md). This script owns that copy and the scene: it places the part with `add-part` (the CLI's
// param checks, the same placement and params as the main scene, plus SKAB_PARAMS). The variant's program, tests and
// project.json are its own and are never copied from the main project: SKAB's rig has no control loop, so the
// variant's program holds P-101 at the SKAB operating point instead of running the plant's level PI
// (docs/wtp/physics-v2.md, "SKAB comparison"). Run it after every change to the part. With --check it writes nothing
// and exits 1 when the committed part or scene differs from what it would build, so a test can catch a stale copy.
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
// seed 2 draws a healthy vibration baseline of 0.220 g, inside SKAB's anomaly-free band (docs/wtp/physics-v2.md)
const SKAB_PARAMS = ['instrumentProfile=skab', 'seed=2']
// the variant's own files, carried over unchanged when the part is rebuilt
const VARIANT_OWNED = ['plc', 'tests', 'project.json']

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
  // the variant takes only the plant: the main scene's building and hall dressing (wtp.hall) are its setting, not its physics
  const plants = scene.parts.filter((p) => p.packageId === 'wtp.plant')
  if (plants.length !== 1) throw new Error(`the main scene holds ${plants.length} wtp.plant parts; this script places exactly one`)
  const plant = plants[0]
  let profile = true
  let r = addPlant(folder, plant, SKAB_PARAMS)
  if (r.status !== 0 && /no param "instrumentProfile"/.test(r.output)) {
    profile = false
    rmSync(folder, { recursive: true, force: true })
    r = addPlant(folder, plant, SKAB_PARAMS.filter((p) => !p.startsWith('instrumentProfile=')))
  }
  if (r.status !== 0) throw new Error(`add-part failed:\n${r.output}`)
  for (const entry of VARIANT_OWNED) {
    const from = join(SKAB, entry)
    if (!existsSync(from)) continue
    rmSync(join(folder, entry), { recursive: true, force: true })
    mkdirSync(dirname(join(folder, entry)), { recursive: true })
    cpSync(from, join(folder, entry), { recursive: true })
  }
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
