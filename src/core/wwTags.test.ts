// The WTP-3 tag gate (docs/wtp3/contract.md §6.7). examples/projects/water-works/wwTags.json is the one source of
// tag names, directions, types and link channels for the works. The static checkers cannot see a mismatch between
// controllers (a typo on a link part passes them and the run then lacks the value), so this holds every place a tag is
// written against the table:
//
//   - the PLC programs' VAR_INPUT / VAR_OUTPUT, per controller, with the same direction and type, both ways
//   - every tag param of every part (as built, in behavior.js) and every tag value on the scene's placements
//   - every tag the tests name (inputs, faults, checks), the PdM matrix specs under datasets/ included, and every
//     column the dataset rules name
//   - no rules file of the works uses skipIfMissing
//   - the link channels equal §8.2's, in the table and on the scene's link placements
//
// Every workstream keeps it green. A new tag goes into the table first, through the coordinator
// (scripts/wtp/make-ww-tags.mjs, docs/wtp3/scaffold.md).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

interface StToken { kind: 'word' | 'op'; value: string }

/**
 * The ST tokens the declaration scan needs: words and the `:` `;` `,` `:=` operators, with comments, strings and
 * literals' punctuation dropped. core may not import the ST engine (src/plc), so this is the gate's own small scanner.
 * In: ST source. Out: the tokens. Example: stTokens('A, B : REAL; (* x *)') → A , B : REAL ;
 */
function stTokens(src: string): StToken[] {
  const bare = src.replace(/\(\*[\s\S]*?\*\)/g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/'[^']*'|"[^"]*"/g, ' ')
  const out: StToken[] = []
  for (const m of bare.matchAll(/[A-Za-z_][A-Za-z0-9_]*|:=|[:;,]/g)) out.push({ kind: /^[A-Za-z_]/.test(m[0]) ? 'word' : 'op', value: m[0] })
  return out
}

const WORKS = new URL('../../examples/projects/water-works/', import.meta.url).pathname
const read = (rel: string): string => readFileSync(join(WORKS, rel), 'utf8')
const readJson = <T>(rel: string): T => JSON.parse(read(rel)) as T

type Kind = 'AI' | 'DI' | 'AO' | 'DO' | 'QUALITY' | 'HMI' | 'INIT' | 'TUNE' | 'STATUS' | 'ALARM' | 'TX' | 'RX' | 'SIM' | 'TRUTH'
type Dir = 'partToPlc' | 'plcToPart' | 'testToPlc' | 'plcOut' | 'linkToPlc' | 'testToPart' | 'partOut'
interface Tag { name: string; bare: string; plc: string | null; kind: Kind; dir: Dir; type: 'BOOL' | 'INT' | 'REAL'; default: unknown }
interface Link { part: string; channel: string; from: string; to: string; type: string; initial: unknown }
interface Table { version: number; tags: Tag[]; links: Link[]; alarms: { name: string }[] }

const TABLE = readJson<Table>('wwTags.json')
const BY_NAME = new Map(TABLE.tags.map((t) => [t.name, t]))
const PLC_KINDS: ReadonlySet<Kind> = new Set(['AI', 'DI', 'AO', 'DO', 'QUALITY', 'HMI', 'INIT', 'TUNE', 'STATUS', 'ALARM', 'TX', 'RX'])
const DIR_OF_KIND: Record<Kind, Dir> = {
  AI: 'partToPlc', DI: 'partToPlc', QUALITY: 'partToPlc', AO: 'plcToPart', DO: 'plcToPart', HMI: 'testToPlc', INIT: 'testToPlc',
  TUNE: 'testToPlc', STATUS: 'plcOut', ALARM: 'plcOut', TX: 'plcOut', RX: 'linkToPlc', SIM: 'testToPart', TRUTH: 'partOut',
}
const INPUT_DIRS: ReadonlySet<Dir> = new Set(['partToPlc', 'testToPlc', 'linkToPlc'])
// a part param that writes a tag ('out') writes one of these; one that reads ('in') reads a PLC output
const PART_WRITES: ReadonlySet<Dir> = new Set(['partToPlc', 'linkToPlc', 'partOut'])
const PART_READS: ReadonlySet<Dir> = new Set(['plcToPart', 'plcOut'])

/**
 * §8.2 (v2.1, one TX tag per link channel), transcribed independently of the table: [part, channel, from, to]. The gate compares both wwTags.json and the
 * scene's link placements with it, so a slip in either is caught.
 */
const CONTRACT_LINKS: readonly (readonly [string, string, string, string])[] = [
  ['link12', 'rAtoB1', 'TX_HB_L12', 'PLC02::RX01_HB'],
  ['link12', 'rAtoB2', 'TX_FT101', 'PLC02::RX01_FT101'],
  ['link12', 'rBtoA1', 'PLC02::TX_HB_L12', 'RX02_HB'],
  ['link12', 'rBtoA2', 'PLC02::TX_FLOW_LIMIT', 'RX02_FLOW_LIMIT'],
  ['link12', 'bBtoA1', 'PLC02::TX_BW_ACTIVE_L12', 'RX02_BW_ACTIVE'],
  ['link13', 'rAtoB1', 'TX_HB_L13', 'PLC03::RX01_HB'],
  ['link13', 'rAtoB2', 'TX_FLOW_LIMIT', 'PLC03::RX01_FLOW_LIMIT'],
  ['link13', 'bAtoB1', 'TX_INTAKE_RUN', 'PLC03::RX01_INTAKE_RUN'],
  ['link13', 'rBtoA1', 'PLC03::TX_HB_L13', 'RX03_HB'],
  ['link13', 'rBtoA2', 'PLC03::TX_PROD_SP', 'RX03_PROD_SP'],
  ['link13', 'rBtoA3', 'PLC03::TX_LT301', 'RX03_LT301'],
  ['link13', 'bBtoA1', 'PLC03::TX_DISINF_FAIL', 'RX03_DISINF_FAIL'],
  ['link23', 'rAtoB1', 'PLC02::TX_HB_L23', 'PLC03::RX02_HB'],
  ['link23', 'bAtoB1', 'PLC02::TX_BW_REQ', 'PLC03::RX02_BW_REQ'],
  ['link23', 'bAtoB2', 'PLC02::TX_BW_ACTIVE_L23', 'PLC03::RX02_BW_ACTIVE'],
  ['link23', 'rBtoA1', 'PLC03::TX_HB_L23', 'PLC02::RX03_HB'],
  ['link23', 'bBtoA1', 'PLC03::TX_BW_PERMIT', 'PLC02::RX03_BW_PERMIT'],
  ['link23', 'bBtoA2', 'PLC03::TX_BW_PERMIT_URGENT', 'PLC02::RX03_BW_PERMIT_URGENT'],
]

interface Project { packages: string[]; program: string[]; tests: string[]; controller: { tasks: { name: string; plc?: string }[]; programs: { name: string; type?: string; task: string }[] } }
const PROJECT = readJson<Project>('project.json')
interface Placement { id: string; type: string; packageId?: string; params?: Record<string, unknown> }
const SCENE = readJson<{ parts: Placement[]; plcs?: { name: string }[] }>('scene.json')
const DEFAULT_PLC = SCENE.plcs?.[0]?.name ?? 'PLC01'

/** A full tag's controller: `PLC02::X` → PLC02, a bare name → the default controller. */
const plcOf = (name: string): string => (name.includes('::') ? name.split('::')[0]! : DEFAULT_PLC)

interface Declared { plc: string; name: string; section: string; type: string }

/**
 * The tags a project's programs declare, per controller: each VAR_INPUT / VAR_OUTPUT of top-level code (the default
 * controller's) and of each PROGRAM (the controller its task runs on), read through stTokens, so comments never
 * count. Function blocks' own inputs are not tags and are skipped.
 * In: nothing (the project's program files). Out: the declarations.
 * Example: { plc: 'PLC02', name: 'DPT202A', section: 'VAR_INPUT', type: 'REAL' }.
 */
function declaredTags(): Declared[] {
  const taskPlc = new Map(PROJECT.controller.tasks.map((t) => [t.name, t.plc ?? DEFAULT_PLC]))
  const programPlc = new Map(PROJECT.controller.programs.filter((p) => p.type).map((p) => [p.type!.toUpperCase(), taskPlc.get(p.task) ?? DEFAULT_PLC]))
  const out: Declared[] = []
  for (const file of PROJECT.program) {
    const toks = stTokens(read(file))
    let plc = DEFAULT_PLC
    let inBlock = false
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i]!
      if (t.kind !== 'word') continue
      const word = t.value.toUpperCase()
      if (word === 'FUNCTION_BLOCK' || word === 'FUNCTION') inBlock = true
      else if (word === 'END_FUNCTION_BLOCK' || word === 'END_FUNCTION') inBlock = false
      else if (word === 'PROGRAM') plc = programPlc.get(toks[i + 1]!.value.toUpperCase()) ?? `unknown PROGRAM ${toks[i + 1]!.value}`
      else if (word === 'END_PROGRAM') plc = DEFAULT_PLC
      else if ((word === 'VAR_INPUT' || word === 'VAR_OUTPUT') && !inBlock) {
        const section = word
        let names: string[] = []
        for (i++; i < toks.length && toks[i]!.value.toUpperCase() !== 'END_VAR'; i++) {
          const tok = toks[i]!
          if (tok.kind === 'word') names.push(tok.value)
          else if (tok.kind === 'op' && tok.value === ':') {
            const type = toks[++i]!.value.toUpperCase()
            for (const name of names) out.push({ plc, name, section, type })
            names = []
            while (i < toks.length && !(toks[i]!.kind === 'op' && toks[i]!.value === ';')) i++
          }
        }
      }
    }
  }
  return out
}

type ParamSpec = { type: string; dir?: 'in' | 'out'; stType?: string; default?: unknown }

/**
 * A built part's params, read from its behavior.js the way the part sandbox runs it: the script's one global is
 * definePart, and the params are the definition's.
 * In: the part folder, project-relative. Out: { id, params }.
 * Example: partParams('parts/ww.link').params.rAtoB1In → { type: 'tag', dir: 'in', stType: 'REAL', default: '' }.
 */
function partParams(folder: string): { id: string; params: Record<string, ParamSpec> } {
  const manifest = readJson<{ id: string }>(join(folder, 'manifest.json'))
  let params: Record<string, ParamSpec> = {}
  // the built part script, evaluated as the sandbox does
  new Function('definePart', read(join(folder, 'behavior.js')))((def: { params?: Record<string, ParamSpec> }) => {
    params = def.params ?? {}
  })
  return { id: manifest.id, params }
}

const PARTS = PROJECT.packages.map(partParams)
const TAG_PARAMS = new Map(PARTS.map((p) => [p.id, Object.entries(p.params).filter(([, s]) => s.type === 'tag')] as const))

/** Whether a part param's ST type can carry a table tag's type: the same, or an INT heartbeat on a REAL channel (§8.1). */
const typeFits = (stType: string | undefined, tagType: string): boolean => stType === tagType || (stType === 'REAL' && tagType === 'INT')

/** What is wrong with a part param naming `tag`, or null. */
function paramProblem(where: string, spec: ParamSpec, tag: string): string | null {
  const t = BY_NAME.get(tag)
  if (!t) return `${where}: ${tag} is not in wwTags.json`
  if (spec.dir === 'out' && !PART_WRITES.has(t.dir)) return `${where}: writes ${tag}, whose direction is ${t.dir}`
  if (spec.dir === 'in' && !PART_READS.has(t.dir)) return `${where}: reads ${tag}, whose direction is ${t.dir}`
  if (!typeFits(spec.stType, t.type)) return `${where}: ${spec.stType} param on ${tag}, a ${t.type}`
  return null
}

/** Every JSON file under a folder, recursively, as paths relative to the works. */
function jsonFiles(rel: string, suffix: string): string[] {
  const dir = join(WORKS, rel)
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((e) => {
    const p = join(rel, e)
    if (statSync(join(WORKS, p)).isDirectory()) return jsonFiles(p, suffix)
    return p.endsWith(suffix) ? [p] : []
  })
}

/** Whether a dataset or check column names a table tag, or is one of the runner's own columns (`__true`, faults, label). */
function isColumn(name: string): boolean {
  if (name === 't' || name === 'label' || name.startsWith('fault:')) return true
  return BY_NAME.has(name.endsWith('__true') ? name.slice(0, -'__true'.length) : name)
}

/** Every tag a rules file names: each `tag` key, and the strings of inflows / outflows / tags, at any depth. */
function ruleTags(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) for (const v of node) ruleTags(v, out)
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'tag' && typeof v === 'string') out.push(v)
      else if ((k === 'inflows' || k === 'outflows' || k === 'tags') && Array.isArray(v)) {
        for (const e of v) if (typeof e === 'string') out.push(e)
        ruleTags(v, out)
      } else ruleTags(v, out)
    }
  }
  return out
}

describe('wwTags.json is well formed', () => {
  it('is the contract version, with unique names that match their PLC and bare name', () => {
    expect(TABLE.version).toBe(2)
    expect(new Set(TABLE.tags.map((t) => t.name)).size).toBe(TABLE.tags.length)
    for (const t of TABLE.tags) {
      const prefix = t.plc === null || t.plc === DEFAULT_PLC ? '' : `${t.plc}::`
      expect(t.name, t.name).toBe(`${prefix}${t.bare}`)
      expect(t.dir, t.name).toBe(DIR_OF_KIND[t.kind])
      expect(['BOOL', 'INT', 'REAL'], t.name).toContain(t.type)
      expect(t.plc === null, t.name).toBe(t.kind === 'SIM' || t.kind === 'TRUTH')
    }
  })

  it('lists each alarm of the alarm table as an ALARM tag', () => {
    const alarmTags = new Set(TABLE.tags.filter((t) => t.kind === 'ALARM').map((t) => t.name))
    expect(new Set(TABLE.alarms.map((a) => a.name))).toEqual(alarmTags)
  })
})

describe('the PLC programs declare exactly the table', () => {
  const declared = declaredTags()

  it('every VAR_INPUT / VAR_OUTPUT is a table tag of that PLC, direction and type', () => {
    const problems: string[] = []
    for (const d of declared) {
      const name = d.plc === DEFAULT_PLC ? d.name : `${d.plc}::${d.name}`
      const t = BY_NAME.get(name)
      if (!t) problems.push(`${name} (${d.section}) is not in wwTags.json`)
      else if (INPUT_DIRS.has(t.dir) !== (d.section === 'VAR_INPUT')) problems.push(`${name} is a ${d.section}, but its direction is ${t.dir}`)
      else if (t.type !== d.type) problems.push(`${name} is declared ${d.type}, the table says ${t.type}`)
    }
    expect(problems).toEqual([])
  })

  it('every PLC tag of the table is declared on its PLC', () => {
    const have = new Set(declared.map((d) => (d.plc === DEFAULT_PLC ? d.name : `${d.plc}::${d.name}`)))
    const missing = TABLE.tags.filter((t) => PLC_KINDS.has(t.kind) && !have.has(t.name)).map((t) => t.name)
    expect(missing).toEqual([])
  })
})

describe('the parts and the scene name only table tags', () => {
  it('every tag param default of every part is a table tag, in the right direction and type', () => {
    const problems: string[] = []
    for (const [id, params] of TAG_PARAMS) {
      for (const [key, spec] of params) {
        if (typeof spec.default !== 'string' || spec.default === '') continue
        const p = paramProblem(`${id}.${key}`, spec, spec.default)
        if (p) problems.push(p)
      }
    }
    expect(problems).toEqual([])
  })

  it('every tag value on a scene placement is a table tag, in the right direction and type', () => {
    const problems: string[] = []
    for (const part of SCENE.parts) {
      const params = TAG_PARAMS.get(part.packageId ?? '')
      if (!params) continue
      for (const [key, spec] of params) {
        const value = part.params?.[key]
        if (typeof value !== 'string' || value === '') continue
        const p = paramProblem(`${part.id}.${key}`, spec, value)
        if (p) problems.push(p)
      }
    }
    expect(problems).toEqual([])
  })

  it('ww.plant writes every transmitter, quality bit, feedback and TRUTH_ tag, and reads every command', () => {
    const plant = TAG_PARAMS.get('ww.plant') ?? []
    const writes = new Set(plant.filter(([, s]) => s.dir === 'out').map(([, s]) => s.default))
    const reads = new Set(plant.filter(([, s]) => s.dir === 'in').map(([, s]) => s.default))
    const notWritten = TABLE.tags.filter((t) => ['AI', 'QUALITY', 'DI', 'TRUTH'].includes(t.kind) && !writes.has(t.name)).map((t) => t.name)
    const notRead = TABLE.tags.filter((t) => ['AO', 'DO'].includes(t.kind) && !reads.has(t.name)).map((t) => t.name)
    expect(notWritten).toEqual([])
    expect(notRead).toEqual([])
  })
})

describe('the links are §8.2', () => {
  it("wwTags.json's links equal the contract's table", () => {
    expect(TABLE.links.map((l) => [l.part, l.channel, l.from, l.to])).toEqual(CONTRACT_LINKS)
  })

  it("the scene's link placements carry exactly those channels, and no other", () => {
    for (const id of ['link12', 'link13', 'link23']) {
      const placed = SCENE.parts.find((p) => p.id === id)
      expect(placed?.packageId, id).toBe('ww.link')
      const set = Object.entries(placed?.params ?? {})
        .filter(([k, v]) => /^[br](AtoB|BtoA)\d(In|Out)$/.test(k) && typeof v === 'string' && v !== '')
        .sort(([a], [b]) => a.localeCompare(b))
      const want = CONTRACT_LINKS.filter(([part]) => part === id)
        .flatMap(([, ch, from, to]) => [[`${ch}In`, from], [`${ch}Out`, to]])
        .sort(([a], [b]) => a!.localeCompare(b!))
      expect(set, id).toEqual(want)
    }
  })

  // exactly one reader per TX tag (§8.1): a commsLoss on a link forces the tags it reads for every part that reads them
  it('every RX input is written by exactly one channel and every TX output read by exactly one, from its own PLC', () => {
    for (const t of TABLE.tags.filter((x) => x.kind === 'RX')) expect(CONTRACT_LINKS.filter(([, , , to]) => to === t.name).length, t.name).toBe(1)
    for (const t of TABLE.tags.filter((x) => x.kind === 'TX')) expect(CONTRACT_LINKS.filter(([, , from]) => from === t.name).length, t.name).toBe(1)
    for (const [part, , from, to] of CONTRACT_LINKS) {
      const [a, b] = [`PLC0${part[4]}`, `PLC0${part[5]}`]
      expect([plcOf(from), plcOf(to)].sort(), `${part} ${from}`).toEqual([a, b])
    }
  })
})

describe('the tests and the dataset rules name only table tags', () => {
  it('every input, fault and check tag of every spec (tests/ and the PdM matrix in datasets/) is a table tag or a runner column', () => {
    const problems: string[] = []
    const partIds = new Set(SCENE.parts.map((p) => p.id))
    for (const file of [...jsonFiles('tests', '.test.json'), ...jsonFiles('datasets', '.test.json')]) {
      const spec = readJson<{ inputs?: { tag: string }[]; faults?: { tag?: string; statusTag?: string; part?: string }[]; checks?: { tag: string }[] }>(file)
      for (const i of spec.inputs ?? []) if (!BY_NAME.has(i.tag)) problems.push(`${file}: input ${i.tag}`)
      for (const f of spec.faults ?? []) {
        if (f.tag !== undefined && !BY_NAME.has(f.tag)) problems.push(`${file}: fault ${f.tag}`)
        if (f.statusTag !== undefined && !BY_NAME.has(f.statusTag)) problems.push(`${file}: statusTag ${f.statusTag}`)
        if (f.part !== undefined && !partIds.has(f.part)) problems.push(`${file}: fault part ${f.part}`)
      }
      for (const c of spec.checks ?? []) if (!isColumn(c.tag)) problems.push(`${file}: check ${c.tag}`)
    }
    expect(problems).toEqual([])
  })

  it('every column a rules file names is a table tag or a runner column', () => {
    const problems = jsonFiles('', '.rules.json').flatMap((file) => ruleTags(readJson(file)).filter((t) => !isColumn(t)).map((t) => `${file}: ${t}`))
    expect(problems).toEqual([])
  })

  it('no rules file of the works uses skipIfMissing', () => {
    const using = jsonFiles('', '.rules.json').filter((file) => read(file).includes('skipIfMissing'))
    expect(using).toEqual([])
  })
})
