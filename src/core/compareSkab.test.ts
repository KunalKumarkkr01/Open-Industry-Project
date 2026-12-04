// scripts/wtp/compare-skab.mjs: a plant CSV whose normal period matches the SKAB statistics passes, and one whose
// pump vibrates like SKAB's rotor-imbalance runs fails. The CSVs are made here from the calibration file.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

interface Band { meanMin: number; meanMax: number; stdMin: number; stdMax: number }
interface Channel { required: boolean; normal: { mean: number; std: number }; band: Band }
interface Calibration { channels: Record<string, Channel>; vibrationLimits: { alarm: number; trip: number }; bandRule: { minSamples: number; physicalMeans: string[] } }
interface Result { tag: string; status: 'pass' | 'fail' | 'skipped'; reasons: string[] }
interface Csv { columns: string[]; rows: Record<string, string>[] }

const scriptPath = fileURLToPath(new URL('../../scripts/wtp/compare-skab.mjs', import.meta.url))
// @ts-expect-error - a plain .mjs script, untyped
const mod = (await import('../../scripts/wtp/compare-skab.mjs')) as {
  parseCsv: (text: string) => Csv
  compareWithBands: (csv: Csv, cal: Calibration, opts?: object) => { windowRows: number; results: Result[]; pass: boolean }
}
const calibration = JSON.parse(readFileSync(new URL('../../docs/wtp/skab-calibration.json', import.meta.url), 'utf8')) as Calibration

/**
 * Seeded Gaussian generator (LCG and Box-Muller), so the synthetic CSV is the same on every run.
 * In: a seed. Out: a function returning N(0, 1) samples.
 * Example: gauss(7)() * std + mean gives one synthetic reading of a channel.
 */
function gauss(seed: number): () => number {
  let s = seed >>> 0
  const uniform = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) + 0.5) / 2 ** 32
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
}

/**
 * Builds a plant CSV in the contract's layout from the SKAB normal statistics.
 * In: the row count and per-tag overrides of mean and std. Out: the CSV text with t, the mapped tags, P101_RUNNING
 * and label. The first 10 rows have the pump stopped and the last 10 carry a fault label, so the window filters are
 * exercised.
 * Example: plantCsv(300, { P101_VIB: { mean: 0.63 } }) is a run with an imbalanced rotor.
 */
function plantCsv(rows: number, overrides: Record<string, { mean?: number; std?: number }> = {}): string {
  const tags = Object.keys(calibration.channels)
  const next = gauss(12345)
  const lines = [['t', ...tags, 'P101_RUNNING', 'label'].join(',')]
  for (let t = 0; t < rows; t++) {
    const running = t >= 10
    const fault = t >= rows - 10
    const cells = tags.map((tag) => {
      const { mean, std } = { ...calibration.channels[tag]!.normal, ...overrides[tag] }
      const v = running ? mean + std * next() : 0
      return (fault ? v * 5 : v).toFixed(6)
    })
    lines.push([String(t), ...cells, running ? '1' : '0', fault ? 'sensorDrift' : 'normal'].join(','))
  }
  return lines.join('\n') + '\n'
}

const dir = mkdtempSync(join(tmpdir(), 'compare-skab-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/**
 * Runs the CLI on a CSV text.
 * In: the CSV text and extra arguments. Out: { status, stdout }.
 * Example: runCli(plantCsv(300)) should exit 0.
 */
function runCli(text: string, extra: string[] = []): { status: number | null; stdout: string } {
  const file = join(dir, `run-${Math.random().toString(36).slice(2)}.csv`)
  writeFileSync(file, text)
  const r = spawnSync(process.execPath, [scriptPath, file, ...extra], { encoding: 'utf8' })
  return { status: r.status, stdout: r.stdout }
}

describe('compare-skab', () => {
  it('maps the seven SKAB channels to their contract tags and puts the vibration limits at mean + 3 and 6 std', () => {
    expect(Object.keys(calibration.channels).sort()).toEqual(['FT101', 'P101_CUR', 'P101_TMOT', 'P101_VIB', 'P101_VOLT', 'PT101', 'TT101'])
    const vib = calibration.channels.P101_VIB!.normal
    expect(calibration.vibrationLimits.alarm).toBeCloseTo(vib.mean + 3 * vib.std, 3)
    expect(calibration.vibrationLimits.trip).toBeCloseTo(vib.mean + 6 * vib.std, 3)
  })

  it('passes a run whose normal period matches SKAB', () => {
    const r = runCli(plantCsv(300))
    expect(r.stdout).toContain('PASS')
    expect(r.status).toBe(0)
  })

  it('leaves out stopped rows and fault-labelled rows', () => {
    const { windowRows, pass } = mod.compareWithBands(mod.parseCsv(plantCsv(300)), calibration)
    expect(windowRows).toBe(280)
    expect(pass).toBe(true)
    expect(mod.compareWithBands(mod.parseCsv(plantCsv(300)), calibration, { includeStopped: true, allLabels: true }).pass).toBe(false)
  })

  it('fails a run whose pump vibrates like the SKAB imbalance runs, and names the tag', () => {
    const r = runCli(plantCsv(300, { P101_VIB: { mean: 0.63 } }))
    expect(r.status).toBe(1)
    expect(r.stdout).toMatch(/P101_VIB .*FAIL \(mean outside band\)/)
    expect(r.stdout).toMatch(/P101_CUR .*PASS/)
  })

  it('fails a std outside its band, a missing required tag and a short window', () => {
    const noisy = mod.compareWithBands(mod.parseCsv(plantCsv(300, { FT101: { std: 10 } })), calibration)
    expect(noisy.results.find((x) => x.tag === 'FT101')).toMatchObject({ status: 'fail', reasons: ['std outside band'] })
    const text = plantCsv(300).replace(',FT101,', ',FLOW,')
    expect(mod.compareWithBands(mod.parseCsv(text), calibration).results.find((x) => x.tag === 'FT101')?.status).toBe('fail')
    const short = mod.compareWithBands(mod.parseCsv(plantCsv(300)), calibration, { from: 20, to: 40 })
    expect(short.pass).toBe(false)
  })

  it('checks a mean only for the physical channels, so a VFD voltage or a zero-offset pressure does not fail the full check', () => {
    expect(calibration.bandRule.physicalMeans).toEqual(['FT101', 'P101_CUR', 'P101_TMOT', 'P101_VIB'])
    const vfd = mod.compareWithBands(mod.parseCsv(plantCsv(300, { P101_VOLT: { mean: 160 }, PT101: { mean: 0.9 } })), calibration)
    expect(vfd.pass).toBe(true)
    const off = mod.compareWithBands(mod.parseCsv(plantCsv(300, { P101_CUR: { mean: 3.2 } })), calibration)
    expect(off.results.find((x) => x.tag === 'P101_CUR')).toMatchObject({ status: 'fail', reasons: ['mean outside band'] })
  })

  it('checks only the physical means with --means-only, so datasheet-quiet transmitters pass', () => {
    const quiet = plantCsv(300, { P101_CUR: { std: 0.01 }, PT101: { mean: 0.9, std: 0.002 }, P101_VOLT: { mean: 160, std: 0.3 } })
    expect(runCli(quiet).status).toBe(1)
    const r = runCli(quiet, ['--means-only'])
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/PT101 .*SKIPPED/)
    expect(runCli(plantCsv(300, { P101_VIB: { mean: 0.63 } }), ['--means-only']).status).toBe(1)
    const noFlow = plantCsv(300).replace(',FT101,', ',FLOW,')
    expect(mod.compareWithBands(mod.parseCsv(noFlow), calibration, { meansOnly: true }).pass).toBe(false)
  })

  it('windows on t with --from and --to', () => {
    const csv = plantCsv(300, {}).split('\n')
    // Rows 200-289 get the imbalance level; the window before them still passes.
    const vibCol = csv[0]!.split(',').indexOf('P101_VIB')
    const edited = csv.map((line, i) => {
      if (i < 201 || i > 290) return line
      const cells = line.split(',')
      cells[vibCol] = '0.63'
      return cells.join(',')
    }).join('\n')
    expect(runCli(edited).status).toBe(1)
    expect(runCli(edited, ['--from', '10', '--to', '199']).status).toBe(0)
    expect(runCli(edited, ['--to', 'x']).status).toBe(2)
  })
})
