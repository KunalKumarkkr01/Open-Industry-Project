#!/usr/bin/env node
// Checks a WTP-B plant CSV against the SKAB calibration bands (docs/wtp/skab-calibration.json).
//
//   node scripts/wtp/compare-skab.mjs <csv> [--means-only] [--from <t>] [--to <t>] [--calibration <json>] [--include-stopped] [--all-labels]
//
// It takes the rows with --from <= t <= --to whose `label` is `normal` and, when the column exists, where
// P101_RUNNING is true, because the SKAB statistics describe a running pump with no fault. For each mapped tag it
// prints the window's mean and std beside the band. SKAB calibrates only the pump's physical operating point, so a
// mean is checked only for the calibration's `bandRule.physicalMeans` (flow, current, motor temperature,
// vibration). The full check adds every channel's std band, which only the skab instrument profile reproduces;
// --means-only checks the physical means alone, which the industrial profile passes. Exit 0 when every check holds,
// 1 when one fails or a required tag is missing, 2 on a usage error.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DEFAULT_CALIBRATION = fileURLToPath(new URL('../../docs/wtp/skab-calibration.json', import.meta.url))

/**
 * Parses a plant CSV as the contract's export writes it.
 * In: the file text (comma-separated, header row first).
 * Out: { columns: string[], rows: Record<string, string>[] }, values left as text.
 * Example: parseCsv('t,FT101\n0,125\n') gives columns ['t','FT101'] and rows [{ t: '0', FT101: '125' }].
 */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (!lines.length) return { columns: [], rows: [] }
  const columns = lines[0].split(',').map((c) => c.trim())
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(',')
    const row = {}
    columns.forEach((c, i) => { row[c] = (cells[i] ?? '').trim() })
    return row
  })
  return { columns, rows }
}

/**
 * Reads a CSV cell as a boolean the way the export writes BOOL tags.
 * In: the cell text. Out: true for 1/true/TRUE, false otherwise.
 * Example: truthy('1') is true and truthy('FALSE') is false, used for the P101_RUNNING filter.
 */
function truthy(cell) {
  return cell === '1' || cell.toLowerCase() === 'true'
}

/**
 * Picks the rows the comparison uses.
 * In: parsed rows, the columns, and { from, to, includeStopped, allLabels }.
 * Out: the rows inside [from, to] that are labelled normal and have the pump running (each filter only when its
 * column exists and its option allows it).
 * Example: selectWindow(rows, columns, { from: 120, to: 600 }) keeps the settled part of the normal period.
 */
export function selectWindow(rows, columns, { from = -Infinity, to = Infinity, includeStopped = false, allLabels = false } = {}) {
  const hasLabel = columns.includes('label')
  const hasRunning = columns.includes('P101_RUNNING')
  return rows.filter((row) => {
    const t = Number(row.t)
    if (!Number.isFinite(t) || t < from || t > to) return false
    if (hasLabel && !allLabels && row.label !== 'normal') return false
    if (hasRunning && !includeStopped && !truthy(row.P101_RUNNING)) return false
    return true
  })
}

/**
 * Mean and sample standard deviation of a column's numeric cells.
 * In: rows and a column name. Out: { n, mean, std }, with NaN mean and std when there are fewer than two values.
 * Example: columnStats(window, 'P101_VIB') gives the vibration level and spread to compare with the band.
 */
export function columnStats(rows, column) {
  const values = []
  for (const row of rows) {
    const v = Number(row[column])
    if (row[column] !== '' && Number.isFinite(v)) values.push(v)
  }
  const n = values.length
  if (n < 2) return { n, mean: NaN, std: NaN }
  let sum = 0
  for (const v of values) sum += v
  const mean = sum / n
  let sq = 0
  for (const v of values) sq += (v - mean) ** 2
  return { n, mean, std: Math.sqrt(sq / (n - 1)) }
}

/**
 * Which checks a tag gets in a mode.
 * In: the tag, the calibration, meansOnly. Out: { mean, std, required }. A mean is checked only for a physical
 * channel (bandRule.physicalMeans); a std only outside means-only. A tag is required when one of its checks is and
 * the calibration marks it required (means-only requires every physical channel).
 * Example: checksFor('P101_VOLT', cal, false) is { mean: false, std: true, required: false }.
 */
export function checksFor(tag, calibration, meansOnly) {
  const physical = calibration.bandRule?.physicalMeans ?? Object.keys(calibration.channels)
  const mean = physical.includes(tag)
  const std = !meansOnly
  const required = meansOnly ? mean : !!calibration.channels[tag]?.required
  return { mean, std, required }
}

/**
 * Compares a window of a plant CSV with the calibration bands.
 * In: the parsed CSV ({ columns, rows }), the calibration object, and the window options of selectWindow plus
 * meansOnly. Out: { windowRows, results, pass }. Each result is { tag, required, status, n, mean, std, band, reasons,
 * checked }, where status is 'pass', 'fail' or 'skipped' (an optional tag the CSV lacks, or a tag with nothing to
 * check in this mode). A required tag that is missing, too few rows, or a checked mean or std outside its band fails.
 * Example: compareWithBands(parseCsv(text), calibration, { from: 60, meansOnly: true }).pass is the industrial check.
 */
export function compareWithBands(csv, calibration, options = {}) {
  const window = selectWindow(csv.rows, csv.columns, options)
  const minSamples = calibration.bandRule?.minSamples ?? 2
  const results = []
  for (const [tag, ch] of Object.entries(calibration.channels)) {
    const band = ch.band
    const checked = checksFor(tag, calibration, !!options.meansOnly)
    const required = checked.required
    if (!checked.mean && !checked.std) {
      results.push({ tag, required, status: 'skipped', n: 0, mean: NaN, std: NaN, band, reasons: ['not checked in this mode'], checked })
      continue
    }
    if (!csv.columns.includes(tag)) {
      results.push({ tag, required, status: required ? 'fail' : 'skipped', n: 0, mean: NaN, std: NaN, band, reasons: ['column missing'], checked })
      continue
    }
    const { n, mean, std } = columnStats(window, tag)
    const reasons = []
    if (n < minSamples) reasons.push(`${n} samples, need ${minSamples}`)
    else {
      if (checked.mean && !(mean >= band.meanMin && mean <= band.meanMax)) reasons.push('mean outside band')
      if (checked.std && !(std >= band.stdMin && std <= band.stdMax)) reasons.push('std outside band')
    }
    results.push({ tag, required, status: reasons.length ? 'fail' : 'pass', n, mean, std, band, reasons, checked })
  }
  return { windowRows: window.length, results, pass: results.every((r) => r.status !== 'fail') }
}

/**
 * Formats the comparison as a fixed-width table.
 * In: the results of compareWithBands. Out: the table text, one line per tag.
 * Example: printed by the CLI so a person sees which tag left its band.
 */
export function formatTable(results) {
  const num = (v) => (Number.isFinite(v) ? v.toPrecision(5) : '-')
  const head = ['tag', 'req', 'n', 'mean', 'mean band', 'std', 'std band', 'result']
  // a band this mode does not check is shown in brackets
  const shown = (on, text) => (on === false ? `(${text})` : text)
  const body = results.map((r) => [
    r.tag, r.required ? 'yes' : 'no', String(r.n), num(r.mean), shown(r.checked?.mean, `${num(r.band.meanMin)} .. ${num(r.band.meanMax)}`),
    num(r.std), shown(r.checked?.std, `${num(r.band.stdMin)} .. ${num(r.band.stdMax)}`),
    r.status.toUpperCase() + (r.reasons.length ? ` (${r.reasons.join('; ')})` : ''),
  ])
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)))
  const line = (row) => row.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd()
  return [line(head), line(widths.map((w) => '-'.repeat(w))), ...body.map(line)].join('\n')
}

/**
 * Reads the command line.
 * In: process.argv without node and the script. Out: { csv, calibration, from, to, includeStopped, allLabels,
 * meansOnly } or { error }.
 * Example: parseArgs(['run.csv', '--from', '60']) gives { csv: 'run.csv', from: 60, ... }.
 */
export function parseArgs(argv) {
  const out = { csv: undefined, calibration: DEFAULT_CALIBRATION, from: -Infinity, to: Infinity, includeStopped: false, allLabels: false, meansOnly: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--from' || a === '--to') {
      const v = Number(argv[++i])
      if (!Number.isFinite(v)) return { error: `${a} needs a number` }
      out[a.slice(2)] = v
    } else if (a === '--calibration') {
      out.calibration = argv[++i]
      if (!out.calibration) return { error: '--calibration needs a path' }
    } else if (a === '--include-stopped') out.includeStopped = true
    else if (a === '--all-labels') out.allLabels = true
    else if (a === '--means-only') out.meansOnly = true
    else if (a.startsWith('--')) return { error: `unknown option ${a}` }
    else if (out.csv === undefined) out.csv = a
    else return { error: `unexpected argument ${a}` }
  }
  if (!out.csv) return { error: 'no CSV given' }
  return out
}

/**
 * Runs the check from the command line.
 * In: argv as parseArgs takes it. Out: the exit code (0 pass, 1 a band failed, 2 usage error), after printing.
 * Example: `node scripts/wtp/compare-skab.mjs out/skab-normal.csv --from 120` for the skab-profile scene, and the
 * same with --means-only for an industrial-profile run.
 */
export function main(argv) {
  const args = parseArgs(argv)
  if (args.error) {
    console.error(`compare-skab: ${args.error}`)
    console.error('usage: node scripts/wtp/compare-skab.mjs <csv> [--means-only] [--from <t>] [--to <t>] [--calibration <json>] [--include-stopped] [--all-labels]')
    return 2
  }
  let csv, calibration
  try {
    csv = parseCsv(readFileSync(args.csv, 'utf8'))
    calibration = JSON.parse(readFileSync(args.calibration, 'utf8'))
  } catch (e) {
    console.error(`compare-skab: ${e.message}`)
    return 2
  }
  const { windowRows, results, pass } = compareWithBands(csv, calibration, args)
  const span = `t ${Number.isFinite(args.from) ? args.from : 'start'} .. ${Number.isFinite(args.to) ? args.to : 'end'}`
  const mode = args.meansOnly ? 'means only: the physical channels' : 'full: physical means and every std band'
  console.log(`${args.csv}: ${windowRows} rows in the window (${span}), ${mode}`)
  console.log(formatTable(results))
  console.log(pass ? 'PASS: every checked band holds' : 'FAIL: at least one checked band fails')
  return pass ? 0 : 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
