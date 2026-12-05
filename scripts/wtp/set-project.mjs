// Set a project folder's program files, controller table and tests (project.json) and its controllers (scene.json
// `plcs`), headless:
//
//   node scripts/wtp/set-project.mjs <project-folder> <settings.json>
//
// settings.json holds any of: name, program (the file list, in order), controller (the task table: tasks and
// programs, core/controller.ts), tests (the spec list), plcs (scene.json's controllers, core/scene/scenePlcs.ts).
// A key it does not hold is left as it is. Each value is checked by its core codec first, and the files are written
// by scripts/lib/projectLibrary.mjs, the writer add-part and edit-part use, so neither file is edited by hand.
// Used for examples/projects/water-works (docs/wtp3/scaffold.md).

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { projectLibrary } from '../lib/projectLibrary.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const [folder, settingsPath] = process.argv.slice(2)
if (!folder || !settingsPath) {
  console.error('usage: node scripts/wtp/set-project.mjs <project-folder> <settings.json>')
  process.exit(2)
}
const settings = JSON.parse(readFileSync(settingsPath, 'utf8'))
const vite = await createServer({
  configFile: false,
  root: repo,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
let exit = 0
try {
  const { validateController } = await vite.ssrLoadModule('/src/core/controller.ts')
  const { validateScenePlcs } = await vite.ssrLoadModule('/src/core/scene/scenePlcs.ts')
  const lib = await projectLibrary(vite, folder, { create: false })
  if (settings.controller !== undefined) {
    const checked = validateController(settings.controller)
    if (!checked.ok) throw new Error(`controller: ${checked.errors.join('; ')}`)
    lib.project.controller = checked.controller
  }
  if (settings.plcs !== undefined) {
    const repairs = []
    const plcs = validateScenePlcs(settings.plcs, repairs)
    if (repairs.length > 0 || plcs === undefined) throw new Error(`plcs: ${repairs.join('; ') || 'none could be read'}`)
    lib.scene.plcs = plcs
  }
  for (const key of ['name', 'program', 'tests']) if (settings[key] !== undefined) lib.project[key] = settings[key]
  lib.save()
  console.log(`✓ ${folder}: set ${Object.keys(settings).join(', ')}`)
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`)
  exit = e?.exit ?? 1
} finally {
  await vite.close()
}
process.exit(exit)
