#!/usr/bin/env node
// Locks (or unlocks) a placed part in a project's scene, the Inspector's lock: a locked part stays visible and runs,
// but a click in the viewport passes through it and it shows no move gizmo (core/types/base.ts `locked`).
//
//   node scripts/wtp/lock-part.mjs <project-folder> <partId> [--unlock]
//
// edit-part has no switch for it, so this opens the project the way edit-part does (scripts/lib/projectLibrary.mjs:
// the scene loaded through the app's own scene codec) and saves it with the same writer. Used for the WTP-B hall
// dressing (wtp.hall), which spans the whole floor: unlocked, every click on a walkway would pick it up and a drag
// would carry the cable rack and the cabinets off the plant. Exit 0 = written or already so, 2 = usage or load error.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { openProjectForEdit } from '../lib/projectLibrary.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const [folder, partId, flag] = process.argv.slice(2)
if (!folder || !partId || (flag !== undefined && flag !== '--unlock')) {
  console.error('usage: node scripts/wtp/lock-part.mjs <project-folder> <partId> [--unlock]')
  process.exit(2)
}
const lock = flag !== '--unlock'
const vite = await createServer({ configFile: false, root: repo, logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
let exit = 0
try {
  const lib = await openProjectForEdit(vite, resolve(folder))
  const part = lib.scene.parts.find((p) => p.id === partId)
  if (!part) {
    console.error(`✗ no part "${partId}" in ${lib.scenePath}`)
    exit = 2
  } else if ((part.locked === true) === lock) console.log(`${partId} is already ${lock ? 'locked' : 'unlocked'}`)
  else {
    if (lock) part.locked = true
    else delete part.locked
    lib.save()
    console.log(`${partId}: ${lock ? 'locked' : 'unlocked'}`)
  }
} catch (e) {
  console.error(`✗ ${e.message}`)
  exit = e.exit ?? 2
} finally {
  await vite.close()
}
process.exit(exit)
