#!/usr/bin/env node
// Runs WTP-B specs with the dataset export and checks each CSV against its rules file.
//
//   node scripts/wtp/run-datasets.mjs [--project <folder>] [--out <dir>] [--sample-hz <n>] [--only <spec,spec,...>]
//
// The CSVs go to --out, by default <os tmpdir>/wtp-datasets, outside the repository (a 24 h export is large).
// The specs are those with a tests/<spec>.rules.json in the project (default examples/projects/water-treatment), or
// the --only list. Each runs on its own through `test-project --only <spec> --sample-hz <n> --csv <out>`, never with
// --trace: a whole-run trace of noisy tags on a 24 h spec runs the workers out of memory. Then
// check-dataset.mjs judges <out>/<spec>.csv against the rules. A failed test-project check does not stop the
// dataset check, since the two answer different questions; both are reported.
//
// Exit 0 when every spec's checks and rules pass, 1 when one fails, 2 on a usage error, 3 when a test could not run.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDataset, formatTable } from './check-dataset.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

/**
 * Reads the command line.
 * In: argv without node and the script. Out: { project, out, hz, only } or { error }.
 * Example: parseArgs(['--only', 'normal-24h-5ntu']) runs one spec into the default output folder.
 */
export function parseArgs(argv) {
  const out = { project: join(ROOT, 'examples/projects/water-treatment'), out: join(tmpdir(), 'wtp-datasets'), hz: 1, only: undefined }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const next = () => argv[++i]
    if (a === '--project') out.project = resolve(next() ?? '')
    else if (a === '--out') out.out = resolve(next() ?? '')
    else if (a === '--sample-hz') {
      out.hz = Number(next())
      if (!(out.hz > 0)) return { error: '--sample-hz needs a positive number' }
    } else if (a === '--only') out.only = (next() ?? '').split(',').map((s) => s.replace(/\.test\.json$/, '')).filter(Boolean)
    else return { error: `unknown argument ${a}` }
  }
  return out
}

/**
 * The specs to run: the --only list, or every spec with a rules file.
 * In: the project folder and the --only list. Out: spec names without .test.json.
 * Example: specsToRun(folder) is ['acceptance', 'backwash', ...] for the WTP-B project.
 */
export function specsToRun(project, only) {
  if (only?.length) return only
  return readdirSync(join(project, 'tests'))
    .filter((n) => n.endsWith('.rules.json'))
    .map((n) => n.slice(0, -'.rules.json'.length))
    .filter((s) => existsSync(join(project, 'tests', `${s}.test.json`)))
    .sort()
}

/**
 * Runs one spec and checks its CSV.
 * In: the options and a spec name. Out: { spec, testExit, rules: 'pass' | 'fail' | 'none' | 'no csv', results }.
 * Example: runOne(opts, 'temperature-step-viscosity') runs 2 h of plant and checks that DPT201 fell.
 */
function runOne(opts, spec) {
  const r = spawnSync(process.execPath, [
    join(ROOT, 'scripts/test-project.mjs'), opts.project, '--only', spec,
    '--sample-hz', String(opts.hz), '--csv', opts.out, '--context', '0',
  ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const verdicts = (r.stdout ?? '').split('\n').filter((l) => /^\s*✗/.test(l))
  for (const l of verdicts) console.log(l)
  if (r.status !== 0 && r.status !== 1) console.log((r.stderr ?? '').trim().split('\n').slice(-5).join('\n'))
  const rulesPath = join(opts.project, 'tests', `${spec}.rules.json`)
  const csvPath = join(opts.out, `${spec}.csv`)
  if (!existsSync(rulesPath)) return { spec, testExit: r.status, rules: 'none', results: [] }
  if (!existsSync(csvPath)) return { spec, testExit: r.status, rules: 'no csv', results: [] }
  const { results, pass } = checkDataset(readFileSync(csvPath, 'utf8'), JSON.parse(readFileSync(rulesPath, 'utf8')))
  console.log(formatTable(results))
  return { spec, testExit: r.status, rules: pass ? 'pass' : 'fail', results }
}

/**
 * Runs every chosen spec and prints a summary.
 * In: argv as parseArgs takes it. Out: the exit code.
 * Example: `node scripts/wtp/run-datasets.mjs` after the physics and the program are merged.
 */
export function main(argv) {
  const opts = parseArgs(argv)
  if (opts.error) {
    console.error(`run-datasets: ${opts.error}`)
    console.error('usage: node scripts/wtp/run-datasets.mjs [--project <folder>] [--out <dir>] [--sample-hz <n>] [--only <spec,...>]')
    return 2
  }
  mkdirSync(opts.out, { recursive: true })
  const specs = specsToRun(opts.project, opts.only)
  const summary = []
  for (const spec of specs) {
    console.log(`\n== ${spec}`)
    summary.push(runOne(opts, spec))
  }
  const testWord = (code) => (code === 0 ? 'pass' : code === 1 ? 'FAIL' : `error ${code}`)
  console.log('\nspec'.padEnd(42) + 'checks'.padEnd(10) + 'rules')
  for (const s of summary) {
    const skipped = s.results.filter((r) => r.status === 'skip').length
    console.log(s.spec.padEnd(41) + testWord(s.testExit).padEnd(10) + (s.rules === 'fail' ? 'FAIL' : s.rules) + (skipped ? ` (${skipped} skipped)` : ''))
  }
  if (summary.some((s) => s.testExit !== 0 && s.testExit !== 1)) return 3
  return summary.every((s) => s.testExit === 0 && (s.rules === 'pass' || s.rules === 'none')) ? 0 : 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
