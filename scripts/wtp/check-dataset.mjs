#!/usr/bin/env node
// Checks a dataset CSV (test-project --sample-hz --csv) against rules that a test-project check cannot express. Used
// by WTP-B (examples/projects/water-treatment) and the works (examples/projects/water-works, contract §10.5).
//
//   node scripts/wtp/check-dataset.mjs <csv> --rules <rules.json>
//
// The rules file is { "rules": [ { "kind": ..., "name"?: ..., ... } ] }. The kinds:
//
//   fractionOfTime  { tag, op, value, minFraction, from?, to?, when? }  the condition holds for at least minFraction of
//                   the rows in [from, to] (and where `when` holds, if given). `cond` (a condition or a list) may stand
//                   in for tag / op / value, for a band such as 3.8 <= PT501 <= 4.2
//   risesAcross     { tag, at: [t1, t2, ...], strictly?, window? }     the value at each time is above the one before
//   withinAcross    { tag, at: [t1, t2, ...], relTolerance, window? }  each value is within relTolerance of the first
//   fallsBetween    { tag, t1, t2, minDrop?, window? }                 the value at t2 is below the value at t1, by at
//                   least minDrop (a fraction of the t1 value) when given
//   order           { first, then, within?, from?, to? }               every time `then` starts to hold, `first` started
//                   to hold at or before it, after the previous `then` start, and at most `within` seconds earlier.
//                   At least one `then` start must exist. `atLeast`: the gap must also be at least that many seconds.
//                   `firstOnly`: judge only the first `then` start (a noisy signal crossing its limit more than once)
//   whileThen       { when, then, from?, to?, minRows? }               on every row where `when` holds, `then` holds
//   massBalance     { volumes, inflows, outflows, flowUnit?, from?, to?, tolerance, toleranceL? }  the change of the
//                   stored volume equals the integral of inflows minus outflows. Flows are in `flowUnit` ("L/min", the
//                   default, "L/h" or "m3/h"); an entry { tag, unit } overrides it. A volume entry is { tag, unit? }
//                   with unit "L" (the default) or "m3", or { tag, capacityL } for a level in %. All of it is
//                   converted to litres and litres per minute, and toleranceL is in litres
//   countStarts     { when, from?, to?, min?, max?, minGap? }          the number of times `when` starts to hold (rows
//                   where it holds and did not on the row before) is within [min, max], and no two starts are closer
//                   than minGap seconds
//   durations       { when, from?, to?, min?, max?, minCount? }        every stretch where `when` holds lasts within
//                   [min, max] seconds, from its start to the first row where it no longer holds. A stretch still open
//                   at the window's end is judged against max only. At least minCount (default 1) stretches
//   changeBetween   { tag, t1, t2, window?, minRel?, maxRel? }          the relative change (v(t2) − v(t1)) / |v(t1)| is
//                   within [minRel, maxRel]
//   stdev           { tag, from?, to?, when?, min?, max? }             the population standard deviation of the rows
//                   is within [min, max]
//   risesAcrossStarts / fallsAcrossStarts
//                   { tag, anchor, offset, window?, strictly?, minStarts?, from?, to? }  `tag` sampled `offset` s
//                   after each start of the condition `anchor` (averaged over `window`) rises (falls) from start to
//                   start, over at least minStarts (default 3) starts. `divideBy` (a tag) divides each sample by that
//                   tag's mean over the same window (DPT per unit of flow). `every: k` keeps every k-th start (from the
//                   first), for a slow trend under noise
//   withinAcrossStarts { tag, anchor, offset, window?, relTolerance, minStarts?, from?, to? }  as above, each sample
//                   within relTolerance of the first
//   atStarts        { anchor, then, offset?, minStarts?, from?, to? } `then` holds `offset` s after each start of
//                   `anchor` (offset may be negative: the row before the start), over at least minStarts (default 1)
//   sequence        { tag, values, from?, to? }                        the values the tag takes, with repeats and empty
//                   rows dropped, are exactly `values` in that order (a health label 0, 1, 2)
//   changeWhile     { tag, when?, direction, tolerance?, from?, to?, minRows? }  on every pair of consecutive rows
//                   where `when` holds on both, the change of `tag` is "flat" (|Δ| ≤ tolerance), "nonIncreasing"
//                   (Δ ≤ tolerance) or "nonDecreasing" (Δ ≥ −tolerance)
//   rulTracksRunHours { rul, runh, tolerance?, from?, to?, minRows? }  while a wear process is active (RUL > 0 on two
//                   consecutive rows, and the running hours did not reset), RUL falls by exactly the running hours
//                   gained, within tolerance hours (contract §5.2: the RUL is in running hours on the drawn path)
//   healthFromWear  { health, wear: [tags], thresholds?, from?, to?, minRows? }  on every row where the health label
//                   is not 4 (maintenance), it is the §5.2 state of the worst wear: 0 below thresholds[0] (0.10), 1
//                   below thresholds[1] (0.60), 2 below thresholds[2] (1.0), else 3
//
// A condition is { tag, op, value } with op one of < <= > >= == !=, and a BOOL column compared with true / false or
// 1 / 0. Its `value` may be another column, { tag, scale?, offset? }, read on the same row as scale × value + offset.
// `change: s` compares the change of `tag` over the last s seconds instead of its value. { any: [conditions] } holds
// when one of them does. `when`, `then` and `first` may be a list of conditions, all of which must hold. `window`
// (seconds) averages a value over [t - window/2, t + window/2] instead of reading the first row at or after t. A rule
// with "skipIfMissing": true is reported SKIP, not FAIL, when the CSV lacks one of its columns (a tag the contract
// does not define yet). The works bans it (src/core/wwTags.test.ts).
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

/** Litres per minute in one unit of each flow unit a massBalance takes (contract §10.5). */
export const FLOW_TO_L_PER_MIN = { 'L/min': 1, 'L/h': 1 / 60, 'm3/h': 1000 / 60 }
/** Litres in one unit of each volume unit a massBalance takes. */
export const VOLUME_TO_L = { L: 1, m3: 1000 }
/** The §5.2 health thresholds on the wear: degrading, warning, failed. */
const HEALTH_THRESHOLDS = [0.1, 0.6, 1.0]
/** The health label that means "inside a maintenance window" (§5.2). */
const HEALTH_MAINTENANCE = 4
/** The starts a risesAcrossStarts-style rule needs by default (§10.5). */
const DEFAULT_MIN_STARTS = 3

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
 * Turns a rule's literal comparison value into a number.
 * In: a number or a boolean. Out: the number (true is 1, false is 0).
 * Example: target(true) is 1, so { tag: 'XV202_OPEN', op: '==', value: true } matches the CSV's 1.
 */
function target(value) {
  return typeof value === 'boolean' ? (value ? 1 : 0) : Number(value)
}

/**
 * The conditions a `when` / `then` / `first` / `anchor` field holds, as a flat list (an `any` group stays one entry).
 * In: a condition, a list of them, or undefined. Out: the list.
 * Example: condList({ tag: 'A', op: '==', value: 1 }) is [{ tag: 'A', ... }].
 */
function condList(c) {
  return c === undefined ? [] : Array.isArray(c) ? c : [c]
}

/**
 * Every column a condition reads: its tag, a right-hand column operand, and the members of an `any` group.
 * In: a condition (or a list). Out: the tag names.
 * Example: condTags({ tag: 'FT101', op: '<=', value: { tag: 'FLOW_SP', scale: 1.05 } }) is ['FT101', 'FLOW_SP'].
 */
function condTags(c) {
  const out = []
  for (const one of condList(c)) {
    if (one?.any) out.push(...condTags(one.any))
    if (typeof one?.tag === 'string') out.push(one.tag)
    if (one?.value && typeof one.value === 'object' && typeof one.value.tag === 'string') out.push(one.value.tag)
  }
  return out
}

/**
 * Lists the columns a rule reads.
 * In: a rule. Out: the tag names, without duplicates.
 * Example: columnsOf({ kind: 'whileThen', when: { tag: 'A' }, then: { tag: 'B' } }) is ['A', 'B'].
 */
export function columnsOf(rule) {
  const tags = [rule.tag, rule.rul, rule.runh, rule.health, rule.divideBy, ...condTags(rule.cond), ...condTags(rule.when), ...condTags(rule.then), ...condTags(rule.first), ...condTags(rule.anchor)]
  if (rule.value && typeof rule.value === 'object') tags.push(rule.value.tag)
  for (const w of rule.wear ?? []) tags.push(w)
  for (const v of rule.volumes ?? []) tags.push(v.tag)
  for (const f of [...(rule.inflows ?? []), ...(rule.outflows ?? [])]) tags.push(typeof f === 'string' ? f : f.tag)
  return [...new Set(tags.filter((x) => typeof x === 'string'))]
}

/**
 * The index of the first row at or after time t (binary search; the rows are in time order).
 * In: the dataset and a time. Out: the row index, or -1 when every row is before t.
 * Example: rowAtOrAfter(ds, 3600) is 3600 on a 1 Hz dataset that starts at 0.
 */
function rowAtOrAfter(ds, t) {
  let lo = 0
  let hi = ds.t.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (ds.t[mid] < t) lo = mid + 1
    else hi = mid
  }
  return lo < ds.t.length ? lo : -1
}

/**
 * The left-hand value of one condition on row i: the tag's value, or its change over `change` seconds.
 * In: the dataset, the condition, the row index. Out: a number, or null when a value it needs is empty.
 * Example: leftValue(ds, { tag: 'TRUTH_P101B_BEARING', change: 1 }, i) is the wear gained in the last second.
 */
function leftValue(ds, c, i) {
  const v = ds.data[c.tag][i]
  if (v === null || c.change === undefined) return v
  const j = rowAtOrAfter(ds, ds.t[i] - c.change)
  if (j < 0 || j >= i) return null
  const before = ds.data[c.tag][j]
  return before === null ? null : v - before
}

/**
 * The right-hand value of one condition on row i: the literal, or scale × another column + offset.
 * In: the dataset, the condition, the row index. Out: a number, or null when the other column is empty there.
 * Example: rightValue(ds, { value: { tag: 'FLOW_SP', scale: 0.9 } }, i) is 90 % of the flow setpoint on row i.
 */
function rightValue(ds, c, i) {
  if (!c.value || typeof c.value !== 'object') return target(c.value)
  const other = ds.data[c.value.tag][i]
  return other === null ? null : (c.value.scale ?? 1) * other + (c.value.offset ?? 0)
}

/**
 * Whether one condition (a comparison or an `any` group) holds on row i.
 * In: the dataset, the condition, the row index. Out: true, false, or null when a value it needs is empty.
 * Example: holdsOne(ds, { any: [{ tag: 'A', op: '==', value: 1 }, { tag: 'B', op: '==', value: 1 }] }, i).
 */
function holdsOne(ds, c, i) {
  if (c.any) {
    let unknown = false
    for (const member of c.any) {
      const h = holds(ds, member, i)
      if (h === true) return true
      if (h === null) unknown = true
    }
    return unknown ? null : false
  }
  const a = leftValue(ds, c, i)
  const b = rightValue(ds, c, i)
  if (a === null || b === null) return null
  return OPS[c.op](a, b)
}

/**
 * Whether a condition (or every condition of a list) holds on row i.
 * In: the parsed dataset, a condition or a list of them, the row index.
 * Out: true, false, or null when a value it needs is empty on that row.
 * Example: holds(ds, { tag: 'FT101', op: '<', value: 25 }, 40) asks whether FT101 read below 25 on row 40.
 */
function holds(ds, cond, i) {
  for (const c of condList(cond)) {
    const h = holdsOne(ds, c, i)
    if (h !== true) return h
  }
  return true
}

/**
 * Describes a condition for the report.
 * In: a condition or a list. Out: text such as "FT101 < 25 and P101_RUNNING == true".
 * Example: shown in the detail of an order or whileThen rule.
 */
function describe(cond) {
  const one = (c) => {
    if (c.any) return `(${c.any.map((m) => describe(m)).join(' or ')})`
    const left = c.change === undefined ? c.tag : `change of ${c.tag} over ${c.change}s`
    const v = c.value
    const right = v && typeof v === 'object' ? `${v.scale !== undefined ? `${v.scale} x ` : ''}${v.tag}${v.offset ? ` + ${v.offset}` : ''}` : v
    return `${left} ${c.op} ${right}`
  }
  return condList(cond).map(one).join(' and ')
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
 * The conversion factor of a flow entry to litres per minute.
 * In: the entry (a tag name or { tag, unit }) and the rule's flowUnit. Out: the factor, or undefined for an unknown unit.
 * Example: flowFactor({ tag: 'TRUTH_P102_DELIVERY', unit: 'L/h' }, 'm3/h') is 1/60.
 */
function flowFactor(entry, ruleUnit) {
  const unit = (typeof entry === 'string' ? undefined : entry.unit) ?? ruleUnit ?? 'L/min'
  return FLOW_TO_L_PER_MIN[unit]
}

/**
 * Integrates flows over the rows by the trapezoid rule, each flow converted to l/min by its factor.
 * In: the dataset, the flow entries [{ tag, factor }], the window's row indices. Out: litres. An empty cell counts as 0.
 * Example: integrate(ds, [{ tag: 'TRUTH_FT101', factor: 1000 / 60 }], rows) is the water P-101 delivered, for m³/h.
 */
function integrate(ds, flows, rows) {
  let litres = 0
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1]
    const b = rows[k]
    const dtMin = (ds.t[b] - ds.t[a]) / 60
    for (const { tag, factor } of flows) litres += ((ds.data[tag][a] ?? 0) + (ds.data[tag][b] ?? 0)) / 2 * dtMin * factor
  }
  return litres
}

/**
 * The stored volume on one row, in litres.
 * In: the dataset, the volume entries ({ tag, unit: 'L' | 'm3' } or { tag, capacityL } for a level in %), the row
 * index. Out: litres, or null when a value is empty.
 * Example: storedVolume(ds, [{ tag: 'TRUTH_T301_VOLUME', unit: 'm3' }], i) is 216 000 L at 216 m³.
 */
function storedVolume(ds, volumes, i) {
  let total = 0
  for (const v of volumes) {
    const x = ds.data[v.tag][i]
    if (x === null) return null
    total += v.capacityL !== undefined ? (x / 100) * v.capacityL : x * VOLUME_TO_L[v.unit ?? 'L']
  }
  return total
}

/**
 * The values of `tag` sampled after each start of a rule's anchor, for the *AcrossStarts kinds.
 * In: the dataset and the rule ({ tag, anchor, offset, window?, from?, to? }). Out: { starts, values }.
 * Example: samplesAfterStarts(ds, { tag: 'PLC02::DPT202A', anchor: {...BW_STEP_A == 0}, offset: 3000 }).
 */
function samplesAfterStarts(ds, rule) {
  const every = rule.every ?? 1
  const starts = startsOf(ds, rule.anchor, rowsIn(ds, rule)).filter((_, k) => k % every === 0)
  const sample = (s) => {
    const at = s + (rule.offset ?? 0)
    const v = valueAt(ds, rule.tag, at, rule.window ?? 0)
    if (v === null || rule.divideBy === undefined) return v
    const d = valueAt(ds, rule.divideBy, at, rule.window ?? 0)
    return d === null || d === 0 ? null : v / d
  }
  return { starts, values: starts.map(sample) }
}

/**
 * The stretches where a condition holds: each start (as startsOf finds it) and how long it held.
 * In: the dataset, a condition, the window's row indices. Out: [{ start, length, open }], open when it still held at
 * the window's last row (its length is then a lower bound).
 * Example: stretchesOf(ds, both pumps running, rows) gives each handover of a planned rotation and its length.
 */
function stretchesOf(ds, cond, rows) {
  const out = []
  let prev = null
  let current = null
  for (const i of rows) {
    const h = holds(ds, cond, i)
    if (h === true && prev === false) current = { start: ds.t[i], length: 0, open: true }
    if (h === false && current) {
      out.push({ ...current, length: ds.t[i] - current.start, open: false })
      current = null
    }
    if (h !== null) prev = h
  }
  if (current && rows.length) out.push({ ...current, length: ds.t[rows[rows.length - 1]] - current.start })
  return out
}

/**
 * The §5.2 health state of a wear value. In: the wear (0–1) and the thresholds. Out: 0, 1, 2 or 3.
 * Example: healthOf(0.65, [0.1, 0.6, 1.0]) is 2 (warning).
 */
function healthOf(w, thresholds) {
  const k = thresholds.findIndex((th) => w < th)
  return k < 0 ? thresholds.length : k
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
        const h = holds(ds, rule.cond ?? rule, i)
        if (h === null) continue
        n++
        if (h) ok++
      }
      if (!n) return { status: 'fail', detail: 'no rows in the window' }
      const f = ok / n
      const what = rule.cond ? describe(rule.cond) : `${rule.tag} ${rule.op} ${describeValue(rule.value)}`
      return { status: f >= rule.minFraction ? 'pass' : 'fail', detail: `${what} on ${fmt(f * 100)} % of ${n} rows (need ${fmt(rule.minFraction * 100)} %)` }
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
      for (const tt of rule.firstOnly ? thens.slice(0, 1) : thens) {
        const before = firsts.filter((tf) => tf <= tt && tf > prevThen)
        const last = before.length ? before[before.length - 1] : undefined
        if (last === undefined) return { status: 'fail', detail: `${describe(rule.then)} started at ${tt}s with no start of ${describe(rule.first)} before it` }
        if (rule.within !== undefined && tt - last > rule.within) return { status: 'fail', detail: `${describe(rule.then)} at ${tt}s came ${fmt(tt - last)} s after ${describe(rule.first)} (allowed ${rule.within} s)` }
        if (rule.atLeast !== undefined && tt - last < rule.atLeast) return { status: 'fail', detail: `${describe(rule.then)} at ${tt}s came only ${fmt(tt - last)} s after ${describe(rule.first)} (need ${rule.atLeast} s)` }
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
    case 'massBalance':
      return checkMassBalance(ds, rule)
    case 'countStarts': {
      const starts = startsOf(ds, rule.when, rowsIn(ds, rule))
      const n = starts.length
      const close = rule.minGap === undefined ? -1 : starts.findIndex((s, k) => k > 0 && s - starts[k - 1] < rule.minGap)
      if (close > 0) return { status: 'fail', detail: `${describe(rule.when)} started at ${starts[close - 1]}s and again at ${starts[close]}s (need ${rule.minGap} s between)` }
      const ok = n >= (rule.min ?? 0) && n <= (rule.max ?? Infinity)
      return { status: ok ? 'pass' : 'fail', detail: `${describe(rule.when)} started ${n} time(s)${n ? ` (first at ${starts[0]}s)` : ''} (need ${rangeText(rule.min, rule.max)})` }
    }
    case 'durations': {
      const stretches = stretchesOf(ds, rule.when, rowsIn(ds, rule))
      const minCount = rule.minCount ?? 1
      if (stretches.length < minCount) return { status: 'fail', detail: `${describe(rule.when)} held ${stretches.length} time(s) (need ${minCount})` }
      for (const { start, length, open } of stretches) {
        const tooLong = rule.max !== undefined && length > rule.max
        const tooShort = !open && rule.min !== undefined && length < rule.min
        if (tooLong || tooShort) return { status: 'fail', detail: `${describe(rule.when)} from ${start}s lasted ${fmt(length)} s${open ? ' (still holding at the end)' : ''} (need ${rangeText(rule.min, rule.max)})` }
      }
      return { status: 'pass', detail: `${stretches.length} stretch(es) of ${describe(rule.when)}, ${stretches.map((x) => `${fmt(x.length)} s`).join(', ')}` }
    }
    case 'changeBetween': {
      const a = valueAt(ds, rule.tag, rule.t1, w)
      const b = valueAt(ds, rule.tag, rule.t2, w)
      if (a === null || b === null) return { status: 'fail', detail: `no value: ${rule.t1}s ${fmt(a)}, ${rule.t2}s ${fmt(b)}` }
      const rel = (b - a) / Math.abs(a)
      const ok = rel >= (rule.minRel ?? -Infinity) && rel <= (rule.maxRel ?? Infinity)
      return { status: ok ? 'pass' : 'fail', detail: `${rule.tag} ${rule.t1}s ${fmt(a)} -> ${rule.t2}s ${fmt(b)}, change ${fmt(rel * 100)} % (need ${rangeText(pct(rule.minRel), pct(rule.maxRel))} %)` }
    }
    case 'stdev': {
      const xs = []
      for (const i of rowsIn(ds, rule)) {
        if (rule.when && holds(ds, rule.when, i) !== true) continue
        const v = ds.data[rule.tag][i]
        if (v !== null) xs.push(v)
      }
      if (!xs.length) return { status: 'fail', detail: 'no rows in the window' }
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length
      const sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length)
      const ok = sd >= (rule.min ?? -Infinity) && sd <= (rule.max ?? Infinity)
      return { status: ok ? 'pass' : 'fail', detail: `${rule.tag} standard deviation ${fmt(sd)} over ${xs.length} rows, mean ${fmt(mean)} (need ${rangeText(rule.min, rule.max)})` }
    }
    case 'risesAcrossStarts':
    case 'fallsAcrossStarts':
    case 'withinAcrossStarts': {
      const { starts, values } = samplesAfterStarts(ds, rule)
      const shown = starts.map((s, k) => `${s}s+${rule.offset ?? 0} ${fmt(values[k])}`).join(', ')
      const minStarts = rule.minStarts ?? DEFAULT_MIN_STARTS
      if (starts.length < minStarts) return { status: 'fail', detail: `${describe(rule.anchor)} started ${starts.length} time(s) (need ${minStarts}): ${shown || 'none'}` }
      if (values.some((v) => v === null)) return { status: 'fail', detail: `no value after one of the starts: ${shown}` }
      if (rule.kind === 'withinAcrossStarts') {
        const base = values[0]
        const worst = Math.max(...values.map((v) => Math.abs(v - base) / Math.abs(base)))
        return { status: worst <= rule.relTolerance ? 'pass' : 'fail', detail: `${shown}; largest change ${fmt(worst * 100)} % (allowed ${fmt(rule.relTolerance * 100)} %)` }
      }
      const sign = rule.kind === 'risesAcrossStarts' ? 1 : -1
      const strictly = rule.strictly !== false
      const bad = values.findIndex((v, k) => k > 0 && (strictly ? !(sign * (v - values[k - 1]) > 0) : !(sign * (v - values[k - 1]) >= 0)))
      const word = sign > 0 ? 'rise' : 'fall'
      return { status: bad < 0 ? 'pass' : 'fail', detail: bad < 0 ? shown : `${shown}; did not ${word} after the start at ${starts[bad]}s` }
    }
    case 'atStarts': {
      const starts = startsOf(ds, rule.anchor, rowsIn(ds, rule))
      const minStarts = rule.minStarts ?? 1
      if (starts.length < minStarts) return { status: 'fail', detail: `${describe(rule.anchor)} started ${starts.length} time(s) (need ${minStarts})` }
      for (const s of starts) {
        const i = rowAtOrAfter(ds, s + (rule.offset ?? 0))
        if (i < 0 || holds(ds, rule.then, i) !== true) return { status: 'fail', detail: `${describe(rule.anchor)} started at ${s}s, but ${describe(rule.then)} did not hold ${rule.offset ?? 0} s from it` }
      }
      return { status: 'pass', detail: `${describe(rule.then)} at each of ${starts.length} start(s) of ${describe(rule.anchor)}${rule.offset ? ` (offset ${rule.offset} s)` : ''}` }
    }
    case 'sequence': {
      const seen = []
      for (const i of rowsIn(ds, rule)) {
        const v = ds.data[rule.tag][i]
        if (v !== null && v !== seen[seen.length - 1]) seen.push(v)
      }
      const want = rule.values.map(target)
      const ok = seen.length === want.length && seen.every((v, k) => v === want[k])
      return { status: ok ? 'pass' : 'fail', detail: `${rule.tag} took ${seen.map(fmt).join(' -> ') || 'no value'} (want ${want.join(' -> ')})` }
    }
    case 'changeWhile': {
      const tol = rule.tolerance ?? 0
      const rows = rowsIn(ds, rule)
      let n = 0
      for (let k = 1; k < rows.length; k++) {
        const [a, b] = [rows[k - 1], rows[k]]
        if (rule.when && (holds(ds, rule.when, a) !== true || holds(ds, rule.when, b) !== true)) continue
        const [va, vb] = [ds.data[rule.tag][a], ds.data[rule.tag][b]]
        if (va === null || vb === null) continue
        n++
        const d = vb - va
        const ok = rule.direction === 'flat' ? Math.abs(d) <= tol : rule.direction === 'nonIncreasing' ? d <= tol : rule.direction === 'nonDecreasing' ? d >= -tol : null
        if (ok === null) return { status: 'fail', detail: `unknown direction "${rule.direction}"` }
        if (!ok) return { status: 'fail', detail: `${rule.tag} changed by ${fmt(d)} from ${ds.t[a]}s to ${ds.t[b]}s (${rule.direction}, tolerance ${fmt(tol)})${rule.when ? ` while ${describe(rule.when)}` : ''}` }
      }
      const minRows = rule.minRows ?? 1
      if (n < minRows) return { status: 'fail', detail: `${n} row pair(s) tested (need ${minRows})` }
      return { status: 'pass', detail: `${rule.tag} ${rule.direction} within ${fmt(tol)} over ${n} row pair(s)${rule.when ? ` where ${describe(rule.when)}` : ''}` }
    }
    case 'rulTracksRunHours': {
      const tol = rule.tolerance ?? 1e-3
      const rows = rowsIn(ds, rule)
      let n = 0
      let worst = 0
      for (let k = 1; k < rows.length; k++) {
        const [a, b] = [rows[k - 1], rows[k]]
        const [ra, rb, ha, hb] = [ds.data[rule.rul][a], ds.data[rule.rul][b], ds.data[rule.runh][a], ds.data[rule.runh][b]]
        if ([ra, rb, ha, hb].some((v) => v === null) || !(ra > 0 && rb > 0) || hb < ha) continue
        n++
        const err = Math.abs((ra - rb) - (hb - ha))
        if (err > worst) worst = err
        if (err > tol) return { status: 'fail', detail: `from ${ds.t[a]}s to ${ds.t[b]}s ${rule.rul} fell ${fmt(ra - rb)} h while ${rule.runh} rose ${fmt(hb - ha)} h (tolerance ${fmt(tol)} h)` }
      }
      const minRows = rule.minRows ?? 1
      if (n < minRows) return { status: 'fail', detail: `${rule.rul} was active on ${n} row pair(s) (need ${minRows})` }
      return { status: 'pass', detail: `${rule.rul} fell with ${rule.runh} on ${n} row pair(s), worst error ${fmt(worst)} h` }
    }
    case 'healthFromWear': {
      const thresholds = rule.thresholds ?? HEALTH_THRESHOLDS
      let n = 0
      for (const i of rowsIn(ds, rule)) {
        const h = ds.data[rule.health][i]
        const ws = rule.wear.map((tag) => ds.data[tag][i])
        if (h === null || h === HEALTH_MAINTENANCE || ws.some((x) => x === null)) continue
        n++
        const want = healthOf(Math.max(...ws), thresholds)
        if (h !== want) return { status: 'fail', detail: `at ${ds.t[i]}s ${rule.health} is ${h}, but the wear ${fmt(Math.max(...ws))} gives ${want}` }
      }
      const minRows = rule.minRows ?? 1
      if (n < minRows) return { status: 'fail', detail: `${n} row(s) tested (need ${minRows})` }
      return { status: 'pass', detail: `${rule.health} matches the wear on ${n} rows` }
    }
    default:
      return { status: 'fail', detail: `unknown rule kind "${rule.kind}"` }
  }
}

/**
 * Judges a massBalance rule: the change of the stored volume against the integral of inflows minus outflows.
 * In: the parsed dataset and the rule. Out: { status, detail }, the volumes in litres.
 * Example: a clear-well balance in m³ and m³/h passes when dV equals in − out within 0.1 %.
 */
function checkMassBalance(ds, rule) {
  const flows = (list) => list.map((f) => ({ tag: typeof f === 'string' ? f : f.tag, factor: flowFactor(f, rule.flowUnit) }))
  const ins = flows(rule.inflows)
  const outs = flows(rule.outflows)
  const badFlow = [...ins, ...outs].find((f) => f.factor === undefined)
  if (badFlow) return { status: 'fail', detail: `unknown flow unit on ${badFlow.tag} (one of ${Object.keys(FLOW_TO_L_PER_MIN).join(', ')})` }
  const badVolume = rule.volumes.find((v) => v.capacityL === undefined && VOLUME_TO_L[v.unit ?? 'L'] === undefined)
  if (badVolume) return { status: 'fail', detail: `unknown volume unit "${badVolume.unit}" on ${badVolume.tag} (one of ${Object.keys(VOLUME_TO_L).join(', ')})` }
  const rows = rowsIn(ds, rule).filter((i) => storedVolume(ds, rule.volumes, i) !== null)
  if (rows.length < 2) return { status: 'fail', detail: 'fewer than two rows with every volume' }
  const vin = integrate(ds, ins, rows)
  const vout = integrate(ds, outs, rows)
  const dv = storedVolume(ds, rule.volumes, rows[rows.length - 1]) - storedVolume(ds, rule.volumes, rows[0])
  const err = Math.abs(dv - (vin - vout))
  const allowed = Math.max(rule.tolerance * Math.max(vin, vout), rule.toleranceL ?? 0)
  return { status: err <= allowed ? 'pass' : 'fail', detail: `dV ${fmt(dv)} L, in ${fmt(vin)} L, out ${fmt(vout)} L, error ${fmt(err)} L (allowed ${fmt(allowed)} L)` }
}

/**
 * A rule's comparison value for the report: the literal, or the column operand.
 * In: a value. Out: text. Example: describeValue({ tag: 'FLOW_SP', scale: 1.1 }) is '1.1 x FLOW_SP'.
 */
function describeValue(v) {
  return v && typeof v === 'object' ? describe({ tag: '', op: '', value: v }).trim() : v
}

/**
 * A [min, max] range for the report. In: either bound (may be undefined). Out: text such as "2 to 5" or "at least 1".
 * Example: rangeText(1, undefined) is 'at least 1'.
 */
function rangeText(min, max) {
  if (min !== undefined && max !== undefined) return `${min} to ${max}`
  if (min !== undefined) return `at least ${min}`
  if (max !== undefined) return `at most ${max}`
  return 'any'
}

/**
 * A fraction as a percentage for the report, keeping undefined. In: a fraction or undefined. Out: the percentage.
 * Example: pct(0.06) is 6.
 */
function pct(f) {
  return f === undefined ? undefined : Number((f * 100).toPrecision(5))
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
