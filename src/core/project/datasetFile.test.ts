// scripts/lib/datasetFile.mjs: a dataset spooled to a file and written a line at a time is the CSV the in-memory
// sampler writes, byte for byte, plain or gzipped; and test-project's --columns picks the tag columns apart from --trace.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { DatasetSampler } from './projectTest'
import type { DatasetSpool, DatasetStep, TestFault } from './projectTest'

// @ts-expect-error - a plain .mjs CLI helper, untyped
const lib = (await import('../../../scripts/lib/datasetFile.mjs')) as {
  bufferedWriter: (path: string, encode?: ((b: Buffer) => Buffer) | null, chunkBytes?: number) => { write: (s: string) => void; close: () => void }
  fileLines: (path: string) => Iterable<string>
  fileSpool: (path: string) => DatasetSpool & { dispose: () => void }
  writeDatasetFile: (sampler: DatasetSampler, path: string, opts?: { gzip?: boolean }) => void
}

const root = fileURLToPath(new URL('../../../', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'dataset-file-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const faults: TestFault[] = [{ at: 1, until: 2, kind: 'sensorDisconnect', tag: 'LT', lo: 0, hi: 100 }]

/**
 * Feeds a sampler a run whose tags change shape: a tag and a true value first seen part-way through, a string that
 * needs quoting, and steps longer than the sample period (several rows from one step).
 * In: the sampler. Out: the sampler, fed. Example: feed(new DatasetSampler(4, 'all', faults)).csv()
 */
function feed(s: DatasetSampler): DatasetSampler {
  for (let i = 1; i <= 40; i++) {
    const t = i * 0.3
    const active = [t >= 1 && t < 2]
    const tags: DatasetStep['tags'] = { LT: active[0] ? -25 : 50 + i, Run: i % 3 === 0, Note: i === 7 ? 'a,"b"\nc' : 'ok', 'é-tag': i / 7 }
    const late: DatasetStep['tags'] = i >= 20 ? { Late: i } : {}
    const truth: DatasetStep['truth'] = i >= 4 ? { LT: 50 + i } : {}
    s.sample(t, { tags: { ...late, ...tags, '\u0000probe0': 1 }, truth, active })
  }
  return s
}

describe('the dataset file', () => {
  it('is the CSV the in-memory sampler writes, every tag or named ones, plain or gzipped', () => {
    for (const tags of ['all', ['Late', 'LT', 'Missing', 'Note']] as const) {
      const expected = feed(new DatasetSampler(4, tags, faults)).csv()
      expect(expected).toContain('Late') // the tag first seen late is a column, empty in the rows before it
      for (const gzip of [false, true]) {
        const spool = lib.fileSpool(join(dir, 'run.csv.rows'))
        const s = feed(new DatasetSampler(4, tags, faults, spool))
        const path = join(dir, `run-${gzip}.csv${gzip ? '.gz' : ''}`)
        lib.writeDatasetFile(s, path, { gzip })
        spool.dispose()
        const bytes = readFileSync(path)
        expect((gzip ? gunzipSync(bytes) : bytes).toString('utf8')).toBe(expected)
      }
    }
    // nothing is left beside the CSVs: no spool, no part-written file
    expect(readdirSync(dir).filter((f) => f.endsWith('.rows') || f.endsWith('.part'))).toEqual([])
  })

  it('writes no file at all when writing it fails', () => {
    const s = feed(new DatasetSampler(4, 'all', faults))
    s.writeCsv = () => {
      throw new Error('disk full')
    }
    const path = join(dir, 'failed.csv')
    expect(() => lib.writeDatasetFile(s, path)).toThrow('disk full')
    expect(existsSync(path) || existsSync(`${path}.part`)).toBe(false)
  })

  it('reads back lines cut across read pieces, and gzip members written a piece at a time are one stream', () => {
    const lines = Array.from({ length: 30000 }, (_, i) => `${i},ünïcödé-${'x'.repeat(i % 97)}`)
    const plain = join(dir, 'lines.txt')
    const zipped = join(dir, 'lines.txt.gz')
    const w = lib.bufferedWriter(plain, null, 1000)
    const z = lib.bufferedWriter(zipped, (b) => gzipSync(b), 50000)
    for (const l of lines) {
      w.write(l + '\n')
      z.write(l + '\n')
    }
    w.close()
    z.close()
    expect([...lib.fileLines(plain)]).toEqual(lines)
    expect(gunzipSync(readFileSync(zipped)).toString('utf8')).toBe(lines.join('\n') + '\n')
  })
})

describe('test-project --columns', () => {
  const project = join(root, 'examples/projects/start-stop-motor')
  /** runs test-project on the start-stop motor's comms-loss test with a 10 Hz dataset; answers the exit and the files */
  const run = (out: string, ...extra: string[]): { status: number | null; files: string[] } => {
    const r = spawnSync(process.execPath, [join(root, 'scripts/test-project.mjs'), project, '--only', 'comms-loss', '--sample-hz', '10', '--csv', out, '--context', '0', ...extra], { cwd: root, encoding: 'utf8' })
    return { status: r.status, files: existsSync(out) ? readdirSync(out).sort() : [] }
  }
  const header = (path: string): string => readFileSync(path, 'utf8').split('\n')[0]!

  it('sets the tag columns in its order, apart from --trace, and --gzip writes the same CSV gzipped', () => {
    const a = join(dir, 'cols')
    expect(run(a, '--columns', 'Running,Start', '--trace', 'MotorFault').status).toBe(0)
    expect(header(join(a, 'comms-loss.csv'))).toBe('t,Running,Start,Running__true,fault:commsLoss:all,label')
    const b = join(dir, 'trace')
    expect(run(b, '--trace', 'MotorFault').status).toBe(0)
    // without --columns the --trace tags are the columns, as before
    expect(header(join(b, 'comms-loss.csv'))).toMatch(/^t,MotorFault,/)
    const c = join(dir, 'gz')
    expect(run(c, '--columns', 'Running,Start', '--gzip').files).toEqual(['comms-loss.csv.gz'])
    expect(gunzipSync(readFileSync(join(c, 'comms-loss.csv.gz'))).toString('utf8')).toBe(readFileSync(join(a, 'comms-loss.csv'), 'utf8'))
  })

  it('is a usage error without --csv', () => {
    const r = spawnSync(process.execPath, [join(root, 'scripts/test-project.mjs'), project, '--columns', 'Running'], { cwd: root, encoding: 'utf8' })
    expect(r.status).toBe(2)
  })
})
