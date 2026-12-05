// The checks for a program that runs on several controllers (DEVICE-IO.md, "Several controllers"). Each controller the
// simulator runs compiles its own share of the program (controller.ts controllerRuns) and has its own tags, written
// with its name in front (`PLC02::DPT201`). So each one is checked against its own program, as the default one's is:
//
//   compile      a controller's share of the program does not compile (one row for every controller it stops)
//   wiring       a part's `PLC02::` tag against PLC02's program: undriven, unread, a BOOL against a number
//   controller   a tag names a controller the scene does not have, spells one another way, names the default one
//                (whose tags carry no name), or one that is switched off; an instance runs on a controller that does
//                not run here
//   test-tag     a test or a dataset rules file names a `PLC02::` tag that PLC02's program does not have and no part
//                wires: its check reads nothing, its input drives nothing
//
// The default controller's share is checked by the caller, as it always was. check-wiring and validate-project run
// checkNamedControllers; the Problems panel (editor/problems.ts) shares namedControllerWiring, the part of it that
// weighs a controller's tags against its program.

import type { Controller } from '../core/controller'
import { controllerOf, controllersUsed, controllerTag, partsForController, partsNaming, splitControllerTag } from '../core/io/controllerTag'
import type { TestSpec } from '../core/project/projectTest'
import { testTagUse } from '../core/project/projectTestTags'
import type { ScenePlc } from '../core/scene/scenePlcs'
import { unhandledProgramTags } from './bindings'
import { ControllerError, controllerRuns, plcOfProgram, runnableSource, type ControllerRun } from './controller'
import { matchInCode, triviaMask } from './exchange/exportText'
import { LocalPlcLink, type PlcLink } from './link/plcLink'
import { StError } from './types'
import { checkWiring, wiredBindings, type WiringKind, type WiringPart, type WiringProblem } from './wiring'

/** One problem with a controller other than the default one, or with a tag that names a controller. */
export interface NamedControllerProblem {
  severity: 'error' | 'warning'
  kind: WiringKind | 'compile' | 'test-tag'
  /** the tag it is about (`PLC02::DPT201`); for a compile error, the controllers it stops; for an instance, its name */
  tag: string
  message: string
  /** ids of the scene parts involved, in scene order */
  parts: string[]
  /** where a compile error is in the program text, for the caller to place in its file */
  offset?: number
}

/** The wiring kinds that weigh a controller's tags against its own program. The part-against-part kinds (contested,
 *  type-clash, address, ...) are checked once for every tag, names and all, by checkWiring over the whole scene. */
const PROGRAM_SIDE_KINDS: ReadonlySet<WiringKind> = new Set<WiringKind>(['undriven', 'unread', 'program-type'])

/** The columns of a dataset CSV that are not tags (core/project/projectTest.ts DatasetSampler.columns). */
const NOT_TAG_COLUMNS: ReadonlySet<string> = new Set(['t', 'label'])
const FAULT_COLUMN_PREFIX = 'fault:'
const TRUE_COLUMN_SUFFIX = '__true'

/** A link as the wiring checks read it: what the program declares, binds and holds. */
type CheckedLink = Pick<PlcLink, 'inputs' | 'outputs' | 'watch' | 'aliases' | 'declaredKind'>

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/**
 * One named controller's wiring, against its own program: the parts' tags on it, under the names it knows them by,
 * checked for what only its program can say (undriven, unread, a BOOL against a number).
 * In: the scene's parts, the controller's name, and its program bound to the scene as Play binds it.
 * Out: the problems, each tag written with the controller's name in front, and the variables its program declares
 * that no part reads or writes (`unbound`), named the same way.
 * Example: namedControllerWiring(parts, 'PLC02', link).problems holds an `unread` warning for `PLC02::CW_ROMM`, a typo
 * of the program's `CW_ROOM`.
 */
export function namedControllerWiring(parts: readonly WiringPart[], name: string, link: CheckedLink): { problems: WiringProblem[]; unbound: string[] } {
  const seen = partsForController(parts, name)
  const { unbound, unwired } = unhandledProgramTags(seen, link)
  const undeclared = new Set(unwired)
  const problems = checkWiring(seen, link)
    .problems.filter((w) => PROGRAM_SIDE_KINDS.has(w.kind))
    .map((w) => ({
      ...w,
      tag: controllerTag(name, w.tag),
      message: w.kind !== 'program-type' && undeclared.has(w.tag) ? `${w.message}. ${name}'s program does not declare it, which is usually a typo` : w.message,
    }))
  return { problems, unbound: unbound.map((t) => controllerTag(name, t)) }
}

/**
 * The tags a dataset rules file's columns name, as the tags they are: `t`, `label` and the fault columns dropped, and
 * a true-value column (`PLC02::DPT201__true`) read as its tag.
 * In: the column names (scripts/wtp/check-dataset.mjs columnsOf). Out: the tags, each once.
 * Example: ruleColumnTags(['t', 'PLC02::DPT201__true', 'fault:sensorStuck:LT101']) is ['PLC02::DPT201'].
 */
export function ruleColumnTags(columns: readonly string[]): string[] {
  const out = new Set<string>()
  for (const c of columns) {
    if (typeof c !== 'string' || NOT_TAG_COLUMNS.has(c) || c.startsWith(FAULT_COLUMN_PREFIX)) continue
    out.add(c.endsWith(TRUE_COLUMN_SUFFIX) ? c.slice(0, -TRUE_COLUMN_SUFFIX.length) : c)
  }
  return [...out]
}

/**
 * Whether a table or a scene puts the program on more than one controller: the scene lists more than one, or a task or
 * an instance names one other than the default.
 * In: the table, the scene's controllers. Out: true when there is more than the default controller to check.
 * Example: spansControllers(null, undefined) is false; a table with a task on PLC02 makes it true.
 */
export function spansControllers(controller: Controller | null | undefined, plcs: readonly ScenePlc[] | undefined): boolean {
  if ((plcs?.length ?? 0) > 1) return true
  const defaultName = plcs?.[0]?.name
  const other = (plc: string | undefined): boolean => plc !== undefined && (defaultName === undefined || !sameName(plc, defaultName))
  return !!controller && (controller.tasks.some((t) => other(t.plc)) || controller.programs.some((p) => other(p.plc)))
}

/**
 * The controllers whose program a place in the program text is part of: those that run an instance of the PROGRAM
 * it is written in. Empty for a place outside every PROGRAM (a FUNCTION_BLOCK, a type, a global: every controller's).
 * In: the program, its table, the default controller's name. Out: a function from an offset to controller names.
 * Example: controllersAt(src, table, 'PLC01')(offsetInClearwell) is ['PLC03'] when Clearwell runs on PLC03's task.
 */
export function controllersAt(source: string, controller: Controller, defaultName: string): (offset: number) => string[] {
  const mask = triviaMask(source)
  const spans: { from: number; to: number; type: string }[] = []
  for (let at = 0; ; ) {
    const open = matchInCode(source, mask, /\bPROGRAM\b/i, at)
    if (!open) break
    const name = /^\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(source.slice(open.end))?.[1]
    const close = matchInCode(source, mask, /\bEND_PROGRAM\b/i, open.end)
    const to = close ? close.end : source.length
    if (name) spans.push({ from: open.start, to, type: name })
    at = to
  }
  return (offset) => {
    const span = spans.find((s) => offset >= s.from && offset < s.to)
    if (!span) return []
    const names = controller.programs.filter((p) => p.type !== undefined && sameName(p.type, span.type)).map((p) => plcOfProgram(controller, p) ?? defaultName)
    return [...new Set(names)]
  }
}

export interface NamedControllerInput {
  /** the project's ST program, its files joined */
  source: string
  /** its controller table, or none */
  controller: Controller | null | undefined
  /** the scan time a program with no table runs at */
  scanMs: number
  /** the scene's controllers (SceneJSON.plcs); the first is the default one */
  plcs: readonly ScenePlc[] | undefined
  parts: readonly WiringPart[]
  /** the project's tests, each with the label a report names it by (`tests/link.test.json`) */
  tests?: readonly { label: string; spec: TestSpec }[]
  /** the tags each dataset rules file names (ruleColumnTags), with the label a report names it by */
  rules?: readonly { label: string; tags: readonly string[] }[]
}

export interface NamedControllerCheck {
  /** the default controller's name, when the scene names it */
  defaultName: string | undefined
  /** the named controllers the simulator runs */
  simulated: string[]
  /** the default controller's share of the program, which the caller checks as the program; null with no program */
  main: ControllerRun | null
  /** that share compiled, unbound; null when it does not compile or there is no program */
  mainLink: LocalPlcLink | null
  /** why the default controller's share does not compile, when it does not */
  mainError: string | null
  problems: NamedControllerProblem[]
}

/**
 * Check every controller other than the default one, and every tag that names a controller. Null for a project on one
 * controller, which its caller checks exactly as before.
 * In: the program, its table, the scene's controllers, parts, tests and dataset rules ({@link NamedControllerInput}).
 * Out: the default controller's share for the caller to check, and the problems ({@link NamedControllerProblem}),
 * errors first.
 * Example: checkNamedControllers({ source, controller, scanMs: 100, plcs, parts }) on a three-PLC project with a typo
 * in a PLC02 tag gives an `unread` warning for that tag.
 */
export function checkNamedControllers(input: NamedControllerInput): NamedControllerCheck | null {
  const { source, controller, plcs = [], parts } = input
  if (!spansControllers(controller, plcs)) return null
  const defaultName = plcs[0]?.name
  const simulated = plcs.slice(1).filter((c) => c.runsOn === 'app' && c.connect).map((c) => c.name)
  const problems: NamedControllerProblem[] = []

  // each controller's share, compiled: one compile error is reported once, with every controller it stops
  const runs = source.trim() === '' ? [] : controllerRuns(source, controller, input.scanMs, { ...(defaultName !== undefined ? { defaultName } : {}), simulated })
  const failures = new Map<string, { message: string; offset?: number; on: string[] }>()
  const links = new Map<string, LocalPlcLink>()
  let main: ControllerRun | null = null
  let mainLink: LocalPlcLink | null = null
  let mainError: string | null = null
  for (const run of runs) {
    const name = run.controller ?? defaultName ?? 'the default controller'
    if (run.controller === null) main = run
    try {
      const compiled = new LocalPlcLink(runnableSource(run.source, run.table))
      if (run.controller === null) mainLink = compiled
      else links.set(run.controller, compiled.withBindings(wiredBindings(partsForController(parts, run.controller), compiled)))
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (run.controller === null) mainError = message
      const offset = e instanceof StError && !(e instanceof ControllerError) ? e.pos.offset : undefined
      const key = `${offset ?? ''}|${message}`
      const had = failures.get(key)
      if (had) had.on.push(name)
      else failures.set(key, { message, ...(offset !== undefined ? { offset } : {}), on: [name] })
    }
  }
  for (const f of failures.values()) {
    problems.push({ severity: 'error', kind: 'compile', tag: f.on.join(', '), message: `the program does not compile on ${f.on.join(', ')}: ${f.message}`, parts: [], ...(f.offset !== undefined ? { offset: f.offset } : {}) })
  }

  // each named controller's tags against its own program
  for (const [name, link] of links) {
    for (const w of namedControllerWiring(parts, name, link).problems) problems.push(w)
  }

  // the controllers the tags name, and the ones the table runs instances on
  for (const name of controllersUsed(parts)) {
    const why = controllerProblem(name, plcs, defaultName)
    if (why) problems.push({ ...why, kind: 'controller', tag: name, parts: partsNaming(parts, name) })
  }
  for (const p of controller?.programs ?? []) {
    const plc = plcOfProgram(controller!, p)
    if (plc === undefined || (defaultName !== undefined && sameName(plc, defaultName)) || simulated.some((n) => sameName(n, plc))) continue
    const set = plcs.find((c) => sameName(c.name, plc))
    const where = !set ? `${plc}, which the scene has no controller for` : set.runsOn === 'plc' ? `${set.name}, a PLC outside the app` : `${set.name}, which is switched off`
    problems.push({ severity: 'warning', kind: 'controller', tag: p.name, message: `instance ${p.name} runs on ${where}, so it does not run here`, parts: [] })
  }

  // the tests' and the dataset rules' tags on a named controller
  const partTags = new Set(checkWiring(parts).tags.map((t) => t.name))
  const namedBy = new Map<string, string[]>()
  const note = (tag: string, label: string): void => {
    if (controllerOf(tag) === null) return
    const list = namedBy.get(tag) ?? []
    if (!list.includes(label)) list.push(label)
    namedBy.set(tag, list)
  }
  for (const { label, spec } of input.tests ?? []) {
    const use = testTagUse(spec)
    for (const tag of [...use.reads, ...use.writes]) note(tag, label)
    for (const f of spec.faults ?? []) if ('tag' in f) note(f.tag, label)
  }
  for (const { label, tags } of input.rules ?? []) for (const tag of tags) note(tag, label)
  for (const [tag, labels] of namedBy) {
    const { controller: name, local } = splitControllerTag(tag)
    const why = controllerProblem(name!, plcs, defaultName)
    let reason: string | null = why?.message ?? null
    if (!why) {
      const link = links.get(name!)
      // a controller outside the app, switched off or not compiling has no program to hold the tag against here
      if (!link || partTags.has(tag) || programNames(link).has(local)) continue
      reason = `${name}'s program does not declare it, and no part wires it`
    }
    problems.push({ severity: 'error', kind: 'test-tag', tag, message: `named by ${labels.join(', ')}, but ${reason}`, parts: [] })
  }

  problems.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
  return { defaultName, simulated, main, mainLink, mainError, problems }
}

/** Every name a program answers to: its declared I/O, what wiring may bind, every variable it holds, and the bare
 *  names of a sole instance's variables. */
function programNames(link: LocalPlcLink): Set<string> {
  return new Set([...link.inputs, ...link.outputs, ...link.bindable, ...Object.keys(link.watch), ...link.aliases.keys()])
}

/** What is wrong with a tag naming the controller `name`, or null when the scene has it, switched on. A controller
 *  outside the app (`runsOn: 'plc'`) is fine: its tags are its own business. */
function controllerProblem(name: string, plcs: readonly ScenePlc[], defaultName: string | undefined): Pick<NamedControllerProblem, 'severity' | 'message'> | null {
  if (defaultName !== undefined && sameName(name, defaultName)) {
    return { severity: 'warning', message: `${name} is the default controller, whose tags carry no name: take the name off, or the tag connects to nothing` }
  }
  const set = plcs.find((c) => c.name === name)
  if (set) return set.connect ? null : { severity: 'warning', message: `${name} is switched off (connect: false), so Play leaves its tags unconnected` }
  const other = plcs.find((c) => sameName(c.name, name))
  if (other) return { severity: 'error', message: `the scene spells the controller ${other.name}: write ${other.name}, or the tag connects to nothing` }
  const known = plcs.map((c) => c.name).join(', ')
  return { severity: 'error', message: `the scene has no controller named ${name} (scene.json plcs: ${known === '' ? 'none' : known}), so the tag connects to nothing` }
}
