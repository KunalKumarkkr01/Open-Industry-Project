#!/usr/bin/env node
// Checks a WTP-B dataset CSV (test-project --sample-hz --csv) against rules that a test-project check cannot express.
//
//   node scripts/wtp/check-dataset.mjs <csv> --rules <rules.json>
//
// The rules file is { "rules": [ { "kind": ..., "name"?: ..., ... } ] }. The kinds:
//
//   fractionOfTime  { tag, op, value, minFraction, from?, to?, when? }  the condition holds for at least minFraction of
//                   the rows in [from, to] (and where `when` holds, if given)
//   risesAcross     { tag, at: [t1, t2, ...], strictly?, window? }     the value at each time is above the one before
//   withinAcross    { tag, at: [t1, t2, ...], relTolerance, window? }  each value is within relTolerance of the first
//   fallsBetween    { tag, t1, t2, minDrop?, window? }                 the value at t2 is below the value at t1, by at
//                   least minDrop (a fraction of the t1 value) when given
//   order           { first, then, within?, from?, to? }               every time `then` starts to hold, `first` started
//                   to hold at or before it, after the previous `then` start, and at most `within` seconds earlier.
//                   At least one `then` start must exist
//   whileThen       { when, then, from?, to?, minRows? }               on every row where `when` holds, `then` holds
//   massBalance     { volumes, inflows, outflows, from?, to?, tolerance, toleranceL? }  the change of the stored volume
//                   equals the integral of inflows minus outflows
//
// A condition is { tag, op, value } with op one of < <= > >= == !=, and a BOOL column compared with true / false or
// 1 / 0. `when` may be a list of conditions, all of which must hold. `window` (seconds) averages a value over
// [t - window/2, t + window/2] instead of reading the first row at or after t. A rule with "skipIfMissing": true is
// reported SKIP, not FAIL, when the CSV lacks one of its columns (a tag the contract does not define yet).
//
// Exit 0 when every rule passes or skips, 1 when one fails, 2 on a usage error.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OPS = {
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
}

/**
 * Parses a dataset CSV, keeping only the columns asked for, so a 24 h export with every tag stays small in memory.
 * In: the file text and the set of column names wanted (undefined keeps every column).
 * Out: { columns: string[] (all header names), t: number[], data: Record<string, (number | null)[]> }. An empty
 * cell is null; TRUE / FALSE read as 1 / 0.
 * Example: parseDataset('t,LT301\n0,60\n1,\n', new Set(['LT301'])) gives t [0, 1] and data.LT301 [60, null].
 */
export function parseDataset(text, wanted) {
  const lines = text.split(/\r?\n/)
  const columns = (lines[0] ?? '').split(',').map((c) => c.trim())
  const tIndex = columns.indexOf('t')
  const keep = columns.map((c, i) => [c, i]).filter(([c]) => c !== 't' && (!wanted || wanted.has(c)))
  const data = Object.fromEntries(keep.map(([c]) => [c, []]))
  const t = []
  for (let r = 1; r < lines.length; r++) {
    const line = lines[r]
    if (line.trim() === '') continue
    const cells = line.split(',')
    t.push(Number(cells[tIndex]))
    for (const [c, i] of keep) data[c].push(cell(cells[i]))
  }
  return { columns, t, data }
}

/**
 * Reads one CSV cell as a number.
 * In: the cell text. Out: the number, 1 / 0 for TRUE / FALSE, or null for an empty or unreadable cell.
 * Example: cell('1') is 1, cell('') is null, cell('true') is 1.
 */
function cell(text) {
  const s = (text ?? '').trim()
  if (s === '') return null
  const lower = s.toLowerCase()
  if (lower === 'true') return 1
  if (lower === 'false') return 0
  const v = Number(s)
  return Number.isFinite(v) ? v : null
}

/**
 * Turns a rule's comparison value into a number.
 * In: a number or a boolean. Out: the number (true is 1, false is 0).
 * Example: target(true) is 1, so { tag: 'XV202_OPEN', op: '==', value: true } matches the CSV's 1.
 */
function target(value) {
  return typeof value === 'boolean' ? (value ? 1 : 0) : Number(value)
}

/**
 * Lists the columns a rule reads.
 * In: a rule. Out: the tag names, without duplicates.
 * Example: columnsOf({ kind: 'whileThen', when: { tag: 'A' }, then: { tag: 'B' } }) is ['A', 'B'].
 */
export function columnsOf(rule) {
  const conds = (c) => (c === undefined ? [] : Array.isArray(c) ? c : [c])
  const tags = [rule.tag, ...conds(rule.when), ...conds(rule.then), ...conds(rule.first)].map((c) => (typeof c === 'string' ? c : c?.tag))
  for (const v of rule.volumes ?? []) tags.push(v.tag)
  for (const f of [...(rule.inflows ?? []), ...(rule.outflows ?? [])]) tags.push(typeof f === 'string' ? f : f.tag)
  return [...new Set(tags.filter((x) => typeof x === 'string'))]
}

/**
 * Whether a condition (or every condition of a list) holds on row i.
 * In: the parsed dataset, a condition or a list of them, the row index.
 * Out: true, false, or null when a value it needs is empty on that row.
 * Example: holds(ds, { tag: 'FT101', op: '<', value: 25 }, 40) asks whether FT101 read below 25 on row 40.
 */
function holds(ds, cond, i) {
  const list = Array.isArray(cond) ? cond : [cond]
  for (const c of list) {
    const v = ds.data[c.tag][i]
    if (v === null) return null
    if (!OPS[c.op](v, target(c.value))) return false
  }
  return true
}

/**
 * Describes a condition for the report.
 * In: a condition or a list. Out: text such as "FT101 < 25 and P101_RUNNING == true".
 * Example: shown in the detail of an order or whileThen rule.
 */
function describe(cond) {
  return (Array.isArray(cond) ? cond : [cond]).map((c) => `${c.tag} ${c.op} ${c.value}`).join(' and ')
}

/**
 * The row indices inside a time window.
 * In: the dataset and { from, to } (either may be missing). Out: an array of row indices.
 * Example: rowsIn(ds, { from: 3600 }) skips the first hour of settling.
 */
function rowsIn(ds, { from = -Infinity, to = Infinity } = {}) {
  const out = []
  for (let i = 0; i < ds.t.length; i++) if (ds.t[i] >= from && ds.t[i] <= to) out.push(i)
  return out
}

/**
 * A tag's value at a time: the first row at or after t, or the mean over [t - window/2, t + window/2].
 * In: the dataset, the tag, the time, the window in seconds (0 for one row). Out: a number, or null when no value.
 * Example: valueAt(ds, 'DPT201', 9000, 60) is DPT201 averaged over 8970..9030 s, which damps transmitter noise.
 */
export function valueAt(ds, tag, t, window = 0) {
  const col = ds.data[tag]
  if (window > 0) {
    let sum = 0
    let n = 0
    for (let i = 0; i < ds.t.length; i++) {
      if (ds.t[i] >= t - window / 2 && ds.t[i] <= t + window / 2 && col[i] !== null) {
        sum += col[i]
        n++
      }
    }
    return n ? sum / n : null
  }
  for (let i = 0; i < ds.t.length; i++) if (ds.t[i] >= t) return col[i]
  return null
}

/**
 * The start times of a condition: rows where it holds and held false on the row before (inside the window).
 * In: the dataset, a condition, the window's row indices. Out: the times.
 * Example: startsOf(ds, { tag: 'XV201_OPEN', op: '==', value: true }, rows) gives each time XV-201 was commanded open.
 */
function startsOf(ds, cond, rows) {
  const out = []
  let prev = null
  for (const i of rows) {
    const h = holds(ds, cond, i)
    if (h === true && prev === false) out.push(ds.t[i])
    if (h !== null) prev = h
  }
  return out
}

/**
 * Integrates flows in l/min over the rows by the trapezoid rule.
 * In: the dataset, the flow tags, the window's row indices. Out: litres. An empty cell counts as 0.
 * Example: integrate(ds, ['TRUTH_FT101'], rows) is the water P-101 delivered in the window.
 */
function integrate(ds, tags, rows) {
  let litres = 0
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1]
    const b = rows[k]
    const dtMin = (ds.t[b] - ds.t[a]) / 60
    for (const tag of tags) litres += ((ds.data[tag][a] ?? 0) + (ds.data[tag][b] ?? 0)) / 2 * dtMin
  }
  return litres
}

/**
 * The stored volume on one row, in litres.
 * In: the dataset, the volume entries ({ tag, unit: 'L' } or { tag, capacityL } for a level in %), the row index.
 * Out: litres, or null when a value is empty.
 * Example: storedVolume(ds, [{ tag: 'LT301', capacityL: 72000 }], i) is 43 200 L at 60 %.
 */
function storedVolume(ds, volumes, i) {
  let total = 0
  for (const v of volumes) {
    const x = ds.data[v.tag][i]
    if (x === null) return null
    total += v.capacityL !== undefined ? (x / 100) * v.capacityL : x
  }
  return total
}

const fmt = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '-' : Number(v.toPrecision(5)).toString())

/**
 * Judges one rule against a dataset.
 * In: the parsed dataset and the rule. Out: { status: 'pass' | 'fail' | 'skip', detail }.
 * Example: checkRule(ds, { kind: 'fallsBetween', tag: 'DPT201', t1: 3500, t2: 7100 }) passes when DPT201 fell.
 */
export function checkRule(ds, rule) {
  const missing = columnsOf(rule).filter((c) => !(c in ds.data))
  if (missing.length) {
    return { status: rule.skipIfMissing ? 'skip' : 'fail', detail: `column${missing.length > 1 ? 's' : ''} missing: ${missing.join(', ')}` }
  }
  const w = rule.window ?? 0
  switch (rule.kind) {
    case 'fractionOfTime': {
      let n = 0
      let ok = 0
      for (const i of rowsIn(ds, rule)) {
        if (rule.when && holds(ds, rule.when, i) !== true) continue
        const h = holds(ds, rule, i)
        if (h === null) continue
        n++
        if (h) ok++
      }
      if (!n) return { status: 'fail', detail: 'no rows in the window' }
      const f = ok / n
      return { status: f >= rule.minFraction ? 'pass' : 'fail', detail: `${rule.tag} ${rule.op} ${rule.value} on ${fmt(f * 100)} % of ${n} rows (need ${fmt(rule.minFraction * 100)} %)` }
    }
    case 'risesAcross':
    case 'withinAcross': {
      const values = rule.at.map((t) => valueAt(ds, rule.tag, t, w))
      const shown = rule.at.map((t, k) => `${t}s ${fmt(values[k])}`).join(', ')
      if (values.some((v) => v === null)) return { status: 'fail', detail: `no value at one of the times: ${shown}` }
      if (rule.kind === 'withinAcross') {
        const base = values[0]
        const worst = Math.max(...values.map((v) => Math.abs(v - base) / Math.abs(base)))
        return { status: worst <= rule.relTolerance ? 'pass' : 'fail', detail: `${shown}; largest change ${fmt(worst * 100)} % (allowed ${fmt(rule.relTolerance * 100)} %)` }
      }
      const strictly = rule.strictly !== false
      const bad = values.findIndex((v, k) => k > 0 && (strictly ? !(v > values[k - 1]) : !(v >= values[k - 1])))
      return { status: bad < 0 ? 'pass' : 'fail', detail: bad < 0 ? shown : `${shown}; did not rise at ${rule.at[bad]}s` }
    }
    case 'fallsBetween': {
      const a = valueAt(ds, rule.tag, rule.t1, w)
      const b = valueAt(ds, rule.tag, rule.t2, w)
      if (a === null || b === null) return { status: 'fail', detail: `no value: ${rule.t1}s ${fmt(a)}, ${rule.t2}s ${fmt(b)}` }
      const drop = (a - b) / Math.abs(a)
      const need = rule.minDrop ?? 0
      const ok = b < a && drop >= need
      return { status: ok ? 'pass' : 'fail', detail: `${rule.tag} ${rule.t1}s ${fmt(a)} -> ${rule.t2}s ${fmt(b)}, drop ${fmt(drop * 100)} %${need ? ` (need ${fmt(need * 100)} %)` : ''}` }
    }
    case 'order': {
      const rows = rowsIn(ds, rule)
      const firsts = startsOf(ds, rule.first, rows)
      const thens = startsOf(ds, rule.then, rows)
      if (!thens.length) return { status: 'fail', detail: `${describe(rule.then)} never started` }
      let prevThen = -Infinity
      for (const tt of thens) {
        const before = firsts.filter((tf) => tf <= tt && tf > prevThen)
        const last = before.length ? before[before.length - 1] : undefined
        if (last === undefined) return { status: 'fail', detail: `${describe(rule.then)} started at ${tt}s with no start of ${describe(rule.first)} before it` }
        if (rule.within !== undefined && tt - last > rule.within) return { status: 'fail', detail: `${describe(rule.then)} at ${tt}s came ${fmt(tt - last)} s after ${describe(rule.first)} (allowed ${rule.within} s)` }
        prevThen = tt
      }
      return { status: 'pass', detail: `${thens.length} start(s) of ${describe(rule.then)}, each after ${describe(rule.first)} (first at ${firsts[0]}s)` }
    }
    case 'whileThen': {
      let n = 0
      for (const i of rowsIn(ds, rule)) {
        if (holds(ds, rule.when, i) !== true) continue
        n++
        if (holds(ds, rule.then, i) === false) return { status: 'fail', detail: `at ${ds.t[i]}s ${describe(rule.when)} but not ${describe(rule.then)}` }
      }
      const minRows = rule.minRows ?? 1
      if (n < minRows) return { status: 'fail', detail: `${describe(rule.when)} held on ${n} rows (need ${minRows}), so nothing was tested` }
      return { status: 'pass', detail: `${describe(rule.then)} on all ${n} rows where ${describe(rule.when)}` }
    }
    case 'massBalance': {
      const rows = rowsIn(ds, rule).filter((i) => storedVolume(ds, rule.volumes, i) !== null)
      if (rows.length < 2) return { status: 'fail', detail: 'fewer than two rows with every volume' }
      const tag = (f) => (typeof f === 'string' ? f : f.tag)
      const vin = integrate(ds, rule.inflows.map(tag), rows)
      const vout = integrate(ds, rule.outflows.map(tag), rows)
      const dv = storedVolume(ds, rule.volumes, rows[rows.length - 1]) - storedVolume(ds, rule.volumes, rows[0])
      const err = Math.abs(dv - (vin - vout))
      const allowed = Math.max(rule.tolerance * Math.max(vin, vout), rule.toleranceL ?? 0)
      return { status: err <= allowed ? 'pass' : 'fail', detail: `dV ${fmt(dv)} L, in ${fmt(vin)} L, out ${fmt(vout)} L, error ${fmt(err)} L (allowed ${fmt(allowed)} L)` }
    }
    default:
      return { status: 'fail', detail: `unknown rule kind "${rule.kind}"` }
  }
}

/**
 * Checks every rule of a rules file against a CSV's text.
 * In: the CSV text and the rules object ({ rules: [...] }). Out: { results: [{ name, kind, status, detail }], pass }.
 * Example: checkDataset(readFileSync('normal-24h-5ntu.csv', 'utf8'), rules).pass decides the P1 time fraction.
 */
export function checkDataset(text, rules) {
  const list = rules.rules ?? []
  const wanted = new Set(list.flatMap(columnsOf))
  const ds = parseDataset(text, wanted)
  const results = list.map((rule, k) => ({ name: rule.name ?? `rule ${k + 1}`, kind: rule.kind, ...checkRule(ds, rule) }))
  return { results, pass: results.every((r) => r.status !== 'fail') }
}

/**
 * Formats the results as a fixed-width table.
 * In: the results of checkDataset. Out: the table text.
 * Example: printed by the CLI, one line per rule.
 */
export function formatTable(results) {
  const head = ['rule', 'kind', 'result', 'detail']
  const body = results.map((r) => [r.name, r.kind ?? '-', r.status.toUpperCase(), r.detail])
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)))
  const line = (row) => row.map((c, i) => (i === row.length - 1 ? c : c.padEnd(widths[i]))).join('  ').trimEnd()
  return [line(head), line(widths.map((x) => '-'.repeat(x))), ...body.map(line)].join('\n')
}

/**
 * Runs the check from the command line.
 * In: argv without node and the script. Out: the exit code (0 pass, 1 a rule failed, 2 usage), after printing.
 * Example: `node scripts/wtp/check-dataset.mjs out/normal-24h-5ntu.csv --rules tests/normal-24h-5ntu.rules.json`.
 */
export function main(argv) {
  let csvPath
  let rulesPath
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--rules') rulesPath = argv[++i]
    else if (argv[i].startsWith('--')) return usage(`unknown option ${argv[i]}`)
    else if (csvPath === undefined) csvPath = argv[i]
    else return usage(`unexpected argument ${argv[i]}`)
  }
  if (!csvPath || !rulesPath) return usage('need a CSV and --rules <rules.json>')
  let text, rules
  try {
    text = readFileSync(csvPath, 'utf8')
    rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
  } catch (e) {
    return usage(e.message)
  }
  const { results, pass } = checkDataset(text, rules)
  console.log(`${csvPath} against ${rulesPath}`)
  console.log(formatTable(results))
  console.log(pass ? 'PASS' : 'FAIL')
  return pass ? 0 : 1
}

/**
 * Prints a usage error. In: the message. Out: 2, the usage exit code.
 * Example: main([]) returns usage('need a CSV ...').
 */
function usage(message) {
  console.error(`check-dataset: ${message}`)
  console.error('usage: node scripts/wtp/check-dataset.mjs <csv> --rules <rules.json>')
  return 2
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))
