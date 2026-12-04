// examples/projects/water-treatment-skab carries a copy of water-treatment's plant part with the SKAB instrument
// profile, kept in step by scripts/wtp/sync-skab-project.mjs. This fails when the part changed in the main project
// and the copy was not rebuilt. The variant's own program and tests are not compared.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const script = fileURLToPath(new URL('../../scripts/wtp/sync-skab-project.mjs', import.meta.url))

describe('water-treatment-skab', () => {
  it('is in step with water-treatment (else run node scripts/wtp/sync-skab-project.mjs)', () => {
    const r = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' })
    expect(r.stdout + r.stderr).toContain('water-treatment-skab is in step')
    expect(r.status).toBe(0)
  }, 120_000)
})
